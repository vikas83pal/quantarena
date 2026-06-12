import { useRef, useEffect } from 'react';
import DepthChart from './DepthChart.jsx';
import LatencyHeatmap from './LatencyHeatmap.jsx';

function LatencyBars({ latency }) {
  if (!latency) return null;
  const maxMs = Math.max(latency.p999 || 10, 10);
  const bars = [
    { label: 'p50', value: latency.p50, color: 'fast' },
    { label: 'p90', value: latency.p90, color: latency.p90 > 5 ? 'medium' : 'fast' },
    { label: 'p99', value: latency.p99, color: latency.p99 > 10 ? 'slow' : latency.p99 > 5 ? 'medium' : 'fast' },
    { label: 'p99.9', value: latency.p999, color: latency.p999 > 15 ? 'slow' : 'medium' },
  ];

  return (
    <div className="latency-bars">
      {bars.map(b => (
        <div className="latency-bar-row" key={b.label}>
          <span className="latency-bar-label">{b.label}</span>
          <div className="latency-bar-track">
            <div
              className={`latency-bar-fill ${b.color}`}
              style={{ width: `${Math.min((b.value / maxMs) * 100, 100)}%` }}
            />
          </div>
          <span className="latency-bar-value">{b.value?.toFixed(2)} ms</span>
        </div>
      ))}
    </div>
  );
}

function ThroughputGauge({ throughput }) {
  const currentTps = throughput?.currentTps || 0;
  const peakTps = throughput?.peakTps || 1;
  const maxTps = 100000;
  const pct = Math.min(currentTps / maxTps, 1);
  const circumference = 2 * Math.PI * 58;
  const offset = circumference * (1 - pct);

  const color = pct > 0.7 ? 'var(--emerald)' : pct > 0.4 ? 'var(--cyan)' : 'var(--amber)';

  return (
    <div className="gauge-container">
      <div className="gauge-ring">
        <svg width="140" height="140" viewBox="0 0 140 140">
          <circle className="gauge-bg" cx="70" cy="70" r="58" />
          <circle
            className="gauge-fill"
            cx="70" cy="70" r="58"
            stroke={color}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        </svg>
        <div className="gauge-value">
          <div className="gauge-value-number" style={{ color }}>{currentTps.toLocaleString()}</div>
          <div className="gauge-value-unit">TPS</div>
        </div>
      </div>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--text-muted)' }}>
        Peak: <span style={{ color: 'var(--text-secondary)' }}>{peakTps.toLocaleString()}</span>
      </div>
    </div>
  );
}

function MiniChart({ timeSeries, dataKey, color, height = 80 }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !timeSeries?.length) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const data = timeSeries.map(p => p[dataKey]);
    const max = Math.max(...data, 1);
    const min = Math.min(...data, 0);
    const range = max - min || 1;
    const step = w / Math.max(data.length - 1, 1);

    // Gradient fill
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, color + '30');
    gradient.addColorStop(1, 'transparent');

    ctx.beginPath();
    ctx.moveTo(0, h);
    data.forEach((v, i) => {
      const x = i * step;
      const y = h - ((v - min) / range) * (h * 0.85) - h * 0.05;
      if (i === 0) ctx.lineTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    // Line
    ctx.beginPath();
    data.forEach((v, i) => {
      const x = i * step;
      const y = h - ((v - min) / range) * (h * 0.85) - h * 0.05;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }, [timeSeries, dataKey, color]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: '100%', height: `${height}px`, display: 'block', borderRadius: '4px' }}
    />
  );
}

