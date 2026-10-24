package safqa.app.lock;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.stereotype.Service;
import safqa.app.exception.LockAcquisitionException;

import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

@Slf4j
@Service
@RequiredArgsConstructor
public class DistributedLockService {
    private final RedissonClient redissonClient;
    private static final long DEFAULT_WAIT_TIME = 5;   // أقصى وقت انتظار للحصول على القفل (ثوانٍ)
    private static final long DEFAULT_LEASE_TIME = 10; // مدة صلاحية القفل التلقائية لتفادي التعليق (ثوانٍ)
    public <T> T executeWithLock(String lockKey, Supplier<T> task) {
        return executeWithLock(lockKey, DEFAULT_WAIT_TIME, DEFAULT_LEASE_TIME, task);
    }
    public <T> T executeWithLock(String lockKey, long waitTimeSeconds, long leaseTimeSeconds, Supplier<T> task) {
        RLock lock = redissonClient.getLock(lockKey);
        boolean isLocked = false;
        try {
            log.debug("Attempting to acquire lock: [{}] with waitTime: {}s", lockKey, waitTimeSeconds);
            isLocked = lock.tryLock(waitTimeSeconds, leaseTimeSeconds, TimeUnit.SECONDS);
            if (!isLocked) {
                log.warn("Failed to acquire lock for key: [{}] after waiting {}s", lockKey, waitTimeSeconds);
                throw new LockAcquisitionException("Unable to acquire lock for key: " + lockKey + ". Please try again.");
            }
            log.debug("Lock successfully acquired: [{}]", lockKey);
            return task.get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new LockAcquisitionException("Thread interrupted while waiting for lock: " + lockKey, e);
        } finally {
            if (isLocked && lock.isHeldByCurrentThread()) {
                lock.unlock();
                log.debug("Lock released successfully: [{}]", lockKey);
            }
        }
    }
    /**
     * تنفيذ مهمة لا تعيد قيمة (Void Runnable) تحت حماية القفل الموزع
     */
    public void executeWithLock(String lockKey, Runnable task) {
        executeWithLock(lockKey, DEFAULT_WAIT_TIME, DEFAULT_LEASE_TIME, () -> {
            task.run();
            return null;
        });
    }
}
