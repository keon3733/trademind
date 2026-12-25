import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { safeStorage } from '../lib/cn';

export type ThemePref = 'light' | 'dark' | 'system';
interface Ctx { pref: ThemePref; resolved: 'light' | 'dark'; setPref: (p: ThemePref) => void }
const ThemeCtx = createContext<Ctx>({ pref: 'system', resolved: 'dark', setPref: () => {} });
const KEY = 'trademind:theme';

const systemTheme = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [pref, setPrefState] = useState<ThemePref>(() => {
    const v = safeStorage.get(KEY);
    return v === 'light' || v === 'dark' || v === 'system' ? v : 'system';
  });
  const [sys, setSys] = useState<'light' | 'dark'>(systemTheme);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: light)');
    if (!mq) return;
    const on = () => setSys(mq.matches ? 'light' : 'dark');
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const resolved = pref === 'system' ? sys : pref;
  useEffect(() => {
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
  }, [resolved]);

  const value = useMemo<Ctx>(() => ({
    pref, resolved,
    setPref: (p) => { setPrefState(p); safeStorage.set(KEY, p); },
  }), [pref, resolved]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}
export const useTheme = () => useContext(ThemeCtx);
