import type { Alert, Trade } from './types';
import { computeMetrics, mergePartials, round2 } from './metrics';
import { WEEKDAYS } from './sessions';

export const RULE_LABELS: Record<string, string> = {
  overtrading: 'Overtrading',
  revenge: 'Revenge-style re-entry',
  oversize: 'Oversizing after a loss',
  fomo: 'FOMO / late entry',
  stop_moved: 'Stop-loss widened or removed',
  win_streak_overtrading: 'Overtrading after a winning streak',
  strategy_hopping: 'Strategy hopping',
  outside_session: 'Trading outside planned sessions',
  repeated_violations: 'Repeated rule violations',
  cut_winners: 'Cutting winners early',
  held_losers: 'Holding losers beyond plan',
  correlated_exposure: 'Correlated exposure',
  missing_journal: 'Incomplete journaling',
  averaging_down: 'Averaging down into losers',
  inverted_rr: 'Small wins, big losses',
};

export const ruleLabel = (rule: string) => RULE_LABELS[rule] ?? rule;

export interface WeekSummary {
  weekStart: string; // Monday, yyyy-mm-dd
  days: { label: string; pnl: number; trades: number }[]; // Mon..Sun
  pnl: number;
  prevPnl: number;
  /** change in weekly P&L as % of starting balance; null without a balance */
  changePctOfBalance: number | null;
  trades: number;
}

const DAY = 86400000;
const mondayOf = (ms: number) => {
  const d = new Date(ms);
  const dow = (d.getUTCDay() + 6) % 7; // Mon=0
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - dow * DAY;
};

/** Summarises the calendar week (Mon–Sun, UTC) that contains the most recent trade. */
export function weeklySummary(input: Trade[], startingBalance = 0): WeekSummary | null {
  const trades = mergePartials(input);
  if (!trades.length) return null;
  const last = Math.max(...trades.map((t) => Date.parse(t.closeTime)));
  const start = mondayOf(last);
  const inWeek = (t: Trade, s: number) => {
    const c = Date.parse(t.closeTime);
    return c >= s && c < s + 7 * DAY;
  };
  const cur = trades.filter((t) => inWeek(t, start));
  const prev = trades.filter((t) => inWeek(t, start - 7 * DAY));
  const days = Array.from({ length: 7 }, (_, i) => {
    const s = start + i * DAY;
    const ts = cur.filter((t) => Date.parse(t.closeTime) >= s && Date.parse(t.closeTime) < s + DAY);
    return { label: WEEKDAYS[(i + 1) % 7], pnl: round2(ts.reduce((a, t) => a + t.netPnl, 0)), trades: ts.length };
  });
  const pnl = round2(cur.reduce((a, t) => a + t.netPnl, 0));
  const prevPnl = round2(prev.reduce((a, t) => a + t.netPnl, 0));
  return {
    weekStart: new Date(start).toISOString().slice(0, 10),
    days,
    pnl,
    prevPnl,
    changePctOfBalance: startingBalance > 0 ? ((pnl - prevPnl) / startingBalance) * 100 : null,
    trades: cur.length,
  };
}

export interface Opportunity {
  title: string;
  body: string;
  rule: string | null;
  cost: number; // money lost on the flagged trades (>= 0)
  flaggedTrades: number;
}

/**
 * Highest-impact improvement opportunity, chosen deterministically:
 * the alert pattern whose flagged trades lost the most money in total.
 * This is an association in the trader's own history — it is worded that way on purpose.
 */
export function topOpportunity(trades: Trade[], alerts: Alert[]): Opportunity {
  const byId = new Map(trades.map((t) => [t.id, t]));
  const groups = new Map<string, { ids: Set<string>; alerts: number }>();
  for (const a of alerts) {
    const g = groups.get(a.rule) ?? { ids: new Set<string>(), alerts: 0 };
    a.tradeIds.forEach((id) => g.ids.add(id));
    g.alerts++;
    groups.set(a.rule, g);
  }
  let best: { rule: string; cost: number; n: number; alerts: number } | null = null;
  for (const [rule, g] of groups) {
    const flagged = [...g.ids].map((id) => byId.get(id)).filter((t): t is Trade => !!t);
    const cost = flagged.reduce((s, t) => s + (t.netPnl < 0 ? -t.netPnl : 0), 0);
    if (!best || cost > best.cost || (cost === best.cost && g.alerts > best.alerts)) {
      best = { rule, cost: round2(cost), n: flagged.length, alerts: g.alerts };
    }
  }
  if (best && best.n > 0) {
    return {
      title: `Reduce: ${ruleLabel(best.rule).toLowerCase()}`,
      body: `${best.alerts} alert${best.alerts === 1 ? '' : 's'} touched ${best.n} trade${best.n === 1 ? '' : 's'}; the losing ones among them total ${best.cost.toFixed(2)}. This is an association in your history, not proof of cause.`,
      rule: best.rule,
      cost: best.cost,
      flaggedTrades: best.n,
    };
  }
  const unjournaled = trades.filter((t) => t.followedPlan == null).length;
  if (trades.length && unjournaled / trades.length > 0.2) {
    return {
      title: 'Record plan compliance on every trade',
      body: `${unjournaled} of ${trades.length} trades have no plan-compliance answer, so the discipline score and Rule-following Lab can't see them.`,
      rule: null, cost: 0, flaggedTrades: 0,
    };
  }
  const m = computeMetrics(trades);
  return {
    title: trades.length ? 'No standout pattern right now' : 'Add trades to get insights',
    body: trades.length
      ? `No behavioral alerts are open across ${m.trades} trades. Keep logging so patterns can surface.`
      : 'Import a trade history or add trades manually to see where the biggest improvement lies.',
    rule: null, cost: 0, flaggedTrades: 0,
  };
}
