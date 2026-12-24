package safqa.app.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** One row of the admin users table; never includes the password hash. */
public record AdminUserResponse(
        Long id,
        String fullName,
        String email,
        String phoneNumber,
        String role,
        LocalDateTime createdAt,
        BigDecimal availableBalance,
        BigDecimal heldBalance,
        long auctions,
        long bids
) {
}
