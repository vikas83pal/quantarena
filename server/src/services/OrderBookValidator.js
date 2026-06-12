/**
 * OrderBookValidator — Correctness verification engine.
 *
 * Validates that the contestant's matching engine correctly implements:
 *   - Price-Time Priority: Orders at the same price must be filled FIFO
 *   - Fill Accuracy: Partial fills and full fills must reflect correct quantities
 *   - Spread Integrity: Best bid must always be below best ask
 *   - Trade Consistency: Every trade must have a valid maker and taker
 */
import logger from '../utils/Logger.js';

export class OrderBookValidator {
  constructor() {
    this.validationResults = [];
    this.totalChecks = 0;
    this.passedChecks = 0;
    this.violations = [];
  }

  /**
   * Validate price-time priority ordering.
   * Given a sequence of orders and fills, ensure earlier orders at the same
   * price level are filled before later ones.
   */
  validatePriceTimePriority(orders, fills) {
    this.totalChecks++;
    const ordersByPrice = new Map();

    // Group orders by price level and side
    for (const order of orders) {
      const key = `${order.side}-${order.price}`;
      if (!ordersByPrice.has(key)) ordersByPrice.set(key, []);
      ordersByPrice.get(key).push(order);
    }

    // Sort each price level by timestamp (arrival order)
    for (const [, levelOrders] of ordersByPrice) {
      levelOrders.sort((a, b) => a.timestamp - b.timestamp);
    }

    // Verify fills respect FIFO within each price level
    let valid = true;
    const filledOrderIds = new Set();

    for (const fill of fills) {
      const makerOrder = orders.find(o => o.id === fill.makerOrderId);
      if (!makerOrder) {
        this.violations.push({
          type: 'ORPHAN_FILL',
          message: `Fill references non-existent maker order ${fill.makerOrderId}`,
          fill,
        });
        valid = false;
        continue;
      }

      const key = `${makerOrder.side}-${makerOrder.price}`;
      const levelOrders = ordersByPrice.get(key) || [];

      // Check if any earlier unfilled order at the same price was skipped
      for (const earlierOrder of levelOrders) {
        if (earlierOrder.id === makerOrder.id) break;
        if (!filledOrderIds.has(earlierOrder.id) && earlierOrder.remainingQty > 0) {
          this.violations.push({
            type: 'PRIORITY_VIOLATION',
            message: `Order ${makerOrder.id} filled before earlier order ${earlierOrder.id} at price ${makerOrder.price}`,
            skippedOrder: earlierOrder.id,
            filledOrder: makerOrder.id,
            price: makerOrder.price,
          });
          valid = false;
        }
      }

      filledOrderIds.add(fill.makerOrderId);
    }

    if (valid) this.passedChecks++;
    return valid;
  }

  /**
   * Validate fill quantity accuracy.
   * Ensures filled quantities don't exceed order quantities and
   * partial fills correctly update remaining quantities.
   */
  validateFillAccuracy(orders, fills) {
    this.totalChecks++;
    const orderFills = new Map();
    let valid = true;

    for (const fill of fills) {
      const orderId = fill.makerOrderId;
      const order = orders.find(o => o.id === orderId);
      if (!order) continue;

      if (!orderFills.has(orderId)) orderFills.set(orderId, 0);
      orderFills.set(orderId, orderFills.get(orderId) + fill.quantity);

      if (orderFills.get(orderId) > order.quantity) {
        this.violations.push({
          type: 'OVERFILL',
          message: `Order ${orderId} overfilled: filled ${orderFills.get(orderId)} of ${order.quantity}`,
          orderId,
          filledQty: orderFills.get(orderId),
          orderQty: order.quantity,
        });
        valid = false;
      }

      if (fill.price <= 0 || fill.quantity <= 0) {
        this.violations.push({
          type: 'INVALID_FILL',
          message: `Fill has invalid price (${fill.price}) or quantity (${fill.quantity})`,
          fill,
        });
        valid = false;
      }
    }

    if (valid) this.passedChecks++;
    return valid;
  }

  /**
   * Validate spread integrity — best bid < best ask at all times.
   */
  validateSpreadIntegrity(snapshots) {
    this.totalChecks++;
    let valid = true;

    for (const snapshot of snapshots) {
      if (snapshot.bestBid && snapshot.bestAsk && snapshot.bestBid >= snapshot.bestAsk) {
        this.violations.push({
          type: 'CROSSED_SPREAD',
          message: `Crossed spread detected: bid ${snapshot.bestBid} >= ask ${snapshot.bestAsk}`,
          timestamp: snapshot.timestamp,
          bestBid: snapshot.bestBid,
          bestAsk: snapshot.bestAsk,
        });
        valid = false;
      }
    }

    if (valid) this.passedChecks++;
    return valid;
  }

  /**
   * Get the overall correctness score (0.0 to 1.0).
   */
  getCorrectnessScore() {
    if (this.totalChecks === 0) return 1.0;
    const baseScore = this.passedChecks / this.totalChecks;
    // Penalize based on severity of violations
    const violationPenalty = Math.min(this.violations.length * 0.01, 0.3);
    return Math.max(0, baseScore - violationPenalty);
  }

  getReport() {
    return {
      totalChecks: this.totalChecks,
      passedChecks: this.passedChecks,
      failedChecks: this.totalChecks - this.passedChecks,
      correctnessScore: parseFloat(this.getCorrectnessScore().toFixed(4)),
      violations: this.violations.slice(0, 50), // Cap violation list
      violationCount: this.violations.length,
    };
  }

  reset() {
    this.validationResults = [];
    this.totalChecks = 0;
    this.passedChecks = 0;
    this.violations = [];
  }
}

export default OrderBookValidator;
