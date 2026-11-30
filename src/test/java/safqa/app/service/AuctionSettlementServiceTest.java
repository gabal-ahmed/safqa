package safqa.app.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import safqa.app.dto.AuctionSettlementNotificationDto;
import safqa.app.dto.SettlementResponse;
import safqa.app.enums.AuctionStatus;
import safqa.app.enums.Role;
import safqa.app.lock.DistributedLockService;
import safqa.app.model.Auction;
import safqa.app.model.Bid;
import safqa.app.model.Product;
import safqa.app.model.User;
import safqa.app.repository.AuctionRepository;
import safqa.app.repository.BidRepository;
import safqa.app.webSocket.AuctionEventPublisher;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Optional;
import java.util.function.Supplier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuctionSettlementServiceTest {

    @Mock
    private AuctionRepository auctionRepository;

    @Mock
    private BidRepository bidRepository;

    @Mock
    private WalletService walletService;

    @Mock
    private DistributedLockService distributedLockService;

    @Mock
    private AuctionEventPublisher auctionEventPublisher;

    @InjectMocks
    private AuctionSettlementService auctionSettlementService;

    private User seller;
    private User winner;
    private Auction auction;

    @BeforeEach
    void setUp() {
        seller = User.builder().id(1L).fullName("البائع").role(Role.USER).build();
        winner = User.builder().id(2L).fullName("الفائز").role(Role.USER).build();

        Product product = Product.builder().id(10L).title("جهاز نادر").seller(seller).build();

        auction = Auction.builder()
                .id(100L)
                .product(product)
                .seller(seller)
                .startingPrice(new BigDecimal("500"))
                .currentPrice(new BigDecimal("1000"))
                .status(AuctionStatus.ACTIVE)
                .startTime(LocalDateTime.now().minusHours(2))
                .endTime(LocalDateTime.now().minusMinutes(5))
                .build();

        // تمرير تنفيذ القفل مباشرة للاختبار
        lenient().when(distributedLockService.executeWithLock(anyString(), any(Supplier.class))).thenAnswer(inv -> {
            Supplier<?> task = inv.getArgument(1);
            return task.get();
        });
    }

    @Test
    @DisplayName("تسوية المزاد بنجاح بوجود فائز وبث الإشعار عبر WebSocket")
    void settleAuction_WithWinner_Success() {
        Bid topBid = Bid.builder().id(501L).auction(auction).bidder(winner).amount(new BigDecimal("1000")).build();

        SettlementResponse expectedResponse = SettlementResponse.builder()
                .auctionId(100L)
                .status(AuctionStatus.COMPLETED)
                .winnerId(2L)
                .sellerId(1L)
                .finalPrice(new BigDecimal("1000"))
                .commissionAmount(new BigDecimal("30"))
                .sellerPayout(new BigDecimal("970"))
                .refundedParticipantsCount(2)
                .settledAt(LocalDateTime.now())
                .message("تمت التسوية بنجاح")
                .build();

        when(auctionRepository.findByIdWithAssociations(100L)).thenReturn(Optional.of(auction));
        when(bidRepository.findTopByAuctionIdOrderByAmountDesc(100L)).thenReturn(Optional.of(topBid));
        when(walletService.settle(100L)).thenReturn(expectedResponse);

        SettlementResponse response = auctionSettlementService.settleAuction(100L);

        assertThat(response).isNotNull();
        assertThat(response.getStatus()).isEqualTo(AuctionStatus.COMPLETED);
        assertThat(response.getWinnerId()).isEqualTo(2L);
        assertThat(response.getFinalPrice()).isEqualByComparingTo("1000");

        org.mockito.ArgumentCaptor<AuctionSettlementNotificationDto> notificationCaptor =
                org.mockito.ArgumentCaptor.forClass(AuctionSettlementNotificationDto.class);
        verify(walletService, times(1)).settle(100L);
        verify(auctionRepository, times(1)).findByIdWithAssociations(100L);
        verify(bidRepository, times(1)).findTopByAuctionIdOrderByAmountDesc(100L);
        verify(auctionEventPublisher, times(1)).publishAuctionSettled(notificationCaptor.capture());
        assertThat(notificationCaptor.getValue().getAuctionTitle()).isEqualTo("جهاز نادر");
        assertThat(notificationCaptor.getValue().getWinnerName()).isEqualTo("الفائز");
    }

    @Test
    @DisplayName("تسوية المزاد بنجاح عند عدم وجود أي مزايدات")
    void settleAuction_NoBids_Success() {
        SettlementResponse expectedResponse = SettlementResponse.builder()
                .auctionId(100L)
                .status(AuctionStatus.ENDED)
                .refundedParticipantsCount(1)
                .settledAt(LocalDateTime.now())
                .message("تم إغلاق المزاد بدون فائز وفك حجز مبالغ التأمين")
                .build();

        when(auctionRepository.findByIdWithAssociations(100L)).thenReturn(Optional.of(auction));
        when(bidRepository.findTopByAuctionIdOrderByAmountDesc(100L)).thenReturn(Optional.empty());
        when(walletService.settle(100L)).thenReturn(expectedResponse);

        SettlementResponse response = auctionSettlementService.settleAuction(100L);

        assertThat(response).isNotNull();
        assertThat(response.getStatus()).isEqualTo(AuctionStatus.ENDED);
        verify(walletService, times(1)).settle(100L);
        verify(auctionEventPublisher, times(1)).publishAuctionSettled(any(AuctionSettlementNotificationDto.class));
    }

    @Test
    @DisplayName("تخطي التسوية إذا كان المزاد مكتملاً مسبقاً")
    void settleAuction_AlreadyCompleted_Skipped() {
        auction.setStatus(AuctionStatus.COMPLETED);

        when(auctionRepository.findByIdWithAssociations(100L)).thenReturn(Optional.of(auction));

        SettlementResponse response = auctionSettlementService.settleAuction(100L);

        assertThat(response.getStatus()).isEqualTo(AuctionStatus.COMPLETED);
        verify(walletService, never()).settle(anyLong());
        verify(auctionEventPublisher, never()).publishAuctionSettled(any());
    }

    @Test
    @DisplayName("تخطي التسوية إذا كان المزاد ملغياً")
    void settleAuction_Cancelled_Skipped() {
        auction.setStatus(AuctionStatus.CANCELLED);

        when(auctionRepository.findByIdWithAssociations(100L)).thenReturn(Optional.of(auction));

        SettlementResponse response = auctionSettlementService.settleAuction(100L);

        assertThat(response.getStatus()).isEqualTo(AuctionStatus.CANCELLED);
        verify(walletService, never()).settle(anyLong());
    }
}
