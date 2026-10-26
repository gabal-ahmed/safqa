package safqa.app.config;

import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;
import safqa.app.webSocket.WebSocketAuthInterceptor;

@Configuration
@EnableWebSocketMessageBroker
@RequiredArgsConstructor
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private final WebSocketAuthInterceptor webSocketAuthInterceptor;

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        // قنوات البث العام (/topic) والرسائل الخاصة بالمستخدمين (/queue)
        registry.enableSimpleBroker("/topic", "/queue");
        // البادئة للرسائل القادمة من العميل إلى الـ Controllers
        registry.setApplicationDestinationPrefixes("/app");
        // البادئة لتوجيه الرسائل للمستخدمين المحددين
        registry.setUserDestinationPrefix("/user");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        // نقطة النهاية للاتصال عبر WebSocket مع دعم SockJS كبديل fallback
        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns("*")
                .withSockJS();

        // نقطة نهاية نقية بدون SockJS لعملاء WebSocket الخارجيين
        registry.addEndpoint("/ws")
                .setAllowedOriginPatterns("*");
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        // تسجيل معترض المصادقة عبر JWT لكل إطارات STOMP الواردة
        registration.interceptors(webSocketAuthInterceptor);
    }
}