function OrderStats({ orders }) {
  if (!orders) return null;
  const items = [
    { label: 'Sent', value: orders.sent, color: 'var(--text-primary)' },
    { label: 'ACK', value: orders.acknowledged, color: 'var(--cyan)' },
    { label: 'Filled', value: orders.filled, color: 'var(--emerald)' },
    { label: 'Rejected', value: orders.rejected, color: 'var(--red)' },
    { label: 'Cancelled', value: orders.cancelled, color: 'var(--amber)' },
  ];

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 'var(--space-3)' }}>
      {items.map(it => (
        <div key={it.label} style={{ textAlign: 'center' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '16px', fontWeight: 700, color: it.color }}>
            {(it.value || 0).toLocaleString()}
          </div>
          <div style={{ fontSize: '10px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginTop: '2px' }}>
            {it.label}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard({ metrics, leaderboard, isRunning, onStart, onStop, depthData }) {
  const top3 = (leaderboard || []).slice(0, 3);

  return (
    <div className="animate-in">
      {/* KPI Row */}
      <div className="dashboard-grid stagger" style={{ marginBottom: 'var(--space-5)' }}>
        <div className="stat-card cyan animate-in">
          <div className="stat-label">P99 Latency</div>
          <div className="stat-value cyan">{metrics?.latency?.p99?.toFixed(2) || '—'}<span style={{fontSize:'14px'}}> ms</span></div>
          <div className="stat-sub">p50: {metrics?.latency?.p50?.toFixed(2) || '—'} ms</div>
        </div>
        <div className="stat-card emerald animate-in">
          <div className="stat-label">Peak Throughput</div>
          <div className="stat-value emerald">{metrics?.throughput?.peakTps?.toLocaleString() || '—'}</div>
          <div className="stat-sub">transactions/sec</div>
        </div>
        <div className="stat-card amber animate-in">
          <div className="stat-label">Total Orders</div>
          <div className="stat-value amber">{metrics?.orders?.sent?.toLocaleString() || '—'}</div>
          <div className="stat-sub">Fill Rate: {metrics?.orders ? ((metrics.orders.filled / Math.max(metrics.orders.sent, 1)) * 100).toFixed(1) : '—'}%</div>
        </div>
        <div className="stat-card purple animate-in">
          <div className="stat-label">Error Rate</div>
          <div className="stat-value purple">{metrics?.errors?.rate?.toFixed(2) || '0.00'}%</div>
          <div className="stat-sub">{metrics?.errors?.total || 0} total errors</div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="dashboard-grid-main">
        {/* Left Column - Charts */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          {/* Control Bar */}
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <span style={{ fontWeight: 600 }}>Benchmark Control</span>
                <span style={{ marginLeft: '12px', fontSize: '12px', color: 'var(--text-muted)' }}>
                  {isRunning ? `Running — ${metrics?.elapsed || 0}s elapsed` : 'Ready to start'}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
                {!isRunning ? (
                  <button className="btn btn-primary" onClick={onStart}>▶ Start Benchmark</button>
                ) : (
                  <button className="btn btn-danger" onClick={onStop}>■ Stop</button>
                )}
              </div>
            </div>
          </div>

          {/* Latency Distribution */}
          <div className="card">
            <div className="card-header">
              <span className="card-title">Latency Distribution</span>
              {isRunning && <span className="card-badge live">● LIVE</span>}
            </div>
            <LatencyBars latency={metrics?.latency} />
          </div>

          {/* TPS Time Series */}
          <div className="card">
            <div className="card-header">
              <span className="card-title">Throughput Over Time</span>
              <div className="chart-overlay" style={{ position: 'static' }}>
                <div className="chart-legend-item"><div className="chart-legend-dot" style={{ background: 'var(--cyan)' }} /> TPS</div>
                <div className="chart-legend-item"><div className="chart-legend-dot" style={{ background: 'var(--red)' }} /> p99</div>
              </div>
            </div>
            {metrics?.timeSeries?.length > 1 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <MiniChart timeSeries={metrics.timeSeries} dataKey="tps" color="#00d4ff" height={90} />
                <MiniChart timeSeries={metrics.timeSeries} dataKey="p99" color="#ff3d5a" height={60} />
              </div>
            ) : (
              <div style={{ height: '150px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                Start a benchmark to see live charts
              </div>
            )}
          </div>

          {/* Order Book Depth */}
          <div className="card">
            <div className="card-header">
              <span className="card-title">Order Book Depth</span>
              {isRunning && <span className="card-badge live">● LIVE</span>}
            </div>
            <DepthChart depthData={depthData} />
          </div>

          {/* Latency Heatmap */}
          <div className="card">
            <div className="card-header">
              <span className="card-title">Latency Heatmap</span>
              <div className="chart-overlay" style={{ position: 'static' }}>
                <div className="chart-legend-item"><div className="chart-legend-dot" style={{ background: 'var(--emerald)' }} /> Low</div>
                <div className="chart-legend-item"><div className="chart-legend-dot" style={{ background: 'var(--amber)' }} /> Medium</div>
                <div className="chart-legend-item"><div className="chart-legend-dot" style={{ background: 'var(--red)' }} /> High</div>
              </div>
            </div>
            <LatencyHeatmap timeSeries={metrics?.timeSeries} />
          </div>

          {/* Order Stats */}
          <div className="card">
            <div className="card-header">
              <span className="card-title">Order Flow Summary</span>
            </div>
            <OrderStats orders={metrics?.orders} />
          </div>
        </div>

        {/* Right Column - Leaderboard + Gauge */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          {/* Throughput Gauge */}
          <div className="card" style={{ display: 'flex', justifyContent: 'center' }}>
            <ThroughputGauge throughput={metrics?.throughput} />
          </div>

          {/* Mini Leaderboard */}
          <div className="card" style={{ flex: 1 }}>
            <div className="card-header">
              <span className="card-title">Top Performers</span>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                {leaderboard?.length || 0} teams
              </span>
            </div>
            <div className="leaderboard">
              {top3.map((entry, i) => (
                <div className="leaderboard-row" key={entry.id} style={{ gridTemplateColumns: '36px 1fr 80px', padding: 'var(--space-3) var(--space-2)' }}>
                  <span className={`leaderboard-rank ${['gold', 'silver', 'bronze'][i]}`}>
                    {['①', '②', '③'][i]}
                  </span>
                  <div className="leaderboard-name">
                    {entry.name}
                    <span>{entry.org}</span>
                  </div>
                  <span className="leaderboard-score">{entry.compositeScore}</span>
                </div>
              ))}
            </div>
          </div>

          {/* System Health */}
          <div className="card">
            <div className="card-header">
              <span className="card-title">System Health</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              {[
                { label: 'Gateway', status: 'operational' },
                { label: 'Sandbox Engine', status: isRunning ? 'active' : 'standby' },
                { label: 'Bot Fleet', status: isRunning ? 'firing' : 'idle' },
                { label: 'Telemetry', status: isRunning ? 'streaming' : 'idle' },
              ].map(s => (
                <div key={s.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>{s.label}</span>
                  <span style={{
                    fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 600,
                    color: s.status === 'operational' || s.status === 'active' || s.status === 'firing' || s.status === 'streaming' ? 'var(--emerald)' : 'var(--text-muted)',
                  }}>{s.status.toUpperCase()}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
