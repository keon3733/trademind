import { describe, it, expect } from 'vitest';
import { LocalRepo, type KV } from './localRepo';
import { mapRows, markDuplicates, autoMapColumns, parseCsvText, dedupeKey } from '../lib/csv';
import { DEFAULT_PLAN } from '../lib/types';
import { DEFAULT_WEIGHTS } from '../lib/discipline';

const mem = (): KV => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};

const CSV = `Ticket,Symbol,Type,Open Time,Close Time,Open Price,Close Price,Volume,Profit,Commission
1001,EUR/USD,buy,2025-04-01 08:00:00,2025-04-01 09:00:00,1.1000,1.1010,1.0,10,-1
1002,EURUSD,sell,2025-04-01 10:00:00,2025-04-01 10:30:00,1.1010,1.1020,1.0,-10,-1
bad,EURUSD,hold,x,y,a,b,c,d,
`;

function prepare(existing = new Set<string>()) {
  const p = parseCsvText(CSV);
  const mapping = autoMapColumns(p.headers);
  const results = markDuplicates(mapRows(p.rows, mapping, { defaultAccount: 'Main' }), existing);
  return { mapping, results };
}

describe('LocalRepo import', () => {
  it('imports valid rows, skips invalid ones and preserves the originals', async () => {
    const repo = new LocalRepo(mem());
    const { mapping, results } = prepare();
    const out = await repo.importTrades({ filename: 'a.csv', mapping, results });
    expect(out.imported).toHaveLength(2);
    expect(out.invalid).toBe(1);
    expect(out.imported.every((t) => t.verified && t.source === 'import')).toBe(true);
    const exported: any = await repo.exportData();
    expect(exported.rawImports[0].rows).toHaveLength(3); // all three original rows kept
  });

  it('never double-counts when the same file is imported twice, even if the UI check is bypassed', async () => {
    const repo = new LocalRepo(mem());
    const first = prepare();
    await repo.importTrades({ filename: 'a.csv', ...first });
    const second = prepare(); // note: no existing keys supplied -> repo must still dedupe
    const out = await repo.importTrades({ filename: 'a.csv', ...second });
    expect(out.imported).toHaveLength(0);
    expect(out.duplicates).toBe(2);
    expect((await repo.load()).trades).toHaveLength(2);
  });

  it('flags a manual duplicate of an imported trade by fingerprint', async () => {
    const repo = new LocalRepo(mem());
    const { mapping, results } = prepare();
    const [first] = (await repo.importTrades({ filename: 'a.csv', mapping, results })).imported;
    const keys = new Set((await repo.load()).trades.map(dedupeKey));
    expect(keys.has(dedupeKey(first))).toBe(true);
  });
});

describe('LocalRepo state', () => {
  it('audits plan changes and ignores no-op saves', async () => {
    const repo = new LocalRepo(mem());
    expect(await repo.savePlan(DEFAULT_PLAN, DEFAULT_WEIGHTS)).toBeNull();
    const c = await repo.savePlan({ ...DEFAULT_PLAN, maxDailyLoss: 999 }, DEFAULT_WEIGHTS);
    expect(c?.before?.maxDailyLoss).toBe(DEFAULT_PLAN.maxDailyLoss);
    expect(c?.after.maxDailyLoss).toBe(999);
    expect((await repo.load()).planChanges).toHaveLength(1);
  });

  it('does not allow provenance to be edited', async () => {
    const repo = new LocalRepo(mem());
    const { mapping, results } = prepare();
    const [t] = (await repo.importTrades({ filename: 'a.csv', mapping, results })).imported;
    const u = await repo.updateTrade(t.id, { verified: false, source: 'manual', notes: 'hi' } as any);
    expect(u.verified).toBe(true);
    expect(u.source).toBe('import');
    expect(u.notes).toBe('hi');
  });

  it('keeps one feedback record per alert and deletes everything on account deletion', async () => {
    const kv = mem();
    const repo = new LocalRepo(kv);
    await repo.saveFeedback({ alertId: 'x', status: 'confirmed' });
    await repo.saveFeedback({ alertId: 'x', status: 'dismissed' });
    expect((await repo.load()).feedback).toEqual([{ alertId: 'x', status: 'dismissed' }]);
    await repo.deleteAccount();
    expect((await repo.load()).feedback).toEqual([]);
  });

  it('refuses coach sharing in demo mode', async () => {
    await expect(new LocalRepo(mem()).grantCoach()).rejects.toThrow(/account/i);
  });
});

describe('LocalRepo feedback restore', () => {
  it('removes a dismissed alert’s feedback so the alert returns', async () => {
    const repo = new LocalRepo(mem());
    await repo.saveFeedback({ alertId: 'a', status: 'dismissed' });
    await repo.removeFeedback('a');
    expect((await repo.load()).feedback).toEqual([]);
  });
});
