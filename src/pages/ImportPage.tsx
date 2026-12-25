import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, FileUp, Pencil } from 'lucide-react';
import { useStore } from '../app/store';
import { PageHeader } from '../components/AppShell';
import { Badge, Button, Callout, Card, Dialog, Field, Input, Select } from '../components/ui';
import {
  autoMapColumns, dedupeKey, importSummary, mapRows, markDuplicates, parseCsvText, validateFile, REQUIRED,
  type ColumnMapping, type DateOrder, type FieldKey, type ParsedFile,
} from '../lib/csv';

const LABELS: Record<FieldKey, string> = {
  externalId: 'Ticket / trade ID', account: 'Account', instrument: 'Instrument', direction: 'Direction (buy/sell)', openTime: 'Open time', closeTime: 'Close time',
  entry: 'Entry price', exit: 'Exit price', size: 'Size / volume', grossPnl: 'Gross profit', netPnl: 'Net profit (P&L)', commission: 'Commission', fees: 'Fees', swap: 'Swap',
  stopLoss: 'Stop-loss', target: 'Take-profit', plannedRisk: 'Planned risk ($)', strategy: 'Strategy', setup: 'Setup', session: 'Session', positionId: 'Position ID (partial closes)',
};
const TEMPLATE = 'Ticket,Symbol,Type,Open Time,Close Time,Open Price,Close Price,Volume,Profit,Commission,Swap,S/L,T/P\n100234,EURUSD,buy,2025-04-01 08:15:00,2025-04-01 09:40:00,1.0765,1.0782,0.50,85.00,-3.50,0,1.0745,1.0805\n';

