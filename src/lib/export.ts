import type { Trade } from './types';

const COLS: [string, (t: Trade) => unknown][] = [
  ['id', (t) => t.id],
  ['account', (t) => t.account],
  ['instrument', (t) => t.instrument],
  ['direction', (t) => t.direction],
  ['open_time', (t) => t.openTime],
  ['close_time', (t) => t.closeTime],
  ['entry', (t) => t.entry],
  ['exit', (t) => t.exit],
  ['size', (t) => t.size],
  ['gross_pnl', (t) => t.grossPnl],
  ['fees', (t) => t.fees],
  ['net_pnl', (t) => t.netPnl],
  ['stop_loss', (t) => t.stopLoss],
  ['target', (t) => t.target],
  ['planned_risk', (t) => t.plannedRisk],
  ['strategy', (t) => t.strategy],
  ['setup', (t) => t.setup],
  ['session', (t) => t.session],
  ['followed_plan', (t) => t.followedPlan],
  ['emotion_self_reported', (t) => t.emotion],
  ['tags', (t) => t.tags.join('|')],
  ['notes', (t) => t.notes],
  ['source', (t) => t.source],
  ['verified', (t) => t.verified],
];

/** Spreadsheet-safe CSV: quotes fields and neutralises formula injection (= + - @ at the start of text). */
export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function tradesToCsv(trades: Trade[]): string {
  const head = COLS.map(([h]) => h).join(',');
  const rows = trades.map((t) => COLS.map(([, f]) => csvCell(f(t))).join(','));
  return [head, ...rows].join('\n');
}
