import { EventEmitter } from 'events';
import logger from '../utils/Logger.js';

class BenchmarkStore extends EventEmitter {
  constructor() {
    super();
    this.runs = new Map(); // benchmarkId → run record
  }

  /**
   * Save a completed benchmark run.
   * @param {Object} run - { benchmarkId, submissionId, contestantId, contestantName, language, scoreResult, telemetrySnapshot, validationReport, duration, botCount, protocol, startedAt, completedAt }
   */
  saveRun(run) {
    const record = {
      ...run,
      id: run.benchmarkId,
      completedAt: run.completedAt || Date.now(),
      status: 'completed',
    };
    this.runs.set(run.benchmarkId, record);
    this.emit('run:saved', record);
    logger.info({ benchmarkId: run.benchmarkId, contestantName: run.contestantName }, 'Benchmark run saved');
    return record;
  }

  getRun(benchmarkId) {
    return this.runs.get(benchmarkId) || null;
  }

  /**
   * Get all runs, optionally filtered and sorted.
   * @param {Object} options - { contestantId, language, sortBy, order, limit }
   */
  getAllRuns({ contestantId, language, sortBy = 'completedAt', order = 'desc', limit = 50 } = {}) {
    let runs = Array.from(this.runs.values());
    if (contestantId) runs = runs.filter(r => r.contestantId === contestantId);
    if (language) runs = runs.filter(r => r.language === language);
    runs.sort((a, b) => {
      const aVal = sortBy === 'score' ? (a.scoreResult?.compositeScore || 0) : (a[sortBy] || 0);
      const bVal = sortBy === 'score' ? (b.scoreResult?.compositeScore || 0) : (b[sortBy] || 0);
      return order === 'desc' ? bVal - aVal : aVal - bVal;
    });
    return runs.slice(0, limit);
  }

  /**
   * Compare two benchmark runs side-by-side.
   */
  compareRuns(benchmarkIdA, benchmarkIdB) {
    const a = this.runs.get(benchmarkIdA);
    const b = this.runs.get(benchmarkIdB);
    if (!a || !b) return null;

    const diff = (valA, valB) => {
      if (valA === 0 && valB === 0) return { a: valA, b: valB, delta: 0, pctChange: 0 };
      const delta = valB - valA;
      const pctChange = valA !== 0 ? ((delta / Math.abs(valA)) * 100) : 0;
      return { a: valA, b: valB, delta: parseFloat(delta.toFixed(3)), pctChange: parseFloat(pctChange.toFixed(2)) };
    };

    return {
      runA: { id: a.id, contestantName: a.contestantName, completedAt: a.completedAt },
      runB: { id: b.id, contestantName: b.contestantName, completedAt: b.completedAt },
      comparison: {
        compositeScore: diff(a.scoreResult?.compositeScore || 0, b.scoreResult?.compositeScore || 0),
        p99Latency: diff(
          a.telemetrySnapshot?.latency?.p99 || 0,
          b.telemetrySnapshot?.latency?.p99 || 0
        ),
        peakTps: diff(
          a.telemetrySnapshot?.throughput?.peakTps || 0,
          b.telemetrySnapshot?.throughput?.peakTps || 0
        ),
        correctness: diff(
          a.validationReport?.correctnessScore || 0,
          b.validationReport?.correctnessScore || 0
        ),
        totalOrders: diff(
          a.telemetrySnapshot?.orders?.sent || 0,
          b.telemetrySnapshot?.orders?.sent || 0
        ),
        errorRate: diff(
          a.telemetrySnapshot?.errors?.rate || 0,
          b.telemetrySnapshot?.errors?.rate || 0
        ),
      },
    };
  }

  getStats() {
    const runs = Array.from(this.runs.values());
    if (runs.length === 0) return { totalRuns: 0 };
    const scores = runs.map(r => r.scoreResult?.compositeScore || 0);
    return {
      totalRuns: runs.length,
      avgScore: parseFloat((scores.reduce((s, v) => s + v, 0) / scores.length).toFixed(1)),
      bestScore: Math.max(...scores),
      uniqueContestants: new Set(runs.map(r => r.contestantId)).size,
    };
  }
}

export default new BenchmarkStore();
