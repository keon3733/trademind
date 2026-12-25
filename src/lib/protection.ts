import type { Trade, TradingPlan } from './types';
import { dayKey, sessionOf } from './sessions';

/**
 * Session protection. Applies ONLY inside the TradeMind interface (pre-trade checkpoint
 * and journal entry). It cannot stop orders placed at a broker.
 */

export interface ProtectionState {
  lockedUntil?: string | null; // voluntary lock or cooldown end (ISO)
}

export interface ProtectionCheck {
  status: 'ok' | 'warn' | 'blocked';
  reasons: string[];
  cooldownUntil?: string;
}

export function checkProtection(
  trades: Trade[],
  plan: TradingPlan,
  now: Date,
  state: ProtectionState = {},
  proposed?: { plannedRisk?: number; session?: string },
): ProtectionCheck {
  const reasons: string[] = [];
  let status: ProtectionCheck['status'] = 'ok';
  const bump = (s: 'warn' | 'blocked') => { if (status !== 'blocked') status = s; if (s === 'blocked') status = 'blocked'; };
  const today = now.toISOString().slice(0, 10);
  const todays = trades.filter((t) => dayKey(t.openTime) === today);
  const session = proposed?.session ?? sessionOf(now.toISOString());

  if (state.lockedUntil && new Date(state.lockedUntil) > now) {
    reasons.push(`Session locked until ${state.lockedUntil.slice(11, 16)} UTC`);
    bump('blocked');
  }
  if (todays.length >= plan.maxTradesPerDay) {
    reasons.push(`Daily trade limit reached (${todays.length}/${plan.maxTradesPerDay})`);
    bump('blocked');
  } else if (todays.length === plan.maxTradesPerDay - 1) {
    reasons.push('One trade left before your daily limit');
    bump('warn');
  }
  const inSession = todays.filter((t) => (t.session ?? sessionOf(t.openTime)) === session).length;
  if (inSession >= plan.maxTradesPerSession) {
    reasons.push(`Session trade limit reached (${inSession}/${plan.maxTradesPerSession} in ${session})`);
    bump('blocked');
  }
  const loss = -todays.filter((t) => dayKey(t.closeTime) === today).reduce((s, t) => s + t.netPnl, 0);
  if (loss >= plan.maxDailyLoss) {
    reasons.push(`Daily loss limit reached (${Math.round(loss)} of ${plan.maxDailyLoss})`);
    bump('blocked');
  } else if (loss >= plan.maxDailyLoss * 0.7) {
    reasons.push(`Daily loss at ${Math.round((loss / plan.maxDailyLoss) * 100)}% of limit`);
    bump('warn');
  }
  if (!plan.allowedSessions.includes(session)) {
    reasons.push(`${session} is outside your planned sessions`);
    bump('warn');
  }
  const maxRisk = (plan.startingBalance * plan.maxRiskPerTradePct) / 100;
  if (proposed?.plannedRisk && proposed.plannedRisk > maxRisk) {
    reasons.push(`Planned risk ${proposed.plannedRisk} exceeds your per-trade maximum of ${maxRisk}`);
    bump('warn');
  }

  // Cooldown after N consecutive losses
  const closed = [...trades].sort((a, b) => a.closeTime.localeCompare(b.closeTime));
  let streak = 0;
  for (let i = closed.length - 1; i >= 0 && closed[i].netPnl < 0; i--) streak++;
  let cooldownUntil: string | undefined;
  if (streak >= plan.cooldownAfterConsecutiveLosses && closed.length) {
    const end = new Date(new Date(closed[closed.length - 1].closeTime).getTime() + plan.cooldownMinutes * 60000);
    if (end > now) {
      cooldownUntil = end.toISOString();
      reasons.push(`Cooldown after ${streak} losses in a row — until ${cooldownUntil.slice(11, 16)} UTC`);
      bump('blocked');
    }
  }
  return { status, reasons, cooldownUntil };
}

export function dailyRiskUsage(trades: Trade[], plan: TradingPlan, now: Date) {
  const today = now.toISOString().slice(0, 10);
  const loss = -trades.filter((t) => dayKey(t.closeTime) === today).reduce((s, t) => s + t.netPnl, 0);
  const used = Math.max(0, loss);
  return { used, limit: plan.maxDailyLoss, pct: plan.maxDailyLoss ? Math.min(100, (used / plan.maxDailyLoss) * 100) : 0 };
}
