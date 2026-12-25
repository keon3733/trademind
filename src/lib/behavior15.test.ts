import { describe, it, expect } from 'vitest';
import { detectAlerts } from './behavior';
import { DEFAULT_PLAN } from './types';
import { trade } from './testutil';

const at = (day: number, h: number, m = 0) => `2025-04-${String(day).padStart(2, '0')}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00.000Z`;

describe('averaging down (behavior 14)', () => {
  it('flags a buy added at a lower price while the first is still open', () => {
    const a = trade({ id: 'a', instrument: 'EURUSD', direction: 'buy', entry: 1.1, openTime: at(1, 8), closeTime: at(1, 12), netPnl: -90 });
    const b = trade({ id: 'b', instrument: 'EURUSD', direction: 'buy', entry: 1.095, openTime: at(1, 9), closeTime: at(1, 12), netPnl: -150, size: 2 });
    const al = detectAlerts([a, b], DEFAULT_PLAN).find((x) => x.rule === 'averaging_down');
    expect(al).toBeDefined();
    expect(al!.confidence).toBe('high'); // larger add
    expect(al!.tradeIds).toEqual(['a', 'b']);
  });
  it('flags a sell added at a higher price', () => {
    const a = trade({ id: 'a', direction: 'sell', entry: 1.1, openTime: at(1, 8), closeTime: at(1, 12) });
    const b = trade({ id: 'b', direction: 'sell', entry: 1.105, openTime: at(1, 9), closeTime: at(1, 12) });
    expect(detectAlerts([a, b], DEFAULT_PLAN).some((x) => x.rule === 'averaging_down')).toBe(true);
  });
  it('does not flag adding to a winner or a non-overlapping re-entry', () => {
    const a = trade({ id: 'a', direction: 'buy', entry: 1.1, openTime: at(1, 8), closeTime: at(1, 12) });
    const winnerAdd = trade({ id: 'b', direction: 'buy', entry: 1.105, openTime: at(1, 9), closeTime: at(1, 12) });
    const later = trade({ id: 'c', direction: 'buy', entry: 1.09, openTime: at(1, 13), closeTime: at(1, 14) });
    expect(detectAlerts([a, winnerAdd, later], DEFAULT_PLAN).some((x) => x.rule === 'averaging_down')).toBe(false);
  });
});

describe('inverted risk-reward (behavior 15)', () => {
  const mix = (n: number, win: number, loss: number, winEvery: number) =>
    Array.from({ length: n }, (_, i) => trade({ id: `t${i}`, openTime: at(1 + Math.floor(i / 4), 8 + (i % 4) * 2), closeTime: at(1 + Math.floor(i / 4), 9 + (i % 4) * 2), netPnl: i % winEvery === 0 ? -loss : win }));
  it('flags a 75% win rate with losses 4× the wins and negative expectancy', () => {
    const ts = mix(32, 20, 80, 4); // 75% wins of +20, 25% losses of -80 -> expectancy -5
    const al = detectAlerts(ts, DEFAULT_PLAN).find((x) => x.rule === 'inverted_rr');
    expect(al).toBeDefined();
    expect(al!.confidence).toBe('high');
    expect(al!.evidence.join(' ')).toMatch(/break even/);
  });
  it('stays quiet with fewer than 15 trades', () => {
    expect(detectAlerts(mix(12, 20, 80, 4), DEFAULT_PLAN).some((x) => x.rule === 'inverted_rr')).toBe(false);
  });
  it('stays quiet when wins and losses are balanced', () => {
    expect(detectAlerts(mix(32, 50, 50, 2), DEFAULT_PLAN).some((x) => x.rule === 'inverted_rr')).toBe(false);
  });
});
