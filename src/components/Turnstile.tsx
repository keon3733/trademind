import { useEffect, useRef } from 'react';

/**
 * "I am not a robot" check (Cloudflare Turnstile). It is switched on only when VITE_TURNSTILE_SITE_KEY is set
 * at build time. The site key is public by design; the matching SECRET key lives only in the Supabase dashboard.
 */
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
export const captchaEnabled = Boolean(SITE_KEY);

interface TurnstileApi {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  remove(id: string): void;
}
declare global { interface Window { turnstile?: TurnstileApi } }

let loading: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { loading = null; reject(new Error('Could not load the robot check.')); };
    document.head.appendChild(s);
  });
  return loading;
}

/** Calls onToken(token) when the visitor passes, and onToken(null) when the token expires or errors. Change resetKey to ask again. */
export function Turnstile({ onToken, resetKey = 0 }: { onToken(token: string | null): void; resetKey?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const cb = useRef(onToken);
  cb.current = onToken;

  useEffect(() => {
    if (!SITE_KEY) return;
    let id: string | null = null;
    let gone = false;
    cb.current(null);
    loadScript().then(() => {
      if (gone || !box.current || !window.turnstile) return;
      id = window.turnstile.render(box.current, {
        sitekey: SITE_KEY,
        theme: 'auto',
        callback: (t: string) => cb.current(t),
        'expired-callback': () => cb.current(null),
        'error-callback': () => cb.current(null),
      });
    }).catch(() => cb.current(null));
    return () => { gone = true; if (id && window.turnstile) window.turnstile.remove(id); };
  }, [resetKey]);

  if (!SITE_KEY) return null;
  return <div ref={box} className="flex min-h-[65px] justify-center" aria-label="Robot check" />;
}
