import Papa from 'papaparse';
import type { Trade, Direction } from './types';

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_ROWS = 20000;

export type FieldKey =
  | 'externalId' | 'account' | 'instrument' | 'direction' | 'openTime' | 'closeTime'
  | 'entry' | 'exit' | 'size' | 'grossPnl' | 'netPnl' | 'commission' | 'fees' | 'swap'
  | 'stopLoss' | 'target' | 'plannedRisk' | 'strategy' | 'setup' | 'session' | 'positionId';

export type ColumnMapping = Partial<Record<FieldKey, string>>;

const SYNONYMS: Record<FieldKey, string[]> = {
  externalId: ['ticket', 'order', 'order id', 'trade id', 'deal', 'id', 'position id'],
  account: ['account', 'account id', 'login'],
  instrument: ['symbol', 'instrument', 'pair', 'market', 'item'],
  direction: ['type', 'side', 'direction', 'action'],
  openTime: ['open time', 'opentime', 'entry time', 'open date', 'time open', 'opened'],
  closeTime: ['close time', 'closetime', 'exit time', 'close date', 'time close', 'closed'],
  entry: ['open price', 'entry price', 'entry', 'price open'],
  exit: ['close price', 'exit price', 'exit', 'price close'],
  size: ['size', 'volume', 'lots', 'lot', 'quantity', 'qty'],
  grossPnl: ['gross profit', 'gross p&l', 'gross pnl'],
  netPnl: ['net profit', 'net p&l', 'net pnl', 'profit', 'p&l', 'pnl', 'realized pnl'],
  commission: ['commission', 'comm'],
  fees: ['fees', 'fee'],
  swap: ['swap', 'rollover'],
  stopLoss: ['s/l', 'sl', 'stop loss', 'stop', 'stoploss'],
  target: ['t/p', 'tp', 'take profit', 'target'],
  plannedRisk: ['risk', 'planned risk', 'risk amount'],
  strategy: ['strategy'],
  setup: ['setup'],
  session: ['session'],
  positionId: ['position', 'position ref'],
};

export const REQUIRED: FieldKey[] = ['instrument', 'direction', 'openTime', 'closeTime', 'entry', 'exit', 'size'];

const norm = (s: string) => s.toLowerCase().replace(/[_\-]+/g, ' ').replace(/\s+/g, ' ').trim();

export function autoMapColumns(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const used = new Set<string>();
  for (const key of Object.keys(SYNONYMS) as FieldKey[]) {
    for (const syn of SYNONYMS[key]) {
      const h = headers.find((x) => norm(x) === syn && !used.has(x));
      if (h) { mapping[key] = h; used.add(h); break; }
    }
  }
  return mapping;
}

export type DateOrder = 'auto' | 'dmy' | 'mdy';

export function parseNumber(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  let s = String(v).trim();
  if (!s || s === '-') return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  s = s.replace(/[$€£\s]/g, '');
  // 1.234,56 (EU) vs 1,234.56 (US): when both separators appear, the last one is the decimal mark.
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (lastComma >= 0) {
    // lone comma: decimal if single and followed by 1-2 digits (12,5 / 12,50), else thousands (1,234)
    const single = s.indexOf(',') === lastComma;
    if (single && /,\d{1,2}$/.test(s)) s = s.replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if ((s.match(/\./g) ?? []).length > 1) {
    s = s.replace(/\./g, ''); // 1.234.567
  }
  if (!/^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return neg ? -n : n;
}

/** Returns ISO UTC string or null. Times without a zone are treated as UTC. */
export function parseDate(v: unknown, order: DateOrder = 'auto'): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?(Z|[+-]\d{2}:?\d{2})?$/);
  if (m) return build(+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0), m[7]);
  m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?: (\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (m) {
    const a = +m[1], b = +m[2];
    let day = a, month = b;
    if (order === 'mdy' || (order === 'auto' && a <= 12 && b > 12)) { day = b; month = a; }
    else if (order === 'auto' && a <= 12 && b <= 12) return null; // ambiguous: ask the user
    return build(+m[3], month, day, +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  }
  return null;
}

function build(y: number, mo: number, d: number, h: number, mi: number, sec: number, tz?: string): string | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || sec > 59) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d, h, mi, sec));
  if (dt.getUTCMonth() !== mo - 1) return null;
  if (tz && tz !== 'Z') {
    const sign = tz[0] === '-' ? -1 : 1;
    const digits = tz.replace(/[^\d]/g, '');
    const off = (+digits.slice(0, 2) * 60 + +digits.slice(2, 4)) * sign;
    dt.setUTCMinutes(dt.getUTCMinutes() - off);
  }
  return dt.toISOString();
}

export function normalizeInstrument(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function normalizeDirection(s: string): Direction | null {
  const v = s.trim().toLowerCase();
  if (['buy', 'long', 'b', 'l'].includes(v)) return 'buy';
  if (['sell', 'short', 's'].includes(v)) return 'sell';
  return null;
}

export interface ParsedFile {
  headers: string[];
  rows: Record<string, string>[];
  errors: string[];
}

export function parseCsvText(text: string): ParsedFile {
  const res = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
  });
  const errors = res.errors.slice(0, 20).map((e) => `Row ${(e.row ?? 0) + 2}: ${e.message}`);
  return { headers: res.meta.fields ?? [], rows: res.data.slice(0, MAX_ROWS), errors };
}

export function validateFile(file: { size: number; name: string }): string | null {
  if (!/\.(csv|txt)$/i.test(file.name)) return 'Please upload a .csv file.';
  if (file.size > MAX_FILE_BYTES) return 'File is larger than 5 MB.';
  if (file.size === 0) return 'File is empty.';
  return null;
}

