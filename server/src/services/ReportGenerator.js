/**
 * ReportGenerator — Comprehensive benchmark performance report generator.
 *
 * Produces detailed reports including:
 *   - Score breakdown with weighted contributions
 *   - Latency percentile analysis
 *   - Throughput timeline
 *   - Validation results and violations
 *   - Bot fleet composition
 *   - System resource utilization metrics
 */
import logger from '../utils/Logger.js';

export class ReportGenerator {
  /**
   * Generate a comprehensive performance report.
   * @param {Object} params - { benchmarkId, contestantName, scoreResult, telemetrySnapshot, validationReport, fleetConfig, duration }
   * @returns {Object} Structured performance report
   */
  generateReport({
    benchmarkId,
    contestantName,
    language,
    scoreResult,
    telemetrySnapshot,
    validationReport,
    fleetConfig,
    duration,
    startedAt,
    completedAt,
  }) {
    const report = {
      meta: {
        reportId: `RPT-${benchmarkId?.slice(0, 8) || 'unknown'}`,
        platform: 'QuantArena v1.0.0',
        generatedAt: new Date().toISOString(),
        benchmarkId,
        contestantName: contestantName || 'Anonymous',
        language: language || 'unknown',
        duration: duration || 0,
        startedAt,
        completedAt: completedAt || Date.now(),
      },

      score: this._buildScoreSection(scoreResult),
      latency: this._buildLatencySection(telemetrySnapshot?.latency),
      throughput: this._buildThroughputSection(telemetrySnapshot?.throughput),
      orders: this._buildOrdersSection(telemetrySnapshot?.orders, telemetrySnapshot?.errors),
      correctness: this._buildCorrectnessSection(validationReport),
      fleet: this._buildFleetSection(fleetConfig),
      timeline: telemetrySnapshot?.timeSeries || [],

      summary: this._buildSummary(scoreResult, telemetrySnapshot, validationReport),
    };

    logger.info({ benchmarkId, reportId: report.meta.reportId }, 'Performance report generated');
    return report;
  }

  _buildScoreSection(scoreResult) {
    if (!scoreResult) return { compositeScore: 0, breakdown: {}, grade: 'N/A' };
    return {
      compositeScore: scoreResult.compositeScore || 0,
      maxPossible: 1000,
      percentile: this._scoreToPercentile(scoreResult.compositeScore),
      grade: this._scoreToGrade(scoreResult.compositeScore),
      breakdown: scoreResult.breakdown || {},
    };
  }

  _buildLatencySection(latency) {
    if (!latency) return null;
    return {
      percentiles: {
        p50: latency.p50 || 0,
        p90: latency.p90 || 0,
        p99: latency.p99 || 0,
        p999: latency.p999 || 0,
      },
      mean: latency.mean || 0,
      min: latency.min || 0,
      max: latency.max || 0,
      sampleCount: latency.count || 0,
      assessment: this._assessLatency(latency.p99),
    };
  }

  _buildThroughputSection(throughput) {
    if (!throughput) return null;
    return {
      peakTps: throughput.peakTps || 0,
      avgTps: throughput.currentTps || 0,
      totalRequests: throughput.totalRequests || 0,
      assessment: this._assessThroughput(throughput.peakTps),
    };
  }

  _buildOrdersSection(orders, errors) {
    if (!orders) return null;
    const total = orders.sent || 1;
    return {
      total: orders.sent || 0,
      acknowledged: orders.acknowledged || 0,
      filled: orders.filled || 0,
      rejected: orders.rejected || 0,
      cancelled: orders.cancelled || 0,
      fillRate: parseFloat(((orders.filled / total) * 100).toFixed(2)),
      rejectRate: parseFloat(((orders.rejected / total) * 100).toFixed(2)),
      errors: {
        total: errors?.total || 0,
        rate: errors?.rate || 0,
        byType: errors?.byType || {},
      },
    };
  }

