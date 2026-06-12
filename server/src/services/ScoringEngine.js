/**
 * ScoringEngine — Composite scoring algorithm for ranking submissions.
 *
 * Computes a weighted composite score from three dimensions:
 *   1. Latency Score (35%): Inversely proportional to p99 latency
 *   2. Throughput Score (35%): Proportional to peak sustained TPS
 *   3. Correctness Score (30%): Order book validation accuracy
 *
 * Uses min-max normalization relative to theoretical maximums,
 * with exponential decay for latency to reward sub-millisecond performance.
 */
import config from '../config.js';
import logger from '../utils/Logger.js';

// In-memory leaderboard
const leaderboard = new Map();

export class ScoringEngine {
  constructor() {
    this.weights = config.scoring.weights;
    this.normalization = config.scoring.normalization;
  }

  /**
   * Calculate composite score for a completed benchmark.
   *
   * @param {Object} telemetryMetrics - Output from TelemetryPipeline.getMetrics()
   * @param {Object} validationReport - Output from OrderBookValidator.getReport()
   * @returns {Object} Scored result with breakdown
   */
  calculateScore(telemetryMetrics, validationReport) {
    const latencyScore = this._scoreLatency(telemetryMetrics.latency);
    const throughputScore = this._scoreThroughput(telemetryMetrics.throughput);
    const correctnessScore = validationReport.correctnessScore;

    const composite = (
      this.weights.latency * latencyScore +
      this.weights.throughput * throughputScore +
      this.weights.correctness * correctnessScore
    );

    const result = {
      compositeScore: parseFloat((composite * 1000).toFixed(1)), // Scale to 0-1000
      breakdown: {
        latency: {
          score: parseFloat(latencyScore.toFixed(4)),
          weight: this.weights.latency,
          weighted: parseFloat((this.weights.latency * latencyScore * 1000).toFixed(1)),
          p99Ms: telemetryMetrics.latency.p99,
          p50Ms: telemetryMetrics.latency.p50,
        },
        throughput: {
          score: parseFloat(throughputScore.toFixed(4)),
          weight: this.weights.throughput,
          weighted: parseFloat((this.weights.throughput * throughputScore * 1000).toFixed(1)),
          peakTps: telemetryMetrics.throughput.peakTps,
        },
        correctness: {
          score: parseFloat(correctnessScore.toFixed(4)),
          weight: this.weights.correctness,
          weighted: parseFloat((this.weights.correctness * correctnessScore * 1000).toFixed(1)),
          passedChecks: validationReport.passedChecks,
          totalChecks: validationReport.totalChecks,
          violations: validationReport.violationCount,
        },
      },
      timestamp: Date.now(),
    };

    return result;
  }

  /**
   * Latency scoring: exponential decay function.
   * Sub-1ms = near-perfect score; >100ms = near-zero.
   *
   * f(x) = e^(-x / τ), where τ = maxLatencyMs / 3
   */
  _scoreLatency(latencyMetrics) {
    const p99 = latencyMetrics.p99;
    if (p99 <= 0) return 1.0;
    const tau = this.normalization.maxLatencyMs / 3;
    return Math.exp(-p99 / tau);
  }

  /**
   * Throughput scoring: logarithmic scaling.
   * Rewards high TPS with diminishing returns to prevent gaming.
   *
   * f(x) = log(1 + x) / log(1 + maxTps)
   */
  _scoreThroughput(throughputMetrics) {
    const tps = throughputMetrics.peakTps;
    if (tps <= 0) return 0;
    return Math.log(1 + tps) / Math.log(1 + this.normalization.maxTps);
  }

  /**
   * Update leaderboard with a new score.
   */
  updateLeaderboard(submissionId, contestantId, contestantName, scoreResult) {
    const entry = {
      submissionId,
      contestantId,
      contestantName,
      ...scoreResult,
      rank: 0, // Calculated after sorting
      updatedAt: Date.now(),
    };

    // Keep best score per contestant
    const existing = leaderboard.get(contestantId);
    if (!existing || scoreResult.compositeScore > existing.compositeScore) {
      leaderboard.set(contestantId, entry);
    }

    // Recalculate ranks
    const sorted = Array.from(leaderboard.values())
      .sort((a, b) => b.compositeScore - a.compositeScore);
    sorted.forEach((e, i) => { e.rank = i + 1; });

    logger.info({
      contestantId,
      score: scoreResult.compositeScore,
      rank: entry.rank,
    }, 'Leaderboard updated');

    return this.getLeaderboard();
  }

  /**
   * Get ranked leaderboard.
   */
  getLeaderboard() {
    return Array.from(leaderboard.values())
      .sort((a, b) => b.compositeScore - a.compositeScore)
      .map((entry, index) => ({ ...entry, rank: index + 1 }));
  }

  getContestantScore(contestantId) {
    return leaderboard.get(contestantId) || null;
  }
}

export default new ScoringEngine();
