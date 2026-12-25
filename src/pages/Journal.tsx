import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Download, Plus, Search, Upload } from 'lucide-react';
import { useStore } from '../app/store';
import { PageHeader } from '../components/AppShell';
import { FilterBar } from '../components/FilterBar';
import { NewTradeDialog, TradeDetailDialog } from '../components/TradeDialogs';
import { Badge, Button, EmptyState, Input, Pnl, ProvenanceBadge, Select } from '../components/ui';
import { mergePartials, rMultiple } from '../lib/metrics';
import { sessionOf } from '../lib/sessions';
import { dateTime, rr } from '../lib/fmt';

type Sort = 'close_desc' | 'close_asc' | 'pnl_desc' | 'pnl_asc';

export default function Journal() {
  const { filtered, snap, exportCsv } = useStore();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [plan, setPlan] = useState('all');
  const [source, setSource] = useState('all');
  const [sort, setSort] = useState<Sort>('close_desc');
  const [selected, setSelected] = useState<string | null>(null);
  const newOpen = params.get('new') === '1';

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const out = mergePartials(filtered).filter((t) => {
      if (plan === 'yes' && t.followedPlan !== true) return false;
      if (plan === 'no' && t.followedPlan !== false) return false;
      if (plan === 'none' && t.followedPlan != null) return false;
      if (source === 'verified' && !t.verified) return false;
      if (source === 'manual' && t.source !== 'manual') return false;
      if (term && ![t.instrument, t.strategy, t.setup, t.notes, ...t.tags].some((x) => x?.toLowerCase().includes(term))) return false;
      return true;
    });
    const cmp: Record<Sort, (a: typeof out[0], b: typeof out[0]) => number> = {
      close_desc: (a, b) => b.closeTime.localeCompare(a.closeTime), close_asc: (a, b) => a.closeTime.localeCompare(b.closeTime),
      pnl_desc: (a, b) => b.netPnl - a.netPnl, pnl_asc: (a, b) => a.netPnl - b.netPnl,
    };
    return out.sort(cmp[sort]);
  }, [filtered, q, plan, source, sort]);
  const selectedTrade = snap.trades.find((t) => t.id === selected) ?? null;

  return (
    <>
      <PageHeader title="Trade Journal" subtitle={`${snap.trades.length} trades · imported rows are verified, manual rows are not`}
        actions={<>
          <Button variant="ghost" size="sm" onClick={exportCsv} disabled={!snap.trades.length}><Download className="h-4 w-4" aria-hidden />Export CSV</Button>
          <Link to="/import"><Button variant="ghost" size="sm"><Upload className="h-4 w-4" aria-hidden />Import</Button></Link>
          <Button size="sm" onClick={() => setParams({ new: '1' })}><Plus className="h-4 w-4" aria-hidden />New trade</Button>
        </>} />
      <div className="mb-4 space-y-3">
        <FilterBar />
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative"><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" aria-hidden /><Input aria-label="Search trades" placeholder="Search symbol, tag, note…" className="h-9 w-64 pl-9" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Select aria-label="Plan compliance" className="h-9 w-auto py-1" value={plan} onChange={(e) => setPlan(e.target.value)}><option value="all">All plan answers</option><option value="yes">Followed plan</option><option value="no">Broke rules</option><option value="none">Not recorded</option></Select>
          <Select aria-label="Data source" className="h-9 w-auto py-1" value={source} onChange={(e) => setSource(e.target.value)}><option value="all">All sources</option><option value="verified">Verified imports</option><option value="manual">Manual entries</option></Select>
          <Select aria-label="Sort" className="h-9 w-auto py-1" value={sort} onChange={(e) => setSort(e.target.value as Sort)}><option value="close_desc">Newest first</option><option value="close_asc">Oldest first</option><option value="pnl_desc">Best P&L</option><option value="pnl_asc">Worst P&L</option></Select>
        </div>
      </div>

      {snap.trades.length === 0 ? (
        <EmptyState title="No trades yet" body="Import a CSV or add your first trade." action={<><Link to="/import"><Button>Import CSV</Button></Link><Button variant="ghost" onClick={() => setParams({ new: '1' })}>Add a trade</Button></>} />
      ) : rows.length === 0 ? (
        <EmptyState title="Nothing matches" body="Adjust the filters or search." />
      ) : (
        <div className="card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <caption className="sr-only">Trades, {rows.length} shown</caption>
              <thead className="bg-surface2 text-left text-xs text-muted">
                <tr>{['Closed (UTC)', 'Instrument', 'Side', 'Size', 'Net P&L', 'R', 'Setup', 'Session', 'Plan', 'Tags', 'Source'].map((h) => <th key={h} scope="col" className={`px-3 py-2 font-medium ${h === 'Net P&L' || h === 'R' || h === 'Size' ? 'text-right' : ''}`}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map((t) => {
                  const r = rMultiple(t);
                  return (
                    <tr key={t.id} className="border-t border-line hover:bg-surface2/60">
                      <td className="px-3 py-2 tabular-nums text-muted">
                        <button className="text-left underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand" onClick={() => setSelected(t.id)} aria-label={`Open ${t.instrument} trade closed ${dateTime(t.closeTime)}`}>{dateTime(t.closeTime)}</button>
                      </td>
                      <td className="px-3 py-2 font-medium">{t.instrument}</td>
                      <td className="px-3 py-2 capitalize">{t.direction}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{t.size}</td>
                      <td className="px-3 py-2 text-right"><Pnl value={t.netPnl} /></td>
                      <td className="px-3 py-2 text-right tabular-nums text-muted">{r === null ? '—' : rr(r)}</td>
                      <td className="px-3 py-2">{t.setup ?? t.strategy ?? <span className="text-muted">—</span>}</td>
                      <td className="px-3 py-2">{t.session ?? sessionOf(t.openTime)}</td>
                      <td className="px-3 py-2">{t.followedPlan == null ? <Badge>Not recorded</Badge> : t.followedPlan ? <Badge tone="gain">Followed</Badge> : <Badge tone="loss">Broke rules</Badge>}</td>
                      <td className="px-3 py-2"><div className="flex flex-wrap gap-1">{t.tags.map((x) => <Badge key={x} tone="warn">{x}</Badge>)}</div></td>
                      <td className="px-3 py-2"><ProvenanceBadge kind={t.verified ? 'verified' : 'manual'} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <NewTradeDialog open={newOpen} onOpenChange={(o) => { if (!o) setParams({}); }} />
      <TradeDetailDialog trade={selectedTrade} onClose={() => setSelected(null)} />
    </>
  );
}
