package safqa.app.dto;

import lombok.*;
import safqa.app.enums.AuctionStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AuctionResponse {
    private Long id;
    private String productTitle;
    private String productDescription;
    private String sellerName;
    private BigDecimal startingPrice;
    private BigDecimal currentPrice;
    private BigDecimal minBidIncrement;
    private BigDecimal depositAmount;
    private AuctionStatus status;
    private LocalDateTime startTime;
    private LocalDateTime endTime;
    private String winnerName;
    private LocalDateTime createdAt;
}
