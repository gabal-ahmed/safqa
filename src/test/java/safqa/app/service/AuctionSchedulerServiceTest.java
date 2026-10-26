package safqa.app.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import safqa.app.enums.AuctionStatus;
import safqa.app.model.Auction;
import safqa.app.repository.AuctionRepository;
import safqa.app.webSocket.AuctionEventPublisher;

import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuctionSchedulerServiceTest {

    @Mock
    private AuctionRepository auctionRepository;

    @Mock
    private AuctionSettlementService auctionSettlementService;

    @Mock
    private AuctionEventPublisher auctionEventPublisher;

    @InjectMocks
    private AuctionSchedulerService auctionSchedulerService;

    private Auction scheduledAuction;
    private Auction expiredAuction;

    @BeforeEach
    void setUp() {
        scheduledAuction = Auction.builder()
                .id(101L)
                .status(AuctionStatus.SCHEDULED)
                .startTime(LocalDateTime.now().minusMinutes(1))
                .endTime(LocalDateTime.now().plusHours(2))
                .build();

        expiredAuction = Auction.builder()
                .id(102L)
                .status(AuctionStatus.ACTIVE)
                .startTime(LocalDateTime.now().minusHours(2))
                .endTime(LocalDateTime.now().minusMinutes(1))
                .build();
    }

    @Test
    @DisplayName("تفعيل المزادات المجدولة بنجاح عند حلول وقت بدايتها")
    void activateScheduledAuctions_Success() {
        when(auctionRepository.findScheduledToStart(eq(AuctionStatus.SCHEDULED), any(LocalDateTime.class)))
                .thenReturn(List.of(scheduledAuction));

        auctionSchedulerService.activateScheduledAuctions();

        assertThat(scheduledAuction.getStatus()).isEqualTo(AuctionStatus.ACTIVE);
        verify(auctionRepository, times(1)).save(scheduledAuction);
        verify(auctionEventPublisher, times(1)).publishAuctionStatusChange(eq(101L), eq(AuctionStatus.ACTIVE), anyString());
    }

    @Test
    @DisplayName("عدم تنفيذ أي شيء عند عدم وجود مزادات مجدولة حان وقتها")
    void activateScheduledAuctions_EmptyList() {
        when(auctionRepository.findScheduledToStart(eq(AuctionStatus.SCHEDULED), any(LocalDateTime.class)))
                .thenReturn(Collections.emptyList());

        auctionSchedulerService.activateScheduledAuctions();

        verify(auctionRepository, never()).save(any());
        verify(auctionEventPublisher, never()).publishAuctionStatusChange(anyLong(), any(), any());
    }

    @Test
    @DisplayName("تسوية المزادات المنتهية تلقائياً عند حلول وقت نهايتها")
    void settleExpiredAuctions_Success() {
        when(auctionRepository.findExpiredAuctions(eq(AuctionStatus.ACTIVE), any(LocalDateTime.class)))
                .thenReturn(List.of(expiredAuction));

        auctionSchedulerService.settleExpiredAuctions();

        verify(auctionSettlementService, times(1)).settleAuction(102L);
    }

    @Test
    @DisplayName("استمرار الـ Scheduler في معالجة باقي المزادات حتى لو فشل مزاد معين")
    void settleExpiredAuctions_ContinuesWhenOneFails() {
        Auction secondExpiredAuction = Auction.builder()
                .id(103L)
                .status(AuctionStatus.ACTIVE)
                .build();

        when(auctionRepository.findExpiredAuctions(eq(AuctionStatus.ACTIVE), any(LocalDateTime.class)))
                .thenReturn(List.of(expiredAuction, secondExpiredAuction));

        // محاكاة فشل تسوية المزاد الأول
        doThrow(new RuntimeException("Database timeout")).when(auctionSettlementService).settleAuction(102L);

        auctionSchedulerService.settleExpiredAuctions();

        // التأكد من استدعاء تسوية المزاد الثاني رغم فشل الأول
        verify(auctionSettlementService, times(1)).settleAuction(102L);
        verify(auctionSettlementService, times(1)).settleAuction(103L);
    }
}
