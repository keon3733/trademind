import type { Direction, NotebookEntry, Trade, TradingPlan } from './types';
import { normalizeInstrument } from './csv';
import { EMPTY_FORM, validateManualTrade, type ManualForm } from './manual';
import { dayKey } from './sessions';

/** Contract size for instruments where P&L in account currency (USD) can be estimated safely. */
export function contractSize(instrument: string): number | null {
  const s = normalizeInstrument(instrument);
  if (s === 'XAUUSD') return 100; // 1 lot = 100 oz
  if (/^[A-Z]{3}USD$/.test(s) && s !== 'USDUSD') return 100000; // EURUSD, GBPUSD, AUDUSD, ...
  return null; // USDJPY, crosses, indices: the user types the P&L
}

/** Estimated gross P&L in USD, or null when the instrument is not supported. */
export function estimatePnl(instrument: string, direction: Direction, entry: number, exit: number, size: number): number | null {
  const c = contractSize(instrument);
  if (c === null || ![entry, exit, size].every(Number.isFinite)) return null;
  return Math.round((direction === 'buy' ? exit - entry : entry - exit) * size * c * 100) / 100;
}

export interface EntryForm {
  account: string; instrument: string; direction: string; open: string; entry: string; size: string;
  stop: string; target: string; risk: string; strategy: string; setup: string; thesis: string; emotion: string;
  followed: '' | 'yes' | 'no'; tags: string[];
}

export const nowLocal = () => new Date().toISOString().slice(0, 16);

export const EMPTY_ENTRY: EntryForm = {
  account: 'Main account', instrument: '', direction: 'buy', open: '', entry: '', size: '', stop: '', target: '', risk: '',
  strategy: '', setup: '', thesis: '', emotion: '', followed: '', tags: [],
};

