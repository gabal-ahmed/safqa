package safqa.app.dto;

/** Bulk bid count for a page of auctions, used to avoid per-row queries. */
public interface AuctionBidCountProjection {
    Long getAuctionId();

    long getBidCount();
}
