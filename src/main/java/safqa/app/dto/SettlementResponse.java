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
public class SettlementResponse {

    private Long auctionId;
    private AuctionStatus status;
    private Long winnerId;
    private Long sellerId;
    private BigDecimal finalPrice;
    private BigDecimal depositApplied;
    private BigDecimal remainingPaid;
    private BigDecimal commissionAmount;
    private BigDecimal sellerPayout;
    private int refundedParticipantsCount;
    private LocalDateTime settledAt;
    private String message;
}
