const nf = (min: number, max: number) => new Intl.NumberFormat('en-US', { minimumFractionDigits: min, maximumFractionDigits: max });
export const money = (n: number | null | undefined, opts: { sign?: boolean; decimals?: number } = {}) => {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  const d = opts.decimals ?? (Math.abs(n) >= 1000 ? 0 : 2);
  const s = nf(d, d).format(Math.abs(n));
  const sign = n < 0 ? '−' : opts.sign && n > 0 ? '+' : '';
  return `${sign}$${s}`;
};
export const pct = (n: number | null | undefined, d = 1, sign = false) =>
  n === null || n === undefined ? '—' : `${sign && n > 0 ? '+' : n < 0 ? '−' : ''}${nf(d, d).format(Math.abs(n))}%`;
export const num = (n: number | null | undefined, d = 2) => (n === null || n === undefined ? '—' : nf(d, d).format(n));
export const rr = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${n < 0 ? '−' : n > 0 ? '+' : ''}${nf(2, 2).format(Math.abs(n))}R`);

export const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export const dateTime = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', timeZone: 'UTC' })}, ${d.toISOString().slice(11, 16)}`;
};
export const greeting = (d = new Date()) => (d.getHours() < 12 ? 'Good morning' : d.getHours() < 18 ? 'Good afternoon' : 'Good evening');
