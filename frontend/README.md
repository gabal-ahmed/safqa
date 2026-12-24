# Safqa frontend

This is the Arabic RTL React frontend for Safqa. It talks to the Spring Boot API described in the [root README](../README.md).

## Start here

Do **not** start with this file if you are setting up the project for the first time. Follow the complete, tested [Getting started from zero](../README.md#getting-started-from-zero) section in the root README for prerequisites, container creation, JDK setup, `npm ci`, `.env`, the dev scripts, Linux/macOS commands, verification, troubleshooting, and tests.

That section includes the Windows quick path (`dev-up.ps1` / `dev-down.ps1`) and the manual Docker + `./mvnw` + `npm run dev` path. It also lists the demo accounts and the exact ports used by this repository.

## What this frontend covers

- login, registration, logout, session expiry, and protected routes
- browsing active auctions, categories, sorting, and auction detail with image galleries
- bidding with live price updates and outbid notifications over native STOMP
- wallet balances, deposit holds, top-ups, and transaction history
- seller product creation with image upload, auction creation, `/my-auctions`, and cancellation
- admin dashboard at `/admin`, manual settlement at `/admin/settle`, users at `/admin/users`

## Frontend-only development

If the backend is already running from the root setup guide, you can work only in this folder:

```bash
npm ci
npm run dev
```

Use `npm run dev -- --host` if you need the second hostname check used by `dev-up.ps1`. Copy `.env.example` to `.env` if you need to override defaults; `.env` is gitignored and `.env.example` is tracked.

| Variable | Default | Meaning |
|---|---|---|
| `VITE_API_BASE_URL` | `http://127.0.0.1:8081/api/v1` | REST API base URL, no trailing slash |
| `VITE_WS_URL` | derived from API origin + `/ws` | Optional native WebSocket URL; `http(s)` is converted to `ws(s)` |
| `VITE_DEMO_ACCOUNTS` | off | `true` shows the demo accounts on the login page |

## Checks

```bash
npm run build
npm run lint
```

There is no `npm test` script. Browser E2E scripts are documented in [G. Running the tests](../README.md#g-running-the-tests); they require a running stack and `SAFQA_CHROME_PATH`.

## Notes

- Live updates use native STOMP over `/ws`; the backend also registers a SockJS fallback endpoint.
- Uploaded images are written to the gitignored backend `uploads/` directory and served from `/uploads`. Seeded demo artwork lives in tracked `public/demo/`.
- Image uploads accept JPEG, PNG, and WebP only, with a 5 MB file limit and 6 MB request limit.
- For architecture, the Arabic demo script, and known limitations, see [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), [docs/DEMO.md](../docs/DEMO.md), and [docs/KNOWN_ISSUES.md](../docs/KNOWN_ISSUES.md).