  _buildCorrectnessSection(validationReport) {
    if (!validationReport) return null;
    return {
      score: validationReport.correctnessScore || 0,
      totalChecks: validationReport.totalChecks || 0,
      passedChecks: validationReport.passedChecks || 0,
      failedChecks: validationReport.failedChecks || 0,
      violations: (validationReport.violations || []).slice(0, 20),
      violationCount: validationReport.violationCount || 0,
    };
  }

  _buildFleetSection(fleetConfig) {
    if (!fleetConfig) {
      return {
        totalBots: 100,
        distribution: { marketMaker: 0.3, aggressor: 0.2, noise: 0.35, sniper: 0.15 },
        protocols: { REST: 0.6, WebSocket: 0.3, FIX: 0.1 },
      };
    }
    return {
      totalBots: fleetConfig.botCount || 100,
      distribution: fleetConfig.distribution || {},
      protocols: fleetConfig.protocols || { REST: 1.0 },
    };
  }

  _buildSummary(scoreResult, telemetry, validation) {
    const score = scoreResult?.compositeScore || 0;
    const strengths = [];
    const improvements = [];

    if (scoreResult?.breakdown) {
      const b = scoreResult.breakdown;
      if (b.latency?.score > 0.8) strengths.push('Excellent latency performance — sub-millisecond p99');
      else if (b.latency?.score < 0.4) improvements.push('Latency needs improvement — p99 exceeds 30ms');

      if (b.throughput?.score > 0.7) strengths.push('Strong throughput — handles high order volume efficiently');
      else if (b.throughput?.score < 0.3) improvements.push('Throughput bottleneck — consider async processing or batching');

      if (b.correctness?.score > 0.95) strengths.push('Near-perfect correctness — excellent matching engine implementation');
      else if (b.correctness?.score < 0.8) improvements.push('Correctness issues detected — review price-time priority and fill logic');
    }

    if (telemetry?.errors?.rate > 5) improvements.push('High error rate — investigate error handling and edge cases');
    if (validation?.violationCount > 0) improvements.push(`${validation.violationCount} validation violations found`);

    return {
      overallGrade: this._scoreToGrade(score),
      strengths,
      improvements,
      recommendation: score > 700 ? 'Production-ready with minor optimizations' :
        score > 500 ? 'Solid foundation — focus on performance tuning' :
        score > 300 ? 'Functional but needs significant optimization' :
        'Early stage — review core matching engine logic',
    };
  }

  _scoreToGrade(score) {
    if (score >= 900) return 'S';
    if (score >= 800) return 'A+';
    if (score >= 700) return 'A';
    if (score >= 600) return 'B+';
    if (score >= 500) return 'B';
    if (score >= 400) return 'C';
    if (score >= 300) return 'D';
    return 'F';
  }

  _scoreToPercentile(score) {
    return Math.min(99.9, parseFloat((score / 10).toFixed(1)));
  }

  _assessLatency(p99) {
    if (!p99 || p99 <= 1) return { level: 'EXCELLENT', description: 'Sub-millisecond — HFT-grade performance' };
    if (p99 <= 5) return { level: 'GOOD', description: 'Low-latency — suitable for electronic trading' };
    if (p99 <= 20) return { level: 'FAIR', description: 'Moderate latency — acceptable for most use cases' };
    return { level: 'POOR', description: 'High latency — significant optimization needed' };
  }

  _assessThroughput(peakTps) {
    if (!peakTps) return { level: 'N/A', description: 'No data' };
    if (peakTps >= 50000) return { level: 'EXCELLENT', description: 'Exchange-grade throughput capacity' };
    if (peakTps >= 10000) return { level: 'GOOD', description: 'High-throughput — handles peak trading hours' };
    if (peakTps >= 1000) return { level: 'FAIR', description: 'Moderate throughput — may bottleneck under load' };
    return { level: 'POOR', description: 'Low throughput — needs architectural improvements' };
  }
}

export default new ReportGenerator();
