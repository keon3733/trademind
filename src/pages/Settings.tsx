import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Download, Plus, Trash2, UserCheck } from 'lucide-react';
import { useAuth } from '../app/auth';
import { useStore } from '../app/store';
import { useTheme, type ThemePref } from '../app/theme';
import { useToast } from '../app/toast';
import { PageHeader } from '../components/AppShell';
import { Badge, Button, Callout, Card, Dialog, Field, Input, Switch, Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui';
import { DEFAULT_WEIGHTS, type ComponentKey } from '../lib/discipline';
import { DEFAULT_PLAN, type TradingPlan } from '../lib/types';
import { dateTime } from '../lib/fmt';

const SESSIONS = ['Asia', 'London', 'New York', 'Off-hours'];

type NumKey = 'startingBalance' | 'maxTradesPerDay' | 'maxTradesPerSession' | 'maxDailyLoss' | 'maxRiskPerTradePct' | 'maxOpenRiskPct' | 'cooldownMinutes' | 'cooldownAfterConsecutiveLosses' | 'revengeWindowMin' | 'oversizeFactor' | 'maxStrategiesPerWeek' | 'maxCorrelatedPositions';
const NUM_FIELDS: { key: NumKey; label: string; hint?: string; min: number; max: number; int?: boolean }[] = [
  { key: 'startingBalance', label: 'Starting balance', hint: 'Used for risk percentages and the equity curve.', min: 1, max: 1e9 },
  { key: 'maxTradesPerDay', label: 'Max trades per day', min: 1, max: 200, int: true },
  { key: 'maxTradesPerSession', label: 'Max trades per session', min: 1, max: 200, int: true },
  { key: 'maxDailyLoss', label: 'Max daily loss', hint: 'In account currency.', min: 1, max: 1e9 },
  { key: 'maxRiskPerTradePct', label: 'Max risk per trade (%)', hint: 'Of starting balance.', min: 0.01, max: 100 },
  { key: 'maxOpenRiskPct', label: 'Max aggregate open risk (%)', hint: 'Only checked when planned risk is recorded.', min: 0.01, max: 100 },
  { key: 'cooldownMinutes', label: 'Cooldown (minutes)', min: 1, max: 1440, int: true },
  { key: 'cooldownAfterConsecutiveLosses', label: 'Cooldown after N losses in a row', min: 1, max: 50, int: true },
  { key: 'revengeWindowMin', label: 'Revenge-trade window (minutes)', hint: 'Re-entry this soon after a loss is flagged as possible revenge trading.', min: 1, max: 240, int: true },
  { key: 'oversizeFactor', label: 'Oversize factor', hint: 'Flag a size this many times your recent average after a loss.', min: 1, max: 10 },
  { key: 'maxStrategiesPerWeek', label: 'Max strategies per week', min: 1, max: 50, int: true },
  { key: 'maxCorrelatedPositions', label: 'Max correlated positions', min: 1, max: 50, int: true },
];

const WEIGHT_LABELS: Record<ComponentKey, string> = { plan: 'Trading-plan adherence', risk: 'Risk management', impulse: 'Impulsive-entry control', limits: 'Session & trade limits', journal: 'Journal completion' };

function PlanTab() {
  const { snap, savePlan } = useStore();
  const [vals, setVals] = useState<Record<NumKey, string>>(() => Object.fromEntries(NUM_FIELDS.map((f) => [f.key, String(snap.plan[f.key])])) as Record<NumKey, string>);
  const [sessions, setSessions] = useState<string[]>(snap.plan.allowedSessions);
  const [checklist, setChecklist] = useState<string[]>(snap.plan.checklist);
  const [weights, setWeights] = useState<Record<ComponentKey, string>>(() => Object.fromEntries(Object.entries(snap.weights).map(([k, v]) => [k, String(Math.round(v * 100))])) as Record<ComponentKey, string>);
  const [draft, setDraft] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  function validate() {
    const e: Record<string, string> = {};
    for (const f of NUM_FIELDS) {
      const n = Number(vals[f.key]);
      if (vals[f.key].trim() === '' || !Number.isFinite(n)) e[f.key] = 'Enter a number.';
      else if (n < f.min || n > f.max) e[f.key] = `Must be between ${f.min} and ${f.max}.`;
      else if (f.int && !Number.isInteger(n)) e[f.key] = 'Use a whole number.';
    }
    if (Number(vals.maxTradesPerSession) > Number(vals.maxTradesPerDay)) e.maxTradesPerSession = 'Cannot exceed the daily limit.';
    const w = (Object.keys(weights) as ComponentKey[]).map((k) => Number(weights[k]));
    if (w.some((x) => !Number.isFinite(x) || x < 0 || x > 100)) e.weights = 'Weights must be numbers from 0 to 100.';
    else if (w.reduce((a, b) => a + b, 0) <= 0) e.weights = 'At least one weight must be above 0.';
    if (checklist.length === 0) e.checklist = 'Keep at least one checklist question.';
    return e;
  }

  async function save() {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    const plan: TradingPlan = { ...snap.plan, ...(Object.fromEntries(NUM_FIELDS.map((f) => [f.key, Number(vals[f.key])])) as Pick<TradingPlan, NumKey>), allowedSessions: sessions, checklist };
    const total = (Object.keys(weights) as ComponentKey[]).reduce((s, k) => s + Number(weights[k]), 0);
    const w = Object.fromEntries((Object.keys(weights) as ComponentKey[]).map((k) => [k, Number(weights[k]) / total])) as Record<ComponentKey, number>;
    await savePlan(plan, w);
  }

  const addQ = () => { const q = draft.trim().slice(0, 140); if (q && !checklist.includes(q)) setChecklist([...checklist, q]); setDraft(''); };
  const reset = () => {
    setVals(Object.fromEntries(NUM_FIELDS.map((f) => [f.key, String(DEFAULT_PLAN[f.key])])) as Record<NumKey, string>);
    setSessions(DEFAULT_PLAN.allowedSessions); setChecklist(DEFAULT_PLAN.checklist);
    setWeights(Object.fromEntries(Object.entries(DEFAULT_WEIGHTS).map(([k, v]) => [k, String(Math.round(v * 100))])) as Record<ComponentKey, string>);
    setErrors({});
  };

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }} noValidate>
      <Card title="Risk limits and rules" subtitle="These drive session protection, alerts and the discipline score. Changes are recorded in an audit log.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {NUM_FIELDS.map((f) => (
            <Field key={f.key} label={f.label} hint={f.hint} error={errors[f.key]}>
              {(p) => <Input {...p} inputMode="decimal" value={vals[f.key]} onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))} />}
            </Field>
          ))}
        </div>
        <fieldset className="mt-5">
          <legend className="label">Planned sessions (UTC-based)</legend>
          <div className="flex flex-wrap gap-4">
            {SESSIONS.map((s) => (
              <label key={s} className="flex items-center gap-2 text-sm">
                <Switch label={`Trade ${s}`} checked={sessions.includes(s)} onCheckedChange={(c) => setSessions((x) => (c ? [...x, s] : x.filter((y) => y !== s)))} />{s}
              </label>
            ))}
          </div>
        </fieldset>
      </Card>

      <Card title="Pre-trade checklist" subtitle="Questions you answer before each entry. Questions about chasing, recovering losses, revenge or FOMO count as a concern when answered Yes.">
        <ul className="divide-y divide-line">
          {checklist.map((q) => (
            <li key={q} className="flex items-center justify-between gap-2 py-2 text-sm">{q}
              <Button type="button" variant="quiet" size="icon" aria-label={`Remove “${q}”`} onClick={() => setChecklist(checklist.filter((x) => x !== q))}><Trash2 className="h-4 w-4" aria-hidden /></Button>
            </li>
          ))}
        </ul>
        {errors.checklist && <p className="mt-1 text-xs text-loss" role="alert">{errors.checklist}</p>}
        <div className="mt-3 flex gap-2">
          <Input aria-label="New checklist question" placeholder="Add your own question…" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addQ(); } }} />
          <Button type="button" variant="ghost" onClick={addQ}><Plus className="h-4 w-4" aria-hidden />Add</Button>
        </div>
      </Card>

      <Card title="Discipline score weights" subtitle="Provisional defaults you can change. The score is a self-improvement aid and is not scientifically validated. Weights are rescaled to total 100%.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {(Object.keys(WEIGHT_LABELS) as ComponentKey[]).map((k) => (
            <Field key={k} label={`${WEIGHT_LABELS[k]} (%)`}>{(p) => <Input {...p} inputMode="numeric" value={weights[k]} onChange={(e) => setWeights((w) => ({ ...w, [k]: e.target.value }))} />}</Field>
          ))}
        </div>
        {errors.weights && <p className="mt-2 text-xs text-loss" role="alert">{errors.weights}</p>}
      </Card>

      <div className="flex flex-wrap gap-2">
        <Button type="submit">Save plan</Button>
        <Button type="button" variant="ghost" onClick={reset}>Reset to defaults</Button>
      </div>
      {Object.keys(errors).length > 0 && <p className="text-sm text-loss" role="alert">Please fix the highlighted fields.</p>}

      <Card title="Change log" subtitle="Every change to your risk settings">
        {snap.planChanges.length === 0 ? <p className="text-sm text-muted">No changes recorded yet.</p> : (
          <ul className="divide-y divide-line text-sm">
            {snap.planChanges.slice(0, 20).map((c) => (
              <li key={c.id} className="py-2">
                <p className="text-xs text-muted">{dateTime(c.changedAt)}</p>
                <p>{Object.keys(c.after).map((k) => `${k}: ${JSON.stringify((c.before as Record<string, unknown> | null)?.[k] ?? '—')} → ${JSON.stringify((c.after as Record<string, unknown>)[k])}`).join(' · ') || 'Updated'}</p>
              </li>))}
          </ul>)}
      </Card>
    </form>
  );
}

