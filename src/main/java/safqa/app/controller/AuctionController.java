package safqa.app.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import safqa.app.dto.AuctionResponse;
import safqa.app.dto.CreateAuctionRequest;
import safqa.app.enums.AuctionStatus;
import safqa.app.enums.Role;
import safqa.app.security.CustomUserDetails;
import safqa.app.service.AuctionService;

@RestController
@RequestMapping("/api/v1/auctions")
@RequiredArgsConstructor
public class AuctionController {

    private final AuctionService auctionService;

    /**
     * إنشاء مزاد جديد
     */
    @PostMapping
    public ResponseEntity<AuctionResponse> createAuction(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreateAuctionRequest request
    ) {
        AuctionResponse response = auctionService.createAuction(userDetails.getUser().getId(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    /**
     * استعراض المزادات النشطة حالياً
     */
    @GetMapping("/active")
    public ResponseEntity<Page<AuctionResponse>> getActiveAuctions(
            @RequestParam(required = false) String category,
            @PageableDefault(size = 20, sort = "endTime", direction = Sort.Direction.ASC) Pageable pageable
    ) {
        Page<AuctionResponse> response = auctionService.getActiveAuctions(pageable, category);
        return ResponseEntity.ok(response);
    }

    /**
     * كل المزادات للوحة المسؤول
     */
    @GetMapping("/all")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Page<AuctionResponse>> getAllAuctions(
            @RequestParam(required = false) AuctionStatus status,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return ResponseEntity.ok(auctionService.getAllAuctions(pageable, status));
    }

    /**
     * استعراض تفاصيل مزاد معين
     */
    @GetMapping("/{id}")
    public ResponseEntity<AuctionResponse> getAuctionDetails(@PathVariable Long id) {
        AuctionResponse response = auctionService.getAuctionDetails(id);
        return ResponseEntity.ok(response);
    }

    /**
     * إلغاء مزاد وفك حجز التأمينات
     */
    @PostMapping("/{id}/cancel")
    public ResponseEntity<AuctionResponse> cancelAuction(
            @PathVariable Long id,
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        boolean isAdmin = userDetails.getUser().getRole() == Role.ADMIN;
        AuctionResponse response = auctionService.cancelAuction(id, userDetails.getUser().getId(), isAdmin);
        return ResponseEntity.ok(response);
    }

    /**
     * استعراض مزادات المستخدم الحالي (البائع)
     */
    @GetMapping("/my")
    public ResponseEntity<Page<AuctionResponse>> getMyAuctions(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        Page<AuctionResponse> response = auctionService.getAuctionsBySeller(userDetails.getUser().getId(), pageable);
        return ResponseEntity.ok(response);
    }
}
