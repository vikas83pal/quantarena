/**
 * FixProtocolAdapter — FIX 4.4 Protocol Message Generator/Parser.
 *
 * Implements tag-value pair encoding for core trading messages:
 *   - NewOrderSingle (35=D)
 *   - OrderCancelRequest (35=F)
 *   - ExecutionReport (35=8)
 *   - Heartbeat (35=0)
 *
 * FIX messages use SOH (\x01) as field delimiter.
 * Each field is a tag=value pair.
 */
import { v4 as uuidv4 } from 'uuid';
import logger from '../utils/Logger.js';

const SOH = '\x01'; // Standard FIX delimiter
const FIX_VERSION = 'FIX.4.4';

// FIX Tag Definitions
const TAGS = {
  BeginString: 8,
  BodyLength: 9,
  MsgType: 35,
  SenderCompID: 49,
  TargetCompID: 56,
  MsgSeqNum: 34,
  SendingTime: 52,
  CheckSum: 10,
  ClOrdID: 11,
  OrderID: 37,
  ExecID: 17,
  ExecType: 150,
  OrdStatus: 39,
  Symbol: 55,
  Side: 54,
  OrderQty: 38,
  OrdType: 40,
  Price: 44,
  TimeInForce: 59,
  TransactTime: 60,
  LeavesQty: 151,
  CumQty: 14,
  AvgPx: 6,
  Text: 58,
  OrigClOrdID: 41,
  LastQty: 32,
  LastPx: 31,
};

const SIDE = { BUY: '1', SELL: '2' };
const ORD_TYPE = { MARKET: '1', LIMIT: '2' };
const EXEC_TYPE = { NEW: '0', PARTIAL_FILL: '1', FILL: '2', CANCELED: '4', REJECTED: '8' };
const ORD_STATUS = { NEW: '0', PARTIAL: '1', FILLED: '2', CANCELED: '4', REJECTED: '8' };
const TIME_IN_FORCE = { DAY: '0', GTC: '1', IOC: '3', FOK: '4' };

export class FixProtocolAdapter {
  constructor(senderCompId = 'QUANTARENA', targetCompId = 'EXCHANGE') {
    this.senderCompId = senderCompId;
    this.targetCompId = targetCompId;
    this.seqNum = 1;
    this.messagesGenerated = 0;
    this.messagesParsed = 0;
  }

  _formatTimestamp(date = new Date()) {
    return date.toISOString().replace(/[-:T]/g, '').replace(/\.\d{3}Z/, '');
  }

  _calculateChecksum(msg) {
    let sum = 0;
    for (let i = 0; i < msg.length; i++) sum += msg.charCodeAt(i);
    return String(sum % 256).padStart(3, '0');
  }

  _buildMessage(msgType, fields) {
    const header = [
      `${TAGS.MsgType}=${msgType}`,
      `${TAGS.SenderCompID}=${this.senderCompId}`,
      `${TAGS.TargetCompID}=${this.targetCompId}`,
      `${TAGS.MsgSeqNum}=${this.seqNum++}`,
      `${TAGS.SendingTime}=${this._formatTimestamp()}`,
    ];

    const body = header.concat(fields).join(SOH) + SOH;
    const beginStr = `${TAGS.BeginString}=${FIX_VERSION}${SOH}`;
    const bodyLen = `${TAGS.BodyLength}=${body.length}${SOH}`;
    const msgWithoutChecksum = beginStr + bodyLen + body;
    const checksum = this._calculateChecksum(msgWithoutChecksum);
    const fullMsg = msgWithoutChecksum + `${TAGS.CheckSum}=${checksum}${SOH}`;

    this.messagesGenerated++;
    return fullMsg;
  }

  /**
   * Generate a NewOrderSingle (35=D) message.
   */
  newOrderSingle({ clOrdId, symbol = 'AAPL', side, orderType, quantity, price, timeInForce = 'DAY' }) {
    const fields = [
      `${TAGS.ClOrdID}=${clOrdId || uuidv4()}`,
      `${TAGS.Symbol}=${symbol}`,
      `${TAGS.Side}=${SIDE[side] || SIDE.BUY}`,
      `${TAGS.OrdType}=${ORD_TYPE[orderType] || ORD_TYPE.LIMIT}`,
      `${TAGS.OrderQty}=${quantity}`,
      `${TAGS.TransactTime}=${this._formatTimestamp()}`,
      `${TAGS.TimeInForce}=${TIME_IN_FORCE[timeInForce] || TIME_IN_FORCE.DAY}`,
    ];
    if (price && orderType !== 'MARKET') fields.push(`${TAGS.Price}=${price}`);
    return this._buildMessage('D', fields);
  }

