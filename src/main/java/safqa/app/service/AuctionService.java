package safqa.app.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import safqa.app.config.AuctionProperties;
import safqa.app.dto.AuctionLiveUpdateDto;
import safqa.app.dto.AuctionResponse;
import safqa.app.dto.CreateAuctionRequest;
import safqa.app.enums.AuctionStatus;
import safqa.app.exception.ResourceNotFoundException;
import safqa.app.mapper.AuctionMapper;
import safqa.app.model.Auction;
import safqa.app.model.Product;
import safqa.app.model.User;
import safqa.app.repository.AuctionRepository;
import safqa.app.repository.BidRepository;
import safqa.app.repository.ProductRepository;
import safqa.app.repository.UserRepository;
import safqa.app.webSocket.AuctionEventPublisher;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuctionService {

    private final AuctionRepository auctionRepository;
    private final ProductRepository productRepository;
    private final UserRepository userRepository;
    private final BidRepository bidRepository;
    private final WalletService walletService;
    private final AuctionProperties auctionProperties;
    private final AuctionMapper auctionMapper;
    private final AuctionEventPublisher auctionEventPublisher;

    /**
     * إنشاء مزاد جديد
     *
     * @param sellerId معرف البائع
     * @param request  بيانات إنشاء المزاد
     * @return استجابة المزاد المنشأ
     */
    @Transactional
    public AuctionResponse createAuction(Long sellerId, CreateAuctionRequest request) {
        log.info("Creating auction for sellerId: {}, productId: {}", sellerId, request.getProductId());

        User seller = userRepository.findById(sellerId)
                .orElseThrow(() -> new ResourceNotFoundException("المستخدم غير موجود برقم: " + sellerId));

        Product product = productRepository.findById(request.getProductId())
                .orElseThrow(() -> new ResourceNotFoundException("المنتج غير موجود برقم: " + request.getProductId()));

        if (!product.getSeller().getId().equals(sellerId)) {
            throw new IllegalArgumentException("لا يمكن إنشاء مزاد لمنتج لا تملكه");
        }

        // التحقق من عدم وجود مزاد نشط أو مجدول لنفس المنتج
        boolean alreadyInAuction = auctionRepository.existsByProductIdAndStatusIn(
                product.getId(),
                List.of(AuctionStatus.ACTIVE, AuctionStatus.SCHEDULED)
        );
        if (alreadyInAuction) {
            throw new IllegalStateException("هذا المنتج مرتبط بالفعل بمزاد نشط أو مجدول حالياً");
        }

        if (!request.getStartTime().isBefore(request.getEndTime())) {
            throw new IllegalArgumentException("وقت بداية المزاد يجب أن يكون قبل وقت نهايته");
        }

        // حساب مبلغ التأمين الافتراضي إذا لم يُحدد أو كان صفراً
        BigDecimal depositAmount = request.getDepositAmount();
        if (depositAmount == null || depositAmount.compareTo(BigDecimal.ZERO) <= 0) {
            BigDecimal depositRate = auctionProperties.getDefaultDepositPercentage() != null
                    ? auctionProperties.getDefaultDepositPercentage()
                    : new BigDecimal("0.10");
            depositAmount = request.getStartingPrice().multiply(depositRate).setScale(4, RoundingMode.HALF_UP);
        }

        LocalDateTime now = LocalDateTime.now();
        AuctionStatus initialStatus = request.getStartTime().isBefore(now) || request.getStartTime().isEqual(now)
                ? AuctionStatus.ACTIVE
                : AuctionStatus.SCHEDULED;

        Auction auction = Auction.builder()
                .product(product)
                .seller(seller)
                .startingPrice(request.getStartingPrice())
                .currentPrice(request.getStartingPrice())
                .minBidIncrement(request.getMinBidIncrement())
                .depositAmount(depositAmount)
                .status(initialStatus)
                .startTime(request.getStartTime())
                .endTime(request.getEndTime())
                .build();

        Auction savedAuction = auctionRepository.save(auction);
        log.info("Auction created successfully with id: {}, status: {}", savedAuction.getId(), savedAuction.getStatus());

        return auctionMapper.toResponse(savedAuction);
    }

    /**
     * جلب قائمة المزادات النشطة مع Pagination
     */
    @Transactional(readOnly = true)
    public Page<AuctionResponse> getActiveAuctions(Pageable pageable) {
        return auctionRepository.findByStatus(AuctionStatus.ACTIVE, pageable)
                .map(auctionMapper::toResponse);
    }

    /**
     * جلب تفاصيل مزاد معين بالمعرف
     */
    @Transactional(readOnly = true)
    public AuctionResponse getAuctionDetails(Long id) {
        Auction auction = auctionRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("المزاد غير موجود برقم: " + id));
        return auctionMapper.toResponse(auction);
    }

    /**
     * إلغاء المزاد وفك حجز مبالغ التأمين للمشاركين
     *
     * @param auctionId معرف المزاد
     * @param userId    معرف المستخدم الطالب للإلغاء
     * @param isAdmin   هل المستخدم يملك صلاحية المسؤول
     * @return بيانات المزاد بعد الإلغاء
     */
    @Transactional
    public AuctionResponse cancelAuction(Long auctionId, Long userId, boolean isAdmin) {
        log.info("Attempting to cancel auction: {} by user: {} (isAdmin: {})", auctionId, userId, isAdmin);

        Auction auction = auctionRepository.findByIdForUpdate(auctionId)
                .orElseThrow(() -> new ResourceNotFoundException("المزاد غير موجود برقم: " + auctionId));

        if (!auction.getSeller().getId().equals(userId) && !isAdmin) {
            throw new IllegalStateException("ليس لديك صلاحية إلغاء هذا المزاد");
        }

        if (auction.getStatus() == AuctionStatus.CANCELLED) {
            throw new IllegalStateException("المزاد ملغي بالفعل");
        }

        if (auction.getStatus() == AuctionStatus.COMPLETED || auction.getStatus() == AuctionStatus.ENDED) {
            throw new IllegalStateException("لا يمكن إلغاء مزاد منتهٍ أو تمت تسويته");
        }

        // إذا كان هناك مزايدات بالفعل، يمنع البائع العادي من الإلغاء لحماية المزايدين (ويسمح للمسؤول فقط)
        long bidCount = bidRepository.countByAuctionId(auctionId);
        if (bidCount > 0 && !isAdmin) {
            throw new IllegalStateException("لا يمكن للبائع إلغاء المزاد بعد بدء المزايدات الفعلية عليه");
        }

        auction.setStatus(AuctionStatus.CANCELLED);
        Auction savedAuction = auctionRepository.save(auction);

        // فك حجز مبالغ التأمين لجميع المشاركين
        int releasedDeposits = walletService.releaseLosingDeposits(auctionId, null);
        log.info("Auction {} cancelled successfully. Released {} deposit holds.", auctionId, releasedDeposits);

        // بث تحديث إلغاء المزاد عبر WebSocket
        auctionEventPublisher.publishAuctionUpdate(auctionId, AuctionLiveUpdateDto.builder()
                .auctionId(auctionId)
                .currentPrice(auction.getCurrentPrice())
                .minNextBid(BigDecimal.ZERO)
                .endTime(auction.getEndTime())
                .extended(false)
                .timestamp(LocalDateTime.now())
                .build());

        return auctionMapper.toResponse(savedAuction);
    }

    /**
     * جلب مزادات بائع معين مع Pagination
     */
    @Transactional(readOnly = true)
    public Page<AuctionResponse> getAuctionsBySeller(Long sellerId, Pageable pageable) {
        return auctionRepository.findBySellerId(sellerId, pageable)
                .map(auctionMapper::toResponse);
    }

    /**
     * بدء مزاد مجدول يدوياً أو عبر الـ Scheduler
     */
    @Transactional
    public AuctionResponse startAuction(Long auctionId) {
        Auction auction = auctionRepository.findByIdForUpdate(auctionId)
                .orElseThrow(() -> new ResourceNotFoundException("المزاد غير موجود برقم: " + auctionId));

        if (auction.getStatus() != AuctionStatus.SCHEDULED) {
            throw new IllegalStateException("لا يمكن بدء مزاد ليس في حالة SCHEDULED (الحالة الحالية: " + auction.getStatus() + ")");
        }

        auction.setStatus(AuctionStatus.ACTIVE);
        Auction saved = auctionRepository.save(auction);
        log.info("Auction {} has been started (status is now ACTIVE)", auctionId);

        return auctionMapper.toResponse(saved);
    }
}
