package safqa.app.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Aggregated figures for the admin dashboard. */
public record AdminDashboardResponse(
        Totals totals,
        List<DailyPoint> daily,
        List<StatusCount> auctionsByStatus,
        List<CategoryStat> categories,
        List<TopAuction> topAuctions,
        List<RecentBid> recentBids
) {

    /** All-time figures, except where the name says otherwise. */
    public record Totals(
            long users,
            long newUsersInPeriod,
            long auctions,
            long activeAuctions,
            long endingWithin24Hours,
            long bids,
            BigDecimal salesVolume,
            BigDecimal commission,
            BigDecimal heldDeposits
    ) {
    }

    public record DailyPoint(LocalDate date, long bids, BigDecimal commission) {
    }

    public record StatusCount(String status, long count) {
    }

    public record CategoryStat(String category, long auctions, long bids) {
    }

    public record TopAuction(Long id, String title, String status, BigDecimal currentPrice, long bids) {
    }

    public record RecentBid(
            Long id, Long auctionId, String auctionTitle, String bidderName,
            BigDecimal amount, LocalDateTime createdAt
    ) {
    }
}
