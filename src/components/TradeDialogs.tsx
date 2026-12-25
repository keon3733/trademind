import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useStore } from '../app/store';
import { useToast } from '../app/toast';
import { BEHAVIOR_TAGS, EMOTIONS, EMPTY_FORM, validateManualTrade, type ManualForm } from '../lib/manual';
import { dedupeKey } from '../lib/csv';
import { dateTime } from '../lib/fmt';
import { rMultiple } from '../lib/metrics';
import { rr } from '../lib/fmt';
import type { Trade } from '../lib/types';
import { Badge, Button, Callout, Dialog, Field, Input, Pnl, ProvenanceBadge, Select, Textarea } from './ui';
import { cn } from '../lib/cn';

export function TagPicker({ value, onChange }: { value: string[]; onChange(v: string[]): void }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Behavior tags">
      {BEHAVIOR_TAGS.map((t) => {
        const on = value.includes(t);
        return (
          <button key={t} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== t) : [...value, t])}
            className={cn('rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand', on ? 'border-brand bg-brand/15 text-brand' : 'border-line text-muted hover:bg-surface2')}>
            {on ? '✓ ' : ''}{t}
          </button>
        );
      })}
    </div>
  );
}

const SESSIONS = ['Asia', 'London', 'New York', 'Off-hours'];

