# Architecture

## ملخص عربي

صفقة منصة مزادات عربية مباشرة: المستخدم يسجل ويشحن محفظته، والبائع يضيف منتجاً بصور وينشئ مزاداً، والمزايدون يقدمون مزايدات تظهر للجميع فوراً عبر WebSocket. المزاد يتمدد تلقائياً إذا جاءت مزايدة في آخر 10 ثوانٍ، ثم يقوم جدول زمني بتسوية المزاد وحسم التأمين وتحويل المبلغ للبائع مع عمولة 3%. هذا المستند يشرح المكونات والتدفقات وحالات المزاد وقواعد المال وأماكن الكود.

## What the project is

Safqa is a live Arabic auction platform. Users register, top up a wallet, place bids, and receive real-time updates. Sellers create a product with images and then create an auction for it. Redis-backed locks serialise bidding, anti-sniping extends auctions that receive late bids, and a scheduler settles ended auctions by using held deposits, charging the winner the remaining amount, paying the seller, and recording a 3% commission. It is a university prototype; see `docs/KNOWN_ISSUES.md` before changing deployment or concurrency behaviour.

## Main flows

### 1. Register

1. The user submits `POST /api/v1/auth/register` from `LoginPage`/`RegisterPage`.
2. `AuthService.register()` forces `Role.USER`, hashes the password with BCrypt, and creates a zero-balance wallet.
3. `JwtService.generateToken()` returns a signed JWT; the frontend stores it in `session.ts` and sends it as `Authorization: Bearer ...`.

### 2. Top up

1. The user opens `/account` or `/wallet` and calls `POST /api/v1/wallet/topup`.
2. `WalletService.topUp()` locks the wallet row, increases `availableBalance`, and writes a `TOPUP` transaction row.

### 3. Create product and auction with images

1. On `/auctions/new`, the seller uploads a file with `POST /api/v1/images/upload`.
2. The backend checks the file size, checks JPEG/PNG/WebP magic bytes, stores it under the configured `app.upload.dir`, and returns `/uploads/{uuid}.{ext}`.
3. `POST /api/v1/products` stores the product title, category, and image URLs.
4. `POST /api/v1/auctions` stores the auction with start/end times, starting price, minimum increment, and deposit. If no deposit is supplied, `AuctionService` uses 10% of the starting price.
5. The auction starts as `SCHEDULED` when `startTime` is in the future, or `ACTIVE` when it is already due.

### 4. Bid

1. `POST /api/v1/bids` or STOMP `/app/auctions/{id}/bid` calls `BidService.placeBid()`.
2. `DistributedLockService` takes the Redis lock keyed by auction id.
3. The service checks auction status, `startTime`, `endTime`, minimum next bid, and the caller’s held deposit.
4. It saves the bid, updates `currentPrice` and `highestBidderId`, releases the previous bidder’s hold, and holds the new bidder’s deposit.
5. After commit, it publishes the live update to `/topic/auctions/{id}` and `/topic/auctions`.

### 5. Outbid

1. When a new valid bid replaces the previous highest bidder, `AuctionEventPublisher.notifyOutbid()` sends a notification.
2. The frontend `useOutbidNotifications()` shows a toast and `useAuctionEvents()` updates the price in the React Query cache.
3. See known issue `A4`: the private user queue currently uses numeric IDs while the JWT principal is an email, and the public fallback topic is not access-controlled.

### 6. Anti-sniping extension

1. If a bid arrives within `auction.sniping-window-seconds` (10 seconds by default) of `endTime`, `BidService` adds `auction.extension-seconds` (60 seconds by default).
2. The extended `endTime` is included in the live update and the detail page shows a “تم تمديد المزاد” notice.
3. Known issue `C1`: settlement can race with this extension; see `docs/KNOWN_ISSUES.md`.

### 7. Auction end and settlement

1. `AuctionSchedulerService` runs every `auction.scheduler.settlement-interval-ms` (5 seconds by default) and selects expired ACTIVE auctions.
2. `AuctionSettlementService` fixes the highest bid as winner and final price, then calls `WalletService.settle()`.
3. `WalletService.settle()` consumes the winner’s held deposit, charges any remaining balance, credits the seller with the net payout, records a `COMMISSION` transaction, and sets the auction to `COMPLETED`.
4. A settlement notification is published to `/topic/auctions/{id}` and `/topic/auctions/settled`; the detail page replaces the bid form with a result banner.

### 8. Cancel

1. The seller or an admin calls `POST /api/v1/auctions/{id}/cancel`.
2. `AuctionService.cancelAuction()` checks ownership, sets status to `CANCELLED`, and releases deposit holds.
3. Known issue `C2`: cancellation does not use the Redis auction lock and can interleave with settlement.

### 9. Admin settle

1. An admin opens `/admin/settle`, which calls `GET /api/v1/auctions/all?status=...`.
2. The admin can call `POST /api/v1/wallet/auctions/{id}/settle`.
3. Known issue `F4`: the manual endpoint has no end-time guard, so use it only on an already-ended auction during the demo.

