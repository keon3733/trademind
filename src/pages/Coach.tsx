import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, LockKeyhole, ShieldAlert, ShieldCheck, Unlock } from 'lucide-react';
import { useStore } from '../app/store';
import { PageHeader } from '../components/AppShell';
import { Badge, Button, Callout, Card, EmptyState, Field, Input, ProgressBar, Select, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from '../components/ui';
import { checkProtection, dailyRiskUsage } from '../lib/protection';
import { dayKey, sessionOf } from '../lib/sessions';
import { dateTime, money, pct } from '../lib/fmt';
import { mergePartials } from '../lib/metrics';
import type { ProtectionEvent } from '../data/models';

/** Items phrased as a risk ("Am I chasing price?") are healthy when answered No. */
const isNegative = (q: string) => /chasing|recover|revenge|fomo/i.test(q);
const SESSIONS = ['Asia', 'London', 'New York', 'Off-hours'];

type Answer = 'yes' | 'no' | undefined;

function Checkpoint() {
  const { snap, lockedUntil, addCheckIn, logProtection } = useStore();
  const { plan } = snap;
  const trades = useMemo(() => mergePartials(snap.trades), [snap.trades]);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [risk, setRisk] = useState('');
  const [session, setSession] = useState(sessionOf(new Date().toISOString()));
  const [override, setOverride] = useState('');
  const [done, setDone] = useState<null | { proceeded: boolean }>(null);

  const now = new Date();
  const plannedRisk = risk.trim() === '' ? undefined : Number(risk);
  const riskInvalid = plannedRisk !== undefined && (!Number.isFinite(plannedRisk) || plannedRisk < 0);
  const check = checkProtection(trades, plan, now, { lockedUntil }, { plannedRisk: riskInvalid ? undefined : plannedRisk, session });

  const concerns = plan.checklist.filter((q) => {
    const a = answers[q];
    if (a === undefined) return false;
    return isNegative(q) ? a === 'yes' : a === 'no';
  });
  const unanswered = plan.checklist.filter((q) => answers[q] === undefined);
  const reasons = [...check.reasons, ...concerns.map((q) => `Checklist concern: "${q}" — answered ${answers[q]}`)];
  const blocked = check.status === 'blocked';
  const needsOverride = blocked || concerns.length > 0 || check.status === 'warn';
  const overrideOk = override.trim().length >= 5;
  const canProceed = unanswered.length === 0 && !riskInvalid && (!needsOverride || overrideOk);

  async function proceed() {
    await addCheckIn({ kind: 'pre_trade', answers: { ...answers, plannedRisk: plannedRisk ?? null, session, source: 'self_reported' } });
    if (needsOverride) {
      await logProtection({ kind: blocked || concerns.length ? 'override' : 'warning', reasons, followup: override.trim() || null });
    }
    setDone({ proceeded: true });
  }
  function reset() { setAnswers({}); setRisk(''); setOverride(''); setDone(null); }

  if (done) {
    return (
      <Card>
        <div className="flex flex-col items-center gap-3 py-6 text-center" role="status">
          <CheckCircle2 className="h-8 w-8 text-gain" aria-hidden />
          <h2 className="text-lg font-semibold">Checkpoint recorded</h2>
          <p className="max-w-md text-sm text-muted">Your answers were saved as self-reported. Place your order with your broker — TradeMind can't place or block orders. Log the trade here when it closes.</p>
          <div className="flex gap-2"><Link to="/journal?new=1"><Button>Log a trade</Button></Link><Button variant="ghost" onClick={reset}>New checkpoint</Button></div>
        </div>
      </Card>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2" title="Before you enter" subtitle="Answer honestly — this is only for you. Customize the questions under Settings → Trading Plan.">
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (canProceed) void proceed(); }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Planned risk on this trade" hint={`Your per-trade limit is ${money((plan.startingBalance * plan.maxRiskPerTradePct) / 100)} (${plan.maxRiskPerTradePct}% of starting balance).`} error={riskInvalid ? 'Enter a number of 0 or more.' : null}>
              {(p) => <Input {...p} inputMode="decimal" placeholder="e.g. 80" value={risk} onChange={(e) => setRisk(e.target.value)} />}
            </Field>
            <Field label="Session">
              {(p) => <Select {...p} value={session} onChange={(e) => setSession(e.target.value)}>{SESSIONS.map((s) => <option key={s}>{s}</option>)}</Select>}
            </Field>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium">Checklist</legend>
            <ul className="divide-y divide-line rounded-lg border border-line">
              {plan.checklist.map((q, i) => (
                <li key={q} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                  <span id={`q${i}`} className="text-sm">{q}</span>
                  <div role="radiogroup" aria-labelledby={`q${i}`} className="flex gap-1.5">
                    {(['yes', 'no'] as const).map((v) => {
                      const on = answers[q] === v;
                      const concern = on && (isNegative(q) ? v === 'yes' : v === 'no');
                      return (
                        <button key={v} type="button" role="radio" aria-checked={on}
                          onClick={() => setAnswers((a) => ({ ...a, [q]: v }))}
                          className={`h-8 min-w-[3.25rem] rounded-lg border px-3 text-sm font-medium capitalize focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${on ? (concern ? 'border-warn bg-warn/15 text-warn' : 'border-brand bg-brand/15 text-brand') : 'border-line text-muted hover:bg-surface2'}`}>
                          {on && concern ? '⚠ ' : ''}{v}
                        </button>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ul>
          </fieldset>

          {(reasons.length > 0) && (
            <Callout tone={blocked ? 'loss' : 'warn'} title={blocked ? 'Your own rules say stop' : 'Heads up'}>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">{reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            </Callout>
          )}

          {needsOverride && (
            <Field label="Why are you proceeding anyway?" hint="Overrides are logged so you can review them later. Write at least a few words.">
              {(p) => <Textarea {...p} value={override} onChange={(e) => setOverride(e.target.value)} maxLength={500} />}
            </Field>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!canProceed}>{needsOverride ? 'Override and record' : 'Record checkpoint'}</Button>
            {unanswered.length > 0 && <span className="text-xs text-muted">{unanswered.length} question{unanswered.length === 1 ? '' : 's'} left</span>}
            <Button type="button" variant="quiet" onClick={reset}>Clear</Button>
          </div>
        </form>
      </Card>

      <StatusCard />
    </div>
  );
}

function StatusCard() {
  const { snap, lockedUntil } = useStore();
  const trades = useMemo(() => mergePartials(snap.trades), [snap.trades]);
  const now = new Date();
  const check = checkProtection(trades, snap.plan, now, { lockedUntil });
  const usage = dailyRiskUsage(trades, snap.plan, now);
  const today = trades.filter((t) => dayKey(t.openTime) === now.toISOString().slice(0, 10)).length;
  const Icon = check.status === 'ok' ? ShieldCheck : ShieldAlert;
  return (
    <Card title="Today's guardrails" subtitle="Based on your plan and logged trades (UTC day)">
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Icon className={`h-5 w-5 ${check.status === 'ok' ? 'text-gain' : check.status === 'warn' ? 'text-warn' : 'text-loss'}`} aria-hidden />
          <span className="text-sm font-medium">{{ ok: 'Within your limits', warn: 'Approaching a limit', blocked: 'A limit has been reached' }[check.status]}</span>
        </div>
        {check.reasons.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-muted">{check.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
        <div>
          <div className="mb-1 flex justify-between text-sm"><span>Daily loss used</span><span className="tabular-nums">{pct(usage.pct, 0)}</span></div>
          <ProgressBar value={usage.pct} label="Daily loss limit used" tone={usage.pct >= 100 ? 'loss' : usage.pct >= 70 ? 'warn' : 'gain'} />
          <p className="mt-1 text-xs text-muted">{money(usage.used)} of {money(usage.limit)}</p>
        </div>
        <div>
          <div className="mb-1 flex justify-between text-sm"><span>Trades today</span><span className="tabular-nums">{today}/{snap.plan.maxTradesPerDay}</span></div>
          <ProgressBar value={today} max={snap.plan.maxTradesPerDay} label="Daily trades used" tone={today >= snap.plan.maxTradesPerDay ? 'loss' : 'brand'} />
        </div>
      </div>
    </Card>
  );
}

const KIND_LABEL: Record<ProtectionEvent['kind'], string> = { warning: 'Warning', override: 'Override', lock: 'Session locked', cooldown: 'Cooldown', unlock: 'Unlocked' };

function Protection() {
  const { snap, lockedUntil, logProtection } = useStore();
  const [minutes, setMinutes] = useState('60');
  const [why, setWhy] = useState('');
  const active = !!lockedUntil;

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-1">
        <StatusCard />
        <Card title="Voluntary session lock" subtitle="A deliberate pause you choose for yourself">
          {active ? (
            <div className="space-y-3">
              <Callout tone="warn" title="Locked">Until {new Date(lockedUntil!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. TradeMind will warn you before you log or check a new trade.</Callout>
              <Button variant="ghost" onClick={() => void logProtection({ kind: 'unlock', reasons: ['Lock ended early by trader'], followup: null })}><Unlock className="h-4 w-4" aria-hidden />End lock early</Button>
            </div>
          ) : (
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void logProtection({ kind: 'lock', reasons: [why.trim() || 'Voluntary lock'], until: new Date(Date.now() + Number(minutes) * 60000).toISOString() }); setWhy(''); }}>
              <Field label="Lock for">{(p) => <Select {...p} value={minutes} onChange={(e) => setMinutes(e.target.value)}>{[['15', '15 minutes'], ['30', '30 minutes'], ['60', '1 hour'], ['240', '4 hours'], ['720', '12 hours']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>}</Field>
              <Field label="Reason (optional)">{(p) => <Input {...p} value={why} onChange={(e) => setWhy(e.target.value)} maxLength={200} placeholder="e.g. two losses in a row" />}</Field>
              <Button type="submit"><LockKeyhole className="h-4 w-4" aria-hidden />Lock session</Button>
            </form>
          )}
        </Card>
        <Callout title="What protection can and can't do">Protection works inside TradeMind only: it warns you, asks for a reason, and records what happened. It cannot stop or cancel orders at your broker.</Callout>
      </div>

      <Card className="lg:col-span-2" title="Warnings, overrides and what followed" subtitle="Your own audit trail">
        {snap.protection.length === 0 ? (
          <EmptyState title="Nothing recorded yet" body="Warnings, overrides, locks and cooldowns will show up here, newest first." />
        ) : (
          <ul className="divide-y divide-line">
            {snap.protection.slice(0, 50).map((e) => (
              <li key={e.id} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={e.kind === 'override' ? 'warn' : e.kind === 'lock' ? 'brand' : e.kind === 'unlock' ? 'gain' : 'neutral'}>{KIND_LABEL[e.kind]}</Badge>
                  <span className="text-xs text-muted">{dateTime(e.createdAt)}</span>
                </div>
                {e.reasons.length > 0 && <ul className="mt-1 list-disc pl-5 text-sm">{e.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
                {e.followup && <p className="mt-1 text-sm text-muted">Your note: {e.followup}</p>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Goals() {
  const { snap } = useStore();
  const { plan } = snap;
  const rows: [string, string][] = [
    ['Max trades per day', String(plan.maxTradesPerDay)],
    ['Max trades per session', String(plan.maxTradesPerSession)],
    ['Max daily loss', money(plan.maxDailyLoss)],
    ['Max risk per trade', `${plan.maxRiskPerTradePct}% of balance`],
    ['Max open risk', `${plan.maxOpenRiskPct}% of balance`],
    ['Cooldown', `${plan.cooldownMinutes} min after ${plan.cooldownAfterConsecutiveLosses} losses in a row`],
    ['Planned sessions', plan.allowedSessions.join(', ') || 'Any'],
  ];
  const last = snap.reviews[snap.reviews.length - 1];
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card title="Your rules today" action={<Link to="/settings/plan" className="text-xs text-brand hover:underline">Edit plan</Link>}>
        <dl className="divide-y divide-line text-sm">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-muted">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}</dl>
      </Card>
      <Card title="Goal from your last review">
        {last ? <><p className="text-sm font-medium">{last.nextGoal || 'No goal set.'}</p><p className="mt-1 text-xs text-muted">Set on {last.day}</p></> : <EmptyState title="No review yet" body="Complete a post-session review and your goal for next time will show up here." action={<Link to="/reports"><Button size="sm">Open reports</Button></Link>} />}
      </Card>
    </div>
  );
}

export default function Coach() {
  return (
    <>
      <PageHeader title="Discipline Coach" subtitle="Check yourself before you trade, and keep your own limits in view." />
      <Tabs defaultValue="checkpoint">
        <TabsList aria-label="Coach sections">
          <TabsTrigger value="checkpoint">Pre-trade checkpoint</TabsTrigger>
          <TabsTrigger value="protection">Session protection</TabsTrigger>
          <TabsTrigger value="goals">Rules &amp; goals</TabsTrigger>
        </TabsList>
        <TabsContent value="checkpoint"><Checkpoint /></TabsContent>
        <TabsContent value="protection"><Protection /></TabsContent>
        <TabsContent value="goals"><Goals /></TabsContent>
      </Tabs>
    </>
  );
}
