import { useMemo } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useTheme } from '../app/theme';
import { money, shortDate } from '../lib/fmt';

/** Resolves theme tokens to concrete colors, since SVG attributes can't use rgb(var(--x)) reliably. */
function useColors() {
  const { resolved } = useTheme();
  return useMemo(() => {
    const cs = getComputedStyle(document.documentElement);
    const c = (v: string) => `rgb(${cs.getPropertyValue(v).trim().split(/\s+/).join(',')})`;
    return { brand: c('--brand'), gain: c('--gain'), loss: c('--loss'), muted: c('--muted'), line: c('--line'), surface: c('--surface'), fg: c('--fg') };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolved]);
}

function TipBox({ active, payload, label, fmt }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-medium">{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} className="tabular-nums text-muted">{p.name ?? p.dataKey}: <span className="font-medium text-fg">{fmt ? fmt(p.value) : p.value}</span></p>
      ))}
    </div>
  );
}

export function EquityChart({ data, summary, height = 240 }: { data: { time: string; equity: number }[]; summary: string; height?: number }) {
  const col = useColors();
  const rows = data.map((d) => ({ ...d, label: shortDate(d.time) }));
  return (
    <figure role="img" aria-label={summary} className="m-0">
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={rows} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="eq" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={col.brand} stopOpacity={0.35} />
                <stop offset="100%" stopColor={col.brand} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={col.line} strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: col.muted, fontSize: 11 }} tickLine={false} axisLine={{ stroke: col.line }} minTickGap={32} />
            <YAxis tick={{ fill: col.muted, fontSize: 11 }} tickLine={false} axisLine={false} width={52} domain={['auto', 'auto']} tickFormatter={(v) => money(v, { decimals: 0 })} />
            <Tooltip content={<TipBox fmt={(v: number) => money(v)} />} />
            <Area type="monotone" dataKey="equity" name="Equity" stroke={col.brand} strokeWidth={2} fill="url(#eq)" isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
}

export function DrawdownChart({ data, summary, height = 180 }: { data: { time: string; dd: number }[]; summary: string; height?: number }) {
  const col = useColors();
  const rows = data.map((d) => ({ ...d, label: shortDate(d.time) }));
  return (
    <figure role="img" aria-label={summary} className="m-0">
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={rows} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={col.line} strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: col.muted, fontSize: 11 }} tickLine={false} axisLine={{ stroke: col.line }} minTickGap={32} />
            <YAxis tick={{ fill: col.muted, fontSize: 11 }} tickLine={false} axisLine={false} width={52} tickFormatter={(v) => money(v, { decimals: 0 })} />
            <Tooltip content={<TipBox fmt={(v: number) => money(v)} />} />
            <Area type="stepAfter" dataKey="dd" name="Drawdown" stroke={col.loss} strokeWidth={2} fill={col.loss} fillOpacity={0.15} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
}

export function WeekBars({ days, summary, height = 120 }: { days: { label: string; pnl: number }[]; summary: string; height?: number }) {
  const col = useColors();
  return (
    <figure role="img" aria-label={summary} className="m-0">
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={days} margin={{ top: 6, right: 4, left: 4, bottom: 0 }}>
            <XAxis dataKey="label" tick={{ fill: col.muted, fontSize: 11 }} tickLine={false} axisLine={{ stroke: col.line }} />
            <YAxis hide domain={['auto', 'auto']} />
            <ReferenceLine y={0} stroke={col.line} />
            <Tooltip cursor={{ fill: col.line, opacity: 0.3 }} content={<TipBox fmt={(v: number) => money(v, { sign: true })} />} />
            <Bar dataKey="pnl" name="P&L" radius={[3, 3, 3, 3]} isAnimationActive={false}>
              {days.map((d, i) => <Cell key={i} fill={d.pnl >= 0 ? col.gain : col.loss} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
}

/** Horizontal bars with the value written out: direction is conveyed by sign and label, not color. */
export function BarList({ rows }: { rows: { key: string; value: number; label: string; note?: React.ReactNode }[] }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate font-medium" title={r.key}>{r.key}</span>
          <div className="h-2 overflow-hidden rounded-full bg-surface2" aria-hidden>
            <div className={`h-full rounded-full ${r.value >= 0 ? 'bg-gain' : 'bg-loss'}`} style={{ width: `${(Math.abs(r.value) / max) * 100}%` }} />
          </div>
          <span className="flex items-center gap-2 tabular-nums">{r.label}{r.note}</span>
        </li>
      ))}
    </ul>
  );
}

export function ScoreRing({ score, size = 72, label }: { score: number | null; size?: number; label: string }) {
  const col = useColors();
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  const p = score === null ? 0 : score / 100;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className="shrink-0">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={col.line} strokeWidth={6} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={col.gain} strokeWidth={6} strokeLinecap="round"
        strokeDasharray={`${c * p} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </svg>
  );
}
