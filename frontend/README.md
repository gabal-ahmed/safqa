# Safqa frontend

This is the Arabic RTL React frontend for Safqa. It talks to the Spring Boot API described in the [root README](../README.md). For architecture, the Arabic demo script, and known limitations, see [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [docs/DEMO.md](../docs/DEMO.md), and [docs/KNOWN_ISSUES.md](../docs/KNOWN_ISSUES.md).

## What it covers

- login, registration, logout, session expiry, and protected routes
- browsing active auctions, categories, sorting, and auction detail with image galleries
- bidding with live price updates and outbid notifications over native STOMP
- wallet balances, deposit holds, top-ups, and transaction history
- seller product creation with image upload, auction creation, `/my-auctions`, and cancellation
- admin auction overview and manual settlement at `/admin/settle`

## Requirements

- Node.js and npm (Vite 8)
- Docker Desktop for the PostgreSQL and Redis containers
- JDK 17 in `JAVA_HOME` or `SAFQA_JAVA_HOME` if you use the dev scripts
- PowerShell on Windows for `scripts/dev-up.ps1` and `scripts/dev-down.ps1`

## Start and stop

The scripts resolve paths from `$PSScriptRoot`, so they work from any current directory. Run from this `frontend/` directory:

```powershell
$env:SAFQA_JAVA_HOME = 'C:\path\to\jdk-17'
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\dev-up.ps1
```

Stop the Vite process, backend, and containers (Docker Desktop stays running):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\dev-down.ps1
```

`dev-up.ps1` starts the containers, the Spring API, waits for the API, seeds demo data, then starts Vite with `npm run dev -- --host`. It skips a service if its port is already in use. The `--host` binding is for a local demo only; do not expose it publicly. Logs are written to `.logs/`.

If you only want the frontend and already have the API running:

```bash
npm install
npm run dev
```

## Configuration

Copy `.env.example` to `.env` if you need to override defaults. `.env` is gitignored; `.env.example` is tracked.

| Variable | Default | Meaning |
|---|---|---|
| `VITE_API_BASE_URL` | `http://127.0.0.1:8081/api/v1` | REST API base URL, no trailing slash |
| `VITE_WS_URL` | derived from API origin + `/ws` | Optional native WebSocket URL; `http(s)` is converted to `ws(s)` |

## Ports

| Service | Port | Note |
|---|---:|---|
| Vite frontend | 5173 | Bound with `--host` by `dev-up.ps1` |
| Spring API | 8081 | Dev port; API base URL is `/api/v1` |
| PostgreSQL container | 65432 | Host port used by the dev script |
| Redis container | 6379 | Host port used by the backend |

## Demo accounts

Seeded by `scripts/seed.ps1`; all passwords are `Test1234`. These are local demo credentials only.

| Email | Use |
|---|---|
| `bidder@safqa.test` | Primary bidder |
| `bidder2@safqa.test` | Second bidder for live/outbid checks |
| `seller@safqa.test` | Products, auctions, `/my-auctions` |
| `admin@safqa.test` | `/admin/settle` |
| `poor@safqa.test` | Low-balance edge case |

Registration always creates `Role.USER`; the admin role is promoted during seeding. Auction `#5` has database-only bids without deposit holds, so do not use it for bidding or settlement tests.

## Checks and browser scripts

```bash
npm run build
npm run lint
```

There is no `npm test` script. The browser scripts below require the dev stack and a Chrome/Chromium executable:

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
| `scripts/seed.ps1` | Register users, top up wallets, apply `seed-data.sql` |
| `scripts/auth-e2e.mjs` | Register, login, logout, protected-route redirect, session state |
| `scripts/auction-browse-e2e.mjs` | Listing, detail, bid count, 404, RTL DOM |
| `scripts/bidding-e2e.mjs` | Bid flow, live price, outbid toast, validation, top-up, anti-sniping, WS auth |
| `scripts/settlement-e2e.mjs` | Scheduler settlement, winner banner, wallet balances, settlement frames |
| `scripts/seller-e2e.mjs` | Upload, product/auction creation, cancellation, admin overview |
| `scripts/browser-check.mjs` | Basic DOM/console/request smoke check |
| `scripts/ws-probe.mjs` | Low-level STOMP CONNECT/subscription probe |
| `scripts/step3-visual-check.mjs` | Responsive layout, geometry, colours, contrast, auth errors |

Browser screenshots and JSON reports are written to `screenshots/` and are gitignored. The README screenshots committed to this repository live in [`../docs/screenshots/`](../docs/screenshots/).

## Notes

- Live updates use native STOMP over `/ws`; the backend also registers a SockJS fallback endpoint.
- Uploaded images are written to the gitignored backend `uploads/` directory and served from `/uploads`. Seeded demo artwork lives in tracked `public/demo/`.
- Image uploads accept JPEG, PNG, and WebP only, with a 5 MB file limit and 6 MB request limit.
