package safqa.app.mapper;

import org.springframework.stereotype.Component;
import safqa.app.dto.AuctionResponse;
import safqa.app.dto.CreateAuctionRequest;
import safqa.app.enums.AuctionStatus;
import safqa.app.model.Auction;
import safqa.app.model.Product;
import safqa.app.model.User;

@Component
public class AuctionMapper {

    public AuctionResponse toResponse(Auction auction) {
        if (auction == null) {
            return null;
        }

        return AuctionResponse.builder()
                .id(auction.getId())
                .productTitle(auction.getProduct() != null ? auction.getProduct().getTitle() : null)
                .productDescription(auction.getProduct() != null ? auction.getProduct().getDescription() : null)
                .sellerName(auction.getSeller() != null ? auction.getSeller().getFullName() : null)
                .startingPrice(auction.getStartingPrice())
                .currentPrice(auction.getCurrentPrice())
                .minBidIncrement(auction.getMinBidIncrement())
                .depositAmount(auction.getDepositAmount())
                .status(auction.getStatus())
                .startTime(auction.getStartTime())
                .endTime(auction.getEndTime())
                .winnerName(auction.getWinner() != null ? auction.getWinner().getFullName() : null)
                .createdAt(auction.getCreatedAt())
                .build();
    }

    public Auction toEntity(CreateAuctionRequest request, Product product, User seller) {
        if (request == null) {
            return null;
        }

        return Auction.builder()
                .product(product)
                .seller(seller)
                .startingPrice(request.getStartingPrice())
                .currentPrice(request.getStartingPrice())
                .minBidIncrement(request.getMinBidIncrement())
                .depositAmount(request.getDepositAmount())
                .status(AuctionStatus.SCHEDULED)
                .startTime(request.getStartTime())
                .endTime(request.getEndTime())
                .build();
    }
}
