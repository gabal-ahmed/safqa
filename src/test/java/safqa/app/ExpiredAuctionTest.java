package safqa.app;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Pageable;
import safqa.app.dto.AuctionResponse;
import safqa.app.enums.AuctionStatus;
import safqa.app.enums.HoldStatus;
import safqa.app.enums.Role;
import safqa.app.exception.AuctionClosedException;
import safqa.app.model.Auction;
import safqa.app.model.Bid;
import safqa.app.model.Product;
import safqa.app.model.User;
import safqa.app.model.Wallet;
import safqa.app.repository.AuctionRepository;
import safqa.app.repository.BidRepository;
import safqa.app.repository.DepositHoldRepository;
import safqa.app.repository.ProductRepository;
import safqa.app.repository.UserRepository;
import safqa.app.repository.WalletRepository;
import safqa.app.service.AuctionService;
import safqa.app.service.AuctionSettlementService;
import safqa.app.service.WalletService;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Not @Transactional on purpose: what matters is the state that is really committed. */
@Import(TestcontainersConfiguration.class)
@SpringBootTest
class ExpiredAuctionTest {

    @Autowired private UserRepository userRepository;
    @Autowired private WalletRepository walletRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private AuctionRepository auctionRepository;
    @Autowired private BidRepository bidRepository;
    @Autowired private DepositHoldRepository depositHoldRepository;
    @Autowired private AuctionService auctionService;
    @Autowired private WalletService walletService;
    @Autowired private AuctionSettlementService settlementService;

    @Test
    @DisplayName("المزاد المنتهي لا يظهر ولا يقبل تأميناً، ويُحفظ بانتظار الدفع إن لم يكفِ رصيد الفائز ثم يكتمل بعد الشحن")
    void expiredAuction_IsHiddenClosedAndSettledOnceTheWinnerCanPay() {
        User seller = saveUser("seller", "0");
        User winner = saveUser("winner", "150");
        User loser = saveUser("loser", "500");
        User late = saveUser("late", "500");
        Auction auction = saveAuction(seller);
        Long id = auction.getId();

        walletService.holdDeposit(winner.getId(), id);
        walletService.holdDeposit(loser.getId(), id);
        bidRepository.save(Bid.builder().auction(auction).bidder(winner).amount(new BigDecimal("1000")).build());
        assertThat(isListed(id)).isTrue();

        auction.setEndTime(LocalDateTime.now().minusSeconds(1));
        auctionRepository.save(auction);

        assertThat(isListed(id)).isFalse();
        assertThatThrownBy(() -> walletService.holdDeposit(late.getId(), id))
                .isInstanceOf(AuctionClosedException.class);

        settlementService.settleAuction(id);

        assertThat(statusOf(id)).isEqualTo(AuctionStatus.PENDING_PAYMENT);
        assertThat(holdOf(winner, id)).isEqualTo(HoldStatus.HELD);
        assertThat(holdOf(loser, id)).isEqualTo(HoldStatus.RELEASED);
        assertThat(availableOf(loser)).isEqualByComparingTo("500");
        assertThat(availableOf(winner)).isEqualByComparingTo("50");
        assertThat(availableOf(seller)).isEqualByComparingTo("0");

        walletService.topUp(winner.getId(), new BigDecimal("850"));
        settlementService.settleAuction(id);

        assertThat(statusOf(id)).isEqualTo(AuctionStatus.COMPLETED);
        assertThat(holdOf(winner, id)).isEqualTo(HoldStatus.APPLIED);
        assertThat(availableOf(winner)).isEqualByComparingTo("0");
        assertThat(availableOf(seller)).isEqualByComparingTo("970");
    }

    private boolean isListed(Long id) {
        return auctionService.getActiveAuctions(Pageable.unpaged()).stream()
                .map(AuctionResponse::getId).anyMatch(id::equals);
    }

    private AuctionStatus statusOf(Long id) {
        return auctionRepository.findById(id).orElseThrow().getStatus();
    }

    private HoldStatus holdOf(User user, Long auctionId) {
        return depositHoldRepository.findByUserIdAndAuctionId(user.getId(), auctionId).orElseThrow().getStatus();
    }

    private BigDecimal availableOf(User user) {
        return walletRepository.findByUserId(user.getId()).orElseThrow().getAvailableBalance();
    }

    private Auction saveAuction(User seller) {
        Product product = productRepository.save(Product.builder()
                .seller(seller).title("Expired auction test product").category("Test").build());
        return auctionRepository.save(Auction.builder()
                .product(product)
                .seller(seller)
                .startingPrice(new BigDecimal("1000"))
                .currentPrice(new BigDecimal("1000"))
                .minBidIncrement(new BigDecimal("50"))
                .depositAmount(new BigDecimal("100"))
                .status(AuctionStatus.ACTIVE)
                .startTime(LocalDateTime.now().minusHours(1))
                .endTime(LocalDateTime.now().plusHours(1))
                .build());
    }

    private User saveUser(String prefix, String balance) {
        User user = userRepository.save(User.builder()
                .fullName(prefix)
                .email(prefix + "-" + UUID.randomUUID() + "@safqa.test")
                .password("Test1234")
                .phoneNumber("0500000000")
                .role(Role.USER)
                .build());
        walletRepository.save(Wallet.builder()
                .user(user).availableBalance(new BigDecimal(balance)).heldBalance(BigDecimal.ZERO).build());
        return user;
    }
}
