# Safqa (صفقة)

صفقة هي منصة مزادات عربية مباشرة بُنيت كمشروع جامعي. تتيح للمستخدم شحن محفظته، والمزايدة مع تحديث السعر فوراً، وتمديد المزاد تلقائياً عند المزايدات المتأخرة، ثم تسوية المزاد وحسم التأمين وتحويل المبلغ للبائع مع عمولة 3%. يستهدف المستند التالي المطورين والطلاب الذين سيكملون المشروع، وليس مستخدمين نهائيين.

**Safqa (صفقة)** — a real-time Arabic auction platform built as a university project.

## What it is

Safqa is a demo-scale auction application with a React (RTL, Arabic-only) frontend and a Spring Boot REST/WebSocket backend. It includes:

- wallet top-ups, available/held balances, and deposit holds for bidding eligibility
- live bidding over STOMP/WebSocket with price, extension, status, and outbid updates
- anti-sniping: a bid in the final 10 seconds extends the auction by 60 seconds
- scheduled settlement that consumes the winner’s deposit, charges the remainder, pays the seller, and records a 3% commission
- product creation with JPEG/PNG/WebP image uploads (5 MB file limit, 6 MB request limit)
- seller screens (`/auctions/new`, `/my-auctions`) and an admin settlement screen (`/admin/settle`)

