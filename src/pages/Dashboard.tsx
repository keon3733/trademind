import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, BookOpenCheck, Plus, Sparkles, Upload } from 'lucide-react';
import { useAuth } from '../app/auth';
import { useAnalysis, useStore } from '../app/store';
import { PageHeader } from '../components/AppShell';
import { FilterBar } from '../components/FilterBar';
import { BarList, EquityChart, ScoreRing, WeekBars } from '../components/charts';
import { Badge, Button, Card, ConfidenceBadge, EmptyState, Kpi, Pnl, ProgressBar, SampleBadge } from '../components/ui';
import { equityCurve, groupMetrics, by, sampleWarning } from '../lib/metrics';
import { dailyRiskUsage } from '../lib/protection';
import { topOpportunity, weeklySummary } from '../lib/insights';
import { greeting, money, num, pct, dateTime } from '../lib/fmt';

export default function Dashboard() {
  const { email } = useAuth();
  const { snap, filtered, loadSample } = useStore();
  const { metrics: m, alerts, discipline, trades } = useAnalysis(filtered);
  const name = email ? email.split('@')[0] : 'trader';

  if (snap.trades.length === 0) {
    return (
      <>
        <PageHeader title={`${greeting()}, ${name}`} subtitle="Let's get your trading history in so TradeMind can start working for you." />
        <EmptyState
          icon={<BookOpenCheck className="h-5 w-5" aria-hidden />}
          title="Your journal is empty"
          body="Import a CSV from your platform, log a trade by hand, or load sample data to explore. Sample trades are always labelled as unverified."
          action={<>
            <Link to="/import"><Button><Upload className="h-4 w-4" aria-hidden />Import trades</Button></Link>
            <Link to="/journal?new=1"><Button variant="ghost"><Plus className="h-4 w-4" aria-hidden />Add a trade</Button></Link>
            <Button variant="ghost" onClick={() => void loadSample()}><Sparkles className="h-4 w-4" aria-hidden />Load sample data</Button>
          </>}
        />
      </>
    );
  }

  const curve = equityCurve(trades, snap.plan.startingBalance);
  const week = weeklySummary(trades, snap.plan.startingBalance);
  const opp = topOpportunity(trades, alerts);
  const inst = groupMetrics(trades, by.instrument, { startingBalance: snap.plan.startingBalance }).slice(0, 5);
  const risk = dailyRiskUsage(snap.trades, snap.plan, new Date());
  const answered = trades.filter((t) => t.followedPlan != null);
  const followRate = answered.length ? (answered.filter((t) => t.followedPlan).length / answered.length) * 100 : null;
  const warn = sampleWarning(m.trades);
  const recent = [...trades].sort((a, b) => b.closeTime.localeCompare(a.closeTime)).slice(0, 5);

  return (
    <>
      <PageHeader title={`${greeting()}, ${name}`} subtitle="Here's your trading performance and the behaviors behind it." actions={<Link to="/journal?new=1"><Button size="sm"><Plus className="h-4 w-4" aria-hidden />Add trade</Button></Link>} />
      <div className="mb-4"><FilterBar /></div>

      {trades.length === 0 ? (
        <EmptyState title="No trades match these filters" body="Try widening the date range or resetting filters." />
      ) : (
        <div className="space-y-4 fade-in">
          {warn && <div className="flex items-center gap-2 rounded-lg border border-warn/40 bg-warn/5 px-3 py-2 text-sm"><AlertTriangle className="h-4 w-4 text-warn" aria-hidden />{warn}</div>}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Kpi label="Total net P&L" hint="Sum of net profit/loss after commission, fees and swap." value={<Pnl value={m.netPnl} className="text-2xl font-semibold" />} sub={`${m.trades} trades`} />
            <Kpi label="Win rate" hint="Wins ÷ (wins + losses). Break-even trades are excluded." value={pct(m.winRate === null ? null : m.winRate * 100)} sub={`${m.wins}W · ${m.losses}L · ${m.breakeven} BE`} />
            <Kpi label="Profit factor" hint="Gross profit ÷ gross loss. Shown as — when there are no losing trades." value={num(m.profitFactor)} sub={`Avg R ${m.avgR === null ? '—' : num(m.avgR)} (${m.rTrades} trades with risk set)`} />
            <Kpi label="Max drawdown" hint="Largest peak-to-trough fall of the equity curve (closed trades, net of costs)." value={<span>{money(-m.maxDrawdown)}</span>} sub={`${pct(m.maxDrawdownPct)} from peak`} />
            <Kpi label="Discipline score" hint="Provisional, configurable score. Not scientifically validated." value={<>{discipline.score ?? '—'}<span className="text-sm font-normal text-muted"> /100</span></>} sub={<Link to="#discipline" className="underline">See breakdown</Link>}>
              <ScoreRing score={discipline.score} label={`Discipline score ${discipline.score ?? 'not available'} out of 100`} />
            </Kpi>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-5">
            <Kpi label="Average win" value={money(m.avgWin)} />
            <Kpi label="Average loss" value={m.avgLoss === null ? '—' : money(-m.avgLoss)} />
            <Kpi label="Expectancy / trade" hint="Total net P&L ÷ number of trades (break-even included)." value={<Pnl value={m.expectancy} className="text-2xl font-semibold" />} sub={m.expectancyR === null ? undefined : `${num(m.expectancyR)}R average`} />
            <Kpi label="Rule-following" hint="Share of trades where you recorded that you followed your plan. Unanswered trades are excluded." value={pct(followRate, 0)} sub={`${answered.length} of ${trades.length} answered`} />
            <div className="card col-span-2 p-4 md:col-span-4 lg:col-span-1">
              <p className="text-xs text-muted">Daily risk usage</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{pct(risk.pct, 0)}</p>
              <div className="my-2"><ProgressBar value={risk.pct} label="Daily loss used" tone={risk.pct >= 100 ? 'loss' : risk.pct >= 70 ? 'warn' : 'gain'} /></div>
              <p className="text-xs text-muted">{money(risk.used)} of {money(risk.limit)} loss limit (today, UTC)</p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2" title="Equity curve" subtitle="Starting balance plus cumulative net P&L, by close time" action={<SampleBadge n={m.trades} strength={m.sample} />}>
              <EquityChart data={curve} summary={`Equity curve over ${m.trades} trades, from ${money(curve[0]?.equity)} to ${money(curve[curve.length - 1]?.equity)}. Net result ${money(m.netPnl, { sign: true })}.`} />
            </Card>
            <Card title="Current alerts" subtitle="Possible patterns — you decide what's accurate" action={<Link to="/behavior" className="text-xs text-brand hover:underline">View all</Link>}>
              {alerts.length === 0 ? <p className="text-sm text-muted">No open alerts for this period.</p> : (
                <ul className="space-y-3">
                  {[...alerts].sort((a, b) => b.windowEnd.localeCompare(a.windowEnd)).slice(0, 4).map((a) => (
                    <li key={a.id} className="rounded-lg border border-line p-3">
                      <div className="flex items-start justify-between gap-2"><p className="text-sm font-medium">{a.title}</p><ConfidenceBadge level={a.confidence} /></div>
                      <p className="mt-1 text-xs text-muted">{a.evidence[0]}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card title="Performance by instrument" subtitle="Net P&L">
              <BarList rows={inst.map((g) => ({ key: g.key, value: g.metrics.netPnl, label: money(g.metrics.netPnl, { sign: true }), note: <SampleBadge n={g.metrics.trades} strength={g.metrics.sample} /> }))} />
            </Card>
            <Card title="Biggest improvement opportunity" action={<Badge tone="warn"><Sparkles className="h-3 w-3" aria-hidden />Advisory</Badge>}>
              <p className="font-medium">{opp.title}</p>
              <p className="mt-1 text-sm text-muted">{opp.body}</p>
              <Link to="/behavior"><Button className="mt-4" size="sm">View details <ArrowRight className="h-4 w-4" aria-hidden /></Button></Link>
            </Card>
            <Card title="Weekly summary" subtitle={week ? `Week of ${week.weekStart}` : undefined}>
              {week && <>
                <WeekBars days={week.days} summary={`Daily P&L this week: ${week.days.map((d) => `${d.label} ${money(d.pnl, { sign: true })}`).join(', ')}.`} />
                <div className="mt-2 flex items-center justify-between text-sm">
                  <Pnl value={week.pnl} className="font-semibold" />
                  <span className="text-xs text-muted">{week.changePctOfBalance === null ? '' : `${pct(week.changePctOfBalance, 1, true)} of balance vs. prior week`}</span>
                </div>
              </>}
            </Card>
          </div>

          <Card title="Discipline score breakdown" id="discipline" subtitle={discipline.note}>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
              {discipline.components.map((c) => (
                <div key={c.key}>
                  <div className="mb-1 flex items-baseline justify-between"><span className="text-sm font-medium">{c.label}</span><span className="text-sm tabular-nums">{c.score ?? '—'}</span></div>
                  <ProgressBar value={c.score ?? 0} label={`${c.label} score`} tone={c.score === null ? 'brand' : c.score >= 80 ? 'gain' : c.score >= 60 ? 'warn' : 'loss'} />
                  <p className="mt-1 text-xs text-muted">{c.score === null ? 'No data yet' : `Weight ${Math.round(c.weight * 100)}%`}</p>
                  {c.deductions.length > 0 && <ul className="mt-2 space-y-1 text-xs">{c.deductions.map((d, i) => <li key={i} className="text-muted">−{d.points} · {d.reason}</li>)}</ul>}
                </div>
              ))}
            </div>
          </Card>

          <Card title="Recent trades" action={<Link to="/journal" className="text-xs text-brand hover:underline">Open journal</Link>}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-muted"><th className="py-2 pr-4 font-medium">Closed</th><th className="pr-4 font-medium">Instrument</th><th className="pr-4 font-medium">Side</th><th className="pr-4 text-right font-medium">Net P&L</th><th className="font-medium">Plan</th></tr></thead>
                <tbody>{recent.map((t) => (
                  <tr key={t.id} className="border-t border-line">
                    <td className="py-2 pr-4 tabular-nums text-muted">{dateTime(t.closeTime)}</td><td className="pr-4 font-medium">{t.instrument}</td>
                    <td className="pr-4 capitalize">{t.direction}</td><td className="pr-4 text-right"><Pnl value={t.netPnl} /></td>
                    <td>{t.followedPlan == null ? <Badge>Not recorded</Badge> : t.followedPlan ? <Badge tone="gain">Followed</Badge> : <Badge tone="loss">Broke rules</Badge>}</td>
                  </tr>))}</tbody>
              </table>
            </div>
          </Card>
          <p className="text-xs text-muted">Metrics describe your own past trades. They do not predict future results, and TradeMind does not give trade signals.</p>
        </div>
      )}
    </>
  );
}
