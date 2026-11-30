package safqa.app.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import safqa.app.dto.ProductImageProjection;
import safqa.app.model.Product;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface ProductRepository extends JpaRepository<Product, Long> {

    List<Product> findBySellerId(Long sellerId);

    Page<Product> findBySellerId(Long sellerId, Pageable pageable);

    @Query("SELECT p FROM Product p LEFT JOIN FETCH p.seller WHERE p.id = :id")
    Optional<Product> findByIdWithSeller(@Param("id") Long id);

    @Query(value = "SELECT DISTINCT p FROM Product p LEFT JOIN FETCH p.seller " +
            "WHERE p.seller.id = :sellerId",
            countQuery = "SELECT COUNT(p) FROM Product p WHERE p.seller.id = :sellerId")
    Page<Product> findBySellerIdWithSeller(@Param("sellerId") Long sellerId, Pageable pageable);

    @Query(value = "SELECT DISTINCT p FROM Product p LEFT JOIN FETCH p.seller " +
            "WHERE (:category IS NULL OR p.category = :category)",
            countQuery = "SELECT COUNT(p) FROM Product p WHERE (:category IS NULL OR p.category = :category)")
    Page<Product> findAllWithSeller(@Param("category") String category, Pageable pageable);

    @Query("SELECT p.id AS productId, image AS imageUrl " +
            "FROM Product p JOIN p.images image WHERE p.id IN :productIds ORDER BY p.id")
    List<ProductImageProjection> findImagesByProductIds(@Param("productIds") Collection<Long> productIds);
}
