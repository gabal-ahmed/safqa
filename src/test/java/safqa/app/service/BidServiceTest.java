package safqa.app.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;
import safqa.app.config.AuctionProperties;
import safqa.app.dto.AuctionLiveUpdateDto;
import safqa.app.dto.BidResponse;
import safqa.app.dto.OutbidNotificationDto;
import safqa.app.dto.PlaceBidRequest;
import safqa.app.enums.AuctionStatus;
import safqa.app.enums.HoldStatus;
import safqa.app.enums.Role;
import safqa.app.exception.AuctionClosedException;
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
import java.util.Optional;
import java.util.function.Supplier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BidServiceTest {

    @Mock
    private DistributedLockService distributedLockService;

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

    @InjectMocks
    private BidService bidService;

    private User seller;
    private User bidder1;
    private User bidder2;
    private Auction auction;

    @BeforeEach
    void setUp() {
        seller = User.builder().id(1L).fullName("البائع").role(Role.USER).build();
        bidder1 = User.builder().id(2L).fullName("المزايد الأول").role(Role.USER).build();
        bidder2 = User.builder().id(3L).fullName("المزايد الثاني").role(Role.USER).build();

        Product product = Product.builder().id(10L).title("سيارة كلاسيكية").seller(seller).build();

        auction = Auction.builder()
                .id(100L)
                .product(product)
                .seller(seller)
                .startingPrice(new BigDecimal("1000"))
                .currentPrice(new BigDecimal("1000"))
                .minBidIncrement(new BigDecimal("50"))
                .depositAmount(new BigDecimal("100"))
                .status(AuctionStatus.ACTIVE)
                .startTime(LocalDateTime.now().minusHours(1))
                .endTime(LocalDateTime.now().plusHours(2))
                .build();

        // تمرير تنفيذ القفل مباشرة للاختبار
        lenient().when(distributedLockService.executeWithLock(anyString(), any(Supplier.class))).thenAnswer(inv -> {
            Supplier<?> task = inv.getArgument(1);
            return task.get();
        });

        // تمرير المعاملة الوهمية TransactionManager
        lenient().when(transactionManager.getTransaction(any())).thenReturn(mock(TransactionStatus.class));
    }

    @Test
    @DisplayName("أول مزايدة ناجحة على المزاد مع حجز التأمين تلقائياً وتحديث السعر")
    void placeBid_FirstBid_Success() {
        PlaceBidRequest request = PlaceBidRequest.builder()
                .auctionId(100L)
                .amount(new BigDecimal("1000"))
                .build();

        when(auctionRepository.findById(100L)).thenReturn(Optional.of(auction));
        when(bidRepository.findTopByAuctionIdOrderByAmountDesc(100L)).thenReturn(Optional.empty());
        when(depositHoldRepository.existsByUserIdAndAuctionIdAndStatus(2L, 100L, HoldStatus.HELD)).thenReturn(false);
        when(userRepository.findById(2L)).thenReturn(Optional.of(bidder1));
        when(bidRepository.save(any(Bid.class))).thenAnswer(inv -> {
            Bid b = inv.getArgument(0);
            b.setId(501L);
            return b;
        });
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        BidResponse response = bidService.placeBid(2L, request);

        assertThat(response).isNotNull();
        assertThat(response.getId()).isEqualTo(501L);
        assertThat(response.getAmount()).isEqualByComparingTo("1000");
        assertThat(auction.getCurrentPrice()).isEqualByComparingTo("1000");
        assertThat(auction.getWinner()).isEqualTo(bidder1);

        // التحقق من حجز التأمين تلقائياً
        verify(walletService, times(1)).holdDeposit(2L, 100L);
        // التحقق من بث التحديث الحي عبر WebSocket
        verify(auctionEventPublisher, times(1)).publishAuctionUpdate(eq(100L), any(AuctionLiveUpdateDto.class));
        // لا يوجد مزايد سابق، لذا لن يتم إرسال outbid
        verify(auctionEventPublisher, never()).notifyOutbid(anyLong(), any());
    }

    @Test
    @DisplayName("مزايدة ثانية ناجحة مع إرسال تنبيه Outbid وتفعيل الـ Anti-Sniping")
    void placeBid_SecondBid_TriggersAntiSniping_AndOutbidAlert() {
        // نضبط وقت نهاية المزاد ليكون بعد 5 ثوانٍ فقط (ضمن الـ sniping window = 10s)
        LocalDateTime nearEndTime = LocalDateTime.now().plusSeconds(5);
        auction.setEndTime(nearEndTime);
        auction.setCurrentPrice(new BigDecimal("1000"));
        auction.setWinner(bidder1);

        Bid previousTopBid = Bid.builder()
                .id(501L)
                .auction(auction)
                .bidder(bidder1)
                .amount(new BigDecimal("1000"))
                .build();

        // مزايد جديد يقدم 1100 (الحد الأدنى 1050)
        PlaceBidRequest request = PlaceBidRequest.builder()
                .auctionId(100L)
                .amount(new BigDecimal("1100"))
                .build();

        when(auctionRepository.findById(100L)).thenReturn(Optional.of(auction));
        when(bidRepository.findTopByAuctionIdOrderByAmountDesc(100L)).thenReturn(Optional.of(previousTopBid));
        when(depositHoldRepository.existsByUserIdAndAuctionIdAndStatus(3L, 100L, HoldStatus.HELD)).thenReturn(true);
        when(userRepository.findById(3L)).thenReturn(Optional.of(bidder2));
        when(bidRepository.save(any(Bid.class))).thenAnswer(inv -> {
            Bid b = inv.getArgument(0);
            b.setId(502L);
            return b;
        });
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        BidResponse response = bidService.placeBid(3L, request);

        assertThat(response).isNotNull();
        assertThat(response.getAmount()).isEqualByComparingTo("1100");
        assertThat(auction.getCurrentPrice()).isEqualByComparingTo("1100");
        assertThat(auction.getWinner()).isEqualTo(bidder2);

        // التحقق من تمديد الوقت (Anti-Sniping) بمقدار 60 ثانية
        assertThat(auction.getEndTime()).isAfter(nearEndTime);

        // التحقق من إرسال تنبيه Outbid للمزايد الأول bidder1
        verify(auctionEventPublisher, times(1)).notifyOutbid(eq(2L), any(OutbidNotificationDto.class));
        // التحقق من بث التحديث الحي للمزاد
        verify(auctionEventPublisher, times(1)).publishAuctionUpdate(eq(100L), any(AuctionLiveUpdateDto.class));
    }

    @Test
    @DisplayName("فشل المزايدة إذا كان المبلغ أقل من السعر الحالي + الحد الأدنى للزيادة")
    void placeBid_ThrowsBidTooLowException() {
        auction.setCurrentPrice(new BigDecimal("1000"));
        auction.setMinBidIncrement(new BigDecimal("50"));

        Bid previousBid = Bid.builder().id(1L).amount(new BigDecimal("1000")).bidder(bidder1).build();

        // المبلغ المطلوب 1050، والمستخدم يقدم 1020 فقط
        PlaceBidRequest request = PlaceBidRequest.builder()
                .auctionId(100L)
                .amount(new BigDecimal("1020"))
                .build();

        when(auctionRepository.findById(100L)).thenReturn(Optional.of(auction));
        when(bidRepository.findTopByAuctionIdOrderByAmountDesc(100L)).thenReturn(Optional.of(previousBid));

        assertThatThrownBy(() -> bidService.placeBid(3L, request))
                .isInstanceOf(BidTooLowException.class)
                .hasMessageContaining("أقل من الحد الأدنى المطلوب");

        verify(bidRepository, never()).save(any());
    }

    @Test
    @DisplayName("فشل المزايدة إذا كان المزايد هو البائع نفسه")
    void placeBid_SellerCannotBid_ThrowsException() {
        PlaceBidRequest request = PlaceBidRequest.builder()
                .auctionId(100L)
                .amount(new BigDecimal("1500"))
                .build();

        when(auctionRepository.findById(100L)).thenReturn(Optional.of(auction));

        assertThatThrownBy(() -> bidService.placeBid(1L, request))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("لا يمكن للبائع المزايدة على مزاده الخاص");
    }

    @Test
    @DisplayName("فشل المزايدة إذا كان المستخدم هو صاحب أعلى مزايدة حالية بالفعل")
    void placeBid_AlreadyHighestBidder_ThrowsException() {
        Bid topBid = Bid.builder().id(1L).amount(new BigDecimal("1000")).bidder(bidder1).build();

        PlaceBidRequest request = PlaceBidRequest.builder()
                .auctionId(100L)
                .amount(new BigDecimal("1200"))
                .build();

        when(auctionRepository.findById(100L)).thenReturn(Optional.of(auction));
        when(bidRepository.findTopByAuctionIdOrderByAmountDesc(100L)).thenReturn(Optional.of(topBid));

        assertThatThrownBy(() -> bidService.placeBid(2L, request))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("أنت صاحب أعلى مزايدة حالية بالفعل");
    }

    @Test
    @DisplayName("فشل المزايدة إذا كان المزاد ليس نشطاً")
    void placeBid_AuctionNotActive_ThrowsException() {
        auction.setStatus(AuctionStatus.SCHEDULED);

        PlaceBidRequest request = PlaceBidRequest.builder()
                .auctionId(100L)
                .amount(new BigDecimal("1000"))
                .build();

        when(auctionRepository.findById(100L)).thenReturn(Optional.of(auction));

        assertThatThrownBy(() -> bidService.placeBid(2L, request))
                .isInstanceOf(AuctionClosedException.class)
                .hasMessageContaining("المزاد ليس نشطاً");
    }

    @Test
    @DisplayName("فشل المزايدة إذا انتهى وقت المزاد وتحديث حالته إلى ENDED")
    void placeBid_AuctionTimeEnded_ThrowsException() {
        auction.setEndTime(LocalDateTime.now().minusMinutes(5));

        PlaceBidRequest request = PlaceBidRequest.builder()
                .auctionId(100L)
                .amount(new BigDecimal("1000"))
                .build();

        when(auctionRepository.findById(100L)).thenReturn(Optional.of(auction));

        assertThatThrownBy(() -> bidService.placeBid(2L, request))
                .isInstanceOf(AuctionClosedException.class)
                .hasMessageContaining("انتهى وقت المزاد المحدد");

        assertThat(auction.getStatus()).isEqualTo(AuctionStatus.ENDED);
        verify(auctionRepository, times(1)).save(auction);
    }
}
