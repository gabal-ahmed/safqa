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
| **Real-time Messaging** | Spring WebSocket (STOMP / SockJS) |
| **Concurrency & Caching**| Redis & Redisson Distributed Locks |
| **Primary Database** | PostgreSQL |
| **Schema Migration** | Flyway |
| **Authentication** | Spring Security + JJWT (0.12.x) |
| **Monitoring** | Spring Boot Admin Server |
| **Testing** | JUnit 5, Testcontainers (PostgreSQL & Redis) |

---

## 🗄️ Data Model Overview

- **User**: Authentication, profile, roles, and credentials.
- **Wallet & WalletTransaction**: Tracks user balance, credits, debits, and transaction history.
- **DepositHold**: Manages frozen funds for active auction security deposits.
- **Product**: Items listed for sale with starting prices, metadata, and conditions.
- **Auction**: Auction life-cycle (`PENDING`, `ACTIVE`, `EXTENDED`, `CLOSED`, `SETTLED`), reserve prices, increments, and end timestamps.
- **Bid**: Bid ledger containing offer amounts, bidder references, and timestamps.

---

## ⚙️ Configuration & Customization

The core parameters can be customized via `src/main/resources/application.properties`:

```properties
# Auction Engine Settings
auction.sniping-window-seconds=10     # Last-second window to detect bid sniping
auction.extension-seconds=60          # Additional time added when a snipe attempt occurs
auction.commission-percentage=0.03    # Platform commission on winning bids (e.g. 3%)

# Security
jwt.secret-key=YOUR_STRONG_SECRET_KEY
jwt.expiration-time=86400000          # 24 Hours
```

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

The application will launch on `http://localhost:8080`.

---

## 📦 API Endpoints (Overview)

| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Register new user | ❌ No |
| `POST` | `/api/v1/auth/login` | Authenticate & get JWT | ❌ No |
| `GET` | `/api/v1/auctions` | List active auctions | ❌ No |
| `POST` | `/api/v1/auctions/{id}/bid` | Place a concurrent-safe bid | ✅ Yes |
| `GET` | `/api/v1/wallet/balance` | Get wallet details & deposits | ✅ Yes |
| `WS` | `/ws-auction` | STOMP WebSocket connection | ❌/✅ Optional |

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome!  
Feel free to open an issue or submit a pull request.

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).
