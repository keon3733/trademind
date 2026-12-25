import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, FileUp, Stethoscope, Printer, ChevronDown } from 'lucide-react';
import { useStore, useAnalysis } from '../app/store';
import { PageHeader } from '../components/AppShell';
import { Badge, Button, Callout, Card, ProgressBar, Textarea } from '../components/ui';
import { ScoreRing } from '../components/charts';
import { autoMapColumns, mapRows, markDuplicates, dedupeKey, parseCsvText, validateFile, REQUIRED, type ColumnMapping, type RowResult } from '../lib/csv';
import { ANSWER_LABELS, BAND_LABEL, diagnose, type Answer, type Answers, type Band, type Condition, type VitalStatus } from '../lib/doctor';
import { BEHAVIORS, SOURCES, WHY_PEOPLE_LOSE } from '../lib/knowledge';
import { mergePartials } from '../lib/metrics';
import { sampleTrades } from '../lib/sample';
import type { Trade } from '../lib/types';

const KEY = 'trademind:doctor:answers';
const loadAnswers = (): Answers => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Answers; } catch { return {}; } };
const saveAnswers = (a: Answers) => { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* storage may be unavailable */ } };

const bandTone: Record<Band, 'loss' | 'warn' | 'brand' | 'neutral'> = { likely: 'loss', possible: 'warn', mild: 'brand', none: 'neutral' };
const barTone: Record<Band, 'loss' | 'warn' | 'brand' | 'gain'> = { likely: 'loss', possible: 'warn', mild: 'brand', none: 'gain' };
const vitalTone: Record<VitalStatus, 'gain' | 'warn' | 'loss' | 'neutral'> = { good: 'gain', watch: 'warn', concern: 'loss', unknown: 'neutral' };
const vitalWord: Record<VitalStatus, string> = { good: 'Healthy', watch: 'Watch', concern: 'Concern', unknown: 'Unknown' };

type Source = 'journal' | 'upload';
interface Upload { name: string; trades: Trade[]; mapping: ColumnMapping; results: RowResult[]; invalid: number; duplicates: number }

