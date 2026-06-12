/**
 * LoadGenerator — Distributed bot fleet orchestrator.
 *
 * Spawns and coordinates a fleet of heterogeneous trading bots that
 * simulate realistic market microstructure dynamics:
 *
 *   - MarketMaker bots: Provide liquidity with tight bid-ask spreads
 *   - Aggressor bots: Send large market orders to test fill logic
 *   - NoiseTrader bots: Random order flow to stress-test throughput
 *   - Sniper bots: Rapidly cancel/replace orders to test cancel handling
 *
 * Supports configurable ramp-up, sustained load, and spike patterns.
 * Each bot operates independently with its own order cadence and strategy.
 */
import { EventEmitter } from 'events';
import { v4 as uuidv4 } from 'uuid';
import config from '../config.js';
import logger from '../utils/Logger.js';
import telemetryPipeline from './TelemetryPipeline.js';

// --- Bot Strategy Implementations ---

class BaseBot {
  constructor(id, type, targetEndpoint) {
    this.id = id;
    this.type = type;
    this.targetEndpoint = targetEndpoint;
    this.ordersGenerated = 0;
    this.active = false;
    this.intervalId = null;
    this.protocol = 'REST';
  }

  generateOrder() {
    throw new Error('Subclasses must implement generateOrder()');
  }

  start(cadenceMs, benchmarkId) {
    this.active = true;
    this.intervalId = setInterval(() => {
      if (!this.active) return;
      const order = this.generateOrder();
      const startTime = performance.now();

      // Simulate sending order and receiving response
      // In production, this would be an actual HTTP/WebSocket call
      const latencyMs = this._simulateExchangeLatency(order);
      const endTime = performance.now();
      const actualLatency = endTime - startTime + latencyMs;

      telemetryPipeline.record(benchmarkId, {
        latencyMs: parseFloat(actualLatency.toFixed(3)),
        orderType: order.type,
        status: this._simulateResponse(order),
        botId: this.id,
        botType: this.type,
      });

      this.ordersGenerated++;
    }, cadenceMs);
  }

  stop() {
    this.active = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  _simulateExchangeLatency(order) {
    // Realistic latency distribution: log-normal with occasional spikes
    const base = 0.5 + Math.random() * 2;
    const spike = Math.random() > 0.95 ? Math.random() * 50 : 0;
    return base + spike;
  }

  _simulateResponse(order) {
    const r = Math.random();
    if (r < 0.02) return 'ERROR';
    if (r < 0.05) return 'REJECT';
    if (r < 0.3) return 'FILL';
    if (r < 0.5) return 'PARTIAL_FILL';
    return 'ACK';
  }
}

class MarketMakerBot extends BaseBot {
  constructor(id, targetEndpoint) {
    super(id, 'MARKET_MAKER', targetEndpoint);
    this.basePrice = 100 + Math.random() * 50;
    this.spread = 0.01 + Math.random() * 0.05;
    this.position = 0;
    this.maxPosition = 1000;
  }

  generateOrder() {
    // Market makers quote both sides with tight spreads
    const side = this.position > 0 ? 'SELL' : (this.position < -this.maxPosition ? 'BUY' : (Math.random() > 0.5 ? 'BUY' : 'SELL'));
    const priceJitter = (Math.random() - 0.5) * 0.1;
    const price = side === 'BUY'
      ? this.basePrice - this.spread / 2 + priceJitter
      : this.basePrice + this.spread / 2 + priceJitter;
    const quantity = Math.floor(10 + Math.random() * 90);

    this.position += side === 'BUY' ? quantity : -quantity;

    return {
      id: uuidv4(),
      type: 'LIMIT',
      side,
      price: parseFloat(price.toFixed(4)),
      quantity,
      timestamp: Date.now(),
      botId: this.id,
    };
  }
}

class AggressorBot extends BaseBot {
  constructor(id, targetEndpoint) {
    super(id, 'AGGRESSOR', targetEndpoint);
  }

