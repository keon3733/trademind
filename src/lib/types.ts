export type Direction = 'buy' | 'sell';
export type DataSource = 'import' | 'manual';
export type Confidence = 'low' | 'medium' | 'high';

/** Where a piece of information came from — shown in the UI so users can tell them apart. */
export type Provenance = 'imported' | 'self_reported' | 'inferred';

export interface Trade {
  id: string;
  account: string;
  instrument: string; // normalized, e.g. EURUSD
  direction: Direction;
  openTime: string; // ISO 8601 UTC
  closeTime: string; // ISO 8601 UTC
  entry: number;
  exit: number;
  size: number; // lots / contracts
  grossPnl: number;
  /** Total costs as a positive number: commission + fees + (negative) swap. */
  fees: number;
  netPnl: number;
  stopLoss?: number | null; // initial stop
  finalStopLoss?: number | null; // stop at close; null with stopRemoved = removed
  stopRemoved?: boolean;
  target?: number | null;
  plannedRisk?: number | null; // monetary
  plannedRR?: number | null;
  strategy?: string | null;
  setup?: string | null;
  session?: string | null;
  followedPlan?: boolean | null; // null = not answered
  emotion?: string | null; // self-reported only
  tags: string[];
  notes?: string | null;
  screenshotRef?: string | null;
  source: DataSource;
  /** true only for rows that came straight from a broker/platform file. */
  verified: boolean;
  externalId?: string | null;
  positionId?: string | null; // groups partial closes
}

export interface TradingPlan {
  startingBalance: number;
  maxTradesPerDay: number;
  maxTradesPerSession: number;
  maxDailyLoss: number; // money
  maxRiskPerTradePct: number; // % of equity
  maxOpenRiskPct: number;
  allowedSessions: string[];
  cooldownMinutes: number;
  cooldownAfterConsecutiveLosses: number;
  revengeWindowMin: number;
  oversizeFactor: number;
  maxStrategiesPerWeek: number;
  maxCorrelatedPositions: number;
  checklist: string[];
}

export const DEFAULT_PLAN: TradingPlan = {
  startingBalance: 10000,
  maxTradesPerDay: 5,
  maxTradesPerSession: 3,
  maxDailyLoss: 300,
  maxRiskPerTradePct: 1,
  maxOpenRiskPct: 3,
  allowedSessions: ['London', 'New York'],
  cooldownMinutes: 30,
  cooldownAfterConsecutiveLosses: 2,
  revengeWindowMin: 15,
  oversizeFactor: 1.5,
  maxStrategiesPerWeek: 3,
  maxCorrelatedPositions: 3,
  checklist: [
    'Is this a valid setup?',
    'What is the entry trigger?',
    'Where is the stop-loss?',
    'What is the planned target?',
    'What percentage of equity is at risk?',
    'Am I chasing price?',
    'Am I trying to recover a loss?',
    'Does this trade follow my plan?',
    'Have I reached my daily limits?',
  ],
};

export interface Alert {
  id: string; // stable: rule + window, so feedback survives recomputation
  rule: string;
  title: string;
  evidence: string[];
  confidence: Confidence;
  windowStart: string;
  windowEnd: string;
  action: string;
  provenance: Provenance;
  tradeIds: string[];
}

export type AlertFeedbackStatus = 'confirmed' | 'dismissed' | 'corrected';
export interface AlertFeedback {
  alertId: string;
  status: AlertFeedbackStatus;
  correction?: string;
}

/** A trade written down before or while it is open. Closing it creates a normal Trade; the engines only ever see closed trades. */
export interface NotebookEntry {
  id: string;
  account: string;
  instrument: string;
  direction: Direction;
  openTime: string; // ISO 8601 UTC
  entry: number;
  size: number;
  stopLoss?: number | null;
  target?: number | null;
  plannedRisk?: number | null;
  strategy?: string | null;
  setup?: string | null;
  thesis?: string | null; // why you are taking it, written before the result is known
  emotion?: string | null; // self-reported only
  followedPlan?: boolean | null; // planned-to-follow at entry
  tags: string[];
  status: 'open' | 'closed' | 'cancelled';
  tradeId?: string | null; // the Trade created when this entry was closed
  closeNote?: string | null;
  createdAt: string;
}
