import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase, isSupabaseConfigured } from '../data/supabase';
import { safeStorage } from '../lib/cn';
import { LEGAL_VERSION } from '../lib/legal';

interface AuthCtx {
  status: 'loading' | 'signedOut' | 'signedIn';
  mode: 'supabase' | 'local';
  userId: string | null;
  email: string | null;
  signIn(email: string, password: string): Promise<string | null>;
  signUp(email: string, password: string, acceptedTerms: boolean): Promise<{ error?: string; needsConfirmation?: boolean }>;
  resetPassword(email: string): Promise<string | null>;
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

  const signIn = useCallback(async (e: string, p: string) => {
    if (!supabase) return 'Accounts are not configured.';
    const { error } = await supabase.auth.signInWithPassword({ email: e.trim(), password: p });
    return error ? 'Email or password is incorrect.' : null; // deliberately generic
  }, []);

  const signUp = useCallback(async (e: string, p: string, acceptedTerms: boolean) => {
    if (!supabase) return { error: 'Accounts are not configured.' };
    if (!acceptedTerms) return { error: 'Please accept the Terms of Use and Privacy Policy to create an account.' };
    if (p.length < MIN_PASSWORD) return { error: `Use at least ${MIN_PASSWORD} characters.` };
    const { data, error } = await supabase.auth.signUp({ email: e.trim(), password: p, options: { data: { terms_version: LEGAL_VERSION, terms_accepted_at: new Date().toISOString() } } });
    if (error) return { error: error.message };
    return { needsConfirmation: !data.session };
  }, []);

  const resetPassword = useCallback(async (e: string) => {
    if (!supabase) return 'Accounts are not configured.';
    const { error } = await supabase.auth.resetPasswordForEmail(e.trim(), { redirectTo: window.location.origin });
    return error ? error.message : null;
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
    else { safeStorage.remove(DEMO); setStatus('signedOut'); }
  }, []);

  const enterDemo = useCallback(() => { safeStorage.set(DEMO, '1'); setStatus('signedIn'); }, []);

  const value = useMemo(() => ({ status, mode, userId, email, signIn, signUp, resetPassword, signOut, enterDemo }),
    [status, mode, userId, email, signIn, signUp, resetPassword, signOut, enterDemo]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
}
