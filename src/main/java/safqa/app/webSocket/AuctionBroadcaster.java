package safqa.app.webSocket;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import safqa.app.dto.AuctionLiveUpdateDto;
import safqa.app.dto.AuctionSettlementNotificationDto;
import safqa.app.dto.ErrorResponse;
import safqa.app.dto.OutbidNotificationDto;
import safqa.app.enums.AuctionStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * مكوّن البث اللحظي عبر قنوات الـ WebSocket (STOMP)
 * مسؤول عن إرسال تحديثات الأسعار، تمديد الوقت، وتنبيهات المزايدة والتسوية.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AuctionBroadcaster {

    private final SimpMessagingTemplate messagingTemplate;

    /**
     * بث التحديث الحي للمزاد لجميع المتابعين على قناة /topic/auctions/{auctionId}
     * وقناة المزادات العامة /topic/auctions
     */
    public void broadcastLiveUpdate(AuctionLiveUpdateDto update) {
        String topic = "/topic/auctions/" + update.getAuctionId();
        log.info("Broadcasting live update to [{}]: currentPrice={}, extended={}",
                topic, update.getCurrentPrice(), update.isExtended());
        try {
            messagingTemplate.convertAndSend(topic, update);
            messagingTemplate.convertAndSend("/topic/auctions", update);
        } catch (Exception e) {
            log.error("Error broadcasting live update for auctionId {}: {}", update.getAuctionId(), e.getMessage());
        }
    }

    /**
     * بث تحديث السعر والمزايد الحالي ووقت الانتهاء
     */
    public void broadcastPriceUpdate(
            Long auctionId,
            BigDecimal currentPrice,
            BigDecimal minNextBid,
            Long highestBidderId,
            String highestBidderName,
            LocalDateTime endTime,
            boolean extended
    ) {
        AuctionLiveUpdateDto update = AuctionLiveUpdateDto.builder()
                .auctionId(auctionId)
                .currentPrice(currentPrice)
                .minNextBid(minNextBid)
                .highestBidderId(highestBidderId)
                .highestBidderName(highestBidderName)
                .endTime(endTime)
                .extended(extended)
                .timestamp(LocalDateTime.now())
                .build();
        broadcastLiveUpdate(update);
    }

    /**
     * بث تمديد وقت المزاد (Anti-Sniping Extension)
     */
    public void broadcastTimeExtension(Long auctionId, LocalDateTime newEndTime, long extensionSeconds) {
        log.info("Broadcasting time extension for auctionId {}: newEndTime={}, extensionSeconds={}",
                auctionId, newEndTime, extensionSeconds);
        try {
            AuctionLiveUpdateDto update = AuctionLiveUpdateDto.builder()
                    .auctionId(auctionId)
                    .endTime(newEndTime)
                    .extended(true)
                    .timestamp(LocalDateTime.now())
                    .build();
            messagingTemplate.convertAndSend("/topic/auctions/" + auctionId + "/extension", update);
            messagingTemplate.convertAndSend("/topic/auctions/" + auctionId, update);
        } catch (Exception e) {
            log.error("Error broadcasting extension for auctionId {}: {}", auctionId, e.getMessage());
        }
    }

    /**
     * إرسال تنبيه Outbid للمستخدم الذي تم تخطي مزايدته
     */
    public void notifyOutbid(Long previousBidderId, OutbidNotificationDto notification) {
        log.info("Sending outbid alert to user {}: auctionId={}, newAmount={}",
                previousBidderId, notification.getAuctionId(), notification.getNewAmount());
        try {
            // إرسال عبر وجهة المستخدم الخاصة /user/{userId}/queue/notifications
            messagingTemplate.convertAndSendToUser(
                    previousBidderId.toString(),
                    "/queue/notifications",
                    notification
            );
            // إرسال بديل عبر قناة مخصصة للمستخدم /topic/users/{userId}/outbid
            messagingTemplate.convertAndSend(
                    "/topic/users/" + previousBidderId + "/outbid",
                    notification
            );
        } catch (Exception e) {
            log.error("Error sending outbid alert to user {}: {}", previousBidderId, e.getMessage());
        }
    }

    /**
     * بث إنهاء وتسوية المزاد وتحديد الفائز
     */
    public void broadcastSettlement(AuctionSettlementNotificationDto notification) {
        log.info("Broadcasting settlement for auctionId {}: winnerId={}, finalPrice={}",
                notification.getAuctionId(), notification.getWinnerId(), notification.getFinalPrice());
        try {
            messagingTemplate.convertAndSend("/topic/auctions/" + notification.getAuctionId(), notification);
            messagingTemplate.convertAndSend("/topic/auctions/settled", notification);

            if (notification.getWinnerId() != null) {
                messagingTemplate.convertAndSendToUser(
                        notification.getWinnerId().toString(),
                        "/queue/notifications",
                        notification
                );
            }
        } catch (Exception e) {
            log.error("Error broadcasting settlement for auctionId {}: {}", notification.getAuctionId(), e.getMessage());
        }
    }

    /**
     * بث تغيير حالة المزاد (مثلاً: مجدول -> نشط -> مكتمل)
     */
    public void broadcastStatusChange(Long auctionId, AuctionStatus newStatus, String message) {
        log.info("Broadcasting status change for auctionId {}: newStatus={}", auctionId, newStatus);
        try {
            AuctionLiveUpdateDto update = AuctionLiveUpdateDto.builder()
                    .auctionId(auctionId)
                    .timestamp(LocalDateTime.now())
                    .build();
            messagingTemplate.convertAndSend("/topic/auctions/" + auctionId + "/status", update);
            messagingTemplate.convertAndSend("/topic/auctions/" + auctionId, update);
        } catch (Exception e) {
            log.error("Error broadcasting status change for auctionId {}: {}", auctionId, e.getMessage());
        }
    }

    /**
     * إرسال رسالة خطأ لمستخدم محدد عبر قناته الخاصة
     */
    public void sendUserError(String usernameOrUserId, String error, String message) {
        try {
            ErrorResponse errorResponse = ErrorResponse.builder()
                    .timestamp(LocalDateTime.now())
                    .status(400)
                    .error(error)
                    .message(message)
                    .build();
            messagingTemplate.convertAndSendToUser(usernameOrUserId, "/queue/errors", errorResponse);
        } catch (Exception e) {
            log.error("Error sending user error to {}: {}", usernameOrUserId, e.getMessage());
        }
    }
}