## Component diagram

```text
Browser (React + Vite, Arabic RTL)
  |  REST /api/v1 (axios, JWT header)
  |  STOMP over native WebSocket /ws (no SockJS-only client)
  v
Spring Boot API (port 8081 in dev)
  |-- controller/       HTTP endpoints
  |-- security/         JWT filter, user details
  |-- service/          auth, product, auction, bid, wallet, scheduler, settlement
  |-- lock/             Redisson distributed lock service
  |-- webSocket/        STOMP handlers and event publisher
  |-- repository/       Spring Data JPA
  |-- model/            JPA entities
  |-- dto/              request/response objects
  |-- config/           security, WebSocket, Redis, properties
  |-- exception/        standard ErrorResponse advice
  |
  +---- PostgreSQL (container safqa-postgres, host port 65432)
  |       users, wallets, wallet_transactions, deposit_holds,
  |       products, auctions, bids, Flyway schema history
  |
  +---- Redis (container safqa-redis, host port 6379)
  |       Redisson locks for auction:id keys
  |
  +---- Uploads folder (safqa.app/uploads by default, gitignored)
  |       served publicly at /uploads/{fileName}
  |
  +---- Scheduler threads inside the API process
          activation every 5s, settlement every 5s
```

## Auction status lifecycle

```text
SCHEDULED --(start time reached, scheduler activation)--> ACTIVE
ACTIVE    --(bid in final 10s)--------------------------> ACTIVE (endTime extended)
ACTIVE    --(end time reached, scheduler settlement)---> COMPLETED
ACTIVE    --(winner balance insufficient)--------------> PENDING_PAYMENT (losing deposits released)
PENDING_PAYMENT --(winner tops up, admin settles)------> COMPLETED
ACTIVE/SCHEDULED --(seller/admin cancel)---------------> CANCELLED
ACTIVE    --(late bid writes ENDED, then rolls back)---> ACTIVE (known issue F5)
```

`ENDED` is part of the enum and can be written by some paths, but the stable settled state used by the UI is `COMPLETED`. `PENDING_PAYMENT` keeps the winner's deposit held until an admin settles again; the scheduler does not retry it. The statuses are defined in `src/main/java/safqa/app/enums/AuctionStatus.java`.

## Money rules

- **Wallet balances:** `availableBalance` is spendable money. `heldBalance` is money reserved for an active auction deposit. `wallet.transactions` is the audit ledger.
- **Deposit:** when creating an auction, `depositAmount` is either supplied by the seller or defaults to 10% of `startingPrice` (`AuctionProperties.defaultDepositPercentage`, `AuctionService.java:80-86`). A bidder must have a held deposit before bidding.
- **Top up:** increases `availableBalance` and writes a `TOPUP` transaction.
- **Hold:** moves deposit money from `availableBalance` to `heldBalance` and creates a `DepositHold` row. A new highest bidder is held; the previous highest bidder is released.
- **Release:** moves held money back to available when the bidder is outbid or the auction is cancelled.
- **Settlement:** the winner’s held deposit is used first. If the final price is higher, the remaining amount comes from `availableBalance`. The seller receives `finalPrice - commission`; commission is 3% (`auction.commission-percentage=0.03`).
- **Commission ledger:** settlement writes a `COMMISSION` transaction for display. It does not change any wallet balance and there is no platform wallet. See known issue `F9`.
- **Ended auction UI:** `AuctionResultBanner` replaces the bid form for ENDED, PENDING_PAYMENT, COMPLETED, and CANCELLED.

## Where concerns live

### Backend (`src/main/java/safqa/app/`)

| Folder | Responsibility |
|---|---|
| `controller/` | REST endpoints for auth, auctions, bids, products, wallet, and image upload |
| `service/` | Business rules: `AuthService`, `AuctionService`, `BidService`, `ProductService`, `WalletService`, `AuctionSchedulerService`, `AuctionSettlementService` |
| `lock/` | `DistributedLockService`, the Redisson/local lock wrapper |
| `webSocket/` | `QuickBidHandler`, `WebSocketAuthInterceptor`, `AuctionEventPublisher` |
| `security/` | `JwtService`, `JwtAuthFilter`, `CustomUserDetails`, user details service |
| `config/` | `SecurityConfig`, `WebSocketConfig`, `RedissonConfig`, `AuctionProperties`, `WebConfig`, `ProductCategories` |
| `model/` | `User`, `Wallet`, `WalletTransaction`, `DepositHold`, `Product`, `Auction`, `Bid` |
| `repository/` | Spring Data JPA repositories, including fetch-join and projection queries |
| `dto/` | Request and response records/classes such as `AuctionResponse`, `AuctionLiveUpdateDto`, `ErrorResponse` |
| `mapper/` | Entity-to-DTO mapping |
| `enums/` | `Role`, `AuctionStatus`, transaction/hold statuses |
| `exception/` | Business exceptions and `GlobalExceptionHandler` |
| `resources/application.properties` | Datasource, JPA, Flyway, Redis, JWT, scheduler, commission, and upload settings |
| `resources/db/migration/V1__init_schema.sql` | Original schema; do not edit. Put future schema changes in `V2__...` |
| `src/test/java/` | Unit tests plus `BidRepositoryTest` and `SchemaValidationTest` using Testcontainers |

