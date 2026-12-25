package safqa.app.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import safqa.app.enums.AuctionStatus;
import safqa.app.model.Auction;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface AuctionRepository extends JpaRepository<Auction, Long> {

    Page<Auction> findByStatus(AuctionStatus status, Pageable pageable);

    @Query("SELECT a FROM Auction a WHERE a.status = :status AND a.endTime <= :now")
    List<Auction> findExpiredAuctions(@Param("status") AuctionStatus status, @Param("now") LocalDateTime now);

    @Query("SELECT a FROM Auction a WHERE a.status = :status AND a.startTime <= :now")
    List<Auction> findScheduledToStart(@Param("status") AuctionStatus status, @Param("now") LocalDateTime now);

    List<Auction> findBySellerId(Long sellerId);

    Page<Auction> findBySellerId(Long sellerId, Pageable pageable);

    boolean existsByProductIdAndStatusIn(Long productId, List<AuctionStatus> statuses);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM Auction a WHERE a.id = :id")
    Optional<Auction> findByIdForUpdate(@Param("id") Long id);

    /** Associations needed by settlement, initialized in one query. */
    @Query("SELECT DISTINCT a FROM Auction a " +
            "LEFT JOIN FETCH a.product p " +
            "LEFT JOIN FETCH a.seller " +
            "LEFT JOIN FETCH a.winner " +
            "WHERE a.id = :id")
    Optional<Auction> findByIdWithAssociations(@Param("id") Long id);

    /** Detail view also initializes the product image collection. */
    @Query("SELECT DISTINCT a FROM Auction a " +
            "LEFT JOIN FETCH a.product p " +
            "LEFT JOIN FETCH p.images " +
            "LEFT JOIN FETCH a.seller " +
            "LEFT JOIN FETCH a.winner " +
            "WHERE a.id = :id")
    Optional<Auction> findByIdWithDetails(@Param("id") Long id);

    @Query(value = "SELECT DISTINCT a FROM Auction a " +
            "LEFT JOIN FETCH a.product p " +
            "LEFT JOIN FETCH a.seller " +
            "LEFT JOIN FETCH a.winner " +
            "WHERE a.status = :status AND a.endTime > :now AND (:category IS NULL OR p.category = :category)",
            countQuery = "SELECT COUNT(a) FROM Auction a " +
                    "LEFT JOIN a.product p " +
                    "WHERE a.status = :status AND a.endTime > :now AND (:category IS NULL OR p.category = :category)")
    Page<Auction> findActiveWithAssociations(
            @Param("status") AuctionStatus status,
            @Param("now") LocalDateTime now,
            @Param("category") String category,
            Pageable pageable);

    @Query(value = "SELECT DISTINCT a FROM Auction a " +
            "LEFT JOIN FETCH a.product p " +
            "LEFT JOIN FETCH a.seller " +
            "LEFT JOIN FETCH a.winner " +
            "WHERE a.seller.id = :sellerId",
            countQuery = "SELECT COUNT(a) FROM Auction a WHERE a.seller.id = :sellerId")
    Page<Auction> findBySellerIdWithAssociations(@Param("sellerId") Long sellerId, Pageable pageable);

    @Query(value = "SELECT DISTINCT a FROM Auction a " +
            "LEFT JOIN FETCH a.product p " +
            "LEFT JOIN FETCH a.seller " +
            "LEFT JOIN FETCH a.winner " +
            "WHERE (:status IS NULL OR a.status = :status)",
            countQuery = "SELECT COUNT(a) FROM Auction a WHERE (:status IS NULL OR a.status = :status)")
    Page<Auction> findAllWithAssociations(@Param("status") AuctionStatus status, Pageable pageable);
}
