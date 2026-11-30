# Known issues

## ملخص عربي

هذا المشروع نموذج جامعي للتجربة والعرض فقط، وليس جاهزاً للإنتاج. الأسرار الموجودة في `application.properties` قيم تطوير معروفة ويجب اعتبارها مسربة، لذلك لا تستخدم هذا المشروع كما هو على أي خادم عام. هذا المستند يرتب المشاكل المعروفة حسب أثرها على العرض الحي، ثم يجمعها حسب المجال مع رقم المشكلة، والخطورة، وموقع الملف والسطر، وشرح قصير، وأصغر إصلاح مقترح.

> This project is a university prototype. It is NOT production-ready. The JWT secret and DB password in application.properties are committed development values and must be treated as compromised; do not deploy it as is.

## How to read this list

- **Static** means the problem was confirmed by reading the source during the final audit. It was not reproduced with a failing integration test.
- **Static + test gap** means the source shows the problem and the current tests do not cover the real transaction/concurrency path. Mocked service tests can make some paths look correct even when production Spring transactions would roll them back.
- **Verified by tests** is used only for the upload safety fix completed during this handover and for the normal green test suite. It does **not** mean the race conditions below were reproduced.
- Line numbers were recorded during the final audit. Small line shifts are possible after the handover upload fix; use the symbol names if a line has moved.
- `S6` and `S14` from the final audit are not listed as open issues because they were fixed in this handover: multipart limits were added, oversized uploads now return the standard Arabic 400 response, and upload validation now checks JPEG/PNG/WebP magic bytes.

## Demo-first priorities

These are the issues that matter most if you show the app live. Handle them with the demo script in `docs/DEMO.md`.

1. **S1, S2** — Treat the committed JWT secret and DB password as compromised; never expose the app outside the local machine.
2. **C4, C3** — Redis locks silently become JVM-local when Redis is unavailable; the fixed 10-second lease can expire during slow work.
3. **C1, C2, F3, F2** — Settlement, cancellation, and anti-sniping can race; `PENDING_PAYMENT` does not persist.
4. **F1** — Two rapid deposit requests can double-hold the same deposit.
5. **A1** — WebSocket status frames can be misclassified, leaving a cancelled or ended auction bidable in the UI.
6. **A4, A2** — Outbid user queues use the wrong principal and HTTP 403 logs the user out.
7. **F8** — Auction `#5` has seeded bids without deposit holds; do not bid on or settle it.
8. **S7, S3** — The dev script exposes services on all interfaces and CORS/WebSocket origins are wildcarded.

The complete prioritised list is below. “Priority 1” means fix before any real deployment, not necessarily before a local university demo.

---

## 1. Money, wallet, and settlement

