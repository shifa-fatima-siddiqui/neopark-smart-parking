# NeoPark – Smart Parking Management System (Microservices)

NeoPark is a **full-stack smart parking system** built with a **Microservices Architecture**, providing real-time parking availability, distributed slot locking, and asynchronous background job processing.

---

## Architecture

```
Frontend (React + Vite :3000)
   ├── HTTP (/api/*) ──▶ API Gateway (:5000)
   │                        ├── /api/auth/*     ──▶ Auth Service (:5001)      [neopark_auth]
   │                        ├── /api/parking/*  ──▶ Parking Service (:5002)   [neopark_parking]
   │                        ├── /api/slots/*    ──▶ Parking Service (:5002)
   │                        └── /api/bookings/* ──▶ Booking Service (:5003)   [neopark_booking]
   └── WebSocket ──────▶ API Gateway (:5000) ──▶ Realtime & Worker Service (:5004)
```

### Services
* **API Gateway (`services/api-gateway` — `:5000`)**: Unified entry point, CORS, reverse proxy (`http-proxy-middleware`), and WebSocket upgrade proxy.
* **Auth Service (`services/auth-service` — `:5001`)**: User registration/login, JWT issuance, Redis-backed token blacklisting on logout, profile & password management.
* **Parking Service (`services/parking-service` — `:5002`)**: Parking lot & slot CRUD, Redis caching, RBAC ownership guards, and internal APIs for atomic slot status updates.
* **Booking Service (`services/booking-service` — `:5003`)**: Overlap detection, atomic Lua-script Redis distributed locking (`lock:slot:*`), dynamic pricing (Regular / EV / Handicap), Bull job producer, and Redis Pub/Sub event publishing.
* **Realtime & Worker Service (`services/realtime-service` — `:5004`)**: Bull queue consumer (`BOOKING_CONFIRMATION`, `AUTO_CANCEL`, `AUTO_COMPLETE`) and Socket.io server subscribing to Redis Pub/Sub events.
* **Frontend (`frontend/` — `:3000`)**: React 18, Vite, Tailwind CSS, Axios, Socket.io client.

---

## Tech Stack

* **Frontend:** React 18 (Vite), Tailwind CSS, Axios, Socket.io-client
* **Backend:** Node.js, Express, `http-proxy-middleware`
* **Database:** MongoDB (Mongoose — separate logical DB per service)
* **Cache, Locking & Pub/Sub:** Redis (`ioredis`)
* **Background Jobs:** Bull (`^4.12.0`)
* **Real-Time:** Socket.IO (`^4.7.4`)
* **Containerization:** Docker & Docker Compose

---

## Running with Docker Compose (Recommended)

```bash
docker compose up --build
```

* Frontend: `http://localhost:3000`
* API Gateway: `http://localhost:5000/api/health`

---

## Running Locally (Without Docker)

Ensure **MongoDB** (`localhost:27017`) and **Redis** (`127.0.0.1:6379`) are running locally.

1. Copy `.env.example` to `.env` in each service under `services/*` and in `frontend/`.
2. Install dependencies and start each service in separate terminals:
   ```bash
   cd services/auth-service && npm install && npm run dev
   cd services/parking-service && npm install && npm run dev
   cd services/booking-service && npm install && npm run dev
   cd services/realtime-service && npm install && npm run dev
   cd services/api-gateway && npm install && npm run dev
   cd frontend && npm install && npm run dev
   ```