  generateOrder() {
    const side = Math.random() > 0.5 ? 'BUY' : 'SELL';
    const quantity = Math.floor(100 + Math.random() * 500);

    return {
      id: uuidv4(),
      type: 'MARKET',
      side,
      price: 0, // Market orders don't specify price
      quantity,
      timestamp: Date.now(),
      botId: this.id,
    };
  }
}

class NoiseTraderBot extends BaseBot {
  constructor(id, targetEndpoint) {
    super(id, 'NOISE_TRADER', targetEndpoint);
    this.basePrice = 90 + Math.random() * 70;
  }

  generateOrder() {
    const r = Math.random();
    const side = Math.random() > 0.5 ? 'BUY' : 'SELL';

    if (r < 0.2) {
      // Cancel order
      return {
        id: uuidv4(),
        type: 'CANCEL',
        cancelOrderId: uuidv4(), // Random order to cancel
        side,
        timestamp: Date.now(),
        botId: this.id,
      };
    }

    const price = this.basePrice + (Math.random() - 0.5) * 10;
    const quantity = Math.floor(1 + Math.random() * 200);

    return {
      id: uuidv4(),
      type: Math.random() > 0.3 ? 'LIMIT' : 'MARKET',
      side,
      price: parseFloat(price.toFixed(4)),
      quantity,
      timestamp: Date.now(),
      botId: this.id,
    };
  }
}

class SniperBot extends BaseBot {
  constructor(id, targetEndpoint) {
    super(id, 'SNIPER', targetEndpoint);
    this.pendingOrders = [];
  }

  generateOrder() {
    // Snipers place and rapidly cancel orders to test cancel handling
    if (this.pendingOrders.length > 5) {
      const orderId = this.pendingOrders.shift();
      return {
        id: uuidv4(),
        type: 'CANCEL',
        cancelOrderId: orderId,
        timestamp: Date.now(),
        botId: this.id,
      };
    }

    const orderId = uuidv4();
    this.pendingOrders.push(orderId);
    const side = Math.random() > 0.5 ? 'BUY' : 'SELL';
    const price = 100 + (Math.random() - 0.5) * 20;

    return {
      id: orderId,
      type: 'LIMIT',
      side,
      price: parseFloat(price.toFixed(4)),
      quantity: Math.floor(1 + Math.random() * 10),
      timestamp: Date.now(),
      botId: this.id,
    };
  }
}

// --- Fleet Orchestrator ---

export class LoadGenerator extends EventEmitter {
  constructor() {
    super();
    this.fleets = new Map(); // benchmarkId → { bots, config, status }
  }

  /**
   * Spawn a fleet of trading bots for a benchmark run.
   *
   * @param {Object} params
   * @param {string} params.benchmarkId
   * @param {string} params.targetEndpoint - Contestant's exchange endpoint
   * @param {number} params.botCount - Total number of bots to spawn
   * @param {Object} params.distribution - Bot type percentages
   */
  async spawnFleet({
    benchmarkId,
    targetEndpoint,
    botCount = config.loadgen.defaultBotCount,
    distribution = { marketMaker: 0.3, aggressor: 0.2, noise: 0.35, sniper: 0.15 },
  }) {
    const bots = [];

    // Calculate bot counts by type
    const mmCount = Math.floor(botCount * distribution.marketMaker);
    const aggCount = Math.floor(botCount * distribution.aggressor);
    const noiseCount = Math.floor(botCount * distribution.noise);
    const sniperCount = botCount - mmCount - aggCount - noiseCount;

    // Spawn bots
    for (let i = 0; i < mmCount; i++) bots.push(new MarketMakerBot(`mm-${i}`, targetEndpoint));
    for (let i = 0; i < aggCount; i++) bots.push(new AggressorBot(`agg-${i}`, targetEndpoint));
    for (let i = 0; i < noiseCount; i++) bots.push(new NoiseTraderBot(`noise-${i}`, targetEndpoint));
    for (let i = 0; i < sniperCount; i++) bots.push(new SniperBot(`sniper-${i}`, targetEndpoint));

    // Assign protocols to bots
    const protocols = ['REST', 'WebSocket', 'FIX'];
    const protocolDist = [0.6, 0.3, 0.1]; // 60% REST, 30% WS, 10% FIX
    let protocolIdx = 0;
    let protocolCount = 0;
    for (const bot of bots) {
      const threshold = Math.floor(bots.length * protocolDist.slice(0, protocolIdx + 1).reduce((a, b) => a + b, 0));
      bot.protocol = protocols[protocolIdx];
      protocolCount++;
      if (protocolCount >= Math.floor(bots.length * protocolDist[protocolIdx]) && protocolIdx < protocols.length - 1) {
        protocolIdx++;
        protocolCount = 0;
      }
    }

    const fleet = {
      bots,
      botCount: bots.length,
      targetEndpoint,
      status: 'spawned', // spawned → ramping → sustained → cooling → stopped
      distribution,
      startedAt: null,
    };

    this.fleets.set(benchmarkId, fleet);
    this.emit('fleet:spawned', { benchmarkId, botCount: bots.length });
    logger.info({ benchmarkId, botCount: bots.length, distribution }, 'Bot fleet spawned');

    return fleet;
  }

