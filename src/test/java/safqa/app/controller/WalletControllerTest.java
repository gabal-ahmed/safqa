package safqa.app.controller;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import safqa.app.dto.DepositHoldResponse;
import safqa.app.dto.SettlementResponse;
import safqa.app.dto.TopUpRequest;
import safqa.app.dto.WalletResponse;
import safqa.app.dto.WalletTransactionResponse;
import safqa.app.enums.HoldStatus;
import safqa.app.enums.Role;
import safqa.app.model.User;
import safqa.app.security.CustomUserDetails;
import safqa.app.service.AuctionSettlementService;
import safqa.app.service.WalletService;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class WalletControllerTest {

    @Mock
    private WalletService walletService;

    @Mock
    private AuctionSettlementService auctionSettlementService;

    @InjectMocks
    private WalletController walletController;

    private CustomUserDetails userDetails;
    private User testUser;
    private WalletResponse sampleWalletResponse;

    @BeforeEach
    void setUp() {
        testUser = User.builder()
                .id(1L)
                .email("wallet_user@test.com")
                .fullName("صاحب المحفظة")
                .role(Role.USER)
                .build();
        userDetails = new CustomUserDetails(testUser);

        sampleWalletResponse = WalletResponse.builder()
                .id(10L)
                .userId(1L)
                .ownerName("صاحب المحفظة")
                .availableBalance(new BigDecimal("4800"))
                .heldBalance(new BigDecimal("200"))
                .build();
    }

    @Test
    @DisplayName("استرجاع محفظة المستخدم الحالي عبر GET /api/v1/wallet")
    void getMyWallet_Success() {
        when(walletService.getWalletByUserId(1L)).thenReturn(sampleWalletResponse);

        ResponseEntity<WalletResponse> response = walletController.getMyWallet(userDetails);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getAvailableBalance()).isEqualByComparingTo("4800");
    }

    @Test
    @DisplayName("شحن الرصيد عبر POST /api/v1/wallet/topup")
    void topUp_Success() {
        TopUpRequest request = TopUpRequest.builder()
                .amount(new BigDecimal("1000"))
                .build();

        sampleWalletResponse.setAvailableBalance(new BigDecimal("5800"));
        when(walletService.topUp(eq(1L), any(TopUpRequest.class))).thenReturn(sampleWalletResponse);

        ResponseEntity<WalletResponse> response = walletController.topUp(userDetails, request);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getAvailableBalance()).isEqualByComparingTo("5800");
    }

    @Test
    @DisplayName("استرجاع سجل الحركات المالية عبر GET /api/v1/wallet/transactions")
    void getTransactions_Success() {
        WalletTransactionResponse txResponse = WalletTransactionResponse.builder()
                .id(1L)
                .amount(new BigDecimal("500"))
                .createdAt(LocalDateTime.now())
                .build();

        Page<WalletTransactionResponse> page = new PageImpl<>(List.of(txResponse));
        when(walletService.getTransactions(eq(1L), any(Pageable.class))).thenReturn(page);

        ResponseEntity<Page<WalletTransactionResponse>> response = walletController.getTransactions(userDetails, Pageable.unpaged());

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getContent()).hasSize(1);
    }

    @Test
    @DisplayName("حجز تأمين دخول مزاد عبر POST /api/v1/wallet/auctions/{auctionId}/deposit")
    void holdDeposit_Success() {
        DepositHoldResponse holdResponse = DepositHoldResponse.builder()
                .id(50L)
                .auctionId(100L)
                .amount(new BigDecimal("200"))
                .status(HoldStatus.HELD)
                .build();

        when(walletService.holdDeposit(1L, 100L)).thenReturn(holdResponse);

        ResponseEntity<DepositHoldResponse> response = walletController.holdDeposit(userDetails, 100L);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getStatus()).isEqualTo(HoldStatus.HELD);
    }

    @Test
    @DisplayName("تسوية المزاد للمسؤول عبر POST /api/v1/wallet/auctions/{auctionId}/settle")
    void settleAuction_Success() {
        SettlementResponse settlementResponse = SettlementResponse.builder()
                .auctionId(100L)
                .winnerId(2L)
                .finalPrice(new BigDecimal("2500"))
                .build();

        when(auctionSettlementService.settleAuction(100L)).thenReturn(settlementResponse);

        ResponseEntity<SettlementResponse> response = walletController.settleAuction(100L);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getFinalPrice()).isEqualByComparingTo("2500");
    }
}
