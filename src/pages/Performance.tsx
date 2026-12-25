import { useMemo } from 'react';
import { useAnalysis, useStore } from '../app/store';
import { PageHeader } from '../components/AppShell';
import { FilterBar } from '../components/FilterBar';
import { DrawdownChart, EquityChart } from '../components/charts';
import { Callout, Card, EmptyState, Pnl, SampleBadge, Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui';
import { by, equityCurve, groupMetrics, sampleWarning, sortByClose, type Metrics } from '../lib/metrics';
import { money, num, pct, rr } from '../lib/fmt';
import { WEEKDAYS } from '../lib/sessions';
import type { Trade } from '../lib/types';

const DIMENSIONS: { id: string; label: string; fn: (t: Trade) => string }[] = [
  { id: 'instrument', label: 'Instrument', fn: by.instrument },
  { id: 'setup', label: 'Setup', fn: by.setup },
  { id: 'session', label: 'Session', fn: by.session },
  { id: 'weekday', label: 'Weekday', fn: by.weekday },
  { id: 'risk', label: 'Risk size', fn: by.riskSize },
  { id: 'compliance', label: 'Rule compliance', fn: by.compliance },
];

function GroupTable({ rows, order }: { rows: { key: string; metrics: Metrics }[]; order?: string[] }) {
  const sorted = order ? [...rows].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key)) : rows;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="text-left text-xs text-muted"><tr>
          <th className="py-2 pr-3 font-medium">Group</th><th className="pr-3 text-right font-medium">Trades</th><th className="pr-3 text-right font-medium">Win rate</th>
          <th className="pr-3 text-right font-medium">Avg win</th><th className="pr-3 text-right font-medium">Avg loss</th><th className="pr-3 text-right font-medium">Profit factor</th>
          <th className="pr-3 text-right font-medium">Expectancy</th><th className="pr-3 text-right font-medium">Avg R</th><th className="pr-3 text-right font-medium">Net P&L</th><th className="font-medium">Sample</th>
        </tr></thead>
        <tbody>{sorted.map(({ key, metrics: m }) => (
          <tr key={key} className="border-t border-line">
            <th scope="row" className="py-2 pr-3 text-left font-medium">{key}</th>
            <td className="pr-3 text-right tabular-nums">{m.trades}</td>
            <td className="pr-3 text-right tabular-nums">{pct(m.winRate === null ? null : m.winRate * 100)}</td>
            <td className="pr-3 text-right tabular-nums">{money(m.avgWin)}</td>
            <td className="pr-3 text-right tabular-nums">{m.avgLoss === null ? '—' : money(-m.avgLoss)}</td>
            <td className="pr-3 text-right tabular-nums">{num(m.profitFactor)}</td>
            <td className="pr-3 text-right"><Pnl value={m.expectancy} /></td>
            <td className="pr-3 text-right tabular-nums">{m.avgR === null ? '—' : rr(m.avgR)}</td>
            <td className="pr-3 text-right"><Pnl value={m.netPnl} className="font-medium" /></td>
            <td><SampleBadge n={m.trades} strength={m.sample} /></td>
          </tr>))}
        </tbody>
      </table>
    </div>
  );
}

export default function Performance() {
  const { filtered, snap } = useStore();
  const { metrics: m, trades } = useAnalysis(filtered);
  const sb = snap.plan.startingBalance;

  const { curve, dd } = useMemo(() => {
    const c = equityCurve(trades, sb);
    let peak = sb;
    return { curve: c, dd: c.map((p) => { peak = Math.max(peak, p.equity); return { time: p.time, dd: -Math.round((peak - p.equity) * 100) / 100 }; }) };
  }, [trades, sb]);

  if (!snap.trades.length) return (<><PageHeader title="Performance" /><EmptyState title="No data yet" body="Import or add trades to see performance analytics." /></>);
  const warn = sampleWarning(m.trades);

  return (
    <>
      <PageHeader title="Performance" subtitle="Every figure uses the conventions listed at the bottom of this page." />
      <div className="mb-4"><FilterBar /></div>
      {trades.length === 0 ? <EmptyState title="No trades match these filters" /> : (
        <div className="space-y-4 fade-in">
          {warn && <Callout tone="warn">{warn}</Callout>}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Equity" subtitle={`Net ${money(m.netPnl, { sign: true })} · ${m.trades} trades`}><EquityChart height={220} data={curve} summary={`Equity curve over ${m.trades} trades ending at ${money(curve[curve.length - 1]?.equity)}.`} /></Card>
            <Card title="Drawdown" subtitle={`Maximum ${money(-m.maxDrawdown)} (${pct(m.maxDrawdownPct)} from peak)`}><DrawdownChart height={220} data={dd} summary={`Drawdown from peak equity; the deepest point is ${money(-m.maxDrawdown)}.`} /></Card>
          </div>
          <Card title="Breakdowns" subtitle="Compare groups, but check the sample size before drawing any conclusion.">
            <Tabs defaultValue="instrument">
              <TabsList aria-label="Breakdown dimension">{DIMENSIONS.map((d) => <TabsTrigger key={d.id} value={d.id}>{d.label}</TabsTrigger>)}</TabsList>
              {DIMENSIONS.map((d) => (
                <TabsContent key={d.id} value={d.id}>
                  <GroupTable rows={groupMetrics(trades, d.fn, { startingBalance: sb })} order={d.id === 'weekday' ? WEEKDAYS : undefined} />
                </TabsContent>
              ))}
            </Tabs>
          </Card>
          <Card title="How these numbers are calculated">
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
              <li>All P&L is <strong className="text-fg">net</strong> of commission, fees and swap. Partial closes sharing a position ID are merged into one trade.</li>
              <li><strong className="text-fg">Win rate</strong> = wins ÷ (wins + losses). Break-even trades (net P&L of exactly 0) are counted separately and left out of the denominator.</li>
              <li><strong className="text-fg">Profit factor</strong> = gross profit ÷ gross loss; shown as “—” when there are no losing trades.</li>
              <li><strong className="text-fg">Expectancy</strong> = total net P&L ÷ all trades. <strong className="text-fg">R multiple</strong> = net P&L ÷ planned risk, available only for trades where you recorded planned risk.</li>
              <li><strong className="text-fg">Drawdown</strong> is peak-to-trough on the closed-trade equity curve, in currency and as % of the peak.</li>
              <li>Groups under 10 trades are flagged “too small”; under 30 “small sample”. Past results describe your history — they don't predict future results.</li>
            </ul>
          </Card>
        </div>
      )}
    </>
  );
}
