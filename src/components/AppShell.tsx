import { useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { BarChart3, BookOpenCheck, Brain, FileText, FlaskConical, LayoutDashboard, NotebookPen, Stethoscope, LockKeyhole, LogOut, Menu, Monitor, Moon, Settings, Sun, Target, Upload, UserRound, Wallet } from 'lucide-react';
import { Wordmark, Logo } from './Brand';
import { Button, Dialog, Callout } from './ui';
import { useTheme, type ThemePref } from '../app/theme';
import { useAuth } from '../app/auth';
import { useStore } from '../app/store';
import { cn } from '../lib/cn';

const MAIN = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/doctor', label: 'Trading Doctor', icon: Stethoscope },
  { to: '/notebook', label: 'Notebook', icon: NotebookPen },
  { to: '/journal', label: 'Trade Journal', icon: BookOpenCheck },
  { to: '/performance', label: 'Performance', icon: BarChart3 },
  { to: '/behavior', label: 'Behavior Lab', icon: FlaskConical },
  { to: '/coach', label: 'Discipline Coach', icon: Target },
  { to: '/reports', label: 'Reports', icon: FileText },
];
const SETTINGS = [
  { to: '/settings/plan', label: 'Trading Plan', icon: Wallet },
  { to: '/import', label: 'Import', icon: Upload },
  { to: '/settings/account', label: 'Account', icon: UserRound },
];

function Item({ to, label, icon: Icon, end, onClick }: { to: string; label: string; icon: typeof Brain; end?: boolean; onClick?: () => void }) {
  return (
    <NavLink to={to} end={end} onClick={onClick} title={label}
      className={({ isActive }) => cn('group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors md:justify-center lg:justify-start',
        isActive ? 'bg-brand/15 text-brand' : 'text-muted hover:bg-surface2 hover:text-fg')}>
      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
      <span className="md:sr-only lg:not-sr-only">{label}</span>
    </NavLink>
  );
}

export function ThemeToggle() {
  const { pref, setPref } = useTheme();
  const order: ThemePref[] = ['light', 'dark', 'system'];
  const next = order[(order.indexOf(pref) + 1) % 3];
  const Icon = pref === 'light' ? Sun : pref === 'dark' ? Moon : Monitor;
  const name = { light: 'Light', dark: 'Dark', system: 'Automatic (follows your device)' }[pref];
  return (
    <Button variant="ghost" size="icon" onClick={() => setPref(next)} aria-label={`Theme: ${name}. Switch to ${next}.`} title={`Theme: ${name}`}>
      <Icon className="h-4 w-4" aria-hidden />
    </Button>
  );
}

export function AppShell({ children }: { children?: ReactNode }) {
  const { signOut, email, mode } = useAuth();
  const { lockedUntil } = useStore();
  const [more, setMore] = useState(false);
  return (
    <div className="min-h-screen md:grid md:grid-cols-[4.5rem_1fr] lg:grid-cols-[15rem_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[80] focus:rounded-md focus:bg-brand focus:px-3 focus:py-2 focus:text-white">Skip to content</a>
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-surface md:flex" aria-label="Primary">
        <div className="flex h-16 items-center px-4 md:justify-center lg:justify-start"><span className="lg:hidden"><Logo className="h-8 w-8" /></span><span className="hidden lg:inline"><Wordmark /></span></div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {MAIN.map((i) => <Item key={i.to} {...i} />)}
          <p className="px-3 pb-1 pt-5 text-[11px] font-semibold uppercase tracking-wider text-muted md:hidden lg:block">Settings</p>
          <div className="hidden md:block lg:hidden my-3 border-t border-line" />
          {SETTINGS.map((i) => <Item key={i.to} {...i} />)}
        </nav>
        <div className="border-t border-line p-3">
          <div className="flex items-center gap-2 md:justify-center lg:justify-between">
            <div className="hidden min-w-0 lg:block">
              <p className="truncate text-sm font-medium">{email ?? 'Demo mode'}</p>
              <p className="text-xs text-muted">{mode === 'local' ? 'This browser only' : 'Signed in'}</p>
            </div>
            <Button variant="quiet" size="icon" onClick={() => void signOut()} aria-label={mode === 'local' ? 'Leave demo' : 'Sign out'} title="Sign out"><LogOut className="h-4 w-4" aria-hidden /></Button>
          </div>
        </div>
      </aside>

      <div className="min-w-0 pb-20 md:pb-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-line bg-bg/90 px-4 backdrop-blur md:hidden">
          <Wordmark className="text-base" />
          <ThemeToggle />
        </header>
        <div className="mx-auto max-w-[1400px] px-4 py-5 md:px-6 lg:px-8">
          {mode === 'local' && (
            <div className="mb-4"><Callout tone="info" title="Demo mode">Your data stays in this browser only and isn't backed up. Connect Supabase (see README) to enable accounts and sync.</Callout></div>
          )}
          {lockedUntil && (
            <div className="mb-4"><Callout tone="warn" title="Session locked"><LockKeyhole className="mr-1 inline h-3.5 w-3.5" aria-hidden />You locked this session until {new Date(lockedUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. TradeMind will warn you before logging new trades. It can't block orders at your broker.</Callout></div>
          )}
          <main id="main" tabIndex={-1} className="focus:outline-none">{children ?? <Outlet />}</main>
          <footer className="mt-10 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-4 text-xs text-muted">
            <span>Not financial advice. No signals. No broker orders.</span>
            <Link to="/terms" className="hover:text-fg hover:underline">Terms of Use</Link>
            <Link to="/privacy" className="hover:text-fg hover:underline">Privacy Policy</Link>
          </footer>
        </div>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Primary">
        {[MAIN[0], MAIN[1], MAIN[2], MAIN[3]].map((i) => (
          <NavLink key={i.to} to={i.to} end={i.end} className={({ isActive }) => cn('flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium', isActive ? 'text-brand' : 'text-muted')}>
            <i.icon className="h-5 w-5" aria-hidden />{i.label.replace('Trade ', '').replace('Trading ', '')}
          </NavLink>
        ))}
        <button onClick={() => setMore(true)} className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
          <Menu className="h-5 w-5" aria-hidden />More
        </button>
      </nav>
      <Dialog open={more} onOpenChange={setMore} title="More">
        <div className="space-y-1" onClick={() => setMore(false)}>
          {[MAIN[4], MAIN[5], MAIN[6], MAIN[7], ...SETTINGS].map((i) => <Item key={i.to} {...i} />)}
          <Button variant="ghost" className="mt-3 w-full" onClick={() => void signOut()}><LogOut className="h-4 w-4" aria-hidden />{mode === 'local' ? 'Leave demo' : 'Sign out'}</Button>
        </div>
      </Dialog>
    </div>
  );
}

export const PageHeader = ({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) => (
  <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
    </div>
    <div className="flex flex-wrap items-center gap-2"><ThemeToggleDesktop />{actions}</div>
  </div>
);
const ThemeToggleDesktop = () => <span className="hidden md:inline"><ThemeToggle /></span>;
