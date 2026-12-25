import type { Trade } from './types';

let n = 0;
export function trade(p: Partial<Trade> = {}): Trade {
  n++;
  const base: Trade = {
    id: `t${n}`,
    account: 'A',
    instrument: 'EURUSD',
    direction: 'buy',
    openTime: '2025-04-01T08:00:00.000Z',
    closeTime: '2025-04-01T09:00:00.000Z',
    entry: 1.1,
    exit: 1.101,
    size: 1,
    grossPnl: 0,
    fees: 0,
    netPnl: 0,
    tags: [],
    source: 'manual',
    verified: false,
  };
  const t = { ...base, ...p };
  if (p.netPnl !== undefined && p.grossPnl === undefined) t.grossPnl = p.netPnl + t.fees;
  return t;
}
