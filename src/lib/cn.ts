import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
export const cn = (...v: ClassValue[]) => twMerge(clsx(v));

/** Safe localStorage access: private windows and blocked storage must not break the app. */
export const safeStorage = {
  get(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
  remove(k: string) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
