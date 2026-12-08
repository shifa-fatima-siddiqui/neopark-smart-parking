# 🚗 NeoPark — Smart Parking Management System

A full-stack **Smart Parking Management System** built on a **Node.js Microservices Architecture**, featuring real-time slot availability over WebSockets, atomic distributed slot locking with Redis Lua scripts, and asynchronous background job processing with Bull.

---

## ✨ Key Features

- **Microservices Architecture**: Independently deployable services for Auth, Parking, Booking, and Realtime/Worker processing behind an API Gateway.
- **Distributed Slot Locking**: Prevents double-booking under high concurrency using atomic Redis Lua-script locks (`lock:slot:*`).
- **Real-Time Live Updates**: Instant slot status and booking notifications pushed to connected clients via **Socket.IO** and **Redis Pub/Sub**.
- **Async Background Jobs**: **Bull** queues handle `BOOKING_CONFIRMATION`, `AUTO_CANCEL` (unconfirmed/expired holds), and `AUTO_COMPLETE` workflows automatically.
- **Dynamic Slot Pricing**: Supports **Regular**, **EV**, and **Handicap** slot types with type-based pricing.
- **Authentication & RBAC**: JWT-based authentication with Redis-backed token blacklisting on logout and role-based access control (`user`, `parking_manager`, `admin`).
- **Containerized Setup**: One-command local orchestration via Docker Compose.

---

## 🏗️ Architecture

```text
Frontend (React 18 + Vite :3000)
   ├── HTTP (/api/*) ──▶ API Gateway (:5000)
   │                        ├── /api/auth/*     ──▶ Auth Service (:5001)      [MongoDB: neopark_auth]
   │                        ├── /api/parking/*  ──▶ Parking Service (:5002)   [MongoDB: neopark_parking]
   │                        ├── /api/slots/*    ──▶ Parking Service (:5002)
   │                        └── /api/bookings/* ──▶ Booking Service (:5003)   [MongoDB: neopark_booking]
   └── WebSocket ──────▶ API Gateway (:5000) ──▶ Realtime & Worker Service (:5004)
                                                      ▲
                                                      └── Redis (Cache, Lua Locks, Pub/Sub, Bull Queues)
```

### Services Overview

| Service | Port | Database | Responsibilities |
| :--- | :---: | :--- | :--- |
| **API Gateway** (`services/api-gateway`) | `5000` | — | Unified entry point, CORS, HTTP reverse proxy (`http-proxy-middleware`), and WebSocket upgrade proxy |
| **Auth Service** (`services/auth-service`) | `5001` | `neopark_auth` | User registration/login, JWT issuance, Redis token blacklisting on logout, profile & password management |
| **Parking Service** (`services/parking-service`) | `5002` | `neopark_parking` | Parking lot & slot CRUD, Redis caching, RBAC guards, and internal APIs for atomic slot status updates |
| **Booking Service** (`services/booking-service`) | `5003` | `neopark_booking` | Overlap detection, Redis Lua distributed locking, dynamic pricing, Bull job producer, Redis Pub/Sub publisher |
| **Realtime & Worker** (`services/realtime-service`) | `5004` | `neopark_booking` | Bull queue consumer (`BOOKING_CONFIRMATION`, `AUTO_CANCEL`, `AUTO_COMPLETE`) and Socket.IO server |
| **Frontend** (`frontend`) | `3000` | — | React 18 + Vite + Tailwind CSS SPA with live dashboard, booking management, profile, and admin views |

---

## 🛠️ Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS, Axios, Socket.IO Client
- **Backend:** Node.js, Express, `http-proxy-middleware`
- **Database:** MongoDB (Mongoose — separate logical database per service)
- **Cache, Locking & Pub/Sub:** Redis (`ioredis`)
- **Background Queues:** Bull (`^4.12.0`)
- **Real-Time Communication:** Socket.IO (`^4.7.4`)
- **DevOps & Containerization:** Docker, Docker Compose

---

## 📡 API Endpoints (via API Gateway `:5000`)

### Health
- `GET /api/health` — API Gateway & downstream service status

### Auth (`/api/auth`)
- `POST /api/auth/register` — Register a new user
- `POST /api/auth/login` — Authenticate and receive JWT
- `POST /api/auth/logout` — Blacklist current JWT in Redis *(Protected)*
- `GET /api/auth/profile` — Get current user profile *(Protected)*
- `PUT /api/auth/profile` — Update user profile *(Protected)*
- `PUT /api/auth/password` — Update password *(Protected)*

### Parking Lots & Slots (`/api/parking`, `/api/slots`)
- `GET /api/parking` — List all parking lots
- `GET /api/parking/:id` — Get parking lot details
- `GET /api/parking/:id/slots` — Get slots for a parking lot
- `POST /api/parking` — Create a parking lot *(Admin)*
- `PUT /api/parking/:id` — Update a parking lot *(Admin / Parking Manager)*
- `PUT /api/parking/slots/batch-type` — Batch update slot types *(Admin / Parking Manager)*
- `DELETE /api/parking/:id` — Delete a parking lot *(Admin)*
- `GET /api/slots/lot/:lotId` — List slots by lot ID
- `GET /api/slots/:id` — Get slot by ID
- `POST /api/slots` — Create a slot *(Admin / Parking Manager)*
- `PUT /api/slots/:id` — Update a slot *(Admin / Parking Manager)*
- `DELETE /api/slots/:id` — Delete a slot *(Admin / Parking Manager)*