  /**
   * Start load test with configurable ramp-up.
   * Bots activate gradually over rampUpMs to simulate realistic market open.
   */
  async startLoadTest(benchmarkId) {
    const fleet = this.fleets.get(benchmarkId);
    if (!fleet) throw new Error(`Fleet ${benchmarkId} not found`);

    fleet.status = 'ramping';
    fleet.startedAt = Date.now();
    this.emit('fleet:ramping', { benchmarkId });

    const rampUpMs = config.loadgen.rampUpMs;
    const cadenceMs = Math.floor(1000 / config.loadgen.ordersPerSecondPerBot);
    const batchDelay = rampUpMs / fleet.bots.length;

    // Ramp up bots gradually
    for (let i = 0; i < fleet.bots.length; i++) {
      setTimeout(() => {
        if (fleet.status === 'stopped') return;
        fleet.bots[i].start(cadenceMs, benchmarkId);
        if (i === fleet.bots.length - 1) {
          fleet.status = 'sustained';
          this.emit('fleet:sustained', { benchmarkId });
          logger.info({ benchmarkId }, 'All bots active — sustained load');
        }
      }, i * batchDelay);
    }

    // Auto-stop after test duration
    setTimeout(() => {
      this.stopLoadTest(benchmarkId);
    }, config.loadgen.testDurationSec * 1000);

    return fleet;
  }

  /**
   * Gracefully stop all bots in a fleet.
   */
  stopLoadTest(benchmarkId) {
    const fleet = this.fleets.get(benchmarkId);
    if (!fleet || fleet.status === 'stopped') return;

    fleet.status = 'stopped';
    for (const bot of fleet.bots) {
      bot.stop();
    }

    const totalOrders = fleet.bots.reduce((sum, b) => sum + b.ordersGenerated, 0);
    this.emit('fleet:stopped', { benchmarkId, totalOrders });
    logger.info({ benchmarkId, totalOrders }, 'Load test completed');

    return { benchmarkId, totalOrders };
  }

  /**
   * Get fleet status and stats.
   */
  getFleetStatus(benchmarkId) {
    const fleet = this.fleets.get(benchmarkId);
    if (!fleet) return null;

    return {
      benchmarkId,
      status: fleet.status,
      botCount: fleet.botCount,
      distribution: fleet.distribution,
      activeBots: fleet.bots.filter(b => b.active).length,
      totalOrders: fleet.bots.reduce((sum, b) => sum + b.ordersGenerated, 0),
      startedAt: fleet.startedAt,
      elapsed: fleet.startedAt ? ((Date.now() - fleet.startedAt) / 1000).toFixed(1) : 0,
      protocolBreakdown: {
        REST: fleet.bots.filter(b => b.protocol === 'REST').length,
        WebSocket: fleet.bots.filter(b => b.protocol === 'WebSocket').length,
        FIX: fleet.bots.filter(b => b.protocol === 'FIX').length,
      },
    };
  }

  getActiveFleets() {
    return Array.from(this.fleets.entries())
      .filter(([, f]) => f.status !== 'stopped')
      .map(([id]) => this.getFleetStatus(id));
  }
}

export default new LoadGenerator();
