import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Wordmark } from '../components/Brand';
import { Markdown } from '../components/Markdown';
import { Callout } from '../components/ui';
import { ThemeToggle } from '../components/AppShell';
import { findPlaceholders, LEGAL_VERSION } from '../lib/legal';
import terms from '../../docs/TERMS_OF_USE.md?raw';
import privacy from '../../docs/PRIVACY_POLICY.md?raw';

/** Public page (no sign-in needed) showing the Terms of Use or Privacy Policy from /docs. */
export default function Legal() {
  const isPrivacy = useLocation().pathname.startsWith('/privacy');
  const text = isPrivacy ? privacy : terms;
  const missing = findPlaceholders(text);
  return (
    <div className="mx-auto min-h-screen max-w-3xl px-4 py-6">
      <header className="mb-6 flex items-center justify-between">
        <Link to="/" aria-label="TradeMind home"><Wordmark /></Link>
        <ThemeToggle />
      </header>
      <nav className="mb-4 flex flex-wrap items-center gap-4 text-sm" aria-label="Legal">
        <Link to="/" className="inline-flex items-center gap-1 text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" aria-hidden />Back to app</Link>
        <Link to="/terms" className={!isPrivacy ? 'font-medium text-brand' : 'text-muted hover:text-fg'} aria-current={!isPrivacy ? 'page' : undefined}>Terms of Use</Link>
        <Link to="/privacy" className={isPrivacy ? 'font-medium text-brand' : 'text-muted hover:text-fg'} aria-current={isPrivacy ? 'page' : undefined}>Privacy Policy</Link>
        <span className="ml-auto text-xs text-muted">Version {LEGAL_VERSION}</span>
      </nav>
      {missing.length > 0 && (
        <div className="mb-4"><Callout tone="warn" title="Draft — not ready for public launch">This document still contains {missing.length} unfilled placeholder{missing.length === 1 ? '' : 's'} (for example {missing.slice(0, 3).join(', ')}). Edit <code>docs/{isPrivacy ? 'PRIVACY_POLICY' : 'TERMS_OF_USE'}.md</code>, have a lawyer review it, and this notice disappears automatically.</Callout></div>
      )}
      <article className="card"><Markdown source={text} /></article>
    </div>
  );
}
