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
public class AuctionSettlementNotificationDto {
    private Long auctionId;
    private String auctionTitle;
    private AuctionStatus status;
    private Long winnerId;
    private String winnerName;
    private BigDecimal finalPrice;
    private String message;
    private LocalDateTime settledAt;
}
