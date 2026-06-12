import { useRef, useEffect } from 'react';

export default function LatencyHeatmap({ timeSeries, height = 120 }) {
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

    const cols = timeSeries.length;
    const rows = 8;
    const cellW = w / cols;
    const cellH = h / rows;

    // Generate heatmap data from time series
    for (let c = 0; c < cols; c++) {
      const point = timeSeries[c];
      const p99 = point.p99 || 0;
      const tps = point.tps || 0;

      for (let r = 0; r < rows; r++) {
        // Simulate latency distribution across rows
        const rowLatency = (p99 / rows) * (r + 1);
        const intensity = Math.max(0, 1 - (rowLatency / (p99 * 1.5)));
        const heat = intensity * (0.5 + Math.random() * 0.5);

        const color = heat > 0.7
          ? `rgba(0, 255, 136, ${heat * 0.8})`
          : heat > 0.4
          ? `rgba(255, 184, 0, ${heat * 0.8})`
          : heat > 0.15
          ? `rgba(255, 61, 90, ${heat * 0.6})`
          : 'rgba(15, 20, 37, 0.5)';

        ctx.fillStyle = color;
        ctx.fillRect(c * cellW, (rows - 1 - r) * cellH, cellW + 0.5, cellH + 0.5);
      }
    }

    // Y-axis labels
    ctx.font = '9px "JetBrains Mono", monospace';
    ctx.fillStyle = '#555e70';
    ctx.textAlign = 'right';
    const maxP99 = Math.max(...timeSeries.map(p => p.p99 || 0), 1);
    for (let r = 0; r < rows; r += 2) {
      const label = ((maxP99 / rows) * (r + 1)).toFixed(1);
      ctx.fillText(`${label}ms`, 38, h - r * cellH - cellH / 2 + 3);
    }
  }, [timeSeries]);

  if (!timeSeries?.length) {
    return (
      <div style={{ height: `${height}px`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
        Start a benchmark to see the latency heatmap
      </div>
    );
  }

  return (
    <div className="heatmap-container">
      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: `${height}px`, display: 'block', borderRadius: '4px' }}
      />
      <div className="heatmap-legend">
        <span className="heatmap-legend-item"><span className="heatmap-dot" style={{ background: '#00ff88' }} /> Low</span>
        <span className="heatmap-legend-item"><span className="heatmap-dot" style={{ background: '#ffb800' }} /> Med</span>
        <span className="heatmap-legend-item"><span className="heatmap-dot" style={{ background: '#ff3d5a' }} /> High</span>
      </div>
    </div>
  );
}