| ID | Severity | File and line | Explanation | Minimal fix | Evidence |
|---|---|---|---|---|---|
| F1 | High | `src/main/java/safqa/app/service/WalletService.java:122-160`; `src/main/resources/db/migration/V1__init_schema.sql:102-114` | `holdDeposit()` checks for an existing hold before the wallet row lock and never rechecks, so two concurrent requests can both deduct the same deposit and insert duplicate holds. | Re-check the hold after `findByUserIdForUpdate()` and add `UNIQUE (user_id, auction_id)` in a new migration. | Static |
| F2 | High | `src/main/java/safqa/app/service/WalletService.java:320-326` | `PENDING_PAYMENT` is saved and then an exception is thrown inside the same `@Transactional` method, so Spring rolls the status back and the scheduler retries forever with the deposit still held. | Persist the failure state in a separate `REQUIRES_NEW` transaction or replace it with an explicit retry/forfeit flow, and make the scheduler skip it. | Static + test gap |
| F3 | High | `src/main/java/safqa/app/service/AuctionSettlementService.java:44-83` | Winner and final price are committed before `walletService.settle()` runs, so a money failure leaves an ACTIVE auction with a winner but no debit, payout, or status change. | Make winner selection plus settlement one `@Transactional` method using `findByIdForUpdate()`, and publish notifications after commit. | Static + test gap |
| F4 | Medium | `src/main/java/safqa/app/service/AuctionSettlementService.java:44-67`; `src/main/java/safqa/app/controller/WalletController.java:90-94` | The admin settle endpoint skips only COMPLETED and CANCELLED, so it can settle a SCHEDULED or still-running ACTIVE auction before `endTime`. | Require `now >= endTime` and an allowed status before fixing the winner or moving money. | Static |
| F5 | Low | `src/main/java/safqa/app/service/BidService.java:105-110` | A late bid writes `ENDED` inside a `TransactionTemplate` and then throws, so the status write is rolled back and the auction stays ACTIVE until the scheduler catches it. | Remove the status write here and let the scheduler end the auction, or save it in a separate transaction before throwing. | Static + test gap |
| F6 | Medium | `src/main/java/safqa/app/service/AuctionSchedulerService.java:29-55` | One outer `@Transactional` batch catches failures inside the loop, so a rollback-only transaction can still publish activation events and then lose every activation at commit. | Use a per-auction `REQUIRES_NEW` transactional method and publish only after it returns. | Static + test gap |
| F7 | Medium | `src/main/java/safqa/app/service/WalletService.java:190-199,288-300,330-334` | If a hold record and the wallet `held_balance` diverge, `releaseDeposit()` marks the hold RELEASED while returning less and settlement can under-charge the winner but still pay the seller in full. | Fail loudly when `heldBalance < hold.amount` and compute `remainingToPay` from the actual wallet deduction. | Static |
| F8 | Medium | `frontend/scripts/seed-data.sql:73-92,94-119` | The seeded iPhone auction has bids without matching deposit holds or wallet debits, so settling it pays the seller from funds that were never escrowed. | Insert matching holds and transactions in the seed, or keep that fixture out of settlement. | Static |
| F9 | Low | `src/main/java/safqa/app/service/WalletService.java:352-375` | A COMMISSION row is written on the seller wallet but has no balance effect and there is no platform wallet, so a consumer summing transaction amounts can double-count it. | Store commission as metadata on the PAYOUT row or introduce a real platform wallet. | Static |
| F10 | Low | `src/main/java/safqa/app/service/WalletService.java:65-66,458-467`; `src/main/resources/db/migration/V1__init_schema.sql:22` | `findByUserIdForUpdate()` cannot lock a wallet that does not exist, so two concurrent top-ups can race on the unique `wallets.user_id` insert. | Throw a controlled not-found error instead of auto-creating in this racy path. | Static |
| F11 | Medium | `src/main/java/safqa/app/service/AuctionService.java:156-169`; `src/main/java/safqa/app/service/AuctionSchedulerService.java:41-51` | Cancellation and activation publish WebSocket events inside `@Transactional`, so clients can be told about state that later rolls back. | Register `TransactionSynchronization.afterCommit` callbacks or publish after the transaction method returns. | Static |

---

## 2. Concurrency, locks, and lifecycle

| ID | Severity | File and line | Explanation | Minimal fix | Evidence |
|---|---|---|---|---|---|
| C1 | High | `src/main/java/safqa/app/service/AuctionSchedulerService.java:63-75`; `src/main/java/safqa/app/service/AuctionSettlementService.java:44-83`; `src/main/java/safqa/app/service/BidService.java:165-177` | The scheduler snapshots expired auctions before taking the auction lock, so a bid can extend `endTime` first and settlement can then settle the extended auction early. | Re-read under a DB row lock inside settlement and verify `status == ACTIVE && !now.isBefore(endTime)`. | Static |
| C2 | High | `src/main/java/safqa/app/service/AuctionService.java:132-160`; `src/main/java/safqa/app/service/AuctionSettlementService.java:44-83`; `src/main/java/safqa/app/service/WalletService.java:249-256,380-382` | Cancellation uses only a DB lock, while settlement can still charge the winner and force COMPLETED after a cancellation releases deposits. | Make cancellation use the same `auction:lock:{id}` Redis lock and reject CANCELLED inside `WalletService.settle()`. | Static |
| C3 | High | `src/main/java/safqa/app/lock/DistributedLockService.java:22-23,46-66` | The fixed 10-second lease disables Redisson watchdog renewal, so another node can acquire a lock while the first transaction is still running. | Use watchdog-managed `tryLock(wait, TimeUnit.SECONDS)` or a lease longer than worst-case work, plus DB-level protection. | Static |
| C4 | High | `src/main/java/safqa/app/config/RedissonConfig.java:24-48`; `src/main/java/safqa/app/lock/DistributedLockService.java:25-43` | If Redis is unreachable at startup the `redissonClient` bean is null and each instance silently falls back to a JVM-local lock, losing cross-node mutual exclusion. | Fail fast in production or require an explicit opt-in flag for local fallback; keep Redisson reconnect/retry. | Static |
| C5 | Medium | `src/main/java/safqa/app/service/AuctionSchedulerService.java:29-55`; `src/main/java/safqa/app/repository/AuctionRepository.java:26-27` | Activation has no distributed lock or conditional update, so two instances can activate the same SCHEDULED auction and emit duplicate events. | Use a conditional update `WHERE status = 'SCHEDULED'` and publish only when one row was updated. | Static |
| C6 | Low | `src/main/java/safqa/app/service/BidService.java:165-177`; `src/main/java/safqa/app/config/AuctionProperties.java:17-18`; `src/main/resources/application.properties:35-36` | Anti-sniping extends the previous end time with no cap and the configured seconds are not validated as positive. | Cap total extension and validate both properties at startup. | Static |
| C7 | Low | `src/main/java/safqa/app/config/RedissonConfig.java:32-40`; `src/main/resources/application.properties:29-30` | Only Redis host and port are configurable, with no password, ACL, TLS, timeout, database, or env overrides, and the probe accepts any TCP listener. | Externalise full Redisson connection and security settings and use a real Redis PING check. | Static |
| C8 | Medium | `src/test/java/safqa/app/service/BidConcurrencyTest.java:88-103,139-158`; `src/test/java/safqa/app/service/AuctionSettlementServiceTest.java:76-80`; `src/test/java/safqa/app/service/AuctionSchedulerServiceTest.java:59-93` | The concurrency tests use fallback locks and mocked transactions, so none of the real Redis/PostgreSQL races above can be detected. | Add Testcontainers integration tests for concurrent bids, settlement/cancel interleaving, lock expiry, and duplicate holds. | Static + test gap |

