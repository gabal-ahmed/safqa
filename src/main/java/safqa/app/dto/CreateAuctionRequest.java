package safqa.app.dto;

import jakarta.validation.constraints.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CreateAuctionRequest {

    @NotNull(message = "رقم المنتج مطلوب")
    private Long productId;

    @NotNull(message = "السعر الابتدائي مطلوب")
    @DecimalMin(value = "1.0", message = "السعر الابتدائي يجب أن يكون أكبر من صفر")
    private BigDecimal startingPrice;

    @NotNull(message = "الحد الأدنى للزيادة مطلوب")
    @DecimalMin(value = "1.0", message = "الحد الأدنى للزيادة يجب أن يكون أكبر من صفر")
    private BigDecimal minBidIncrement;

    /** Null is valid and tells AuctionService to apply the configured default percentage. */
    @DecimalMin(value = "0.0", message = "مبلغ التأمين لا يمكن أن يكون سالباً")
    private BigDecimal depositAmount;

    @NotNull(message = "وقت بداية المزاد مطلوب")
    @Future(message = "وقت البداية يجب أن يكون في المستقبل")
    private LocalDateTime startTime;

    @NotNull(message = "وقت نهاية المزاد مطلوب")
    @Future(message = "وقت النهاية يجب أن يكون في المستقبل")
    private LocalDateTime endTime;
}
