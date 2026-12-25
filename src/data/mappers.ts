import type { Trade, TradingPlan } from '../lib/types';
import { DEFAULT_PLAN } from '../lib/types';

/** DB row (snake_case, numerics may arrive as strings) -> Trade */
export function rowToTrade(r: any): Trade {
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return {
    id: r.id,
    account: r.accounts?.name ?? r.account ?? 'Default',
    instrument: r.instrument,
    direction: r.direction,
    openTime: new Date(r.open_time).toISOString(),
    closeTime: new Date(r.close_time).toISOString(),
    entry: Number(r.entry),
    exit: Number(r.exit),
    size: Number(r.size),
    grossPnl: Number(r.gross_pnl),
    fees: Number(r.fees),
    netPnl: Number(r.net_pnl),
    stopLoss: num(r.stop_loss),
    finalStopLoss: num(r.final_stop_loss),
    stopRemoved: !!r.stop_removed,
    target: num(r.target),
    plannedRisk: num(r.planned_risk),
    plannedRR: num(r.planned_rr),
    strategy: r.strategy ?? null,
    setup: r.setup ?? null,
    session: r.session ?? null,
    followedPlan: r.followed_plan ?? null,
    emotion: r.emotion ?? null,
    tags: r.tags ?? [],
    notes: r.notes ?? null,
    screenshotRef: r.screenshot_ref ?? null,
    source: r.source,
    verified: !!r.verified,
    externalId: r.external_id ?? null,
    positionId: r.position_id ?? null,
  };
}

/** Trade -> DB row. Verified can only be true for imports (also enforced by a CHECK constraint). */
export function tradeToRow(
  t: Omit<Trade, 'id'>,
  ctx: { userId: string; accountId: string; dedupeKey: string; batchId?: string | null },
) {
  return {
    user_id: ctx.userId,
    account_id: ctx.accountId,
    instrument: t.instrument,
    direction: t.direction,
    open_time: t.openTime,
    close_time: t.closeTime,
    entry: t.entry,
    exit: t.exit,
    size: t.size,
    gross_pnl: t.grossPnl,
    fees: t.fees,
    net_pnl: t.netPnl,
    stop_loss: t.stopLoss ?? null,
    final_stop_loss: t.finalStopLoss ?? null,
    stop_removed: !!t.stopRemoved,
    target: t.target ?? null,
    planned_risk: t.plannedRisk ?? null,
    planned_rr: t.plannedRR ?? null,
    strategy: t.strategy ?? null,
    setup: t.setup ?? null,
    session: t.session ?? null,
    followed_plan: t.followedPlan ?? null,
    emotion: t.emotion ?? null,
    tags: t.tags,
    notes: t.notes ?? null,
    screenshot_ref: t.screenshotRef ?? null,
    source: t.source,
    verified: t.source === 'import' && t.verified,
    external_id: t.externalId ?? null,
    position_id: t.positionId ?? null,
    dedupe_key: ctx.dedupeKey,
    batch_id: ctx.batchId ?? null,
  };
}

const PATCH_MAP: Record<string, string> = {
  instrument: 'instrument', direction: 'direction', openTime: 'open_time', closeTime: 'close_time',
  entry: 'entry', exit: 'exit', size: 'size', grossPnl: 'gross_pnl', fees: 'fees', netPnl: 'net_pnl',
  stopLoss: 'stop_loss', finalStopLoss: 'final_stop_loss', stopRemoved: 'stop_removed', target: 'target',
  plannedRisk: 'planned_risk', plannedRR: 'planned_rr', strategy: 'strategy', setup: 'setup', session: 'session',
  followedPlan: 'followed_plan', emotion: 'emotion', tags: 'tags', notes: 'notes', screenshotRef: 'screenshot_ref',
};

/** Only whitelisted, user-editable columns can be patched (never user_id, source, verified, dedupe_key). */
export function patchToRow(patch: Partial<Trade>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) if (PATCH_MAP[k]) out[PATCH_MAP[k]] = v === undefined ? null : v;
  return out;
}

export function mergePlan(stored: Partial<TradingPlan> | null | undefined): TradingPlan {
  return { ...DEFAULT_PLAN, ...(stored ?? {}) };
}
