package safqa.app.controller;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import safqa.app.dto.ProductRequest;
import safqa.app.dto.ProductResponse;
import safqa.app.enums.Role;
import safqa.app.model.User;
import safqa.app.security.CustomUserDetails;
import safqa.app.service.ProductService;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProductControllerTest {

    @Mock
    private ProductService productService;

    @InjectMocks
    private ProductController productController;

    private CustomUserDetails userDetails;
    private ProductResponse sample;

    @BeforeEach
    void setUp() {
        User user = User.builder().id(7L).fullName("بائع").role(Role.SELLER).build();
        userDetails = new CustomUserDetails(user);
        sample = ProductResponse.builder()
                .id(10L)
                .sellerId(7L)
                .sellerName("بائع")
                .title("منتج")
                .category("Electronics")
                .images(List.of("/uploads/a.png"))
                .build();
    }

    @Test
    @DisplayName("أي مستخدم مسجل يمكنه إنشاء منتج")
    void createProduct_AuthenticatedUser_Success() {
        ProductRequest request = ProductRequest.builder().title("منتج").category("Electronics").build();
        when(productService.createProduct(eq(7L), any(ProductRequest.class))).thenReturn(sample);

        var response = productController.createProduct(userDetails, request);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getSellerId()).isEqualTo(7L);
    }

    @Test
    @DisplayName("قائمة منتجات البائع الحالي")
    void getMyProducts_Success() {
        Page<ProductResponse> page = new PageImpl<>(List.of(sample));
        when(productService.getMyProducts(eq(7L), any(Pageable.class))).thenReturn(page);

        var response = productController.getMyProducts(userDetails, Pageable.unpaged());

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody().getContent()).hasSize(1);
    }

    @Test
    @DisplayName("الفئات متاحة للعموم")
    void getCategories_Success() {
        when(productService.getCategories()).thenReturn(List.of("Electronics"));

        var response = productController.getCategories();

        assertThat(response.getBody()).containsExactly("Electronics");
    }
}
