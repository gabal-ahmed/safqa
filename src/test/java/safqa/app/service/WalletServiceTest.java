package safqa.app.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import safqa.app.config.AuctionProperties;
import safqa.app.dto.DepositHoldResponse;
import safqa.app.dto.SettlementResponse;
import safqa.app.dto.WalletResponse;
import safqa.app.enums.AuctionStatus;
import safqa.app.enums.HoldStatus;
import safqa.app.enums.Role;
import safqa.app.enums.TransactionType;
import safqa.app.exception.AuctionClosedException;
import safqa.app.exception.InsufficientBalanceException;
import safqa.app.exception.ResourceNotFoundException;
import safqa.app.mapper.WalletMapper;
import safqa.app.model.*;
import safqa.app.repository.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class WalletServiceTest {

    @Mock
    private WalletRepository walletRepository;

    @Mock
    private WalletTransactionRepository walletTransactionRepository;

    @Mock
    private DepositHoldRepository depositHoldRepository;

    @Mock
    private AuctionRepository auctionRepository;

    @Mock
    private UserRepository userRepository;

    @Spy
    private AuctionProperties auctionProperties = new AuctionProperties();

    @Spy
    private WalletMapper walletMapper = new WalletMapper();

    @InjectMocks
    private WalletService walletService;

    private User buyer;
    private User seller;
    private User loser;
    private Wallet buyerWallet;
    private Wallet sellerWallet;
    private Wallet loserWallet;
    private Auction auction;

    @BeforeEach
    void setUp() {
        buyer = User.builder().id(1L).fullName("المشتري").email("buyer@test.com").role(Role.USER).build();
        seller = User.builder().id(2L).fullName("البائع").email("seller@test.com").role(Role.USER).build();
        loser = User.builder().id(3L).fullName("الخاسر").email("loser@test.com").role(Role.USER).build();

        buyerWallet = Wallet.builder().id(10L).user(buyer).availableBalance(new BigDecimal("1000.00")).heldBalance(BigDecimal.ZERO).build();
        sellerWallet = Wallet.builder().id(20L).user(seller).availableBalance(new BigDecimal("500.00")).heldBalance(BigDecimal.ZERO).build();
        loserWallet = Wallet.builder().id(30L).user(loser).availableBalance(new BigDecimal("200.00")).heldBalance(new BigDecimal("100.00")).build();

        auction = Auction.builder()
                .id(100L)
                .seller(seller)
                .startingPrice(new BigDecimal("500.00"))
                .currentPrice(new BigDecimal("800.00"))
                .depositAmount(new BigDecimal("100.00"))
                .minBidIncrement(new BigDecimal("50.00"))
                .status(AuctionStatus.ACTIVE)
                .winner(buyer)
                .endTime(LocalDateTime.now().plusHours(1))
                .build();
    }

    @Test
    @DisplayName("شحن الرصيد بنجاح وتسجيل المعاملة")
    void testTopUpSuccess() {
        when(walletRepository.findByUserIdForUpdate(1L)).thenReturn(Optional.of(buyerWallet));
        when(walletRepository.save(any(Wallet.class))).thenAnswer(inv -> inv.getArgument(0));

        WalletResponse response = walletService.topUp(1L, new BigDecimal("500.00"));

        assertThat(response.getAvailableBalance()).isEqualByComparingTo("1500.00");
        verify(walletTransactionRepository, times(1)).save(argThat(tx ->
                tx.getType() == TransactionType.TOPUP &&
                tx.getAmount().compareTo(new BigDecimal("500.00")) == 0
        ));
    }

    @Test
    @DisplayName("فشل شحن الرصيد بمبلغ سالب أو صفر")
    void testTopUpInvalidAmount() {
        assertThatThrownBy(() -> walletService.topUp(1L, BigDecimal.ZERO))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("حجز التأمين بنجاح ونقله إلى الرصيد المحجوز")
    void testHoldDepositSuccess() {
        when(auctionRepository.findById(100L)).thenReturn(Optional.of(auction));
        when(depositHoldRepository.findByUserIdAndAuctionId(1L, 100L)).thenReturn(Optional.empty());
        when(walletRepository.findByUserIdForUpdate(1L)).thenReturn(Optional.of(buyerWallet));
        when(walletRepository.save(any(Wallet.class))).thenAnswer(inv -> inv.getArgument(0));
        when(depositHoldRepository.save(any(DepositHold.class))).thenAnswer(inv -> inv.getArgument(0));

        DepositHoldResponse holdResponse = walletService.holdDeposit(1L, 100L);

        assertThat(holdResponse.getAmount()).isEqualByComparingTo("100.00");
        assertThat(holdResponse.getStatus()).isEqualTo(HoldStatus.HELD);
        assertThat(buyerWallet.getAvailableBalance()).isEqualByComparingTo("900.00");
        assertThat(buyerWallet.getHeldBalance()).isEqualByComparingTo("100.00");

        verify(walletTransactionRepository, times(1)).save(argThat(tx ->
                tx.getType() == TransactionType.HOLD &&
                tx.getAmount().compareTo(new BigDecimal("100.00")) == 0
        ));
    }

    @Test
    @DisplayName("فشل حجز التأمين في حال عدم كفاية الرصيد المتاح")
    void testHoldDepositInsufficientBalance() {
        buyerWallet.setAvailableBalance(new BigDecimal("50.00")); // أقل من 100
        when(auctionRepository.findById(100L)).thenReturn(Optional.of(auction));
        when(depositHoldRepository.findByUserIdAndAuctionId(1L, 100L)).thenReturn(Optional.empty());
        when(walletRepository.findByUserIdForUpdate(1L)).thenReturn(Optional.of(buyerWallet));

        assertThatThrownBy(() -> walletService.holdDeposit(1L, 100L))
                .isInstanceOf(InsufficientBalanceException.class);
    }

    @Test
    @DisplayName("رفض حجز التأمين بعد انتهاء وقت المزاد حتى لو لم تتم تسويته بعد")
    void testHoldDepositAfterEndTime() {
        auction.setEndTime(LocalDateTime.now().minusSeconds(1));
        when(auctionRepository.findById(100L)).thenReturn(Optional.of(auction));

        assertThatThrownBy(() -> walletService.holdDeposit(1L, 100L))
                .isInstanceOf(AuctionClosedException.class);
        verify(walletRepository, never()).save(any());
        verify(depositHoldRepository, never()).save(any());
    }

    @Test
    @DisplayName("منع البائع من حجز تأمين على مزاده الخاص")
    void testHoldDepositSellerForbidden() {
        when(auctionRepository.findById(100L)).thenReturn(Optional.of(auction));

        assertThatThrownBy(() -> walletService.holdDeposit(seller.getId(), 100L))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    @DisplayName("فك حجز التأمين وإعادته للرصيد المتاح")
    void testReleaseDepositSuccess() {
        DepositHold hold = DepositHold.builder()
                .id(1L)
                .user(loser)
                .auction(auction)
                .amount(new BigDecimal("100.00"))
                .status(HoldStatus.HELD)
                .build();

        when(depositHoldRepository.findByUserIdAndAuctionId(3L, 100L)).thenReturn(Optional.of(hold));
        when(walletRepository.findByUserIdForUpdate(3L)).thenReturn(Optional.of(loserWallet));
        when(walletRepository.save(any(Wallet.class))).thenAnswer(inv -> inv.getArgument(0));
        when(depositHoldRepository.save(any(DepositHold.class))).thenAnswer(inv -> inv.getArgument(0));

        walletService.releaseDeposit(3L, 100L);

        assertThat(loserWallet.getAvailableBalance()).isEqualByComparingTo("300.00");
        assertThat(loserWallet.getHeldBalance()).isEqualByComparingTo("0.00");
        assertThat(hold.getStatus()).isEqualTo(HoldStatus.RELEASED);

        verify(walletTransactionRepository, times(1)).save(argThat(tx ->
                tx.getType() == TransactionType.UNHOLD &&
                tx.getAmount().compareTo(new BigDecimal("100.00")) == 0
        ));
    }

    @Test
    @DisplayName("تسوية المزاد بالكامل: خصم الفائز، عمولة المنصة 3%، دفع البائع، وفك حجز الخاسر")
    void testSettleAuctionCompleteSuccess() {
        // الفائز لديه 100 محجوزة ورصيد متاح 1000
        buyerWallet.setHeldBalance(new BigDecimal("100.00"));
        buyerWallet.setAvailableBalance(new BigDecimal("1000.00"));

        DepositHold winnerHold = DepositHold.builder()
                .id(11L)
                .user(buyer)
                .auction(auction)
                .amount(new BigDecimal("100.00"))
                .status(HoldStatus.HELD)
                .build();

        DepositHold loserHold = DepositHold.builder()
                .id(12L)
                .user(loser)
                .auction(auction)
                .amount(new BigDecimal("100.00"))
                .status(HoldStatus.HELD)
                .build();

        when(auctionRepository.findByIdForUpdate(100L)).thenReturn(Optional.of(auction));
        when(depositHoldRepository.findByUserIdAndAuctionId(1L, 100L)).thenReturn(Optional.of(winnerHold));
        when(depositHoldRepository.findByAuctionIdAndStatus(100L, HoldStatus.HELD)).thenReturn(List.of(winnerHold, loserHold));
        when(depositHoldRepository.findByUserIdAndAuctionId(3L, 100L)).thenReturn(Optional.of(loserHold));

        // ترتيب القفل
        when(walletRepository.findByUserIdForUpdate(1L)).thenReturn(Optional.of(buyerWallet));
        when(walletRepository.findByUserIdForUpdate(2L)).thenReturn(Optional.of(sellerWallet));
        when(walletRepository.findByUserIdForUpdate(3L)).thenReturn(Optional.of(loserWallet));

        when(walletRepository.save(any(Wallet.class))).thenAnswer(inv -> inv.getArgument(0));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        SettlementResponse response = walletService.settle(100L);

        // السعر النهائي = 800
        // التأمين المحجوز للفائز = 100 (تم تطبيقه)
        // المبلغ المتبقي لدفعه من الرصيد المتاح = 700
        // رصيد الفائز المتاح المتبقي = 1000 - 700 = 300
        // رصيد الفائز المحجوز المتبقي = 100 - 100 = 0
        assertThat(buyerWallet.getAvailableBalance()).isEqualByComparingTo("300.00");
        assertThat(buyerWallet.getHeldBalance()).isEqualByComparingTo("0.00");
        assertThat(winnerHold.getStatus()).isEqualTo(HoldStatus.APPLIED);

        // عمولة المنصة 3% من 800 = 24.0000
        // مستحقات البائع = 800 - 24 = 776.0000
        // رصيد البائع الجديد = 500 + 776 = 1276.00
        assertThat(response.getCommissionAmount()).isEqualByComparingTo("24.0000");
        assertThat(response.getSellerPayout()).isEqualByComparingTo("776.0000");
        assertThat(sellerWallet.getAvailableBalance()).isEqualByComparingTo("1276.0000");

        // الخاسر تم فك حجز مبلغه
        assertThat(loserWallet.getAvailableBalance()).isEqualByComparingTo("300.00");
        assertThat(loserWallet.getHeldBalance()).isEqualByComparingTo("0.00");
        assertThat(loserHold.getStatus()).isEqualTo(HoldStatus.RELEASED);

        // حالة المزاد COMPLETED
        assertThat(auction.getStatus()).isEqualTo(AuctionStatus.COMPLETED);
        assertThat(response.getStatus()).isEqualTo(AuctionStatus.COMPLETED);
    }

    @Test
    @DisplayName("تسوية مزاد بدون فائز تفك حجز جميع المشاركين")
    void testSettleAuctionWithoutWinner() {
        auction.setWinner(null);

        DepositHold loserHold = DepositHold.builder()
                .id(12L)
                .user(loser)
                .auction(auction)
                .amount(new BigDecimal("100.00"))
                .status(HoldStatus.HELD)
                .build();

        when(auctionRepository.findByIdForUpdate(100L)).thenReturn(Optional.of(auction));
        when(depositHoldRepository.findByAuctionIdAndStatus(100L, HoldStatus.HELD)).thenReturn(List.of(loserHold));
        when(depositHoldRepository.findByUserIdAndAuctionId(3L, 100L)).thenReturn(Optional.of(loserHold));
        when(walletRepository.findByUserIdForUpdate(3L)).thenReturn(Optional.of(loserWallet));
        when(walletRepository.save(any(Wallet.class))).thenAnswer(inv -> inv.getArgument(0));

        SettlementResponse response = walletService.settle(100L);

        assertThat(response.getStatus()).isEqualTo(AuctionStatus.ENDED);
        assertThat(response.getRefundedParticipantsCount()).isEqualTo(1);
        assertThat(loserWallet.getAvailableBalance()).isEqualByComparingTo("300.00");
        assertThat(loserWallet.getHeldBalance()).isEqualByComparingTo("0.00");
    }
}
