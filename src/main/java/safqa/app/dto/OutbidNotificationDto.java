package safqa.app.dto;

import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OutbidNotificationDto {
    private Long auctionId;
    private String auctionTitle;
    private BigDecimal newAmount;
    private String newBidderName;
    private LocalDateTime outbidAt;
    private String message;
}
