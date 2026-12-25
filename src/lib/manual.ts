import type { Trade } from './types';
import { normalizeInstrument } from './csv';

export interface ManualForm {
  account: string; instrument: string; direction: string; open: string; close: string;
  entry: string; exit: string; size: string; gross: string; fees: string;
  stop: string; target: string; risk: string; strategy: string; setup: string; session: string;
  followed: '' | 'yes' | 'no'; emotion: string; tags: string[]; notes: string;
}

export const EMPTY_FORM: ManualForm = {
  account: 'Main account', instrument: '', direction: 'buy', open: '', close: '', entry: '', exit: '', size: '',
  gross: '', fees: '0', stop: '', target: '', risk: '', strategy: '', setup: '', session: '', followed: '', emotion: '', tags: [], notes: '',
};

const n = (s: string) => (s.trim() === '' ? null : Number(s.replace(/,/g, '')));
const isNum = (v: number | null) => v !== null && Number.isFinite(v);
/** datetime-local values are entered and stored as UTC. */
const iso = (s: string) => {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return null;
  const d = new Date(`${s.slice(0, 16)}:00Z`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

export function validateManualTrade(f: ManualForm): { errors: Partial<Record<keyof ManualForm, string>>; trade: Omit<Trade, 'id'> | null } {
  const e: Partial<Record<keyof ManualForm, string>> = {};
  const instrument = normalizeInstrument(f.instrument);
  if (!instrument) e.instrument = 'Enter an instrument, e.g. EURUSD.';
  else if (instrument.length > 20) e.instrument = 'Instrument is too long.';
  if (!f.account.trim()) e.account = 'Choose or name an account.';
  if (!['buy', 'sell'].includes(f.direction)) e.direction = 'Choose buy or sell.';
  const open = iso(f.open), close = iso(f.close);
  if (!open) e.open = 'Enter the open time.';
  if (!close) e.close = 'Enter the close time.';
  if (open && close && close < open) e.close = 'Close time is before open time.';
  if (close && Date.parse(close) > Date.now() + 5 * 60000) e.close = 'Close time is in the future.';
  const entry = n(f.entry), exit = n(f.exit), size = n(f.size), gross = n(f.gross), fees = n(f.fees) ?? 0;
  if (!isNum(entry)) e.entry = 'Enter a number.';
  if (!isNum(exit)) e.exit = 'Enter a number.';
  if (!isNum(size) || size! <= 0) e.size = 'Size must be greater than 0.';
  if (!isNum(gross)) e.gross = 'Enter profit/loss before costs (negative for a loss).';
  if (!isNum(fees) || fees < 0) e.fees = 'Costs are a positive number (0 if none).';
  const stop = n(f.stop), target = n(f.target), risk = n(f.risk);
  if (stop !== null && !isNum(stop)) e.stop = 'Enter a number.';
  if (target !== null && !isNum(target)) e.target = 'Enter a number.';
  if (risk !== null && (!isNum(risk) || risk <= 0)) e.risk = 'Planned risk must be greater than 0.';
  if (f.notes.length > 5000) e.notes = 'Notes are limited to 5,000 characters.';
  if (Object.keys(e).length) return { errors: e, trade: null };

  const rr = stop !== null && target !== null && entry !== stop ? Math.abs(target - entry!) / Math.abs(entry! - stop) : null;
  const round = (x: number) => Math.round(x * 100) / 100;
  return {
    errors: {},
    trade: {
      account: f.account.trim(), instrument, direction: f.direction as 'buy' | 'sell', openTime: open!, closeTime: close!,
      entry: entry!, exit: exit!, size: size!, grossPnl: round(gross!), fees: round(fees), netPnl: round(gross! - fees),
      stopLoss: stop, finalStopLoss: null, target, plannedRisk: risk, plannedRR: rr === null ? null : round(rr),
      strategy: f.strategy.trim() || null, setup: f.setup.trim() || null, session: f.session || null,
      followedPlan: f.followed === '' ? null : f.followed === 'yes', emotion: f.emotion || null,
      tags: f.tags, notes: f.notes.trim() || null,
      source: 'manual', verified: false, externalId: null, positionId: null,
    },
  };
}

export const BEHAVIOR_TAGS = ['FOMO', 'Revenge', 'Overtrade', 'Chasing', 'Early exit', 'Moved stop', 'Oversized', 'Plan trade'];
export const EMOTIONS = ['calm', 'confident', 'anxious', 'frustrated', 'fomo', 'revenge', 'fatigued', 'bored', 'excited'];
