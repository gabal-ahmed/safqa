package safqa.app.controller;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import safqa.app.dto.AuctionResponse;
import safqa.app.dto.CreateAuctionRequest;
import safqa.app.enums.AuctionStatus;
import safqa.app.enums.Role;
import safqa.app.model.User;
import safqa.app.security.CustomUserDetails;
import safqa.app.service.AuctionService;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuctionControllerTest {

    @Mock
    private AuctionService auctionService;

    @InjectMocks
    private AuctionController auctionController;

    private CustomUserDetails userDetails;
    private User testUser;
    private AuctionResponse sampleAuctionResponse;

    @BeforeEach
    void setUp() {
        testUser = User.builder()
                .id(1L)
                .email("seller@test.com")
                .fullName("البائع التجريبي")
                .role(Role.USER)
                .build();
        userDetails = new CustomUserDetails(testUser);

        sampleAuctionResponse = AuctionResponse.builder()
                .id(100L)
                .productTitle("سيارة فاخرة")
                .sellerName("البائع التجريبي")
                .startingPrice(new BigDecimal("1000"))
                .currentPrice(new BigDecimal("1000"))
                .minBidIncrement(new BigDecimal("50"))
                .depositAmount(new BigDecimal("100"))
                .status(AuctionStatus.ACTIVE)
                .build();
    }

    @Test
    @DisplayName("إنشاء مزاد جديد عبر POST /api/v1/auctions بنجاح")
    void createAuction_Success() {
        CreateAuctionRequest request = CreateAuctionRequest.builder()
                .productId(10L)
                .startingPrice(new BigDecimal("1000"))
                .minBidIncrement(new BigDecimal("50"))
                .depositAmount(new BigDecimal("100"))
                .startTime(LocalDateTime.now().plusHours(1))
                .endTime(LocalDateTime.now().plusDays(1))
                .build();

        when(auctionService.createAuction(eq(1L), any(CreateAuctionRequest.class))).thenReturn(sampleAuctionResponse);

        ResponseEntity<AuctionResponse> response = auctionController.createAuction(userDetails, request);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getId()).isEqualTo(100L);
    }

    @Test
    @DisplayName("مبلغ التأمين الاختياري يقبل القيمة فارغة ويستخدم القيمة الافتراضية")
    void createAuctionRequest_NullDeposit_IsValid() {
        Validator validator = Validation.buildDefaultValidatorFactory().getValidator();
        CreateAuctionRequest request = CreateAuctionRequest.builder()
                .productId(10L)
                .startingPrice(new BigDecimal("1000"))
                .minBidIncrement(new BigDecimal("50"))
                .depositAmount(null)
                .startTime(LocalDateTime.now().plusHours(1))
                .endTime(LocalDateTime.now().plusDays(1))
                .build();

        assertThat(validator.validate(request)).isEmpty();
    }

    @Test
    @DisplayName("استرجاع المزادات النشطة عبر GET /api/v1/auctions/active")
    void getActiveAuctions_Success() {
        Page<AuctionResponse> page = new PageImpl<>(List.of(sampleAuctionResponse));
        when(auctionService.getActiveAuctions(any(Pageable.class), eq(null))).thenReturn(page);

        ResponseEntity<Page<AuctionResponse>> response = auctionController.getActiveAuctions(null, Pageable.unpaged());

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getContent()).hasSize(1);
    }

    @Test
    @DisplayName("استرجاع تفاصيل مزاد محدد عبر GET /api/v1/auctions/{id}")
    void getAuctionDetails_Success() {
        when(auctionService.getAuctionDetails(100L)).thenReturn(sampleAuctionResponse);

        ResponseEntity<AuctionResponse> response = auctionController.getAuctionDetails(100L);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getId()).isEqualTo(100L);
    }

    @Test
    @DisplayName("إلغاء المزاد عبر POST /api/v1/auctions/{id}/cancel")
    void cancelAuction_Success() {
        sampleAuctionResponse.setStatus(AuctionStatus.CANCELLED);
        when(auctionService.cancelAuction(eq(100L), eq(1L), eq(false))).thenReturn(sampleAuctionResponse);

        ResponseEntity<AuctionResponse> response = auctionController.cancelAuction(100L, userDetails);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getStatus()).isEqualTo(AuctionStatus.CANCELLED);
    }

    @Test
    @DisplayName("استرجاع كل المزادات للوحة المسؤول عبر GET /api/v1/auctions/all")
    void getAllAuctions_Success() {
        Page<AuctionResponse> page = new PageImpl<>(List.of(sampleAuctionResponse));
        when(auctionService.getAllAuctions(any(Pageable.class), eq(null))).thenReturn(page);

        ResponseEntity<Page<AuctionResponse>> response = auctionController.getAllAuctions(null, Pageable.unpaged());

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getContent()).hasSize(1);
    }
}
