import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth, MIN_PASSWORD } from '../app/auth';
import { Wordmark } from '../components/Brand';
import { Button, Callout, Field, Input } from '../components/ui';
import { ThemeToggle } from '../components/AppShell';
import { Turnstile, captchaEnabled } from '../components/Turnstile';

export default function AuthPage() {
  const { mode, signIn, signUp, verifyCode, resendCode, resetPassword, enterDemo } = useAuth();
  const [view, setView] = useState<'in' | 'up' | 'reset' | 'code'>('in');
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const needsCaptcha = captchaEnabled && view !== 'code';
  const go = (v: typeof view) => { setView(v); setErr(null); setNote(null); setCaptcha(null); setCaptchaKey((k) => k + 1); };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setNote(null); setBusy(true);
    try {
      if (view === 'code') {
        const m = await verifyCode(email, code); // on success the app signs the user in by itself
        if (m) setErr(m);
        return;
      }
      if (captchaEnabled && !captcha) { setErr('Please complete the robot check first.'); return; }
      if (view === 'in') setErr(await signIn(email, password, captcha));
      else if (view === 'up') {
        const r = await signUp(email, password, agree, captcha);
        if (r.error) setErr(r.error);
        else if (r.needsConfirmation) { setView('code'); setCode(''); setCooldown(60); setNote(`We sent a code to ${email.trim()}. Enter it below. Check your spam folder if it is not there in a minute.`); }
      } else {
        const m = await resetPassword(email, captcha);
        m ? setErr(m) : setNote('If that address has an account, a reset link is on its way.');
      }
    } finally {
      setBusy(false);
      if (captchaEnabled && view !== 'code') { setCaptcha(null); setCaptchaKey((k) => k + 1); } // a robot-check token works only once
    }
  }

  async function resend() {
    setErr(null); setNote(null); setBusy(true);
    try {
      const m = await resendCode(email, captcha);
      if (m) setErr(m); else { setNote('A new code is on its way. Only the newest code works.'); setCooldown(60); }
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
              <h1 className="text-lg font-semibold">{view === 'in' ? 'Sign in' : view === 'up' ? 'Create your account' : view === 'code' ? 'Enter your code' : 'Reset your password'}</h1>
              {view === 'code' ? (
                <Field label="Code from your email" hint="The code was sent to the address you signed up with.">
                  {(p) => <Input {...p} inputMode="numeric" autoComplete="one-time-code" maxLength={10} className="text-center text-2xl tracking-[0.4em]" required value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d\s]/g, ''))} />}
                </Field>
              ) : (
                <Field label="Email">{(p) => <Input {...p} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
              )}
              {view !== 'reset' && view !== 'code' && (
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
              {needsCaptcha && <Turnstile onToken={setCaptcha} resetKey={captchaKey} />}
              {err && <Callout tone="loss">{err}</Callout>}
              {note && <Callout>{note}</Callout>}
              <Button type="submit" className="w-full" loading={busy} disabled={(view === 'up' && !agree) || (needsCaptcha && !captcha) || (view === 'code' && code.replace(/\s/g, '').length < 6)}>{view === 'in' ? 'Sign in' : view === 'up' ? 'Create account' : view === 'code' ? 'Verify and continue' : 'Send reset link'}</Button>
              <div className="flex justify-between text-sm">
                {view === 'in' ? <>
                  <button type="button" className="text-brand hover:underline" onClick={() => go('up')}>Create an account</button>
                  <button type="button" className="text-muted hover:underline" onClick={() => go('reset')}>Forgot password?</button>
                </> : view === 'code' ? <>
                  <button type="button" className="text-brand hover:underline disabled:text-muted disabled:no-underline" disabled={cooldown > 0 || busy} onClick={() => void resend()}>{cooldown > 0 ? `Send a new code in ${cooldown}s` : 'Send a new code'}</button>
                  <button type="button" className="text-muted hover:underline" onClick={() => go('up')}>Use a different email</button>
                </> : <button type="button" className="text-brand hover:underline" onClick={() => go('in')}>Back to sign in</button>}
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
