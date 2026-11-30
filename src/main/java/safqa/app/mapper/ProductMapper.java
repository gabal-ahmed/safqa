package safqa.app.mapper;

import org.springframework.stereotype.Component;
import safqa.app.dto.ProductResponse;
import safqa.app.model.Product;
import safqa.app.model.User;

import java.util.List;

@Component
public class ProductMapper {

    public ProductResponse toResponse(Product product) {
        return toResponse(product, null);
    }

    /** @param imagesOverride pre-fetched images for list views; null uses the entity collection */
    public ProductResponse toResponse(Product product, List<String> imagesOverride) {
        if (product == null) {
            return null;
        }
        User seller = product.getSeller();
        List<String> images = imagesOverride != null
                ? imagesOverride
                : (product.getImages() != null ? List.copyOf(product.getImages()) : List.of());

        return ProductResponse.builder()
                .id(product.getId())
                .sellerId(seller != null ? seller.getId() : null)
                .sellerName(seller != null ? seller.getFullName() : null)
                .title(product.getTitle())
                .description(product.getDescription())
                .category(product.getCategory())
                .images(images)
                .createdAt(product.getCreatedAt())
                .build();
    }
}
