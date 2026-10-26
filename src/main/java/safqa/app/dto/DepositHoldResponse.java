package safqa.app.dto;

import lombok.*;
import safqa.app.enums.HoldStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DepositHoldResponse {

    private Long id;
    private Long userId;
    private Long auctionId;
    private BigDecimal amount;
    private HoldStatus status;
    private LocalDateTime createdAt;
}