export function NewTradeDialog({ open, onOpenChange }: { open: boolean; onOpenChange(o: boolean): void }) {
  const { addTrade, snap, addCheckIn } = useStore();
  const toast = useToast();
  const [f, setF] = useState<ManualForm>({ ...EMPTY_FORM, account: snap.accounts[0]?.name ?? 'Main account' });
  const [errors, setErrors] = useState<Partial<Record<keyof ManualForm, string>>>({});
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof ManualForm>(k: K, v: ManualForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const existing = useMemo(() => new Set(snap.trades.map(dedupeKey)), [snap.trades]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const { errors: errs, trade } = validateManualTrade(f);
    setErrors(errs);
    if (!trade) { toast('Fix the highlighted fields.', 'error'); return; }
    if (existing.has(dedupeKey(trade)) && !window.confirm('A trade with the same account, instrument, time, size and entry already exists. Add it anyway?')) return;
    setBusy(true);
    const created = await addTrade(trade);
    setBusy(false);
    if (created) {
      if (f.emotion) await addCheckIn({ kind: 'emotional', tradeId: created.id, emotion: f.emotion, answers: { source: 'self_reported' } });
      toast('Trade saved.');
      setF({ ...EMPTY_FORM, account: f.account });
      onOpenChange(false);
    }
  }
  const err = (k: keyof ManualForm) => errors[k] ?? null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange} wide title="Add a trade" description="Manual entries are labelled “Manual entry” and are never shown as verified. Times are UTC.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Account" error={err('account')}>{(p) => <Input {...p} list="accts" value={f.account} onChange={(e) => set('account', e.target.value)} />}</Field>
          <Field label="Instrument" error={err('instrument')}>{(p) => <Input {...p} placeholder="EURUSD" value={f.instrument} onChange={(e) => set('instrument', e.target.value)} />}</Field>
          <Field label="Direction" error={err('direction')}>{(p) => <Select {...p} value={f.direction} onChange={(e) => set('direction', e.target.value)}><option value="buy">Buy / long</option><option value="sell">Sell / short</option></Select>}</Field>
          <datalist id="accts">{snap.accounts.map((a) => <option key={a.id} value={a.name} />)}</datalist>
          <Field label="Opened (UTC)" error={err('open')}>{(p) => <Input {...p} type="datetime-local" value={f.open} onChange={(e) => set('open', e.target.value)} />}</Field>
          <Field label="Closed (UTC)" error={err('close')}>{(p) => <Input {...p} type="datetime-local" value={f.close} onChange={(e) => set('close', e.target.value)} />}</Field>
          <Field label="Size (lots)" error={err('size')}>{(p) => <Input {...p} inputMode="decimal" value={f.size} onChange={(e) => set('size', e.target.value)} />}</Field>
          <Field label="Entry price" error={err('entry')}>{(p) => <Input {...p} inputMode="decimal" value={f.entry} onChange={(e) => set('entry', e.target.value)} />}</Field>
          <Field label="Exit price" error={err('exit')}>{(p) => <Input {...p} inputMode="decimal" value={f.exit} onChange={(e) => set('exit', e.target.value)} />}</Field>
          <Field label="Gross P&L ($)" error={err('gross')} hint="Negative for a loss.">{(p) => <Input {...p} inputMode="decimal" value={f.gross} onChange={(e) => set('gross', e.target.value)} />}</Field>
          <Field label="Costs ($)" error={err('fees')} hint="Commission + fees + negative swap.">{(p) => <Input {...p} inputMode="decimal" value={f.fees} onChange={(e) => set('fees', e.target.value)} />}</Field>
          <Field label="Initial stop-loss" error={err('stop')}>{(p) => <Input {...p} inputMode="decimal" value={f.stop} onChange={(e) => set('stop', e.target.value)} />}</Field>
          <Field label="Target" error={err('target')}>{(p) => <Input {...p} inputMode="decimal" value={f.target} onChange={(e) => set('target', e.target.value)} />}</Field>
          <Field label="Planned risk ($)" error={err('risk')} hint="Needed for R multiples.">{(p) => <Input {...p} inputMode="decimal" value={f.risk} onChange={(e) => set('risk', e.target.value)} />}</Field>
          <Field label="Session">{(p) => <Select {...p} value={f.session} onChange={(e) => set('session', e.target.value)}><option value="">Auto from open time</option>{SESSIONS.map((s) => <option key={s}>{s}</option>)}</Select>}</Field>
          <Field label="Strategy">{(p) => <Input {...p} value={f.strategy} onChange={(e) => set('strategy', e.target.value)} />}</Field>
          <Field label="Setup">{(p) => <Input {...p} value={f.setup} onChange={(e) => set('setup', e.target.value)} />}</Field>
          <Field label="Followed your plan?">{(p) => <Select {...p} value={f.followed} onChange={(e) => set('followed', e.target.value as ManualForm['followed'])}><option value="">Not answered</option><option value="yes">Yes</option><option value="no">No — broke a rule</option></Select>}</Field>
          <Field label="How did you feel? (optional)" hint="Self-reported only.">{(p) => <Select {...p} value={f.emotion} onChange={(e) => set('emotion', e.target.value)}><option value="">Prefer not to say</option>{EMOTIONS.map((x) => <option key={x}>{x}</option>)}</Select>}</Field>
        </div>
        <div><p className="label">Behavior tags</p><TagPicker value={f.tags} onChange={(v) => set('tags', v)} /></div>
        <Field label="Notes" error={err('notes')}>{(p) => <Textarea {...p} value={f.notes} onChange={(e) => set('notes', e.target.value)} />}</Field>
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" loading={busy}>Save trade</Button></div>
      </form>
    </Dialog>
  );
}

