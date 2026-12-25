import { useMemo, useState } from 'react';
import { NotebookPen, Plus, Pencil, XCircle, CheckCircle2, Trash2 } from 'lucide-react';
import { useStore } from '../app/store';
import { useToast } from '../app/toast';
import { PageHeader } from '../components/AppShell';
import { TagPicker } from '../components/TradeDialogs';
import { Badge, Button, Callout, Card, Dialog, EmptyState, Field, Input, Pnl, Select, Textarea } from '../components/ui';
import { EMOTIONS } from '../lib/manual';
import { dateTime } from '../lib/fmt';
import {
  closeToTrade, emptyClose, entryToForm, entryWarnings, estimatePnl, EMPTY_ENTRY, nowLocal, plannedRR, validateEntry,
  type CloseForm, type EntryErrors, type EntryForm,
} from '../lib/notebook';
import type { NotebookEntry } from '../lib/types';

type Tab = 'open' | 'closed' | 'cancelled';

export default function Notebook() {
  const { snap, removeEntry, saveEntry, lockedUntil } = useStore();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('open');
  const [editing, setEditing] = useState<{ id?: string; form: EntryForm } | null>(null);
  const [closing, setClosing] = useState<NotebookEntry | null>(null);

  const byTab = useMemo(() => {
    const g: Record<Tab, NotebookEntry[]> = { open: [], closed: [], cancelled: [] };
    for (const n of snap.notebook) g[n.status].push(n);
    for (const k of Object.keys(g) as Tab[]) g[k].sort((a, b) => b.openTime.localeCompare(a.openTime));
    return g;
  }, [snap.notebook]);
  const list = byTab[tab];
  const tradeOf = (n: NotebookEntry) => snap.trades.find((t) => t.id === n.tradeId);

  const newEntry = () => setEditing({ form: { ...EMPTY_ENTRY, account: snap.accounts[0]?.name ?? 'Main account', open: nowLocal() } });

  return (
    <>
      <PageHeader
        title="Trade Notebook"
        subtitle="Write the trade down before the result is known, close it when it ends, and it joins your journal with the plan attached."
        actions={<Button size="sm" onClick={newEntry}><Plus className="h-4 w-4" aria-hidden />New entry</Button>}
      />
      <div className="mb-4"><Callout tone="info" title="A notebook, not a broker">TradeMind records your trades. It does not place orders or connect to your broker. Take the trade on your own platform, then note it here.</Callout></div>

      <div role="tablist" aria-label="Entry status" className="mb-4 flex gap-2">
        {(['open', 'closed', 'cancelled'] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
            className={`rounded-full border px-3 py-1 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${tab === t ? 'border-brand bg-brand/10 text-brand' : 'border-line text-muted hover:text-fg'}`}>
            {t[0].toUpperCase() + t.slice(1)} ({byTab[t].length})
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Card>
          <EmptyState icon={<NotebookPen className="h-8 w-8 text-brand" aria-hidden />} title={tab === 'open' ? 'No open entries' : `No ${tab} entries`}
            body={tab === 'open' ? 'Write down your next trade: why you are taking it, where you are wrong, and where you want out.' : 'They will show up here.'}
            action={tab === 'open' ? <Button onClick={newEntry}><Plus className="h-4 w-4" aria-hidden />New entry</Button> : undefined} />
        </Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.map((n) => {
            const rr = plannedRR(n);
            const t = tradeOf(n);
            return (
              <li key={n.id}>
                <Card>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-lg font-semibold">{n.instrument} <Badge tone={n.direction === 'buy' ? 'gain' : 'loss'}>{n.direction === 'buy' ? 'Buy' : 'Sell'}</Badge></p>
                      <p className="text-xs text-muted">{dateTime(n.openTime)} UTC · {n.account}</p>
                    </div>
                    {t && <div className="text-right"><p className="text-xs text-muted">Result</p><Pnl value={t.netPnl} /></div>}
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                    <div><dt className="text-xs text-muted">Entry</dt><dd className="tabular-nums">{n.entry}</dd></div>
                    <div><dt className="text-xs text-muted">Stop</dt><dd className="tabular-nums">{n.stopLoss ?? '—'}</dd></div>
                    <div><dt className="text-xs text-muted">Target</dt><dd className="tabular-nums">{n.target ?? '—'}</dd></div>
                    <div><dt className="text-xs text-muted">Size</dt><dd className="tabular-nums">{n.size}</dd></div>
                    <div><dt className="text-xs text-muted">Risk</dt><dd className="tabular-nums">{n.plannedRisk ?? '—'}</dd></div>
                    <div><dt className="text-xs text-muted">Reward : risk</dt><dd className="tabular-nums">{rr ?? '—'}</dd></div>
                  </dl>
                  {n.thesis && <p className="mt-3 whitespace-pre-wrap text-sm">{n.thesis}</p>}
                  {n.closeNote && <p className="mt-2 text-sm"><span className="text-muted">Lesson: </span>{n.closeNote}</p>}
                  {n.tags.length > 0 && <p className="mt-2 flex flex-wrap gap-1">{n.tags.map((x) => <Badge key={x}>{x}</Badge>)}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {n.status === 'open' && (
                      <>
                        <Button size="sm" onClick={() => setClosing(n)}><CheckCircle2 className="h-4 w-4" aria-hidden />Close trade</Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditing({ id: n.id, form: entryToForm(n) })}><Pencil className="h-4 w-4" aria-hidden />Edit</Button>
                        <Button size="sm" variant="quiet" onClick={async () => { if (await saveEntry({ ...n, status: 'cancelled' })) toast('Marked as not taken.'); }}><XCircle className="h-4 w-4" aria-hidden />Not taken</Button>
                      </>
                    )}
                    {n.status !== 'closed' && (
                      <Button size="sm" variant="quiet" aria-label={`Delete ${n.instrument} entry`} onClick={() => { if (window.confirm('Delete this notebook entry?')) void removeEntry(n.id); }}><Trash2 className="h-4 w-4" aria-hidden />Delete</Button>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {editing && <EntryDialog key={editing.id ?? 'new'} initial={editing.form} id={editing.id} onClose={() => setEditing(null)} lockedUntil={lockedUntil} />}
      {closing && <CloseDialog key={closing.id} entry={closing} onClose={() => setClosing(null)} onDone={() => { setClosing(null); setTab('closed'); }} />}
    </>
  );
}

function EntryDialog({ initial, id, onClose, lockedUntil }: { initial: EntryForm; id?: string; onClose(): void; lockedUntil: string | null }) {
  const { snap, saveEntry } = useStore();
  const toast = useToast();
  const [f, setF] = useState(initial);
  const [errors, setErrors] = useState<EntryErrors>({});
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof EntryForm>(k: K, v: EntryForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const open = snap.notebook.filter((n) => n.status === 'open' && n.id !== id);
  const warnings = useMemo(() => entryWarnings(f, snap.plan, snap.trades, open, lockedUntil), [f, snap.plan, snap.trades, open, lockedUntil]);
  const err = (k: keyof EntryForm) => errors[k] ?? null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const { errors: errs, entry } = validateEntry(f);
    setErrors(errs);
    if (!entry) { toast('Fix the highlighted fields.', 'error'); return; }
    setBusy(true);
    const prior = id ? snap.notebook.find((n) => n.id === id) : undefined;
    const saved = await saveEntry({ ...entry, ...(prior ? { id: prior.id, status: prior.status, tradeId: prior.tradeId, closeNote: prior.closeNote } : {}) });
    setBusy(false);
    if (saved) { toast(id ? 'Entry updated.' : 'Entry saved. Take your own platform trade, then close it here.'); onClose(); }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} wide title={id ? 'Edit entry' : 'New notebook entry'} description="Times are UTC. Write the plan before you know the result.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Account" error={err('account')}>{(p) => <Input {...p} list="nb-accts" value={f.account} onChange={(e) => set('account', e.target.value)} />}</Field>
          <Field label="Instrument" error={err('instrument')}>{(p) => <Input {...p} placeholder="EURUSD" value={f.instrument} onChange={(e) => set('instrument', e.target.value)} />}</Field>
          <Field label="Direction" error={err('direction')}>{(p) => <Select {...p} value={f.direction} onChange={(e) => set('direction', e.target.value)}><option value="buy">Buy / long</option><option value="sell">Sell / short</option></Select>}</Field>
          <datalist id="nb-accts">{snap.accounts.map((a) => <option key={a.id} value={a.name} />)}</datalist>
          <Field label="Opened (UTC)" error={err('open')}>{(p) => <Input {...p} type="datetime-local" value={f.open} onChange={(e) => set('open', e.target.value)} />}</Field>
          <Field label="Entry price" error={err('entry')}>{(p) => <Input {...p} inputMode="decimal" value={f.entry} onChange={(e) => set('entry', e.target.value)} />}</Field>
          <Field label="Size (lots)" error={err('size')}>{(p) => <Input {...p} inputMode="decimal" value={f.size} onChange={(e) => set('size', e.target.value)} />}</Field>
          <Field label="Stop-loss" error={err('stop')}>{(p) => <Input {...p} inputMode="decimal" value={f.stop} onChange={(e) => set('stop', e.target.value)} />}</Field>
          <Field label="Target" error={err('target')}>{(p) => <Input {...p} inputMode="decimal" value={f.target} onChange={(e) => set('target', e.target.value)} />}</Field>
          <Field label="Planned risk ($)" hint="Leave blank to estimate from the stop (USD pairs and gold)." error={err('risk')}>{(p) => <Input {...p} inputMode="decimal" value={f.risk} onChange={(e) => set('risk', e.target.value)} />}</Field>
          <Field label="Strategy">{(p) => <Input {...p} value={f.strategy} onChange={(e) => set('strategy', e.target.value)} />}</Field>
          <Field label="Setup">{(p) => <Input {...p} value={f.setup} onChange={(e) => set('setup', e.target.value)} />}</Field>
          <Field label="How do you feel? (optional)">{(p) => <Select {...p} value={f.emotion} onChange={(e) => set('emotion', e.target.value)}><option value="">—</option>{EMOTIONS.map((x) => <option key={x}>{x}</option>)}</Select>}</Field>
        </div>
        <Field label="Why this trade? Where are you wrong?" error={err('thesis')}>{(p) => <Textarea {...p} value={f.thesis} onChange={(e) => set('thesis', e.target.value)} placeholder="Pullback to the 4h level in an uptrend. Wrong if price closes below 1.0950." />}</Field>
        <Field label="Does this trade follow your plan?">{(p) => <Select {...p} value={f.followed} onChange={(e) => set('followed', e.target.value as EntryForm['followed'])}><option value="">Not sure / skip</option><option value="yes">Yes</option><option value="no">No</option></Select>}</Field>
        <div><p className="label">Behavior tags</p><TagPicker value={f.tags} onChange={(v) => set('tags', v)} /></div>
        {warnings.length > 0 && (
          <ul className="space-y-1 rounded-lg border border-line p-3 text-sm" aria-label="Pre-trade check">
            {warnings.map((w) => <li key={w.text} className={w.level === 'warn' ? 'text-warn' : 'text-muted'}>{w.level === 'warn' ? 'Check: ' : 'Tip: '}{w.text}</li>)}
          </ul>
        )}
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>{id ? 'Save changes' : 'Save entry'}</Button></div>
      </form>
    </Dialog>
  );
}

function CloseDialog({ entry, onClose, onDone }: { entry: NotebookEntry; onClose(): void; onDone(): void }) {
  const { closeEntry } = useStore();
  const toast = useToast();
  const [f, setF] = useState<CloseForm>(emptyClose());
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof CloseForm>(k: K, v: CloseForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const est = estimatePnl(entry.instrument, entry.direction, entry.entry, Number(f.exit), entry.size);
  const showEst = f.exit.trim() !== '' && est !== null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const { errors: errs, trade } = closeToTrade(entry, f);
    setErrors(errs);
    if (!trade) { toast('Fix the highlighted fields.', 'error'); return; }
    setBusy(true);
    const created = await closeEntry(entry, trade, f.note.trim() || null);
    setBusy(false);
    if (created) { toast('Trade closed and added to your journal.'); onDone(); }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title={`Close ${entry.instrument} ${entry.direction}`} description="This creates a normal journal trade with your plan attached. Times are UTC.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Exit price" error={errors.exit ?? null}>{(p) => <Input {...p} inputMode="decimal" value={f.exit} onChange={(e) => set('exit', e.target.value)} />}</Field>
          <Field label="Closed (UTC)" error={errors.close ?? null}>{(p) => <Input {...p} type="datetime-local" value={f.close} onChange={(e) => set('close', e.target.value)} />}</Field>
          <Field label="Profit / loss before costs" hint="Negative for a loss." error={errors.gross ?? null}>{(p) => <Input {...p} inputMode="decimal" value={f.gross} onChange={(e) => set('gross', e.target.value)} />}</Field>
          <Field label="Costs (commission, fees, swap)" error={errors.fees ?? null}>{(p) => <Input {...p} inputMode="decimal" value={f.fees} onChange={(e) => set('fees', e.target.value)} />}</Field>
        </div>
        {showEst && (
          <p className="text-sm text-muted">Estimate from prices: <strong className="tabular-nums">{est}</strong>. Your broker's figure is the truth.{' '}
            <button type="button" className="text-brand underline" onClick={() => set('gross', String(est))}>Use estimate</button></p>
        )}
        <Field label="Did you follow your plan?">{(p) => <Select {...p} value={f.followed} onChange={(e) => set('followed', e.target.value as CloseForm['followed'])}><option value="">Same as the entry</option><option value="yes">Yes</option><option value="no">No</option></Select>}</Field>
        <Field label="Lesson (optional)">{(p) => <Textarea {...p} value={f.note} onChange={(e) => set('note', e.target.value)} placeholder="One sentence: what would you repeat or change?" />}</Field>
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>Close and save</Button></div>
      </form>
    </Dialog>
  );
}