### Bookings (`/api/bookings`)
- `GET /api/bookings/my` — Get logged-in user's bookings *(Protected)*
- `GET /api/bookings` — Get all bookings *(Admin)*
- `POST /api/bookings` — Create a new booking with distributed slot lock & optional `Idempotency-Key` header (24h Redis TTL) *(Protected)*
- `PUT /api/bookings/:id/confirm` — Confirm an active booking and cancel its pending `AUTO_CANCEL` job *(Protected)*
- `PUT /api/bookings/:id/cancel` — Cancel a booking *(Protected)*

---

## 🚀 Getting Started

### Option 1: Docker Compose (Recommended)

```bash
docker compose up --build
```

Once all containers are running:
- **Frontend:** `http://localhost:3000`
- **API Gateway Health Check:** `http://localhost:5000/api/health`

### Option 2: Run Locally (Without Docker)

Ensure **MongoDB** (`localhost:27017`) and **Redis** (`127.0.0.1:6379`) are running locally.

1. Copy `.env.example` to `.env` inside `frontend/` and each directory under `services/*`.
2. Install dependencies and start each service in separate terminals:

```bash
cd services/auth-service && npm install && npm run dev
cd services/parking-service && npm install && npm run dev
cd services/booking-service && npm install && npm run dev
cd services/realtime-service && npm install && npm run dev
cd services/api-gateway && npm install && npm run dev
cd frontend && npm install && npm run dev
```

---

## 🧪 Tests & Benchmarks

### Automated Unit & Concurrency Tests (Node.js Built-in Test Runner)

```bash
node --test tests/*.test.js
```

- **17 tests across 4 suites** (17 passed, 0 failed):
  - `tests/pricing.test.js` — Dynamic pricing multipliers (`regular` 1x, `ev` 1.5x, `handicap` 0.8x) and `Math.ceil` duration rounding
  - `tests/redisLock.test.js` — Distributed lock mutual exclusion (20-way race), Lua ownership check, and TTL auto-expiry
  - `tests/bookingConcurrency.test.js` — 20 concurrent `createBooking` calls for 1 slot (1 succeeds, 19 rejected with `409`), `Idempotency-Key` replay, `AUTO_CANCEL` enqueue/cancel on confirm, overlap & validation guards
  - `tests/authBlacklist.test.js` — JWT verification, expired token handling, and Redis `blacklist:jti:*` revocation

### Measured Redis Lock Performance (`scripts/redis-lock-benchmark.js`)

Run against local Redis (`SET NX PX 5000` + Lua atomic `GET`/`DEL`):
- **50 Concurrent Requests -> 1 Slot:** `1 winner, 49 rejected` in **24.31 ms** (`p50: 20.70 ms`, `p95: 21.81 ms`)
- **100 Lock + Lua Release Cycles:** `min: 0.51 ms` | `avg: 0.86 ms` | `p95: 1.35 ms` | `max: 6.94 ms`

### Measured Full-Stack HTTP Performance (`scripts/benchmark.js` via Docker Compose)

Run against the 8-container Docker Compose stack (`http://localhost:5000/api`):
- `GET /api/health` (50/50 OK): `p50: 2.44 ms` | `p95: 3.54 ms` | `avg: 4.27 ms`
- `GET /api/parking` (50/50 OK): `p50: 13.00 ms` | `p95: 17.32 ms` | `avg: 13.73 ms`
- `POST /api/bookings` (20/20 OK): `p50: 50.98 ms` | `p95: 57.28 ms` | `avg: 56.34 ms`
- **Container Startup:** `mongo`/`redis` (`0.3s`), backend microservices (`1.7s–2.0s`), `frontend` (`2.1s`)

### Full-Stack HTTP Benchmark & Seed (`docker compose up` required)

```bash
node scripts/seed.js
node scripts/benchmark.js
```

---

## 📁 Project Structure

```text
neopark-smart-parking-system/
├── docker-compose.yml
├── README.md
├── frontend/                  # React + Vite + Tailwind CSS client
├── scripts/                   # Seed & HTTP/Redis benchmark scripts
├── tests/                     # Node.js unit & concurrency test suites
└── services/
    ├── api-gateway/           # Express HTTP & WebSocket reverse proxy
    ├── auth-service/          # Auth, JWT, Redis blacklist, user profiles
    ├── parking-service/       # Parking lots, slots, caching, RBAC
    ├── booking-service/       # Distributed locks, dynamic pricing, Bull producer
    └── realtime-service/      # Bull workers & Socket.IO event broadcaster
```
