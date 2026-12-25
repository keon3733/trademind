import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth, MIN_PASSWORD } from '../app/auth';
import { Wordmark } from '../components/Brand';
import { Button, Callout, Field, Input } from '../components/ui';
import { ThemeToggle } from '../components/AppShell';

export default function AuthPage() {
  const { mode, signIn, signUp, resetPassword, enterDemo } = useAuth();
  const [view, setView] = useState<'in' | 'up' | 'reset'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setNote(null); setBusy(true);
    try {
      if (view === 'in') setErr(await signIn(email, password));
      else if (view === 'up') {
        const r = await signUp(email, password, agree);
        if (r.error) setErr(r.error);
        else if (r.needsConfirmation) setNote('Check your email to confirm your address, then sign in.');
      } else {
        const m = await resetPassword(email);
        m ? setErr(m) : setNote('If that address has an account, a reset link is on its way.');
      }
    } finally { setBusy(false); }
  }

  return (
    <div className="grid min-h-screen place-items-center p-4">
      <div className="absolute right-4 top-4"><ThemeToggle /></div>
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <Wordmark className="text-3xl" />
          <p className="mt-2 text-sm text-muted">Master your behavior. Improve your trading.</p>
        </div>
        <div className="card">
          {mode === 'local' ? (
            <div className="space-y-4">
              <Callout tone="info" title="Accounts aren't connected yet">This copy of TradeMind has no Supabase project configured, so sign-in is unavailable. You can still explore in demo mode — data stays in this browser.</Callout>
              <Button className="w-full" onClick={enterDemo}>Continue in demo mode</Button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4" noValidate>
              <h1 className="text-lg font-semibold">{view === 'in' ? 'Sign in' : view === 'up' ? 'Create your account' : 'Reset your password'}</h1>
              <Field label="Email">{(p) => <Input {...p} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
              {view !== 'reset' && (
                <Field label="Password" hint={view === 'up' ? `At least ${MIN_PASSWORD} characters.` : undefined}>
                  {(p) => <Input {...p} type="password" autoComplete={view === 'up' ? 'new-password' : 'current-password'} required minLength={view === 'up' ? MIN_PASSWORD : undefined} value={password} onChange={(e) => setPassword(e.target.value)} />}
                </Field>
              )}
              {view === 'up' && (
                <label className="flex items-start gap-2.5 text-sm">
                  <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[rgb(var(--brand))]" checked={agree} onChange={(e) => setAgree(e.target.checked)} required aria-required="true" />
                  <span>I am 18 or older and agree to the <Link to="/terms" target="_blank" className="text-brand underline">Terms of Use</Link> and <Link to="/privacy" target="_blank" className="text-brand underline">Privacy Policy</Link>. I understand TradeMind is not financial advice, gives no trading signals and cannot place or block broker orders.</span>
                </label>
              )}
              {err && <Callout tone="loss">{err}</Callout>}
              {note && <Callout>{note}</Callout>}
              <Button type="submit" className="w-full" loading={busy} disabled={view === 'up' && !agree}>{view === 'in' ? 'Sign in' : view === 'up' ? 'Create account' : 'Send reset link'}</Button>
              <div className="flex justify-between text-sm">
                {view === 'in' ? <>
                  <button type="button" className="text-brand hover:underline" onClick={() => setView('up')}>Create an account</button>
                  <button type="button" className="text-muted hover:underline" onClick={() => setView('reset')}>Forgot password?</button>
                </> : <button type="button" className="text-brand hover:underline" onClick={() => setView('in')}>Back to sign in</button>}
              </div>
            </form>
          )}
        </div>
        <p className="mt-4 text-center text-xs text-muted">TradeMind is a trading-improvement tool, not a signal service. Nothing here guarantees profits or predicts future results.</p>
        <p className="mt-2 text-center text-xs text-muted"><Link to="/terms" className="hover:underline">Terms of Use</Link> · <Link to="/privacy" className="hover:underline">Privacy Policy</Link></p>
      </div>
    </div>
  );
}