---

## 3. Security, JWT, and uploads

| ID | Severity | File and line | Explanation | Minimal fix | Evidence |
|---|---|---|---|---|---|
| S1 | Critical | `src/main/resources/application.properties:44`; `src/main/java/safqa/app/security/JwtService.java:37-45,68-70` | The JWT signing key is a well-known tutorial constant, so anyone who recognises it can sign valid tokens for any known email including the admin. | Generate a fresh 32-byte secret, inject it from env/secret store, fail startup if missing or default, and rotate it. | Static |
| S2 | High | `src/main/resources/application.properties:6-8`; `README.md:76`; `frontend/scripts/dev-up.ps1:105` | Database username and password are committed in plaintext and would give full database access if reused outside local development. | Use env placeholders, rotate the value, and restrict DB network exposure. | Static |
| S3 | Medium | `src/main/java/safqa/app/config/SecurityConfig.java:83-94`; `src/main/java/safqa/app/config/WebSocketConfig.java:30-38` | HTTP CORS allows all origins with credentials and STOMP handshake origins are wildcarded, which becomes cross-origin credentialed access if cookie auth is ever added. | Configure an explicit frontend origin allowlist for both HTTP and WebSocket. | Static |
| S4 | Medium | `src/main/resources/application.properties:45`; `src/main/java/safqa/app/security/JwtService.java:37-45`; `src/main/java/safqa/app/security/JwtAuthFilter.java:41-59`; `src/main/java/safqa/app/controller/AuthController.java:23-33` | There is no `jti`, token version, denylist, logout, or refresh rotation, so a stolen token or changed role stays valid for 24 hours. | Add a token id checked against Redis or a DB token version, add logout, and shorten access-token lifetime. | Static |
| S5 | Medium | `src/main/java/safqa/app/controller/AuthController.java:23-33`; `src/main/java/safqa/app/service/AuthService.java:74-77`; `src/main/java/safqa/app/config/SecurityConfig.java:36-63` | Login and registration have no rate limit, lockout, or backoff, so credential stuffing is practical if weak passwords are used. | Add a Redis-backed per-IP and per-account rate limiter on both endpoints. | Static |
| S7 | Medium | `frontend/scripts/dev-up.ps1:105-106,117-129,152,175-177`; `frontend/scripts/seed.ps1:16` | The dev script binds backend and frontend to all interfaces, starts Redis without a password, and prints usable demo credentials. | Bind dev services to `127.0.0.1`, require a Redis password, and label all printed accounts as demo-only. | Static |
| S8 | Low | `src/main/java/safqa/app/config/SecurityConfig.java:46-48` | Swagger/OpenAPI is anonymous in every environment, which helps reconnaissance. | Disable docs in the production profile or require authentication/IP allowlist. | Static |
| S9 | Low | `src/main/java/safqa/app/service/AuthService.java:38-40`; `src/main/java/safqa/app/exception/GlobalExceptionHandler.java:20-29` | Registration returns an email-specific “already registered” message, allowing account enumeration. | Return a generic registration failure message. | Static |
| S10 | Low | `src/main/java/safqa/app/dto/RegisterRequest.java:27-29` | The password rule is only `@Size(min = 6)`, with no complexity, breach check, or maximum length. | Require at least 12 characters and cap at 72 bytes before BCrypt. | Static |
| S11 | Low | `src/main/java/safqa/app/config/SecurityConfig.java:42-49` | `/api/v1/auth/**` and `/ws/**` are permitted wholesale; there is no current bypass, but future sensitive routes under `/auth` would be public by default. | Permit only `/auth/register` and `/auth/login` and protect new routes explicitly. | Static (potential future risk) |
| S12 | Medium | `src/main/resources/application.properties:15-16`; `src/main/java/safqa/app/service/AuctionService.java:56,106,135,160,180`; `src/main/java/safqa/app/service/BidService.java:68,175,180` | `spring.jpa.show-sql=true` plus info-level business logging can leak user, wallet, and bid data and slow production. | Disable SQL logging in a production profile and lower routine logs to debug. | Static |
| S13 | Medium | `src/test/java/safqa/app/service/AuthServiceTest.java:63-102`; controller tests in `src/test/java/safqa/app/controller/` | There are no filter-chain tests for tampered/expired JWTs, anonymous denial, admin-only 403, CORS, or upload rejection. | Add focused `@WebMvcTest`/filter-chain tests for those behaviours. | Static + test gap |

