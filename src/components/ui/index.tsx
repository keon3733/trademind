import * as TabsPrimitive from '@radix-ui/react-tabs';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, useId, type ButtonHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Info, Loader2, Minus, X, ShieldCheck, PenLine, Sparkles, UserRound } from 'lucide-react';
import { cn } from '../../lib/cn';
import { money } from '../../lib/fmt';
import type { Confidence, Provenance } from '../../lib/types';
import type { SampleStrength } from '../../lib/metrics';

// ---------------------------------------------------------------- Button
const button = cva(
  'inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'bg-brand text-white hover:opacity-90',
        ghost: 'border border-line bg-surface hover:bg-surface2',
        quiet: 'hover:bg-surface2',
        danger: 'border border-loss text-loss hover:bg-loss/10',
        dangerSolid: 'bg-loss text-white hover:opacity-90',
      },
      size: { sm: 'h-8 px-3', md: 'h-10 px-4', icon: 'h-9 w-9' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof button> { loading?: boolean }
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, loading, children, disabled, ...p }, ref) => (
  <button ref={ref} className={cn(button({ variant, size }), className)} disabled={disabled || loading} aria-busy={loading || undefined} {...p}>
    {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
    {children}
  </button>
));
Button.displayName = 'Button';

// ---------------------------------------------------------------- Card
export function Card({ title, subtitle, action, children, className, ...p }: { title?: ReactNode; subtitle?: ReactNode; action?: ReactNode } & Omit<HTMLAttributes<HTMLElement>, 'title'>) {
  return (
    <section className={cn('card', className)} {...p}>
      {(title || action) && (
        <header className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-semibold">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

// ---------------------------------------------------------------- Badge
const badge = cva('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium', {
  variants: {
    tone: {
      neutral: 'border-line text-muted',
      brand: 'border-brand/40 bg-brand/10 text-brand',
      gain: 'border-gain/40 bg-gain/10 text-gain',
      loss: 'border-loss/40 bg-loss/10 text-loss',
      warn: 'border-warn/40 bg-warn/10 text-warn',
    },
  },
  defaultVariants: { tone: 'neutral' },
});
export const Badge = ({ tone, className, ...p }: HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badge>) => <span className={cn(badge({ tone }), className)} {...p} />;

/** Where a piece of information came from. Always text + icon, never color alone. */
export function ProvenanceBadge({ kind }: { kind: Provenance | 'verified' | 'manual' }) {
  const spec = {
    verified: { Icon: ShieldCheck, label: 'Verified import', tone: 'gain' as const, tip: 'Read directly from an imported broker/platform file.' },
    imported: { Icon: ShieldCheck, label: 'Imported', tone: 'gain' as const, tip: 'Read directly from an imported file.' },
    manual: { Icon: PenLine, label: 'Manual entry', tone: 'neutral' as const, tip: 'Typed in by you; not verified against a broker.' },
    self_reported: { Icon: UserRound, label: 'Self-reported', tone: 'brand' as const, tip: 'You told us this.' },
    inferred: { Icon: Sparkles, label: 'Inferred', tone: 'warn' as const, tip: 'Estimated from your data by a rule. It may be wrong — you can correct it.' },
  }[kind];
  return (
    <Tip text={spec.tip}>
      <Badge tone={spec.tone}><spec.Icon className="h-3 w-3" aria-hidden />{spec.label}</Badge>
    </Tip>
  );
}

export function ConfidenceBadge({ level }: { level: Confidence }) {
  const tone = level === 'high' ? 'brand' : level === 'medium' ? 'warn' : 'neutral';
  return <Badge tone={tone}>{level === 'high' ? 'High' : level === 'medium' ? 'Medium' : 'Low'} confidence</Badge>;
}

export function SampleBadge({ n, strength }: { n: number; strength: SampleStrength }) {
  if (strength === 'adequate' || strength === 'moderate') return <span className="text-xs text-muted">n={n}</span>;
  return (
    <Badge tone="warn" title={strength === 'insufficient' ? 'Too few trades to draw conclusions' : 'Treat as tentative'}>
      <AlertTriangle className="h-3 w-3" aria-hidden />n={n} · {strength === 'insufficient' ? 'too small' : 'small sample'}
    </Badge>
  );
}

// ---------------------------------------------------------------- P&L (never color alone)
export function Pnl({ value, className, signed = true, decimals }: { value: number | null | undefined; className?: string; signed?: boolean; decimals?: number }) {
  if (value === null || value === undefined) return <span className={className}>—</span>;
  const dir = value > 0 ? 'gain' : value < 0 ? 'loss' : 'flat';
  const Icon = dir === 'gain' ? ArrowUpRight : dir === 'loss' ? ArrowDownRight : Minus;
  return (
    <span className={cn('inline-flex items-center gap-0.5 tabular-nums', dir === 'gain' && 'text-gain', dir === 'loss' && 'text-loss', className)}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="sr-only">{dir === 'gain' ? 'Gain ' : dir === 'loss' ? 'Loss ' : ''}</span>
      {money(value, { sign: signed, decimals })}
    </span>
  );
}

// ---------------------------------------------------------------- Tooltip
export function Tip({ text, children }: { text: string; children: ReactNode }) {
  return (
    <TooltipPrimitive.Provider delayDuration={200}>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger asChild><span className="inline-flex">{children}</span></TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content sideOffset={6} className="z-[70] max-w-xs rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs shadow-lg">{text}</TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}

// ---------------------------------------------------------------- Tabs
export const Tabs = TabsPrimitive.Root;
export const TabsList = ({ className, ...p }: TabsPrimitive.TabsListProps) => (
  <TabsPrimitive.List className={cn('inline-flex max-w-full gap-1 overflow-x-auto rounded-lg border border-line bg-surface2 p-1', className)} {...p} />
);
export const TabsTrigger = ({ className, ...p }: TabsPrimitive.TabsTriggerProps) => (
  <TabsPrimitive.Trigger className={cn('whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium text-muted transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand data-[state=active]:bg-brand data-[state=active]:text-white', className)} {...p} />
);
export const TabsContent = ({ className, ...p }: TabsPrimitive.TabsContentProps) => (
  <TabsPrimitive.Content className={cn('mt-4 focus-visible:outline-none', className)} {...p} />
);

// ---------------------------------------------------------------- Dialog
export function Dialog({ open, onOpenChange, title, description, children, wide }: { open: boolean; onOpenChange(o: boolean): void; title: string; description?: string; children: ReactNode; wide?: boolean }) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
        <DialogPrimitive.Content className={cn('fade-in fixed inset-x-3 top-[5vh] z-50 mx-auto max-h-[90vh] overflow-y-auto rounded-xl border border-line bg-surface p-5 shadow-2xl focus:outline-none', wide ? 'max-w-2xl' : 'max-w-md')}>
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <DialogPrimitive.Title className="text-base font-semibold">{title}</DialogPrimitive.Title>
              <DialogPrimitive.Description className={description ? 'mt-1 text-sm text-muted' : 'sr-only'}>{description ?? title}</DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close asChild><Button variant="quiet" size="icon" aria-label="Close"><X className="h-4 w-4" aria-hidden /></Button></DialogPrimitive.Close>
          </div>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

// ---------------------------------------------------------------- Switch
export function Switch({ checked, onCheckedChange, label, id }: { checked: boolean; onCheckedChange(c: boolean): void; label: string; id?: string }) {
  return (
    <SwitchPrimitive.Root id={id} checked={checked} onCheckedChange={onCheckedChange} aria-label={label}
      className="relative h-6 w-11 shrink-0 rounded-full border border-line bg-surface2 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand data-[state=checked]:bg-brand">
      <SwitchPrimitive.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px]" />
    </SwitchPrimitive.Root>
  );
}

// ---------------------------------------------------------------- Form fields
export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: string; error?: string | null; children: (p: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => ReactNode; htmlFor?: string }) {
  const gen = useId();
  const id = htmlFor ?? gen;
  const msg = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': msg })}
      {error ? <p id={`${id}-err`} className="mt-1 text-xs text-loss" role="alert"><span className="sr-only">Error: </span>{error}</p>
        : hint ? <p id={`${id}-hint`} className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => <input ref={ref} className={cn('input aria-[invalid=true]:border-loss', className)} {...p} />);
Input.displayName = 'Input';
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, ...p }, ref) => <select ref={ref} className={cn('input pr-8', className)} {...p} />);
Select.displayName = 'Select';
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => <textarea ref={ref} className={cn('input min-h-[88px]', className)} {...p} />);
Textarea.displayName = 'Textarea';

