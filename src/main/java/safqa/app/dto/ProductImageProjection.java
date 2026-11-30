package safqa.app.dto;

/** Bulk image lookup for a page of products, used to avoid per-row lazy loads. */
public interface ProductImageProjection {
    Long getProductId();

    String getImageUrl();
}
