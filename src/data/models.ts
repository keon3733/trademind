import type { AlertFeedback, NotebookEntry, Trade, TradingPlan } from '../lib/types';
import type { ColumnMapping, RowResult } from '../lib/csv';
import type { ComponentKey } from '../lib/discipline';

export interface AccountInfo { id: string; name: string; currency: string; startingBalance: number }
export interface SavedReview { day: string; reflection: string; nextGoal: string; createdAt: string }
export type ProtectionKind = 'warning' | 'override' | 'lock' | 'cooldown' | 'unlock';
export interface ProtectionEvent { id: string; kind: ProtectionKind; reasons: string[]; followup?: string | null; until?: string | null; createdAt: string }
export interface CheckIn { id: string; kind: 'pre_trade' | 'pre_session' | 'emotional'; tradeId?: string | null; emotion?: string | null; answers: Record<string, unknown>; createdAt: string }
export interface PlanChange { id: string; before: Partial<TradingPlan> | null; after: Partial<TradingPlan>; changedAt: string }
export interface CoachGrant { id: string; coachId: string; grantedAt: string; revokedAt: string | null }

export type Weights = Record<ComponentKey, number>;

export interface Snapshot {
  trades: Trade[];
  accounts: AccountInfo[];
  plan: TradingPlan;
  weights: Weights;
  feedback: AlertFeedback[];
  reviews: SavedReview[];
  protection: ProtectionEvent[];
  checkIns: CheckIn[];
  planChanges: PlanChange[];
  coachGrants: CoachGrant[];
  notebook: NotebookEntry[];
}

export interface ImportArgs { filename: string; mapping: ColumnMapping; results: RowResult[] }
export interface ImportOutcome { imported: Trade[]; duplicates: number; invalid: number }

export interface Repo {
  mode: 'supabase' | 'local';
  load(): Promise<Snapshot>;
  importTrades(args: ImportArgs): Promise<ImportOutcome>;
  addTrades(ts: Omit<Trade, 'id'>[]): Promise<Trade[]>;
  updateTrade(id: string, patch: Partial<Trade>): Promise<Trade>;
  deleteTrade(id: string): Promise<void>;
  savePlan(plan: TradingPlan, weights: Weights): Promise<PlanChange | null>;
  saveFeedback(fb: AlertFeedback): Promise<void>;
  removeFeedback(alertId: string): Promise<void>;
  saveReview(r: Omit<SavedReview, 'createdAt'>, reviewJson: unknown): Promise<SavedReview>;
  addProtectionEvent(e: Omit<ProtectionEvent, 'id' | 'createdAt'>): Promise<ProtectionEvent>;
  addCheckIn(c: Omit<CheckIn, 'id' | 'createdAt'>): Promise<CheckIn>;
  grantCoach(coachId: string): Promise<CoachGrant>;
  revokeCoach(id: string): Promise<void>;
  saveNotebookEntry(e: Omit<NotebookEntry, 'id' | 'createdAt'> & { id?: string }): Promise<NotebookEntry>;
  deleteNotebookEntry(id: string): Promise<void>;
  exportData(): Promise<unknown>;
  deleteAccount(): Promise<void>;
}
