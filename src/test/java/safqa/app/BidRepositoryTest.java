package safqa.app;

import org.hibernate.Hibernate;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.transaction.annotation.Transactional;
import safqa.app.enums.AuctionStatus;
import safqa.app.enums.Role;
import safqa.app.model.Auction;
import safqa.app.model.Bid;
import safqa.app.model.Product;
import safqa.app.model.User;
import safqa.app.repository.AuctionRepository;
import safqa.app.repository.BidRepository;
import safqa.app.repository.ProductRepository;
import safqa.app.repository.UserRepository;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@Import(TestcontainersConfiguration.class)
@SpringBootTest
@Transactional
class BidRepositoryTest {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private AuctionRepository auctionRepository;

    @Autowired
    private BidRepository bidRepository;

    @Test
    @DisplayName("أعلى مزايدة تُعاد واحدة حتى مع وجود مزايدات متعددة")
    void findTopBid_WithMultipleBids_ReturnsHighestAndInitializesBidder() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        User seller = saveUser("seller-" + suffix);
        User lowerBidder = saveUser("lower-" + suffix);
        User highestBidder = saveUser("highest-" + suffix);

        Product product = productRepository.save(Product.builder()
                .seller(seller)
                .title("Settlement test product")
                .category("Test")
                .build());
        LocalDateTime now = LocalDateTime.now();
        Auction auction = auctionRepository.save(Auction.builder()
                .product(product)
                .seller(seller)
                .startingPrice(new BigDecimal("1000"))
                .currentPrice(new BigDecimal("1250"))
                .minBidIncrement(new BigDecimal("50"))
                .depositAmount(new BigDecimal("100"))
                .status(AuctionStatus.ENDED)
                .startTime(now.minusHours(1))
                .endTime(now.minusMinutes(1))
                .build());

        bidRepository.save(Bid.builder()
                .auction(auction)
                .bidder(lowerBidder)
                .amount(new BigDecimal("1000"))
                .build());
        bidRepository.save(Bid.builder()
                .auction(auction)
                .bidder(highestBidder)
                .amount(new BigDecimal("1250"))
                .build());

        Bid topBid = bidRepository.findTopByAuctionIdOrderByAmountDesc(auction.getId()).orElseThrow();

        assertThat(topBid.getAmount()).isEqualByComparingTo("1250");
        assertThat(topBid.getBidder().getId()).isEqualTo(highestBidder.getId());
        assertThat(Hibernate.isInitialized(topBid.getBidder())).isTrue();
    }

    private User saveUser(String prefix) {
        return userRepository.save(User.builder()
                .fullName(prefix)
                .email(prefix + "@safqa.test")
                .password("Test1234")
                .phoneNumber("0500000000")
                .role(Role.USER)
                .build());
    }
}
