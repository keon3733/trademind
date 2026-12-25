import { Filter, X } from 'lucide-react';
import { useStore } from '../app/store';
import { DEFAULT_FILTERS, RANGE_LABELS, filterOptions, isDefaultFilters, type Filters, type RangePreset } from '../lib/filters';
import { Button, Select, Input } from './ui';

export function FilterBar({ hide = [] as (keyof Filters)[] }) {
  const { filters, setFilters, snap } = useStore();
  const o = filterOptions(snap.trades);
  const set = (p: Partial<Filters>) => setFilters({ ...filters, ...p });
  const sel = (k: 'account' | 'instrument' | 'strategy' | 'session', label: string, opts: string[]) =>
    hide.includes(k) || opts.length === 0 ? null : (
      <Select aria-label={label} value={filters[k]} onChange={(e) => set({ [k]: e.target.value })} className="h-9 w-auto min-w-[8.5rem] py-1">
        <option value="all">{`All ${label.toLowerCase()}s`}</option>
        {opts.map((x) => <option key={x}>{x}</option>)}
      </Select>
    );
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filters">
      <Filter className="h-4 w-4 text-muted" aria-hidden />
      <Select aria-label="Date range" value={filters.range} onChange={(e) => set({ range: e.target.value as RangePreset })} className="h-9 w-auto py-1">
        {(Object.keys(RANGE_LABELS) as RangePreset[]).map((r) => <option key={r} value={r}>{RANGE_LABELS[r]}</option>)}
      </Select>
      {filters.range === 'custom' && (
        <>
          <Input type="date" aria-label="From date" value={filters.from ?? ''} onChange={(e) => set({ from: e.target.value })} className="h-9 w-auto py-1" />
          <Input type="date" aria-label="To date" value={filters.to ?? ''} onChange={(e) => set({ to: e.target.value })} className="h-9 w-auto py-1" />
        </>
      )}
      {sel('account', 'Account', o.accounts)}
      {sel('instrument', 'Instrument', o.instruments)}
      {sel('strategy', 'Strategy', o.strategies)}
      {sel('session', 'Session', o.sessions)}
      {!isDefaultFilters(filters) && (
        <Button variant="quiet" size="sm" onClick={() => setFilters(DEFAULT_FILTERS)}><X className="h-3.5 w-3.5" aria-hidden />Reset</Button>
      )}
    </div>
  );
}
