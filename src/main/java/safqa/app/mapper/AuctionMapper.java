package safqa.app.mapper;

import org.springframework.stereotype.Component;
import safqa.app.dto.AuctionResponse;
import safqa.app.dto.CreateAuctionRequest;
import safqa.app.enums.AuctionStatus;
import safqa.app.model.Auction;
import safqa.app.model.Product;
import safqa.app.model.User;

import java.math.BigDecimal;
import java.util.List;

@Component
public class AuctionMapper {

    public AuctionResponse toResponse(Auction auction) {
        return toResponse(auction, 0L, null);
    }

    public AuctionResponse toResponse(Auction auction, long bidCount) {
        return toResponse(auction, bidCount, null);
    }

    /**
     * @param imagesOverride pre-fetched images for list views; null uses the product collection
     */
    public AuctionResponse toResponse(Auction auction, long bidCount, List<String> imagesOverride) {
        if (auction == null) {
            return null;
        }

        Product product = auction.getProduct();
        User seller = auction.getSeller();
        User winner = auction.getWinner();
        List<String> images = imagesOverride != null
                ? imagesOverride
                : (product != null && product.getImages() != null ? List.copyOf(product.getImages()) : List.of());

        return AuctionResponse.builder()
                .id(auction.getId())
                .productId(product != null ? product.getId() : null)
                .productTitle(product != null ? product.getTitle() : null)
                .productDescription(product != null ? product.getDescription() : null)
                .productCategory(product != null ? product.getCategory() : null)
                .images(images)
                .sellerId(seller != null ? seller.getId() : null)
                .sellerName(seller != null ? seller.getFullName() : null)
                .startingPrice(auction.getStartingPrice())
                .currentPrice(auction.getCurrentPrice())
                .minBidIncrement(auction.getMinBidIncrement())
                .depositAmount(auction.getDepositAmount())
                .status(auction.getStatus())
                .startTime(auction.getStartTime())
                .endTime(auction.getEndTime())
                .winnerId(winner != null ? winner.getId() : null)
                .winnerName(winner != null ? winner.getFullName() : null)
                .bidCount(bidCount)
                .minNextBid(calculateMinNextBid(auction, bidCount))
                .createdAt(auction.getCreatedAt())
                .build();
    }

    private BigDecimal calculateMinNextBid(Auction auction, long bidCount) {
        BigDecimal startingPrice = auction.getStartingPrice();
        if (bidCount <= 0) {
            return startingPrice;
        }
        BigDecimal currentPrice = auction.getCurrentPrice() != null
                ? auction.getCurrentPrice()
                : startingPrice;
        BigDecimal increment = auction.getMinBidIncrement() != null
                ? auction.getMinBidIncrement()
                : BigDecimal.ONE;
        return currentPrice != null ? currentPrice.add(increment) : null;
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
