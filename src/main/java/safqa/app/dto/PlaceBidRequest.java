package safqa.app.dto;

import jakarta.validation.constraints.*;
import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PlaceBidRequest {

    @NotNull(message = "رقم المزاد مطلوب")
    private Long auctionId;

    @NotNull(message = "مبلغ المزايدة مطلوب")
    @DecimalMin(value = "1.0", message = "مبلغ المزايدة يجب أن يكون أكبر من صفر")
    private BigDecimal amount;
}
