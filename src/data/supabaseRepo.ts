import type { SupabaseClient } from '@supabase/supabase-js';
import type { AlertFeedback, NotebookEntry, Trade, TradingPlan } from '../lib/types';
import { DEFAULT_WEIGHTS } from '../lib/discipline';
import { dedupeKey } from '../lib/csv';
import type {
  CheckIn, CoachGrant, ImportArgs, ImportOutcome, PlanChange, ProtectionEvent, Repo, SavedReview, Snapshot, Weights,
} from './models';
import { mergePlan, patchToRow, rowToTrade, tradeToRow } from './mappers';

const PAGE = 1000; // PostgREST default max rows per request
const CHUNK = 500;
const TRADE_SELECT = '*, accounts(name)';

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data as T;
}

export class SupabaseRepo implements Repo {
  mode = 'supabase' as const;
  constructor(private sb: SupabaseClient, private userId: string) {}

  private async fetchAll<T = any>(table: string, select = '*', order?: string): Promise<T[]> {
    const rows: T[] = [];
    for (let from = 0; ; from += PAGE) {
      let q = this.sb.from(table).select(select).range(from, from + PAGE - 1);
      if (order) q = q.order(order, { ascending: true });
      const page = must(await q, `load ${table}`) as unknown as T[];
      rows.push(...page);
      if (page.length < PAGE) break;
    }
    return rows;
  }

  async load(): Promise<Snapshot> {
    const [trades, accounts, plan, feedback, reviews, protection, checkIns, changes, grants, notebook] = await Promise.all([
      this.fetchAll('trades', TRADE_SELECT, 'open_time'),
      this.fetchAll('accounts', '*', 'created_at'),
      this.sb.from('trading_plans').select('*').maybeSingle(),
      this.fetchAll('alert_feedback'),
      this.fetchAll('session_reviews'),
      this.sb.from('protection_events').select('*').order('created_at', { ascending: false }).limit(200),
      this.sb.from('check_ins').select('*').order('created_at', { ascending: false }).limit(200),
      this.sb.from('plan_changes').select('*').order('changed_at', { ascending: false }).limit(100),
      this.sb.from('coach_grants').select('*').eq('owner_id', this.userId),
      this.fetchAll('notebook_entries', '*', 'created_at'),
    ]);
    const p = must(plan, 'load plan') as any;
    return {
      trades: trades.map(rowToTrade),
      accounts: accounts.map((a: any) => ({ id: a.id, name: a.name, currency: a.currency, startingBalance: Number(a.starting_balance) })),
      plan: mergePlan(p?.plan),
      weights: { ...DEFAULT_WEIGHTS, ...(p?.discipline_weights ?? {}) },
      feedback: feedback.map((f: any) => ({ alertId: f.alert_id, status: f.status, correction: f.correction ?? undefined })),
      reviews: reviews.map((r: any) => ({ day: r.day, reflection: r.reflection ?? '', nextGoal: r.next_goal ?? '', createdAt: r.created_at })),
      protection: (must(protection, 'load protection') as any[]).map(toProtection),
      checkIns: (must(checkIns, 'load check-ins') as any[]).map((c) => ({ id: c.id, kind: c.kind, tradeId: c.trade_id, emotion: c.emotion, answers: c.answers, createdAt: c.created_at })),
      planChanges: (must(changes, 'load plan changes') as any[]).map(toChange),
      coachGrants: (must(grants, 'load coach grants') as any[]).map(toGrant),
      notebook: notebook.map(rowToNotebook),
    };
  }

