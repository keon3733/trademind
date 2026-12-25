import { describe, it, expect } from 'vitest';
import { diagnose, scoreConditions, bandOf, computeVitals } from './doctor';
import { detectAlerts } from './behavior';
import { BEHAVIORS } from './knowledge';
import { DEFAULT_PLAN } from './types';
import { sampleTrades } from './sample';
import { trade } from './testutil';

const sample = () => sampleTrades(new Date('2025-06-01T00:00:00Z')).map((t, i) => ({ ...t, id: `s${i}` }));

describe('knowledge base', () => {
  it('covers exactly 15 behaviors with 3 prescriptions each', () => {
    expect(BEHAVIORS).toHaveLength(15);
    expect(new Set(BEHAVIORS.map((b) => b.key)).size).toBe(15);
    for (const b of BEHAVIORS) { expect(b.prescriptions).toHaveLength(3); expect(b.ask.length).toBeGreaterThan(5); }
  });
});

describe('likelihood scoring', () => {
  it('bands are 0-100 and ordered', () => {
    expect(bandOf(70)).toBe('likely'); expect(bandOf(69)).toBe('possible'); expect(bandOf(40)).toBe('possible');
    expect(bandOf(15)).toBe('mild'); expect(bandOf(14)).toBe('none');
  });
  it('scores stay within 0-100 and cover all 15 behaviors', () => {
    const ts = sample();
    const cs = scoreConditions(ts, detectAlerts(ts, DEFAULT_PLAN), { revenge: 3, fomo: 3 });
    expect(cs).toHaveLength(15);
    for (const c of cs) { expect(c.score).toBeGreaterThanOrEqual(0); expect(c.score).toBeLessThanOrEqual(100); }
  });
  it('self-report alone can lift a behavior but never to "Likely" from one answer', () => {
    const cs = scoreConditions([], [], { fomo: 3 });
    const f = cs.find((c) => c.behavior.key === 'fomo')!;
    expect(f.score).toBe(51); expect(f.band).toBe('possible'); expect(f.source).toBe('self-report');
  });
  it('small samples scale detected evidence down', () => {
    const mk = (n: number) => Array.from({ length: n }, (_, i) => trade({ id: `x${i}`, openTime: `2025-04-01T${String(8 + i).padStart(2, '0')}:00:00.000Z`, closeTime: `2025-04-01T${String(8 + i).padStart(2, '0')}:30:00.000Z`, netPnl: 1 }));
    const few = mk(5), many = mk(5);
    const plan = { ...DEFAULT_PLAN, maxTradesPerDay: 2 };
    const a = scoreConditions(few, detectAlerts(few, plan), {}).find((c) => c.behavior.key === 'overtrading')!;
    const b = scoreConditions(many, detectAlerts(many, plan), {}).find((c) => c.behavior.key === 'overtrading')!;
    expect(a.score).toBe(b.score);
    expect(a.score).toBeLessThan(60);
  });
});

describe('diagnose', () => {
  it('returns no health score with no information', () => {
    const d = diagnose([], [], DEFAULT_PLAN, {});
    expect(d.mode).toBe('none'); expect(d.health).toBeNull();
  });
  it('produces a diagnosis, prescriptions and a plan for sample records', () => {
    const ts = sample();
    const d = diagnose(ts, detectAlerts(ts, DEFAULT_PLAN), DEFAULT_PLAN, {});
    expect(d.mode).toBe('records'); expect(d.health).not.toBeNull();
    expect(d.vitals.length).toBeGreaterThan(3);
    expect(d.plan.length).toBeGreaterThan(2);
    expect(d.caveats.join(' ')).toMatch(/not financial advice/);
  });
  it('flags a losing inverted pattern as a concern vital', () => {
    const ts = Array.from({ length: 40 }, (_, i) => trade({ id: `y${i}`, openTime: `2025-04-${String(1 + Math.floor(i / 4)).padStart(2, '0')}T${String(8 + (i % 4) * 2).padStart(2, '0')}:00:00.000Z`, closeTime: `2025-04-${String(1 + Math.floor(i / 4)).padStart(2, '0')}T${String(9 + (i % 4) * 2).padStart(2, '0')}:00:00.000Z`, netPnl: i % 4 === 0 ? -80 : 20 }));
    const v = computeVitals(ts, { ...DEFAULT_PLAN, startingBalance: 10000 });
    expect(v.find((x) => x.key === 'expectancy')!.status).toBe('concern');
    const d = diagnose(ts, detectAlerts(ts, DEFAULT_PLAN), { ...DEFAULT_PLAN, startingBalance: 10000 }, {});
    expect(d.conditions.find((c) => c.behavior.key === 'inverted_rr')!.band).toBe('likely');
  });
});
