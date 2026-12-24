package safqa.app;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.transaction.annotation.Transactional;
import safqa.app.controller.AdminController;
import safqa.app.dto.AdminDashboardResponse;
import safqa.app.dto.AdminUserResponse;
import safqa.app.enums.AuctionStatus;
import safqa.app.enums.Role;
import safqa.app.enums.TransactionType;
import safqa.app.model.Auction;
import safqa.app.model.Bid;
import safqa.app.model.Product;
import safqa.app.model.User;
import safqa.app.model.Wallet;
import safqa.app.model.WalletTransaction;
import safqa.app.repository.AuctionRepository;
import safqa.app.repository.BidRepository;
import safqa.app.repository.ProductRepository;
import safqa.app.repository.UserRepository;
import safqa.app.repository.WalletRepository;
import safqa.app.repository.WalletTransactionRepository;
import safqa.app.service.AdminService;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@Import(TestcontainersConfiguration.class)
@SpringBootTest
@Transactional
class AdminServiceTest {

    @Autowired private AdminService adminService;
    @Autowired private AdminController adminController;
    @Autowired private UserRepository userRepository;
    @Autowired private WalletRepository walletRepository;
    @Autowired private WalletTransactionRepository transactionRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private AuctionRepository auctionRepository;
    @Autowired private BidRepository bidRepository;

    @Test
    @DisplayName("إحصائيات اللوحة تعكس المبيعات والعمولة والمزايدات")
    void dashboard_ReflectsNewActivity() {
        AdminDashboardResponse before = adminService.getDashboard(14);
        seedCompletedAuction();
        AdminDashboardResponse after = adminService.getDashboard(14);

        assertThat(after.totals().users()).isEqualTo(before.totals().users() + 2);
        assertThat(after.totals().bids()).isEqualTo(before.totals().bids() + 1);
        assertThat(after.totals().salesVolume().subtract(before.totals().salesVolume())).isEqualByComparingTo("1000");
        assertThat(after.totals().commission().subtract(before.totals().commission())).isEqualByComparingTo("30");

        assertThat(after.daily()).hasSize(14);
        AdminDashboardResponse.DailyPoint today = after.daily().get(13);
        assertThat(today.date()).isEqualTo(LocalDate.now());
        assertThat(today.bids()).isPositive();
        assertThat(after.recentBids()).extracting(AdminDashboardResponse.RecentBid::bidderName).contains("admin%test buyer");
    }

    @Test
    @DisplayName("عدد الأيام محصور بين 7 و90")
    void dashboard_ClampsDays() {
        assertThat(adminService.getDashboard(0).daily()).hasSize(7);
        assertThat(adminService.getDashboard(100_000).daily()).hasSize(90);
    }

    @Test
    @DisplayName("البحث عن المستخدمين يعامل % كحرف عادي ويعيد الرصيد والأعداد")
    void users_SearchIsLiteral() {
        seedCompletedAuction();

        var page = adminService.getUsers("ADMIN%test", PageRequest.of(0, 10));

        assertThat(page.getTotalElements()).isEqualTo(1);
        AdminUserResponse buyer = page.getContent().get(0);
        assertThat(buyer.bids()).isEqualTo(1);
        assertThat(buyer.availableBalance()).isEqualByComparingTo("500");
    }

    @Test
    @WithMockUser(roles = "USER")
    @DisplayName("المستخدم العادي ممنوع من لوحة التحكم")
    void dashboard_ForbiddenForUser() {
        assertThatThrownBy(() -> adminController.getDashboard(14)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> adminController.getUsers(null, PageRequest.of(0, 10)))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    @WithMockUser(roles = "ADMIN")
    @DisplayName("المسؤول يصل إلى لوحة التحكم")
    void dashboard_AllowedForAdmin() {
        assertThat(adminController.getDashboard(14).getBody()).isNotNull();
    }

    private void seedCompletedAuction() {
        User seller = saveUser("dash-seller", "Dash Seller");
        User buyer = saveUser("dash-buyer", "admin%test buyer");
        Wallet wallet = walletRepository.save(Wallet.builder()
                .user(buyer).availableBalance(new BigDecimal("500")).heldBalance(BigDecimal.ZERO).build());
        Product product = productRepository.save(Product.builder()
                .seller(seller).title("Dashboard product").category("Other").build());
        LocalDateTime now = LocalDateTime.now();
        Auction auction = auctionRepository.save(Auction.builder()
                .product(product).seller(seller).winner(buyer)
                .startingPrice(new BigDecimal("900")).currentPrice(new BigDecimal("1000"))
                .minBidIncrement(BigDecimal.TEN).depositAmount(BigDecimal.TEN)
                .status(AuctionStatus.COMPLETED).startTime(now.minusDays(1)).endTime(now)
                .build());
        bidRepository.save(Bid.builder().auction(auction).bidder(buyer).amount(new BigDecimal("1000")).build());
        transactionRepository.save(WalletTransaction.builder()
                .wallet(wallet).type(TransactionType.COMMISSION).amount(new BigDecimal("30"))
                .referenceId(auction.getId()).build());
        transactionRepository.flush();
    }

    private User saveUser(String email, String name) {
        return userRepository.save(User.builder()
                .fullName(name).email(email + "@example.test").password("x")
                .phoneNumber("0100000000").role(Role.USER).build());
    }
}
