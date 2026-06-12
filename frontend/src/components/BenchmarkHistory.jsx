import { useState } from 'react';

export default function BenchmarkHistory({ history, onCompare }) {
  const [expandedId, setExpandedId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);

  const toggleExpand = (id) => setExpandedId(expandedId === id ? null : id);

  const toggleSelect = (id) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : prev.length < 2 ? [...prev, id] : [prev[1], id]
    );
  };

  if (!history?.length) {
    return (
      <div className="empty-state">
        <div className="empty-state-icon">📜</div>
        <div className="empty-state-title">No Benchmark History</div>
        <div className="empty-state-desc">Run a benchmark to start building your history. All runs are recorded with full telemetry.</div>
      </div>
    );
  }

  return (
    <div className="animate-in">
      {selectedIds.length === 2 && (
        <div className="compare-bar">
          <span>Compare {selectedIds.length} runs</span>
          <button className="btn btn-primary" onClick={() => onCompare?.(selectedIds[0], selectedIds[1])}>
            ⟷ Compare Side-by-Side
          </button>
          <button className="btn btn-ghost" onClick={() => setSelectedIds([])}>Clear</button>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <span className="card-title">Benchmark History</span>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
            {history.length} runs recorded
          </span>
        </div>

        <div className="history-table">
          <div className="history-row history-header">
            <span></span>
            <span>Time</span>
            <span>Team</span>
            <span>Language</span>
            <span style={{ textAlign: 'right' }}>Score</span>
            <span style={{ textAlign: 'right' }}>P99</span>
            <span style={{ textAlign: 'right' }}>Peak TPS</span>
            <span style={{ textAlign: 'right' }}>Grade</span>
          </div>

          {history.map((run, i) => (
            <div key={run.id || i}>
              <div
                className={`history-row ${selectedIds.includes(run.id) ? 'selected' : ''} ${expandedId === run.id ? 'expanded' : ''}`}
                onClick={() => toggleExpand(run.id)}
              >
                <input
                  type="checkbox"
                  checked={selectedIds.includes(run.id)}
                  onChange={(e) => { e.stopPropagation(); toggleSelect(run.id); }}
                  className="history-checkbox"
                />
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  {new Date(run.completedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </span>
                <span style={{ fontWeight: 600, fontSize: '13px' }}>{run.contestantName}</span>
                <span className="history-lang-badge">{run.language?.toUpperCase()}</span>
                <span style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--cyan)' }}>
                  {run.scoreResult?.compositeScore?.toFixed(1) || '—'}
                </span>
                <span style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--text-secondary)' }}>
                  {run.telemetrySnapshot?.latency?.p99?.toFixed(2) || '—'} ms
                </span>
                <span style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--text-secondary)' }}>
                  {run.telemetrySnapshot?.throughput?.peakTps?.toLocaleString() || '—'}
                </span>
                <span className={`history-grade grade-${(run.grade || 'B').replace('+', 'plus')}`}>
                  {run.grade || 'B'}
                </span>
              </div>

              {expandedId === run.id && (
                <div className="history-detail">
                  <div className="history-detail-grid">
                    <div className="history-detail-item">
                      <span className="history-detail-label">Latency Score</span>
                      <span className="history-detail-value" style={{ color: 'var(--cyan)' }}>
                        {(run.scoreResult?.breakdown?.latency?.weighted || 0).toFixed(1)}
                      </span>
                    </div>
                    <div className="history-detail-item">
                      <span className="history-detail-label">Throughput Score</span>
                      <span className="history-detail-value" style={{ color: 'var(--emerald)' }}>
                        {(run.scoreResult?.breakdown?.throughput?.weighted || 0).toFixed(1)}
                      </span>
                    </div>
                    <div className="history-detail-item">
                      <span className="history-detail-label">Correctness Score</span>
                      <span className="history-detail-value" style={{ color: 'var(--amber)' }}>
                        {(run.scoreResult?.breakdown?.correctness?.weighted || 0).toFixed(1)}
                      </span>
                    </div>
                    <div className="history-detail-item">
                      <span className="history-detail-label">Duration</span>
                      <span className="history-detail-value">{run.duration?.toFixed(1) || '—'}s</span>
                    </div>
                    <div className="history-detail-item">
                      <span className="history-detail-label">Bot Count</span>
                      <span className="history-detail-value">{run.botCount || 100}</span>
                    </div>
                    <div className="history-detail-item">
                      <span className="history-detail-label">Total Orders</span>
                      <span className="history-detail-value">
                        {(run.telemetrySnapshot?.orders?.sent || 0).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
