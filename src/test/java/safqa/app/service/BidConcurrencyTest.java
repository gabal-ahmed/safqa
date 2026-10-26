package safqa.app.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;
import safqa.app.config.AuctionProperties;
import safqa.app.dto.BidResponse;
import safqa.app.dto.PlaceBidRequest;
import safqa.app.enums.AuctionStatus;
import safqa.app.enums.HoldStatus;
import safqa.app.enums.Role;
import safqa.app.exception.BidTooLowException;
import safqa.app.lock.DistributedLockService;
import safqa.app.mapper.BidMapper;
import safqa.app.model.Auction;
import safqa.app.model.Bid;
import safqa.app.model.Product;
import safqa.app.model.User;
import safqa.app.repository.AuctionRepository;
import safqa.app.repository.BidRepository;
import safqa.app.repository.DepositHoldRepository;
import safqa.app.repository.UserRepository;
import safqa.app.webSocket.AuctionEventPublisher;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BidConcurrencyTest {

    private DistributedLockService realDistributedLockService;

    @Mock
    private AuctionRepository auctionRepository;

    @Mock
    private BidRepository bidRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private DepositHoldRepository depositHoldRepository;

    @Mock
    private WalletService walletService;

    @Spy
    private AuctionProperties auctionProperties = new AuctionProperties();

    @Spy
    private BidMapper bidMapper = new BidMapper();

    @Mock
    private AuctionEventPublisher auctionEventPublisher;

    @Mock
    private PlatformTransactionManager transactionManager;

    @Mock
    private TransactionStatus transactionStatus;

    private BidService bidService;

    private Auction sharedAuction;
    private User seller;

    @BeforeEach
    void setUp() {
        // استخدام القفل الحقيقي المحلي (In-Memory ReentrantLock Fallback) لاختبار التزامن الدقيق للـ Threads
        realDistributedLockService = new DistributedLockService(null);

        lenient().when(transactionManager.getTransaction(any())).thenReturn(transactionStatus);

        bidService = new BidService(
                realDistributedLockService,
                auctionRepository,
                bidRepository,
                userRepository,
                depositHoldRepository,
                walletService,
                auctionProperties,
                bidMapper,
                auctionEventPublisher,
                transactionManager
        );

        seller = User.builder().id(1L).fullName("البائع").role(Role.USER).build();

        Product product = Product.builder()
                .id(10L)
                .title("منتج تجريبي للتزامن")
                .seller(seller)
                .build();

        sharedAuction = Auction.builder()
                .id(100L)
                .product(product)
                .seller(seller)
                .startingPrice(new BigDecimal("1000"))
                .currentPrice(new BigDecimal("1000"))
                .minBidIncrement(new BigDecimal("50"))
                .status(AuctionStatus.ACTIVE)
                .startTime(LocalDateTime.now().minusHours(1))
                .endTime(LocalDateTime.now().plusHours(2))
                .build();
    }

    @Test
    @DisplayName("اختبار المزايدات المتزامنة (Concurrency Testing) - منع السباق اللحظي وسلامة أعلى سعر")
    void testConcurrentBidding_preventsRaceConditions() throws InterruptedException {
        int numberOfThreads = 10;
        ExecutorService executor = Executors.newFixedThreadPool(numberOfThreads);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch endLatch = new CountDownLatch(numberOfThreads);

        AtomicInteger successfulBidsCount = new AtomicInteger(0);
        AtomicInteger rejectedBidsCount = new AtomicInteger(0);
        AtomicLong bidIdGenerator = new AtomicLong(1000);
        List<Throwable> unexpectedErrors = Collections.synchronizedList(new ArrayList<>());

        when(auctionRepository.findById(100L)).thenReturn(Optional.of(sharedAuction));
        lenient().when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        // محاكاة مزايدة من مستخدمين مختلفين بمبالغ متتالية
        for (int i = 1; i <= numberOfThreads; i++) {
            final long userId = 100L + i;
            final BigDecimal bidAmount = new BigDecimal(1000 + (i * 50)); // 1050, 1100, ..., 1500

            User bidder = User.builder().id(userId).fullName("مزايد " + i).role(Role.USER).build();

            lenient().when(userRepository.findById(userId)).thenReturn(Optional.of(bidder));
            lenient().when(depositHoldRepository.existsByUserIdAndAuctionIdAndStatus(userId, 100L, HoldStatus.HELD))
                    .thenReturn(true);
            lenient().when(bidRepository.findTopByAuctionIdOrderByAmountDesc(100L))
                    .thenReturn(Optional.empty());
            lenient().when(bidRepository.save(any(Bid.class))).thenAnswer(inv -> {
                Bid b = inv.getArgument(0);
                b.setId(bidIdGenerator.incrementAndGet());
                return b;
            });

            executor.submit(() -> {
                try {
                    // انتظار إشارة البدء لضمان انطلاق جميع الخيوط في نفس الجزء من الثانية
                    startLatch.await();

                    PlaceBidRequest request = PlaceBidRequest.builder()
                            .auctionId(100L)
                            .amount(bidAmount)
                            .build();

                    BidResponse res = bidService.placeBid(userId, request);
                    if (res != null) {
                        successfulBidsCount.incrementAndGet();
                    }
                } catch (BidTooLowException ex) {
                    // الرفض متوقع للمزايدات المتزامنة التي يسبقها سعر أعلى
                    rejectedBidsCount.incrementAndGet();
                } catch (Throwable t) {
                    unexpectedErrors.add(t);
                } finally {
                    endLatch.countDown();
                }
            });
        }

        // إطلاق جميع الخيوط في نفس اللحظة
        startLatch.countDown();
        boolean completed = endLatch.await(10, TimeUnit.SECONDS);
        executor.shutdown();

        assertThat(completed).isTrue();
        assertThat(unexpectedErrors).isEmpty();
        assertThat(successfulBidsCount.get()).isGreaterThan(0);
        assertThat(successfulBidsCount.get() + rejectedBidsCount.get()).isEqualTo(numberOfThreads);

        // التحقق من أن السعر النهائي للمزاد ارتفع بشكل منطقي ومحمي بالقفل
        assertThat(sharedAuction.getCurrentPrice()).isGreaterThanOrEqualTo(new BigDecimal("1050"));
    }
}
