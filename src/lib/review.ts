import type { Alert, Trade } from './types';
import { computeMetrics, rMultiple } from './metrics';

export interface SessionReview {
  tradesTaken: number;
  followed: number;
  broken: number;
  unrecorded: number;
  netPnl: number;
  alerts: Alert[];
  avoidableMistakes: { trade: Trade; reason: string }[];
  bestExecuted: Trade | null;
  processVsResult: string;
  nextGoal: string;
}

/** Deterministic post-session review. Advisory only. */
export function buildReview(trades: Trade[], alerts: Alert[]): SessionReview {
  const followed = trades.filter((t) => t.followedPlan === true);
  const broken = trades.filter((t) => t.followedPlan === false);
  const unrecorded = trades.length - followed.length - broken.length;
  const m = computeMetrics(trades);

  const mistakes = broken
    .map((t) => ({ trade: t, reason: t.netPnl < 0 ? 'Rule-breaking trade that lost money' : 'Rule-breaking trade (won, but off-plan)' }))
    .sort((a, b) => a.trade.netPnl - b.trade.netPnl)
    .slice(0, 3);

  const best = [...followed].sort((a, b) => (rMultiple(b) ?? b.netPnl) - (rMultiple(a) ?? a.netPnl))[0] ?? null;

  let processVsResult = 'Not enough plan-compliance data to compare process and result.';
  if (followed.length && broken.length) {
    const f = computeMetrics(followed), b = computeMetrics(broken);
    processVsResult = `Rule-following trades: ${f.netPnl >= 0 ? '+' : ''}${f.netPnl} net over ${followed.length}; rule-breaking: ${b.netPnl >= 0 ? '+' : ''}${b.netPnl} over ${broken.length}. A single session is a small sample — it shows what happened, not what will happen.`;
  } else if (trades.length) {
    processVsResult = `Result: ${m.netPnl >= 0 ? '+' : ''}${m.netPnl} net. A good process can still lose and a poor one can still win; judge by rule-following first.`;
  }

  let nextGoal = 'Complete the pre-trade checklist before every entry.';
  const rules = alerts.map((a) => a.rule);
  if (rules.includes('overtrading')) nextGoal = 'Stop trading once you reach your daily trade limit.';
  else if (rules.includes('revenge')) nextGoal = 'After any loss, wait out your full cooldown before the next entry.';
  else if (rules.includes('stop_moved')) nextGoal = 'Do not move or remove a stop-loss after entry.';
  else if (broken.length) nextGoal = 'Take only trades that satisfy every item on your checklist.';
  else if (unrecorded > 0) nextGoal = 'Record plan compliance for every trade right after it closes.';

  return {
    tradesTaken: trades.length,
    followed: followed.length,
    broken: broken.length,
    unrecorded,
    netPnl: m.netPnl,
    alerts,
    avoidableMistakes: mistakes,
    bestExecuted: best,
    processVsResult,
    nextGoal,
  };
}
