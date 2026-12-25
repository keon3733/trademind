import type { Alert, Trade, TradingPlan } from './types';
import { BEHAVIORS, BEHAVIOR_BY_KEY, type Behavior } from './knowledge';
import { computeMetrics, mergePartials, sampleStrength, type SampleStrength } from './metrics';
import { dayKey } from './sessions';

/**
 * The Trading Doctor. Deterministic and explainable — no AI, no prediction.
 *
 * Each of the 15 behaviors gets a 0–100 "likelihood" score. It is an EVIDENCE-STRENGTH INDEX, not a calibrated
 * statistical probability: it says how strongly your records and answers point to a behavior, never how likely you
 * are to make or lose money.
 *
 *   detected   = 100 × (1 − exp(−points / scale)) × min(1, trades / 20)
 *   points     = Σ alert weights (low 1, medium 2, high 3); alerts older than 30 days (vs your latest trade) count half
 *   scale      = 5 for event-style rules (many possible alerts), 1.5 for single aggregate findings
 *   selfReport = never 0 / sometimes 35 / often 65 / always 85
 *   score      = 100 × (1 − (1 − detected/100) × (1 − 0.6 × selfReport/100))
 *
 * Bands: ≥70 Likely · 40–69 Possible · 15–39 Mild signals · <15 Not detected.
 */

export type Answer = 0 | 1 | 2 | 3; // never, sometimes, often, always
export type Answers = Partial<Record<string, Answer>>;
export const ANSWER_LABELS = ['Never', 'Sometimes', 'Often', 'Always'] as const;
const SELF_PCT = [0, 35, 65, 85];

export type Band = 'likely' | 'possible' | 'mild' | 'none';
export const BAND_LABEL: Record<Band, string> = { likely: 'Likely', possible: 'Possible', mild: 'Mild signals', none: 'Not detected' };
export const bandOf = (score: number): Band => (score >= 70 ? 'likely' : score >= 40 ? 'possible' : score >= 15 ? 'mild' : 'none');

const WEIGHT = { low: 1, medium: 2, high: 3 } as const;
const DAY = 86_400_000;

export interface Condition {
  behavior: Behavior;
  detected: number; // 0–100 from records
  selfReport: number | null; // 0–85, null = not asked
  score: number; // 0–100 combined
  band: Band;
  alertCount: number;
  evidence: string[]; // up to 3 lines from the strongest alerts
  source: 'records' | 'self-report' | 'both' | 'none';
}

export function scoreConditions(trades: Trade[], alerts: Alert[], answers: Answers): Condition[] {
  const n = trades.length;
  const latest = trades.reduce((m, t) => Math.max(m, new Date(t.closeTime).getTime()), 0);
  const sampleFactor = Math.min(1, n / 20);
  return BEHAVIORS.map((b) => {
    const mine = alerts.filter((a) => a.rule === b.key);
    const points = mine.reduce((s, a) => {
      const age = latest ? (latest - new Date(a.windowEnd).getTime()) / DAY : 0;
      return s + WEIGHT[a.confidence] * (age > 30 ? 0.5 : 1);
    }, 0);
    const scale = b.aggregate ? 1.5 : 5;
    const detected = Math.round(100 * (1 - Math.exp(-points / scale)) * sampleFactor);
    const ans = answers[b.key];
    const selfReport = ans === undefined ? null : SELF_PCT[ans];
    const s = selfReport ?? 0;
    const score = Math.round(100 * (1 - (1 - detected / 100) * (1 - (0.6 * s) / 100)));
    const strongest = [...mine].sort((a, c) => WEIGHT[c.confidence] - WEIGHT[a.confidence]);
    const evidence = strongest.slice(0, 2).flatMap((a) => a.evidence.slice(0, 2)).slice(0, 3);
    const source: Condition['source'] = detected > 0 && selfReport ? 'both' : detected > 0 ? 'records' : selfReport ? 'self-report' : 'none';
    return { behavior: b, detected, selfReport, score, band: bandOf(score), alertCount: mine.length, evidence, source };
  }).sort((a, c) => c.score - a.score);
}

export type VitalStatus = 'good' | 'watch' | 'concern' | 'unknown';
export interface Vital { key: string; label: string; value: string; status: VitalStatus; reference: string; note: string }

const r1 = (n: number) => Math.round(n * 10) / 10;

