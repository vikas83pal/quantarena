import { useState, useEffect, useRef, useCallback } from 'react';

/**
 * useWebSocket — Real-time WebSocket connection hook.
 * Manages connection lifecycle, automatic reconnection, and message parsing.
 */
export function useWebSocket(url) {
  const [isConnected, setIsConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [fleetStatus, setFleetStatus] = useState(null);
  const wsRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);
  const reconnectAttempts = useRef(0);

  const connect = useCallback(() => {
    try {
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
        reconnectAttempts.current = 0;
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          setLastMessage(msg);

          switch (msg.type) {
            case 'CONNECTED':
              if (msg.leaderboard) setLeaderboard(msg.leaderboard);
              break;
            case 'LEADERBOARD':
              setLeaderboard(msg.data || []);
              break;
            case 'METRICS':
              setMetrics(msg.data);
              break;
            case 'FLEET_SPAWNED':
            case 'FLEET_RAMPING':
            case 'FLEET_SUSTAINED':
            case 'FLEET_STOPPED':
              setFleetStatus(msg);
              break;
          }
        } catch (err) {
          console.error('WebSocket parse error:', err);
        }
      };

      ws.onclose = () => {
        setIsConnected(false);
        // Exponential backoff reconnection
        const delay = Math.min(1000 * Math.pow(2, reconnectAttempts.current), 30000);
        reconnectAttempts.current++;
        reconnectTimeoutRef.current = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch (err) {
      console.error('WebSocket connection failed:', err);
    }
  }, [url]);

  useEffect(() => {
    connect();
    return () => {
      if (wsRef.current) wsRef.current.close();
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
    };
  }, [connect]);

  const send = useCallback((data) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
    }
  }, []);

  const subscribe = useCallback((channel) => {
    send({ type: 'SUBSCRIBE', channel });
  }, [send]);

  return { isConnected, lastMessage, leaderboard, metrics, fleetStatus, send, subscribe };
}

export default useWebSocket;