export default function Doctor() {
  const { snap, importTrades } = useStore();
  const [answers, setAnswers] = useState<Answers>(loadAnswers);
  const [source, setSource] = useState<Source>('journal');
  const [upload, setUpload] = useState<Upload | null>(null);
  const [paste, setPaste] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const records: Trade[] = source === 'upload' && upload ? upload.trades : snap.trades;
  const analysis = useAnalysis(records);
  const d = useMemo(() => diagnose(analysis.trades, analysis.alerts, snap.plan, answers), [analysis.trades, analysis.alerts, snap.plan, answers]);
  const answered = Object.keys(answers).length;

  function setAnswer(key: string, a: Answer) { const next = { ...answers, [key]: a }; setAnswers(next); saveAnswers(next); }
  function clearAnswers() { setAnswers({}); saveAnswers({}); }

  function ingest(text: string, name: string) {
    setErr(null); setSaved(false);
    const p = parseCsvText(text);
    if (!p.headers.length || !p.rows.length) { setErr('No rows found. Is this a CSV with a header row?'); return; }
    const mapping = autoMapColumns(p.headers);
    const missing = REQUIRED.filter((k) => !mapping[k]);
    if (missing.length) { setErr(`I could not find these columns: ${missing.join(', ')}. Use the Import page to map them by hand, or check your headers.`); return; }
    const results = markDuplicates(mapRows(p.rows, mapping, { defaultAccount: 'Uploaded' }), new Set());
    const ok = results.filter((r) => r.trade && !r.duplicate);
    if (!ok.length) { setErr('No valid trades could be read from that file.'); return; }
    const existing = new Set(snap.trades.map(dedupeKey));
    setUpload({ name, mapping, results, trades: ok.map((r, i) => ({ id: `u${i}`, ...(r.trade as Omit<Trade, 'id'>) })), invalid: results.filter((r) => r.errors.length).length, duplicates: ok.filter((r) => r.key && existing.has(r.key)).length });
    setSource('upload');
  }
  async function onFile(f: File | undefined) {
    if (!f) return;
    const bad = validateFile(f);
    if (bad) { setErr(bad); return; }
    ingest(await f.text(), f.name);
  }
  function useSample() {
    const ts = sampleTrades().map((t, i) => ({ id: `u${i}`, ...t }));
    setUpload({ name: 'Sample data', trades: ts, mapping: {}, results: [], invalid: 0, duplicates: 0 });
    setSource('upload'); setSaved(false); setErr(null);
  }
  async function saveUpload() {
    if (!upload || !upload.results.length) return;
    await importTrades({ filename: upload.name, mapping: upload.mapping, results: upload.results });
    setSaved(true); setSource('journal'); setUpload(null);
  }

  const mergedN = mergePartials(records).length;

  return (
    <>
      <PageHeader
        title="Trading Doctor"
        subtitle="Bring your past trades, or just answer a few questions. You get a check-up: what is likely hurting your results, why it happens, and what to do about it."
        actions={<Button size="sm" variant="ghost" onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden />Print report</Button>}
      />
      <div className="mb-4"><Callout tone="info" title="How to read this">Scores run 0–100 and show how strongly your records and answers point to a behavior. They are an evidence index, not the probability that you will win or lose. TradeMind gives no signals and no financial advice.</Callout></div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="1 · Your records" subtitle="Analysed in this browser. Uploaded files are not saved unless you choose to." action={<FileUp className="h-4 w-4 text-brand" aria-hidden />}>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Choose records">
            <Button size="sm" variant={source === 'journal' ? 'primary' : 'ghost'} onClick={() => setSource('journal')}>My journal ({snap.trades.length})</Button>
            <Button size="sm" variant={source === 'upload' && upload ? 'primary' : 'ghost'} disabled={!upload} onClick={() => setSource('upload')}>Uploaded ({upload?.trades.length ?? 0})</Button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input ref={file} type="file" accept=".csv,text/csv,.txt" className="sr-only" id="doc-csv" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
            <Button size="sm" variant="ghost" onClick={() => file.current?.click()}>Upload CSV</Button>
            <Button size="sm" variant="quiet" onClick={useSample}>Try sample data</Button>
            <Link to="/import" className="text-sm text-brand underline">Need column mapping? Use Import</Link>
          </div>
          <label htmlFor="doc-paste" className="mt-3 block text-sm font-medium">Or paste CSV rows (with the header line)</label>
          <Textarea id="doc-paste" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'Symbol,Type,Open Time,Close Time,Open Price,Close Price,Volume,Profit\nEURUSD,buy,2025-04-01 08:15,2025-04-01 09:40,1.0765,1.0782,0.5,85'} />
          <div className="mt-2"><Button size="sm" variant="ghost" disabled={!paste.trim()} onClick={() => ingest(paste, 'Pasted data')}>Read pasted rows</Button></div>
          {err && <p role="alert" className="mt-3 text-sm text-loss">{err}</p>}
          {saved && <p role="status" className="mt-3 text-sm text-gain">Saved to your journal.</p>}
          {source === 'upload' && upload && (
            <div className="mt-3 rounded-lg border border-line p-3 text-sm">
              <p><strong>{upload.name}</strong>: {upload.trades.length} trades read{upload.invalid ? `, ${upload.invalid} rows skipped` : ''}{upload.duplicates ? `, ${upload.duplicates} already in your journal` : ''}.</p>
              {upload.results.length > 0 && <Button size="sm" className="mt-2" onClick={() => void saveUpload()}>Also save these to my journal</Button>}
            </div>
          )}
          {snap.trades.length === 0 && source === 'journal' && <p className="mt-3 text-sm text-muted">Your journal is empty. Upload a file, try the sample, log trades in the Notebook, or skip to the questionnaire.</p>}
        </Card>

        <Card title="2 · Tell the doctor" subtitle="How often do you do each of these? Answer honestly: no one sees it, and it makes the check-up sharper." action={<ClipboardList className="h-4 w-4 text-brand" aria-hidden />}>
          <p className="mb-2 text-xs text-muted">{answered} of 15 answered{answered > 0 && <button className="ml-2 underline" onClick={clearAnswers}>Clear answers</button>}</p>
          <ol className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {BEHAVIORS.map((b, i) => (
              <li key={b.key}>
                <fieldset>
                  <legend className="text-sm">{i + 1}. How often do you {b.ask}?</legend>
                  <div className="mt-1 grid grid-cols-4 gap-1">
                    {ANSWER_LABELS.map((l, v) => (
                      <label key={l} className={`cursor-pointer rounded-md border px-1 py-1.5 text-center text-xs font-medium focus-within:outline focus-within:outline-2 focus-within:outline-brand ${answers[b.key] === v ? 'border-brand bg-brand/10 text-brand' : 'border-line text-muted hover:text-fg'}`}>
                        <input type="radio" className="sr-only" name={`q-${b.key}`} checked={answers[b.key] === v} onChange={() => setAnswer(b.key, v as Answer)} />{l}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <h2 className="mb-3 mt-8 flex items-center gap-2 text-lg font-semibold"><Stethoscope className="h-5 w-5 text-brand" aria-hidden />3 · Your diagnosis</h2>
      {d.mode === 'none' ? (
        <Card><p className="text-sm text-muted">Add records or answer some questions above and the report appears here.</p></Card>
      ) : (
        <div className="space-y-4" id="doctor-report">
          <Card>
            <div className="flex flex-wrap items-center gap-5">
              <div className="relative">
                <ScoreRing score={d.health} size={104} label={`Trading health ${d.health ?? 'unknown'} out of 100`} />
                <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-2xl font-semibold tabular-nums">{d.health ?? '—'}</span><span className="text-[10px] text-muted">of 100</span></div>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-muted">Trading health · based on {d.mode === 'both' ? `${mergedN} trades and your answers` : d.mode === 'records' ? `${mergedN} trades` : 'your answers only'}</p>
                <p className="text-xl font-semibold">{d.healthLabel}</p>
                <p className="mt-1 text-sm">{d.headline}</p>
              </div>
            </div>
            {d.caveats.length > 0 && <ul className="mt-4 list-disc space-y-1 pl-5 text-xs text-muted">{d.caveats.map((c) => <li key={c}>{c}</li>)}</ul>}
          </Card>

          <Card title="Conditions" subtitle="All 15 tracked behaviors, strongest first. Select one for the explanation.">
            <ul className="divide-y divide-line">
              {d.conditions.map((c) => <ConditionRow key={c.behavior.key} c={c} />)}
            </ul>
          </Card>

          {d.vitals.length > 0 && (
            <Card title="Vitals" subtitle="Reference ranges are rules of thumb, and depend on your style and sample size.">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {d.vitals.map((v) => (
                  <div key={v.key} className="rounded-lg border border-line p-3">
                    <div className="flex items-center justify-between gap-2"><span className="text-xs text-muted">{v.label}</span><Badge tone={vitalTone[v.status]}>{vitalWord[v.status]}</Badge></div>
                    <p className="mt-1 text-lg font-semibold tabular-nums">{v.value}</p>
                    <p className="text-xs text-muted">{v.note}</p>
                    <p className="mt-1 text-[11px] text-muted">Reference: {v.reference}</p>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {d.prescriptions.length > 0 && (
            <Card title="Prescriptions" subtitle="Habits to practise, for your top findings.">
              <div className="space-y-4">
                {d.prescriptions.map((p) => (
                  <div key={p.key}>
                    <h3 className="font-medium">{p.label} <span className="text-sm text-muted">· {p.score}/100</span></h3>
                    <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm">{p.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                    <p className="mt-1 text-xs text-muted">Track: {p.track}</p>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card title="Your next-7-days plan">
            <ol className="list-decimal space-y-1.5 pl-5 text-sm">{d.plan.map((s) => <li key={s}>{s}</li>)}</ol>
            <p className="mt-3 text-sm"><Link to="/notebook" className="text-brand underline">Open the Notebook</Link> to record the next trade with its plan written first, or set limits in <Link to="/settings/plan" className="text-brand underline">your trading plan</Link>.</p>
          </Card>
        </div>
      )}

      <section className="mt-8" aria-labelledby="why-lose">
        <h2 id="why-lose" className="mb-3 text-lg font-semibold">Why most traders lose, and what the research says</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {WHY_PEOPLE_LOSE.map((w) => (
            <Card key={w.title} title={w.title}>
              <p className="text-sm">{w.body}</p>
              <p className="mt-2 text-xs text-muted">Sources: {w.sources.map((id, i) => <SourceLink key={id} id={id} last={i === w.sources.length - 1} />)}</p>
            </Card>
          ))}
        </div>
      </section>
    </>
  );
}

function SourceLink({ id, last }: { id: string; last: boolean }) {
  const s = SOURCES[id];
  if (!s) return null;
  return <span>{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-brand underline">{s.title}</a> : s.title}{last ? '' : '; '}</span>;
}

function ConditionRow({ c }: { c: Condition }) {
  const [open, setOpen] = useState(false);
  const b = c.behavior;
  return (
    <li className="py-3">
      <button className="flex w-full items-center gap-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2"><span className="font-medium">{b.label}</span><Badge tone={bandTone[c.band]}>{BAND_LABEL[c.band]}</Badge><span className="text-xs text-muted">{b.group}</span></span>
          <span className="mt-1.5 block"><ProgressBar value={c.score} label={`${b.label} ${c.score} out of 100`} tone={barTone[c.band]} /></span>
        </span>
        <span className="w-12 text-right text-lg font-semibold tabular-nums">{c.score}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div className="mt-3 space-y-2 pl-1 text-sm">
          <p>{b.what}</p>
          <p><strong>Why it happens: </strong>{b.why}</p>
          <p><strong>Why it costs money: </strong>{b.cost}</p>
          <p className="text-xs text-muted">
            {c.source === 'none' ? 'No evidence in your records or answers.' : `Evidence from ${c.source === 'both' ? 'your records and your answers' : c.source === 'records' ? 'your records' : 'your answers only'}: records ${c.detected}/100${c.selfReport !== null ? `, self-report ${c.selfReport}/100` : ', not self-reported'}.`}
            {b.selfReportOnly && ' This behavior can only be seen if you tell the Doctor.'}
          </p>
          {c.evidence.length > 0 && <ul className="list-disc pl-5 text-xs">{c.evidence.map((e) => <li key={e}>{e}</li>)}</ul>}
          {b.sources.length > 0 && <p className="text-xs text-muted">Sources: {b.sources.map((id, i) => <SourceLink key={id} id={id} last={i === b.sources.length - 1} />)}</p>}
        </div>
      )}
    </li>
  );
}
