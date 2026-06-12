import { useState } from 'react';

export default function SubmissionPanel({ onSubmit, isRunning }) {
  const [form, setForm] = useState({ teamName: '', org: '', language: 'cpp', botCount: 100 });

  const handleChange = (e) => setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(form);
  };

  return (
    <div className="animate-in" style={{ maxWidth: '700px' }}>
      <div className="card">
        <div className="card-header">
          <span className="card-title">Submit Trading Engine</span>
        </div>

        <form className="submission-form" onSubmit={handleSubmit}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)' }}>
            <div className="form-group">
              <label className="form-label">Team Name</label>
              <input className="form-input" name="teamName" placeholder="e.g. NanoTrader" value={form.teamName} onChange={handleChange} required />
            </div>
            <div className="form-group">
              <label className="form-label">Organization</label>
              <input className="form-input" name="org" placeholder="e.g. IIT Bombay" value={form.org} onChange={handleChange} required />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)' }}>
            <div className="form-group">
              <label className="form-label">Language</label>
              <select className="form-select" name="language" value={form.language} onChange={handleChange}>
                <option value="cpp">C++ (Recommended)</option>
                <option value="rust">Rust</option>
                <option value="go">Go</option>
                <option value="java">Java</option>
                <option value="python">Python</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Bot Count</label>
              <select className="form-select" name="botCount" value={form.botCount} onChange={handleChange}>
                <option value="50">50 — Light</option>
                <option value="100">100 — Standard</option>
                <option value="500">500 — Heavy</option>
                <option value="1000">1,000 — Stress</option>
                <option value="5000">5,000 — Extreme</option>
              </select>
            </div>
          </div>

          {/* Upload Zone */}
          <div className="form-group">
            <label className="form-label">Upload Source / Binary</label>
            <div style={{
              border: '2px dashed var(--border-default)', borderRadius: 'var(--radius-md)',
              padding: 'var(--space-8)', textAlign: 'center', cursor: 'pointer',
              transition: 'all var(--transition-fast)', background: 'var(--bg-elevated)',
            }}>
              <div style={{ fontSize: '32px', marginBottom: 'var(--space-3)', opacity: 0.4 }}>📁</div>
              <div style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 500 }}>
                Drag & drop your source code or compiled binary
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: 'var(--space-2)' }}>
                Supports .cpp, .rs, .go, .java, .py, .tar.gz, .zip — Max 50MB
              </div>
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={isRunning} style={{ width: '100%', padding: 'var(--space-4)' }}>
            {isRunning ? '⏳ Benchmark In Progress...' : '🚀 Submit & Start Benchmark'}
          </button>
        </form>
      </div>

      {/* Requirements Card */}
      <div className="card" style={{ marginTop: 'var(--space-5)' }}>
        <div className="card-header">
          <span className="card-title">Submission Requirements</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', fontSize: '12px', color: 'var(--text-secondary)' }}>
          {[
            'Your code must expose a REST or WebSocket endpoint for order submission',
            'Implement a matching engine with price-time priority',
            'Support order types: LIMIT, MARKET, CANCEL',
            'Return order acknowledgments within your endpoint handler',
            'Container will be allocated 1 CPU core and 512MB RAM',
            'Maximum execution time: 300 seconds per benchmark run',
          ].map((req, i) => (
            <div key={i} style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'flex-start' }}>
              <span style={{ color: 'var(--cyan)', fontFamily: 'var(--font-mono)', flexShrink: 0 }}>→</span>
              <span>{req}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
