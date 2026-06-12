import 'dotenv/config';

const config = {
  server: {
    port: parseInt(process.env.PORT || '4000'),
    host: process.env.HOST || '0.0.0.0',
    corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  },

  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD || undefined,
  },

  docker: {
    socketPath: process.env.DOCKER_SOCKET || '//./pipe/docker_engine',
    cpuLimit: parseFloat(process.env.SANDBOX_CPU_LIMIT || '1.0'),
    memoryLimitMb: parseInt(process.env.SANDBOX_MEMORY_MB || '512'),
    networkMode: process.env.SANDBOX_NETWORK || 'none',
    timeoutSec: parseInt(process.env.SANDBOX_TIMEOUT_SEC || '300'),
  },

  loadgen: {
    defaultBotCount: parseInt(process.env.BOT_COUNT || '100'),
    maxBotCount: parseInt(process.env.MAX_BOT_COUNT || '10000'),
    rampUpMs: parseInt(process.env.RAMP_UP_MS || '5000'),
    testDurationSec: parseInt(process.env.TEST_DURATION_SEC || '60'),
    ordersPerSecondPerBot: parseInt(process.env.ORDERS_PER_SEC || '10'),
  },

  telemetry: {
    flushIntervalMs: parseInt(process.env.TELEMETRY_FLUSH_MS || '250'),
    histogramMin: 1,
    histogramMax: 30000,
    histogramPrecision: 3,
    streamKey: 'quantarena:telemetry',
    metricsKey: 'quantarena:metrics',
  },

  scoring: {
    weights: {
      latency: parseFloat(process.env.WEIGHT_LATENCY || '0.35'),
      throughput: parseFloat(process.env.WEIGHT_THROUGHPUT || '0.35'),
      correctness: parseFloat(process.env.WEIGHT_CORRECTNESS || '0.30'),
    },
    normalization: {
      maxLatencyMs: 100,
      maxTps: 100000,
    },
  },

  uploads: {
    dir: process.env.UPLOAD_DIR || './uploads',
    maxSizeMb: parseInt(process.env.MAX_UPLOAD_MB || '50'),
  },
};

export default config;
