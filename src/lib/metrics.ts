import type { Trade } from './types';
import { weekday, sessionOf } from './sessions';

/**
 * CONVENTIONS (kept in one place so every screen agrees):
 * - All P&L figures are NET (after fees, commission and swap).
 * - A trade is break-even when |netPnl| <= breakEvenThreshold (default 0).
 * - Win rate = wins / (wins + losses). Break-even trades are excluded from the
 *   denominator and reported separately.
 * - Average loss is reported as a positive magnitude.
 * - Profit factor = gross profit / gross loss (net per-trade); null when there are no losses.
 * - Expectancy = total net P&L / total trades (break-even included).
 * - R multiple = netPnl / plannedRisk; only defined when plannedRisk > 0.
 * - Drawdown is measured on the equity curve (startingBalance + cumulative net P&L,
 *   ordered by close time) as peak-to-trough; pct is relative to the peak.
 * - Partial closes sharing a positionId are merged into one trade first.
 */

export interface Metrics {
  trades: number;
  wins: number;
  losses: number;
  breakeven: number;
  netPnl: number;
  grossProfit: number;
  grossLoss: number;
  winRate: number | null;
  avgWin: number | null;
  avgLoss: number | null;
  profitFactor: number | null;
  expectancy: number | null;
  expectancyR: number | null;
  avgR: number | null;
  rTrades: number;
  maxDrawdown: number;
  maxDrawdownPct: number;
  sample: SampleStrength;
}

export type SampleStrength = 'insufficient' | 'low' | 'moderate' | 'adequate';

export function sampleStrength(n: number): SampleStrength {
  if (n < 10) return 'insufficient';
  if (n < 30) return 'low';
  if (n < 100) return 'moderate';
  return 'adequate';
}

export function sampleWarning(n: number): string | null {
  switch (sampleStrength(n)) {
    case 'insufficient':
      return `Only ${n} trades — too few to draw conclusions.`;
    case 'low':
      return `${n} trades — treat results as tentative.`;
    default:
      return null;
  }
}

/** Merge partial closes (same positionId) into a single trade. */
export function mergePartials(trades: Trade[]): Trade[] {
  const out: Trade[] = [];
  const groups = new Map<string, Trade[]>();
  for (const t of trades) {
    if (t.positionId) {
      const k = `${t.account}|${t.positionId}`;
      (groups.get(k) ?? groups.set(k, []).get(k)!).push(t);
    } else out.push(t);
  }
  for (const parts of groups.values()) {
    if (parts.length === 1) {
      out.push(parts[0]);
      continue;
    }
    parts.sort((a, b) => a.closeTime.localeCompare(b.closeTime));
    const first = parts[0];
    const last = parts[parts.length - 1];
    const size = parts.reduce((s, p) => s + p.size, 0);
    out.push({
      ...first,
      closeTime: last.closeTime,
      size,
      exit: size ? parts.reduce((s, p) => s + p.exit * p.size, 0) / size : first.exit,
      grossPnl: parts.reduce((s, p) => s + p.grossPnl, 0),
      fees: parts.reduce((s, p) => s + p.fees, 0),
      netPnl: parts.reduce((s, p) => s + p.netPnl, 0),
      plannedRisk: first.plannedRisk ?? null,
      tags: [...new Set(parts.flatMap((p) => p.tags))],
    });
  }
  return out;
}

export const rMultiple = (t: Trade): number | null =>
  t.plannedRisk && t.plannedRisk > 0 ? t.netPnl / t.plannedRisk : null;

export function sortByClose(trades: Trade[]): Trade[] {
  return [...trades].sort((a, b) => a.closeTime.localeCompare(b.closeTime));
}

export function equityCurve(trades: Trade[], startingBalance = 0) {
  let eq = startingBalance;
  return sortByClose(trades).map((t) => {
    eq += t.netPnl;
    return { time: t.closeTime, equity: round2(eq), tradeId: t.id };
  });
}

export function drawdown(trades: Trade[], startingBalance = 0) {
  let eq = startingBalance;
  let peak = startingBalance;
  let maxDd = 0;
  let maxPct = 0;
  for (const t of sortByClose(trades)) {
    eq += t.netPnl;
    if (eq > peak) peak = eq;
    const dd = peak - eq;
    if (dd > maxDd) maxDd = dd;
    if (peak > 0 && dd / peak > maxPct) maxPct = dd / peak;
  }
  return { maxDrawdown: round2(maxDd), maxDrawdownPct: maxPct * 100 };
}

export function computeMetrics(
  input: Trade[],
  opts: { startingBalance?: number; breakEvenThreshold?: number } = {},
): Metrics {
  const be = opts.breakEvenThreshold ?? 0;
  const trades = mergePartials(input);
  let wins = 0, losses = 0, breakeven = 0, grossProfit = 0, grossLoss = 0, net = 0;
  let rSum = 0, rN = 0;
  for (const t of trades) {
    net += t.netPnl;
    if (Math.abs(t.netPnl) <= be) breakeven++;
    else if (t.netPnl > 0) { wins++; grossProfit += t.netPnl; }
    else { losses++; grossLoss += -t.netPnl; }
    const r = rMultiple(t);
    if (r !== null) { rSum += r; rN++; }
  }
  const n = trades.length;
  const dd = drawdown(trades, opts.startingBalance ?? 0);
  const avgR = rN ? rSum / rN : null;
  return {
    trades: n,
    wins, losses, breakeven,
    netPnl: round2(net),
    grossProfit: round2(grossProfit),
    grossLoss: round2(grossLoss),
    winRate: wins + losses ? wins / (wins + losses) : null,
    avgWin: wins ? grossProfit / wins : null,
    avgLoss: losses ? grossLoss / losses : null,
    profitFactor: grossLoss > 0 ? grossProfit / grossLoss : null,
    expectancy: n ? net / n : null,
    expectancyR: avgR,
    avgR,
    rTrades: rN,
    ...dd,
    sample: sampleStrength(n),
  };
}

export function groupMetrics(
  trades: Trade[],
  keyFn: (t: Trade) => string,
  opts?: Parameters<typeof computeMetrics>[1],
) {
  const groups = new Map<string, Trade[]>();
  for (const t of mergePartials(trades)) {
    const k = keyFn(t) || 'Unspecified';
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(t);
  }
  return [...groups.entries()]
    .map(([key, ts]) => ({ key, metrics: computeMetrics(ts, opts) }))
    .sort((a, b) => b.metrics.netPnl - a.metrics.netPnl);
}

export const by = {
  instrument: (t: Trade) => t.instrument,
  setup: (t: Trade) => t.setup ?? t.strategy ?? '',
  strategy: (t: Trade) => t.strategy ?? '',
  session: (t: Trade) => t.session ?? sessionOf(t.openTime),
  weekday: (t: Trade) => weekday(t.openTime),
  compliance: (t: Trade) =>
    t.followedPlan === true ? 'Followed rules' : t.followedPlan === false ? 'Broke rules' : 'Not recorded',
  riskSize: (t: Trade) => {
    if (!t.plannedRisk) return 'Unknown risk';
    return t.plannedRisk < 50 ? '< $50' : t.plannedRisk < 150 ? '$50–150' : '> $150';
  },
};

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}