This is a university prototype, not a production service. See [Known limitations](#known-limitations-and-honesty-note) and [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) before changing deployment, security, or concurrency behaviour.

## Screenshots

All screenshots were captured from the seeded local demo with demo accounts only. Desktop images are 1280 px wide; mobile images are 390 px wide.

<table>
  <tr>
    <td><img src="docs/screenshots/01-home.png" alt="Home page with auction cards" width="360"><br><sub>01 — Home and auction cards</sub></td>
    <td><img src="docs/screenshots/02-auction-detail.png" alt="Auction detail" width="360"><br><sub>02 — Auction detail, gallery and bid panel</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/03-live-bidding.png" alt="Live bidding" width="360"><br><sub>03 — Live bidding confirmation</sub></td>
    <td><img src="docs/screenshots/04-wallet.png" alt="Wallet" width="360"><br><sub>04 — Wallet balances and history</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/05-new-auction.png" alt="Create auction" width="360"><br><sub>05 — Seller create-auction page</sub></td>
    <td><img src="docs/screenshots/06-my-auctions.png" alt="My auctions" width="360"><br><sub>06 — Seller my-auctions page</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/07-admin-settle.png" alt="Admin settle" width="360"><br><sub>07 — Admin settlement page</sub></td>
    <td><img src="docs/screenshots/08-login.png" alt="Login" width="360"><br><sub>08 — Login page</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/09-home-mobile.png" alt="Mobile home" width="180"><br><sub>09 — Mobile home</sub></td>
    <td><img src="docs/screenshots/10-auction-detail-mobile.png" alt="Mobile auction detail" width="180"><br><sub>10 — Mobile auction detail</sub></td>
  </tr>
</table>

## Features

### For bidders

- register/login, browse and sort active auctions, open auction details with image galleries
- place bids over REST or quick-bid over STOMP, with live price and highest-bidder updates
- receive outbid notifications and see the deposit move from the previous bidder to the new highest bidder
- top up a wallet and review `available`, `held`, and the full transaction ledger

### For sellers

- create products with uploaded JPEG/PNG/WebP images
- create auctions with start/end time, starting price, minimum increment, and optional deposit
- review their own auctions in `/my-auctions` and cancel them when needed

### For admins

- read all auctions with a status filter in `/admin/settle`
- manually settle an already-ended auction (the endpoint has no end-time guard; see known issues)

## Tech stack

| Layer | Technology | Version in this repo |
|---|---|---|
| Backend language | Java | 17 |
| Backend framework | Spring Boot | 4.1.1 |
| Security | Spring Security + JJWT | Spring Boot 4.1.1 / JJWT 0.12.6 |
| Persistence | Spring Data JPA + Flyway | Spring Boot 4.1.1 |
| Database | PostgreSQL | `postgres:16-alpine` in dev scripts |
| Locks | Redis + Redisson | Redis 7 / Redisson 3.45.0 |
| Realtime | STOMP over WebSocket (native `/ws`; SockJS fallback registered) | Spring WebSocket 4.1.1 |
| Scheduling | Spring scheduler for activation and settlement | 5 second intervals |
| Frontend framework | React | 19.3.1 |
| Build tool | Vite | 8.4.0 |
| Language | TypeScript | 7.0.2 |
| Routing | React Router | 7.18.7 |
| Data fetching | TanStack Query + Axios | 5.108.4 / 1.21.1 |
| Styling | Tailwind CSS v4 | 4.3.5 |
| Frontend lint | oxlint | 1.94.0 |
| Browser E2E helpers | Puppeteer Core + sharp | 25.19.0 / 0.35.6 |

## Architecture overview

```mermaid
flowchart LR
    Browser[React + Vite<br/>Arabic RTL UI] -->|REST /api/v1 + JWT| API[Spring Boot API<br/>port 8081 in dev]
    Browser -->|STOMP over /ws| WS[WebSocket broker]
    subgraph Backend process
      API --> Services[auth / auction / bid / wallet / settlement]
      API --> Scheduler[activation + settlement scheduler]
      Services --> WS
    end
    Services -->|JPA| DB[(PostgreSQL<br/>safqa_db)]
    Services -->|Redisson locks| Redis[(Redis<br/>auction locks)]
    Services -->|file:/uploads| Uploads[Uploads folder<br/>gitignored]
    Scheduler --> Services
```

```mermaid
stateDiagram-v2
    [*] --> SCHEDULED
    SCHEDULED --> ACTIVE: scheduler activation at startTime
    ACTIVE --> ACTIVE: bid in final 10s extends endTime by 60s
    ACTIVE --> COMPLETED: scheduler settlement
    ACTIVE --> PENDING_PAYMENT: intended insufficient-balance path
    ACTIVE --> CANCELLED: seller/admin cancel
    SCHEDULED --> CANCELLED: seller/admin cancel
    PENDING_PAYMENT --> COMPLETED: intended, not reliable yet
```

`PENDING_PAYMENT` and some `ENDED` writes are known to be unreliable; the UI treats `COMPLETED` and `CANCELLED` as the stable finished states. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full lifecycle, code map, and destination list.

## How an auction works

1. A seller creates a product, uploads an image, then creates an auction with times, starting price, minimum increment, and deposit.
2. A bidder must have a held deposit for that auction before a bid is accepted.
3. `BidService` takes a Redisson lock keyed by the auction id, validates the amount, writes the bid, and moves the hold to the new highest bidder.
4. If the bid lands in the final 10 seconds, the end time is extended by 60 seconds; the extension is broadcast live.
5. Every 5 seconds the scheduler finds expired `ACTIVE` auctions and settles them: the winner’s held deposit is consumed, any remainder is charged from the available balance, the seller is credited, and a `COMMISSION` ledger row is written.
6. The detail page shows a result banner instead of the bid form once the auction reaches a finished state.

### Money rules

- `availableBalance` is spendable; `heldBalance` is reserved for an active auction deposit.
- Default deposit is **10% of the starting price** when the seller does not supply `depositAmount`.
- Commission is **3%** of the final price (`auction.commission-percentage=0.03`).
- The seller receives `finalPrice - commission`; the commission is recorded in the ledger, not moved to a platform wallet.
- Wallet top-ups and settlement write `WalletTransaction` rows for audit/history.

## Quick start (Windows)

### Prerequisites

- JDK 17
- Docker Desktop
- Node.js and npm (Vite 8)
- PowerShell

### 1. Clone

```powershell
git clone https://github.com/gabal-ahmed/safqa.git safqa
cd safqa
```

### 2. Start everything with the dev script

Set a JDK 17 path first if it is not already in `JAVA_HOME`:

```powershell
$env:SAFQA_JAVA_HOME = 'C:\path\to\jdk-17'
powershell -NoProfile -ExecutionPolicy Bypass -File .\frontend\scripts\dev-up.ps1
```

The script starts PostgreSQL and Redis containers, starts the Spring API, waits for the API, seeds demo data, then starts Vite. It resolves paths from its own location, so it can be run from any directory; the relative command above assumes the repository root.

| URL | Purpose |
|---|---|
| `http://localhost:5173` | Frontend UI |
| `http://127.0.0.1:8081/api/v1` | REST API base URL |
| `http://127.0.0.1:8081/ws` | Native STOMP endpoint |
| `http://127.0.0.1:8081/uploads/{fileName}` | Uploaded product images |
| `safqa-postgres` host port `65432` | PostgreSQL container |
| `safqa-redis` host port `6379` | Redis container |

`dev-up.ps1` binds the frontend with `--host` and the backend on all interfaces. This is convenient for a local demo only; do not expose it on a public or untrusted network.

### 3. Demo accounts

These are **local demo credentials only**. All passwords are `Test1234`.

| Email | Role / use |
|---|---|
| `bidder@safqa.test` | Primary bidder |
| `bidder2@safqa.test` | Second bidder for outbid/live checks |
| `seller@safqa.test` | Product and auction creation, `/my-auctions` |
| `admin@safqa.test` | `/admin/settle` |
| `poor@safqa.test` | Low-balance edge case only |

Registration from the UI always creates `Role.USER`; the admin role is promoted during seeding. Do not use auction `#5` (iPhone) for bidding or settlement checks: its seeded bids have no matching deposit holds.

### 4. Stop

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\frontend\scripts\dev-down.ps1
```

The stop script shuts down the Vite process, the Spring process, and the two Safqa containers. It leaves Docker Desktop running. Logs from the last run are in `frontend/.logs/`.

## Manual start (generic shell)

This path is for machines not using the PowerShell scripts. From the repository root:

```bash
docker run -d --name safqa-postgres \
  -e POSTGRES_DB=safqa_db \
  -e POSTGRES_PASSWORD=qwert12345 \
  -p 5432:5432 postgres:16-alpine

docker run -d --name safqa-redis -p 6379:6379 redis:7-alpine

export SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/safqa_db
export SERVER_PORT=8081
# Optional: override the committed development value. Must be Base64 for at least 32 bytes.
export JWT_SECRET_KEY='<base64-secret-at-least-32-bytes>'

./mvnw spring-boot:run
```

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

The PostgreSQL password above is the committed development value and must be treated as compromised; replace it for any non-local use. The backend reads `jwt.secret-key`, which Spring Boot maps from `JWT_SECRET_KEY`.

## Running the tests

### Backend

```powershell
.\mvnw.cmd test
```

This runs the JUnit suite. `BidRepositoryTest` and `SchemaValidationTest` use Testcontainers, so Docker must be running. The upload safety tests cover JPEG/PNG/WebP magic-byte validation, SVG rejection, and the oversized-file error mapping.

### Frontend checks

Run from `frontend/`:

```bash
npm run build
npm run lint
```

`npm run build` runs `tsc -b && vite build`. There is no `npm test` script; the browser checks below are standalone Node scripts. They require Chrome/Chromium and a running dev stack:

```powershell
$env:SAFQA_CHROME_PATH = 'C:\path\to\chrome.exe'
node scripts/auth-e2e.mjs
node scripts/auction-browse-e2e.mjs
node scripts/bidding-e2e.mjs
node scripts/settlement-e2e.mjs
node scripts/seller-e2e.mjs
node scripts/browser-check.mjs
node scripts/ws-probe.mjs
node scripts/step3-visual-check.mjs
```

| Script | Coverage |
|---|---|
| `auth-e2e.mjs` | Register, login, logout, protected-route redirect, session state |
| `auction-browse-e2e.mjs` | Home listing, detail, bid count, 404 page, RTL DOM |
| `bidding-e2e.mjs` | Bid flow, live price, outbid toast, validation, top-up, anti-sniping, WS auth |
| `settlement-e2e.mjs` | Scheduler settlement, winner banner, wallet balances, settlement frames |
| `seller-e2e.mjs` | Image upload, product/auction creation, cancellation, admin overview |
| `browser-check.mjs` | Basic DOM/console/request smoke check |
| `ws-probe.mjs` | Low-level STOMP CONNECT/subscription probe |
| `step3-visual-check.mjs` | Responsive layout, geometry, colours, contrast, auth errors |

These are browser E2E scripts, not frontend unit tests; see `T1` in [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md).

## Project structure

```text
.
├── frontend/
│   ├── scripts/          # dev-up, dev-down, seed, browser E2E helpers
│   ├── public/demo/      # local WebP demo images
│   └── src/              # React app (api, auth, hooks, components, pages)
├── src/main/java/safqa/app/
│   ├── controller/       # REST endpoints
│   ├── service/          # auth, auction, bid, wallet, settlement, scheduler
│   ├── lock/             # Redisson/local lock wrapper
│   ├── webSocket/        # STOMP handlers and event publisher
│   ├── security/         # JWT filter and user details
│   ├── config/           # security, WebSocket, Redis, properties
│   ├── model/            # JPA entities
│   ├── repository/       # Spring Data JPA repositories
│   └── exception/        # business exceptions and error advice
├── src/main/resources/
│   ├── application.properties
│   └── db/migration/     # Flyway schema; add V2+ rather than editing V1
├── src/test/java/        # unit + Testcontainers integration tests
├── docs/                 # architecture, Arabic demo script, known issues, screenshots
├── CONTRIBUTING.md
└── README.md
```

## API overview

Base URL in dev: `http://127.0.0.1:8081/api/v1`. JWT is required where marked; use `Authorization: Bearer <token>`.

| Method | Path | Purpose | Auth |
|---|---|---|---|
| `POST` | `/auth/register` | Register (client role is ignored; always `USER`) | No |
| `POST` | `/auth/login` | Login and receive JWT | No |
| `GET` | `/auctions/active` | Active auctions; optional `category`, sorting | No |
| `GET` | `/auctions/{id}` | Auction detail, images, seller, bid count, next bid | No |
| `POST` | `/auctions` | Create auction for a product you own | Yes |
| `GET` | `/auctions/my` | Current seller’s auctions | Yes |
| `GET` | `/auctions/all` | All auctions; optional `status` filter | ADMIN |
| `POST` | `/auctions/{id}/cancel` | Cancel your auction, or any auction as admin | Yes |
| `GET` | `/products` | Products; optional `category` filter | No |
| `GET` | `/products/categories` | Supported category ids | No |
| `GET` | `/products/{id}` | Product detail | No |
| `GET` | `/products/my` | Current seller’s products | Yes |
| `POST` | `/products` | Create product | Yes |
| `POST` | `/images/upload` | Multipart field `file`; JPEG/PNG/WebP, 5 MB max | Yes |
| `GET` | `/bids/auction/{auctionId}` | Bid history | No |
| `GET` | `/bids/auction/{auctionId}/highest` | Highest bid | No |
| `POST` | `/bids` | Place bid | Yes |
| `GET` | `/wallet` | Wallet balances | Yes |
| `POST` | `/wallet/topup` | Top up available balance | Yes |
| `GET` | `/wallet/transactions` | Wallet transaction history | Yes |
| `POST` | `/wallet/auctions/{id}/deposit` | Hold deposit for an auction | Yes |
| `GET` | `/wallet/auctions/{id}/deposit` | Current user’s hold for an auction | Yes |
| `POST` | `/wallet/auctions/{id}/settle` | Manually settle an auction | ADMIN |
| `GET` | `/uploads/{fileName}` | Serve uploaded images (outside `/api/v1`) | No |

WebSocket endpoints and destinations:

| Direction | Destination | Purpose |
|---|---|---|
| Connect | `/ws` | Native STOMP; SockJS fallback also registered |
| Subscribe | `/topic/auctions` | Active-list live updates |
| Subscribe | `/topic/auctions/{id}` | Price, extension, status, settlement for one auction |
| Subscribe | `/topic/auctions/settled` | Global settlement notices |
| Subscribe | `/topic/auctions/status` | Status-change pings |
| Subscribe | `/topic/users/{id}/outbid` | Public outbid fallback |
| Subscribe | `/user/queue/notifications` | Intended private notices; currently mismatched with the JWT principal |
| Subscribe | `/user/queue/bids/ack` | Quick-bid acknowledgement |
| Subscribe | `/user/queue/errors` | Quick-bid error |
| Send | `/app/auctions/{id}/bid` | Quick bid `{ "amount": number }` |
| Send | `/app/quick-bid` | Alternative quick bid carrying `auctionId` and `amount` |

No Swagger UI or Actuator management endpoints are configured in this repository, despite `spring-boot-admin-starter-server` being present as a dependency.

## Known limitations and honesty note

This project is a university prototype. It is **NOT production-ready**. The JWT secret and DB password committed in `src/main/resources/application.properties` are development values and must be treated as compromised; do not deploy this code as-is. Concurrency and settlement have known races, realtime notifications have a principal mismatch, and there is no production deployment path.

Read the full prioritised list, including what was test-verified versus static-only, in [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md).

## Credits

The Spring Boot backend foundation — auctions, bids, wallet, settlement, WebSocket engine, Redis/Redisson locking and the original Flyway schema — comes from the original project [tttyou510-netizen/safqa.app](https://github.com/tttyou510-netizen/safqa.app) by its author (`islam_ramadan` / `Islam_Ramdan.` in the commit history). The React frontend, seller and admin flows, image upload support, demo data, scripts, tests added in this fork, and the documentation were added by gabal-ahmed as a university project.

This MIT license applies to the additions made in this repository; original backend authorship belongs to its author.

## For students continuing the project

- [CONTRIBUTING.md](CONTRIBUTING.md) — setup, branch naming, checks before a PR, and suggested next tasks
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — flows, component diagram, lifecycle, money rules, code map, API and WebSocket map
- [docs/DEMO.md](docs/DEMO.md) — Arabic 5–7 minute demo script, including things to avoid and recovery steps
