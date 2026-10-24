package safqa.app.dto;

import jakarta.validation.constraints.*;
import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TopUpRequest {

    @NotNull(message = "مبلغ الشحن مطلوب")
    @DecimalMin(value = "1.0", message = "مبلغ الشحن يجب أن يكون أكبر من صفر")
    private BigDecimal amount;
}