export function TradeDetailDialog({ trade, onClose }: { trade: Trade | null; onClose(): void }) {
  const { updateTrade, deleteTrade, addCheckIn } = useStore();
  const [notes, setNotes] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  if (!trade) return null;
  const r = rMultiple(trade);
  const provenance = trade.verified ? 'verified' : 'manual';
  const patch = (p: Partial<Trade>) => void updateTrade(trade.id, p);

  return (
    <Dialog open onOpenChange={(o) => { if (!o) { setNotes(null); setConfirm(false); onClose(); } }} wide
      title={`${trade.instrument} · ${trade.direction === 'buy' ? 'Buy' : 'Sell'}`} description={`${dateTime(trade.openTime)} → ${dateTime(trade.closeTime)} UTC`}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <ProvenanceBadge kind={provenance} />
          <Badge>{trade.account}</Badge>
          <Badge>Size {trade.size}</Badge>
          {r !== null && <Badge>{rr(r)}</Badge>}
          {trade.emotion && <ProvenanceBadge kind="self_reported" />}
        </div>
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div><dt className="text-xs text-muted">Entry → Exit</dt><dd className="tabular-nums">{trade.entry} → {trade.exit}</dd></div>
          <div><dt className="text-xs text-muted">Gross</dt><dd><Pnl value={trade.grossPnl} /></dd></div>
          <div><dt className="text-xs text-muted">Costs</dt><dd className="tabular-nums">{trade.fees}</dd></div>
          <div><dt className="text-xs text-muted">Net</dt><dd><Pnl value={trade.netPnl} className="font-semibold" /></dd></div>
          <div><dt className="text-xs text-muted">Stop</dt><dd className="tabular-nums">{trade.stopLoss ?? '—'}</dd></div>
          <div><dt className="text-xs text-muted">Target</dt><dd className="tabular-nums">{trade.target ?? '—'}</dd></div>
          <div><dt className="text-xs text-muted">Planned risk</dt><dd className="tabular-nums">{trade.plannedRisk ?? '—'}</dd></div>
          <div><dt className="text-xs text-muted">Planned R:R</dt><dd className="tabular-nums">{trade.plannedRR ?? '—'}</dd></div>
        </dl>
        {trade.verified && <Callout>Price, size and P&L come straight from your imported file and can't be edited here. You can add your own context below.</Callout>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Followed your plan?">{(p) => (
            <Select {...p} value={trade.followedPlan == null ? '' : trade.followedPlan ? 'yes' : 'no'} onChange={(e) => patch({ followedPlan: e.target.value === '' ? null : e.target.value === 'yes' })}>
              <option value="">Not answered</option><option value="yes">Yes</option><option value="no">No — broke a rule</option>
            </Select>)}</Field>
          <Field label="How did you feel? (self-reported)">{(p) => (
            <Select {...p} value={trade.emotion ?? ''} onChange={(e) => { patch({ emotion: e.target.value || null }); if (e.target.value) void addCheckIn({ kind: 'emotional', tradeId: trade.id, emotion: e.target.value, answers: { source: 'self_reported' } }); }}>
              <option value="">Prefer not to say</option>{EMOTIONS.map((x) => <option key={x}>{x}</option>)}
            </Select>)}</Field>
          <Field label="Strategy">{(p) => <Input {...p} defaultValue={trade.strategy ?? ''} onBlur={(e) => e.target.value !== (trade.strategy ?? '') && patch({ strategy: e.target.value.trim() || null })} />}</Field>
          <Field label="Setup">{(p) => <Input {...p} defaultValue={trade.setup ?? ''} onBlur={(e) => e.target.value !== (trade.setup ?? '') && patch({ setup: e.target.value.trim() || null })} />}</Field>
          <Field label="Screenshot link or reference" hint="A link or filename — images are not uploaded.">{(p) => <Input {...p} defaultValue={trade.screenshotRef ?? ''} maxLength={500} onBlur={(e) => e.target.value !== (trade.screenshotRef ?? '') && patch({ screenshotRef: e.target.value.trim() || null })} />}</Field>
        </div>
        <div><p className="label">Behavior tags</p><TagPicker value={trade.tags} onChange={(v) => patch({ tags: v })} /></div>
        <Field label="Notes">{(p) => <Textarea {...p} maxLength={5000} value={notes ?? trade.notes ?? ''} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== null && notes !== (trade.notes ?? '') && patch({ notes: notes.trim() || null })} />}</Field>
        <div className="flex items-center justify-between border-t border-line pt-4">
          {confirm ? (
            <div className="flex items-center gap-2 text-sm"><span>Delete this trade?</span><Button variant="dangerSolid" size="sm" onClick={() => { void deleteTrade(trade.id); onClose(); }}>Delete</Button><Button variant="ghost" size="sm" onClick={() => setConfirm(false)}>Keep</Button></div>
          ) : <Button variant="danger" size="sm" onClick={() => setConfirm(true)}><Trash2 className="h-4 w-4" aria-hidden />Delete</Button>}
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    </Dialog>
  );
}
