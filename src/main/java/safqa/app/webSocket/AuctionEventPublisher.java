package safqa.app.webSocket;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import safqa.app.dto.AuctionLiveUpdateDto;
import safqa.app.dto.OutbidNotificationDto;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuctionEventPublisher {

    private final SimpMessagingTemplate messagingTemplate;

    /**
     * بث تحديث المزاد الحي لجميع المشتركين في قناة المزاد
     * الوجهة: /topic/auctions/{auctionId}
     */
    public void publishAuctionUpdate(Long auctionId, AuctionLiveUpdateDto update) {
        String destination = "/topic/auctions/" + auctionId;
        log.info("Broadcasting live auction update to [{}]: currentPrice={}, extended={}",
                destination, update.getCurrentPrice(), update.isExtended());
        try {
            messagingTemplate.convertAndSend(destination, update);
            // بث تحديث عام أيضاً لمن يشاهد قائمة المزادات النشطة
            messagingTemplate.convertAndSend("/topic/auctions", update);
        } catch (Exception e) {
            log.error("Failed to broadcast auction update for auctionId {}: {}", auctionId, e.getMessage());
        }
    }

    /**
     * إرسال تنبيه Outbid للمستخدم السابق الذي تم تخطي مزايدته
     * الوجهات:
     * 1. رسالة خاصة عبر /user/{userId}/queue/notifications
     * 2. موضوع قناة مخصصة /topic/users/{userId}/outbid
     */
    public void notifyOutbid(Long previousBidderId, OutbidNotificationDto notification) {
        log.info("Sending outbid notification to user {}: auctionId={}, newAmount={}",
                previousBidderId, notification.getAuctionId(), notification.getNewAmount());
        try {
            // إرسال عبر STOMP user destination
            messagingTemplate.convertAndSendToUser(
                    previousBidderId.toString(),
                    "/queue/notifications",
                    notification
            );
            // إرسال بديل عبر topic مخصص للمستخدم لسهولة اشتراك الواجهة الأمامية
            messagingTemplate.convertAndSend(
                    "/topic/users/" + previousBidderId + "/outbid",
                    notification
            );
        } catch (Exception e) {
            log.error("Failed to send outbid notification to user {}: {}", previousBidderId, e.getMessage());
        }
    }

    /**
     * بث انتهاء وتسوية المزاد لجميع المشتركين
     */
    public void publishAuctionSettled(safqa.app.dto.AuctionSettlementNotificationDto notification) {
        log.info("Broadcasting auction settlement for auctionId {}: status={}, winnerId={}",
                notification.getAuctionId(), notification.getStatus(), notification.getWinnerId());
        try {
            // بث لقناة المزاد المحددة
            messagingTemplate.convertAndSend("/topic/auctions/" + notification.getAuctionId(), notification);
            // بث للقناة العامة للمزادات
            messagingTemplate.convertAndSend("/topic/auctions/settled", notification);

            // إرسال تنبيه مخصص للفائز إن وجد
            if (notification.getWinnerId() != null) {
                messagingTemplate.convertAndSendToUser(
                        notification.getWinnerId().toString(),
                        "/queue/notifications",
                        notification
                );
            }
        } catch (Exception e) {
            log.error("Failed to broadcast settlement for auctionId {}: {}", notification.getAuctionId(), e.getMessage());
        }
    }

    /**
     * بث تغيير حالة المزاد (مثلاً انطلاق المزاد النشط)
     */
    public void publishAuctionStatusChange(Long auctionId, safqa.app.enums.AuctionStatus newStatus, String message) {
        log.info("Broadcasting status change for auctionId {}: newStatus={}", auctionId, newStatus);
        try {
            safqa.app.dto.AuctionLiveUpdateDto update = safqa.app.dto.AuctionLiveUpdateDto.builder()
                    .auctionId(auctionId)
                    .timestamp(java.time.LocalDateTime.now())
                    .build();
            messagingTemplate.convertAndSend("/topic/auctions/" + auctionId, update);
            messagingTemplate.convertAndSend("/topic/auctions/status", update);
        } catch (Exception e) {
            log.error("Failed to broadcast status change for auctionId {}: {}", auctionId, e.getMessage());
        }
    }
}
