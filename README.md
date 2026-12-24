# Safqa (صفقة)

صفقة هي منصة مزادات عربية مباشرة بُنيت كمشروع جامعي. تتيح للمستخدم شحن محفظته، والمزايدة مع تحديث السعر فوراً، وتمديد المزاد تلقائياً عند المزايدات المتأخرة، ثم تسوية المزاد وحسم التأمين وتحويل المبلغ للبائع مع عمولة 3%. يستهدف المستند التالي المطورين والطلاب الذين سيكملون المشروع، وليس مستخدمين نهائيين.

**Safqa (صفقة)** — a real-time Arabic auction platform built as a university project.

## التشغيل السريع

1. انسخ المستودع وافتح المجلد: `git clone https://github.com/gabal-ahmed/safqa.git safqa` ثم `cd safqa`.
2. أنشئ حاويتي PostgreSQL وRedis مرة واحدة: `docker run -d --name safqa-postgres -e POSTGRES_PASSWORD=qwert12345 -e POSTGRES_DB=safqa_db -p 65432:5432 -v safqa-postgres-data:/var/lib/postgresql/data postgres:16-alpine` و`docker run -d --name safqa-redis -p 6379:6379 -v safqa-redis-data:/data redis:7-alpine`.
3. ثبّت تبعيات الواجهة: `cd frontend` ثم `npm ci` ثم `Copy-Item .env.example .env` (أو `cp .env.example .env` على Linux/macOS) ثم `cd ..`.
4. شغّل كل شيء من جذر المستودع: `$env:SAFQA_JAVA_HOME = 'C:\path\to\jdk-17'` ثم `powershell -NoProfile -ExecutionPolicy Bypass -File .\frontend\scripts\dev-up.ps1`.
5. افتح `http://localhost:5173` وسجّل الدخول بحساب `bidder@safqa.test` وكلمة المرور `Test1234`. التفاصيل الكاملة والبديل لـ Linux/macOS في [Getting started from zero](#getting-started-from-zero).

## Contents

- [What it is](#what-it-is)
- [Screenshots](#screenshots)
- [Features](#features)
- [Getting started from zero](#getting-started-from-zero)
  - [A. Prerequisites](#a-prerequisites)
  - [B. Clone](#b-clone)
  - [C. Windows quick path (main path)](#c-windows-quick-path-main-path)
  - [D. Linux/macOS and no-scripts path](#d-linuxmacos-and-no-scripts-path)
  - [E. How do I know it works?](#e-how-do-i-know-it-works)
  - [F. Troubleshooting](#f-troubleshooting)
  - [G. Running the tests](#g-running-the-tests)
- [Tech stack](#tech-stack)
- [Architecture overview](#architecture-overview)
- [How an auction works](#how-an-auction-works)
- [Project structure](#project-structure)
- [API overview](#api-overview)
- [Known limitations and honesty note](#known-limitations-and-honesty-note)
- [Credits](#credits)
- [For students continuing the project](#for-students-continuing-the-project)

## What it is

Safqa is a demo-scale auction application with a React (RTL, Arabic-only) frontend and a Spring Boot REST/WebSocket backend. It includes:

- wallet top-ups, available/held balances, and deposit holds for bidding eligibility
- live bidding over STOMP/WebSocket with price, extension, status, and outbid updates
- anti-sniping: a bid in the final 10 seconds extends the auction by 60 seconds
- scheduled settlement that consumes the winner’s deposit, charges the remainder, pays the seller, and records a 3% commission
- product creation with JPEG/PNG/WebP image uploads (5 MB file limit, 6 MB request limit)
- seller screens (`/auctions/new`, `/my-auctions`) and an admin area: dashboard (`/admin`), auctions and settlement (`/admin/settle`), users (`/admin/users`)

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
  <tr>
    <td><img src="docs/screenshots/11-admin-dashboard.png" alt="Admin dashboard" width="360"><br><sub>11 — Admin dashboard</sub></td>
    <td><img src="docs/screenshots/12-admin-users.png" alt="Admin users" width="360"><br><sub>12 — Admin users</sub></td>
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

- see sales, commission, active auctions, users, held deposits and daily charts in `/admin`
- search users with their balances and activity in `/admin/users`
- read all auctions with a status filter in `/admin/settle`
- manually settle an already-ended auction (the endpoint has no end-time guard; see known issues)

## Getting started from zero

This is the only setup section you need. Follow **A → B → C** on Windows, or **A → B → D** on Linux/macOS or if you do not want the PowerShell dev scripts. Use **E** to confirm the app works and **F** if something fails. Estimated total time: **10–30 minutes** on a fresh machine; the first backend start can take several minutes while the Maven Wrapper and dependencies download.

### A. Prerequisites

| Requirement | Exact version / source in this repo | How to check | Expected output |
|---|---|---|---|
| JDK 17 | `pom.xml` sets `<java.version>17</java.version>`; Spring Boot parent is `4.1.1`. Download Temurin 17 from <https://adoptium.net/temurin/releases/?version=17>. | `java -version` | OpenJDK version `17.x` (for example `openjdk version "17.0.x"`). Java `1.8.0_...` is not enough. |
| Maven | Not required. `.mvn/wrapper/maven-wrapper.properties` pins Maven `3.10.0`; `mvnw.cmd` / `mvnw` download it automatically. | `Test-Path .\mvnw.cmd` from the repo root | `True` on Windows; `./mvnw` exists on Linux/macOS. |
| Node.js and npm | The setup documented here was tested with Node `v24.12.0` and npm `11.6.2`. `package.json` does not declare an `engines` field, so there is no older minimum claimed here. Install from <https://nodejs.org/>. | `node -v` and `npm -v` | `v24.12.0` and `11.6.2` in the tested environment; any current Node/npm that supports Vite 8 should work. |
| Docker Desktop | Needed for PostgreSQL `postgres:16-alpine`, Redis `redis:7-alpine`, and the Testcontainers backend tests. Install from <https://www.docker.com/products/docker-desktop/>. On Linux, Docker Engine is enough. | `docker --version`, then `docker info` | Docker version line (tested: `Docker version 29.1.2`), and `docker info` exits without a server error. |
| Git | Any current Git client. Tested with `git version 2.52.0.windows.1`. Download from <https://git-scm.com/downloads>. | `git --version` | A version line such as `git version 2.52.0.windows.1`. |
| Chromium-based browser | Only needed for the optional browser E2E scripts in `frontend/scripts/`. Chrome or Edge works. | Open the browser and note the executable path | A path such as `C:\Program Files\Google\Chrome\Application\chrome.exe` or `/usr/bin/chromium`. |

Start Docker Desktop and wait until it says it is **running** before continuing. `docker info` should succeed. If your `java -version` shows Java 8, that is normal on this machine; steps C.2 and D.3 show how to point the project at JDK 17.

### B. Clone

```powershell
git clone https://github.com/gabal-ahmed/safqa.git safqa
cd safqa
```

Success looks like a command prompt inside the new `safqa` folder. The repository has two main parts:

- **Backend:** the Spring Boot application at the repository root (`pom.xml`, `mvnw.cmd`, `src/`).
- **Frontend:** the React/Vite application in `frontend/` (`package.json`, `src/`, `scripts/`).

### C. Windows quick path (main path)

#### C.1 Allow the PowerShell scripts for one session

The repo’s own commands call PowerShell with `-ExecutionPolicy Bypass`, which affects only that invocation and does not change your machine policy:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\frontend\scripts\dev-up.ps1
```

If you prefer to call the script directly, allow bypass only in the current session:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\frontend\scripts\dev-up.ps1
```

#### C.2 Point the script at JDK 17

`dev-up.ps1` reads `SAFQA_JAVA_HOME` first, then `JAVA_HOME`, and requires the directory to exist. Set it in the current PowerShell session if Java 17 is not on your PATH:

```powershell
$env:SAFQA_JAVA_HOME = 'C:\path\to\jdk-17'
```

For a permanent setting, create a Windows user environment variable named `SAFQA_JAVA_HOME`. Success looks like `java -version` inside the script using JDK 17; the script prepends the chosen JDK to `PATH` for the backend process.

#### C.3 First-time infrastructure

`dev-up.ps1` **does not create containers**. It checks for containers named `safqa-postgres` and `safqa-redis`; if either is missing it prints the exact commands below and stops. It only `docker start`s containers that already exist. It never removes containers or volumes.

Check whether they already exist:

```powershell
docker ps -a --filter "name=^/safqa-postgres$" --format "{{.Names}}"
docker ps -a --filter "name=^/safqa-redis$" --format "{{.Names}}"
```

If those commands print nothing, create them once:

```powershell
docker run -d --name safqa-postgres `
  -e POSTGRES_PASSWORD=qwert12345 `
  -e POSTGRES_DB=safqa_db `
  -p 65432:5432 `
  -v safqa-postgres-data:/var/lib/postgresql/data `
  postgres:16-alpine

docker run -d --name safqa-redis `
  -p 6379:6379 `
  -v safqa-redis-data:/data `
  redis:7-alpine
```

Success looks like two container ID lines from `docker run`, and `docker ps` showing `safqa-postgres` (host port `65432`) and `safqa-redis` (host port `6379`). These values must match: database `safqa_db`, user `postgres`, password `qwert12345`, PostgreSQL host port `65432`, Redis host port `6379`. The `safqa-postgres-data` and `safqa-redis-data` volumes preserve local demo data across restarts.

If the names already exist, skip creation and continue. Do not remove or recreate them just to follow these steps.

#### C.4 Install frontend dependencies and create `.env`

From the repository root:

```powershell
cd frontend
npm ci
Copy-Item .env.example .env
cd ..
```

Use `npm ci` because `frontend/package-lock.json` is committed with `lockfileVersion: 3`; it installs the exact dependency tree from the lockfile. Success looks like an `added N packages` line and a new untracked `frontend/.env` file.

Nothing normally needs editing in `.env`. It sets `VITE_API_BASE_URL=http://127.0.0.1:8081/api/v1`; the native WebSocket URL defaults to that API origin plus `/ws`. Copying the file is still required: without `VITE_API_BASE_URL`, the STOMP default in `StompProvider.tsx` is `localhost:8080`, which is the wrong port. `.env` is gitignored; `.env.example` is tracked.

#### C.5 Start the stack

From the repository root:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\frontend\scripts\dev-up.ps1
```

The script does this in order:

1. checks Docker and waits up to 180 seconds for `docker info`;
2. checks that the two containers exist and starts them with `docker start` (it does not create them);
3. starts the backend with `mvnw.cmd spring-boot:run`, setting `JAVA_HOME`, `SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:65432/safqa_db`, and `SERVER_PORT=8081`;
4. waits up to 180 seconds for `http://127.0.0.1:8081/api/v1/auctions/active?page=0&size=1` to answer `200`;
5. runs `frontend/scripts/seed.ps1`, which registers demo users, tops up wallets, and applies `seed-data.sql`;
6. starts Vite with `npm run dev -- --host` and waits for both `localhost:5173` and `127.0.0.1:5173` to answer `200`.

The line that tells you it succeeded is:

```text
=== Safqa dev environment is up ===
```

On the first run the Maven Wrapper downloads Maven 3.10.0 and all backend dependencies, so allow several minutes. Later starts are faster. If something fails, see [F. Troubleshooting](#f-troubleshooting) and the logs under `frontend/.logs/`.

#### C.5.1 Presentation data (`-Demo`)

For a presentation, start the project with realistic data instead of the test fixtures:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\frontend\scripts\dev-up.ps1 -Demo
```

This uses a separate `safqa_demo` database (created if missing) with 20 users, 53 auctions and 276 bids. **Every `-Demo` run wipes and refills `safqa_demo`**, so anything you added there is lost; `safqa_db` is not touched. If the backend is already running on the normal database, run `dev-down.ps1` first. To show the one-click demo accounts on the login page, set `VITE_DEMO_ACCOUNTS=true` in `frontend/.env`.

All people, prices and sales are fictional. Photo sources are listed in [CREDITS.md](frontend/public/demo/products/CREDITS.md).

#### C.6 Open the app and log in

| URL | Purpose |
|---|---|
| `http://localhost:5173` | Frontend UI (also available at `http://127.0.0.1:5173`) |
| `http://127.0.0.1:8081/api/v1` | REST API base URL |
| `http://127.0.0.1:8081/api/v1/auctions/active?page=0&size=1` | Quick API health check |
| `http://127.0.0.1:8081/ws` | Native STOMP endpoint |
| `http://127.0.0.1:8081/uploads/{fileName}` | Uploaded product images |
| `http://localhost:5173/auctions/new` | Seller create-auction page |
| `http://localhost:5173/my-auctions` | Seller auction list |
| `http://localhost:5173/admin` | Admin dashboard |
| `http://localhost:5173/admin/settle` | Admin settlement page |
| `http://localhost:5173/admin/users` | Admin user list |

All demo passwords are `Test1234`. These are local demo credentials only.

| Email | Role / purpose |
|---|---|
| `bidder@safqa.test` | Primary bidder; use for the normal bidder flow |
| `bidder2@safqa.test` | Second bidder; use to test outbid/live updates |
| `seller@safqa.test` | Creates products and auctions; use `/my-auctions` |
| `admin@safqa.test` | Seeded `ADMIN` role; use `/admin` |
| `poor@safqa.test` | Low-balance insufficient-funds edge case (not in `-Demo`) |

Registration from the UI always creates `Role.USER`; the admin role is promoted during seeding. Outside `-Demo`, do not use auction `#5` (iPhone) for bidding or settlement checks: its seeded bids have no matching deposit holds.

#### C.7 Stop and start again

Stop the stack when you are finished:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\frontend\scripts\dev-down.ps1
```

It stops the processes listening on `5173` and `8081`, then stops the `safqa-postgres` and `safqa-redis` containers. It leaves Docker Desktop and your data/volumes alone. Success ends with `=== Safqa dev environment is down ===`.

Next time, from the repository root, just run `dev-up.ps1` again (step C.5). Do not recreate containers.

### D. Linux/macOS and no-scripts path

These commands assume a bash-like shell and that Docker is running. On macOS, install Docker Desktop; on Linux, Docker Engine is enough.

#### D.1 Clone and install frontend dependencies

```bash
git clone https://github.com/gabal-ahmed/safqa.git safqa
cd safqa/frontend
npm ci
cp .env.example .env
cd ..
```

Success: `node_modules/` exists and `frontend/.env` matches `.env.example` except for any local overrides.

#### D.2 Create the containers once

```bash
docker run -d --name safqa-postgres \
  -e POSTGRES_PASSWORD=qwert12345 \
  -e POSTGRES_DB=safqa_db \
  -p 65432:5432 \
  -v safqa-postgres-data:/var/lib/postgresql/data \
  postgres:16-alpine

docker run -d --name safqa-redis \
  -p 6379:6379 \
  -v safqa-redis-data:/data \
  redis:7-alpine
```

In bash, each `\` must be the last character on its line (no trailing spaces). These are the same names, database, password, and host ports used by the Windows script. If a container name already exists, skip that `docker run`. Success: `docker ps` shows both containers.

#### D.3 Export the backend environment

```bash
export JAVA_HOME=/path/to/jdk-17
export PATH="$JAVA_HOME/bin:$PATH"
export SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:65432/safqa_db
export SERVER_PORT=8081
# Optional only if you deliberately override the committed development secret.
# It must be Base64 encoding of at least 32 bytes.
export JWT_SECRET_KEY='<base64-secret-at-least-32-bytes>'
```

`java -version` should now show 17. The backend reads `spring.datasource.url`, `server.port`, and `jwt.secret-key`; Spring Boot maps `SPRING_DATASOURCE_URL`, `SERVER_PORT`, and `JWT_SECRET_KEY` to those properties. The Redis host/port stay at their defaults `localhost:6379`, matching the container above. The committed DB password matches the container password and is for local development only.

#### D.4 Start the backend

From the repository root:

```bash
./mvnw spring-boot:run
```

Wait for the Spring startup line containing `Started SafqaApplication`, then verify from another terminal:

```bash
curl -i 'http://127.0.0.1:8081/api/v1/auctions/active?page=0&size=1'
```

Expected: `HTTP/1.1 200` followed by JSON. The wrapper downloads Maven 3.10.0 on first use; no system Maven is needed.

#### D.5 Seed demo data

The seed helper is PowerShell, but it works on Linux/macOS with **PowerShell 7** (`pwsh`). Install it from <https://learn.microsoft.com/powershell/scripting/install/installing-powershell>, then run from the repository root while the backend and containers are up:

```bash
pwsh ./frontend/scripts/seed.ps1
```

It needs the API at `http://127.0.0.1:8081/api/v1`, the container `safqa-postgres`, database `safqa_db`, and DB user `postgres`. It registers the five demo users through the API, tops up two wallets, then applies `frontend/scripts/seed-data.sql` through `docker exec -i ... psql`. Success ends with `Seed complete.` and prints the active auctions. If you do not want to use `pwsh`, you must register the five accounts yourself with `POST /auth/register` and apply `seed-data.sql` with `docker exec -i safqa-postgres psql -U postgres -d safqa_db -v ON_ERROR_STOP=1 -f -`; using `pwsh` avoids doing that by hand.

#### D.6 Start the frontend

In a second terminal:

```bash
cd safqa/frontend
npm run dev -- --host
```

Open `http://localhost:5173`. The demo images are already committed under `frontend/public/demo/`; you do not need to generate them. The backend creates the gitignored `uploads/` folder automatically on the first upload (`ImageUploadController` calls `Files.createDirectories`), so you do not need to create it either.

### E. How do I know it works?

Run these checks after C.5 or D.6:

1. **API is up:** `curl -s -o /dev/null -w "%{http_code}\n" 'http://127.0.0.1:8081/api/v1/auctions/active?page=0&size=1'` prints `200` (on Windows PowerShell, `Invoke-WebRequest` to the same URL returns `StatusCode 200`).
2. **Home page renders:** `http://localhost:5173` shows Arabic auction cards with images, not a blank page.
3. **Login works:** log in as `bidder@safqa.test` / `Test1234`; the header shows the bidder and protected pages such as the wallet open.
4. **Live bid works:** open a seeded `Safqa Bid Test - ...` auction in two browser windows, place a valid bid in one, and see the price/highest bidder update in the other without refreshing. Do not use auction `#5`.
5. **WebSocket is connected:** the header badge shows `متصل` (connected), not `غير متصل`. If it is disconnected, check `frontend/.env` and the `/ws` endpoint.
6. **Uploads resolve:** an uploaded image URL like `http://127.0.0.1:8081/uploads/{fileName}` returns an image; seeded demo artwork is served by Vite from `/demo/...`.

### F. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `docker info` fails; `dev-up.ps1` prints `waiting for docker info ...` then throws | Docker Desktop is not running or is still starting. | Start Docker Desktop and wait until it says running. `dev-up.ps1` can also start it, but waits only 180 seconds. Rerun `dev-up.ps1`. |
| Port `5432` or `5433` is already used | Another PostgreSQL installation owns the common default ports. | This project does not use them: it maps container port `5432` to host `65432`. Leave the other service alone and keep `-p 65432:5432`. If `65432` is busy, change the host side (for example `-p 65433:5432`) and set `SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:65433/safqa_db`. |
| Port `8080` is already used | Another web app owns the common default. This backend uses `8081`. | Keep `SERVER_PORT=8081`. If `8081` is busy, use the manual path with `export SERVER_PORT=8082` and update `VITE_API_BASE_URL` / `VITE_WS_URL` in `frontend/.env`. `dev-up.ps1` hard-codes its checks to `8081`. |
| `java -version` prints `1.8.0_...` | Java 8 is on PATH; the project needs JDK 17. | Install JDK 17 and set `SAFQA_JAVA_HOME` (preferred) or `JAVA_HOME` to its directory. In the manual path, also put `$JAVA_HOME/bin` on PATH. |
| API 200 never appears; `dev-up.ps1` times out | First backend start is still downloading Maven/dependencies, or startup failed. | Watch `frontend/.logs/backend.log` and `frontend/.logs/backend.err.log` (PowerShell: `Get-Content -Wait .\frontend\.logs\backend.log`; bash: `tail -f frontend/.logs/backend.log`). Allow several minutes on first run, then rerun `dev-up.ps1`. |
| Vite listens only on IPv6, or another Vite process holds port `5173` | `npm run dev` without `--host`, or a previous dev server was not stopped. | Use `npm run dev -- --host` (as `dev-up.ps1` does), or stop the existing listener with `dev-down.ps1`. `dev-up.ps1` checks both `localhost:5173` and `127.0.0.1:5173`. |
| Blank page, stale auction state, or wrong user after switching accounts | Stale browser state/session or cached REST data. | Log out, refresh with Ctrl+F5, and clear site data for `localhost:5173` (including `localStorage` key `safqa.token`) if needed. Check the browser console. See `T4` and `A2` in [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md). |
| `execution of scripts is disabled on this system` | Windows PowerShell execution policy blocks local scripts. | Use `powershell -NoProfile -ExecutionPolicy Bypass -File .\frontend\scripts\dev-up.ps1`, or run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` first. |
| `Missing container(s): safqa-postgres, safqa-redis` | Containers were never created or were removed. | Run the two `docker run` commands in C.3 / D.2. Check with `docker ps -a --filter "name=^/safqa-postgres$"`. `dev-up.ps1` only starts existing containers. |
| Need to reseed demo data without losing container data | Seed users/auctions are missing or out of date. | Windows: `powershell -NoProfile -ExecutionPolicy Bypass -File .\frontend\scripts\seed.ps1` from `frontend/`. Linux/macOS: `pwsh ./frontend/scripts/seed.ps1` from the repo root. It is safe to rerun. |
| Need a full database reset | You want to discard all local demo data. | **Destructive.** Stop the stack with `dev-down.ps1`, remove ONLY the two project containers with `docker rm -f safqa-postgres safqa-redis`, then recreate them with C.3 / D.2. Because the dev commands use named volumes, removing the containers alone does **not** delete data; to truly erase it you must also remove the two project volumes with `docker volume rm safqa-postgres-data safqa-redis-data`. Do not run this on someone else’s environment. |
| Uploaded image 404 or no image in auction detail | Backend working directory or upload URL is wrong. | The default upload dir is `./uploads` relative to the backend working directory (repo root in both documented paths) and the URL is `/uploads/{fileName}`. Check `app.upload.dir` in `src/main/resources/application.properties` and that the backend was started from the repo root. Seeded images use `/demo/...`, not `/uploads/...`. |
| Need logs | Backend or frontend startup failed. | `frontend/.logs/backend.log`, `frontend/.logs/backend.err.log`, `frontend/.logs/frontend.log`, `frontend/.logs/frontend.err.log`. The `dev-up.ps1` success banner prints these paths. |

### G. Running the tests

Backend, from the repository root:

```powershell
.\mvnw.cmd test
```

On Linux/macOS use `./mvnw test`. Docker must be running because `BidRepositoryTest` and `SchemaValidationTest` use Testcontainers. The latest recorded run passed **66 tests**, including the JPEG/PNG/WebP magic-byte validation, SVG rejection, and oversized-upload error-mapping tests.

Frontend checks, from `frontend/`:

```bash
npm run build
npm run lint
```

`npm run build` runs `tsc -b && vite build`; `npm run lint` runs `oxlint`. There is no `npm test` script.

The browser E2E scripts are standalone Node scripts, not frontend unit tests. They need the running stack, a Chromium-based browser, and `SAFQA_CHROME_PATH`. From `frontend/`:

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

| Script | What it needs / covers |
|---|---|
| `auth-e2e.mjs` | Register, login, logout, protected-route redirect, session state |
| `auction-browse-e2e.mjs` | Home listing, detail, bid count, 404 page, RTL DOM |
| `bidding-e2e.mjs` | Bid flow, live price, outbid toast, validation, top-up, anti-sniping, WS auth; calls `seed.ps1` through Windows `powershell` |
| `settlement-e2e.mjs` | Scheduler settlement, winner banner, wallet balances, settlement frames; calls `seed.ps1` through Windows `powershell` |
| `seller-e2e.mjs` | Image upload, product/auction creation, cancellation, admin overview |
| `browser-check.mjs` | Basic DOM/console/request smoke check |
| `ws-probe.mjs` | Low-level STOMP CONNECT/subscription probe; URLs are hard-coded to `127.0.0.1:8081` and `127.0.0.1:5173` |
| `step3-visual-check.mjs` | Responsive layout, geometry, colours, contrast, auth errors |

Run the scripts **one at a time**. `bidding-e2e.mjs`, `settlement-e2e.mjs`, and `seller-e2e.mjs` change or reset demo data, so do not run them in parallel or while manually testing a bid. `auth-e2e.mjs`, `auction-browse-e2e.mjs`, `browser-check.mjs`, `ws-probe.mjs`, and `step3-visual-check.mjs` are safer but should still be sequential to avoid port/browser interference.

All scripts accept `BASE_URL` and `API_BASE` environment overrides except `ws-probe.mjs`, which has hard-coded URLs. On Linux/macOS, `bidding-e2e.mjs` and `settlement-e2e.mjs` call the executable name `powershell` literally; install PowerShell 7 and provide a `powershell` shim to `pwsh` if you want to run those two. Screenshots and JSON reports go to the gitignored `frontend/screenshots/` directory. See `T1` in [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) for the missing unit-test gap.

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
