import { useMemo, useState } from 'react';
import { Check, Eye, FlaskConical, PencilLine, RotateCcw, X } from 'lucide-react';
import { useAnalysis, useStore } from '../app/store';
import { PageHeader } from '../components/AppShell';
import { FilterBar } from '../components/FilterBar';
import { Badge, Button, Callout, Card, ConfidenceBadge, EmptyState, Input, Pnl, ProvenanceBadge, SampleBadge, Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui';
import { ruleLabel } from '../lib/insights';
import { compareCompliance, type LabSide } from '../lib/lab';
import { shortDate, money, num, pct, rr } from '../lib/fmt';
import type { Alert } from '../lib/types';
import { Link } from 'react-router-dom';

function AlertCard({ a }: { a: Alert }) {
  const { setFeedback, snap } = useStore();
  const fb = snap.feedback.find((f) => f.alertId === a.id);
  const [correcting, setCorrecting] = useState(false);
  const [text, setText] = useState(fb?.correction ?? '');
  return (
    <li className="card space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">{a.title}</h3>
          <p className="text-xs text-muted">{ruleLabel(a.rule)} · {shortDate(a.windowStart)}{a.windowStart.slice(0, 10) !== a.windowEnd.slice(0, 10) ? ` – ${shortDate(a.windowEnd)}` : ''} · {a.tradeIds.length} trade{a.tradeIds.length === 1 ? '' : 's'}</p>
        </div>
        <div className="flex flex-wrap gap-1.5"><ConfidenceBadge level={a.confidence} /><ProvenanceBadge kind={a.provenance} />
          {fb?.status === 'confirmed' && <Badge tone="gain"><Check className="h-3 w-3" aria-hidden />You confirmed</Badge>}
          {fb?.status === 'corrected' && <Badge tone="brand"><PencilLine className="h-3 w-3" aria-hidden />You corrected</Badge>}
        </div>
      </div>
      <div>
        <p className="text-xs font-medium text-muted">Evidence</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">{a.evidence.map((e) => <li key={e}>{e}</li>)}</ul>
      </div>
      <div className="rounded-lg bg-surface2 p-3 text-sm"><span className="font-medium">Suggested action: </span>{a.action}</div>
      {fb?.status === 'corrected' && fb.correction && <p className="text-sm"><span className="font-medium">Your correction:</span> <span className="text-muted">{fb.correction}</span></p>}
      {correcting ? (
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void setFeedback({ alertId: a.id, status: 'corrected', correction: text.trim().slice(0, 1000) }); setCorrecting(false); }}>
          <Input aria-label="What's actually going on?" placeholder="What was actually going on?" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} className="min-w-0 flex-1" autoFocus />
          <Button type="submit" size="sm">Save</Button><Button type="button" variant="ghost" size="sm" onClick={() => setCorrecting(false)}>Cancel</Button>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" onClick={() => void setFeedback({ alertId: a.id, status: 'confirmed' })}><Check className="h-4 w-4" aria-hidden />That's accurate</Button>
          <Button variant="ghost" size="sm" onClick={() => setCorrecting(true)}><PencilLine className="h-4 w-4" aria-hidden />Correct it</Button>
          <Button variant="ghost" size="sm" onClick={() => void setFeedback({ alertId: a.id, status: 'dismissed' })}><X className="h-4 w-4" aria-hidden />Dismiss</Button>
        </div>
      )}
    </li>
  );
}

function SideCard({ s }: { s: LabSide }) {
  const m = s.metrics;
  return (
    <Card title={s.label} action={<SampleBadge n={m.trades} strength={m.sample} />}>
      {m.trades === 0 ? <p className="text-sm text-muted">No trades in this group.</p> : (
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-xs text-muted">Win rate</dt><dd className="text-lg font-semibold tabular-nums">{pct(m.winRate === null ? null : m.winRate * 100)}</dd></div>
          <div><dt className="text-xs text-muted">Expectancy / trade</dt><dd className="text-lg font-semibold"><Pnl value={m.expectancy} /></dd></div>
          <div><dt className="text-xs text-muted">Average R</dt><dd className="text-lg font-semibold tabular-nums">{m.avgR === null ? '—' : rr(m.avgR)}</dd></div>
          <div><dt className="text-xs text-muted">Max drawdown</dt><dd className="text-lg font-semibold tabular-nums">{money(-m.maxDrawdown)}</dd></div>
          <div><dt className="text-xs text-muted">Net P&L</dt><dd className="font-semibold"><Pnl value={m.netPnl} /></dd></div>
          <div><dt className="text-xs text-muted">Profit factor</dt><dd className="font-semibold tabular-nums">{num(m.profitFactor)}</dd></div>
        </dl>
      )}
      {s.warning && <p className="mt-3 text-xs text-warn">⚠ {s.warning}</p>}
    </Card>
  );
}

