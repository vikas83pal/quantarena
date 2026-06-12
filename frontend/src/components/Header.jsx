import { useState, useEffect } from 'react';

export default function Header({ isRunning, metrics }) {
  const [clock, setClock] = useState(new Date());

  useEffect(() => {
    const id = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <header className="header">
      <div className="header-brand">
        <div className="header-logo">QA</div>
        <div>
          <div className="header-title">QUANTARENA</div>
          <div className="header-subtitle">Distributed Benchmarking Platform</div>
        </div>
      </div>

      <div className="header-status">
        <div className="status-item">
          <span className={`status-dot ${isRunning ? 'live' : 'idle'}`} />
          <span>{isRunning ? 'BENCHMARK ACTIVE' : 'IDLE'}</span>
        </div>

        {metrics && isRunning && (
          <div className="status-item">
            <span style={{ color: 'var(--cyan)' }}>
              {metrics.throughput?.currentTps?.toLocaleString() || 0} TPS
            </span>
          </div>
        )}

        <div className="status-item">
          {clock.toLocaleTimeString('en-US', { hour12: false })}
        </div>

        <div className="status-item" style={{ color: 'var(--text-muted)', fontSize: '10px' }}>
          IICPC 2026
        </div>
      </div>
    </header>
  );
}
