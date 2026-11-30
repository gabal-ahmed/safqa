# 🏷️ Safqa (صفقة) - Real-Time Auction & Bidding Platform

[![Java](https://img.shields.io/badge/Java-17-orange.svg?style=flat-square&logo=openjdk)](https://www.oracle.com/java/)
[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.x%20%2F%204.x-brightgreen.svg?style=flat-square&logo=springboot)](https://spring.io/projects/spring-boot)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-blue.svg?style=flat-square&logo=postgresql)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-Distributed%20Cache%20%26%20Lock-red.svg?style=flat-square&logo=redis)](https://redis.io/)
[![Redisson](https://img.shields.io/badge/Redisson-Concurrency%20Control-darkred.svg?style=flat-square)](https://redisson.org/)
[![WebSocket](https://img.shields.io/badge/WebSocket-STOMP%20%2F%20Real--Time-blueviolet.svg?style=flat-square)](https://spring.io/)
[![License](https://img.shields.io/badge/License-MIT-green.svg?style=flat-square)](LICENSE)

**Safqa (صفقة)** is a scalable, real-time online auction and bidding backend engine engineered with **Spring Boot**, **PostgreSQL**, **Redis**, and **WebSocket**. It provides high-concurrency safe bidding using distributed locking, anti-sniping protection, an integrated wallet & deposit escrow system, and live updates.

---

## 🚀 Key Features (المميزات الرئيسية)

- ⚡ **Real-Time Live Bidding**: Real-time bid broadcasting and instant status updates powered by WebSockets / STOMP.
- 🔒 **High Concurrency & Anti-Race Condition**: Utilizes **Redisson Distributed Locks** to guarantee atomicity and prevent race conditions when multiple users bid simultaneously at the exact same millisecond.
- ⏱️ **Anti-Sniping Engine (تمديد المزاد التلقائي)**: Automatically extends auction duration if a bid is placed in the final seconds (`auction.sniping-window-seconds`), ensuring fair competition for all bidders.
- 💼 **Wallet & Deposit Escrow (نظام المحفظة وحجز التأمين)**: 
  - Dynamic user wallet management with full audit trail (`WalletTransaction`).
  - Automatic deposit hold (`DepositHold`) to secure bidding eligibility and prevent fraudulent bids.
  - Automatic refunding of holds when a bidder is outbid or auction finishes.
- 🛡️ **Security & Authentication**: Stateless authentication utilizing **Spring Security** and signed **JWT (JSON Web Tokens)**.
- 🗄️ **Reliable Migrations**: Managed database schema evolution using **Flyway Database Migrations**.
- 📊 **Monitoring & Observability**: Integrated with **Spring Boot Admin Server** and Actuator for production-grade health and metrics monitoring.

---

## 🏗️ Architecture & Tech Stack

| Component | Technology |
|---|---|
| **Language** | Java 17 |
| **Framework** | Spring Boot 4.x / Spring Data JPA / Spring MVC |
| **Real-time Messaging** | Spring WebSocket (native STOMP over `/ws`) |
| **Concurrency & Caching**| Redis & Redisson Distributed Locks |
| **Primary Database** | PostgreSQL |
| **Schema Migration** | Flyway |
| **Authentication** | Spring Security + JJWT (0.12.x) |
| **Monitoring** | Spring Boot Admin Server |
| **Testing** | JUnit 5, Testcontainers (PostgreSQL & Redis) |
---------------------

## 🗄️ Data Model Overview

- **User**: Authentication, profile, roles, and credentials.
- **Wallet & WalletTransaction**: Tracks user balance, credits, debits, and transaction history.
- **DepositHold**: Manages frozen funds for active auction security deposits.
- **Product**: Items listed for sale with starting prices, metadata, and conditions.
- **Auction**: Auction life-cycle (`SCHEDULED`, `ACTIVE`, `ENDED`, `PENDING_PAYMENT`, `COMPLETED`, `CANCELLED`), prices, increments, images, and end timestamps.
- **Bid**: Bid ledger containing offer amounts, bidder references, and timestamps.

---




---

## 🛠️ Getting Started (التشغيل المحلي)

### Prerequisites
- **JDK 17** or higher
- **Maven 3.8+** (or use included `./mvnw`)
- **Docker & Docker Compose** (for PostgreSQL and Redis)

### 1. Clone the repository
```bash
git clone https://github.com/<your-username>/safqa.app.git
cd safqa.app
```

### 2. Start PostgreSQL & Redis
```bash
docker run -d --name safqa-postgres -e POSTGRES_DB=safqa_db -e POSTGRES_PASSWORD=qwert12345 -p 5432:5432 postgres:16-alpine
docker run -d --name safqa-redis -p 6379:6379 redis:7-alpine
```

### 3. Build & Run Application
```bash
# Build
./mvnw clean package -DskipTests

# Run
./mvnw spring-boot:run
```

The application launches on `http://localhost:8080` by default. The frontend dev script starts it on `http://127.0.0.1:8081` because port 8080 is used by another local container. PostgreSQL is exposed on host port `65432` by the frontend dev script; Redis uses `6379`.

---

## 📦 API Endpoints (Overview)

| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Register new user (client-supplied roles are ignored; always `USER`) | ❌ No |
| `POST` | `/api/v1/auth/login` | Authenticate & get JWT | ❌ No |
| `GET` | `/api/v1/auctions/active` | Active auctions; optional `category`, sortable via `sort` | ❌ No |
| `GET` | `/api/v1/auctions/{id}` | Auction detail with images, seller, bid count and next minimum | ❌ No |
| `POST` | `/api/v1/auctions` | Create auction for a product you own | ✅ Yes |
| `GET` | `/api/v1/auctions/my` | Current user's auctions | ✅ Yes |
| `GET` | `/api/v1/auctions/all` | All auctions; optional `status` (admin only) | ✅ ADMIN |
| `POST` | `/api/v1/auctions/{id}/cancel` | Cancel auction (seller/admin) | ✅ Yes |
| `GET` | `/api/v1/products` | Products; optional `category` filter | ❌ No |
| `GET` | `/api/v1/products/categories` | Supported category ids | ❌ No |
| `GET` | `/api/v1/products/{id}` | Product detail | ❌ No |
| `GET` | `/api/v1/products/my` | Current user's products | ✅ Yes |
| `POST` | `/api/v1/products` | Create product | ✅ Yes |
| `POST` | `/api/v1/images/upload` | Multipart image upload (`file`) | ✅ Yes |
| `GET` | `/uploads/{fileName}` | Serve uploaded images | ❌ No |
| `POST` | `/api/v1/bids` | Place a concurrent-safe bid | ✅ Yes |
| `GET` | `/api/v1/bids/auction/{auctionId}` | Bid history | ❌ No |
| `GET` | `/api/v1/wallet` | Wallet balances | ✅ Yes |
| `POST` | `/api/v1/wallet/topup` | Top up wallet | ✅ Yes |
| `GET` | `/api/v1/wallet/transactions` | Wallet transaction history | ✅ Yes |
| `POST` | `/api/v1/wallet/auctions/{id}/deposit` | Hold auction deposit | ✅ Yes |
| `GET` | `/api/v1/wallet/auctions/{id}/deposit` | Current user's deposit hold | ✅ Yes |
| `POST` | `/api/v1/wallet/auctions/{id}/settle` | Settle auction | ✅ ADMIN |
| `WS` | `/ws` | Native STOMP connection (no SockJS) | ❌/✅ Optional |

### WebSocket destinations

| Direction | Destination | Purpose |
|---|---|---|
| Subscribe | `/topic/auctions` / `/topic/auctions/{id}` | Live price, status and settlement updates |
| Subscribe | `/topic/auctions/settled` | Settlement notifications |
| Subscribe | `/user/{userId}/queue/notifications` | Outbid and settlement notifications |
| Send | `/app/auctions/{id}/bid` | Quick bid |

### Configuration notes

Existing `application.properties` values are unchanged. New optional keys:

```properties
app.upload.dir=./uploads
app.upload.base-url=/uploads
app.upload.max-size-mb=5
```

`spring.jpa.hibernate.ddl-auto=validate` and Flyway are enabled; schema changes belong in a new `V2__...` migration, never in `V1`.

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome!  
Feel free to open an issue or submit a pull request.

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).
