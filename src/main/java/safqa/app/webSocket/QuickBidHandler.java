package safqa.app.webSocket;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import safqa.app.dto.BidResponse;
import safqa.app.dto.ErrorResponse;
import safqa.app.dto.PlaceBidRequest;
import safqa.app.dto.QuickBidMessage;
import safqa.app.security.CustomUserDetails;
import safqa.app.service.BidService;

import java.security.Principal;
import java.time.LocalDateTime;

/**
 * معالج المزايدات السريعة عبر الـ WebSocket (STOMP) مباشرة
 */
@Slf4j
@Controller
@RequiredArgsConstructor
public class QuickBidHandler {

    private final BidService bidService;
    private final SimpMessagingTemplate messagingTemplate;

    /**
     * استقبال المزايدة السريعة لمزاد محدد
     * الوجهة: /app/auctions/{auctionId}/bid
     */
    @MessageMapping("/auctions/{auctionId}/bid")
    public void handleQuickBid(
            @DestinationVariable Long auctionId,
            @Valid @Payload QuickBidMessage message,
            Principal principal
    ) {
        if (principal == null) {
            log.warn("Unauthorized quick bid attempt on auction: {}", auctionId);
            return;
        }

        CustomUserDetails userDetails = extractUserDetails(principal);
        if (userDetails == null) {
            log.warn("Unable to resolve authenticated user details for quick bid on auction: {}", auctionId);
            sendError(principal.getName(), "UNAUTHORIZED", "لم يتم التحقق من هوية المستخدم");
            return;
        }

        Long userId = userDetails.getUser().getId();
        log.info("Processing WebSocket quick bid: userId={}, auctionId={}, amount={}",
                userId, auctionId, message.getAmount());

        try {
            PlaceBidRequest request = PlaceBidRequest.builder()
                    .auctionId(auctionId)
                    .amount(message.getAmount())
                    .build();

            BidResponse response = bidService.placeBid(userId, request);
            log.info("WebSocket quick bid succeeded: bidId={}, auctionId={}", response.getId(), auctionId);

            // إرسال تأكيد المزايدة للعميل الذي أرسل الطلب
            messagingTemplate.convertAndSendToUser(
                    principal.getName(),
                    "/queue/bids/ack",
                    response
            );
        } catch (Exception ex) {
            log.error("WebSocket quick bid failed for user {} on auction {}: {}",
                    userId, auctionId, ex.getMessage());
            sendError(principal.getName(), "BID_REJECTED", ex.getMessage());
        }
    }

    /**
     * مسار عام بديل للمزايدة السريعة
     * الوجهة: /app/quick-bid
     */
    @MessageMapping("/quick-bid")
    public void handleGeneralQuickBid(
            @Valid @Payload PlaceBidRequest request,
            Principal principal
    ) {
        if (request != null && request.getAuctionId() != null) {
            QuickBidMessage msg = QuickBidMessage.builder()
                    .amount(request.getAmount())
                    .build();
            handleQuickBid(request.getAuctionId(), msg, principal);
        }
    }

    private void sendError(String recipient, String error, String message) {
        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(400)
                .error(error)
                .message(message)
                .build();
        messagingTemplate.convertAndSendToUser(recipient, "/queue/errors", errorResponse);
    }

    private CustomUserDetails extractUserDetails(Principal principal) {
        if (principal instanceof Authentication auth) {
            if (auth.getPrincipal() instanceof CustomUserDetails cud) {
                return cud;
            }
        }
        return null;
    }
}
