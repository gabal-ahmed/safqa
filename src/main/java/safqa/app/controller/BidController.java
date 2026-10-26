package safqa.app.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import safqa.app.dto.BidResponse;
import safqa.app.dto.PlaceBidRequest;
import safqa.app.security.CustomUserDetails;
import safqa.app.service.BidService;

@RestController
@RequestMapping("/api/v1/bids")
@RequiredArgsConstructor
public class BidController {

    private final BidService bidService;

    /**
     * تقديم مزايدة جديدة مع حيازة الـ Distributed Lock والتحقق من الشروط
     */
    @PostMapping
    public ResponseEntity<BidResponse> placeBid(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody PlaceBidRequest request
    ) {
        BidResponse response = bidService.placeBid(userDetails.getUser().getId(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    /**
     * استعراض سجل المزايدات لمزاد معين
     */
    @GetMapping("/auction/{auctionId}")
    public ResponseEntity<Page<BidResponse>> getAuctionBids(
            @PathVariable Long auctionId,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        Page<BidResponse> bids = bidService.getAuctionBids(auctionId, pageable);
        return ResponseEntity.ok(bids);
    }

    /**
     * استعراض أعلى مزايدة حالية لمزاد معين
     */
    @GetMapping("/auction/{auctionId}/highest")
    public ResponseEntity<BidResponse> getHighestBid(@PathVariable Long auctionId) {
        return bidService.getHighestBid(auctionId)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.noContent().build());
    }
}
