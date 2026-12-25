import { describe, it, expect } from 'vitest';
import { closeToTrade, contractSize, entryWarnings, estimatePnl, plannedRR, validateEntry, EMPTY_ENTRY, emptyClose, type EntryForm } from './notebook';
import { DEFAULT_PLAN } from './types';
import { LocalRepo } from '../data/localRepo';

const base: EntryForm = { ...EMPTY_ENTRY, instrument: 'eurusd', open: '2025-04-01T08:00', entry: '1.1000', size: '0.5', stop: '1.0950', target: '1.1100', thesis: 'Pullback to the 4h level' };
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };

describe('estimatePnl', () => {
  it('estimates XXXUSD and gold, and refuses unsupported instruments', () => {
    expect(contractSize('EUR/USD')).toBe(100000);
    expect(estimatePnl('EURUSD', 'buy', 1.1, 1.101, 1)).toBe(100);
    expect(estimatePnl('EURUSD', 'sell', 1.1, 1.101, 1)).toBe(-100);
    expect(estimatePnl('XAUUSD', 'buy', 2000, 2010, 0.1)).toBe(100);
    expect(estimatePnl('USDJPY', 'buy', 150, 151, 1)).toBeNull();
  });
});

describe('validateEntry', () => {
  it('accepts a valid entry and estimates planned risk from the stop', () => {
    const { entry, errors } = validateEntry(base);
    expect(errors).toEqual({});
    expect(entry!.instrument).toBe('EURUSD');
    expect(entry!.plannedRisk).toBe(250); // 0.005 * 0.5 * 100000
    expect(entry!.status).toBe('open');
  });
  it('rejects a stop on the wrong side and a missing time', () => {
    expect(validateEntry({ ...base, stop: '1.1050' }).errors.stop).toMatch(/below/);
    expect(validateEntry({ ...base, direction: 'sell' }).errors.stop).toMatch(/above/);
    expect(validateEntry({ ...base, open: '' }).errors.open).toBeTruthy();
    expect(validateEntry({ ...base, size: '0' }).errors.size).toBeTruthy();
  });
  it('computes planned reward-to-risk', () => {
    expect(plannedRR({ entry: 1.1, stopLoss: 1.095, target: 1.11 })).toBe(2);
    expect(plannedRR({ entry: 1.1, stopLoss: null, target: 1.11 })).toBeNull();
  });
});

describe('closing creates a normal manual trade', () => {
  it('carries the plan, risk, and lesson into the trade', async () => {
    const { entry } = validateEntry(base);
    const n = { ...entry!, id: 'n1', createdAt: '2025-04-01T08:00:00Z' };
    const r = closeToTrade(n, { ...emptyClose(), exit: '1.1060', close: '2025-04-01T10:00', gross: '300', fees: '3.5', note: 'Took profit at the level', followed: 'yes' });
    expect(r.errors).toEqual({});
    expect(r.trade!.netPnl).toBe(296.5);
    expect(r.trade!.plannedRisk).toBe(250);
    expect(r.trade!.source).toBe('manual'); expect(r.trade!.verified).toBe(false);
    expect(r.trade!.notes).toMatch(/Plan: Pullback/); expect(r.trade!.notes).toMatch(/Lesson: Took profit/);
    expect(r.trade!.followedPlan).toBe(true);
  });
  it('requires an exit and refuses a close before the open', () => {
    const { entry } = validateEntry(base);
    const n = { ...entry!, id: 'n1', createdAt: '' };
    expect(closeToTrade(n, { ...emptyClose(), close: '2025-04-01T10:00', gross: '1' }).errors.exit).toBeTruthy();
    expect(closeToTrade(n, { ...emptyClose(), exit: '1.1', close: '2025-04-01T07:00', gross: '1' }).errors.close).toMatch(/before/);
  });
});

describe('warnings', () => {
  it('warns on daily limit, poor reward-to-risk, and missing stop', () => {
    const w = entryWarnings({ ...base, target: '1.1020' }, { ...DEFAULT_PLAN, maxTradesPerDay: 0 }, [], [], null, new Date('2025-04-01T09:00:00Z'));
    expect(w.some((x) => /plan limit/.test(x.text))).toBe(true);
    expect(w.some((x) => /reward-to-risk/.test(x.text))).toBe(true);
    expect(entryWarnings({ ...base, stop: '' }, DEFAULT_PLAN, [], [], null).some((x) => /No stop-loss/.test(x.text))).toBe(true);
  });
});

describe('LocalRepo notebook', () => {
  it('saves, updates, and deletes entries', async () => {
    const repo = new LocalRepo(mem());
    const { entry } = validateEntry(base);
    const a = await repo.saveNotebookEntry(entry!);
    expect(a.id).toBeTruthy();
    const b = await repo.saveNotebookEntry({ ...entry!, id: a.id, status: 'cancelled' });
    expect(b.createdAt).toBe(a.createdAt);
    let snap = await repo.load();
    expect(snap.notebook).toHaveLength(1); expect(snap.notebook[0].status).toBe('cancelled');
    await repo.deleteNotebookEntry(a.id);
    snap = await repo.load();
    expect(snap.notebook).toHaveLength(0);
  });
});
