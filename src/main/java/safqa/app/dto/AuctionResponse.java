package safqa.app.dto;

import lombok.*;
import safqa.app.enums.AuctionStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AuctionResponse {
    private Long id;
    private Long productId;
    private String productTitle;
    private String productDescription;
    private String productCategory;
    private List<String> images;
    private Long sellerId;
    private String sellerName;
    private BigDecimal startingPrice;
    private BigDecimal currentPrice;
    private BigDecimal minBidIncrement;
    private BigDecimal depositAmount;
    private AuctionStatus status;
    private LocalDateTime startTime;
    private LocalDateTime endTime;
    private Long winnerId;
    private String winnerName;
    private Long bidCount;
    private BigDecimal minNextBid;
    private LocalDateTime createdAt;
}
