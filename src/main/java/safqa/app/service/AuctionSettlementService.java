package safqa.app.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import safqa.app.dto.AuctionSettlementNotificationDto;
import safqa.app.dto.SettlementResponse;
import safqa.app.enums.AuctionStatus;
import safqa.app.exception.ResourceNotFoundException;
import safqa.app.lock.DistributedLockService;
import safqa.app.model.Auction;
import safqa.app.model.Bid;
import safqa.app.repository.AuctionRepository;
import safqa.app.repository.BidRepository;
import safqa.app.webSocket.AuctionEventPublisher;

import java.time.LocalDateTime;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuctionSettlementService {

    private final AuctionRepository auctionRepository;
    private final BidRepository bidRepository;
    private final WalletService walletService;
    private final DistributedLockService distributedLockService;
    private final AuctionEventPublisher auctionEventPublisher;

    private static final String LOCK_KEY_PREFIX = "auction:lock:";

    /**
     * إنهاء المزاد وتحديد الفائز وتوزيع المستحقات وفك حجز الودائع للمشاركين الآخرين
     * تتم العملية بالكامل تحت حماية القفل الموزع Redisson لضمان عدم حدوث أي تضارب
     *
     * @param auctionId معرف المزاد المراد تسويته
     * @return استجابة نتيجة التسوية المالية
     */
    public SettlementResponse settleAuction(Long auctionId) {
        String lockKey = LOCK_KEY_PREFIX + auctionId;
        log.info("Initiating settlement for auction: {} under distributed lock: {}", auctionId, lockKey);

        return distributedLockService.executeWithLock(lockKey, () -> {
            Auction auction = auctionRepository.findByIdWithAssociations(auctionId)
                    .orElseThrow(() -> new ResourceNotFoundException("المزاد غير موجود برقم: " + auctionId));

            if (auction.getStatus() == AuctionStatus.COMPLETED) {
                log.warn("Auction {} is already completed. Skipping settlement.", auctionId);
                return SettlementResponse.builder()
                        .auctionId(auctionId)
                        .status(AuctionStatus.COMPLETED)
                        .finalPrice(auction.getCurrentPrice())
                        .settledAt(LocalDateTime.now())
                        .message("تمت تسوية هذا المزاد مسبقاً")
                        .build();
            }

            if (auction.getStatus() == AuctionStatus.CANCELLED) {
                log.warn("Auction {} was cancelled. Skipping settlement.", auctionId);
                return SettlementResponse.builder()
                        .auctionId(auctionId)
                        .status(AuctionStatus.CANCELLED)
                        .settledAt(LocalDateTime.now())
                        .message("المزاد ملغي، لا يمكن تسويته")
                        .build();
            }

            // 1. تحديد وتثبيت الفائز من أعلى مزايدة مسجلة
            Optional<Bid> topBidOpt = bidRepository.findTopByAuctionIdOrderByAmountDesc(auctionId);
            if (topBidOpt.isPresent()) {
                Bid topBid = topBidOpt.get();
                auction.setWinner(topBid.getBidder());
                auction.setCurrentPrice(topBid.getAmount());
                auctionRepository.save(auction);
                log.info("Auction {} winner confirmed: user {} with amount {}",
                        auctionId, topBid.getBidder().getId(), topBid.getAmount());
            } else {
                log.info("Auction {} concluded with no bids.", auctionId);
            }

            // 2. تنفيذ التسوية المالية عبر WalletService (تحويل المستحقات، خصم الرصيد، وفك حجز الخاسرين)
            SettlementResponse settlementResponse = walletService.settle(auctionId);

            // 3. بث إشعار WebSocket بانتهاء وتسوية المزاد للمشتركين
            AuctionSettlementNotificationDto notification = AuctionSettlementNotificationDto.builder()
                    .auctionId(auctionId)
                    .auctionTitle(auction.getProduct() != null ? auction.getProduct().getTitle() : "المزاد #" + auctionId)
                    .status(settlementResponse.getStatus())
                    .winnerId(settlementResponse.getWinnerId())
                    .winnerName(auction.getWinner() != null ? auction.getWinner().getFullName() : null)
                    .finalPrice(settlementResponse.getFinalPrice())
                    .message(settlementResponse.getMessage())
                    .settledAt(LocalDateTime.now())
                    .build();

            auctionEventPublisher.publishAuctionSettled(notification);

            log.info("Settlement completed for auction {}. Final status: {}", auctionId, settlementResponse.getStatus());
            return settlementResponse;
        });
    }
}