**Fixed during this handover:** `S6` (image validation) and `S14` (multipart limits). The fix is in `ImageUploadController.java`, `GlobalExceptionHandler.java`, and `application.properties`, with two new backend tests. It was verified with 66 backend tests plus a live 3.3 MB JPEG upload, SVG rejection, 9.5 MB rejection, and frontend render check.

---

## 4. Realtime and frontend API consistency

| ID | Severity | File and line | Explanation | Minimal fix | Evidence |
|---|---|---|---|---|---|
| A1 | High | `src/main/java/safqa/app/dto/AuctionLiveUpdateDto.java:8-21`; `src/main/java/safqa/app/webSocket/AuctionEventPublisher.java:88-96`; `src/main/java/safqa/app/service/AuctionService.java:162-169`; `frontend/src/lib/realtime.ts:9-25`; `frontend/src/hooks/useAuctionEvents.ts:36-54` | Status frames serialize null fields by default and the frontend classifies by key presence, so status/cancellation pings can be treated as live updates and the detail page may keep showing a bid form. | Add `@JsonInclude(NON_NULL)`, classify by non-null values, and propagate `status` on cancellation with a forced detail refetch. | Static |
| A2 | Medium | `frontend/src/api/client.ts:36-47`; `frontend/src/auth/AuthProvider.tsx:57-65` | The frontend treats HTTP 403 as session expiry and logs the user out, although 403 means an authorization failure. | Clear the session only on 401 and show a forbidden state for 403. | Static |
| A3 | Medium | `frontend/src/hooks/StompProvider.tsx:9-11`; `frontend/src/api/client.ts:7-8` | REST defaults to `127.0.0.1:8081` but STOMP defaults to `localhost:8080`, and a relative `VITE_API_BASE_URL` makes `new URL(apiBase)` throw. | Share one base-URL resolver and use `new URL(apiBase, window.location.origin)`, or require `VITE_WS_URL`. | Static |
| A4 | Medium | `src/main/java/safqa/app/webSocket/AuctionEventPublisher.java:45-49,73-78`; `src/main/java/safqa/app/security/JwtService.java:37-44`; `src/main/java/safqa/app/security/CustomUserDetails.java:32-34`; `frontend/src/hooks/useOutbidNotifications.ts:6-15` | User-targeted STOMP messages use numeric IDs while the authenticated principal name is the email, and the public `/topic/users/{id}/outbid` fallback exposes another user’s outbid data. | Send to the principal name consistently, subscribe to `/user/queue/notifications`, and remove or protect the public topic. | Static |
| A5 | Low | `frontend/src/api/client.ts:23-34`; `src/main/java/safqa/app/controller/ImageUploadController.java:38-43,75-76` | Only `/uploads/` URLs are resolved to the backend origin, so a different relative upload base URL would be treated as frontend-relative. | Prefix every backend-relative returned URL with the API origin. | Static (potential config override) |
| A6 | Low | `frontend/src/lib/format.ts:20-24`; `frontend/src/pages/NewAuctionPage.tsx:26-32`; backend DTOs use `LocalDateTime` | Browser and server exchange timezone-less timestamps, so countdowns and `@Future` validation diverge if their zones differ. | Exchange UTC `Instant`/offset timestamps and format in the intended zone. | Static (potential in different zones) |

