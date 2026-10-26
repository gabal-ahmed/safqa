package safqa.app.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import safqa.app.model.Bid;

import java.util.List;
import java.util.Optional;

@Repository
public interface BidRepository extends JpaRepository<Bid, Long> {

    List<Bid> findByAuctionIdOrderByCreatedAtDesc(Long auctionId);

    Page<Bid> findByAuctionId(Long auctionId, Pageable pageable);

    Page<Bid> findByAuctionIdOrderByCreatedAtDesc(Long auctionId, Pageable pageable);

    Optional<Bid> findTopByAuctionIdOrderByAmountDesc(Long auctionId);

    long countByAuctionId(Long auctionId);
}
