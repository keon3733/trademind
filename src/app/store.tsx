import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AlertFeedback, NotebookEntry, Trade, TradingPlan } from '../lib/types';
import { applyFeedback, detectAlerts } from '../lib/behavior';
import { computeDiscipline } from '../lib/discipline';
import { computeMetrics, mergePartials } from '../lib/metrics';
import { applyFilters, DEFAULT_FILTERS, type Filters } from '../lib/filters';
import { sampleTrades } from '../lib/sample';
import { tradesToCsv } from '../lib/export';
import type { CheckIn, ImportArgs, ProtectionEvent, Repo, SavedReview, Snapshot, Weights } from '../data/models';
import { useToast } from './toast';

type Status = 'loading' | 'ready' | 'error';

interface StoreCtx {
  repo: Repo;
  status: Status;
  error: string | null;
  reload(): Promise<void>;
  snap: Snapshot;
  filters: Filters;
  setFilters(f: Filters): void;
  filtered: Trade[];
  lockedUntil: string | null;
  addTrade(t: Omit<Trade, 'id'>): Promise<Trade | null>;
  updateTrade(id: string, patch: Partial<Trade>): Promise<void>;
  deleteTrade(id: string): Promise<void>;
  importTrades(a: ImportArgs): ReturnType<Repo['importTrades']>;
  loadSample(): Promise<void>;
  savePlan(plan: TradingPlan, w: Weights): Promise<void>;
  setFeedback(fb: AlertFeedback): Promise<void>;
  removeFeedback(alertId: string): Promise<void>;
  saveReview(r: Omit<SavedReview, 'createdAt'>, json: unknown): Promise<void>;
  logProtection(e: Omit<ProtectionEvent, 'id' | 'createdAt'>): Promise<void>;
  addCheckIn(c: Omit<CheckIn, 'id' | 'createdAt'>): Promise<void>;
  saveEntry(e: Omit<NotebookEntry, 'id' | 'createdAt'> & { id?: string }): Promise<NotebookEntry | null>;
  removeEntry(id: string): Promise<void>;
  closeEntry(entry: NotebookEntry, trade: Omit<Trade, 'id'>, closeNote: string | null): Promise<Trade | null>;
  exportJson(): Promise<void>;
  exportCsv(): void;
}

