# PulseQueue — Job Queue & Webhook Reliability Platform

A full-stack background job orchestration and webhook delivery console built with **Angular 22 + TypeScript (Signals, Tailwind CSS v4)** and **Node.js + Express + TypeScript (Mongoose, MongoDB, Redis)**.

## Architecture

```mermaid
flowchart LR
    User["Operator / Admin / Viewer"]
    FE["Frontend (Angular 22 + TypeScript + Signals)"]
    API["Backend API (Express + TypeScript)"]
    Worker["Background Polling Worker"]
    DB[("MongoDB 7 / Atlas")]
    Cache[("Redis 7 / Upstash TLS (optional)")]
    Hook["External Webhook Endpoints"]

    User --> FE
    FE -->|"REST JSON + HTTP-Only Cookies"| API
    API --> DB
    API --> Cache
    Worker -->|"Atomic claim + backoff"| DB
    Worker -->|"HMAC-SHA256 POST"| Hook
```

## Features

- **Idempotent Job Enqueueing:** Partial unique index on `idempotencyKey` prevents duplicate task execution on client retries.
- **Retry Backoff & Dead-Letter Queue (DLQ):** Failed jobs retry with exponential backoff + jitter; exhausted jobs move to `dlq` with single-job retry and bulk replay.
- **Queue Controls:** Per-queue concurrency, max retries, backoff base, rate limits, and pause/resume toggles.
- **Signed Webhook Delivery:** Automatic `whsec_...` secret generation, `X-PulseQueue-Signature` (`t=...,v1=...` HMAC-SHA256), secret rotation, delivery attempt logs, and live test pings.
- **Observability Dashboard:** 24-hour throughput chart, per-queue completed vs DLQ breakdown, success rate, and p50/p95 worker latency metrics (cached in Redis when configured).
- **Auth & RBAC:** JWT access tokens + HTTP-only refresh token rotation with reuse detection (`admin`, `operator`, `viewer`).
- **Operational Tooling:** Zod validation, Helmet, rate limiting, `pino` structured logs, Swagger UI at `/api-docs`, and active dependency checks at `/api/health`.

## Demo Credentials

After running `npm run seed` in `backend/`:

| Role | Email | Password | Permissions |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@pulsequeue.io` | `Password123!` | Full access, secret rotation, queue/job deletion |
| **Operator** | `operator@pulsequeue.io` | `Password123!` | Create queues, pause/resume, enqueue, replay DLQ, test webhooks |
| **Viewer** | `viewer@pulsequeue.io` | `Password123!` | Read-only dashboards, queues, jobs, webhooks |

## Local Setup

### 1. Start Databases

```bash
docker compose up -d mongo redis
```

### 2. Run Backend

```bash
cd backend
cp .env.example .env
npm install
npm run seed
npm run dev   # http://localhost:4000 (OpenAPI at /api-docs)
```

### 3. Run Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev   # http://localhost:5173
```

## Cloud Environment Variables

| Variable | Description | Example |
| :--- | :--- | :--- |
| `MONGO_URI` | MongoDB connection string | `mongodb+srv://user:pass@cluster.mongodb.net/pulsequeue` |
| `REDIS_URL` | Optional Redis URL (`rediss://` auto-enables TLS) | Upstash free tier URL (leave empty to disable) |
| `CORS_ORIGIN` | Allowed frontend origin(s) | `https://pulsequeue.vercel.app` |
| `COOKIE_SECURE` | HTTPS-only refresh cookie | `true` in production |
| `WORKER_ENABLED` | Toggle background worker loop | `true` |
| `NG_APP_API_URL` (or `VITE_API_URL`) | Frontend API base URL | `https://api.pulsequeue.onrender.com/api` |

