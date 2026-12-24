package safqa.app;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.postgresql.PGConnection;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.support.AbstractSubscribableChannel;
import safqa.app.cluster.PostgresLock;
import safqa.app.cluster.UploadedImageController;
import safqa.app.exception.LockAcquisitionException;

import javax.sql.DataSource;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = "app.cluster.mode=postgres")
class ClusterModeTest {

    @Autowired private DataSource dataSource;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private PostgresLock lock;
    @Autowired private UploadedImageController images;
    @Autowired private SimpMessagingTemplate messagingTemplate;
    @Autowired @Qualifier("brokerChannel") private AbstractSubscribableChannel brokerChannel;

    @Test
    @DisplayName("القفل يمنع نسختين من السيرفر من العمل على نفس المزاد")
    void lock_IsSharedBetweenInstances() throws Exception {
        PostgresLock otherInstance = new PostgresLock(dataSource);
        CountDownLatch held = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        CompletableFuture<Void> holder = CompletableFuture.runAsync(() -> lock.execute("auction:lock:1", 1, () -> {
            held.countDown();
            try {
                return release.await(20, TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                throw new IllegalStateException(e);
            }
        }));
        assertThat(held.await(10, TimeUnit.SECONDS)).isTrue();

        assertThatThrownBy(() -> otherInstance.execute("auction:lock:1", 1, () -> "no"))
                .isInstanceOf(LockAcquisitionException.class);
        assertThat(otherInstance.execute("auction:lock:2", 1, () -> "free")).isEqualTo("free");

        release.countDown();
        holder.get(10, TimeUnit.SECONDS);
        assertThat(otherInstance.execute("auction:lock:1", 2, () -> "yes")).isEqualTo("yes");
    }

    @Test
    @DisplayName("رسالة من نسخة أخرى تصل لعملاء هذه النسخة، ولا تُعاد لنفس المرسل")
    void broadcasts_TravelBetweenInstances() throws Exception {
        BlockingQueue<Message<?>> received = new LinkedBlockingQueue<>();
        brokerChannel.subscribe(received::add);

        try (Connection other = dataSource.getConnection()) {
            other.createStatement().execute("LISTEN safqa_broadcast");
            Message<?> message = null;
            for (int attempt = 0; attempt < 20 && message == null; attempt++) {
                jdbcTemplate.queryForList("SELECT pg_notify('safqa_broadcast', ?)", "other\n/topic/auctions/7\n{\"a\":\"مزاد\"}");
                message = received.poll(500, TimeUnit.MILLISECONDS);
            }
            assertThat(message).isNotNull();
            assertThat(SimpMessageHeaderAccessor.getDestination(message.getHeaders())).isEqualTo("/topic/auctions/7");
            assertThat(new String((byte[]) message.getPayload(), StandardCharsets.UTF_8)).isEqualTo("{\"a\":\"مزاد\"}");

            Thread.sleep(500);
            received.clear();
            other.unwrap(PGConnection.class).getNotifications(200);

            messagingTemplate.convertAndSend("/topic/auctions/8", (Object) Map.of("price", 5));
            var sent = other.unwrap(PGConnection.class).getNotifications(5000);
            assertThat(sent).hasSize(1);
            assertThat(sent[0].getParameter()).endsWith("\n/topic/auctions/8\n{\"price\":5}");
            Thread.sleep(500);
            assertThat(received).hasSize(1);
            other.createStatement().execute("UNLISTEN *");
        }
    }

    @Test
    @DisplayName("الصورة المرفوعة تُقرأ من قاعدة البيانات")
    void images_AreServedFromDatabase() {
        images.save("cluster-test.jpg", new byte[]{1, 2, 3});

        var response = images.get("cluster-test.jpg");
        assertThat(response.getBody()).containsExactly(1, 2, 3);
        assertThat(response.getHeaders().getContentType()).hasToString("image/jpeg");
        assertThat(images.get("missing.jpg").getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }
}