const Ctx = createContext<StoreCtx | null>(null);

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function StoreProvider({ repo, children }: { repo: Repo; children: ReactNode }) {
  const toast = useToast();
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);

  const reload = useCallback(async () => {
    setStatus('loading');
    try { setSnap(await repo.load()); setStatus('ready'); setError(null); }
    catch (e) { setError((e as Error).message); setStatus('error'); }
  }, [repo]);
  useEffect(() => { void reload(); }, [reload]);

  /** Runs a write and reports failures instead of silently losing the user's work. */
  const run = useCallback(async <T,>(label: string, fn: () => Promise<T>): Promise<T | null> => {
    try { return await fn(); }
    catch (e) { toast(`${label}: ${(e as Error).message}`, 'error'); return null; }
  }, [toast]);

  const patch = useCallback((fn: (s: Snapshot) => Snapshot) => setSnap((s) => (s ? fn(s) : s)), []);

  const value = useMemo<StoreCtx | null>(() => {
    if (!snap) return null;
    const filtered = applyFilters(snap.trades, filters);
    const lockEv = snap.protection.find((p) => p.kind === 'lock' || p.kind === 'unlock');
    const lockedUntil = lockEv?.kind === 'lock' && lockEv.until && new Date(lockEv.until) > new Date() ? lockEv.until : null;

    return {
      repo, status, error, reload, snap, filters, setFilters, filtered, lockedUntil,
      async addTrade(t) {
        const [created] = (await run('Could not save trade', () => repo.addTrades([t]))) ?? [];
        if (created) patch((s) => ({ ...s, trades: [...s.trades, created], accounts: s.accounts.some((a) => a.name === created.account) ? s.accounts : [...s.accounts, { id: created.account, name: created.account, currency: 'USD', startingBalance: 0 }] }));
        return created ?? null;
      },
      async updateTrade(id, p) {
        const u = await run('Could not update trade', () => repo.updateTrade(id, p));
        if (u) patch((s) => ({ ...s, trades: s.trades.map((t) => (t.id === id ? u : t)) }));
      },
      async deleteTrade(id) {
        if (await run('Could not delete trade', async () => (await repo.deleteTrade(id), true)))
          patch((s) => ({ ...s, trades: s.trades.filter((t) => t.id !== id) }));
      },
      async importTrades(a) {
        const out = await repo.importTrades(a);
        await reload();
        return out;
      },
      async loadSample() {
        const ts = sampleTrades();
        if (await run('Could not load sample data', () => repo.addTrades(ts))) { await reload(); toast('Sample data loaded — it is labelled as manual, not verified.', 'info'); }
      },
      async savePlan(plan, w) {
        const ch = await run('Could not save plan', () => repo.savePlan(plan, w).then((c) => ({ c })));
        if (ch) {
          patch((s) => ({ ...s, plan, weights: w, planChanges: ch.c ? [ch.c, ...s.planChanges] : s.planChanges }));
          toast(ch.c ? 'Plan saved. The change was recorded in your audit log.' : 'Plan saved.');
        }
      },
      async setFeedback(fb) {
        if (await run('Could not save feedback', async () => (await repo.saveFeedback(fb), true)))
          patch((s) => ({ ...s, feedback: [...s.feedback.filter((f) => f.alertId !== fb.alertId), fb] }));
      },
      async removeFeedback(alertId) {
        if (await run('Could not restore alert', async () => (await repo.removeFeedback(alertId), true)))
          patch((s) => ({ ...s, feedback: s.feedback.filter((f) => f.alertId !== alertId) }));
      },
      async saveReview(r, json) {
        const saved = await run('Could not save review', () => repo.saveReview(r, json));
        if (saved) { patch((s) => ({ ...s, reviews: [...s.reviews.filter((x) => x.day !== r.day), saved] })); toast('Review saved.'); }
      },
      async logProtection(e) {
        const ev = await run('Could not record event', () => repo.addProtectionEvent(e));
        if (ev) patch((s) => ({ ...s, protection: [ev, ...s.protection] }));
      },
      async addCheckIn(c) {
        const ci = await run('Could not save check-in', () => repo.addCheckIn(c));
        if (ci) patch((s) => ({ ...s, checkIns: [ci, ...s.checkIns] }));
      },
      async saveEntry(e) {
        const saved = await run('Could not save notebook entry', () => repo.saveNotebookEntry(e));
        if (saved) patch((s) => ({ ...s, notebook: s.notebook.some((x) => x.id === saved.id) ? s.notebook.map((x) => (x.id === saved.id ? saved : x)) : [...s.notebook, saved] }));
        return saved;
      },
      async removeEntry(id) {
        if (await run('Could not delete entry', async () => (await repo.deleteNotebookEntry(id), true)))
          patch((s) => ({ ...s, notebook: s.notebook.filter((x) => x.id !== id) }));
      },
      async closeEntry(entry, trade, closeNote) {
        // Create the real trade first; only then mark the entry closed, so a failure never loses the entry.
        const [created] = (await run('Could not save the closed trade', () => repo.addTrades([trade]))) ?? [];
        if (!created) return null;
        const saved = await run('Trade saved, but the notebook entry could not be updated', () => repo.saveNotebookEntry({ ...entry, status: 'closed', tradeId: created.id, closeNote }));
        await reload();
        void saved;
        return created;
      },
      async exportJson() {
        const data = await run('Export failed', () => repo.exportData());
        if (data) download(`trademind-export-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json');
      },
      exportCsv() {
        download(`trademind-journal-${new Date().toISOString().slice(0, 10)}.csv`, tradesToCsv(snap.trades), 'text/csv');
      },
    };
  }, [snap, filters, repo, status, error, reload, run, patch, toast]);

  if (!value) {
    return (
      <Ctx.Provider value={null}>
        {status === 'error'
          ? <div className="grid min-h-screen place-items-center p-6"><div className="card max-w-md text-center"><h1 className="text-lg font-semibold">Couldn't load your data</h1><p className="mt-2 text-sm text-muted">{error}</p><button className="btn-primary mt-4" onClick={() => void reload()}>Try again</button></div></div>
          : <div className="grid min-h-screen place-items-center text-sm text-muted" role="status">Loading your journal…</div>}
      </Ctx.Provider>
    );
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useStore outside a ready StoreProvider');
  return c;
}

/** Derived analytics for a set of trades; feedback-aware alerts and the discipline score. */
export function useAnalysis(trades: Trade[]) {
  const { snap } = useStore();
  return useMemo(() => {
    const merged = mergePartials(trades);
    const raw = detectAlerts(merged, snap.plan);
    const withFeedback = applyFeedback(raw, snap.feedback); // dismissed are removed
    const alerts = withFeedback.map((x) => x.alert);
    const feedbackOf = new Map(withFeedback.map((x) => [x.alert.id, x.feedback]));
    const startingBalance = snap.plan.startingBalance;
    return {
      trades: merged,
      alerts,
      feedbackOf,
      dismissed: raw.filter((a) => !alerts.some((x) => x.id === a.id)),
      metrics: computeMetrics(merged, { startingBalance }),
      discipline: computeDiscipline(merged, snap.plan, alerts, snap.weights),
    };
  }, [trades, snap.plan, snap.feedback, snap.weights]);
}
