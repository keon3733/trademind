import { describe, it, expect } from 'vitest';
import { detectAlerts, applyFeedback } from './behavior';
import { computeDiscipline } from './discipline';
import { checkProtection } from './protection';
import { compareCompliance } from './lab';
import { buildReview } from './review';
import { DEFAULT_PLAN } from './types';
import { trade } from './testutil';

const plan = { ...DEFAULT_PLAN, maxTradesPerDay: 3 };
const at = (h: number, m = 0) => `2025-04-02T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00.000Z`;

describe('overtrading', () => {
  it('fires above the daily limit with evidence', () => {
    const ts = [8, 9, 10, 11].map((h) => trade({ openTime: at(h), closeTime: at(h, 30), netPnl: 10 }));
    const a = detectAlerts(ts, plan).find((x) => x.rule === 'overtrading');
    expect(a).toBeDefined();
    expect(a!.evidence[0]).toMatch(/4 trades/);
    expect(a!.action).toBeTruthy();
    expect(a!.tradeIds).toHaveLength(4);
  });
  it('does not fire at the limit', () => {
    const ts = [8, 9, 10].map((h) => trade({ openTime: at(h), closeTime: at(h, 30) }));
    expect(detectAlerts(ts, plan).some((x) => x.rule === 'overtrading')).toBe(false);
  });
});

describe('revenge and oversizing', () => {
  const loss = trade({ openTime: at(8), closeTime: at(8, 30), netPnl: -80, size: 1 });
  it('flags quick, larger re-entry after a loss', () => {
    const next = trade({ openTime: at(8, 40), closeTime: at(9), size: 2 });
    const alerts = detectAlerts([loss, next], plan);
    expect(alerts.find((a) => a.rule === 'revenge')?.confidence).toBe('medium');
    expect(alerts.some((a) => a.rule === 'oversize')).toBe(true);
  });
  it('does not flag a re-entry after the window or after a win', () => {
    const late = trade({ openTime: at(10), closeTime: at(11), size: 1 });
    expect(detectAlerts([loss, late], plan).some((a) => a.rule === 'revenge')).toBe(false);
    const win = trade({ openTime: at(8), closeTime: at(8, 30), netPnl: 50 });
    const quick = trade({ openTime: at(8, 35), closeTime: at(9) });
    expect(detectAlerts([win, quick], plan).some((a) => a.rule === 'revenge')).toBe(false);
  });
  it('never infers emotion from P&L alone: low confidence without corroboration', () => {
    const next = trade({ openTime: at(8, 40), closeTime: at(9), size: 1 });
    const a = detectAlerts([loss, next], plan).find((x) => x.rule === 'revenge')!;
    expect(a.confidence).toBe('low');
    expect(a.provenance).toBe('inferred');
  });
  it('uses self-reported tags with high confidence', () => {
    const next = trade({ openTime: at(8, 40), closeTime: at(9), tags: ['Revenge'] });
    const a = detectAlerts([loss, next], plan).find((x) => x.rule === 'revenge')!;
    expect(a.confidence).toBe('high');
    expect(a.provenance).toBe('self_reported');
  });
});

describe('FOMO is self-reported only', () => {
  it('does not appear without a tag', () => {
    expect(detectAlerts([trade({ netPnl: -10 })], plan).some((a) => a.rule === 'fomo')).toBe(false);
  });
  it('appears when tagged', () => {
    expect(detectAlerts([trade({ tags: ['FOMO'] })], plan).some((a) => a.rule === 'fomo')).toBe(true);
  });
});

describe('stop-loss behaviour', () => {
  it('flags a widened stop on a buy', () => {
    const t = trade({ stopLoss: 1.09, finalStopLoss: 1.08 });
    expect(detectAlerts([t], plan).some((a) => a.rule === 'stop_moved')).toBe(true);
  });
  it('does not flag a tightened stop', () => {
    const t = trade({ stopLoss: 1.09, finalStopLoss: 1.095 });
    expect(detectAlerts([t], plan).some((a) => a.rule === 'stop_moved')).toBe(false);
  });
  it('flags a removed stop', () => {
    expect(detectAlerts([trade({ stopLoss: 1.09, stopRemoved: true })], plan).some((a) => a.rule === 'stop_moved')).toBe(true);
  });
});

describe('sessions and correlated exposure', () => {
  it('flags trades outside allowed sessions', () => {
    const t = trade({ openTime: at(2), closeTime: at(3) }); // Asia
    expect(detectAlerts([t], plan).some((a) => a.rule === 'outside_session')).toBe(true);
  });
  it('flags many same-direction positions on one currency', () => {
    const ts = ['EURUSD', 'EURJPY', 'EURGBP'].map((i, k) => trade({ instrument: i, openTime: at(8, k), closeTime: at(12) }));
    expect(detectAlerts(ts, plan).some((a) => a.rule === 'correlated_exposure')).toBe(true);
  });
});