function AccountTab() {
  const { email, mode, signOut } = useAuth();
  const { pref, setPref } = useTheme();
  const toast = useToast();
  const { repo, snap, reload, exportJson, exportCsv } = useStore();
  const [coachId, setCoachId] = useState('');
  const [coachErr, setCoachErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [delErr, setDelErr] = useState<string | null>(null);

  async function grant() {
    setCoachErr(null);
    try { await repo.grantCoach(coachId.trim()); setCoachId(''); await reload(); toast('Coach access granted.'); }
    catch (e) { setCoachErr((e as Error).message); }
  }
  async function revoke(id: string) {
    try { await repo.revokeCoach(id); await reload(); toast('Coach access revoked.'); } catch (e) { toast((e as Error).message, 'error'); }
  }
  async function remove() {
    setBusy(true); setDelErr(null);
    try { await repo.deleteAccount(); await signOut(); }
    catch (e) { setDelErr((e as Error).message); setBusy(false); }
  }

  const active = snap.coachGrants.filter((g) => !g.revokedAt);
  return (
    <div className="space-y-4">
      <Card title="Profile"><p className="text-sm">{email ?? 'Demo mode'}</p><p className="text-xs text-muted">{mode === 'local' ? 'Demo mode: data is stored in this browser only.' : 'Signed in. Your data is private to you through row-level security.'}</p></Card>

      <Card title="Appearance">
        <div role="radiogroup" aria-label="Theme" className="flex flex-wrap gap-2">
          {([['light', 'Light'], ['dark', 'Dark'], ['system', 'Automatic']] as [ThemePref, string][]).map(([v, l]) => (
            <button key={v} type="button" role="radio" aria-checked={pref === v} onClick={() => setPref(v)}
              className={`h-9 rounded-lg border px-4 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${pref === v ? 'border-brand bg-brand/15 text-brand' : 'border-line text-muted hover:bg-surface2'}`}>{l}</button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">Automatic follows your device's light/dark setting.</p>
      </Card>

      <Card title="Coach access" subtitle="Nobody can see your journal unless you explicitly grant access here. You can revoke it at any time.">
        {mode === 'local' ? <p className="text-sm text-muted">Coach sharing needs an account (Supabase mode).</p> : (
          <>
            {active.length > 0 && <ul className="mb-3 divide-y divide-line text-sm">{active.map((g) => <li key={g.id} className="flex items-center justify-between gap-2 py-2"><span className="min-w-0 truncate"><UserCheck className="mr-1 inline h-4 w-4 text-gain" aria-hidden /><span className="font-mono text-xs">{g.coachId}</span> <Badge>since {dateTime(g.grantedAt)}</Badge></span><Button variant="danger" size="sm" onClick={() => void revoke(g.id)}>Revoke</Button></li>)}</ul>}
            <form className="flex flex-wrap items-start gap-2" onSubmit={(e) => { e.preventDefault(); void grant(); }}>
              <div className="min-w-[16rem] flex-1"><Field label="Coach's user ID" error={coachErr}>{(p) => <Input {...p} value={coachId} onChange={(e) => setCoachId(e.target.value)} placeholder="123e4567-e89b-12d3-a456-426614174000" />}</Field></div>
              <Button type="submit" className="mt-5" disabled={!coachId.trim()}>Grant read access</Button>
            </form>
          </>
        )}
      </Card>

      <Card title="Your data" subtitle="Export everything we hold about you, any time.">
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => void exportJson()}><Download className="h-4 w-4" aria-hidden />Export all data (JSON)</Button>
          <Button variant="ghost" onClick={exportCsv}><Download className="h-4 w-4" aria-hidden />Export journal (CSV)</Button>
        </div>
      </Card>

      <Card title="Delete account" className="border-loss/40">
        <p className="text-sm text-muted">Permanently deletes your account, trades, imports, reviews and settings. This can't be undone — export first if you want a copy.</p>
        <Button variant="danger" className="mt-3" onClick={() => { setTyped(''); setDelErr(null); setConfirm(true); }}><Trash2 className="h-4 w-4" aria-hidden />Delete my account…</Button>
      </Card>

      <Dialog open={confirm} onOpenChange={(o) => !busy && setConfirm(o)} title="Delete your account?" description="All of your data will be permanently removed.">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (typed === 'DELETE') void remove(); }}>
          <Field label="Type DELETE to confirm" error={delErr}>{(p) => <Input {...p} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoFocus />}</Field>
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" disabled={busy} onClick={() => setConfirm(false)}>Cancel</Button><Button type="submit" variant="dangerSolid" loading={busy} disabled={typed !== 'DELETE' || busy}>Delete permanently</Button></div>
        </form>
      </Dialog>
    </div>
  );
}

export default function SettingsPage() {
  const { tab = 'plan' } = useParams();
  const nav = useNavigate();
  const value = tab === 'account' ? 'account' : 'plan';
  return (
    <>
      <PageHeader title="Settings" subtitle="Your trading plan, risk limits and account." />
      <Tabs value={value} onValueChange={(v) => nav(`/settings/${v}`)}>
        <TabsList aria-label="Settings sections"><TabsTrigger value="plan">Trading plan</TabsTrigger><TabsTrigger value="account">Account &amp; data</TabsTrigger></TabsList>
        <TabsContent value="plan"><PlanTab /></TabsContent>
        <TabsContent value="account"><AccountTab /></TabsContent>
      </Tabs>
      <div className="mt-4"><Callout>TradeMind is a trading-improvement tool. It does not give signals, guarantee profits, or place orders at your broker.</Callout></div>
    </>
  );
}
