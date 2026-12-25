import type { Alert, Trade, TradingPlan } from './types';
import { dayKey, sessionOf } from './sessions';
import { isJournaled } from './behavior';

/**
 * Discipline score (0–100). Weights are PROVISIONAL defaults and user-configurable;
 * the score is a self-improvement aid and has not been scientifically validated.
 * Components without enough data are excluded and the remaining weights renormalized.
 */

export type ComponentKey = 'plan' | 'risk' | 'impulse' | 'limits' | 'journal';

export const DEFAULT_WEIGHTS: Record<ComponentKey, number> = {
  plan: 0.3,
  risk: 0.25,
  impulse: 0.2,
  limits: 0.15,
  journal: 0.1,
};

export interface Deduction { reason: string; points: number }
export interface ScoreComponent {
  key: ComponentKey;
  label: string;
  score: number | null; // null = no data
  weight: number; // effective (normalized) weight
  deductions: Deduction[];
}
export interface DisciplineResult {
  score: number | null;
  components: ScoreComponent[];
  note: string;
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

export function computeDiscipline(
  trades: Trade[],
  plan: TradingPlan,
  alerts: Alert[],
  weights: Record<ComponentKey, number> = DEFAULT_WEIGHTS,
): DisciplineResult {
  const n = trades.length;
  const comps: ScoreComponent[] = [];

  // Plan adherence: share of answered trades that followed the plan
  {
    const known = trades.filter((t) => t.followedPlan !== null && t.followedPlan !== undefined);
    const broken = known.filter((t) => t.followedPlan === false);
    comps.push({
      key: 'plan', label: 'Plan adherence',
      score: known.length ? clamp((100 * (known.length - broken.length)) / known.length) : null,
      weight: 0,
      deductions: broken.length ? [{ reason: `${broken.length} of ${known.length} recorded trades broke the plan`, points: Math.round((100 * broken.length) / known.length) }] : [],
    });
  }

  // Risk management
  {
    const d: Deduction[] = [];
    const noStop = trades.filter((t) => t.stopLoss == null).length;
    if (noStop) d.push({ reason: `${noStop} trade(s) had no stop-loss recorded`, points: Math.min(40, noStop * 10) });
    const overRisk = trades.filter((t) => t.plannedRisk && t.plannedRisk > (plan.startingBalance * plan.maxRiskPerTradePct) / 100).length;
    if (overRisk) d.push({ reason: `${overRisk} trade(s) risked more than ${plan.maxRiskPerTradePct}% of equity`, points: Math.min(40, overRisk * 10) });
    const moved = alerts.filter((a) => a.rule === 'stop_moved').length;
    if (moved) d.push({ reason: `${moved} stop-loss widened or removed`, points: Math.min(30, moved * 15) });
    const loss = dailyLosses(trades).filter(([, v]) => v > plan.maxDailyLoss);
    if (loss.length) d.push({ reason: `Daily loss limit exceeded on ${loss.length} day(s)`, points: Math.min(40, loss.length * 15) });
    comps.push({ key: 'risk', label: 'Risk management', score: n ? clamp(100 - sum(d)) : null, weight: 0, deductions: d });
  }

  // Impulsive-entry control
  {
    const d: Deduction[] = [];
    for (const [rule, label] of [['revenge', 'rapid re-entry after a loss'], ['oversize', 'larger size after a loss'], ['fomo', 'self-reported FOMO entries']] as const) {
      const count = alerts.filter((a) => a.rule === rule).length;
      if (count) d.push({ reason: `${count} ${label}`, points: Math.min(30, count * 8) });
    }
    comps.push({ key: 'impulse', label: 'Impulsive-entry control', score: n ? clamp(100 - sum(d)) : null, weight: 0, deductions: d });
  }

  // Session and trade-limit compliance
  {
    const d: Deduction[] = [];
    const over = alerts.filter((a) => a.rule === 'overtrading').length;
    if (over) d.push({ reason: `Trade limit exceeded on ${over} day(s)`, points: Math.min(50, over * 15) });
    const outside = trades.filter((t) => !plan.allowedSessions.includes(t.session ?? sessionOf(t.openTime))).length;
    if (outside) d.push({ reason: `${outside} trade(s) outside planned sessions`, points: Math.min(40, outside * 5) });
    comps.push({ key: 'limits', label: 'Session & trade limits', score: n ? clamp(100 - sum(d)) : null, weight: 0, deductions: d });
  }

  // Journal completion
  {
    const done = trades.filter(isJournaled).length;
    const missing = n - done;
    comps.push({
      key: 'journal', label: 'Journal completion',
      score: n ? clamp((100 * done) / n) : null, weight: 0,
      deductions: missing ? [{ reason: `${missing} of ${n} trades missing strategy or plan check`, points: Math.round((100 * missing) / n) }] : [],
    });
  }

  const active = comps.filter((c) => c.score !== null);
  const totalW = active.reduce((s, c) => s + weights[c.key], 0);
  for (const c of comps) c.weight = c.score !== null && totalW > 0 ? weights[c.key] / totalW : 0;
  const score = active.length && totalW > 0 ? clamp(active.reduce((s, c) => s + c.score! * c.weight, 0)) : null;

  return {
    score,
    components: comps,
    note: 'Provisional weights; not scientifically validated. Use as a trend, not a verdict.',
  };
}

const sum = (d: Deduction[]) => d.reduce((s, x) => s + x.points, 0);

export function dailyLosses(trades: Trade[]): [string, number][] {
  const m = new Map<string, number>();
  for (const t of trades) m.set(dayKey(t.closeTime), (m.get(dayKey(t.closeTime)) ?? 0) + t.netPnl);
  return [...m.entries()].map(([d, v]) => [d, v < 0 ? -v : 0] as [string, number]);
}