// ---------------------------------------------------------------- States
export const Skeleton = ({ className }: { className?: string }) => <div className={cn('animate-pulse rounded-md bg-surface2', className)} aria-hidden />;

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line px-6 py-10 text-center">
      {icon && <div className="grid h-11 w-11 place-items-center rounded-full bg-brand/10 text-brand">{icon}</div>}
      <h3 className="text-sm font-semibold">{title}</h3>
      {body && <p className="max-w-sm text-sm text-muted">{body}</p>}
      {action && <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = 'Something went wrong', body, onRetry }: { title?: string; body?: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-2 rounded-xl border border-loss/40 bg-loss/5 px-6 py-8 text-center">
      <AlertTriangle className="h-6 w-6 text-loss" aria-hidden />
      <h3 className="text-sm font-semibold">{title}</h3>
      {body && <p className="max-w-sm text-sm text-muted">{body}</p>}
      {onRetry && <Button variant="ghost" size="sm" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function Callout({ tone = 'info', children, title }: { tone?: 'info' | 'warn' | 'loss'; children: ReactNode; title?: string }) {
  const cls = { info: 'border-brand/30 bg-brand/5', warn: 'border-warn/40 bg-warn/5', loss: 'border-loss/40 bg-loss/5' }[tone];
  const Icon = tone === 'info' ? Info : AlertTriangle;
  return (
    <div className={cn('flex gap-2.5 rounded-lg border p-3 text-sm', cls)} role={tone === 'info' ? undefined : 'alert'}>
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', tone === 'info' ? 'text-brand' : tone === 'warn' ? 'text-warn' : 'text-loss')} aria-hidden />
      <div>{title && <p className="font-semibold">{title}</p>}<div className={title ? 'text-muted' : ''}>{children}</div></div>
    </div>
  );
}

// ---------------------------------------------------------------- KPI
export function Kpi({ label, value, sub, hint, children }: { label: string; value: ReactNode; sub?: ReactNode; hint?: string; children?: ReactNode }) {
  return (
    <div className="card flex items-start justify-between gap-2 p-4">
      <div className="min-w-0">
        <p className="flex items-center gap-1 text-xs text-muted">{label}{hint && <Tip text={hint}><Info className="h-3 w-3" aria-label={`About ${label}`} /></Tip>}</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums leading-tight">{value}</p>
        {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function ProgressBar({ value, max = 100, label, tone = 'brand' }: { value: number; max?: number; label: string; tone?: 'brand' | 'gain' | 'warn' | 'loss' }) {
  const p = Math.max(0, Math.min(100, (value / max) * 100));
  const bg = { brand: 'bg-brand', gain: 'bg-gain', warn: 'bg-warn', loss: 'bg-loss' }[tone];
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)} className="h-2 w-full overflow-hidden rounded-full bg-surface2">
      <div className={cn('h-full rounded-full transition-[width] duration-500', bg)} style={{ width: `${p}%` }} />
    </div>
  );
}
