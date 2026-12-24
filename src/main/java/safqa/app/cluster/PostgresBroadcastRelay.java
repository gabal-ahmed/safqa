package safqa.app.cluster;

import com.zaxxer.hikari.HikariDataSource;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.postgresql.PGConnection;
import org.postgresql.PGNotification;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.support.AbstractSubscribableChannel;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.stereotype.Component;
import org.springframework.util.MimeTypeUtils;

import javax.sql.DataSource;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.UUID;

/**
 * Several copies of the server may run at once, and each one only knows its own WebSocket clients.
 * Every /topic message is therefore passed to the other copies through PostgreSQL LISTEN/NOTIFY.
 */
@Slf4j
@Component
@ConditionalOnProperty(name = "app.cluster.mode", havingValue = "postgres")
public class PostgresBroadcastRelay implements ChannelInterceptor {

    static final String CHANNEL = "safqa_broadcast";
    static final String RELAYED = "safqaRelayed";
    /** PostgreSQL rejects payloads of 8000 bytes or more. */
    private static final int MAX_PAYLOAD_BYTES = 7900;

    private final String instanceId = UUID.randomUUID().toString();
    private final HikariDataSource dataSource;
    private final JdbcTemplate jdbcTemplate;
    private final MessageChannel brokerChannel;
    private volatile boolean running = true;
    private volatile Connection listener;

    public PostgresBroadcastRelay(DataSource dataSource, JdbcTemplate jdbcTemplate,
                                  @Qualifier("brokerChannel") AbstractSubscribableChannel brokerChannel) throws SQLException {
        this.dataSource = dataSource.unwrap(HikariDataSource.class);
        this.jdbcTemplate = jdbcTemplate;
        this.brokerChannel = brokerChannel;
        brokerChannel.addInterceptor(this);
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        String destination = SimpMessageHeaderAccessor.getDestination(message.getHeaders());
        if (destination == null || !destination.startsWith("/topic/")
                || message.getHeaders().containsKey(RELAYED)
                || !(message.getPayload() instanceof byte[] body)) {
            return message;
        }
        String payload = instanceId + "\n" + destination + "\n" + new String(body, StandardCharsets.UTF_8);
        if (payload.getBytes(StandardCharsets.UTF_8).length > MAX_PAYLOAD_BYTES) {
            log.warn("Message to {} is too large to relay", destination);
            return message;
        }
        try {
            jdbcTemplate.query("SELECT pg_notify(?, ?)", result -> { }, CHANNEL, payload);
        } catch (RuntimeException e) {
            // Local clients still get the message.
            log.error("Could not relay message to {}: {}", destination, e.getMessage());
        }
        return message;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void start() {
        Thread thread = new Thread(this::listen, "broadcast-relay");
        thread.setDaemon(true);
        thread.start();
    }

    private void listen() {
        while (running) {
            try (Connection connection = DriverManager.getConnection(
                    dataSource.getJdbcUrl(), dataSource.getUsername(), dataSource.getPassword());
                 Statement statement = connection.createStatement()) {
                listener = connection;
                statement.execute("LISTEN " + CHANNEL);
                log.info("Broadcast relay is listening");
                PGConnection postgres = connection.unwrap(PGConnection.class);
                while (running) {
                    PGNotification[] notifications = postgres.getNotifications(20_000);
                    if (notifications == null || notifications.length == 0) {
                        // Finds out early when an idle connection was dropped.
                        statement.execute("SELECT 1");
                        continue;
                    }
                    for (PGNotification notification : notifications) deliver(notification.getParameter());
                }
            } catch (SQLException e) {
                if (!running) return;
                log.warn("Broadcast relay lost its connection, retrying: {}", e.getMessage());
                try {
                    Thread.sleep(1000);
                } catch (InterruptedException interrupted) {
                    return;
                }
            }
        }
    }

    private void deliver(String payload) {
        String[] parts = payload.split("\n", 3);
        if (parts.length != 3 || parts[0].equals(instanceId)) return;
        SimpMessageHeaderAccessor headers = SimpMessageHeaderAccessor.create(SimpMessageType.MESSAGE);
        headers.setDestination(parts[1]);
        headers.setContentType(MimeTypeUtils.APPLICATION_JSON);
        headers.setHeader(RELAYED, true);
        try {
            brokerChannel.send(MessageBuilder.createMessage(parts[2].getBytes(StandardCharsets.UTF_8), headers.getMessageHeaders()));
        } catch (RuntimeException e) {
            log.error("Could not deliver relayed message to {}: {}", parts[1], e.getMessage());
        }
    }

    @PreDestroy
    void stop() throws SQLException {
        running = false;
        if (listener != null) listener.close();
    }
}
