import { useState, useEffect, useRef, useCallback } from 'react';

export function useSimulatedData() {
  const [leaderboard, setLeaderboard] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [isRunning, setIsRunning] = useState(false);
  const [depthData, setDepthData] = useState(null);
  const [benchmarkHistory, setBenchmarkHistory] = useState([]);
  const intervalRef = useRef(null);
  const timeSeriesRef = useRef([]);

  const TEAMS = [
    { id: 't1', name: 'NanoTrader', lang: 'C++', org: 'IIT Bombay' },
    { id: 't2', name: 'QuantumEdge', lang: 'Rust', org: 'IIT Delhi' },
    { id: 't3', name: 'HyperFill', lang: 'Go', org: 'IIT Madras' },
    { id: 't4', name: 'DarkPool Alpha', lang: 'C++', org: 'BITS Pilani' },
    { id: 't5', name: 'OrderStorm', lang: 'Rust', org: 'IIT Kanpur' },
    { id: 't6', name: 'SwiftMatch', lang: 'Go', org: 'IIT Kharagpur' },
    { id: 't7', name: 'LiquidityNet', lang: 'C++', org: 'IIIT Hyderabad' },
    { id: 't8', name: 'FlashBook', lang: 'Java', org: 'NIT Trichy' },
  ];

  useEffect(() => {
    const initial = TEAMS.map((t, i) => ({
      ...t,
      rank: i + 1,
      compositeScore: parseFloat((850 - i * 65 + Math.random() * 30).toFixed(1)),
      breakdown: {
        latency: { p99Ms: 0.8 + i * 0.4 + Math.random(), weighted: parseFloat((320 - i * 25).toFixed(1)) },
        throughput: { peakTps: Math.floor(85000 - i * 8000 + Math.random() * 3000), weighted: parseFloat((300 - i * 22).toFixed(1)) },
        correctness: { score: parseFloat((0.99 - i * 0.01).toFixed(4)), weighted: parseFloat((280 - i * 15).toFixed(1)) },
      },
    }));
    setLeaderboard(initial);

    // Seed benchmark history
    const seedHistory = Array.from({length: 5}, (_, i) => ({
      id: `hist-${i}`,
      contestantName: TEAMS[i % TEAMS.length].name,
      language: TEAMS[i % TEAMS.length].lang.toLowerCase(),
      completedAt: Date.now() - (i + 1) * 3600000,
      duration: 55 + Math.random() * 10,
      botCount: [100, 500, 1000, 100, 500][i],
      grade: ['A+', 'A', 'A', 'B+', 'B'][i],
      scoreResult: {
        compositeScore: parseFloat((800 - i * 50 + Math.random() * 30).toFixed(1)),
        breakdown: {
          latency: { weighted: parseFloat((300 - i * 20).toFixed(1)) },
          throughput: { weighted: parseFloat((280 - i * 18).toFixed(1)) },
          correctness: { weighted: parseFloat((270 - i * 12).toFixed(1)) },
        },
      },
      telemetrySnapshot: {
        latency: { p99: parseFloat((1 + i * 0.5 + Math.random()).toFixed(2)) },
        throughput: { peakTps: Math.floor(80000 - i * 8000 + Math.random() * 3000) },
        orders: { sent: Math.floor(15000 - i * 1500 + Math.random() * 1000) },
      },
    }));
    setBenchmarkHistory(seedHistory);
  }, []);

  const startBenchmark = useCallback(() => {
    setIsRunning(true);
    let tick = 0;
    timeSeriesRef.current = [];

    intervalRef.current = setInterval(() => {
      tick++;
      const tps = Math.floor(5000 + Math.random() * 40000 + Math.sin(tick * 0.1) * 10000);
      const p50 = 0.3 + Math.random() * 1.5;
      const p99 = p50 * (2 + Math.random() * 4);
      const errRate = Math.random() * 3;

      const point = { t: Date.now(), tps, p50: parseFloat(p50.toFixed(2)), p99: parseFloat(p99.toFixed(2)), errors: parseFloat(errRate.toFixed(2)) };
      timeSeriesRef.current.push(point);
      if (timeSeriesRef.current.length > 120) timeSeriesRef.current.shift();

      setMetrics({
        elapsed: parseFloat((tick * 0.25).toFixed(1)),
        latency: {
          count: tick * 250,
          min: 0.1, max: parseFloat((p99 * 1.5).toFixed(2)),
          mean: parseFloat(((p50 + p99) / 2).toFixed(3)),
          p50: parseFloat(p50.toFixed(3)),
          p90: parseFloat((p99 * 0.7).toFixed(3)),
          p99: parseFloat(p99.toFixed(3)),
          p999: parseFloat((p99 * 1.3).toFixed(3)),
        },
        throughput: { currentTps: tps, peakTps: Math.max(tps, 72000), totalRequests: tick * tps },
        orders: {
          sent: tick * 250, acknowledged: Math.floor(tick * 240),
          filled: Math.floor(tick * 180), rejected: Math.floor(tick * 5), cancelled: Math.floor(tick * 15),
        },
        errors: { total: Math.floor(tick * 2), rate: parseFloat(errRate.toFixed(2)) },
        timeSeries: [...timeSeriesRef.current],
      });

      // Generate order book depth data
      const basePrice = 100 + Math.sin(tick * 0.05) * 2;
      const bidLevels = Array.from({length: 15}, (_, i) => ({
        price: parseFloat((basePrice - 0.01 * (i + 1) - Math.random() * 0.05).toFixed(4)),
        qty: Math.floor(50 + Math.random() * 300 + Math.sin(tick * 0.1 + i) * 50),
      }));
      const askLevels = Array.from({length: 15}, (_, i) => ({
        price: parseFloat((basePrice + 0.01 * (i + 1) + Math.random() * 0.05).toFixed(4)),
        qty: Math.floor(50 + Math.random() * 300 + Math.cos(tick * 0.1 + i) * 50),
      }));
      setDepthData({
        bids: bidLevels,
        asks: askLevels,
        spread: parseFloat((askLevels[0].price - bidLevels[0].price).toFixed(4)),
        midPrice: parseFloat(((askLevels[0].price + bidLevels[0].price) / 2).toFixed(4)),
      });

      // Update leaderboard with jitter
      setLeaderboard(prev => prev.map(e => ({
        ...e,
        compositeScore: parseFloat((e.compositeScore + (Math.random() - 0.48) * 2).toFixed(1)),
        breakdown: {
          ...e.breakdown,
          throughput: { ...e.breakdown.throughput, peakTps: e.breakdown.throughput.peakTps + Math.floor((Math.random() - 0.45) * 500) },
        }
      })).sort((a, b) => b.compositeScore - a.compositeScore).map((e, i) => ({ ...e, rank: i + 1 })));

      if (tick >= 240) {
        clearInterval(intervalRef.current);
        setIsRunning(false);

        // Save to history
        setBenchmarkHistory(prev => [{
          id: `bench-${Date.now()}`,
          contestantName: 'NanoTrader',
          language: 'cpp',
          completedAt: Date.now(),
          duration: 60,
          botCount: 100,
          grade: 'A',
          scoreResult: {
            compositeScore: 720 + Math.random() * 130,
            breakdown: {
              latency: { weighted: 280 + Math.random() * 40 },
              throughput: { weighted: 260 + Math.random() * 40 },
              correctness: { weighted: 250 + Math.random() * 30 },
            },
          },
          telemetrySnapshot: {
            latency: { p99: 1.5 + Math.random() * 3 },
            throughput: { peakTps: 50000 + Math.floor(Math.random() * 30000) },
            orders: { sent: 15000 + Math.floor(Math.random() * 5000) },
          },
        }, ...prev].slice(0, 20));
      }
    }, 250);
  }, []);

  const stopBenchmark = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setIsRunning(false);
  }, []);

  useEffect(() => () => { if (intervalRef.current) clearInterval(intervalRef.current); }, []);

  return { leaderboard, metrics, isRunning, startBenchmark, stopBenchmark, depthData, benchmarkHistory };
}
