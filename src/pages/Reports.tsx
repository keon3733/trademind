import { useEffect, useMemo, useState } from 'react';
import { Download, Trophy } from 'lucide-react';
import { useAnalysis, useStore } from '../app/store';
import { PageHeader } from '../components/AppShell';
import { Badge, Button, Callout, Card, ConfidenceBadge, EmptyState, Field, Input, Pnl, Select, Textarea } from '../components/ui';
import { buildReview } from '../lib/review';
import { dayKey } from '../lib/sessions';
import { dateTime } from '../lib/fmt';

export default function Reports() {
  const { snap, saveReview, exportCsv } = useStore();
  const { trades, alerts } = useAnalysis(snap.trades);

  const days = useMemo(() => [...new Set(trades.map((t) => dayKey(t.closeTime)))].sort().reverse(), [trades]);
  const [day, setDay] = useState(days[0] ?? '');
  useEffect(() => { if (!day && days[0]) setDay(days[0]); }, [days, day]);

  const dayTrades = useMemo(() => trades.filter((t) => dayKey(t.closeTime) === day), [trades, day]);
  const ids = useMemo(() => new Set(dayTrades.map((t) => t.id)), [dayTrades]);
  const dayAlerts = useMemo(() => alerts.filter((a) => a.tradeIds.some((id) => ids.has(id))), [alerts, ids]);
  const review = useMemo(() => buildReview(dayTrades, dayAlerts), [dayTrades, dayAlerts]);

  const saved = snap.reviews.find((r) => r.day === day);
  const [reflection, setReflection] = useState('');
  const [goal, setGoal] = useState('');
  useEffect(() => { setReflection(saved?.reflection ?? ''); setGoal(saved?.nextGoal ?? review.nextGoal); }, [day, saved, review.nextGoal]);

  if (snap.trades.length === 0) {
    return (<><PageHeader title="Reports" subtitle="Post-session reviews and exports." /><EmptyState title="No trades to review yet" body="Import or log some trades and your reviews will appear here." /></>);
  }

  return (
    <>
      <PageHeader title="Post-session review" subtitle="A structured look at one trading day. Built from your own data — advisory, not a verdict."
        actions={<Button variant="ghost" size="sm" onClick={exportCsv}><Download className="h-4 w-4" aria-hidden />Export journal (CSV)</Button>} />

      <div className="mb-4 max-w-xs">
        <Field label="Day">{(p) => <Select {...p} value={day} onChange={(e) => setDay(e.target.value)}>{days.map((d) => <option key={d} value={d}>{d}{snap.reviews.some((r) => r.day === d) ? ' ✓ reviewed' : ''}</option>)}</Select>}</Field>
      </div>

      {dayTrades.length === 0 ? <EmptyState title="No trades on this day" /> : (
        <div className="grid gap-4 lg:grid-cols-3 fade-in">
          <div className="space-y-4 lg:col-span-2">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {[['Trades taken', String(review.tradesTaken)], ['Followed rules', String(review.followed)], ['Broke rules', String(review.broken)], ['Not recorded', String(review.unrecorded)]].map(([k, v]) => (
                <div key={k} className="card p-4"><p className="text-xs text-muted">{k}</p><p className="mt-1 text-2xl font-semibold tabular-nums">{v}</p></div>
              ))}
            </div>
            <Card title="Result vs. process"><p className="mb-2"><Pnl value={review.netPnl} className="text-xl font-semibold" /></p><p className="text-sm text-muted">{review.processVsResult}</p></Card>

            <Card title="Behavioral alerts" subtitle="Possible patterns touching this day's trades">
              {review.alerts.length === 0 ? <p className="text-sm text-muted">No alerts for this day.</p> : (
                <ul className="space-y-3">{review.alerts.map((a) => (
                  <li key={a.id} className="rounded-lg border border-line p-3">
                    <div className="flex items-start justify-between gap-2"><p className="text-sm font-medium">{a.title}</p><ConfidenceBadge level={a.confidence} /></div>
                    <p className="mt-1 text-xs text-muted">{a.evidence[0]}</p>
                  </li>))}</ul>
              )}
            </Card>

            <div className="grid gap-4 md:grid-cols-2">
              <Card title="Largest avoidable mistakes" subtitle="Trades where you recorded breaking your rules">
                {review.avoidableMistakes.length === 0 ? <p className="text-sm text-muted">None recorded. {review.unrecorded > 0 ? 'Some trades have no plan-compliance answer yet.' : ''}</p> : (
                  <ul className="space-y-2">{review.avoidableMistakes.map(({ trade, reason }) => (
                    <li key={trade.id} className="flex items-start justify-between gap-2 text-sm"><span><span className="font-medium">{trade.instrument}</span> <span className="text-muted">{dateTime(trade.openTime)} · {reason}</span></span><Pnl value={trade.netPnl} /></li>))}</ul>
                )}
              </Card>
              <Card title="Best-executed trade" subtitle="Highest R among trades that followed your plan">
                {review.bestExecuted ? (
                  <div className="flex items-start gap-3"><Trophy className="mt-0.5 h-5 w-5 text-brand" aria-hidden />
                    <div className="text-sm"><p className="font-medium">{review.bestExecuted.instrument} <Badge tone="gain">Followed plan</Badge></p><p className="text-muted">{dateTime(review.bestExecuted.openTime)}</p><Pnl value={review.bestExecuted.netPnl} className="font-semibold" /></div></div>
                ) : <p className="text-sm text-muted">No trade is marked as following your plan on this day.</p>}
              </Card>
            </div>
          </div>

          <Card title="Your reflection" subtitle={saved ? `Saved ${dateTime(saved.createdAt)}` : 'Not saved yet'} className="h-fit">
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void saveReview({ day, reflection: reflection.trim(), nextGoal: goal.trim() }, { ...review, bestExecuted: review.bestExecuted?.id ?? null, avoidableMistakes: review.avoidableMistakes.map((m) => ({ id: m.trade.id, reason: m.reason })), alerts: review.alerts.map((a) => a.id) }); }}>
              <Field label="What did you notice about your process?" hint="Optional. Stays private to you.">{(p) => <Textarea {...p} value={reflection} onChange={(e) => setReflection(e.target.value)} maxLength={2000} />}</Field>
              <Field label="One goal for the next session" hint="Suggested from today's data — edit freely.">{(p) => <Input {...p} value={goal} onChange={(e) => setGoal(e.target.value)} maxLength={200} />}</Field>
              <Button type="submit" disabled={!goal.trim()}>{saved ? 'Update review' : 'Save review'}</Button>
            </form>
          </Card>
        </div>
      )}
      <div className="mt-4"><Callout>Reviews describe what happened, not what will happen. A good process can lose and a poor one can win — a single day is a very small sample.</Callout></div>
    </>
  );
}
