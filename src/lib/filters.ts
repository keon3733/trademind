import type { Trade } from './types';
import { sessionOf } from './sessions';

export type RangePreset = '7d' | '30d' | '90d' | 'ytd' | 'all' | 'custom';

export interface Filters {
  range: RangePreset;
  from?: string; // yyyy-mm-dd, custom only
  to?: string;
  account: string; // 'all' or account name
  instrument: string;
  strategy: string;
  session: string;
}

export const DEFAULT_FILTERS: Filters = {
  range: 'all',
  account: 'all',
  instrument: 'all',
  strategy: 'all',
  session: 'all',
};

export const RANGE_LABELS: Record<RangePreset, string> = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
  ytd: 'Year to date',
  all: 'All time',
  custom: 'Custom range',
};

/** Returns [startMs, endMs] (inclusive, UTC) or null for "all". */
export function rangeBounds(f: Filters, now: Date): [number, number] | null {
  const day = 86400000;
  const endOfToday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + day - 1;
  switch (f.range) {
    case '7d': return [endOfToday - 7 * day + 1, endOfToday];
    case '30d': return [endOfToday - 30 * day + 1, endOfToday];
    case '90d': return [endOfToday - 90 * day + 1, endOfToday];
    case 'ytd': return [Date.UTC(now.getUTCFullYear(), 0, 1), endOfToday];
    case 'custom': {
      const a = f.from ? Date.parse(`${f.from}T00:00:00Z`) : -Infinity;
      const b = f.to ? Date.parse(`${f.to}T23:59:59.999Z`) : Infinity;
      return [a, b];
    }
    default: return null;
  }
}

export function applyFilters(trades: Trade[], f: Filters, now: Date = new Date()): Trade[] {
  const bounds = rangeBounds(f, now);
  return trades.filter((t) => {
    if (bounds) {
      const c = Date.parse(t.closeTime);
      if (c < bounds[0] || c > bounds[1]) return false;
    }
    if (f.account !== 'all' && t.account !== f.account) return false;
    if (f.instrument !== 'all' && t.instrument !== f.instrument) return false;
    if (f.strategy !== 'all' && (t.strategy ?? '') !== f.strategy) return false;
    if (f.session !== 'all' && (t.session ?? sessionOf(t.openTime)) !== f.session) return false;
    return true;
  });
}

export function filterOptions(trades: Trade[]) {
  const uniq = (xs: (string | null | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort();
  return {
    accounts: uniq(trades.map((t) => t.account)),
    instruments: uniq(trades.map((t) => t.instrument)),
    strategies: uniq(trades.map((t) => t.strategy)),
    sessions: uniq(trades.map((t) => t.session ?? sessionOf(t.openTime))),
  };
}

export const isDefaultFilters = (f: Filters) =>
  f.range === 'all' && f.account === 'all' && f.instrument === 'all' && f.strategy === 'all' && f.session === 'all';
