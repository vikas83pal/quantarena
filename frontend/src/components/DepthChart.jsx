import { useRef, useEffect } from 'react';

export default function DepthChart({ depthData, height = 180 }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !depthData) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const { bids, asks } = depthData;
    if (!bids?.length || !asks?.length) return;

    const midX = w / 2;
    const maxQty = Math.max(
      bids.reduce((s, b) => s + b.qty, 0),
      asks.reduce((s, a) => s + a.qty, 0)
    ) || 1;

    // Draw grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      const y = (h / 5) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.moveTo(midX, 0);
    ctx.lineTo(midX, h);
    ctx.stroke();

    // Draw bids (left side, green)
    let cumBid = 0;
    const bidGrad = ctx.createLinearGradient(0, 0, 0, h);
    bidGrad.addColorStop(0, 'rgba(0,255,136,0.35)');
    bidGrad.addColorStop(1, 'rgba(0,255,136,0.02)');

    ctx.beginPath();
    ctx.moveTo(midX, h);
    for (let i = 0; i < bids.length; i++) {
      cumBid += bids[i].qty;
      const x = midX - (i / bids.length) * midX;
      const y = h - (cumBid / maxQty) * h * 0.85;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = bidGrad;
    ctx.fill();

    // Bid line
    cumBid = 0;
    ctx.beginPath();
    ctx.moveTo(midX, h);
    for (let i = 0; i < bids.length; i++) {
      cumBid += bids[i].qty;
      const x = midX - (i / bids.length) * midX;
      const y = h - (cumBid / maxQty) * h * 0.85;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#00ff88';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Draw asks (right side, red)
    let cumAsk = 0;
    const askGrad = ctx.createLinearGradient(0, 0, 0, h);
    askGrad.addColorStop(0, 'rgba(255,61,90,0.35)');
    askGrad.addColorStop(1, 'rgba(255,61,90,0.02)');

    ctx.beginPath();
    ctx.moveTo(midX, h);
    for (let i = 0; i < asks.length; i++) {
      cumAsk += asks[i].qty;
      const x = midX + (i / asks.length) * midX;
      const y = h - (cumAsk / maxQty) * h * 0.85;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = askGrad;
    ctx.fill();

    // Ask line
    cumAsk = 0;
    ctx.beginPath();
    ctx.moveTo(midX, h);
    for (let i = 0; i < asks.length; i++) {
      cumAsk += asks[i].qty;
      const x = midX + (i / asks.length) * midX;
      const y = h - (cumAsk / maxQty) * h * 0.85;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#ff3d5a';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Labels
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#00ff88';
    ctx.textAlign = 'left';
    ctx.fillText(`Best Bid: $${bids[0]?.price?.toFixed(2) || '—'}`, 8, 16);
    ctx.fillStyle = '#ff3d5a';
    ctx.textAlign = 'right';
    ctx.fillText(`Best Ask: $${asks[0]?.price?.toFixed(2) || '—'}`, w - 8, 16);
    ctx.fillStyle = '#555e70';
    ctx.textAlign = 'center';
    ctx.fillText(`Spread: $${depthData.spread?.toFixed(4) || '—'}`, midX, 16);
  }, [depthData]);

  return (
    <div className="depth-chart-container">
      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: `${height}px`, display: 'block' }}
      />
      <div className="depth-chart-labels">
        <span className="depth-label bid">← BIDS</span>
        <span className="depth-label spread">MID</span>
        <span className="depth-label ask">ASKS →</span>
      </div>
    </div>
  );
}
