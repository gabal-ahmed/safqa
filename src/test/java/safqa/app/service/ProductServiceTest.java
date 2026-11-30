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
import safqa.app.dto.ProductRequest;
import safqa.app.dto.ProductResponse;
import safqa.app.enums.Role;
import safqa.app.mapper.ProductMapper;
import safqa.app.model.Product;
import safqa.app.model.User;
import safqa.app.repository.ProductRepository;
import safqa.app.repository.UserRepository;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProductServiceTest {

    @Mock
    private ProductRepository productRepository;

    @Mock
    private UserRepository userRepository;

    @Spy
    private ProductMapper productMapper = new ProductMapper();

    @InjectMocks
    private ProductService productService;

    private User seller;

    @BeforeEach
    void setUp() {
        seller = User.builder()
                .id(1L)
                .fullName("بائع")
                .email("seller@safqa.test")
                .role(Role.USER)
                .build();
    }

    @Test
    @DisplayName("إنشاء منتج بمستخدم عادي مع صور وفئة صحيحة")
    void createProduct_Success() {
        ProductRequest request = ProductRequest.builder()
                .title("  كاميرا نادرة  ")
                .description("وصف")
                .category(" Photography ")
                .images(List.of("/uploads/a.png", "", "/uploads/a.png"))
                .build();

        when(userRepository.findById(1L)).thenReturn(Optional.of(seller));
        when(productRepository.save(any(Product.class))).thenAnswer(invocation -> {
            Product product = invocation.getArgument(0);
            product.setId(10L);
            return product;
        });

        ProductResponse response = productService.createProduct(1L, request);

        assertThat(response.getId()).isEqualTo(10L);
        assertThat(response.getSellerId()).isEqualTo(1L);
        assertThat(response.getTitle()).isEqualTo("كاميرا نادرة");
        assertThat(response.getCategory()).isEqualTo("Photography");
        assertThat(response.getImages()).containsExactly("/uploads/a.png");
    }

    @Test
    @DisplayName("رفض فئة غير مدعومة عند إنشاء منتج")
    void createProduct_InvalidCategory_Throws() {
        ProductRequest request = ProductRequest.builder()
                .title("منتج")
                .category("Unknown")
                .build();
        when(userRepository.findById(1L)).thenReturn(Optional.of(seller));

        assertThatThrownBy(() -> productService.createProduct(1L, request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("فئة المنتج غير مدعومة");
    }

    @Test
    @DisplayName("جلب منتجات البائع مع صور محمّلة دفعة واحدة")
    void getMyProducts_ReturnsImages() {
        Pageable pageable = PageRequest.of(0, 10);
        Product product = Product.builder().id(10L).seller(seller).title("منتج").category("Electronics").build();

        when(productRepository.findBySellerIdWithSeller(1L, pageable)).thenReturn(new PageImpl<>(List.of(product)));
        when(productRepository.findImagesByProductIds(any())).thenReturn(List.of());

        Page<ProductResponse> result = productService.getMyProducts(1L, pageable);

        assertThat(result).hasSize(1);
        assertThat(result.getContent().get(0).getImages()).isEmpty();
        verify(productRepository).findBySellerIdWithSeller(1L, pageable);
    }

    @Test
    @DisplayName("تصفية المنتجات العامة حسب الفئة")
    void getProducts_WithCategory_Filters() {
        Pageable pageable = PageRequest.of(0, 10);
        Product product = Product.builder().id(11L).seller(seller).title("ساعة").category("Watches").build();

        when(productRepository.findAllWithSeller(eq("Watches"), eq(pageable)))
                .thenReturn(new PageImpl<>(List.of(product)));
        when(productRepository.findImagesByProductIds(any())).thenReturn(List.of());

        Page<ProductResponse> result = productService.getProducts(" Watches ", pageable);

        assertThat(result).hasSize(1);
        verify(productRepository).findAllWithSeller("Watches", pageable);
    }

    @Test
    @DisplayName("قائمة الفئات المتاحة للواجهة")
    void getCategories_ContainsSeedCategories() {
        assertThat(productService.getCategories()).contains("Electronics", "Photography", "Home & Decor", "Watches");
    }
}
