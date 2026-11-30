package safqa.app.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import safqa.app.dto.AuctionBidCountProjection;
import safqa.app.model.Bid;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface BidRepository extends JpaRepository<Bid, Long> {

    List<Bid> findByAuctionIdOrderByCreatedAtDesc(Long auctionId);

    Page<Bid> findByAuctionId(Long auctionId, Pageable pageable);

    Page<Bid> findByAuctionIdOrderByCreatedAtDesc(Long auctionId, Pageable pageable);

    /** Derived Top limits the result to one row; the graph avoids a detached lazy bidder. */
    @EntityGraph(attributePaths = "bidder")
    Optional<Bid> findTopByAuctionIdOrderByAmountDesc(Long auctionId);

    long countByAuctionId(Long auctionId);

    @Query("SELECT b.auction.id AS auctionId, COUNT(b.id) AS bidCount " +
            "FROM Bid b WHERE b.auction.id IN :auctionIds GROUP BY b.auction.id")
    List<AuctionBidCountProjection> countByAuctionIds(@Param("auctionIds") Collection<Long> auctionIds);
}
