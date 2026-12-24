package safqa.app.lock;

import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import safqa.app.cluster.PostgresLock;
import safqa.app.exception.LockAcquisitionException;

import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Supplier;

@Slf4j
@Service
public class DistributedLockService {

    private final RedissonClient redissonClient;
    private final ConcurrentHashMap<String, ReentrantLock> localLocks = new ConcurrentHashMap<>();

    /** Set only when app.cluster.mode=postgres. */
    @Autowired(required = false)
    private PostgresLock postgresLock;

    private static final long DEFAULT_WAIT_TIME = 5;   // أقصى وقت انتظار للحصول على القفل (ثوانٍ)
    private static final long DEFAULT_LEASE_TIME = 10; // مدة صلاحية القفل التلقائية لتفادي التعليق (ثوانٍ)

    public DistributedLockService(@Autowired(required = false) RedissonClient redissonClient) {
        this.redissonClient = redissonClient;
        if (redissonClient != null) {
            log.info("🔒 DistributedLockService initialized using Redisson (Distributed Mode)");
        } else {
            log.warn("🔒 DistributedLockService initialized using Local ReentrantLock fallback (In-Memory Single-Node Mode)");
        }
    }

    public <T> T executeWithLock(String lockKey, Supplier<T> task) {
        return executeWithLock(lockKey, DEFAULT_WAIT_TIME, DEFAULT_LEASE_TIME, task);
    }

    public <T> T executeWithLock(String lockKey, long waitTimeSeconds, long leaseTimeSeconds, Supplier<T> task) {
        if (postgresLock != null) {
            return postgresLock.execute(lockKey, waitTimeSeconds, task);
        } else if (redissonClient != null) {
            return executeWithRedisson(lockKey, waitTimeSeconds, leaseTimeSeconds, task);
        } else {
            return executeWithLocalLock(lockKey, waitTimeSeconds, task);
        }
    }

    private <T> T executeWithRedisson(String lockKey, long waitTimeSeconds, long leaseTimeSeconds, Supplier<T> task) {
        RLock lock = redissonClient.getLock(lockKey);
        boolean isLocked = false;
        try {
            log.debug("Attempting to acquire Redisson lock: [{}] with waitTime: {}s", lockKey, waitTimeSeconds);
            isLocked = lock.tryLock(waitTimeSeconds, leaseTimeSeconds, TimeUnit.SECONDS);
            if (!isLocked) {
                log.warn("Failed to acquire Redisson lock for key: [{}] after waiting {}s", lockKey, waitTimeSeconds);
                throw new LockAcquisitionException("Unable to acquire lock for key: " + lockKey + ". Please try again.");
            }
            log.debug("Redisson lock successfully acquired: [{}]", lockKey);
            return task.get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new LockAcquisitionException("Thread interrupted while waiting for lock: " + lockKey, e);
        } finally {
            if (isLocked && lock.isHeldByCurrentThread()) {
                lock.unlock();
                log.debug("Redisson lock released successfully: [{}]", lockKey);
            }
        }
    }

    private <T> T executeWithLocalLock(String lockKey, long waitTimeSeconds, Supplier<T> task) {
        ReentrantLock lock = localLocks.computeIfAbsent(lockKey, k -> new ReentrantLock());
        boolean isLocked = false;
        try {
            log.debug("Attempting to acquire Local lock: [{}] with waitTime: {}s", lockKey, waitTimeSeconds);
            isLocked = lock.tryLock(waitTimeSeconds, TimeUnit.SECONDS);
            if (!isLocked) {
                log.warn("Failed to acquire Local lock for key: [{}] after waiting {}s", lockKey, waitTimeSeconds);
                throw new LockAcquisitionException("Unable to acquire lock for key: " + lockKey + ". Please try again.");
            }
            log.debug("Local lock successfully acquired: [{}]", lockKey);
            return task.get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new LockAcquisitionException("Thread interrupted while waiting for lock: " + lockKey, e);
        } finally {
            if (isLocked && lock.isHeldByCurrentThread()) {
                lock.unlock();
                log.debug("Local lock released successfully: [{}]", lockKey);
            }
        }
    }

    /**
     * تنفيذ مهمة لا تعيد قيمة (Void Runnable) تحت حماية القفل
     */
    public void executeWithLock(String lockKey, Runnable task) {
        executeWithLock(lockKey, DEFAULT_WAIT_TIME, DEFAULT_LEASE_TIME, () -> {
            task.run();
            return null;
        });
    }
}
