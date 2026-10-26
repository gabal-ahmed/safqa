package safqa.app.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class QuickBidMessage {

    @NotNull(message = "مبلغ المزايدة مطلوب")
    @DecimalMin(value = "1.0", message = "مبلغ المزايدة يجب أن يكون أكبر من صفر")
    private BigDecimal amount;
}
