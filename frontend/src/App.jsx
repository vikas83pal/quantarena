import { useState } from 'react';
import { useSimulatedData } from './hooks/useSimulatedData.js';
import Header from './components/Header.jsx';
import Dashboard from './components/Dashboard.jsx';
import Leaderboard from './components/Leaderboard.jsx';
import SubmissionPanel from './components/SubmissionPanel.jsx';
import BenchmarkHistory from './components/BenchmarkHistory.jsx';
import ApiDocs from './components/ApiDocs.jsx';
import { ToastProvider, useToast } from './components/Toasts.jsx';

const TABS = [
  { id: 'dashboard', label: '◈ Dashboard' },
  { id: 'leaderboard', label: '◆ Leaderboard' },
  { id: 'history', label: '◷ History' },
  { id: 'submit', label: '▲ Submit' },
  { id: 'api', label: '◇ API' },
];

function AppContent() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const { leaderboard, metrics, isRunning, startBenchmark, stopBenchmark, benchmarkHistory, depthData } = useSimulatedData();
  const toast = useToast();

  const handleStart = () => {
    startBenchmark();
    toast?.addToast('Benchmark started — bot fleet deploying...', 'info');
  };

  const handleStop = () => {
    stopBenchmark();
    toast?.addToast('Benchmark stopped — generating report...', 'warning');
  };

  return (
    <div className="app">
      <Header isRunning={isRunning} metrics={metrics} />

      <nav className="nav-tabs">
        {TABS.map(tab => (
          <button
            key={tab.id}
            className={`nav-tab ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      <main className="main-content">
        {activeTab === 'dashboard' && (
          <Dashboard
            metrics={metrics}
            leaderboard={leaderboard}
            isRunning={isRunning}
            onStart={handleStart}
            onStop={handleStop}
            depthData={depthData}
          />
        )}
        {activeTab === 'leaderboard' && <Leaderboard data={leaderboard} />}
        {activeTab === 'history' && <BenchmarkHistory history={benchmarkHistory} />}
        {activeTab === 'submit' && <SubmissionPanel onSubmit={handleStart} isRunning={isRunning} />}
        {activeTab === 'api' && <ApiDocs />}
      </main>

      <footer className="app-footer">
        <div className="footer-content">
          <span className="footer-brand">QuantArena v1.0.0</span>
          <div className="footer-badges">
            <span className="footer-badge">Node.js</span>
            <span className="footer-badge">React</span>
            <span className="footer-badge">Docker</span>
            <span className="footer-badge">K8s</span>
            <span className="footer-badge">Redis</span>
            <span className="footer-badge">FIX 4.4</span>
          </div>
          <span className="footer-copy">IICPC Summer Hackathon 2026 • Built Solo</span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  );
}
