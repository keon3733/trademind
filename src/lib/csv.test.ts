import { describe, it, expect } from 'vitest';
import { autoMapColumns, mapRows, markDuplicates, parseCsvText, parseDate, parseNumber, importSummary, validateFile, dedupeKey } from './csv';

const CSV = `Ticket,Symbol,Type,Open Time,Close Time,Open Price,Close Price,Volume,Commission,Swap,Profit
1001,EUR/USD,buy,2025-04-30 14:32,2025-04-30 15:10,1.0765,1.0782,1.00,-3.5,-0.5,170
1002,GBPUSD,sell,2025-04-30 11:17,2025-04-30 12:00,1.2540,1.2512,0.50,-1.5,0,140
1003,XAUUSD,long,2025-04-30 09:03,2025-04-30 09:40,2320.5,2318.0,0.75,-2,0,-188
bad,EURUSD,hold,not-a-date,2025-04-30 09:40,x,1,0,,,5`;

describe('number and date parsing', () => {
  it('parses US, EU and accounting formats', () => {
    expect(parseNumber('1,234.56')).toBe(1234.56);
    expect(parseNumber('1.234,56')).toBe(1234.56);
    expect(parseNumber('(50.25)')).toBe(-50.25);
    expect(parseNumber('$ 12')).toBe(12);
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber('')).toBeNull();
  });
  it('parses ISO and dotted dates as UTC', () => {
    expect(parseDate('2025.04.30 14:32')).toBe('2025-04-30T14:32:00.000Z');
    expect(parseDate('2025-04-30T14:32:00+01:00')).toBe('2025-04-30T13:32:00.000Z');
  });
  it('treats ambiguous day/month as invalid unless an order is chosen', () => {
    expect(parseDate('03/04/2025')).toBeNull();
    expect(parseDate('03/04/2025', 'dmy')).toBe('2025-04-03T00:00:00.000Z');
    expect(parseDate('03/04/2025', 'mdy')).toBe('2025-03-04T00:00:00.000Z');
    expect(parseDate('25/04/2025')).toBe('2025-04-25T00:00:00.000Z');
  });
  it('rejects impossible dates', () => {
    expect(parseDate('2025-02-31 10:00')).toBeNull();
  });
});

describe('csv import', () => {
  const parsed = parseCsvText(CSV);
  const mapping = autoMapColumns(parsed.headers);
  const rows = mapRows(parsed.rows, mapping);

  it('auto-maps common headers', () => {
    expect(mapping.instrument).toBe('Symbol');
    expect(mapping.netPnl).toBe('Profit');
    expect(mapping.size).toBe('Volume');
  });
  it('normalizes instruments, directions and costs', () => {
    expect(rows[0].trade?.instrument).toBe('EURUSD');
    expect(rows[2].trade?.direction).toBe('buy');
    expect(rows[0].trade?.fees).toBe(4); // -(−3.5 + −0.5)
  });
  it('infers gross from net + costs and says so', () => {
    expect(rows[0].trade?.grossPnl).toBe(174);
    expect(rows[0].warnings.join()).toMatch(/Gross/);
  });
  it('rejects bad rows with clear errors and keeps good ones', () => {
    expect(rows[3].trade).toBeNull();
    expect(rows[3].errors.length).toBeGreaterThan(1);
    expect(rows.filter((r) => r.trade)).toHaveLength(3);
  });
  it('marks imported rows as verified imports', () => {
    expect(rows[0].trade).toMatchObject({ source: 'import', verified: true });
  });
  it('reports missing required columns', () => {
    const r = mapRows(parsed.rows, { instrument: 'Symbol' });
    expect(r[0].errors[0]).toMatch(/Unmapped required/);
  });
});

describe('duplicate detection', () => {
  const parsed = parseCsvText(CSV);
  const mapping = autoMapColumns(parsed.headers);

  it('flags rows already imported (by ticket id)', () => {
    const rows = mapRows(parsed.rows, mapping);
    const existing = new Set([rows[0].key!]);
    markDuplicates(rows, existing);
    expect(rows[0].duplicate).toBe('existing');
    expect(importSummary(rows)).toMatchObject({ importable: 2, duplicatesExisting: 1, invalid: 1 });
  });
  it('flags duplicates inside the same file', () => {
    const doubled = parseCsvText(CSV + '\n' + CSV.split('\n')[1]);
    const rows = markDuplicates(mapRows(doubled.rows, mapping), new Set());
    expect(rows.filter((r) => r.duplicate === 'in-file')).toHaveLength(1);
  });
  it('re-importing the same file yields zero importable rows', () => {
    const first = mapRows(parsed.rows, mapping);
    const keys = new Set(first.filter((r) => r.key).map((r) => r.key!));
    const second = markDuplicates(mapRows(parsed.rows, mapping), keys);
    expect(importSummary(second).importable).toBe(0);
  });
  it('uses a fingerprint when there is no external id', () => {
    const a = dedupeKey({ account: 'A', externalId: null, instrument: 'EURUSD', direction: 'buy', openTime: 'x', size: 1, entry: 1 });
    expect(a.startsWith('fp:')).toBe(true);
  });
});

describe('file validation', () => {
  it('rejects wrong type, empty and oversized files', () => {
    expect(validateFile({ name: 'a.exe', size: 10 })).toMatch(/csv/);
    expect(validateFile({ name: 'a.csv', size: 0 })).toMatch(/empty/);
    expect(validateFile({ name: 'a.csv', size: 6 * 1024 * 1024 })).toMatch(/5 MB/);
    expect(validateFile({ name: 'a.csv', size: 100 })).toBeNull();
  });
});
