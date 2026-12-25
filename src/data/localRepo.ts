import type { AlertFeedback, NotebookEntry, Trade, TradingPlan } from '../lib/types';
import { DEFAULT_PLAN } from '../lib/types';
import { DEFAULT_WEIGHTS } from '../lib/discipline';
import { dedupeKey } from '../lib/csv';
import type {
  CheckIn, CoachGrant, ImportArgs, ImportOutcome, PlanChange, ProtectionEvent, Repo, SavedReview, Snapshot, Weights,
} from './models';

/** Minimal Storage surface so the repo can be tested without a browser. */
export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

interface Stored extends Snapshot { rawImports: { batch: string; filename: string; at: string; rows: { line: number; raw: unknown; status: string; errors: string[] }[] }[]; reviewJson: Record<string, unknown> }

const KEY = 'trademind:v1:demo';
const uid = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const now = () => new Date().toISOString();

const empty = (): Stored => ({
  trades: [], accounts: [], plan: { ...DEFAULT_PLAN }, weights: { ...DEFAULT_WEIGHTS },
  feedback: [], reviews: [], protection: [], checkIns: [], planChanges: [], coachGrants: [], notebook: [],
  rawImports: [], reviewJson: {},
});

/** Demo/offline mode: everything stays in this browser. No account, no sync. */
export class LocalRepo implements Repo {
  mode = 'local' as const;
  constructor(private kv: KV, private key = KEY) {}

  private read(): Stored {
    try {
      const raw = this.kv.getItem(this.key);
      return raw ? { ...empty(), ...JSON.parse(raw) } : empty();
    } catch { return empty(); }
  }
  private write(s: Stored) { this.kv.setItem(this.key, JSON.stringify(s)); }
  private ensureAccount(s: Stored, name: string) {
    if (!s.accounts.some((a) => a.name === name)) s.accounts.push({ id: uid(), name, currency: 'USD', startingBalance: 0 });
  }

  async load(): Promise<Snapshot> {
    const { rawImports: _r, reviewJson: _j, ...snap } = this.read();
    return snap;
  }

  private insert(s: Stored, ts: Omit<Trade, 'id'>[]): Trade[] {
    const out = ts.map((t) => ({ ...t, id: uid(), verified: t.source === 'import' && t.verified }));
    out.forEach((t) => this.ensureAccount(s, t.account));
    s.trades.push(...out);
    return out;
  }

  async importTrades({ filename, results }: ImportArgs): Promise<ImportOutcome> {
    const s = this.read();
    const existing = new Set(s.trades.map(dedupeKey));
    const seen = new Set<string>();
    const toAdd: Omit<Trade, 'id'>[] = [];
    let duplicates = 0, invalid = 0;
    const rows = results.map((r) => {
      let status = 'imported';
      if (!r.trade) { invalid++; status = 'invalid'; }
      else {
        const k = dedupeKey(r.trade);
        if (existing.has(k) || seen.has(k)) { duplicates++; status = 'duplicate'; }
        else { seen.add(k); toAdd.push(r.trade); }
      }
      return { line: r.line, raw: r.raw, status, errors: r.errors };
    });
    const imported = this.insert(s, toAdd);
    s.rawImports.push({ batch: uid(), filename, at: now(), rows }); // originals preserved for audit
    this.write(s);
    return { imported, duplicates, invalid };
  }

  async addTrades(ts: Omit<Trade, 'id'>[]) {
    const s = this.read();
    const out = this.insert(s, ts);
    this.write(s);
    return out;
  }

  async updateTrade(id: string, patch: Partial<Trade>) {
    const s = this.read();
    const i = s.trades.findIndex((t) => t.id === id);
    if (i < 0) throw new Error('Trade not found');
    // identity and provenance are not editable
    const { id: _id, source: _s, verified: _v, externalId: _e, ...safe } = patch;
    s.trades[i] = { ...s.trades[i], ...safe };
    this.write(s);
    return s.trades[i];
  }

  async deleteTrade(id: string) {
    const s = this.read();
    s.trades = s.trades.filter((t) => t.id !== id);
    this.write(s);
  }

  async savePlan(plan: TradingPlan, weights: Weights): Promise<PlanChange | null> {
    const s = this.read();
    let change: PlanChange | null = null;
    if (JSON.stringify(s.plan) !== JSON.stringify(plan)) {
      change = { id: uid(), before: s.plan, after: plan, changedAt: now() };
      s.planChanges.unshift(change);
    }
    s.plan = plan;
    s.weights = weights;
    this.write(s);
    return change;
  }

  async saveFeedback(fb: AlertFeedback) {
    const s = this.read();
    s.feedback = [...s.feedback.filter((f) => f.alertId !== fb.alertId), fb];
    this.write(s);
  }

  async removeFeedback(alertId: string) {
    const s = this.read();
    s.feedback = s.feedback.filter((f) => f.alertId !== alertId);
    this.write(s);
  }

  async saveReview(r: Omit<SavedReview, 'createdAt'>, reviewJson: unknown) {
    const s = this.read();
    const saved = { ...r, createdAt: now() };
    s.reviews = [...s.reviews.filter((x) => x.day !== r.day), saved];
    s.reviewJson[r.day] = reviewJson;
    this.write(s);
    return saved;
  }

  async addProtectionEvent(e: Omit<ProtectionEvent, 'id' | 'createdAt'>) {
    const s = this.read();
    const ev = { ...e, id: uid(), createdAt: now() };
    s.protection.unshift(ev);
    this.write(s);
    return ev;
  }

  async addCheckIn(c: Omit<CheckIn, 'id' | 'createdAt'>) {
    const s = this.read();
    const ci = { ...c, id: uid(), createdAt: now() };
    s.checkIns.unshift(ci);
    this.write(s);
    return ci;
  }

  async grantCoach(): Promise<CoachGrant> {
    throw new Error('Coach sharing needs a TradeMind account (Supabase). It is off in demo mode.');
  }
  async revokeCoach() { /* none in demo mode */ }

  async saveNotebookEntry(e: Omit<NotebookEntry, 'id' | 'createdAt'> & { id?: string }): Promise<NotebookEntry> {
    const s = this.read();
    const i = e.id ? s.notebook.findIndex((x) => x.id === e.id) : -1;
    const saved: NotebookEntry = { ...e, id: e.id ?? uid(), createdAt: i >= 0 ? s.notebook[i].createdAt : now() };
    if (i >= 0) s.notebook[i] = saved; else s.notebook.push(saved);
    this.ensureAccount(s, saved.account);
    this.write(s);
    return saved;
  }

  async deleteNotebookEntry(id: string) {
    const s = this.read();
    s.notebook = s.notebook.filter((x) => x.id !== id);
    this.write(s);
  }

  async exportData() { return { exportedAt: now(), mode: 'demo (this browser only)', ...this.read() }; }
  async deleteAccount() { this.kv.removeItem(this.key); }
}
