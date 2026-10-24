package safqa.app.dto;

import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class WalletResponse {

    private Long id;
    private Long userId;
    private String ownerName;
    private BigDecimal availableBalance;
    private BigDecimal heldBalance;
}
