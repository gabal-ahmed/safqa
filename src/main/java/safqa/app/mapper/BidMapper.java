package safqa.app.mapper;

import org.springframework.stereotype.Component;
import safqa.app.dto.BidResponse;
import safqa.app.model.Bid;

@Component
public class BidMapper {

    public BidResponse toResponse(Bid bid) {
        if (bid == null) {
            return null;
        }

        return BidResponse.builder()
                .id(bid.getId())
                .auctionId(bid.getAuction() != null ? bid.getAuction().getId() : null)
                .bidderName(bid.getBidder() != null ? bid.getBidder().getFullName() : null)
                .amount(bid.getAmount())
                .createdAt(bid.getCreatedAt())
                .build();
    }
}
