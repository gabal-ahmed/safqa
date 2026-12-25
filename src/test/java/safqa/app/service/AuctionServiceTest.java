package safqa.app.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import safqa.app.config.AuctionProperties;
import safqa.app.dto.AuctionResponse;
import safqa.app.dto.CreateAuctionRequest;
import safqa.app.enums.AuctionStatus;
import safqa.app.enums.Role;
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
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuctionServiceTest {

    @Mock
    private AuctionRepository auctionRepository;

    @Mock
    private ProductRepository productRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private BidRepository bidRepository;

    @Mock
    private WalletService walletService;

    @Spy
    private AuctionProperties auctionProperties = new AuctionProperties();

    @Spy
    private AuctionMapper auctionMapper = new AuctionMapper();

    @Mock
    private AuctionEventPublisher auctionEventPublisher;

    @InjectMocks
    private AuctionService auctionService;

    private User seller;
    private Product product;

    @BeforeEach
    void setUp() {
        seller = User.builder()
                .id(1L)
                .fullName("أحمد التاجر")
                .email("seller@safqa.app")
                .password("encoded_pass")
                .role(Role.USER)
                .build();

        product = Product.builder()
                .id(10L)
                .seller(seller)
                .title("ساعة يد أثرية")
                .description("ساعة نادرة")
                .category("تحف")
                .build();
    }

    @Test
    @DisplayName("إنشاء المزاد بنجاح")
    void createAuction_Success() {
        CreateAuctionRequest request = CreateAuctionRequest.builder()
                .productId(10L)
                .startingPrice(new BigDecimal("1000"))
                .minBidIncrement(new BigDecimal("50"))
                .depositAmount(new BigDecimal("100"))
                .startTime(LocalDateTime.now().plusHours(1))
                .endTime(LocalDateTime.now().plusDays(1))
                .build();

        when(userRepository.findById(1L)).thenReturn(Optional.of(seller));
        when(productRepository.findById(10L)).thenReturn(Optional.of(product));
        when(auctionRepository.existsByProductIdAndStatusIn(eq(10L), any())).thenReturn(false);
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> {
            Auction a = inv.getArgument(0);
            a.setId(100L);
            return a;
        });

        AuctionResponse response = auctionService.createAuction(1L, request);

        assertThat(response).isNotNull();
        assertThat(response.getId()).isEqualTo(100L);
        assertThat(response.getStartingPrice()).isEqualByComparingTo("1000");
        assertThat(response.getStatus()).isEqualTo(AuctionStatus.SCHEDULED);
        verify(auctionRepository, times(1)).save(any(Auction.class));
    }

    @Test
    @DisplayName("فشل إنشاء مزاد لمنتج لا يملكه المستخدم")
    void createAuction_NotOwner_ThrowsException() {
        User otherUser = User.builder().id(99L).build();
        product.setSeller(otherUser);

        CreateAuctionRequest request = CreateAuctionRequest.builder()
                .productId(10L)
                .startingPrice(new BigDecimal("1000"))
                .minBidIncrement(new BigDecimal("50"))
                .depositAmount(new BigDecimal("100"))
                .startTime(LocalDateTime.now().plusHours(1))
                .endTime(LocalDateTime.now().plusDays(1))
                .build();

        when(userRepository.findById(1L)).thenReturn(Optional.of(seller));
        when(productRepository.findById(10L)).thenReturn(Optional.of(product));

        assertThatThrownBy(() -> auctionService.createAuction(1L, request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("لا يمكن إنشاء مزاد لمنتج لا تملكه");
    }

    @Test
    @DisplayName("فشل إنشاء مزاد إذا كان المنتج مرتبطاً بالفعل بمزاد نشط")
    void createAuction_AlreadyInAuction_ThrowsException() {
        CreateAuctionRequest request = CreateAuctionRequest.builder()
                .productId(10L)
                .startingPrice(new BigDecimal("1000"))
                .minBidIncrement(new BigDecimal("50"))
                .depositAmount(new BigDecimal("100"))
                .startTime(LocalDateTime.now().plusHours(1))
                .endTime(LocalDateTime.now().plusDays(1))
                .build();

        when(userRepository.findById(1L)).thenReturn(Optional.of(seller));
        when(productRepository.findById(10L)).thenReturn(Optional.of(product));
        when(auctionRepository.existsByProductIdAndStatusIn(eq(10L), any())).thenReturn(true);

        assertThatThrownBy(() -> auctionService.createAuction(1L, request))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("هذا المنتج مرتبط بالفعل بمزاد نشط");
    }

    @Test
    @DisplayName("جلب المزادات النشطة مع Pagination")
    void getActiveAuctions_Success() {
        Auction auction = Auction.builder()
                .id(100L)
                .product(product)
                .seller(seller)
                .startingPrice(new BigDecimal("1000"))
                .currentPrice(new BigDecimal("1200"))
                .status(AuctionStatus.ACTIVE)
                .build();

        Page<Auction> page = new PageImpl<>(List.of(auction));
        Pageable pageable = PageRequest.of(0, 10);

        when(auctionRepository.findActiveWithAssociations(eq(AuctionStatus.ACTIVE), any(LocalDateTime.class), isNull(), eq(pageable))).thenReturn(page);
        when(bidRepository.countByAuctionIds(any())).thenReturn(List.of());
        when(productRepository.findImagesByProductIds(any())).thenReturn(List.of());

        Page<AuctionResponse> result = auctionService.getActiveAuctions(pageable);

        assertThat(result).hasSize(1);
        assertThat(result.getContent().get(0).getId()).isEqualTo(100L);
        verify(auctionRepository).findActiveWithAssociations(eq(AuctionStatus.ACTIVE), any(LocalDateTime.class), isNull(), eq(pageable));
    }

    @Test
    @DisplayName("جلب تفاصيل المزاد بنجاح")
    void getAuctionDetails_Success() {
        Auction auction = Auction.builder()
                .id(100L)
                .product(product)
                .seller(seller)
                .startingPrice(new BigDecimal("1000"))
                .status(AuctionStatus.ACTIVE)
                .build();

        when(auctionRepository.findByIdWithDetails(100L)).thenReturn(Optional.of(auction));
        when(bidRepository.countByAuctionId(100L)).thenReturn(2L);

        AuctionResponse response = auctionService.getAuctionDetails(100L);

        assertThat(response).isNotNull();
        assertThat(response.getId()).isEqualTo(100L);
        assertThat(response.getProductTitle()).isEqualTo("ساعة يد أثرية");
        assertThat(response.getProductId()).isEqualTo(10L);
        assertThat(response.getProductCategory()).isEqualTo("تحف");
        assertThat(response.getSellerId()).isEqualTo(1L);
        assertThat(response.getBidCount()).isEqualTo(2L);
    }

    @Test
    @DisplayName("إلغاء المزاد بنجاح من قبل البائع عند عدم وجود مزايدات وفك حجز التأمين")
    void cancelAuction_BySeller_NoBids_Success() {
        Auction auction = Auction.builder()
                .id(100L)
                .product(product)
                .seller(seller)
                .status(AuctionStatus.ACTIVE)
                .build();

        when(auctionRepository.findByIdForUpdate(100L)).thenReturn(Optional.of(auction));
        when(bidRepository.countByAuctionId(100L)).thenReturn(0L);
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        AuctionResponse response = auctionService.cancelAuction(100L, 1L, false);

        assertThat(response.getStatus()).isEqualTo(AuctionStatus.CANCELLED);
        verify(walletService, times(1)).releaseLosingDeposits(100L, null);
        verify(auctionRepository, times(1)).save(auction);
    }

    @Test
    @DisplayName("فشل إلغاء المزاد من قبل البائع إذا بدأت المزايدات بالفعل")
    void cancelAuction_BySeller_WithBids_ThrowsException() {
        Auction auction = Auction.builder()
                .id(100L)
                .product(product)
                .seller(seller)
                .status(AuctionStatus.ACTIVE)
                .build();

        when(auctionRepository.findByIdForUpdate(100L)).thenReturn(Optional.of(auction));
        when(bidRepository.countByAuctionId(100L)).thenReturn(3L);

        assertThatThrownBy(() -> auctionService.cancelAuction(100L, 1L, false))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("لا يمكن للبائع إلغاء المزاد بعد بدء المزايدات");
    }

    @Test
    @DisplayName("نجاح إلغاء المزاد من قبل الـ ADMIN حتى لو بدأت المزايدات")
    void cancelAuction_ByAdmin_WithBids_Success() {
        Auction auction = Auction.builder()
                .id(100L)
                .product(product)
                .seller(seller)
                .status(AuctionStatus.ACTIVE)
                .build();

        when(auctionRepository.findByIdForUpdate(100L)).thenReturn(Optional.of(auction));
        when(auctionRepository.save(any(Auction.class))).thenAnswer(inv -> inv.getArgument(0));

        AuctionResponse response = auctionService.cancelAuction(100L, 999L, true);

        assertThat(response.getStatus()).isEqualTo(AuctionStatus.CANCELLED);
        verify(walletService, times(1)).releaseLosingDeposits(100L, null);
    }

    @Test
    @DisplayName("تصفية المزادات النشطة حسب الفئة تمرر الفئة إلى المستودع")
    void getActiveAuctions_WithCategory_FiltersByCategory() {
        Pageable pageable = PageRequest.of(0, 10);
        Auction auction = Auction.builder()
                .id(100L)
                .product(product)
                .seller(seller)
                .startingPrice(new BigDecimal("1000"))
                .currentPrice(new BigDecimal("1000"))
                .status(AuctionStatus.ACTIVE)
                .build();

        when(auctionRepository.findActiveWithAssociations(eq(AuctionStatus.ACTIVE), any(LocalDateTime.class), eq("تحف"), eq(pageable)))
                .thenReturn(new PageImpl<>(List.of(auction)));
        when(bidRepository.countByAuctionIds(any())).thenReturn(List.of());
        when(productRepository.findImagesByProductIds(any())).thenReturn(List.of());

        Page<AuctionResponse> result = auctionService.getActiveAuctions(pageable, " تحف ");

        assertThat(result).hasSize(1);
        assertThat(result.getContent().get(0).getProductCategory()).isEqualTo("تحف");
        verify(auctionRepository).findActiveWithAssociations(eq(AuctionStatus.ACTIVE), any(LocalDateTime.class), eq("تحف"), eq(pageable));
    }

    @Test
    @DisplayName("جلب كل المزادات للوحة المسؤول مع تصفية اختيارية بالحالة")
    void getAllAuctions_WithStatus_ReturnsPagedResponses() {
        Pageable pageable = PageRequest.of(0, 10);
        Auction auction = Auction.builder()
                .id(100L)
                .product(product)
                .seller(seller)
                .startingPrice(new BigDecimal("1000"))
                .currentPrice(new BigDecimal("1000"))
                .status(AuctionStatus.COMPLETED)
                .build();

        when(auctionRepository.findAllWithAssociations(AuctionStatus.COMPLETED, pageable))
                .thenReturn(new PageImpl<>(List.of(auction)));
        when(bidRepository.countByAuctionIds(any())).thenReturn(List.of());
        when(productRepository.findImagesByProductIds(any())).thenReturn(List.of());

        Page<AuctionResponse> result = auctionService.getAllAuctions(pageable, AuctionStatus.COMPLETED);

        assertThat(result).hasSize(1);
        assertThat(result.getContent().get(0).getStatus()).isEqualTo(AuctionStatus.COMPLETED);
        verify(auctionRepository).findAllWithAssociations(AuctionStatus.COMPLETED, pageable);
    }
}
