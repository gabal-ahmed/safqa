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
import safqa.app.dto.BidResponse;
import safqa.app.dto.PlaceBidRequest;
import safqa.app.enums.Role;
import safqa.app.model.User;
import safqa.app.security.CustomUserDetails;
import safqa.app.service.BidService;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BidControllerTest {

    @Mock
    private BidService bidService;

    @InjectMocks
    private BidController bidController;

    private CustomUserDetails userDetails;
    private User testUser;
    private BidResponse sampleBidResponse;

    @BeforeEach
    void setUp() {
        testUser = User.builder()
                .id(2L)
                .email("bidder@test.com")
                .fullName("المزايد التجريبي")
                .role(Role.USER)
                .build();
        userDetails = new CustomUserDetails(testUser);

        sampleBidResponse = BidResponse.builder()
                .id(501L)
                .auctionId(100L)
                .bidderName("المزايد التجريبي")
                .amount(new BigDecimal("1100"))
                .createdAt(LocalDateTime.now())
                .build();
    }

    @Test
    @DisplayName("تقديم مزايدة جديدة عبر POST /api/v1/bids بنجاح")
    void placeBid_Success() {
        PlaceBidRequest request = PlaceBidRequest.builder()
                .auctionId(100L)
                .amount(new BigDecimal("1100"))
                .build();

        when(bidService.placeBid(eq(2L), any(PlaceBidRequest.class))).thenReturn(sampleBidResponse);

        ResponseEntity<BidResponse> response = bidController.placeBid(userDetails, request);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getAmount()).isEqualByComparingTo("1100");
    }

    @Test
    @DisplayName("جلب سجل مزايدات مزاد معين عبر GET /api/v1/bids/auction/{auctionId}")
    void getAuctionBids_Success() {
        Page<BidResponse> page = new PageImpl<>(List.of(sampleBidResponse));
        when(bidService.getAuctionBids(eq(100L), any(Pageable.class))).thenReturn(page);

        ResponseEntity<Page<BidResponse>> response = bidController.getAuctionBids(100L, Pageable.unpaged());

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getContent()).hasSize(1);
    }

    @Test
    @DisplayName("جلب أعلى مزايدة حالية عبر GET /api/v1/bids/auction/{auctionId}/highest")
    void getHighestBid_Success() {
        when(bidService.getHighestBid(100L)).thenReturn(Optional.of(sampleBidResponse));

        ResponseEntity<BidResponse> response = bidController.getHighestBid(100L);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().getAmount()).isEqualByComparingTo("1100");
    }
}
