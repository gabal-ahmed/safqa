package safqa.app.config;

import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Getter
@Setter
@Configuration
@ConfigurationProperties(prefix = "auction")

public class AuctionProperties {
    private int snipingWindowSeconds = 10;
    private int extensionSeconds = 60;
    private BigDecimal commissionPercentage = new BigDecimal("0.03");
    private BigDecimal defaultDepositPercentage = new BigDecimal("0.10");

}
