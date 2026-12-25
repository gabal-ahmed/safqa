package safqa.app.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import safqa.app.config.AuctionProperties;
import safqa.app.dto.AuctionBidCountProjection;
import safqa.app.dto.AuctionLiveUpdateDto;
import safqa.app.dto.AuctionResponse;
import safqa.app.dto.CreateAuctionRequest;
import safqa.app.dto.ProductImageProjection;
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
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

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
     * إنشاء مزاد جديد. أي مستخدم مسجل دخوله يمكنه إنشاء مزاد لمنتج يملكه.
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

        return auctionMapper.toResponse(savedAuction, 0L);
    }

    @Transactional(readOnly = true)
    public Page<AuctionResponse> getActiveAuctions(Pageable pageable) {
        return getActiveAuctions(pageable, null);
    }

    /** جلب المزادات النشطة التي لم ينتهِ وقتها (حتى قبل تسويتها) مع Pagination وتصفية اختيارية حسب الفئة. */
    @Transactional(readOnly = true)
    public Page<AuctionResponse> getActiveAuctions(Pageable pageable, String category) {
        String normalizedCategory = normalizeCategory(category);
        return toResponsePage(auctionRepository.findActiveWithAssociations(
                AuctionStatus.ACTIVE, LocalDateTime.now(), normalizedCategory, pageable));
    }

    /** جلب تفاصيل مزاد معين بالمعرف مع كل الحقول المطلوبة للواجهة. */
    @Transactional(readOnly = true)
    public AuctionResponse getAuctionDetails(Long id) {
        Auction auction = auctionRepository.findByIdWithDetails(id)
                .orElseThrow(() -> new ResourceNotFoundException("المزاد غير موجود برقم: " + id));
        return auctionMapper.toResponse(auction, bidRepository.countByAuctionId(id));
    }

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

        long bidCount = bidRepository.countByAuctionId(auctionId);
        if (bidCount > 0 && !isAdmin) {
            throw new IllegalStateException("لا يمكن للبائع إلغاء المزاد بعد بدء المزايدات الفعلية عليه");
        }

        auction.setStatus(AuctionStatus.CANCELLED);
        Auction savedAuction = auctionRepository.save(auction);

        int releasedDeposits = walletService.releaseLosingDeposits(auctionId, null);
        log.info("Auction {} cancelled successfully. Released {} deposit holds.", auctionId, releasedDeposits);

        auctionEventPublisher.publishAuctionUpdate(auctionId, AuctionLiveUpdateDto.builder()
                .auctionId(auctionId)
                .currentPrice(auction.getCurrentPrice())
                .minNextBid(BigDecimal.ZERO)
                .endTime(auction.getEndTime())
                .extended(false)
                .timestamp(LocalDateTime.now())
                .build());

        return auctionMapper.toResponse(savedAuction, bidCount);
    }

    /** مزادات بائع معين مع Pagination. */
    @Transactional(readOnly = true)
    public Page<AuctionResponse> getAuctionsBySeller(Long sellerId, Pageable pageable) {
        return toResponsePage(auctionRepository.findBySellerIdWithAssociations(sellerId, pageable));
    }

    /** كل المزادات للوحة المسؤول، مع تصفية اختيارية حسب الحالة. */
    @Transactional(readOnly = true)
    public Page<AuctionResponse> getAllAuctions(Pageable pageable) {
        return getAllAuctions(pageable, null);
    }

    @Transactional(readOnly = true)
    public Page<AuctionResponse> getAllAuctions(Pageable pageable, AuctionStatus status) {
        return toResponsePage(auctionRepository.findAllWithAssociations(status, pageable));
    }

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

        return auctionMapper.toResponse(saved, bidRepository.countByAuctionId(auctionId));
    }

    private String normalizeCategory(String category) {
        if (category == null || category.isBlank()) {
            return null;
        }
        return category.trim();
    }

    /**
     * يحوّل صفحة المزادات دون استعلامات متكررة لكل صف: عدّاد المزايدات والصور يُجلبان دفعة واحدة.
     */
    private Page<AuctionResponse> toResponsePage(Page<Auction> auctions) {
        List<Auction> content = auctions.getContent();
        if (content.isEmpty()) {
            return auctions.map(auction -> auctionMapper.toResponse(auction, 0L, List.of()));
        }

        Set<Long> auctionIds = content.stream()
                .map(Auction::getId)
                .filter(java.util.Objects::nonNull)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        Set<Long> productIds = content.stream()
                .map(Auction::getProduct)
                .filter(java.util.Objects::nonNull)
                .map(Product::getId)
                .filter(java.util.Objects::nonNull)
                .collect(Collectors.toCollection(LinkedHashSet::new));

        Map<Long, Long> bidCounts = bidCounts(auctionIds);
        Map<Long, List<String>> imagesByProduct = imagesByProduct(productIds);

        return auctions.map(auction -> {
            Long productId = auction.getProduct() != null ? auction.getProduct().getId() : null;
            List<String> images = productId != null
                    ? imagesByProduct.getOrDefault(productId, List.of())
                    : List.of();
            return auctionMapper.toResponse(
                    auction,
                    bidCounts.getOrDefault(auction.getId(), 0L),
                    images);
        });
    }

    private Map<Long, Long> bidCounts(Set<Long> auctionIds) {
        List<AuctionBidCountProjection> rows = auctionIds.isEmpty()
                ? List.of()
                : bidRepository.countByAuctionIds(auctionIds);
        return rows.stream().collect(Collectors.toMap(
                AuctionBidCountProjection::getAuctionId,
                AuctionBidCountProjection::getBidCount,
                (left, right) -> right));
    }

    private Map<Long, List<String>> imagesByProduct(Set<Long> productIds) {
        List<ProductImageProjection> rows = productIds.isEmpty()
                ? List.of()
                : productRepository.findImagesByProductIds(productIds);
        Map<Long, List<String>> result = new java.util.HashMap<>();
        for (ProductImageProjection row : rows) {
            result.computeIfAbsent(row.getProductId(), ignored -> new ArrayList<>()).add(row.getImageUrl());
        }
        return result;
    }
}