export interface RowResult {
  line: number; // 1-based data row
  raw: Record<string, string>;
  trade: Omit<Trade, 'id'> | null;
  errors: string[];
  warnings: string[];
  duplicate?: 'existing' | 'in-file';
  key?: string;
}

export function dedupeKey(t: Pick<Trade, 'account' | 'externalId' | 'instrument' | 'direction' | 'openTime' | 'size' | 'entry'>): string {
  if (t.externalId) return `ext:${t.account}:${t.externalId}`;
  return `fp:${t.account}|${t.instrument}|${t.direction}|${t.openTime}|${t.size}|${t.entry}`;
}

export function mapRows(
  rows: Record<string, string>[],
  mapping: ColumnMapping,
  opts: { dateOrder?: DateOrder; defaultAccount?: string } = {},
): RowResult[] {
  const get = (r: Record<string, string>, k: FieldKey) => (mapping[k] ? r[mapping[k]!] : undefined);
  return rows.map((raw, i) => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const missing = REQUIRED.filter((k) => !mapping[k]);
    if (missing.length) errors.push(`Unmapped required columns: ${missing.join(', ')}`);

    const instrumentRaw = get(raw, 'instrument')?.trim();
    const dir = normalizeDirection(get(raw, 'direction') ?? '');
    const openTime = parseDate(get(raw, 'openTime'), opts.dateOrder);
    const closeTime = parseDate(get(raw, 'closeTime'), opts.dateOrder);
    const entry = parseNumber(get(raw, 'entry'));
    const exit = parseNumber(get(raw, 'exit'));
    const size = parseNumber(get(raw, 'size'));

    if (!missing.length) {
      if (!instrumentRaw) errors.push('Missing instrument');
      if (!dir) errors.push(`Unrecognized direction "${get(raw, 'direction') ?? ''}"`);
      if (!openTime) errors.push(`Invalid or ambiguous open time "${get(raw, 'openTime') ?? ''}"`);
      if (!closeTime) errors.push(`Invalid or ambiguous close time "${get(raw, 'closeTime') ?? ''}"`);
      if (entry === null) errors.push('Invalid entry price');
      if (exit === null) errors.push('Invalid exit price');
      if (size === null || size <= 0) errors.push('Invalid position size');
      if (openTime && closeTime && closeTime < openTime) errors.push('Close time is before open time');
    }

    const commission = parseNumber(get(raw, 'commission')) ?? 0;
    const fee = parseNumber(get(raw, 'fees')) ?? 0;
    const swap = parseNumber(get(raw, 'swap')) ?? 0;
    // Platforms report costs as negative numbers; store a positive total cost.
    const fees = -(commission + fee + swap);
    const gross = parseNumber(get(raw, 'grossPnl'));
    const net = parseNumber(get(raw, 'netPnl'));
    let grossPnl: number | null = gross;
    let netPnl: number | null = net;
    if (grossPnl === null && netPnl === null) errors.push('No profit/loss value');
    else if (netPnl === null && grossPnl !== null) { netPnl = grossPnl - fees; warnings.push('Net P&L computed as gross minus costs'); }
    else if (grossPnl === null && netPnl !== null) { grossPnl = netPnl + fees; warnings.push('Gross P&L inferred from net plus costs'); }
    else if (mapping.grossPnl === mapping.netPnl) { /* same column */ }

    let trade: Omit<Trade, 'id'> | null = null;
    if (!errors.length) {
      const account = get(raw, 'account')?.trim() || opts.defaultAccount || 'Default';
      const stop = parseNumber(get(raw, 'stopLoss'));
      const pr = parseNumber(get(raw, 'plannedRisk'));
      trade = {
        account,
        instrument: normalizeInstrument(instrumentRaw!),
        direction: dir!,
        openTime: openTime!,
        closeTime: closeTime!,
        entry: entry!,
        exit: exit!,
        size: size!,
        grossPnl: grossPnl!,
        fees,
        netPnl: netPnl!,
        stopLoss: stop && stop !== 0 ? stop : null,
        target: parseNumber(get(raw, 'target')) || null,
        plannedRisk: pr && pr > 0 ? pr : null,
        plannedRR: null,
        strategy: get(raw, 'strategy')?.trim() || null,
        setup: get(raw, 'setup')?.trim() || null,
        session: get(raw, 'session')?.trim() || null,
        followedPlan: null,
        emotion: null,
        tags: [],
        source: 'import',
        verified: true,
        externalId: get(raw, 'externalId')?.trim() || null,
        positionId: get(raw, 'positionId')?.trim() || null,
      };
    }
    return { line: i + 1, raw, trade, errors, warnings, key: trade ? dedupeKey(trade) : undefined };
  });
}

/** Flags duplicates against existing keys and within the file itself. Mutates and returns results. */
export function markDuplicates(results: RowResult[], existingKeys: Set<string>): RowResult[] {
  const seen = new Set<string>();
  for (const r of results) {
    if (!r.key) continue;
    if (existingKeys.has(r.key)) r.duplicate = 'existing';
    else if (seen.has(r.key)) r.duplicate = 'in-file';
    seen.add(r.key);
  }
  return results;
}

export function importSummary(results: RowResult[]) {
  const valid = results.filter((r) => r.trade && !r.duplicate);
  return {
    total: results.length,
    importable: valid.length,
    invalid: results.filter((r) => r.errors.length).length,
    duplicatesExisting: results.filter((r) => r.duplicate === 'existing').length,
    duplicatesInFile: results.filter((r) => r.duplicate === 'in-file').length,
  };
}
