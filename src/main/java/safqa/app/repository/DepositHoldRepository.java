package safqa.app.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import safqa.app.enums.HoldStatus;
import safqa.app.model.DepositHold;

import java.util.List;
import java.util.Optional;

@Repository
public interface DepositHoldRepository extends JpaRepository<DepositHold, Long> {

    Optional<DepositHold> findByUserIdAndAuctionId(Long userId, Long auctionId);

    List<DepositHold> findByAuctionIdAndStatus(Long auctionId, HoldStatus status);

    boolean existsByUserIdAndAuctionIdAndStatus(Long userId, Long auctionId, HoldStatus status);

    List<DepositHold> findByUserId(Long userId);
}
