# Contributing to Safqa

Thanks for continuing this university project. Keep changes small and demo-focused: this repository will be public, and the current code is a prototype with known concurrency and security gaps.

## Setup

1. Read [Getting started from zero](README.md#getting-started-from-zero) for prerequisites and the full local setup.
2. Set JDK 17 in `JAVA_HOME` (or `SAFQA_JAVA_HOME`) and keep Docker Desktop running.
3. From the repository root run `powershell -NoProfile -ExecutionPolicy Bypass -File .\frontend\scripts\dev-up.ps1`.
4. Open `http://localhost:5173` and use the demo accounts listed in the README. Do not add real credentials.

## Branches

Use short, descriptive branches based on the area you change:

- `fix/settlement-race`
- `test/websocket-destinations`
- `docs/handover`
- `chore/externalize-secrets`

Do not commit to `main` directly, do not rewrite history, and do not force-push. Open a small PR with a short description of what you changed and how you verified it.

## Before a PR

Run these from the repository root / `frontend/` respectively:

```powershell
.\mvnw.cmd test
```

```bash
cd frontend
npm run build
npm run lint
```

Backend tests include Testcontainers cases, so Docker must be running. If you touch browser flows, run the relevant script in `frontend/scripts/` with `SAFQA_CHROME_PATH` set to a local Chrome/Chromium executable. Do not commit generated `frontend/screenshots/`, `frontend/.logs/`, `uploads/`, `.env`, or `node_modules/`.

## Code style visible in the repo

- Java uses 4-space indentation, Lombok getters/setters, service-layer business rules, DTOs at the controller boundary, and Flyway migrations (`V1__init_schema.sql` is immutable; add `V2__...`).
- Arabic comments are used in the concurrency-heavy services; keep new comments simple and factual.
- TypeScript/React uses 2-space indentation, single quotes, no semicolons, typed API modules under `frontend/src/api/`, React Query cache keys in `queryKeys.ts`, and Tailwind v4 utility classes.
- Add `data-testid` attributes to new interactive elements so the existing Puppeteer checks can find them.
- Keep UI copy in Arabic RTL; keep docs in clear English with an Arabic summary where the parent doc uses one.

## Where to start

Start with the top-priority items in [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md), especially money/settlement and concurrency. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the flows and code map before changing services. Use [docs/DEMO.md](docs/DEMO.md) (Arabic) to check that your change does not break the demo script.

## Suggested next tasks

1. **Externalize secrets (`S1`/`S2`):** read the JWT secret and DB password from environment/secret storage, rotate the committed dev values, and add a sample `.env` with placeholders.
2. **Make settlement atomic (`F3`):** put deposit consumption, remaining charge, payout, commission, and status change in one transaction with an idempotency key.
3. **Close the anti-sniping race (`C1`):** re-check the end time under the auction lock after extension and before settlement marks a winner.
4. **Close the cancel/settlement race (`C2`):** use the same Redis auction lock for cancellation and settlement, or add a database state guard.
5. **Fix lock safety (`C3`/`C4`):** renew or shorten the Redisson lease and make the JVM-local fallback fail loudly instead of silently.
6. **Fix deposit holds (`F1`) and `PENDING_PAYMENT` (`F2`):** make hold creation idempotent and persist the insufficient-balance state with a deterministic recovery path.
7. **Repair realtime routing (`A4`, `A1`):** align the WebSocket principal with the user id used in `/topic/users/{id}/outbid`, protect private queues, and classify status frames correctly.
8. **Add deployment and test coverage (`S15`, `T1`–`T3`):** add a Dockerfile/Compose setup, frontend unit tests, and focused HTTP/STOMP integration tests; add rate limiting on login, register, bid, and upload once the basics are covered.
