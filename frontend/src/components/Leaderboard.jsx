export default function Leaderboard({ data }) {
  if (!data?.length) {
    return (
      <div className="empty-state">
        <div className="empty-state-icon">📊</div>
        <div className="empty-state-title">No Submissions Yet</div>
        <div className="empty-state-desc">Submit your trading engine to begin benchmarking and appear on the leaderboard.</div>
      </div>
    );
  }

  const rankClass = (i) => i === 0 ? 'gold' : i === 1 ? 'silver' : i === 2 ? 'bronze' : '';
  const rankIcon = (i) => i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`;

  return (
    <div className="animate-in">
      <div className="card">
        <div className="card-header">
          <span className="card-title">Global Leaderboard</span>
          <span className="card-badge live">● LIVE</span>
        </div>

        <div className="leaderboard">
          {/* Header */}
          <div className="leaderboard-row header" style={{ gridTemplateColumns: '50px 1fr 70px 100px 100px 100px 120px' }}>
            <span>Rank</span>
            <span>Team</span>
            <span style={{ textAlign: 'center' }}>Trend</span>
            <span style={{ textAlign: 'right' }}>p99 Latency</span>
            <span style={{ textAlign: 'right' }}>Peak TPS</span>
            <span style={{ textAlign: 'right' }}>Correctness</span>
            <span style={{ textAlign: 'right' }}>Score</span>
          </div>

          {/* Rows */}
          {data.map((entry, i) => (
            <div
              className="leaderboard-row animate-in"
              key={entry.id}
              style={{
                animationDelay: `${i * 50}ms`,
                background: i < 3 ? `rgba(${i === 0 ? '255,215,0' : i === 1 ? '192,192,192' : '205,127,50'}, 0.03)` : undefined,
                gridTemplateColumns: '50px 1fr 70px 100px 100px 100px 120px',
              }}
            >
              <span className={`leaderboard-rank ${rankClass(i)}`}>
                {rankIcon(i)}
              </span>

              <div className="leaderboard-name">
                {entry.name}
                <span>{entry.org} · {entry.lang}</span>
              </div>

              <span className="leaderboard-metric" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                <svg width="60" height="20" viewBox="0 0 60 20">
                  <polyline
                    points={Array.from({length: 8}, (_, j) => {
                      const x = (j / 7) * 58 + 1;
                      const y = 18 - (((entry.compositeScore || 500) + (Math.sin(j + i) * 30)) / 1000) * 16;
                      return `${x},${y}`;
                    }).join(' ')}
                    fill="none"
                    stroke="var(--cyan)"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>

              <span className="leaderboard-metric">
                {entry.breakdown?.latency?.p99Ms?.toFixed(2) || '—'} ms
              </span>

              <span className="leaderboard-metric">
                {entry.breakdown?.throughput?.peakTps?.toLocaleString() || '—'}
              </span>

              <span className="leaderboard-metric">
                {entry.breakdown?.correctness?.score
                  ? (entry.breakdown.correctness.score * 100).toFixed(1) + '%'
                  : '—'}
              </span>

              <span className="leaderboard-score">
                {entry.compositeScore?.toFixed(1) || '—'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Scoring Breakdown */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 'var(--space-5)', marginTop: 'var(--space-5)' }}>
        {[
          { title: 'Latency Score', weight: '35%', icon: '⚡', desc: 'Exponential decay on p99 latency. Sub-1ms = near-perfect.', color: 'var(--cyan)' },
          { title: 'Throughput Score', weight: '35%', icon: '📈', desc: 'Logarithmic scaling on peak sustained TPS.', color: 'var(--emerald)' },
          { title: 'Correctness Score', weight: '30%', icon: '✓', desc: 'Price-time priority, fill accuracy, spread integrity.', color: 'var(--amber)' },
        ].map(s => (
          <div className="card" key={s.title}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
              <span style={{ fontSize: '20px' }}>{s.icon}</span>
              <div>
                <div style={{ fontSize: '13px', fontWeight: 600 }}>{s.title}</div>
                <div style={{ fontSize: '11px', color: s.color, fontFamily: 'var(--font-mono)' }}>Weight: {s.weight}</div>
              </div>
            </div>
            <p style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: '1.5' }}>{s.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
