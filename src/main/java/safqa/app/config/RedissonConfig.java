package safqa.app.config;

import lombok.extern.slf4j.Slf4j;
import org.redisson.Redisson;
import org.redisson.api.RedissonClient;
import org.redisson.config.Config;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.net.InetSocketAddress;
import java.net.Socket;

@Slf4j
@Configuration
public class RedissonConfig {

    @Value("${spring.data.redis.host:localhost}")
    private String redisHost;

    @Value("${spring.data.redis.port:6379}")
    private int redisPort;

    @Value("${spring.data.redis.password:}")
    private String redisPassword;

    @Bean(destroyMethod = "shutdown")
    public RedissonClient redissonClient() {
        try {
            // Quick connectivity check (1000ms) to prevent application crash if Redis is not running
            try (Socket socket = new Socket()) {
                socket.connect(new InetSocketAddress(redisHost, redisPort), 1000);
            }

            Config config = new Config();
            String address = String.format("redis://%s:%d", redisHost, redisPort);
            config.useSingleServer().setAddress(address)
                    .setConnectionMinimumIdleSize(2)
                    .setConnectionPoolSize(10)
                    .setConnectTimeout(3000)
                    .setTimeout(3000)
                    .setRetryAttempts(2)
                    .setRetryInterval(1000);
            if (!redisPassword.isBlank()) {
                config.useSingleServer().setPassword(redisPassword);
            }

            RedissonClient client = Redisson.create(config);
            log.info("✅ Connected to Redis successfully at {}:{}", redisHost, redisPort);
            return client;
        } catch (Exception e) {
            log.warn("⚠️ Redis server is offline or unreachable at {}:{}. Running with Local In-Memory Lock fallback.", redisHost, redisPort);
            return null;
        }
    }
}
