/**
 * TelemetryPipeline — Low-latency metrics ingestion and aggregation.
 *
 * Captures granular telemetry from bot-exchange interactions:
 *   - Per-request latency with HdrHistogram (p50, p90, p99, p99.9)
 *   - Rolling throughput (TPS) via sliding window counter
 *   - Error rate tracking and classification
 *   - Real-time streaming to WebSocket subscribers
 *
 * Architecture:
 *   Bots → TelemetryPipeline.record() → HdrHistogram + Sliding Window
 *     → Periodic flush → WebSocket broadcast + Redis Streams (optional)
 */
import { EventEmitter } from 'events';
import { HdrHistogram } from '../utils/HdrHistogram.js';
import config from '../config.js';
import logger from '../utils/Logger.js';

export class TelemetryPipeline extends EventEmitter {
  constructor() {
    super();
    this.sessions = new Map(); // benchmarkId → TelemetrySession

    // Periodic flush for broadcasting aggregated metrics
    this.flushInterval = null;
  }

  /**
   * Initialize a telemetry session for a benchmark run.
   */
  createSession(benchmarkId, submissionId) {
    const session = {
      benchmarkId,
      submissionId,
      startedAt: Date.now(),

      // Latency tracking (HDR Histogram)
      latencyHistogram: new HdrHistogram(
        config.telemetry.histogramMin,
        config.telemetry.histogramMax,
        config.telemetry.histogramPrecision
      ),

      // Throughput tracking (sliding window)
      throughput: {
        windowMs: 1000,
        windows: [],         // Array of { timestamp, count }
        currentWindow: { timestamp: Date.now(), count: 0 },
        peakTps: 0,
        totalRequests: 0,
      },

      // Error tracking
      errors: {
        total: 0,
        byType: new Map(),  // errorType → count
        recent: [],          // Last 100 errors
      },

      // Order tracking for correctness validation
      orders: {
        sent: 0,
        acknowledged: 0,
        filled: 0,
        rejected: 0,
        cancelled: 0,
      },

      // Time series for charting (downsampled)
      timeSeries: [],
      lastSampleTime: Date.now(),
    };

    this.sessions.set(benchmarkId, session);
    this._startFlushLoop(benchmarkId);
    logger.info({ benchmarkId, submissionId }, 'Telemetry session created');
    return session;
  }

  /**
   * Record a single request/response observation.
   * Called by each bot after receiving a response from the contestant's exchange.
   *
   * @param {string} benchmarkId
   * @param {Object} observation - {
   *   latencyMs: number,
   *   orderType: 'LIMIT'|'MARKET'|'CANCEL',
   *   status: 'ACK'|'FILL'|'PARTIAL_FILL'|'REJECT'|'ERROR',
   *   error?: string
   * }
   */
  record(benchmarkId, observation) {
    const session = this.sessions.get(benchmarkId);
    if (!session) return;

    const { latencyMs, status, error, orderType } = observation;

    // Record latency
    session.latencyHistogram.record(latencyMs);

    // Update throughput sliding window
    const now = Date.now();
    const tw = session.throughput;
    if (now - tw.currentWindow.timestamp >= tw.windowMs) {
      tw.windows.push(tw.currentWindow);
      if (tw.windows.length > 60) tw.windows.shift(); // Keep 60s history
      tw.currentWindow = { timestamp: now, count: 0 };
    }
    tw.currentWindow.count++;
    tw.totalRequests++;

    // Track peak TPS
    const recentTps = tw.currentWindow.count / ((now - tw.currentWindow.timestamp) / 1000 || 1);
    if (recentTps > tw.peakTps) tw.peakTps = recentTps;

    // Track order outcomes
    switch (status) {
      case 'ACK': session.orders.acknowledged++; break;
      case 'FILL': session.orders.filled++; break;
      case 'PARTIAL_FILL': session.orders.filled++; break;
      case 'REJECT': session.orders.rejected++; break;
      case 'ERROR':
        session.errors.total++;
        const errType = error || 'UNKNOWN';
        session.errors.byType.set(errType, (session.errors.byType.get(errType) || 0) + 1);
        if (session.errors.recent.length < 100) {
          session.errors.recent.push({ timestamp: now, error: errType, orderType });
        }
        break;
    }
    session.orders.sent++;
  }

  /**
   * Get real-time aggregated metrics snapshot for a benchmark.
   */
  getMetrics(benchmarkId) {
    const session = this.sessions.get(benchmarkId);
    if (!session) return null;

    const elapsed = (Date.now() - session.startedAt) / 1000;
    const latencySnapshot = session.latencyHistogram.getSnapshot();

    // Calculate current TPS from recent windows
    const recentWindows = session.throughput.windows.slice(-5);
    const currentTps = recentWindows.length > 0
      ? recentWindows.reduce((sum, w) => sum + w.count, 0) / (recentWindows.length * (session.throughput.windowMs / 1000))
      : session.throughput.currentWindow.count;

    return {
      benchmarkId,
      submissionId: session.submissionId,
      elapsed: parseFloat(elapsed.toFixed(1)),

      latency: latencySnapshot,

      throughput: {
        currentTps: Math.round(currentTps),
        peakTps: Math.round(session.throughput.peakTps),
        totalRequests: session.throughput.totalRequests,
      },

      orders: { ...session.orders },

      errors: {
        total: session.errors.total,
        rate: session.orders.sent > 0
          ? parseFloat((session.errors.total / session.orders.sent * 100).toFixed(2))
          : 0,
        byType: Object.fromEntries(session.errors.byType),
      },

      timeSeries: session.timeSeries.slice(-120), // Last 2 minutes of samples
    };
  }

  /**
   * Periodic flush: samples metrics and broadcasts to subscribers.
   */
  _startFlushLoop(benchmarkId) {
    const intervalId = setInterval(() => {
      const session = this.sessions.get(benchmarkId);
      if (!session) {
        clearInterval(intervalId);
        return;
      }

      const metrics = this.getMetrics(benchmarkId);
      if (!metrics) return;

      // Downsample time series (one point per flush)
      session.timeSeries.push({
        t: Date.now(),
        tps: metrics.throughput.currentTps,
        p50: metrics.latency.p50,
        p99: metrics.latency.p99,
        errors: metrics.errors.total,
      });

      // Keep time series bounded
      if (session.timeSeries.length > 480) {
        session.timeSeries = session.timeSeries.slice(-240);
      }

      this.emit('metrics', metrics);
    }, config.telemetry.flushIntervalMs);

    // Store interval for cleanup
    if (!this._flushIntervals) this._flushIntervals = new Map();
    this._flushIntervals.set(benchmarkId, intervalId);
  }

  /**
   * End a telemetry session and return final metrics.
   */
  endSession(benchmarkId) {
    if (this._flushIntervals?.has(benchmarkId)) {
      clearInterval(this._flushIntervals.get(benchmarkId));
      this._flushIntervals.delete(benchmarkId);
    }

    const metrics = this.getMetrics(benchmarkId);
    this.sessions.delete(benchmarkId);
    logger.info({ benchmarkId }, 'Telemetry session ended');
    return metrics;
  }

  getActiveSessions() {
    return Array.from(this.sessions.keys());
  }
}

export default new TelemetryPipeline();
