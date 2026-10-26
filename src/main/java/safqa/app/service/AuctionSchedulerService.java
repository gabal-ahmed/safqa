package safqa.app.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import safqa.app.enums.AuctionStatus;
import safqa.app.model.Auction;
import safqa.app.repository.AuctionRepository;
import safqa.app.webSocket.AuctionEventPublisher;

import java.time.LocalDateTime;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuctionSchedulerService {

    private final AuctionRepository auctionRepository;
    private final AuctionSettlementService auctionSettlementService;
    private final AuctionEventPublisher auctionEventPublisher;

    /**
     * مهمة دورية مجدولة: تفعيل المزادات المجدولة فور حلول وقت بدايتها (SCHEDULED -> ACTIVE)
     * تعمل كل 5 ثوانٍ تلقائياً
     */
    @Scheduled(fixedDelayString = "${auction.scheduler.activation-interval-ms:5000}")
    @Transactional
    public void activateScheduledAuctions() {
        LocalDateTime now = LocalDateTime.now();
        List<Auction> readyToStart = auctionRepository.findScheduledToStart(AuctionStatus.SCHEDULED, now);

        if (!readyToStart.isEmpty()) {
            log.info("Found {} scheduled auctions ready to be activated at {}", readyToStart.size(), now);
        }

        for (Auction auction : readyToStart) {
            try {
                auction.setStatus(AuctionStatus.ACTIVE);
                auctionRepository.save(auction);
                log.info("Auction {} has been activated (Status: ACTIVE). StartTime: {}, EndTime: {}",
                        auction.getId(), auction.getStartTime(), auction.getEndTime());

                // بث إشعار WebSocket بانطلاق المزاد للمشتركين
                auctionEventPublisher.publishAuctionStatusChange(
                        auction.getId(),
                        AuctionStatus.ACTIVE,
                        "تم بدء المزاد رسمياً! المزايدة متاحة الآن."
                );
            } catch (Exception e) {
                log.error("Failed to activate scheduled auction with id {}: {}", auction.getId(), e.getMessage());
            }
        }
    }

    /**
     * مهمة دورية مجدولة: فحص وإغلاق وتسوية المزادات المنتهية فور حلول وقت نهايتها (ACTIVE -> ENDED / COMPLETED)
     * تعمل كل 5 ثوانٍ تلقائياً
     */
    @Scheduled(fixedDelayString = "${auction.scheduler.settlement-interval-ms:5000}")
    public void settleExpiredAuctions() {
        LocalDateTime now = LocalDateTime.now();
        List<Auction> expiredAuctions = auctionRepository.findExpiredAuctions(AuctionStatus.ACTIVE, now);

        if (!expiredAuctions.isEmpty()) {
            log.info("Found {} expired auctions ready for settlement at {}", expiredAuctions.size(), now);
        }

        for (Auction auction : expiredAuctions) {
            try {
                log.info("Triggering automatic settlement for expired auction: {}", auction.getId());
                auctionSettlementService.settleAuction(auction.getId());
            } catch (Exception e) {
                log.error("Error occurred during scheduled settlement of auction {}: {}",
                        auction.getId(), e.getMessage(), e);
            }
        }
    }
}
