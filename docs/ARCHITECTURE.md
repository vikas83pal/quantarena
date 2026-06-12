# QuantArena — Architecture Blueprint

## System Overview

QuantArena is a distributed benchmarking platform that evaluates trading infrastructure submissions by containerizing code, bombarding it with simulated market traffic, and producing real-time composite scores.

```
┌──────────────────────────────────────────────────────────────────────────┐
│                          QuantArena Platform                            │
│                                                                          │
│  ┌────────────┐    ┌──────────────┐    ┌──────────────┐                │
│  │  Frontend   │◄──►│   Gateway     │◄──►│   Redis       │                │
│  │  Dashboard  │ WS │   Service     │    │  Streams/PS   │                │
│  └────────────┘    └──────┬───────┘    └──────────────┘                │
│                           │                                              │
│              ┌────────────┼────────────┐                                │
│              │            │            │                                 │
│       ┌──────▼──────┐ ┌──▼──────────┐ ┌▼─────────────┐                │
│       │  Sandbox     │ │  Load Gen    │ │  Telemetry    │                │
│       │  Engine      │ │  (Bot Fleet) │ │  Pipeline     │                │
│       └──────┬──────┘ └──────┬──────┘ └──────┬───────┘                │
│              │               │               │                          │
│       ┌──────▼──────┐        │        ┌──────▼───────┐                 │
│       │  Docker/     │◄──────┘        │  Scoring      │                 │
│       │  gVisor      │   HTTP/WS      │  Engine       │                 │
│       └─────────────┘                 └──────────────┘                 │
└──────────────────────────────────────────────────────────────────────────┘
```

## Component Deep-Dive

### 1. API Gateway
- **Tech**: Node.js + Express + WS
- **Role**: Single entry point for REST API and WebSocket streaming
- **Endpoints**: `/api/submissions`, `/api/benchmarks`, `/api/leaderboard`, `/ws`
- **Design**: Stateless; horizontally scalable behind a load balancer

### 2. Sandbox Orchestrator
- **Isolation**: Docker containers with gVisor runtime for syscall filtering
- **Resource Control**: CPU pinning (cgroups), memory limits, PID limits
- **Security**: `no-new-privileges`, dropped capabilities, seccomp profiles, read-only rootfs
- **Lifecycle**: upload → build → deploy → run → teardown (with timeout enforcement)

### 3. Load Generator (Bot Fleet)
Four bot archetypes simulate realistic market microstructure:

| Bot Type       | Strategy                        | Order Mix            |
|----------------|--------------------------------|----------------------|
| MarketMaker    | Two-sided quoting, inventory mgmt | 100% LIMIT          |
| Aggressor      | Large market orders             | 100% MARKET          |
| NoiseTrader    | Random flow                     | 70% LIMIT, 10% MARKET, 20% CANCEL |
| Sniper         | Rapid place-and-cancel          | 50% LIMIT, 50% CANCEL |

- **Ramp-up**: Bots activate gradually (configurable 1-30s) simulating market open
- **Scaling**: K8s HPA auto-scales from 3 to 20 pods based on CPU utilization

### 4. Telemetry Pipeline
- **Latency**: HdrHistogram with logarithmic bucketing (p50/p90/p99/p99.9)
- **Throughput**: Sliding-window TPS counter with 1-second granularity
- **Streaming**: 250ms flush interval to WebSocket subscribers
- **Storage**: Redis Streams for real-time, TimescaleDB for historical

### 5. Scoring Engine
```
CompositeScore = (0.35 × LatencyScore) + (0.35 × ThroughputScore) + (0.30 × CorrectnessScore)

LatencyScore     = e^(-p99 / τ),  τ = 33.3ms     [exponential decay]
ThroughputScore  = log(1 + TPS) / log(1 + 100000)  [logarithmic scaling]
CorrectnessScore = (passed/total) - penalty         [validation accuracy]
```

### 6. Order Book Validator
Validates three correctness dimensions:
- **Price-Time Priority**: FIFO ordering within each price level
- **Fill Accuracy**: No overfills; valid prices and quantities
- **Spread Integrity**: Best bid < best ask at all times

## Infrastructure

### Local Development
```bash
docker-compose up -d          # Redis + TimescaleDB + Redpanda
cd server && npm run dev      # Gateway on :4000
cd frontend && npm run dev    # Dashboard on :5173
```

### Production (Kubernetes)
- **Gateway Pool**: `e2-standard-4` nodes (2-5 replicas)
- **LoadGen Pool**: `c2-standard-8` compute-optimized nodes (3-20 replicas via HPA)
- **Redis**: Google Memorystore HA
- **Ingress**: NGINX with WebSocket upgrade support

### Data Flow
```
Bot → HTTP POST /order → Contestant Container → Response
 ↓                                                ↓
 └── TelemetryPipeline.record(latency, status) ───┘
       ↓
  HdrHistogram + SlidingWindow
       ↓  (every 250ms)
  WebSocket broadcast → Frontend Dashboard
       ↓  (on completion)
  ScoringEngine.calculateScore() → Leaderboard update
```

## Technology Choices

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Gateway language | Node.js | Native async I/O, WS first-class, rapid prototyping |
| Container runtime | Docker + gVisor | Syscall-level isolation without VM overhead |
| Latency tracking | HdrHistogram | O(1) recording, accurate percentiles across 5 orders of magnitude |
| Event streaming | Redis Streams / Redpanda | Low-latency pub/sub with persistence and replay |
| Time-series DB | TimescaleDB | PostgreSQL-compatible with automatic partitioning |
| Frontend | React + Canvas API | Zero-dependency charts, sub-16ms render budget |
| IaC | Terraform + K8s | Declarative, cloud-agnostic, reproducible |