---

## 5. Tests

| ID | Severity | File and line | Explanation | Minimal fix | Evidence |
|---|---|---|---|---|---|
| T1 | Medium | `frontend/package.json:6-12`; `frontend/src/lib/realtime.ts:6-26`; `frontend/src/api/client.ts:36-67` | There are no frontend unit tests for the WebSocket classifier, 401/403 interceptor, or session-expiry logic. | Add Vitest tests and an `npm test` script. | Static + test gap |
| T2 | Medium | `src/test/java/safqa/app/controller/AuctionControllerTest.java:34-41`; `WalletControllerTest.java:36-46`; `BidControllerTest.java:32-39` | Controller tests call methods directly with Mockito, bypassing HTTP security, Jackson, validation, and exception mapping. | Add focused `@WebMvcTest` tests for representative endpoints and error payloads. | Static + test gap |
| T3 | Medium | no `src/test/.../*WebSocket*Test.java`; `src/main/java/safqa/app/webSocket/QuickBidHandler.java:37-105`; `WebSocketAuthInterceptor.java:30-85` | STOMP destinations, auth headers, partial payload serialization, ACK/error frames, and outbid routing have no automated tests. | Add STOMP client integration tests asserting destinations and payload fields. | Static + test gap |
| T4 | Medium | `src/main/java/safqa/app/service/WalletService.java:320-326`; `frontend/src/pages/AdminSettlementPage.tsx:46-57`; `WalletServiceTest.java`; `AuctionSettlementServiceTest.java` | The insufficient-balance/`PENDING_PAYMENT` path has no backend service test and the admin page does not refetch on settlement error, so stale status can remain visible. | Add the missing service test and invalidate admin queries on error. | Static + test gap |
| T5 | Low | `frontend/scripts/auth-e2e.mjs:4-5`; `frontend/scripts/ws-probe.mjs:3-5`; `frontend/scripts/dev-up.ps1:4-7` | E2E and dev scripts still hard-code localhost URLs, so they cannot be reused in CI without edits. | Read URLs from environment variables too; browser and JDK paths are now configurable through `SAFQA_CHROME_PATH` and `SAFQA_JAVA_HOME`. | Static |

---

## 6. Deployment and documentation

| ID | Severity | File and line | Explanation | Minimal fix | Evidence |
|---|---|---|---|---|---|
| S15 | High | file inventory: only `frontend/scripts/dev-up.ps1` and `dev-down.ps1`; `README.md:80-89`; `frontend/README.md:26-56` | There is no Dockerfile, Compose file, production profile, TLS/proxy config, health check, or documented production build with baked `VITE_*` values. | Add a production build/deploy recipe with env-injected secrets, static SPA fallback, API/WS proxy, and container manifests. | Static |
| P1 | Low | `README.md:26,41`; `pom.xml:34-162`; `src/main/java/safqa/app/Application.java:6-12` | The old README claimed Spring Boot Admin/Actuator integration, but no Actuator dependency or admin configuration exists; this handover README removes the claim. | Add the dependency/configuration only if monitoring is actually needed. | Static |
| P2 | Low | `frontend/vite.config.ts:5-10`; `frontend/index.html:5-12` | Vite `base` and SPA deep-link fallback are not configured, so client routes like `/auctions/123` break on static hosts without rewrite rules. | Set `base` for the deployment path and document index fallback. | Static (host-dependent) |

---

## What is actually verified

- **Verified by tests during this handover:** `.\mvnw.cmd test` passed with **66 tests**, including the new magic-byte rejection test and the new standard-error test. `npm run build` and `npm run lint` results are recorded in the final handover report.
- **Verified live during this handover:** a real 3.3 MB JPEG uploaded through the API returned HTTP 201, was served from `/uploads` as `image/jpeg`, and rendered in the auction detail page at 1800×1800; an SVG upload returned 400 with Arabic text and a 9.5 MB JPEG returned 400 with the standard Arabic size message.
- **Not reproduced with failing tests:** F2, F3, F5, F6, C1, C2, C3, C4, C5, and most A/T findings. They come from static reading of the current code and from the absence of integration coverage. Treat them as real risks, but do not claim a browser reproduction unless you have actually performed it.
- **Previously verified before this handover:** backend 64 tests, frontend build/lint, auth/browse/bidding e2e, settlement e2e 13/13, seller e2e 7/7, visual check 147/147, and admin checks. Those numbers are historical evidence for the prior state, not proof that the race issues are fixed.
