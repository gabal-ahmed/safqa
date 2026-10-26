package safqa.app.service;

import lombok.Builder;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import safqa.app.config.AuctionProperties;
import safqa.app.dto.AuctionLiveUpdateDto;
import safqa.app.dto.BidResponse;
import safqa.app.dto.OutbidNotificationDto;
import safqa.app.dto.PlaceBidRequest;
import safqa.app.enums.AuctionStatus;
import safqa.app.enums.HoldStatus;
import safqa.app.exception.AuctionClosedException;
import safqa.app.exception.BidTooLowException;
import safqa.app.exception.ResourceNotFoundException;
import safqa.app.lock.DistributedLockService;
import safqa.app.mapper.BidMapper;
import safqa.app.model.Auction;
import safqa.app.model.Bid;
import safqa.app.model.User;
import safqa.app.repository.AuctionRepository;
import safqa.app.repository.BidRepository;
import safqa.app.repository.DepositHoldRepository;
import safqa.app.repository.UserRepository;
import safqa.app.webSocket.AuctionEventPublisher;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class BidService {

    private final DistributedLockService distributedLockService;
    private final AuctionRepository auctionRepository;
    private final BidRepository bidRepository;
    private final UserRepository userRepository;
    private final DepositHoldRepository depositHoldRepository;
    private final WalletService walletService;
    private final AuctionProperties auctionProperties;
    private final BidMapper bidMapper;
    private final AuctionEventPublisher auctionEventPublisher;
    private final PlatformTransactionManager transactionManager;

    private static final String LOCK_KEY_PREFIX = "auction:lock:";

    /**
     * تنفيذ المزايدة مع حيازة القفل الموزع Redisson لمنع التضارب اللحظي (Race Conditions)
     * وضمان التزام قاعدة البيانات قبل إطلاق الإشعارات وفك القفل.
     *
     * @param bidderId معرف المزايد
     * @param request  طلب المزايدة
     * @return استجابة المزايدة المسجلة
     */
    public BidResponse placeBid(Long bidderId, PlaceBidRequest request) {
        String lockKey = LOCK_KEY_PREFIX + request.getAuctionId();
        log.info("Processing bid placement for user: {} on auction: {} with amount: {}",
                bidderId, request.getAuctionId(), request.getAmount());

        // 1. حيازة القفل الموزع عبر Redisson لكل مزاد
        return distributedLockService.executeWithLock(lockKey, () -> {
            // 2. تنفيذ العملية داخل معاملة قاعدة بيانات مخصصة تضمن الـ Commit قبل فك القفل الموزع
            TransactionTemplate transactionTemplate = new TransactionTemplate(transactionManager);
            BidExecutionResult result = transactionTemplate.execute(status -> doProcessBid(bidderId, request));

            if (result == null) {
                throw new IllegalStateException("فشلت عملية معالجة المزايدة");
            }

            // 3. إرسال الإشعارات وتحديثات الـ WebSocket بعد نجاح وثبات المعاملة في قاعدة البيانات
            notifyAfterCommit(result);

            return result.getBidResponse();
        });
    }

    /**
     * المعالجة المنطقية والتحقق من شروط المزايدة وتحديث المزاد والـ Anti-Sniping داخل المعاملة
     */
    private BidExecutionResult doProcessBid(Long bidderId, PlaceBidRequest request) {
        Long auctionId = request.getAuctionId();
        BigDecimal bidAmount = request.getAmount();
        LocalDateTime now = LocalDateTime.now();

        // أ. التحقق من وجود المزاد
        Auction auction = auctionRepository.findById(auctionId)
                .orElseThrow(() -> new ResourceNotFoundException("المزاد غير موجود برقم: " + auctionId));

        // ب. التحقق من حالة المزاد
        if (auction.getStatus() != AuctionStatus.ACTIVE) {
            throw new AuctionClosedException("المزاد ليس نشطاً للمزايدة (الحالة الحالية: " + auction.getStatus() + ")");
        }

        // ج. التحقق من وقت المزاد
        if (now.isAfter(auction.getEndTime())) {
            auction.setStatus(AuctionStatus.ENDED);
            auctionRepository.save(auction);
            throw new AuctionClosedException("انتهى وقت المزاد المحدد بالفعل");
        }

        if (now.isBefore(auction.getStartTime())) {
            throw new AuctionClosedException("المزاد لم يبدأ بعد (يبدأ في: " + auction.getStartTime() + ")");
        }

        // د. منع صاحب المزاد (البائع) من المزايدة على سلعته
        if (auction.getSeller() != null && auction.getSeller().getId().equals(bidderId)) {
            throw new IllegalStateException("لا يمكن للبائع المزايدة على مزاده الخاص");
        }

        // هـ. جلب أعلى مزايدة سابقة والتحقق من عدم مزايدة المستخدم ضد نفسه
        Optional<Bid> topBidOpt = bidRepository.findTopByAuctionIdOrderByAmountDesc(auctionId);
        if (topBidOpt.isPresent() && topBidOpt.get().getBidder().getId().equals(bidderId)) {
            throw new IllegalStateException("أنت صاحب أعلى مزايدة حالية بالفعل");
        }

        // و. التحقق من قيمة المزايدة والحد الأدنى للزيادة
        BigDecimal currentPrice = auction.getCurrentPrice() != null ? auction.getCurrentPrice() : auction.getStartingPrice();
        BigDecimal minIncrement = auction.getMinBidIncrement() != null ? auction.getMinBidIncrement() : BigDecimal.ONE;

        BigDecimal minRequiredBid;
        if (topBidOpt.isPresent()) {
            minRequiredBid = currentPrice.add(minIncrement);
        } else {
            // أول مزايدة: يجب ألا تقل عن السعر الابتدائي
            minRequiredBid = auction.getStartingPrice();
        }

        if (bidAmount.compareTo(minRequiredBid) < 0) {
            throw new BidTooLowException("مبلغ المزايدة (" + bidAmount + ") أقل من الحد الأدنى المطلوب (" + minRequiredBid + ")");
        }

        // ز. تأمين الرصيد: التحقق من حجز مبلغ التأمين أو حجزه تلقائياً من المحفظة
        boolean hasHeldDeposit = depositHoldRepository.existsByUserIdAndAuctionIdAndStatus(bidderId, auctionId, HoldStatus.HELD);
        if (!hasHeldDeposit) {
            log.info("Holding deposit automatically for bidder: {} on auction: {}", bidderId, auctionId);
            walletService.holdDeposit(bidderId, auctionId);
        }

        // ح. جلب كيان المستخدم وتسجيل المزايدة الجديدة
        User bidder = userRepository.findById(bidderId)
                .orElseThrow(() -> new ResourceNotFoundException("المستخدم غير موجود برقم: " + bidderId));

        Bid newBid = Bid.builder()
                .auction(auction)
                .bidder(bidder)
                .amount(bidAmount)
                .build();
        Bid savedBid = bidRepository.save(newBid);

        // ط. تحديث السعر الحالي للمزاد والمزايد الفائز الحالي
        auction.setCurrentPrice(bidAmount);
        auction.setWinner(bidder);

        // ي. معالجة الـ Anti-Sniping (تمديد وقت المزاد إذا تمت مزايدة في آخر ثوانٍ)
        boolean isExtended = false;
        long secondsRemaining = Duration.between(now, auction.getEndTime()).getSeconds();
        int snipingWindow = auctionProperties.getSnipingWindowSeconds();

        if (secondsRemaining >= 0 && secondsRemaining <= snipingWindow) {
            int extensionSeconds = auctionProperties.getExtensionSeconds();
            LocalDateTime newEndTime = auction.getEndTime().plusSeconds(extensionSeconds);
            auction.setEndTime(newEndTime);
            isExtended = true;
            log.info("Anti-sniping triggered for auction {}: extended by {}s. New end time: {}",
                    auctionId, extensionSeconds, newEndTime);
        }

        Auction savedAuction = auctionRepository.save(auction);
        log.info("Bid placed successfully. BidId: {}, AuctionId: {}, Amount: {}, NewEndTime: {}",
                savedBid.getId(), auctionId, bidAmount, savedAuction.getEndTime());

        // جمع معلومات الإشعارات
        User previousBidder = topBidOpt.map(Bid::getBidder).orElse(null);

        return BidExecutionResult.builder()
                .bidResponse(bidMapper.toResponse(savedBid))
                .auctionId(auctionId)
                .auctionTitle(auction.getProduct() != null ? auction.getProduct().getTitle() : "المزاد #" + auctionId)
                .newAmount(bidAmount)
                .newBidderName(bidder.getFullName())
                .newBidderId(bidderId)
                .endTime(savedAuction.getEndTime())
                .extended(isExtended)
                .previousBidderId(previousBidder != null ? previousBidder.getId() : null)
                .minNextBid(bidAmount.add(minIncrement))
                .build();
    }

    /**
     * إرسال تنبيهات الـ WebSocket والـ Outbid بعد اكتمال الـ Transaction
     */
    private void notifyAfterCommit(BidExecutionResult result) {
        // 1. إرسال تنبيه Outbid للمستخدم السابق إذا وجد وكان مختلفاً عن المزايد الجديد
        if (result.getPreviousBidderId() != null && !result.getPreviousBidderId().equals(result.getNewBidderId())) {
            OutbidNotificationDto outbidDto = OutbidNotificationDto.builder()
                    .auctionId(result.getAuctionId())
                    .auctionTitle(result.getAuctionTitle())
                    .newAmount(result.getNewAmount())
                    .newBidderName(result.getNewBidderName())
                    .outbidAt(LocalDateTime.now())
                    .message("تم تخطي مزايدتك في مزاد [" + result.getAuctionTitle() + "] بسعر جديد: " + result.getNewAmount())
                    .build();
            auctionEventPublisher.notifyOutbid(result.getPreviousBidderId(), outbidDto);
        }

        // 2. بث تحديث المزاد الحي عبر WebSocket للمشتركين
        AuctionLiveUpdateDto liveUpdate = AuctionLiveUpdateDto.builder()
                .auctionId(result.getAuctionId())
                .currentPrice(result.getNewAmount())
                .minNextBid(result.getMinNextBid())
                .highestBidderId(result.getNewBidderId())
                .highestBidderName(result.getNewBidderName())
                .endTime(result.getEndTime())
                .extended(result.isExtended())
                .timestamp(LocalDateTime.now())
                .build();
        auctionEventPublisher.publishAuctionUpdate(result.getAuctionId(), liveUpdate);
    }

    /**
     * جلب سجل المزايدات لمزاد معين مع Pagination
     */
    @Transactional(readOnly = true)
    public Page<BidResponse> getAuctionBids(Long auctionId, Pageable pageable) {
        return bidRepository.findByAuctionIdOrderByCreatedAtDesc(auctionId, pageable)
                .map(bidMapper::toResponse);
    }

    /**
     * جلب جميع المزايدات لمزاد معين مرتبة تنازلياً حسب تاريخ الإنشاء
     */
    @Transactional(readOnly = true)
    public List<BidResponse> getAuctionBidsList(Long auctionId) {
        return bidRepository.findByAuctionIdOrderByCreatedAtDesc(auctionId)
                .stream()
                .map(bidMapper::toResponse)
                .toList();
    }

    /**
     * جلب أعلى مزايدة لمزاد معين
     */
    @Transactional(readOnly = true)
    public Optional<BidResponse> getHighestBid(Long auctionId) {
        return bidRepository.findTopByAuctionIdOrderByAmountDesc(auctionId)
                .map(bidMapper::toResponse);
    }

    /**
     * كائن داخلي لنقل بيانات نتيجة تنفيذ المزايدة للإشعارات
     */
    @Getter
    @Builder
    private static class BidExecutionResult {
        private final BidResponse bidResponse;
        private final Long auctionId;
        private final String auctionTitle;
        private final BigDecimal newAmount;
        private final String newBidderName;
        private final Long newBidderId;
        private final LocalDateTime endTime;
        private final boolean extended;
        private final Long previousBidderId;
        private final BigDecimal minNextBid;
    }
}