describe('alert feedback', () => {
  it('hides dismissed alerts but keeps confirmed ones', () => {
    const ts = [8, 9, 10, 11].map((h) => trade({ openTime: at(h), closeTime: at(h, 30) }));
    const alerts = detectAlerts(ts, plan);
    const id = alerts[0].id;
    expect(applyFeedback(alerts, [{ alertId: id, status: 'dismissed' }]).some((x) => x.alert.id === id)).toBe(false);
    expect(applyFeedback(alerts, [{ alertId: id, status: 'confirmed' }]).find((x) => x.alert.id === id)?.feedback?.status).toBe('confirmed');
  });
  it('alert ids are stable across recomputation', () => {
    const ts = [8, 9, 10, 11].map((h) => trade({ id: `x${h}`, openTime: at(h), closeTime: at(h, 30) }));
    expect(detectAlerts(ts, plan).map((a) => a.id)).toEqual(detectAlerts(ts, plan).map((a) => a.id));
  });
});

describe('discipline score', () => {
  it('is null with no data and bounded 0–100', () => {
    expect(computeDiscipline([], plan, []).score).toBeNull();
    const ts = [trade({ followedPlan: true, strategy: 'BO', stopLoss: 1 })];
    const s = computeDiscipline(ts, plan, detectAlerts(ts, plan)).score!;
    expect(s).toBeGreaterThanOrEqual(0);
    expect(s).toBeLessThanOrEqual(100);
  });
  it('lists a reason for every deduction and renormalizes weights', () => {
    const ts = [
      trade({ followedPlan: false, strategy: 'BO' }),
      trade({ followedPlan: true, strategy: 'BO', stopLoss: 1 }),
    ];
    const r = computeDiscipline(ts, plan, detectAlerts(ts, plan));
    expect(r.components.find((c) => c.key === 'plan')!.deductions[0].reason).toMatch(/1 of 2/);
    expect(r.components.find((c) => c.key === 'risk')!.deductions[0].reason).toMatch(/no stop/);
    expect(r.components.reduce((s, c) => s + c.weight, 0)).toBeCloseTo(1);
    expect(r.note).toMatch(/not scientifically validated/);
  });
  it('drops components that have no data', () => {
    const r = computeDiscipline([trade({ strategy: 'BO', stopLoss: 1 })], plan, []);
    expect(r.components.find((c) => c.key === 'plan')!.score).toBeNull();
    expect(r.components.find((c) => c.key === 'plan')!.weight).toBe(0);
  });
});

describe('session protection', () => {
  const now = new Date('2025-04-02T10:30:00Z');
  it('blocks after the daily trade limit', () => {
    const ts = [8, 9, 10].map((h) => trade({ openTime: at(h), closeTime: at(h, 20), netPnl: 5 }));
    expect(checkProtection(ts, plan, now).status).toBe('blocked');
  });
  it('blocks at the daily loss limit and warns at 70%', () => {
    const p = { ...plan, maxTradesPerDay: 10, maxDailyLoss: 100 };
    const lose = (amt: number) => [trade({ openTime: at(8), closeTime: at(9), netPnl: amt })];
    expect(checkProtection(lose(-100), p, now).status).toBe('blocked');
    expect(checkProtection(lose(-75), p, now).status).toBe('warn');
    expect(checkProtection(lose(-10), p, now).status).toBe('ok');
  });
  it('enforces a cooldown after consecutive losses', () => {
    const p = { ...plan, maxTradesPerDay: 10, cooldownAfterConsecutiveLosses: 2, cooldownMinutes: 60 };
    const ts = [trade({ openTime: at(9), closeTime: at(9, 40), netPnl: -10 }), trade({ openTime: at(9, 45), closeTime: at(10, 10), netPnl: -10 })];
    const r = checkProtection(ts, p, now);
    expect(r.status).toBe('blocked');
    expect(r.cooldownUntil).toBeDefined();
  });
  it('respects a voluntary lock', () => {
    const r = checkProtection([], plan, now, { lockedUntil: '2025-04-02T12:00:00Z' });
    expect(r.status).toBe('blocked');
  });
});

describe('rule-following lab', () => {
  it('splits trades and warns on small samples', () => {
    const ts = [
      trade({ followedPlan: true, netPnl: 50 }), trade({ followedPlan: true, netPnl: 30 }),
      trade({ followedPlan: false, netPnl: -40 }), trade({ followedPlan: null, netPnl: 5 }),
    ];
    const r = compareCompliance(ts);
    expect(r.followed.metrics.trades).toBe(2);
    expect(r.broken.metrics.trades).toBe(1);
    expect(r.unrecorded).toBe(1);
    expect(r.followed.warning).toMatch(/too few/);
    expect(r.caveat).toMatch(/do not prove/);
  });
});

describe('post-session review', () => {
  it('summarizes compliance and picks a goal', () => {
    const ts = [8, 9, 10, 11].map((h, i) => trade({ openTime: at(h), closeTime: at(h, 30), followedPlan: i % 2 === 0, netPnl: i % 2 ? -20 : 40 }));
    const r = buildReview(ts, detectAlerts(ts, plan));
    expect(r.tradesTaken).toBe(4);
    expect(r.followed).toBe(2);
    expect(r.nextGoal).toMatch(/daily trade limit/);
    expect(r.bestExecuted).not.toBeNull();
  });
});
