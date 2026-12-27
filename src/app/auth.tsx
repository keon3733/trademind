import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase, isSupabaseConfigured } from '../data/supabase';
import { safeStorage } from '../lib/cn';
import { LEGAL_VERSION } from '../lib/legal';

interface AuthCtx {
  status: 'loading' | 'signedOut' | 'signedIn';
  mode: 'supabase' | 'local';
  userId: string | null;
  email: string | null;
  signIn(email: string, password: string, captchaToken?: string | null): Promise<string | null>;
  signUp(email: string, password: string, acceptedTerms: boolean, captchaToken?: string | null): Promise<{ error?: string; needsConfirmation?: boolean }>;
  /** Confirms a new account with the code from the email. Signs the user in on success. */
  verifyCode(email: string, code: string): Promise<string | null>;
  resendCode(email: string, captchaToken?: string | null): Promise<string | null>;
  resetPassword(email: string, captchaToken?: string | null): Promise<string | null>;
  signOut(): Promise<void>;
  enterDemo(): void;
}
const Ctx = createContext<AuthCtx | null>(null);
const DEMO = 'trademind:demo-session';
export const MIN_PASSWORD = 10;

export function AuthProvider({ children }: { children: ReactNode }) {
  const mode: 'supabase' | 'local' = isSupabaseConfigured ? 'supabase' : 'local';
  const [status, setStatus] = useState<AuthCtx['status']>('loading');
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setStatus(safeStorage.get(DEMO) === '1' ? 'signedIn' : 'signedOut');
      return;
    }
    let live = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!live) return;
      setUserId(data.session?.user.id ?? null);
      setEmail(data.session?.user.email ?? null);
      setStatus(data.session ? 'signedIn' : 'signedOut');
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setUserId(session?.user.id ?? null);
      setEmail(session?.user.email ?? null);
      setStatus(session ? 'signedIn' : 'signedOut');
    });
    return () => { live = false; sub.subscription.unsubscribe(); };
  }, []);

  const signIn = useCallback(async (e: string, p: string, captchaToken?: string | null) => {
    if (!supabase) return 'Accounts are not configured.';
    const { error } = await supabase.auth.signInWithPassword({ email: e.trim(), password: p, options: { captchaToken: captchaToken ?? undefined } });
    return error ? 'Email or password is incorrect.' : null; // deliberately generic
  }, []);

  const signUp = useCallback(async (e: string, p: string, acceptedTerms: boolean, captchaToken?: string | null) => {
    if (!supabase) return { error: 'Accounts are not configured.' };
    if (!acceptedTerms) return { error: 'Please accept the Terms of Use and Privacy Policy to create an account.' };
    if (p.length < MIN_PASSWORD) return { error: `Use at least ${MIN_PASSWORD} characters.` };
    const { data, error } = await supabase.auth.signUp({ email: e.trim(), password: p, options: { captchaToken: captchaToken ?? undefined, data: { terms_version: LEGAL_VERSION, terms_accepted_at: new Date().toISOString() } } });
    if (error) return { error: error.message };
    // Supabase hides whether an address is taken: a repeat sign-up returns a user with no identities and sends NO email.
    // For an account that was never confirmed, send the code again so the person is not left waiting.
    if (data.user && (data.user.identities?.length ?? 0) === 0) {
      const { error: rErr } = await supabase.auth.resend({ type: 'signup', email: e.trim(), options: { captchaToken: captchaToken ?? undefined } });
      if (rErr) return { error: 'This email may already have an account. Try signing in, or use "Forgot password?".' };
      return { needsConfirmation: true };
    }
    return { needsConfirmation: !data.session };
  }, []);

  const verifyCode = useCallback(async (e: string, code: string) => {
    if (!supabase) return 'Accounts are not configured.';
    const token = code.replace(/\s+/g, '');
    if (!/^\d{6,10}$/.test(token)) return 'Enter the code from your email (digits only).';
    const { error } = await supabase.auth.verifyOtp({ email: e.trim(), token, type: 'signup' });
    return error ? 'That code is wrong or has expired. Check the latest email, or ask for a new code.' : null;
  }, []);

  const resendCode = useCallback(async (e: string, captchaToken?: string | null) => {
    if (!supabase) return 'Accounts are not configured.';
    const { error } = await supabase.auth.resend({ type: 'signup', email: e.trim(), options: { captchaToken: captchaToken ?? undefined } });
    return error ? error.message : null;
  }, []);

  const resetPassword = useCallback(async (e: string, captchaToken?: string | null) => {
    if (!supabase) return 'Accounts are not configured.';
    const { error } = await supabase.auth.resetPasswordForEmail(e.trim(), { redirectTo: window.location.origin, captchaToken: captchaToken ?? undefined });
    return error ? error.message : null;
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
    else { safeStorage.remove(DEMO); setStatus('signedOut'); }
  }, []);

  const enterDemo = useCallback(() => { safeStorage.set(DEMO, '1'); setStatus('signedIn'); }, []);

  const value = useMemo(() => ({ status, mode, userId, email, signIn, signUp, verifyCode, resendCode, resetPassword, signOut, enterDemo }),
    [status, mode, userId, email, signIn, signUp, verifyCode, resendCode, resetPassword, signOut, enterDemo]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
}