### Frontend (`frontend/src/`)

| Folder | Responsibility |
|---|---|
| `api/client.ts`, `api/endpoints/` | axios client, auth interceptor, 401/403 handling, typed API calls |
| `api/types/`, `api/queryKeys.ts` | TypeScript DTOs and React Query cache keys |
| `auth/` | `AuthProvider`, session storage, `ProtectedRoute`, `useAuth` |
| `hooks/` | `StompProvider`, auction event hooks, outbid notifications, `useNow` |
| `lib/` | `realtime.ts` event classifier, formatting, categories, wallet helpers, auction helpers |
| `components/` | Layout, cards, bid form, result banner, toasts, alerts |
| `components/ui/` | Button, Card, Dialog, Input, Select, Textarea, Gallery, Countdown, and other primitives |
| `pages/` | Home, auction detail, wallet, account, new auction, my auctions, admin settlement, 404 |
| `features/auth/` | Login and register pages |
| `public/demo/` | Local WebP demo images used by the seed script |
| `scripts/` | `dev-up.ps1`, `dev-down.ps1`, `seed.ps1`, `seed-data.sql`, optional browser E2E scripts |

## REST endpoints

Base URL in dev: `http://127.0.0.1:8081/api/v1`.

| Method | Path | Purpose | Auth |
|---|---|---|---|
| `POST` | `/auth/register` | Register a normal `USER` account | No |
| `POST` | `/auth/login` | Login and receive a JWT | No |
| `GET` | `/auctions/active` | Active auctions; optional `category`, sortable | No |
| `GET` | `/auctions/{id}` | Auction detail with images, seller, bid count, next bid | No |
| `POST` | `/auctions` | Create an auction for a product you own | Yes |
| `GET` | `/auctions/my` | Current seller’s auctions | Yes |
| `GET` | `/auctions/all` | All auctions; optional `status` filter | ADMIN |
| `POST` | `/auctions/{id}/cancel` | Cancel your auction, or any auction as admin | Yes |
| `GET` | `/products` | Products; optional `category` filter | No |
| `GET` | `/products/categories` | Supported category ids | No |
| `GET` | `/products/{id}` | Product detail | No |
| `GET` | `/products/my` | Current seller’s products | Yes |
| `POST` | `/products` | Create a product | Yes |
| `POST` | `/images/upload` | Multipart field `file`; JPEG/PNG/WebP, max 5 MB | Yes |
| `GET` | `/bids/auction/{auctionId}` | Bid history | No |
| `GET` | `/bids/auction/{auctionId}/highest` | Highest bid for an auction | No |
| `POST` | `/bids` | Place a bid | Yes |
| `GET` | `/wallet` | Wallet balances | Yes |
| `POST` | `/wallet/topup` | Top up available balance | Yes |
| `GET` | `/wallet/transactions` | Wallet transaction history | Yes |
| `POST` | `/wallet/auctions/{id}/deposit` | Hold deposit for an auction | Yes |
| `GET` | `/wallet/auctions/{id}/deposit` | Current user’s hold for an auction | Yes |
| `POST` | `/wallet/auctions/{id}/settle` | Manually settle an auction | ADMIN |
| `GET` | `/uploads/{fileName}` | Serve uploaded images from the backend | No |

No Swagger UI or Actuator management endpoints are configured, even though `spring-boot-admin-starter-server` is on the classpath.

## WebSocket destinations

Connect to native STOMP at `/ws` with `Authorization: Bearer <jwt>`. The backend also registers a SockJS endpoint at the same path, but the frontend uses native STOMP.

| Direction | Destination | Purpose |
|---|---|---|
| Subscribe | `/topic/auctions` | Live updates for the active list |
| Subscribe | `/topic/auctions/{id}` | Live price, extension, status, and settlement for one auction |
| Subscribe | `/topic/auctions/settled` | Global settlement notifications |
| Subscribe | `/topic/auctions/status` | Status-change pings |
| Subscribe | `/topic/users/{id}/outbid` | Public outbid fallback; known issue `A4` |
| Subscribe | `/user/queue/notifications` | Intended private outbid/settlement queue; currently mismatched with JWT principal |
| Subscribe | `/user/queue/bids/ack` | Acknowledgement for a quick bid |
| Subscribe | `/user/queue/errors` | Error frame for a quick bid |
| Send | `/app/auctions/{id}/bid` | Quick bid with `{ "amount": number }` |
| Send | `/app/quick-bid` | Alternative quick-bid destination carrying `auctionId` and `amount` |

For exact implementation details, start with `config/WebSocketConfig.java`, `webSocket/QuickBidHandler.java`, and `webSocket/AuctionEventPublisher.java`.