export function computeVitals(input: Trade[], plan: TradingPlan): Vital[] {
  const trades = mergePartials(input);
  const n = trades.length;
  const m = computeMetrics(trades, { startingBalance: plan.startingBalance });
  const enough = n >= 30;
  const v: Vital[] = [];
  const unknown = (key: string, label: string, reference: string, note: string): Vital => ({ key, label, value: '—', status: 'unknown', reference, note });

  if (m.winRate === null || m.avgWin === null || m.avgLoss === null || m.avgLoss === 0) {
    v.push(unknown('edge', 'Win rate vs break-even', 'Win rate should exceed the break-even rate', 'Needs both winning and losing trades.'));
  } else {
    const breakEven = m.avgLoss / (m.avgWin + m.avgLoss);
    const gap = (m.winRate - breakEven) * 100;
    v.push({
      key: 'edge', label: 'Win rate vs break-even',
      value: `${r1(m.winRate * 100)}% vs ${r1(breakEven * 100)}%`,
      status: n < 10 ? 'unknown' : gap > 5 ? 'good' : gap >= -5 ? 'watch' : 'concern',
      reference: 'Break-even win rate = average loss ÷ (average win + average loss)',
      note: gap >= 0 ? `You win ${r1(gap)} points more often than you need to break even.` : `You win ${r1(-gap)} points less often than you need to break even.`,
    });
    v.push({
      key: 'payoff', label: 'Payoff ratio (avg win ÷ avg loss)',
      value: (m.avgWin / m.avgLoss).toFixed(2),
      status: n < 10 ? 'unknown' : m.avgWin / m.avgLoss >= 1.5 ? 'good' : m.avgWin / m.avgLoss >= 1 ? 'watch' : 'watch',
      reference: 'Rule of thumb: about 1.5 or more for trend/swing styles; scalpers can be lower with a higher win rate',
      note: 'Read this together with your win rate, not alone.',
    });
  }

  v.push(m.expectancy === null
    ? unknown('expectancy', 'Expectancy per trade', 'Above zero after costs', 'No trades yet.')
    : {
      key: 'expectancy', label: 'Expectancy per trade', value: `${m.expectancy >= 0 ? '+' : '−'}${Math.abs(m.expectancy).toFixed(2)}`,
      status: n < 10 ? 'unknown' : m.expectancy > 0 ? (enough ? 'good' : 'watch') : (enough ? 'concern' : 'watch'),
      reference: 'Average net result per trade; should be above zero over a large sample',
      note: enough ? 'Based on a reasonable sample.' : `Only ${n} trades — treat as tentative (30+ is a better base).`,
    });

  if (plan.startingBalance > 0 && n > 0) {
    v.push({
      key: 'drawdown', label: 'Maximum drawdown', value: `${r1(m.maxDrawdownPct)}%`,
      status: m.maxDrawdownPct < 10 ? 'good' : m.maxDrawdownPct < 20 ? 'watch' : 'concern',
      reference: 'Rule of thumb: under 10% is comfortable; over 20% is hard to recover from (needs +25%)',
      note: 'Measured on the starting balance in your plan.',
    });
  } else v.push(unknown('drawdown', 'Maximum drawdown', 'Rule of thumb: under 10–20%', 'Set a starting balance in your plan to measure this.'));

  const withRisk = trades.filter((t) => t.plannedRisk && t.plannedRisk > 0);
  if (plan.startingBalance > 0 && withRisk.length >= Math.max(5, n / 2)) {
    const avg = (withRisk.reduce((s, t) => s + (t.plannedRisk as number), 0) / withRisk.length / plan.startingBalance) * 100;
    v.push({
      key: 'risk', label: 'Average planned risk per trade', value: `${avg.toFixed(2)}%`,
      status: avg <= 2 ? 'good' : avg <= 3 ? 'watch' : 'concern',
      reference: 'Common rule of thumb: 1–2% of the account per trade',
      note: 'A convention, not a guarantee; smaller risk makes losing streaks survivable.',
    });
  } else v.push(unknown('risk', 'Average planned risk per trade', 'Common rule of thumb: 1–2%', 'Record planned risk on trades to measure this.'));

  const days = new Set(trades.map((t) => dayKey(t.openTime))).size;
  if (days > 0) {
    const perDay = n / days;
    v.push({
      key: 'frequency', label: 'Trades per active day', value: perDay.toFixed(1),
      status: perDay <= plan.maxTradesPerDay ? 'good' : perDay <= plan.maxTradesPerDay * 1.5 ? 'watch' : 'concern',
      reference: `Your plan limit: ${plan.maxTradesPerDay} per day`, note: `${days} active trading day${days === 1 ? '' : 's'}.`,
    });
  }

  let streak = 0, worst = 0;
  for (const t of [...trades].sort((a, b) => a.closeTime.localeCompare(b.closeTime))) {
    streak = t.netPnl < 0 ? streak + 1 : 0;
    worst = Math.max(worst, streak);
  }
  v.push({
    key: 'streak', label: 'Longest losing streak', value: String(worst),
    status: n < 10 ? 'unknown' : 'watch',
    reference: 'A 50% win-rate system will usually show a streak of about 7 in 100 trades — streaks alone are not a verdict',
    note: 'Plan your risk so this streak is survivable.',
  });
  return v;
}

