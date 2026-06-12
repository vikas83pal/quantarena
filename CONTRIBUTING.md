# Contributing to QuantArena

Thank you for your interest in contributing to QuantArena! This document provides guidelines for contributing to the project.

## Getting Started

### Prerequisites
- Node.js 20+
- Docker Desktop (for infrastructure services)
- Git

### Local Setup

```bash
# Clone the repository
git clone https://github.com/vikas83pal/quantarena.git
cd quantarena

# Install server dependencies
cd server && npm install

# Install frontend dependencies
cd ../frontend && npm install

# Start infrastructure
docker-compose up -d redis timescaledb

# Start backend (terminal 1)
cd server && npm run dev

# Start frontend (terminal 2)
cd frontend && npm run dev
```

## Project Structure

| Directory | Purpose |
|-----------|---------|
| `server/src/services/` | Core business logic (scoring, telemetry, bots) |
| `server/src/routes/` | REST API endpoints |
| `server/src/protocols/` | Protocol adapters (FIX, gRPC) |
| `frontend/src/components/` | React UI components |
| `frontend/src/hooks/` | Custom React hooks |
| `infra/` | Docker, Kubernetes, Terraform configs |

## Development Guidelines

- **Code Style**: Use ES modules (`import/export`), functional components with hooks
- **Documentation**: JSDoc comments on all exported functions
- **Testing**: Node.js built-in test runner (`npm test`)
- **Commits**: Use conventional commit messages (`feat:`, `fix:`, `docs:`, etc.)

## Adding a New Bot Type

1. Create a class extending `BaseBot` in `server/src/services/LoadGenerator.js`
2. Implement `generateOrder()` with your strategy
3. Add the bot to the distribution in `spawnFleet()`
4. Update the frontend dashboard to show the new bot type

## Adding a New Protocol

1. Create an adapter in `server/src/protocols/`
2. Implement `orderToProtocol()` and `parseResponse()`
3. Register the protocol in `api.js` protocols endpoint
4. Update bot transport layer to support the new protocol

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
