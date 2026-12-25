import { describe, it, expect } from 'vitest';
import { trade } from './testutil';
import { weeklySummary, topOpportunity } from './insights';
import { applyFilters, DEFAULT_FILTERS, rangeBounds } from './filters';
import { sampleTrades } from './sample';
import { detectAlerts } from './behavior';
import { computeDiscipline } from './discipline';
import { DEFAULT_PLAN } from './types';
import type { Alert } from './types';

describe('weekly summary', () => {
  it('buckets Mon–Sun for the week of the latest trade and compares with the prior week', () => {
    const ts = [
      trade({ closeTime: '2025-04-07T10:00:00Z', openTime: '2025-04-07T09:00:00Z', netPnl: 50 }), // Mon prev week? 7 Apr is Monday
      trade({ closeTime: '2025-04-14T10:00:00Z', openTime: '2025-04-14T09:00:00Z', netPnl: 100 }), // Mon
      trade({ closeTime: '2025-04-16T10:00:00Z', openTime: '2025-04-16T09:00:00Z', netPnl: -40 }), // Wed
    ];
    const w = weeklySummary(ts, 10000)!;
    expect(w.weekStart).toBe('2025-04-14');
    expect(w.days.map((d) => d.label)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(w.days[0].pnl).toBe(100);
    expect(w.days[2].pnl).toBe(-40);
    expect(w.pnl).toBe(60);
    expect(w.prevPnl).toBe(50);
    expect(w.changePctOfBalance).toBeCloseTo(0.1, 5);
  });
  it('returns null with no trades', () => expect(weeklySummary([])).toBeNull());
});

describe('top opportunity', () => {
  const mkAlert = (rule: string, ids: string[]): Alert => ({
    id: `${rule}:1`, rule, title: rule, evidence: [], confidence: 'medium',
    windowStart: '', windowEnd: '', action: '', provenance: 'inferred', tradeIds: ids,
  });
  it('picks the pattern whose flagged trades lost the most', () => {
    const a = trade({ id: 'a', netPnl: -100 });
    const b = trade({ id: 'b', netPnl: -30 });
    const c = trade({ id: 'c', netPnl: 500 });
    const o = topOpportunity([a, b, c], [mkAlert('revenge', ['a']), mkAlert('overtrading', ['b', 'c'])]);
    expect(o.rule).toBe('revenge');
    expect(o.cost).toBe(100);
    expect(o.body).toMatch(/not proof of cause/);
  });
  it('falls back to journaling, then to a neutral message', () => {
    const ts = [trade({}), trade({}), trade({})];
    expect(topOpportunity(ts, []).title).toMatch(/plan compliance/i);
    expect(topOpportunity([], []).title).toMatch(/Add trades/);
  });
});

describe('filters', () => {
  const now = new Date('2025-04-30T12:00:00Z');
  const ts = [
    trade({ closeTime: '2025-04-29T10:00:00Z', openTime: '2025-04-29T09:00:00Z', instrument: 'EURUSD', account: 'A' }),
    trade({ closeTime: '2025-03-01T10:00:00Z', openTime: '2025-03-01T09:00:00Z', instrument: 'GBPUSD', account: 'B' }),
  ];
  it('filters by range, instrument and account', () => {
    expect(applyFilters(ts, DEFAULT_FILTERS, now)).toHaveLength(2);
    expect(applyFilters(ts, { ...DEFAULT_FILTERS, range: '30d' }, now)).toHaveLength(1);
    expect(applyFilters(ts, { ...DEFAULT_FILTERS, instrument: 'GBPUSD' }, now)).toHaveLength(1);
    expect(applyFilters(ts, { ...DEFAULT_FILTERS, account: 'A' }, now)).toHaveLength(1);
    expect(applyFilters(ts, { ...DEFAULT_FILTERS, range: 'custom', from: '2025-03-01', to: '2025-03-01' }, now)).toHaveLength(1);
  });
  it('includes the whole last day of a custom range', () => {
    const b = rangeBounds({ ...DEFAULT_FILTERS, range: 'custom', from: '2025-03-01', to: '2025-03-01' }, now)!;
    expect(b[1] - b[0]).toBeGreaterThan(86399000);
  });
});

describe('sample data', () => {
  const now = new Date('2025-05-02T09:00:00Z');
  const s = sampleTrades(now);
  it('is deterministic, never verified, and never in the future', () => {
    expect(sampleTrades(now)).toEqual(s);
    expect(s.length).toBeGreaterThan(40);
    expect(s.every((t) => !t.verified && t.source === 'manual')).toBe(true);
    expect(s.every((t) => Date.parse(t.closeTime) < now.getTime())).toBe(true);
    expect(s.every((t) => Date.parse(t.closeTime) >= Date.parse(t.openTime))).toBe(true);
  });
  it('produces alerts and a discipline score from the real engines', () => {
    const withIds = s.map((t, i) => ({ ...t, id: `s${i}` }));
    const alerts = detectAlerts(withIds, DEFAULT_PLAN);
    expect(alerts.some((a) => a.rule === 'overtrading')).toBe(true);
    expect(alerts.some((a) => a.rule === 'revenge')).toBe(true);
    const d = computeDiscipline(withIds, DEFAULT_PLAN, alerts);
    expect(d.score).not.toBeNull();
    expect(d.score!).toBeGreaterThanOrEqual(0);
    expect(d.score!).toBeLessThanOrEqual(100);
  });
});
