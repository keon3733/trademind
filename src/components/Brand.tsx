import { cn } from '../lib/cn';

/** Brain-with-rising-bars mark, drawn as inline SVG so it follows the theme. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('h-7 w-7 text-brand', className)} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 5.5c-2.6 0-4.5 2-4.5 4.4-1.6.7-2.5 2.2-2.5 3.9 0 1.2.5 2.2 1.3 2.9-.5 2.9 1.6 5.3 4.4 5.3.6 1.6 2.1 2.6 3.8 2.6" />
      <path d="M12 5.5c1.6-1 3.7-.6 4.7.8" />
      <path d="M13.5 12.5c1.3-.4 2.4.2 2.9 1.2M10.5 17c1.1.4 2 .1 2.7-.7" />
      <path d="M18 25v-5M22 25v-8M26 25V12" />
      <path d="M17.5 14.5 22 10l2.5 2L28 7.5M25 7.5h3v3" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-lg font-bold tracking-tight', className)}>
      <Logo />
      <span>Trade<span className="text-brand">Mind</span></span>
    </span>
  );
}
