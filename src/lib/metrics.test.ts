import { describe, it, expect } from 'vitest';
import { computeMetrics, drawdown, mergePartials, sampleStrength, equityCurve } from './metrics';
import { trade } from './testutil';

describe('computeMetrics', () => {
  const ts = [
    trade({ netPnl: 100, plannedRisk: 50, closeTime: '2025-04-01T09:00:00Z' }),
    trade({ netPnl: -50, plannedRisk: 50, closeTime: '2025-04-01T10:00:00Z' }),
    trade({ netPnl: 0, closeTime: '2025-04-01T11:00:00Z' }),
    trade({ netPnl: 200, plannedRisk: 100, closeTime: '2025-04-01T12:00:00Z' }),
    trade({ netPnl: -100, plannedRisk: 100, closeTime: '2025-04-01T13:00:00Z' }),
  ];
  const m = computeMetrics(ts, { startingBalance: 1000 });

  it('counts wins, losses and break-even separately', () => {
    expect([m.wins, m.losses, m.breakeven, m.trades]).toEqual([2, 2, 1, 5]);
  });
  it('excludes break-even from win rate', () => expect(m.winRate).toBeCloseTo(0.5));
  it('computes averages as positive magnitudes', () => {
    expect(m.avgWin).toBe(150);
    expect(m.avgLoss).toBe(75);
  });
  it('computes profit factor and expectancy', () => {
    expect(m.profitFactor).toBeCloseTo(300 / 150);
    expect(m.expectancy).toBeCloseTo(150 / 5);
  });
  it('computes R multiples only for trades with planned risk', () => {
    expect(m.rTrades).toBe(4);
    expect(m.avgR).toBeCloseTo((2 - 1 + 2 - 1) / 4);
  });
  it('profit factor is null with no losses, win rate null with no decided trades', () => {
    expect(computeMetrics([trade({ netPnl: 10 })]).profitFactor).toBeNull();
    expect(computeMetrics([trade({ netPnl: 0 })]).winRate).toBeNull();
    expect(computeMetrics([]).expectancy).toBeNull();
  });
  it('uses net P&L after fees', () => {
    const t = trade({ grossPnl: 100, fees: 30, netPnl: 70 });
    expect(computeMetrics([t]).netPnl).toBe(70);
  });
});

describe('drawdown', () => {
  it('measures peak to trough on the equity curve', () => {
    const ts = [
      trade({ netPnl: 100, closeTime: '2025-04-01T09:00:00Z' }),
      trade({ netPnl: -60, closeTime: '2025-04-01T10:00:00Z' }),
      trade({ netPnl: -40, closeTime: '2025-04-01T11:00:00Z' }),
      trade({ netPnl: 300, closeTime: '2025-04-01T12:00:00Z' }),
      trade({ netPnl: -50, closeTime: '2025-04-01T13:00:00Z' }),
    ];
    const d = drawdown(ts, 1000);
    expect(d.maxDrawdown).toBe(100);
    expect(d.maxDrawdownPct).toBeCloseTo((100 / 1100) * 100);
  });
  it('orders by close time not input order', () => {
    const a = trade({ netPnl: -100, closeTime: '2025-04-01T12:00:00Z' });
    const b = trade({ netPnl: 100, closeTime: '2025-04-01T09:00:00Z' });
    expect(equityCurve([a, b], 0).map((p) => p.equity)).toEqual([100, 0]);
  });
});

describe('partial closes', () => {
  it('merges partials with the same position id into one trade', () => {
    const merged = mergePartials([
      trade({ positionId: 'P1', size: 1, exit: 1.2, netPnl: 100, closeTime: '2025-04-01T09:00:00Z' }),
      trade({ positionId: 'P1', size: 1, exit: 1.0, netPnl: -40, closeTime: '2025-04-01T10:00:00Z' }),
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0].netPnl).toBe(60);
    expect(merged[0].size).toBe(2);
    expect(merged[0].exit).toBeCloseTo(1.1);
    const m = computeMetrics([
      trade({ positionId: 'P1', netPnl: 100 }),
      trade({ positionId: 'P1', netPnl: -40 }),
    ]);
    expect(m.trades).toBe(1);
    expect(m.wins).toBe(1);
  });
});

describe('sample strength', () => {
  it('flags small samples', () => {
    expect(sampleStrength(5)).toBe('insufficient');
    expect(sampleStrength(20)).toBe('low');
    expect(sampleStrength(60)).toBe('moderate');
    expect(sampleStrength(150)).toBe('adequate');
  });
});
