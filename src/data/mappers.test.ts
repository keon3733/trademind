import { describe, it, expect } from 'vitest';
import { rowToTrade, tradeToRow, patchToRow, mergePlan } from './mappers';
import { tradesToCsv, csvCell } from '../lib/export';
import { trade } from '../lib/testutil';

describe('row mapping', () => {
  it('round-trips a trade and coerces numeric strings from Postgres', () => {
    const t = trade({ instrument: 'GBPUSD', netPnl: 12.5, plannedRisk: 100, tags: ['FOMO'], followedPlan: false });
    const { id: _id, ...rest } = t;
    const row: any = { ...tradeToRow(rest, { userId: 'u', accountId: 'a', dedupeKey: 'k' }), id: 'x', accounts: { name: 'A' } };
    row.net_pnl = '12.50';
    row.entry = String(row.entry);
    const back = rowToTrade(row);
    expect(back.netPnl).toBe(12.5);
    expect(back.plannedRisk).toBe(100);
    expect(back.tags).toEqual(['FOMO']);
    expect(back.followedPlan).toBe(false);
    expect(back.account).toBe('A');
  });
  it('never marks manual trades as verified, even if asked', () => {
    const { id: _id, ...rest } = trade({ source: 'manual', verified: true });
    expect(tradeToRow(rest, { userId: 'u', accountId: 'a', dedupeKey: 'k' }).verified).toBe(false);
  });
  it('only lets whitelisted columns be patched', () => {
    const row = patchToRow({ followedPlan: true, notes: 'n', verified: true, source: 'import', id: 'zzz' } as any);
    expect(row).toEqual({ followed_plan: true, notes: 'n' });
  });
  it('fills missing plan fields with defaults', () => {
    expect(mergePlan({ maxDailyLoss: 99 }).maxTradesPerDay).toBeGreaterThan(0);
    expect(mergePlan({ maxDailyLoss: 99 }).maxDailyLoss).toBe(99);
  });
});

describe('journal export', () => {
  it('neutralises spreadsheet formula injection and quotes special characters', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell(-5)).toBe('-5'); // numbers are untouched
  });
  it('writes a header and one row per trade', () => {
    const csv = tradesToCsv([trade({ notes: '+cmd' }), trade({})]);
    const lines = csv.split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[0].startsWith('id,account,instrument')).toBe(true);
    expect(lines[1]).toContain("'+cmd");
  });
});
