# QuantArena — Distributed Benchmarking & Hosting Platform

![Node.js](https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![Kubernetes](https://img.shields.io/badge/K8s-Orchestration-326CE5?logo=kubernetes&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green)

> **IICPC Summer Hackathon 2026** | Stress-test trading infrastructure at scale

QuantArena is a production-grade platform that evaluates contestant-submitted trading systems (orderbooks, matching engines) by containerizing submissions, bombarding them with a distributed fleet of simulated trading bots, and streaming granular telemetry to a real-time leaderboard.

## ✨ Key Features

- **🔒 Sandbox Execution** — Docker containers with CPU pinning, memory caps, seccomp profiles, and network isolation
- **🤖 Bot Fleet Simulation** — 4 bot archetypes (MarketMaker, Aggressor, NoiseTrader, Sniper) simulating realistic market microstructure
- **📊 Real-Time Telemetry** — HdrHistogram latency tracking (p50/p90/p99/p99.9) with 250ms WebSocket streaming
- **🏆 Composite Scoring** — Weighted algorithm: 35% Latency + 35% Throughput + 30% Correctness (0-1000 scale)
- **📈 Bloomberg-Style Dashboard** — Canvas-based charts, depth chart, latency heatmap, TPS gauge
- **📜 Benchmark History** — Persistent run history with comparison mode and exportable performance reports
- **🔌 Multi-Protocol Support** — REST, WebSocket, FIX 4.4 protocol adapters
- **🌐 Interactive API Docs** — Self-documenting API with 13 endpoints
- **☁️ Cloud-Ready IaC** — Docker Compose, Kubernetes (HPA), Terraform (GKE)

## Architecture Overview

```
┌─────────────┐     ┌──────────────────┐     ┌─────────────────┐
│  Contestant  │────▶│  Gateway Service  │────▶│  Sandbox Engine  │
│  Upload UI   │     │  (REST + WS)     │     │  (Docker/gVisor) │
└─────────────┘     └──────┬───────────┘     └────────┬────────┘
                           │                          │
                    ┌──────▼───────────┐     ┌────────▼────────┐
                    │  Real-Time       │◀────│  Load Generator  │
                    │  Leaderboard     │     │  (Bot Fleet)     │
                    └──────▲───────────┘     └────────┬────────┘
                           │                          │
                    ┌──────┴───────────┐     ┌────────▼────────┐
                    │  Scoring Engine  │◀────│  Telemetry       │
                    │                  │     │  Pipeline        │
                    └──────────────────┘     └─────────────────┘
```

## Quick Start

```bash
# 1. Install dependencies
cd server && npm install
cd ../frontend && npm install

# 2. Start infrastructure (Redis, TimescaleDB)
docker-compose up -d redis timescaledb

# 3. Start the backend
cd server && npm run dev

# 4. Start the frontend
cd frontend && npm run dev
```

Open **http://localhost:5173** → Click "Start Benchmark" to see the live dashboard.

## Tech Stack

| Layer | Technology | Rationale |
|-------|-----------|-----------|
| Gateway | Node.js + Express + WS | Low-latency WebSocket streaming |
| Sandbox | Docker Engine API + gVisor | Process isolation, CPU pinning |
| Load Gen | Node.js Worker Threads | Parallel bot fleet execution |
| Telemetry | Redis Streams + HdrHistogram | Sub-ms latency percentile tracking |
| Scoring | Custom composite algorithm | Weighted latency + throughput + correctness |
| Protocols | REST + WebSocket + FIX 4.4 | Multi-protocol exchange testing |
| Frontend | React + Vite + Canvas API | Real-time charts, Bloomberg-style UI |
| IaC | Docker Compose + K8s + Terraform | Horizontal scaling on any cloud |

## Project Structure

```
quantarena/
├── server/                    # Backend microservices
│   └── src/
│       ├── index.js           # Express + WebSocket entry point
│       ├── config.js          # Centralized configuration
│       ├── routes/api.js      # REST API (13 endpoints)
│       ├── services/          # Core business logic
│       │   ├── LoadGenerator.js       # Bot fleet orchestrator
│       │   ├── ScoringEngine.js       # Composite scoring
│       │   ├── TelemetryPipeline.js   # HdrHistogram + streaming
│       │   ├── SandboxOrchestrator.js # Container management
│       │   ├── OrderBookValidator.js  # Correctness verification
│       │   ├── BenchmarkStore.js      # Run history persistence
│       │   └── ReportGenerator.js     # Performance reports
│       ├── protocols/
│       │   └── FixProtocolAdapter.js  # FIX 4.4 protocol
│       ├── utils/             # HdrHistogram, Logger
│       └── ws/                # WebSocket stream handler
├── frontend/                  # React dashboard
│   └── src/
│       ├── components/        # Dashboard, Leaderboard, DepthChart, Heatmap, etc.
│       └── hooks/             # useSimulatedData, useWebSocket
├── infra/                     # Infrastructure as Code
│   ├── docker/                # Multi-stage Dockerfiles
│   ├── kubernetes/            # K8s + HPA manifests
│   └── terraform/             # GKE + Memorystore provisioning
├── proto/                     # gRPC/Protobuf definitions
├── sample-exchange/           # Sample Python matching engine
├── presentation/              # HTML slide deck
└── docker-compose.yml         # Local orchestration (5 services)
```

## Scoring Formula

```
Score = (0.35 × LatencyScore) + (0.35 × ThroughputScore) + (0.30 × CorrectnessScore)

LatencyScore     = e^(-p99 / 33.3)     [exponential decay — rewards sub-ms]
ThroughputScore  = log(1+TPS) / log(1+100000)  [logarithmic — diminishing returns]
CorrectnessScore = passRate - violationPenalty   [validation accuracy]
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/health` | Health check |
| `POST` | `/api/submissions` | Register trading engine |
| `POST` | `/api/benchmarks` | Start benchmark run |
| `GET` | `/api/benchmarks/:id/metrics` | Live telemetry |
| `GET` | `/api/benchmarks/history` | Run history |
| `GET` | `/api/benchmarks/compare?a=&b=` | Compare runs |
| `GET` | `/api/benchmarks/:id/report` | Performance report |
| `GET` | `/api/leaderboard` | Ranked leaderboard |
| `GET` | `/api/protocols` | Supported protocols |
| `WS` | `/ws` | Real-time streaming |

## License

MIT — Built for IICPC Summer Hackathon 2026
