/**
 * WebSocket Stream Handler — Real-time telemetry broadcasting.
 *
 * Manages WebSocket connections for live metric streaming:
 *   - Clients subscribe to specific benchmark sessions or leaderboard updates
 *   - Broadcasts aggregated telemetry at configured intervals
 *   - Handles backpressure via message buffering and client health checks
 */
import { WebSocketServer } from 'ws';
import telemetryPipeline from '../services/TelemetryPipeline.js';
import scoringEngine from '../services/ScoringEngine.js';
import loadGenerator from '../services/LoadGenerator.js';
import logger from '../utils/Logger.js';

export function initWebSocket(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });
  const clients = new Set();

  wss.on('connection', (ws, req) => {
    const clientId = `ws-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const client = {
      id: clientId,
      ws,
      subscriptions: new Set(['leaderboard']), // Default subscription
      alive: true,
    };
    clients.add(client);
    logger.info({ clientId }, 'WebSocket client connected');

    // Send initial state
    ws.send(JSON.stringify({
      type: 'CONNECTED',
      clientId,
      leaderboard: scoringEngine.getLeaderboard(),
      activeFleets: loadGenerator.getActiveFleets(),
    }));

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data);
        handleClientMessage(client, msg);
      } catch (err) {
        ws.send(JSON.stringify({ type: 'ERROR', message: 'Invalid JSON' }));
      }
    });

    ws.on('pong', () => { client.alive = true; });

    ws.on('close', () => {
      clients.delete(client);
      logger.info({ clientId }, 'WebSocket client disconnected');
    });

    ws.on('error', (err) => {
      logger.error({ clientId, err: err.message }, 'WebSocket error');
      clients.delete(client);
    });
  });

  function handleClientMessage(client, msg) {
    switch (msg.type) {
      case 'SUBSCRIBE':
        if (msg.channel) {
          client.subscriptions.add(msg.channel);
          client.ws.send(JSON.stringify({
            type: 'SUBSCRIBED',
            channel: msg.channel,
          }));
        }
        break;

      case 'UNSUBSCRIBE':
        client.subscriptions.delete(msg.channel);
        break;

      case 'GET_METRICS':
        if (msg.benchmarkId) {
          const metrics = telemetryPipeline.getMetrics(msg.benchmarkId);
          if (metrics) {
            client.ws.send(JSON.stringify({ type: 'METRICS', data: metrics }));
          }
        }
        break;

      case 'GET_LEADERBOARD':
        client.ws.send(JSON.stringify({
          type: 'LEADERBOARD',
          data: scoringEngine.getLeaderboard(),
        }));
        break;
    }
  }

  // Broadcast telemetry metrics to subscribed clients
  telemetryPipeline.on('metrics', (metrics) => {
    const payload = JSON.stringify({ type: 'METRICS', data: metrics });
    for (const client of clients) {
      if (client.subscriptions.has(metrics.benchmarkId) || client.subscriptions.has('all')) {
        if (client.ws.readyState === 1) {
          client.ws.send(payload);
        }
      }
    }
  });

  // Broadcast leaderboard updates
  const broadcastLeaderboard = () => {
    const payload = JSON.stringify({
      type: 'LEADERBOARD',
      data: scoringEngine.getLeaderboard(),
    });
    for (const client of clients) {
      if (client.subscriptions.has('leaderboard') && client.ws.readyState === 1) {
        client.ws.send(payload);
      }
    }
  };

  // Broadcast fleet status changes
  loadGenerator.on('fleet:spawned', (data) => broadcast('FLEET_SPAWNED', data));
  loadGenerator.on('fleet:ramping', (data) => broadcast('FLEET_RAMPING', data));
  loadGenerator.on('fleet:sustained', (data) => broadcast('FLEET_SUSTAINED', data));
  loadGenerator.on('fleet:stopped', (data) => {
    broadcast('FLEET_STOPPED', data);
    broadcastLeaderboard();
  });

  function broadcast(type, data) {
    const payload = JSON.stringify({ type, data });
    for (const client of clients) {
      if (client.ws.readyState === 1) {
        client.ws.send(payload);
      }
    }
  }

  // Periodic health check (ping/pong)
  setInterval(() => {
    for (const client of clients) {
      if (!client.alive) {
        client.ws.terminate();
        clients.delete(client);
        return;
      }
      client.alive = false;
      client.ws.ping();
    }
  }, 30000);

  // Periodic leaderboard broadcast
  setInterval(broadcastLeaderboard, 2000);

  logger.info('WebSocket server initialized on /ws');
  return wss;
}