  /**
   * Generate an OrderCancelRequest (35=F) message.
   */
  orderCancelRequest({ origClOrdId, clOrdId, symbol = 'AAPL', side, quantity }) {
    return this._buildMessage('F', [
      `${TAGS.OrigClOrdID}=${origClOrdId}`,
      `${TAGS.ClOrdID}=${clOrdId || uuidv4()}`,
      `${TAGS.Symbol}=${symbol}`,
      `${TAGS.Side}=${SIDE[side] || SIDE.BUY}`,
      `${TAGS.OrderQty}=${quantity}`,
      `${TAGS.TransactTime}=${this._formatTimestamp()}`,
    ]);
  }

  /**
   * Generate an ExecutionReport (35=8) message.
   */
  executionReport({ orderId, clOrdId, execType, ordStatus, symbol = 'AAPL', side, quantity, price, lastQty, lastPx, leavesQty, cumQty, avgPx }) {
    return this._buildMessage('8', [
      `${TAGS.OrderID}=${orderId || uuidv4()}`,
      `${TAGS.ClOrdID}=${clOrdId}`,
      `${TAGS.ExecID}=${uuidv4()}`,
      `${TAGS.ExecType}=${EXEC_TYPE[execType] || EXEC_TYPE.NEW}`,
      `${TAGS.OrdStatus}=${ORD_STATUS[ordStatus] || ORD_STATUS.NEW}`,
      `${TAGS.Symbol}=${symbol}`,
      `${TAGS.Side}=${SIDE[side] || SIDE.BUY}`,
      `${TAGS.OrderQty}=${quantity}`,
      `${TAGS.Price}=${price || 0}`,
      `${TAGS.LastQty}=${lastQty || 0}`,
      `${TAGS.LastPx}=${lastPx || 0}`,
      `${TAGS.LeavesQty}=${leavesQty || 0}`,
      `${TAGS.CumQty}=${cumQty || 0}`,
      `${TAGS.AvgPx}=${avgPx || 0}`,
      `${TAGS.TransactTime}=${this._formatTimestamp()}`,
    ]);
  }

  /**
   * Generate a Heartbeat (35=0) message.
   */
  heartbeat() {
    return this._buildMessage('0', []);
  }

  /**
   * Parse a FIX message string into a structured object.
   */
  parse(fixMessage) {
    this.messagesParsed++;
    const fields = fixMessage.split(SOH).filter(f => f.length > 0);
    const parsed = {};
    const tagNames = Object.fromEntries(Object.entries(TAGS).map(([k, v]) => [String(v), k]));

    for (const field of fields) {
      const eqIdx = field.indexOf('=');
      if (eqIdx === -1) continue;
      const tag = field.substring(0, eqIdx);
      const value = field.substring(eqIdx + 1);
      const name = tagNames[tag] || `Tag${tag}`;
      parsed[name] = value;
    }

    return parsed;
  }

  /**
   * Convert an internal order object to a FIX NewOrderSingle.
   */
  orderToFix(order) {
    if (order.type === 'CANCEL') {
      return this.orderCancelRequest({
        origClOrdId: order.cancelOrderId || order.id,
        clOrdId: order.id,
        side: order.side,
        quantity: order.quantity || 0,
      });
    }
    return this.newOrderSingle({
      clOrdId: order.id,
      side: order.side,
      orderType: order.type === 'MARKET' ? 'MARKET' : 'LIMIT',
      quantity: order.quantity,
      price: order.price,
    });
  }

  getStats() {
    return {
      protocol: 'FIX.4.4',
      messagesGenerated: this.messagesGenerated,
      messagesParsed: this.messagesParsed,
      currentSeqNum: this.seqNum,
    };
  }

  getSupportedMessages() {
    return [
      { msgType: 'D', name: 'NewOrderSingle', description: 'Submit a new order' },
      { msgType: 'F', name: 'OrderCancelRequest', description: 'Cancel an existing order' },
      { msgType: '8', name: 'ExecutionReport', description: 'Order execution status' },
      { msgType: '0', name: 'Heartbeat', description: 'Connection keepalive' },
    ];
  }
}

export const PROTOCOL_INFO = {
  name: 'FIX',
  version: '4.4',
  description: 'Financial Information eXchange protocol — industry standard for electronic trading',
  tags: TAGS,
  sides: SIDE,
  orderTypes: ORD_TYPE,
  execTypes: EXEC_TYPE,
};

export default new FixProtocolAdapter();