  private async accountIds(names: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(names)];
    if (!unique.length) return new Map();
    must(await this.sb.from('accounts').upsert(
      unique.map((name) => ({ user_id: this.userId, name })),
      { onConflict: 'user_id,name', ignoreDuplicates: true },
    ), 'create accounts');
    const rows = must(await this.sb.from('accounts').select('id,name').in('name', unique), 'load accounts') as any[];
    return new Map(rows.map((r) => [r.name, r.id]));
  }

  private async insertTrades(ts: Omit<Trade, 'id'>[], keyOf: (t: Omit<Trade, 'id'>) => string, batchId?: string): Promise<Trade[]> {
    const ids = await this.accountIds(ts.map((t) => t.account));
    const out: Trade[] = [];
    for (let i = 0; i < ts.length; i += CHUNK) {
      const rows = ts.slice(i, i + CHUNK).map((t) =>
        tradeToRow(t, { userId: this.userId, accountId: ids.get(t.account)!, dedupeKey: keyOf(t), batchId }));
      // ignoreDuplicates: the unique (user_id, dedupe_key) index is the final guard against double-counting
      const res = must(await this.sb.from('trades')
        .upsert(rows, { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true })
        .select(TRADE_SELECT), 'insert trades') as any[];
      out.push(...res.map(rowToTrade));
    }
    return out;
  }

  async importTrades({ filename, mapping, results }: ImportArgs): Promise<ImportOutcome> {
    const batch = must(await this.sb.from('import_batches').insert({
      user_id: this.userId, filename: filename.slice(0, 255), row_count: results.length, mapping,
    }).select('id').single(), 'create import batch') as any;

    const valid = results.filter((r) => r.trade && !r.duplicate).map((r) => r.trade!);
    const imported = await this.insertTrades(valid, dedupeKey, batch.id);
    const importedKeys = new Set(imported.map(dedupeKey));
    const duplicates = results.length - results.filter((r) => !r.trade).length - imported.length;
    const invalid = results.filter((r) => !r.trade).length;

    // preserve every original row for auditability
    const rawRows = results.map((r) => ({
      user_id: this.userId, batch_id: batch.id, line: r.line, raw: r.raw,
      status: !r.trade ? 'invalid' : r.duplicate ? 'duplicate' : importedKeys.has(dedupeKey(r.trade)) ? 'imported' : 'duplicate',
      errors: r.errors,
    }));
    for (let i = 0; i < rawRows.length; i += CHUNK) must(await this.sb.from('raw_imports').insert(rawRows.slice(i, i + CHUNK)), 'save raw rows');
    must(await this.sb.from('import_batches').update({ imported_count: imported.length, duplicate_count: duplicates, error_count: invalid }).eq('id', batch.id), 'update batch');
    return { imported, duplicates, invalid };
  }

  addTrades(ts: Omit<Trade, 'id'>[]) {
    return this.insertTrades(ts, () => `manual:${crypto.randomUUID()}`);
  }

  async updateTrade(id: string, patch: Partial<Trade>) {
    const row = patchToRow(patch);
    const res = must(await this.sb.from('trades').update(row).eq('id', id).select(TRADE_SELECT).single(), 'update trade');
    return rowToTrade(res);
  }

  async deleteTrade(id: string) {
    must(await this.sb.from('trades').delete().eq('id', id), 'delete trade');
  }

  async savePlan(plan: TradingPlan, weights: Weights): Promise<PlanChange | null> {
    const current = must(await this.sb.from('trading_plans').select('plan').maybeSingle(), 'load plan') as any;
    const changed = JSON.stringify(current?.plan ?? null) !== JSON.stringify(plan);
    must(await this.sb.from('trading_plans').upsert({ user_id: this.userId, plan, discipline_weights: weights }), 'save plan');
    if (!changed) return null;
    // the audit row is written by a database trigger; read it back
    const row = must(await this.sb.from('plan_changes').select('*').order('changed_at', { ascending: false }).limit(1).maybeSingle(), 'load audit') as any;
    return row ? toChange(row) : null;
  }

  async saveFeedback(fb: AlertFeedback) {
    must(await this.sb.from('alert_feedback').upsert({
      user_id: this.userId, alert_id: fb.alertId, status: fb.status, correction: fb.correction ?? null, updated_at: new Date().toISOString(),
    }), 'save feedback');
  }

  async removeFeedback(alertId: string) {
    must(await this.sb.from('alert_feedback').delete().eq('alert_id', alertId), 'restore alert');
  }

  async saveReview(r: Omit<SavedReview, 'createdAt'>, reviewJson: unknown): Promise<SavedReview> {
    const row = must(await this.sb.from('session_reviews').upsert(
      { user_id: this.userId, day: r.day, review: reviewJson, reflection: r.reflection, next_goal: r.nextGoal },
      { onConflict: 'user_id,day' },
    ).select('created_at').single(), 'save review') as any;
    return { ...r, createdAt: row.created_at };
  }

  async addProtectionEvent(e: Omit<ProtectionEvent, 'id' | 'createdAt'>) {
    const row = must(await this.sb.from('protection_events').insert({
      user_id: this.userId, kind: e.kind, reasons: e.reasons, followup: e.followup ?? null, until: e.until ?? null,
    }).select('*').single(), 'record protection event');
    return toProtection(row);
  }

  async addCheckIn(c: Omit<CheckIn, 'id' | 'createdAt'>) {
    const row = must(await this.sb.from('check_ins').insert({
      user_id: this.userId, kind: c.kind, trade_id: c.tradeId ?? null, emotion: c.emotion ?? null, answers: c.answers,
    }).select('*').single(), 'save check-in') as any;
    return { id: row.id, kind: row.kind, tradeId: row.trade_id, emotion: row.emotion, answers: row.answers, createdAt: row.created_at } as CheckIn;
  }

  async grantCoach(coachId: string): Promise<CoachGrant> {
    if (!/^[0-9a-f-]{36}$/i.test(coachId)) throw new Error('A coach ID looks like 123e4567-e89b-12d3-a456-426614174000.');
    const row = must(await this.sb.from('coach_grants').upsert(
      { owner_id: this.userId, coach_id: coachId, revoked_at: null, granted_at: new Date().toISOString() },
      { onConflict: 'owner_id,coach_id' },
    ).select('*').single(), 'grant coach access');
    return toGrant(row);
  }

  async revokeCoach(id: string) {
    must(await this.sb.from('coach_grants').update({ revoked_at: new Date().toISOString() }).eq('id', id), 'revoke coach access');
  }

  async saveNotebookEntry(e: Omit<NotebookEntry, 'id' | 'createdAt'> & { id?: string }): Promise<NotebookEntry> {
    const row = {
      user_id: this.userId, account: e.account, instrument: e.instrument, direction: e.direction, open_time: e.openTime,
      entry: e.entry, size: e.size, stop_loss: e.stopLoss ?? null, target: e.target ?? null, planned_risk: e.plannedRisk ?? null,
      strategy: e.strategy ?? null, setup: e.setup ?? null, thesis: e.thesis ?? null, emotion: e.emotion ?? null,
      followed_plan: e.followedPlan ?? null, tags: e.tags, status: e.status, trade_id: e.tradeId ?? null, close_note: e.closeNote ?? null,
    };
    const q = e.id
      ? this.sb.from('notebook_entries').update(row).eq('id', e.id)
      : this.sb.from('notebook_entries').insert(row);
    return rowToNotebook(must(await q.select('*').single(), 'save notebook entry'));
  }

  async deleteNotebookEntry(id: string) {
    must(await this.sb.from('notebook_entries').delete().eq('id', id), 'delete notebook entry');
  }

  async exportData() {
    return must(await this.sb.rpc('export_my_data'), 'export');
  }

  async deleteAccount() {
    must(await this.sb.rpc('delete_my_account'), 'delete account');
    await this.sb.auth.signOut();
  }
}

const toProtection = (r: any): ProtectionEvent => ({ id: r.id, kind: r.kind, reasons: r.reasons ?? [], followup: r.followup, until: r.until, createdAt: r.created_at });
const toChange = (r: any): PlanChange => ({ id: String(r.id), before: r.before, after: r.after, changedAt: r.changed_at });
const toGrant = (r: any): CoachGrant => ({ id: r.id, coachId: r.coach_id, grantedAt: r.granted_at, revokedAt: r.revoked_at });

function rowToNotebook(r: any): NotebookEntry {
  return {
    id: r.id, account: r.account, instrument: r.instrument, direction: r.direction, openTime: r.open_time,
    entry: Number(r.entry), size: Number(r.size),
    stopLoss: r.stop_loss === null ? null : Number(r.stop_loss), target: r.target === null ? null : Number(r.target),
    plannedRisk: r.planned_risk === null ? null : Number(r.planned_risk),
    strategy: r.strategy, setup: r.setup, thesis: r.thesis, emotion: r.emotion, followedPlan: r.followed_plan,
    tags: r.tags ?? [], status: r.status, tradeId: r.trade_id, closeNote: r.close_note, createdAt: r.created_at,
  };
}