const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(/,/g, '')));
const ok = (v: number | null) => v !== null && Number.isFinite(v);
const iso = (s: string) => {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return null;
  const d = new Date(`${s.slice(0, 16)}:00Z`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

export type EntryErrors = Partial<Record<keyof EntryForm, string>>;

export function validateEntry(f: EntryForm): { errors: EntryErrors; entry: Omit<NotebookEntry, 'id' | 'createdAt'> | null } {
  const e: EntryErrors = {};
  const instrument = normalizeInstrument(f.instrument);
  if (!instrument) e.instrument = 'Enter an instrument, e.g. EURUSD.';
  else if (instrument.length > 20) e.instrument = 'Instrument is too long.';
  if (!f.account.trim()) e.account = 'Choose or name an account.';
  if (!['buy', 'sell'].includes(f.direction)) e.direction = 'Choose buy or sell.';
  const open = iso(f.open);
  if (!open) e.open = 'Enter the open time.';
  const entry = num(f.entry), size = num(f.size), stop = num(f.stop), target = num(f.target), risk = num(f.risk);
  if (!ok(entry)) e.entry = 'Enter a number.';
  if (!ok(size) || size! <= 0) e.size = 'Size must be greater than 0.';
  if (stop !== null && !ok(stop)) e.stop = 'Enter a number.';
  if (target !== null && !ok(target)) e.target = 'Enter a number.';
  if (risk !== null && (!ok(risk) || risk <= 0)) e.risk = 'Planned risk must be greater than 0.';
  if (f.thesis.length > 5000) e.thesis = 'Notes are limited to 5,000 characters.';
  if (ok(entry) && ok(stop) && stop === entry) e.stop = 'The stop cannot equal the entry.';
  if (ok(entry) && ok(stop) && ['buy', 'sell'].includes(f.direction)) {
    if (f.direction === 'buy' && stop! > entry!) e.stop = 'For a buy, the stop is below the entry.';
    if (f.direction === 'sell' && stop! < entry!) e.stop = 'For a sell, the stop is above the entry.';
  }
  if (ok(entry) && ok(target) && ['buy', 'sell'].includes(f.direction)) {
    if (f.direction === 'buy' && target! < entry!) e.target = 'For a buy, the target is above the entry.';
    if (f.direction === 'sell' && target! > entry!) e.target = 'For a sell, the target is below the entry.';
  }
  if (Object.keys(e).length) return { errors: e, entry: null };

  // If the trader gave a stop but no planned risk, estimate it where the instrument allows.
  let plannedRisk = risk;
  if (plannedRisk === null && stop !== null) {
    const est = estimatePnl(instrument, f.direction as Direction, entry!, stop, size!);
    if (est !== null && est !== 0) plannedRisk = Math.abs(est);
  }
  return {
    errors: {},
    entry: {
      account: f.account.trim(), instrument, direction: f.direction as Direction, openTime: open!, entry: entry!, size: size!,
      stopLoss: stop, target, plannedRisk,
      strategy: f.strategy.trim() || null, setup: f.setup.trim() || null, thesis: f.thesis.trim() || null,
      emotion: f.emotion || null, followedPlan: f.followed === '' ? null : f.followed === 'yes', tags: f.tags,
      status: 'open', tradeId: null, closeNote: null,
    },
  };
}

export function entryToForm(n: NotebookEntry): EntryForm {
  return {
    account: n.account, instrument: n.instrument, direction: n.direction, open: n.openTime.slice(0, 16), entry: String(n.entry), size: String(n.size),
    stop: n.stopLoss == null ? '' : String(n.stopLoss), target: n.target == null ? '' : String(n.target), risk: n.plannedRisk == null ? '' : String(n.plannedRisk),
    strategy: n.strategy ?? '', setup: n.setup ?? '', thesis: n.thesis ?? '', emotion: n.emotion ?? '',
    followed: n.followedPlan == null ? '' : n.followedPlan ? 'yes' : 'no', tags: n.tags,
  };
}

/** Planned reward-to-risk from the entry, stop and target, or null. */
export function plannedRR(n: Pick<NotebookEntry, 'entry' | 'stopLoss' | 'target'>): number | null {
  if (n.stopLoss == null || n.target == null || n.entry === n.stopLoss) return null;
  return Math.round((Math.abs(n.target - n.entry) / Math.abs(n.entry - n.stopLoss)) * 100) / 100;
}

export interface CloseForm { exit: string; close: string; gross: string; fees: string; note: string; followed: '' | 'yes' | 'no' }
export const emptyClose = (): CloseForm => ({ exit: '', close: nowLocal(), gross: '', fees: '0', note: '', followed: '' });

/** Builds the real Trade from an open notebook entry plus the closing details, using the same validation as manual entry. */
export function closeToTrade(n: NotebookEntry, c: CloseForm): { errors: Partial<Record<keyof ManualForm, string>>; trade: Omit<Trade, 'id'> | null } {
  const notes = [n.thesis ? `Plan: ${n.thesis}` : '', c.note.trim() ? `Lesson: ${c.note.trim()}` : ''].filter(Boolean).join('\n\n');
  const form: ManualForm = {
    ...EMPTY_FORM,
    account: n.account, instrument: n.instrument, direction: n.direction,
    open: n.openTime.slice(0, 16), close: c.close, entry: String(n.entry), exit: c.exit, size: String(n.size),
    gross: c.gross, fees: c.fees, stop: n.stopLoss == null ? '' : String(n.stopLoss), target: n.target == null ? '' : String(n.target),
    risk: n.plannedRisk == null ? '' : String(n.plannedRisk), strategy: n.strategy ?? '', setup: n.setup ?? '',
    followed: c.followed !== '' ? c.followed : n.followedPlan == null ? '' : n.followedPlan ? 'yes' : 'no',
    emotion: n.emotion ?? '', tags: n.tags, notes,
  };
  return validateManualTrade(form);
}

export interface Heads { level: 'warn' | 'info'; text: string }

/** Gentle pre-trade warnings against the trader's own plan. Advisory only: nothing here can block an order. */
export function entryWarnings(f: EntryForm, plan: TradingPlan, trades: Trade[], open: NotebookEntry[], lockedUntil: string | null, now = new Date()): Heads[] {
  const out: Heads[] = [];
  const today = now.toISOString().slice(0, 10);
  const todayCount = trades.filter((t) => dayKey(t.openTime) === today).length + open.filter((o) => dayKey(o.openTime) === today).length;
  if (lockedUntil) out.push({ level: 'warn', text: `You locked this session until ${new Date(lockedUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.` });
  if (todayCount >= plan.maxTradesPerDay) out.push({ level: 'warn', text: `You already have ${todayCount} trades today. Your plan limit is ${plan.maxTradesPerDay}.` });
  const entry = num(f.entry), stop = num(f.stop), target = num(f.target);
  if (ok(entry) && ok(stop) && ok(target)) {
    const rr = plannedRR({ entry: entry!, stopLoss: stop, target });
    if (rr !== null && rr < 1) out.push({ level: 'warn', text: `Planned reward-to-risk is ${rr}. Winners smaller than losers need a high win rate.` });
  }
  if (!f.stop.trim()) out.push({ level: 'info', text: 'No stop-loss written. Decide where you are wrong before you enter.' });
  if (!f.thesis.trim()) out.push({ level: 'info', text: 'Write one line on why you are taking this trade.' });
  const risk = num(f.risk);
  if (ok(risk) && plan.startingBalance > 0 && (risk! / plan.startingBalance) * 100 > plan.maxRiskPerTradePct)
    out.push({ level: 'warn', text: `Planned risk is above your ${plan.maxRiskPerTradePct}% per-trade limit.` });
  const sameWay = open.filter((o) => o.instrument === normalizeInstrument(f.instrument) && o.direction === f.direction);
  if (f.instrument.trim() && sameWay.length) out.push({ level: 'warn', text: 'You already have an open entry on this instrument in the same direction. Adding to it is a different decision — write down why.' });
  return out;
}