export interface Prescription { key: string; label: string; score: number; steps: string[]; track: string }

export interface Diagnosis {
  n: number;
  sample: SampleStrength;
  mode: 'records' | 'self-report' | 'both' | 'none';
  health: number | null;
  healthLabel: string;
  headline: string;
  conditions: Condition[];
  vitals: Vital[];
  prescriptions: Prescription[];
  plan: string[];
  caveats: string[];
}

export function healthLabel(h: number | null): string {
  if (h === null) return 'Not enough information';
  return h >= 80 ? 'Healthy habits' : h >= 60 ? 'Needs attention' : h >= 40 ? 'At risk' : 'Needs urgent attention';
}

export function diagnose(input: Trade[], alerts: Alert[], plan: TradingPlan, answers: Answers = {}): Diagnosis {
  const trades = mergePartials(input);
  const n = trades.length;
  const answered = Object.keys(answers).length;
  const conditions = scoreConditions(trades, alerts, answers);
  const vitals = n > 0 ? computeVitals(trades, plan) : [];
  const mode = n > 0 && answered > 0 ? 'both' : n > 0 ? 'records' : answered > 0 ? 'self-report' : 'none';

  let health: number | null = null;
  if (mode !== 'none' && (n >= 10 || answered > 0)) {
    const top5 = conditions.slice(0, 5).reduce((s, c) => s + c.score, 0) / 5;
    let penalty = 0;
    const vit = (k: string) => vitals.find((x) => x.key === k);
    if (vit('expectancy')?.status === 'concern') penalty += 10;
    if (vit('edge')?.status === 'concern') penalty += 5;
    if (vit('drawdown')?.status === 'concern') penalty += 10;
    else if (vit('drawdown')?.status === 'watch') penalty += 4;
    if (vit('risk')?.status === 'concern') penalty += 8;
    health = Math.max(0, Math.min(100, Math.round(100 - 0.6 * top5 - penalty)));
  }

  const flagged = conditions.filter((c) => c.score >= 15);
  const top = flagged.slice(0, 3);
  const prescriptions: Prescription[] = top.map((c) => ({ key: c.behavior.key, label: c.behavior.label, score: c.score, steps: [...c.behavior.prescriptions], track: c.behavior.track }));

  const headline = mode === 'none'
    ? 'Add your trades or answer the questionnaire to get a diagnosis.'
    : top.length === 0
      ? 'No strong behavioral signals in what you gave me. Keep logging — more trades make this more reliable.'
      : `Strongest signal: ${top[0].behavior.label.toLowerCase()} (${top[0].score}/100, ${BAND_LABEL[top[0].band].toLowerCase()})${top[1] ? `, then ${top[1].behavior.label.toLowerCase()}` : ''}.`;

  const plan7: string[] = [];
  top.slice(0, 3).forEach((c, i) => plan7.push(`${i === 0 ? 'Start here' : 'Next'} — ${c.behavior.label}: ${c.behavior.prescriptions[0]}`));
  if (conditions.find((c) => c.behavior.key === 'missing_journal' && c.score < 15) === undefined || n === 0) plan7.push('Journal every trade right after it closes (setup, plan followed, one-line note).');
  plan7.push(`Write your daily limits into the plan (max trades ${plan.maxTradesPerDay}, max loss ${plan.maxDailyLoss}) and stop when you reach them.`);
  plan7.push('Re-run the Doctor after your next 30 trades to see whether the scores moved.');

  const caveats: string[] = [];
  if (n > 0 && sampleStrength(n) === 'insufficient') caveats.push(`Only ${n} trades — too few to draw conclusions. Scores are scaled down for small samples.`);
  else if (n > 0 && sampleStrength(n) === 'low') caveats.push(`${n} trades — treat results as tentative.`);
  if (mode === 'self-report') caveats.push('This is based only on your answers. Add trade records for a stronger picture.');
  if (answers.fomo === undefined && n > 0) caveats.push('FOMO cannot be seen in a trade file; answer the questionnaire to include it.');
  caveats.push('Scores show how strongly your records and answers point to a behavior. They are not probabilities of profit or loss, and this is not financial advice.');

  return { n, sample: sampleStrength(n), mode, health, healthLabel: healthLabel(health), headline, conditions, vitals, prescriptions, plan: plan7, caveats };
}

export const behaviorLabel = (key: string) => BEHAVIOR_BY_KEY[key]?.label ?? key;
