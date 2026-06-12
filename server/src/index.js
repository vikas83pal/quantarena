/**
 * QuantArena Gateway — Main server entry point.
 *
 * Initializes Express HTTP server, mounts REST API routes,
 * attaches WebSocket server for real-time streaming, and
 * starts all background services.
 */
import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import config from './config.js';
import apiRoutes from './routes/api.js';
import { initWebSocket } from './ws/StreamHandler.js';
import logger from './utils/Logger.js';

const app = express();

// ─── Middleware ───────────────────────────────────────────────────
app.use(cors({ origin: config.server.corsOrigin, credentials: true }));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    logger.info({
      method: req.method,
      url: req.url,
      status: res.statusCode,
      duration: Date.now() - start,
    }, 'HTTP request');
  });
  next();
});

// ─── Routes ──────────────────────────────────────────────────────
app.use('/api', apiRoutes);

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    name: 'QuantArena',
    version: '1.0.0',
    description: 'Distributed Benchmarking & Hosting Platform for Trading Infrastructure',
    endpoints: {
      health: '/api/health',
      submissions: '/api/submissions',
      benchmarks: '/api/benchmarks',
      leaderboard: '/api/leaderboard',
      status: '/api/status',
      websocket: '/ws',
    },
  });
});

// ─── Error Handler ───────────────────────────────────────────────
app.use((err, req, res, _next) => {
  logger.error({ err: err.message, stack: err.stack }, 'Unhandled error');
  res.status(500).json({ error: 'Internal server error' });
});

// ─── Server Start ────────────────────────────────────────────────
const server = createServer(app);
initWebSocket(server);

server.listen(config.server.port, config.server.host, () => {
  logger.info({
    port: config.server.port,
    host: config.server.host,
  }, '⚡ QuantArena Gateway online');

  logger.info(`   REST API:    http://localhost:${config.server.port}/api`);
  logger.info(`   WebSocket:   ws://localhost:${config.server.port}/ws`);
  logger.info(`   Dashboard:   ${config.server.corsOrigin}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received — shutting down');
  server.close(() => process.exit(0));
});

process.on('SIGINT', () => {
  logger.info('SIGINT received — shutting down');
  server.close(() => process.exit(0));
});

export default app;
