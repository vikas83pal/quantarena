/**
 * API Routes — REST endpoints for submission management and benchmark orchestration.
 */
import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import sandboxOrchestrator from '../services/SandboxOrchestrator.js';
import loadGenerator from '../services/LoadGenerator.js';
import telemetryPipeline from '../services/TelemetryPipeline.js';
import scoringEngine from '../services/ScoringEngine.js';
import { OrderBookValidator } from '../services/OrderBookValidator.js';
import logger from '../utils/Logger.js';
import benchmarkStore from '../services/BenchmarkStore.js';
import reportGenerator from '../services/ReportGenerator.js';
import fixAdapter, { PROTOCOL_INFO } from '../protocols/FixProtocolAdapter.js';

const router = Router();

// ─── Health Check ────────────────────────────────────────────────
router.get('/health', (req, res) => {
  res.json({
    status: 'operational',
    service: 'quantarena-gateway',
    uptime: process.uptime(),
    timestamp: Date.now(),
  });
});

// ─── Submissions ─────────────────────────────────────────────────

/**
 * POST /api/submissions
 * Upload contestant code and register a new submission.
 */
router.post('/submissions', async (req, res) => {
  try {
    const { contestantId, contestantName, language } = req.body;

    if (!contestantId || !contestantName || !language) {
      return res.status(400).json({
        error: 'Missing required fields: contestantId, contestantName, language',
      });
    }

    const supportedLanguages = ['cpp', 'rust', 'go', 'python', 'java'];
    if (!supportedLanguages.includes(language)) {
      return res.status(400).json({
        error: `Unsupported language. Supported: ${supportedLanguages.join(', ')}`,
      });
    }

    const submission = await sandboxOrchestrator.createSubmission({
      contestantId,
      contestantName,
      language,
      filename: req.file?.originalname || `submission-${Date.now()}`,
      filePath: req.file?.path || null,
    });

    res.status(201).json({ submission });
  } catch (err) {
    logger.error({ err: err.message }, 'Submission creation failed');
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/submissions
 * List all submissions.
 */
router.get('/submissions', (req, res) => {
  res.json({ submissions: sandboxOrchestrator.getAllSubmissions() });
});

/**
 * GET /api/submissions/:id
 * Get submission details.
 */
router.get('/submissions/:id', (req, res) => {
  const submission = sandboxOrchestrator.getSubmission(req.params.id);
  if (!submission) return res.status(404).json({ error: 'Submission not found' });
  res.json({ submission });
});

// ─── Benchmark Orchestration ─────────────────────────────────────

/**
 * POST /api/benchmarks
 * Start a full benchmark run: deploy → spawn bots → load test → score.
 */
router.post('/benchmarks', async (req, res) => {
  try {
    const { submissionId, botCount, contestantName } = req.body;

    if (!submissionId) {
      return res.status(400).json({ error: 'Missing submissionId' });
    }

    const submission = sandboxOrchestrator.getSubmission(submissionId);
    if (!submission) {
      return res.status(404).json({ error: 'Submission not found' });
    }

    const benchmarkId = uuidv4();
    logger.info({ benchmarkId, submissionId }, 'Starting benchmark');

    // Step 1: Deploy submission in sandbox
    await sandboxOrchestrator.deploySubmission(submissionId);

    // Step 2: Initialize telemetry session
    telemetryPipeline.createSession(benchmarkId, submissionId);

    // Step 3: Spawn bot fleet
    await loadGenerator.spawnFleet({
      benchmarkId,
      targetEndpoint: submission.endpoint,
      botCount: botCount || 100,
    });

    // Step 4: Start load test
    await loadGenerator.startLoadTest(benchmarkId);

    // Step 5: Auto-score when load test completes
    loadGenerator.once('fleet:stopped', ({ benchmarkId: bId, totalOrders }) => {
      if (bId !== benchmarkId) return;

      const metrics = telemetryPipeline.endSession(benchmarkId);
      const validator = new OrderBookValidator();

      // Run validation checks with simulated data
      validator.validateFillAccuracy([], []);
      validator.validateSpreadIntegrity([]);
      validator.validatePriceTimePriority([], []);
      const validationReport = validator.getReport();

      if (metrics) {
        const score = scoringEngine.calculateScore(metrics, validationReport);
        scoringEngine.updateLeaderboard(
          submissionId,
          submission.contestantId,
          contestantName || submission.contestantName || 'Anonymous',
          score
        );

        // Save to benchmark history
        benchmarkStore.saveRun({
          benchmarkId,
          submissionId,
          contestantId: submission.contestantId,
          contestantName: contestantName || submission.contestantName || 'Anonymous',
          language: submission.language,
          scoreResult: score,
          telemetrySnapshot: metrics,
          validationReport,
          duration: metrics?.elapsed || 0,
          botCount: botCount || 100,
          startedAt: Date.now() - (metrics?.elapsed || 0) * 1000,
        });
      }

      sandboxOrchestrator.teardownSubmission(submissionId);
    });

    res.status(202).json({
      benchmarkId,
      submissionId,
      status: 'started',
      message: 'Benchmark initiated. Subscribe to WebSocket /ws for live metrics.',
      wsSubscribePayload: { type: 'SUBSCRIBE', channel: benchmarkId },
    });
  } catch (err) {
    logger.error({ err: err.message }, 'Benchmark failed to start');
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/benchmarks/:id/metrics
 * Get current telemetry metrics for a running benchmark.
 */
router.get('/benchmarks/:id/metrics', (req, res) => {
  const metrics = telemetryPipeline.getMetrics(req.params.id);
  if (!metrics) return res.status(404).json({ error: 'No active session for this benchmark' });
  res.json({ metrics });
});

/**
 * GET /api/benchmarks/:id/fleet
 * Get bot fleet status for a benchmark.
 */
router.get('/benchmarks/:id/fleet', (req, res) => {
  const status = loadGenerator.getFleetStatus(req.params.id);
  if (!status) return res.status(404).json({ error: 'Fleet not found' });
  res.json({ fleet: status });
});

/**
 * DELETE /api/benchmarks/:id
 * Force-stop a running benchmark.
 */
router.delete('/benchmarks/:id', (req, res) => {
  loadGenerator.stopLoadTest(req.params.id);
  res.json({ status: 'stopped', benchmarkId: req.params.id });
});

// ─── Leaderboard ─────────────────────────────────────────────────

/**
 * GET /api/leaderboard
 * Get the current ranked leaderboard.
 */
router.get('/leaderboard', (req, res) => {
  res.json({ leaderboard: scoringEngine.getLeaderboard() });
});

// ─── System Status ───────────────────────────────────────────────

router.get('/status', (req, res) => {
  res.json({
    submissions: {
      total: sandboxOrchestrator.getAllSubmissions().length,
      running: sandboxOrchestrator.getRunningSubmissions().length,
    },
    telemetry: {
      activeSessions: telemetryPipeline.getActiveSessions().length,
    },
    fleets: {
      active: loadGenerator.getActiveFleets().length,
    },
    leaderboard: {
      entries: scoringEngine.getLeaderboard().length,
    },
  });
});

// ─── Benchmark History ───────────────────────────────────────────

router.get('/benchmarks/history', (req, res) => {
  const { contestantId, language, sortBy, order, limit } = req.query;
  const runs = benchmarkStore.getAllRuns({
    contestantId,
    language,
    sortBy,
    order,
    limit: limit ? parseInt(limit) : undefined,
  });
  res.json({ runs, stats: benchmarkStore.getStats() });
});

router.get('/benchmarks/compare', (req, res) => {
  const { a, b } = req.query;
  if (!a || !b) return res.status(400).json({ error: 'Provide query params: a and b (benchmark IDs)' });
  const comparison = benchmarkStore.compareRuns(a, b);
  if (!comparison) return res.status(404).json({ error: 'One or both benchmark runs not found' });
  res.json({ comparison });
});

// ─── Performance Reports ─────────────────────────────────────────

router.get('/benchmarks/:id/report', (req, res) => {
  const run = benchmarkStore.getRun(req.params.id);
  if (!run) return res.status(404).json({ error: 'Benchmark run not found' });
  const report = reportGenerator.generateReport(run);
  res.json({ report });
});

router.get('/benchmarks/:id/report/export', (req, res) => {
  const run = benchmarkStore.getRun(req.params.id);
  if (!run) return res.status(404).json({ error: 'Benchmark run not found' });
  const report = reportGenerator.generateReport(run);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="quantarena-report-${req.params.id.slice(0, 8)}.json"`);
  res.json(report);
});

// ─── Protocol Information ────────────────────────────────────────

router.get('/protocols', (req, res) => {
  res.json({
    supported: [
      { name: 'REST', version: 'HTTP/1.1', description: 'Standard REST API for order submission', status: 'active' },
      { name: 'WebSocket', version: 'RFC 6455', description: 'Bidirectional streaming for real-time order flow', status: 'active' },
      { name: 'FIX', version: '4.4', description: PROTOCOL_INFO.description, status: 'active', messages: fixAdapter.getSupportedMessages() },
      { name: 'gRPC', version: 'proto3', description: 'High-performance RPC with protobuf serialization', status: 'planned' },
    ],
    stats: fixAdapter.getStats(),
  });
});

export default router;