export default function ImportPage() {
  const { snap, importTrades } = useStore();
  const [file, setFile] = useState<{ name: string } | null>(null);
  const [parsed, setParsed] = useState<ParsedFile | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [dateOrder, setDateOrder] = useState<DateOrder>('auto');
  const [account, setAccount] = useState('Main account');
  const [edits, setEdits] = useState<Record<number, Record<string, string>>>({});
  const [fixing, setFixing] = useState<number | null>(null);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<null | { imported: number; duplicates: number; invalid: number }>(null);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function load(f: File | undefined) {
    if (!f) return;
    setDone(null); setFileError(null);
    const bad = validateFile(f);
    if (bad) { setFileError(bad); return; }
    const text = await f.text();
    const p = parseCsvText(text);
    if (!p.headers.length || !p.rows.length) { setFileError('No rows found. Is this a CSV with a header row?'); return; }
    setFile({ name: f.name }); setParsed(p); setMapping(autoMapColumns(p.headers)); setEdits({});
  }

  const rows = useMemo(() => parsed ? parsed.rows.map((r, i) => (edits[i] ? { ...r, ...edits[i] } : r)) : [], [parsed, edits]);
  const results = useMemo(() => {
    if (!parsed) return [];
    const existing = new Set(snap.trades.map(dedupeKey));
    return markDuplicates(mapRows(rows, mapping, { dateOrder, defaultAccount: account || 'Default' }), existing);
  }, [parsed, rows, mapping, dateOrder, account, snap.trades]);
  const sum = importSummary(results);
  const missing = REQUIRED.filter((k) => !mapping[k]);
  const shown = (onlyProblems ? results.filter((r) => r.errors.length || r.duplicate) : results).slice(0, 100);
  const ambiguousDates = results.some((r) => r.errors.some((e) => /time/i.test(e)));

  async function run() {
    if (!parsed || !file) return;
    setBusy(true);
    try { const out = await importTrades({ filename: file.name, mapping, results }); setDone({ imported: out.imported.length, duplicates: out.duplicates, invalid: out.invalid }); setParsed(null); setFile(null); }
    catch (e) { setFileError((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="Import trades" subtitle="Upload a CSV, map the columns, review every row, then import. Nothing is saved until you confirm." />
      {done && (
        <div className="mb-4"><Callout tone="info" title="Import complete"><CheckCircle2 className="mr-1 inline h-4 w-4 text-gain" aria-hidden />{done.imported} trades imported · {done.duplicates} duplicates skipped · {done.invalid} invalid rows skipped. Original rows were kept for audit. <Link to="/journal" className="font-medium text-brand underline">Open journal</Link></Callout></div>
      )}
      {!parsed ? (
        <Card>
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); void load(e.dataTransfer.files[0]); }}
            className={`flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors ${drag ? 'border-brand bg-brand/5' : 'border-line'}`}>
            <FileUp className="h-8 w-8 text-brand" aria-hidden />
            <p className="font-medium">Drop a CSV here, or choose a file</p>
            <p className="max-w-md text-sm text-muted">Up to 5 MB and 20,000 rows. Works with MetaTrader-style exports and most broker CSVs; US (1,234.56) and EU (1.234,56) number formats are both understood.</p>
            <input ref={input} type="file" accept=".csv,text/csv,.txt" className="sr-only" id="csv" onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ''; }} />
            <div className="flex gap-2"><Button onClick={() => input.current?.click()}>Choose file</Button>
              <a className="inline-flex h-10 items-center rounded-lg border border-line px-4 text-sm font-medium hover:bg-surface2" download="trademind-template.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`}>Download template</a></div>
          </div>
          {fileError && <div className="mt-3"><Callout tone="loss">{fileError}</Callout></div>}
        </Card>
      ) : (
        <div className="space-y-4">
          <Card title="1 · Match your columns" subtitle={`${file?.name} · ${parsed.rows.length} rows${parsed.errors.length ? ` · ${parsed.errors.length} parse warnings` : ''}`}
            action={<Button variant="ghost" size="sm" onClick={() => { setParsed(null); setFile(null); }}>Choose a different file</Button>}>
            {parsed.errors.length > 0 && <div className="mb-3"><Callout tone="warn" title="The file had some formatting problems"><ul className="list-disc pl-4">{parsed.errors.slice(0, 5).map((e) => <li key={e}>{e}</li>)}</ul></Callout></div>}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(Object.keys(LABELS) as FieldKey[]).map((k) => (
                <Field key={k} label={`${LABELS[k]}${REQUIRED.includes(k) ? ' *' : ''}`}>
                  {(p) => <Select {...p} value={mapping[k] ?? ''} onChange={(e) => setMapping((m) => ({ ...m, [k]: e.target.value || undefined }))}>
                    <option value="">{REQUIRED.includes(k) ? '— choose column —' : '— not in file —'}</option>
                    {parsed.headers.map((h) => <option key={h}>{h}</option>)}
                  </Select>}
                </Field>
              ))}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Date order" hint={ambiguousDates ? 'Some dates are ambiguous — pick day-first or month-first.' : 'Auto works unless dates like 03/04/2025 appear.'}>
                {(p) => <Select {...p} value={dateOrder} onChange={(e) => setDateOrder(e.target.value as DateOrder)}><option value="auto">Auto-detect</option><option value="dmy">Day / Month / Year</option><option value="mdy">Month / Day / Year</option></Select>}
              </Field>
              <Field label="Account for rows without one" hint="Times without a time zone are treated as UTC.">{(p) => <Input {...p} value={account} maxLength={80} onChange={(e) => setAccount(e.target.value)} />}</Field>
            </div>
            {missing.length > 0 && <div className="mt-3"><Callout tone="warn">Map the required columns: {missing.map((k) => LABELS[k]).join(', ')}.</Callout></div>}
          </Card>

          <Card title="2 · Review" subtitle="Rows with problems are skipped — fix them here or leave them out."
            action={<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} />Only problems</label>}>
            <div className="mb-3 flex flex-wrap gap-2 text-sm">
              <Badge tone="gain">{sum.importable} ready</Badge>
              <Badge tone={sum.invalid ? 'loss' : 'neutral'}>{sum.invalid} invalid</Badge>
              <Badge tone={sum.duplicatesExisting ? 'warn' : 'neutral'}>{sum.duplicatesExisting} already in journal</Badge>
              <Badge tone={sum.duplicatesInFile ? 'warn' : 'neutral'}>{sum.duplicatesInFile} repeated in file</Badge>
            </div>
            <div className="overflow-x-auto rounded-lg border border-line">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-surface2 text-left text-xs text-muted"><tr><th className="px-3 py-2">Row</th><th>Instrument</th><th>Side</th><th>Opened</th><th className="text-right">Size</th><th className="text-right">Net P&L</th><th className="px-3">Status</th></tr></thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.line} className="border-t border-line align-top">
                      <td className="px-3 py-2 tabular-nums text-muted">{r.line}</td>
                      <td className="font-medium">{r.trade?.instrument ?? r.raw[mapping.instrument ?? ''] ?? '—'}</td>
                      <td className="capitalize">{r.trade?.direction ?? '—'}</td>
                      <td className="tabular-nums">{r.trade?.openTime.slice(0, 16).replace('T', ' ') ?? '—'}</td>
                      <td className="text-right tabular-nums">{r.trade?.size ?? '—'}</td>
                      <td className="text-right tabular-nums">{r.trade ? r.trade.netPnl : '—'}</td>
                      <td className="px-3 py-2">
                        {r.errors.length ? (<div className="space-y-1"><Badge tone="loss">Invalid</Badge><ul className="text-xs text-muted">{r.errors.map((e) => <li key={e}>{e}</li>)}</ul><Button variant="ghost" size="sm" onClick={() => setFixing(r.line - 1)}><Pencil className="h-3 w-3" aria-hidden />Fix row</Button></div>)
                          : r.duplicate ? <Badge tone="warn">Duplicate — {r.duplicate === 'existing' ? 'already imported' : 'repeated in file'}</Badge>
                          : <div><Badge tone="gain">Ready</Badge>{r.warnings.map((w) => <p key={w} className="mt-1 text-xs text-muted">{w}</p>)}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {results.length > shown.length && <p className="mt-2 text-xs text-muted">Showing the first {shown.length} of {onlyProblems ? 'the problem rows' : `${results.length} rows`}. All rows are validated.</p>}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">Imported rows are saved as <strong>verified</strong>, and the original file rows are preserved for audit.</p>
              <Button onClick={run} loading={busy} disabled={missing.length > 0 || sum.importable === 0}>Import {sum.importable} trades</Button>
            </div>
            {fileError && <div className="mt-3"><Callout tone="loss">{fileError}</Callout></div>}
          </Card>
        </div>
      )}

      <Dialog open={fixing !== null} onOpenChange={(o) => !o && setFixing(null)} wide title={`Fix row ${(fixing ?? 0) + 1}`} description="Edit the original values. Your correction applies to this import only; the original file is unchanged.">
        {fixing !== null && parsed && (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); const next: Record<string, string> = {}; parsed.headers.forEach((h) => next[h] = String(fd.get(h) ?? '')); setEdits((x) => ({ ...x, [fixing]: next })); setFixing(null); }}>
            <ul className="text-sm text-loss">{results[fixing]?.errors.map((e) => <li key={e}>• {e}</li>)}</ul>
            <div className="grid gap-3 sm:grid-cols-2">{parsed.headers.map((h) => <Field key={h} label={h}>{(p) => <Input {...p} name={h} defaultValue={rows[fixing][h] ?? ''} />}</Field>)}</div>
            <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setFixing(null)}>Cancel</Button><Button type="submit">Apply correction</Button></div>
          </form>
        )}
      </Dialog>
    </>
  );
}
