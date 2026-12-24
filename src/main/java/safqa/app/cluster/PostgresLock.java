package safqa.app.cluster;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import safqa.app.exception.LockAcquisitionException;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

/** A lock shared by all running copies of the server, held as a PostgreSQL advisory lock. */
@Component
@ConditionalOnProperty(name = "app.cluster.mode", havingValue = "postgres")
public class PostgresLock {

    private static final long RETRY_MS = 50;

    private final DataSource dataSource;
    /** Each holder keeps one connection while its task needs another, so holders must never fill the pool. */
    private final Semaphore holders = new Semaphore(3, true);

    public PostgresLock(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    public <T> T execute(String key, long waitSeconds, Supplier<T> task) {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(waitSeconds);
        boolean permitted = false;
        try {
            permitted = holders.tryAcquire(waitSeconds, TimeUnit.SECONDS);
            if (!permitted) throw new LockAcquisitionException("Unable to acquire lock for key: " + key + ". Please try again.");
            try (Connection connection = dataSource.getConnection()) {
                while (!call(connection, "SELECT pg_try_advisory_lock(hashtextextended(?, 0))", key)) {
                    if (System.nanoTime() >= deadline) {
                        throw new LockAcquisitionException("Unable to acquire lock for key: " + key + ". Please try again.");
                    }
                    Thread.sleep(RETRY_MS);
                }
                try {
                    return task.get();
                } finally {
                    call(connection, "SELECT pg_advisory_unlock(hashtextextended(?, 0))", key);
                }
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new LockAcquisitionException("Thread interrupted while waiting for lock: " + key, e);
        } catch (SQLException e) {
            throw new LockAcquisitionException("Database lock failed for key: " + key, e);
        } finally {
            if (permitted) holders.release();
        }
    }

    private static boolean call(Connection connection, String sql, String key) throws SQLException {
        try (PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, key);
            try (ResultSet result = statement.executeQuery()) {
                return result.next() && result.getBoolean(1);
            }
        }
    }
}
