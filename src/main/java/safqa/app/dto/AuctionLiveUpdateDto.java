package safqa.app.dto;

import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AuctionLiveUpdateDto {
    private Long auctionId;
    private BigDecimal currentPrice;
    private BigDecimal minNextBid;
    private Long highestBidderId;
    private String highestBidderName;
    private LocalDateTime endTime;
    private boolean extended;
    private LocalDateTime timestamp;
}
