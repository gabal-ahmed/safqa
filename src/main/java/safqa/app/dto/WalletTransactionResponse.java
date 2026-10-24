package safqa.app.dto;

import lombok.*;
import safqa.app.enums.TransactionType;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class WalletTransactionResponse {

    private Long id;
    private TransactionType type;
    private BigDecimal amount;
    private Long referenceId;
    private String description;
    private LocalDateTime createdAt;
}
