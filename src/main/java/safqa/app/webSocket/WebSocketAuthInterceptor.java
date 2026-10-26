package safqa.app.webSocket;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Component;
import safqa.app.security.CustomUserDetailsService;
import safqa.app.security.JwtService;

import java.util.List;

/**
 * معترض قنوات الـ WebSocket للتحقق من هوية المستخدم عبر توكن JWT في إطار STOMP CONNECT
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class WebSocketAuthInterceptor implements ChannelInterceptor {

    private final JwtService jwtService;
    private final CustomUserDetailsService userDetailsService;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);

        if (accessor != null && StompCommand.CONNECT.equals(accessor.getCommand())) {
            String token = extractToken(accessor);

            if (token != null && !token.isBlank()) {
                try {
                    String username = jwtService.extractUsername(token);
                    if (username != null) {
                        UserDetails userDetails = userDetailsService.loadUserByUsername(username);
                        if (jwtService.isTokenValid(token, userDetails)) {
                            UsernamePasswordAuthenticationToken authentication =
                                    new UsernamePasswordAuthenticationToken(userDetails, null, userDetails.getAuthorities());
                            accessor.setUser(authentication);
                            log.info("WebSocket STOMP connected & authenticated: user={}", username);
                        } else {
                            log.warn("Invalid JWT token provided in WebSocket CONNECT for user: {}", username);
                        }
                    }
                } catch (Exception e) {
                    log.error("Failed to authenticate WebSocket connection via JWT: {}", e.getMessage());
                }
            } else {
                log.debug("Anonymous WebSocket connection established (Read-Only access)");
            }
        }
        return message;
    }

    /**
     * استخراج الـ Token من الترويسات المدعومة (Authorization: Bearer <token> أو token أو access_token)
     */
    private String extractToken(StompHeaderAccessor accessor) {
        List<String> authHeaders = accessor.getNativeHeader("Authorization");
        if (authHeaders != null && !authHeaders.isEmpty()) {
            String header = authHeaders.get(0);
            if (header.startsWith("Bearer ")) {
                return header.substring(7);
            }
            return header;
        }

        List<String> tokenHeaders = accessor.getNativeHeader("token");
        if (tokenHeaders != null && !tokenHeaders.isEmpty()) {
            return tokenHeaders.get(0);
        }

        List<String> accessTokenHeaders = accessor.getNativeHeader("access_token");
        if (accessTokenHeaders != null && !accessTokenHeaders.isEmpty()) {
            return accessTokenHeaders.get(0);
        }

        return null;
    }
}