function Lab() {
  const { filtered } = useStore();
  const lab = useMemo(() => compareCompliance(filtered), [filtered]);
  const answered = lab.followed.metrics.trades + lab.broken.metrics.trades;
  if (answered === 0) return <EmptyState icon={<FlaskConical className="h-5 w-5" aria-hidden />} title="No plan-compliance answers yet" body="Mark each trade as “followed plan” or “broke rules” in your journal, then compare the two groups here." action={<Link to="/journal"><Button>Open journal</Button></Link>} />;
  return (
    <div className="space-y-4">
      <Callout tone="info" title="Read this as correlation, not proof">{lab.caveat}</Callout>
      <div className="grid gap-4 md:grid-cols-2"><SideCard s={lab.followed} /><SideCard s={lab.broken} /></div>
      {lab.unrecorded > 0 && <p className="text-sm text-muted">{lab.unrecorded} trades have no plan answer and are excluded. <Link className="text-brand underline" to="/journal?">Record them</Link> for a fuller picture.</p>}
      {Object.entries(lab.dimensions).map(([dim, rows]) => rows.length > 0 && (
        <Card key={dim} title={`By ${dim.toLowerCase()}`}>
          <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-xs text-muted"><tr><th className="py-2 font-medium">{dim}</th><th className="font-medium">Followed rules</th><th className="font-medium">Broke rules</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.key} className="border-t border-line align-top">
                <th scope="row" className="py-2 text-left font-medium">{r.key}</th>
                {[r.followed, r.broken].map((s, i) => (
                  <td key={i} className="py-2 pr-3">{s ? <div className="flex flex-wrap items-center gap-2"><Pnl value={s.metrics.expectancy} /><span className="text-xs text-muted">per trade</span><SampleBadge n={s.metrics.trades} strength={s.metrics.sample} /></div> : <span className="text-muted">—</span>}</td>
                ))}
              </tr>))}</tbody>
          </table></div>
        </Card>
      ))}
    </div>
  );
}

export default function Behavior() {
  const { filtered, snap, setFeedback, removeFeedback } = useStore();
  const { alerts, dismissed } = useAnalysis(filtered);
  const [rule, setRule] = useState('all');
  const [showDismissed, setShowDismissed] = useState(false);
  const rules = [...new Set(alerts.map((a) => a.rule))];
  const list = [...alerts].filter((a) => rule === 'all' || a.rule === rule).sort((a, b) => b.windowEnd.localeCompare(a.windowEnd));
  void setFeedback;

  return (
    <>
      <PageHeader title="Behavior Lab" subtitle="Explainable rules that flag possible patterns. You stay in charge of what's true." />
      <div className="mb-4"><FilterBar /></div>
      <Tabs defaultValue="alerts">
        <TabsList aria-label="Behavior Lab sections"><TabsTrigger value="alerts">Alerts ({alerts.length})</TabsTrigger><TabsTrigger value="lab">Rule-following lab</TabsTrigger></TabsList>
        <TabsContent value="alerts">
          {snap.trades.length === 0 ? <EmptyState title="Nothing to analyze yet" body="Add or import trades and TradeMind will look for patterns." /> : (
            <div className="space-y-4">
              <Callout title="How alerts work">Each alert is a rule matching your own data, with the evidence shown. Alerts are possibilities, not diagnoses. TradeMind never infers an emotional state from P&L — feelings appear only if you report them.</Callout>
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter alerts by type">
                <Button size="sm" variant={rule === 'all' ? 'primary' : 'ghost'} onClick={() => setRule('all')}>All</Button>
                {rules.map((r) => <Button key={r} size="sm" variant={rule === r ? 'primary' : 'ghost'} onClick={() => setRule(r)}>{ruleLabel(r)}</Button>)}
                {dismissed.length > 0 && <Button size="sm" variant="quiet" className="ml-auto" onClick={() => setShowDismissed((s) => !s)}><Eye className="h-4 w-4" aria-hidden />{showDismissed ? 'Hide' : 'Show'} {dismissed.length} dismissed</Button>}
              </div>
              {list.length === 0 ? <EmptyState title="No open alerts" body="No rules matched in this period. Keep logging — patterns need data." /> : <ul className="grid gap-4 lg:grid-cols-2">{list.map((a) => <AlertCard key={a.id} a={a} />)}</ul>}
              {showDismissed && (
                <Card title="Dismissed alerts">
                  <ul className="divide-y divide-line">{dismissed.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm"><span>{a.title} · {shortDate(a.windowStart)}</span><Button size="sm" variant="ghost" onClick={() => void removeFeedback(a.id)}><RotateCcw className="h-3.5 w-3.5" aria-hidden />Restore</Button></li>))}</ul>
                </Card>
              )}
            </div>
          )}
        </TabsContent>
        <TabsContent value="lab"><Lab /></TabsContent>
      </Tabs>
    </>
  );
}
