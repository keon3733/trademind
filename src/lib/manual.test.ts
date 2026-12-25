import { describe, it, expect } from 'vitest';
import { EMPTY_FORM, validateManualTrade } from './manual';

const good = { ...EMPTY_FORM, instrument: 'eur/usd', open: '2025-04-01T08:00', close: '2025-04-01T09:30', entry: '1.1000', exit: '1.1020', size: '0.5', gross: '100', fees: '3.5', stop: '1.0980', target: '1.1040', risk: '100' };

describe('manual trade validation', () => {
  it('builds a normalized, unverified manual trade with net = gross - costs', () => {
    const { trade, errors } = validateManualTrade(good);
    expect(errors).toEqual({});
    expect(trade).toMatchObject({ instrument: 'EURUSD', netPnl: 96.5, grossPnl: 100, fees: 3.5, source: 'manual', verified: false, followedPlan: null });
    expect(trade!.plannedRR).toBe(2); // |1.1040-1.1000| / |1.1000-1.0980|
    expect(trade!.openTime).toBe('2025-04-01T08:00:00.000Z');
  });
  it('rejects missing and invalid fields with specific messages', () => {
    const { errors, trade } = validateManualTrade({ ...EMPTY_FORM, size: '-1', gross: 'abc' });
    expect(trade).toBeNull();
    expect(errors.instrument && errors.open && errors.close && errors.entry && errors.size && errors.gross).toBeTruthy();
  });
  it('rejects close before open and future close times', () => {
    expect(validateManualTrade({ ...good, close: '2025-04-01T07:00' }).errors.close).toMatch(/before/);
    expect(validateManualTrade({ ...good, close: '2999-01-01T00:00' }).errors.close).toMatch(/future/);
  });
  it('treats a loss as a negative number and keeps tags', () => {
    const { trade } = validateManualTrade({ ...good, gross: '-60', tags: ['FOMO'], followed: 'no' });
    expect(trade!.netPnl).toBe(-63.5);
    expect(trade!.tags).toEqual(['FOMO']);
    expect(trade!.followedPlan).toBe(false);
  });
});
