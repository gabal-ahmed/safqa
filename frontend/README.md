# Safqa frontend

## ملخص عربي

واجهة صفقة عربية (RTL) للمزادات: تصفح المزادات، المزايدة المباشرة، المحفظة، إنشاء المنتجات والمزادات، إدارة مزادات البائع، شاشة التسوية للمدير، وتسجيل الدخول/الحساب. للتشغيل استخدم `scripts/dev-up.ps1` وللإيقاف استخدم `scripts/dev-down.ps1`. تعمل الواجهة على `http://localhost:5173` والخلفية على `http://127.0.0.1:8081/api/v1`. الحسابات التجريبية: `bidder@safqa.test` و `bidder2@safqa.test` و `seller@safqa.test` و `admin@safqa.test` وكلمة المرور `Test1234`.

## What the app is

React + Vite + TypeScript frontend for the Safqa auction backend. It is Arabic-only and RTL. It covers:

- login, registration, logout, and the protected `/account` page
- browsing active auctions and auction details with searchable category chips and sorting
- placing bids with live price updates and outbid notifications
- wallet balance, deposits/holds, top-ups, and transaction history
- seller product creation with real image upload, auction creation, `/my-auctions`, and cancellation
- admin auction overview and settlement at `/admin/settle`
- real seeded WebP artwork in `public/demo/`, served locally without external image hosts

## Requirements

- **Docker Desktop** running (for `safqa-postgres` and `safqa-redis`)
- **Node.js + npm** on `PATH`
- **JDK 17** at `D:\tools\jdk17` (the backend uses this; the machine's default Java may be older)
- PowerShell on Windows

## Start and stop

Both scripts resolve paths from `$PSScriptRoot`, so they work from any current directory.

Start everything:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File D:\project\safqa\safqa.app\frontend\scripts\dev-up.ps1
```

Stop the dev server, backend, and containers (Docker Desktop stays running):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File D:\project\safqa\safqa.app\frontend\scripts\dev-down.ps1
```

`dev-up.ps1` starts Docker Desktop if needed, starts the two Safqa containers, starts the backend in a minimized background process detached from the terminal, waits for the API, seeds demo data, then starts Vite in its own window with `npm run dev -- --host`. It skips the backend or frontend if the port is already in use.

Logs are written to `frontend/.logs/`:

- `backend.log`, `backend.err.log`
- `frontend.log`, `frontend.err.log`

## Configuration

Copy `.env.example` to `.env` if you need to override defaults. The real variable names are:

- `VITE_API_BASE_URL` — default `http://127.0.0.1:8081/api/v1`
- `VITE_WS_URL` — optional native WebSocket URL; otherwise derived from the API origin

`.env` is gitignored; `.env.example` is tracked.

## Ports

| Service | Port | Note |
|---|---:|---|
| Frontend (Vite) | 5173 | Bound with `--host`, so both `localhost` and `127.0.0.1` work |
| Backend (Spring) | 8081 | 8080 is used by the `chess-pro` container, so Safqa deliberately uses 8081 |
| Postgres (`safqa-postgres`) | 65432 | Host port; native Postgres on 5432/5433 is not touched |
| Redis (`safqa-redis`) | 6379 | Host port used by the backend |

## Test accounts

Seeded by `scripts/seed.ps1`:

- `bidder@safqa.test` / `Test1234`
- `bidder2@safqa.test` / `Test1234`

Also seeded: `seller@safqa.test`, `poor@safqa.test`, and `admin@safqa.test` (same password). The admin account is promoted during seeding; registration never accepts a client-supplied role. Auction `#5` has database-only bids without deposit holds; do not use it for bidding or settlement tests.

## npm scripts

Run from `frontend/`:

| Command | What it does |
|---|---|
| `npm run dev` | Start Vite on 5173 |
| `npm run build` | TypeScript check + production build |
| `npm run lint` | Run oxlint |
| `npm run preview` | Preview the production build |

## Browser / E2E scripts

Run from `frontend/` after `dev-up.ps1`. Use `BASE_URL=http://localhost:5173` if the default `127.0.0.1` is not reachable.

| Script | What it checks |
|---|---|
| `scripts/seed.ps1` | Registers demo users, tops up wallets, and applies `seed-data.sql` |
| `scripts/auth-e2e.mjs` | Register, login, user menu logout, protected-route redirect, session state |
| `scripts/auction-browse-e2e.mjs` | Home listing, auction detail, live bid count, missing-auction 404, RTL DOM |
| `scripts/bidding-e2e.mjs` | Guest prompt, bid flow, live price, outbid toast, validation, insufficient balance/top-up, anti-sniping, WebSocket auth header |
| `scripts/settlement-e2e.mjs` | Natural scheduler settlement, winner banner, self-refresh, wallet balances/transactions, matching WebSocket settlement frames |
| `scripts/seller-e2e.mjs` | Seller login, image upload, product/auction creation, `/my-auctions`, cancellation, and admin `/admin/settle` |
| `scripts/browser-check.mjs` | Basic DOM/console/request check for `/`, `/login`, `/register` |
| `scripts/ws-probe.mjs` | Low-level STOMP CONNECT/subscription frame probe |
| `scripts/step3-visual-check.mjs` | Responsive screenshots at 390/768/1280, geometry, token colors, contrast ratios, and auth error presentation |

Screenshots and report JSON are written to `frontend/screenshots/` and are gitignored.

## Notes

- Live updates use native STOMP over `/ws`; the frontend does not use SockJS-only transport.
- Uploaded product images are written to the gitignored backend `uploads/` directory and are served from `/uploads`; seeded demo artwork lives in tracked `public/demo/`.
- `dev-up.ps1` prints the seller and admin account credentials along with the seller/admin routes.
- Auction `#5` is intentionally left out of bidding/settlement checks because its bids have no matching deposit holds.
