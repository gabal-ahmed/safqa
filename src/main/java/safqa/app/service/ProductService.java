package safqa.app.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import safqa.app.config.ProductCategories;
import safqa.app.dto.ProductImageProjection;
import safqa.app.dto.ProductRequest;
import safqa.app.dto.ProductResponse;
import safqa.app.exception.ResourceNotFoundException;
import safqa.app.mapper.ProductMapper;
import safqa.app.model.Product;
import safqa.app.model.User;
import safqa.app.repository.ProductRepository;
import safqa.app.repository.UserRepository;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class ProductService {

    private static final int MAX_IMAGES = 8;

    private final ProductRepository productRepository;
    private final UserRepository userRepository;
    private final ProductMapper productMapper;

    @Transactional
    public ProductResponse createProduct(Long sellerId, ProductRequest request) {
        User seller = userRepository.findById(sellerId)
                .orElseThrow(() -> new ResourceNotFoundException("المستخدم غير موجود برقم: " + sellerId));

        String category = request.getCategory() == null ? null : request.getCategory().trim();
        if (!ProductCategories.isValid(category)) {
            throw new IllegalArgumentException("فئة المنتج غير مدعومة");
        }

        List<String> images = (request.getImages() == null ? List.<String>of() : request.getImages()).stream()
                .filter(image -> image != null && !image.isBlank())
                .map(String::trim)
                .distinct()
                .limit(MAX_IMAGES)
                .collect(Collectors.toCollection(ArrayList::new));

        Product product = Product.builder()
                .seller(seller)
                .title(request.getTitle().trim())
                .description(request.getDescription())
                .category(category)
                .images(images)
                .build();

        Product saved = productRepository.save(product);
        log.info("Product {} created by seller {}", saved.getId(), sellerId);
        return productMapper.toResponse(saved, images);
    }

    @Transactional(readOnly = true)
    public ProductResponse getProductById(Long id) {
        Product product = productRepository.findByIdWithSeller(id)
                .orElseThrow(() -> new ResourceNotFoundException("المنتج غير موجود برقم: " + id));
        return productMapper.toResponse(product);
    }

    @Transactional(readOnly = true)
    public Page<ProductResponse> getMyProducts(Long sellerId, Pageable pageable) {
        return toResponsePage(productRepository.findBySellerIdWithSeller(sellerId, pageable));
    }

    @Transactional(readOnly = true)
    public Page<ProductResponse> getProducts(String category, Pageable pageable) {
        String normalized = category == null || category.isBlank() ? null : category.trim();
        return toResponsePage(productRepository.findAllWithSeller(normalized, pageable));
    }

    public List<String> getCategories() {
        return ProductCategories.ALL;
    }

    private Page<ProductResponse> toResponsePage(Page<Product> products) {
        List<Product> content = products.getContent();
        if (content.isEmpty()) {
            return products.map(product -> productMapper.toResponse(product, List.of()));
        }

        Set<Long> productIds = content.stream()
                .map(Product::getId)
                .filter(java.util.Objects::nonNull)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        Map<Long, List<String>> imagesByProduct = imagesByProduct(productIds);

        return products.map(product -> productMapper.toResponse(
                product,
                imagesByProduct.getOrDefault(product.getId(), List.of())));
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
