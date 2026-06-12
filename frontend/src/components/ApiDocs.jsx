import { useState } from 'react';

const API_ENDPOINTS = [
  {
    method: 'GET', path: '/api/health', category: 'System',
    description: 'Health check endpoint returning service status and uptime.',
    response: '{ "status": "operational", "service": "quantarena-gateway", "uptime": 3600, "timestamp": 1718000000 }',
  },
  {
    method: 'POST', path: '/api/submissions', category: 'Submissions',
    description: 'Register a new trading engine submission for benchmarking.',
    body: '{ "contestantId": "user-123", "contestantName": "NanoTrader", "language": "cpp" }',
    response: '{ "submission": { "id": "uuid", "status": "uploaded", "language": "cpp" } }',
  },
  {
    method: 'GET', path: '/api/submissions', category: 'Submissions',
    description: 'List all registered submissions.',
    response: '{ "submissions": [ { "id": "uuid", "contestantId": "user-123", "status": "running" } ] }',
  },
  {
    method: 'POST', path: '/api/benchmarks', category: 'Benchmarks',
    description: 'Start a full benchmark run: deploy sandbox → spawn bot fleet → load test → score.',
    body: '{ "submissionId": "uuid", "botCount": 1000, "contestantName": "NanoTrader" }',
    response: '{ "benchmarkId": "uuid", "status": "started", "wsSubscribePayload": { "type": "SUBSCRIBE", "channel": "uuid" } }',
  },
  {
    method: 'GET', path: '/api/benchmarks/:id/metrics', category: 'Benchmarks',
    description: 'Get real-time telemetry metrics for a running benchmark.',
    response: '{ "metrics": { "latency": { "p99": 2.5 }, "throughput": { "currentTps": 45000 } } }',
  },
  {
    method: 'GET', path: '/api/benchmarks/history', category: 'History',
    description: 'Get benchmark run history with optional filters.',
    response: '{ "runs": [...], "stats": { "totalRuns": 42, "avgScore": 650.3 } }',
  },
  {
    method: 'GET', path: '/api/benchmarks/compare?a=id1&b=id2', category: 'History',
    description: 'Compare two benchmark runs side-by-side with delta analysis.',
    response: '{ "comparison": { "compositeScore": { "a": 720, "b": 685, "delta": -35 } } }',
  },
  {
    method: 'GET', path: '/api/benchmarks/:id/report', category: 'Reports',
    description: 'Generate a detailed performance report for a completed benchmark.',
    response: '{ "report": { "meta": {...}, "score": {...}, "summary": {...} } }',
  },
  {
    method: 'GET', path: '/api/benchmarks/:id/report/export', category: 'Reports',
    description: 'Download the performance report as a JSON file.',
    response: 'File download: quantarena-report-{id}.json',
  },
  {
    method: 'GET', path: '/api/leaderboard', category: 'Leaderboard',
    description: 'Get the ranked leaderboard with composite scores.',
    response: '{ "leaderboard": [ { "rank": 1, "contestantName": "NanoTrader", "compositeScore": 842.5 } ] }',
  },
  {
    method: 'GET', path: '/api/protocols', category: 'Protocols',
    description: 'List supported trading protocols (REST, WebSocket, FIX, gRPC).',
    response: '{ "supported": [ { "name": "FIX", "version": "4.4", "status": "active" } ] }',
  },
  {
    method: 'GET', path: '/api/status', category: 'System',
    description: 'System overview — active submissions, telemetry sessions, and fleets.',
    response: '{ "submissions": { "total": 5, "running": 2 }, "fleets": { "active": 1 } }',
  },
  {
    method: 'WS', path: '/ws', category: 'WebSocket',
    description: 'Real-time WebSocket stream for live metrics, leaderboard updates, and fleet status.',
    body: '{ "type": "SUBSCRIBE", "channel": "benchmark-id" }',
    response: '{ "type": "METRICS", "data": { "latency": {...}, "throughput": {...} } }',
  },
];

export default function ApiDocs() {
  const [expandedIdx, setExpandedIdx] = useState(null);
  const [filter, setFilter] = useState('All');

  const categories = ['All', ...new Set(API_ENDPOINTS.map(e => e.category))];
  const filtered = filter === 'All' ? API_ENDPOINTS : API_ENDPOINTS.filter(e => e.category === filter);

  const methodColor = (m) => {
    switch (m) {
      case 'GET': return 'var(--emerald)';
      case 'POST': return 'var(--cyan)';
      case 'DELETE': return 'var(--red)';
      case 'WS': return 'var(--purple)';
      default: return 'var(--text-secondary)';
    }
  };

  return (
    <div className="animate-in">
      <div className="card" style={{ marginBottom: 'var(--space-5)' }}>
        <div className="card-header">
          <span className="card-title">API Reference</span>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
            {API_ENDPOINTS.length} endpoints
          </span>
        </div>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: 'var(--space-4)', lineHeight: 1.6 }}>
          QuantArena exposes a RESTful API and WebSocket interface for submission management,
          benchmark orchestration, and real-time telemetry streaming.
        </p>
        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          {categories.map(cat => (
            <button
              key={cat}
              className={`btn ${filter === cat ? 'btn-primary' : 'btn-ghost'}`}
              style={{ padding: '4px 14px', fontSize: '11px' }}
              onClick={() => setFilter(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="api-endpoints">
        {filtered.map((ep, i) => (
          <div key={i} className={`api-endpoint ${expandedIdx === i ? 'expanded' : ''}`} onClick={() => setExpandedIdx(expandedIdx === i ? null : i)}>
            <div className="api-endpoint-header">
              <span className="api-method" style={{ color: methodColor(ep.method), borderColor: methodColor(ep.method) }}>
                {ep.method}
              </span>
              <span className="api-path">{ep.path}</span>
              <span className="api-category-badge">{ep.category}</span>
            </div>
            <p className="api-desc">{ep.description}</p>

            {expandedIdx === i && (
              <div className="api-detail">
                {ep.body && (
                  <div className="api-code-block">
                    <div className="api-code-label">Request Body</div>
                    <pre className="api-code">{ep.body}</pre>
                  </div>
                )}
                <div className="api-code-block">
                  <div className="api-code-label">Response</div>
                  <pre className="api-code">{ep.response}</pre>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
