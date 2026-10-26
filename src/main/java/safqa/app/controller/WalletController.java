package safqa.app.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import safqa.app.dto.DepositHoldResponse;
import safqa.app.dto.SettlementResponse;
import safqa.app.dto.TopUpRequest;
import safqa.app.dto.WalletResponse;
import safqa.app.dto.WalletTransactionResponse;
import safqa.app.security.CustomUserDetails;
import safqa.app.service.AuctionSettlementService;
import safqa.app.service.WalletService;

@RestController
@RequestMapping("/api/v1/wallet")
@RequiredArgsConstructor
public class WalletController {

    private final WalletService walletService;
    private final AuctionSettlementService auctionSettlementService;

    /**
     * الاستعلام عن محفظة المستخدم الحالي
     */
    @GetMapping
    public ResponseEntity<WalletResponse> getMyWallet(@AuthenticationPrincipal CustomUserDetails userDetails) {
        WalletResponse response = walletService.getWalletByUserId(userDetails.getUser().getId());
        return ResponseEntity.ok(response);
    }

    /**
     * شحن رصيد محفظة المستخدم الحالي
     */
    @PostMapping("/topup")
    public ResponseEntity<WalletResponse> topUp(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody TopUpRequest request
    ) {
        WalletResponse response = walletService.topUp(userDetails.getUser().getId(), request);
        return ResponseEntity.ok(response);
    }

    /**
     * عرض سجل الحركات المالية لمحفظة المستخدم الحالي
     */
    @GetMapping("/transactions")
    public ResponseEntity<Page<WalletTransactionResponse>> getTransactions(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        Page<WalletTransactionResponse> transactions = walletService.getTransactions(userDetails.getUser().getId(), pageable);
        return ResponseEntity.ok(transactions);
    }

    /**
     * حجز مبلغ التأمين لدخول مزاد
     */
    @PostMapping("/auctions/{auctionId}/deposit")
    public ResponseEntity<DepositHoldResponse> holdDeposit(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long auctionId
    ) {
        DepositHoldResponse response = walletService.holdDeposit(userDetails.getUser().getId(), auctionId);
        return ResponseEntity.ok(response);
    }

    /**
     * الاستعلام عن حالة تأمين المستخدم في مزاد معين
     */
    @GetMapping("/auctions/{auctionId}/deposit")
    public ResponseEntity<DepositHoldResponse> getDepositHold(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long auctionId
    ) {
        DepositHoldResponse response = walletService.getDepositHold(userDetails.getUser().getId(), auctionId);
        return ResponseEntity.ok(response);
    }

    /**
     * تسوية المزاد وتوزيع المستحقات واقتطاع العمولة (للمسؤولين أو النظام)
     */
    @PostMapping("/auctions/{auctionId}/settle")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<SettlementResponse> settleAuction(@PathVariable Long auctionId) {
        SettlementResponse response = auctionSettlementService.settleAuction(auctionId);
        return ResponseEntity.ok(response);
    }
}
