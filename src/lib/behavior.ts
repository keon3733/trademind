import type { Alert, AlertFeedback, Confidence, Trade, TradingPlan } from './types';
import { dayKey, sessionOf } from './sessions';
import { rMultiple } from './metrics';

/**
 * Explainable, deterministic behavioral rules. Every alert carries its evidence,
 * a confidence level, the time window, a corrective action, and a provenance tag.
 * Alerts are possibilities, not diagnoses: emotional states are never inferred from
 * P&L alone — they only appear when the trader self-reported them.
 */

const byOpen = (a: Trade, b: Trade) => a.openTime.localeCompare(b.openTime);
const minutes = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 60000;
const sessionName = (t: Trade) => t.session ?? sessionOf(t.openTime);
const fmt = (n: number) => (Math.round(n * 100) / 100).toString();

function mk(
  rule: string,
  windowKey: string,
  p: Omit<Alert, 'id' | 'rule' | 'provenance'> & { provenance?: Alert['provenance'] },
): Alert {
  return { id: `${rule}:${windowKey}`, rule, provenance: 'inferred', ...p };
}

export function detectAlerts(input: Trade[], plan: TradingPlan): Alert[] {
  const trades = [...input].sort(byOpen);
  const alerts: Alert[] = [];
  const days = new Map<string, Trade[]>();
  for (const t of trades) (days.get(dayKey(t.openTime)) ?? days.set(dayKey(t.openTime), []).get(dayKey(t.openTime))!).push(t);

  // 1. Overtrading — trades per day above the plan limit
  for (const [day, ts] of days) {
    if (ts.length > plan.maxTradesPerDay) {
      const ratio = ts.length / plan.maxTradesPerDay;
      const confidence: Confidence = ratio >= 1.5 ? 'high' : 'medium';
      alerts.push(mk('overtrading', day, {
        title: 'Possible overtrading',
        evidence: [`${ts.length} trades on ${day}`, `Your plan limit is ${plan.maxTradesPerDay} per day`],
        confidence,
        windowStart: ts[0].openTime,
        windowEnd: ts[ts.length - 1].openTime,
        action: 'Stop after your limit and review setup criteria before the next session.',
        tradeIds: ts.map((t) => t.id),
      }));
    }
  }

  // 2. Revenge-style re-entry & 3. oversizing after a loss
  for (let i = 1; i < trades.length; i++) {
    const prev = trades[i - 1];
    const cur = trades[i];
    if (prev.netPnl >= 0) continue;
    const gap = minutes(prev.closeTime, cur.openTime);
    const sizeRatio = prev.size > 0 ? cur.size / prev.size : 1;
    const selfReported = cur.emotion === 'revenge' || cur.tags.includes('Revenge');
    if (gap >= 0 && gap <= plan.revengeWindowMin) {
      const evidence = [
        `Re-entered ${fmt(gap)} min after a ${fmt(prev.netPnl)} loss (window: ${plan.revengeWindowMin} min)`,
      ];
      let confidence: Confidence = 'low';
      if (sizeRatio >= plan.oversizeFactor) { evidence.push(`Size ${fmt(sizeRatio)}× the losing trade`); confidence = 'medium'; }
      if (cur.followedPlan === false) { evidence.push('Trade marked as breaking plan'); confidence = confidence === 'medium' ? 'high' : 'medium'; }
      if (selfReported) { evidence.push('You tagged this trade as revenge'); confidence = 'high'; }
      alerts.push(mk('revenge', cur.id, {
        title: 'Possible revenge-style re-entry',
        evidence,
        confidence,
        windowStart: prev.closeTime,
        windowEnd: cur.openTime,
        action: 'After a loss, wait out your cooldown and re-run the pre-trade checklist.',
        provenance: selfReported ? 'self_reported' : 'inferred',
        tradeIds: [prev.id, cur.id],
      }));
    }
    if (sizeRatio >= plan.oversizeFactor) {
      alerts.push(mk('oversize', cur.id, {
        title: 'Larger position after a loss',
        evidence: [`Size ${fmt(cur.size)} vs ${fmt(prev.size)} on the previous (losing) trade — ${fmt(sizeRatio)}×`],
        confidence: sizeRatio >= 2 ? 'high' : 'medium',
        windowStart: prev.closeTime,
        windowEnd: cur.openTime,
        action: 'Keep size tied to your fixed-risk rule, not to recent results.',
        tradeIds: [prev.id, cur.id],
      }));
    }
  }

  // FOMO / late entries — only from self-reports (cannot be inferred from P&L)
  for (const t of trades) {
    if (t.tags.includes('FOMO') || t.emotion === 'fomo') {
      alerts.push(mk('fomo', t.id, {
        title: 'FOMO / late entry (self-reported)',
        evidence: [`${t.instrument} ${t.direction} tagged FOMO by you`],
        confidence: 'high',
        windowStart: t.openTime, windowEnd: t.openTime,
        action: 'Wait for the planned trigger; missing a move is cheaper than chasing it.',
        provenance: 'self_reported',
        tradeIds: [t.id],
      }));
    }
  }

  // 4. Stop-loss widened or removed
  for (const t of trades) {
    if (t.stopLoss == null) continue;
    const removed = t.stopRemoved || (t.finalStopLoss === null && t.finalStopLoss !== undefined);
    const widened =
      t.finalStopLoss != null &&
      (t.direction === 'buy' ? t.finalStopLoss < t.stopLoss : t.finalStopLoss > t.stopLoss);
    if (removed || widened) {
      alerts.push(mk('stop_moved', t.id, {
        title: removed ? 'Stop-loss removed' : 'Stop-loss widened',
        evidence: removed
          ? [`Initial stop ${t.stopLoss}, no stop at close`]
          : [`Initial stop ${t.stopLoss}, final stop ${t.finalStopLoss}`],
        confidence: 'high',
        windowStart: t.openTime, windowEnd: t.closeTime,
        action: 'Set the stop before entry and treat it as fixed.',
        tradeIds: [t.id],
      }));
    }
  }

  // 5. Excess trading after a winning streak (3+ consecutive wins, then >3 more trades that day)
  {
    let streak = 0;
    const flagged = new Set<string>();
    trades.forEach((t, i) => {
      streak = t.netPnl > 0 ? streak + 1 : 0;
      if (streak >= 3) {
        const day = dayKey(t.closeTime);
        const after = trades.slice(i + 1).filter((x) => dayKey(x.openTime) === day);
        if (after.length > 3 && !flagged.has(day)) {
          flagged.add(day);
          alerts.push(mk('win_streak_overtrading', day, {
            title: 'Heavy trading after a winning streak',
            evidence: [`${streak} wins in a row, then ${after.length} more trades the same day`],
            confidence: 'medium',
            windowStart: t.closeTime, windowEnd: after[after.length - 1].openTime,
            action: 'Consider ending the session after a streak and banking the process.',
            tradeIds: after.map((x) => x.id),
          }));
        }
      }
    });
  }

  // 6. Strategy hopping — more distinct strategies than allowed in a 7-day window
  {
    const byWeek = new Map<string, Set<string>>();
    const ids = new Map<string, string[]>();
    for (const t of trades) {
      if (!t.strategy) continue;
      const d = new Date(t.openTime);
      const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)));
      const wk = monday.toISOString().slice(0, 10);
      (byWeek.get(wk) ?? byWeek.set(wk, new Set()).get(wk)!).add(t.strategy);
      (ids.get(wk) ?? ids.set(wk, []).get(wk)!).push(t.id);
    }
    for (const [wk, set] of byWeek) {
      if (set.size > plan.maxStrategiesPerWeek) {
        alerts.push(mk('strategy_hopping', wk, {
          title: 'Possible strategy hopping',
          evidence: [`${set.size} different strategies in the week of ${wk}: ${[...set].join(', ')}`, `Plan allows ${plan.maxStrategiesPerWeek}`],
          confidence: 'medium',
          windowStart: wk, windowEnd: wk,
          action: 'Stick with one or two strategies long enough to measure them.',
          tradeIds: ids.get(wk)!,
        }));
      }
    }
  }

  // 7. Trading outside planned sessions
  {
    const out = trades.filter((t) => !plan.allowedSessions.includes(sessionName(t)));
    for (const [day, ts] of groupDays(out)) {
      alerts.push(mk('outside_session', day, {
        title: 'Trading outside planned sessions',
        evidence: [`${ts.length} trade(s) in ${[...new Set(ts.map(sessionName))].join(', ')}; plan: ${plan.allowedSessions.join(', ')}`],
        confidence: ts.length >= 2 ? 'high' : 'medium',
        windowStart: ts[0].openTime, windowEnd: ts[ts.length - 1].openTime,
        action: 'Only trade inside your planned sessions, or update the plan deliberately.',
        tradeIds: ts.map((t) => t.id),
      }));
    }
  }

  // 8. Repeated rule violations (3+ of the last 10 trades with a recorded answer)
  {
    const known = trades.filter((t) => t.followedPlan !== null && t.followedPlan !== undefined);
    const last = known.slice(-10);
    const broken = last.filter((t) => t.followedPlan === false);
    if (broken.length >= 3) {
      alerts.push(mk('repeated_violations', last[last.length - 1].id, {
        title: 'Repeated rule violations',
        evidence: [`${broken.length} of your last ${last.length} recorded trades broke your plan`],
        confidence: last.length >= 8 ? 'high' : 'medium',
        windowStart: last[0].openTime, windowEnd: last[last.length - 1].closeTime,
        action: 'Reduce size or pause until you can follow the plan on consecutive trades.',
        provenance: 'self_reported',
        tradeIds: broken.map((t) => t.id),
      }));
    }
  }

  // 9. Cutting winners early (needs planned R:R)
  {
    const early = trades.filter((t) => {
      const r = rMultiple(t);
      return t.netPnl > 0 && t.plannedRR && r !== null && r < t.plannedRR * 0.5;
    });
    if (early.length >= 3) {
      alerts.push(mk('cut_winners', early[early.length - 1].id, {
        title: 'Possibly cutting winners short',
        evidence: [`${early.length} winning trades closed at under half of the planned R:R`],
        confidence: early.length >= 5 ? 'high' : 'medium',
        windowStart: early[0].openTime, windowEnd: early[early.length - 1].closeTime,
        action: 'Review whether exits followed the plan or were discretionary.',
        tradeIds: early.map((t) => t.id),
      }));
    }
  }

  // 10. Holding losers beyond plan (loss larger than 1.25R)
  {
    const big = trades.filter((t) => {
      const r = rMultiple(t);
      return r !== null && r < -1.25;
    });
    if (big.length >= 2) {
      alerts.push(mk('held_losers', big[big.length - 1].id, {
        title: 'Losses larger than planned risk',
        evidence: [`${big.length} trades lost more than 1.25R`, ...big.slice(-3).map((t) => `${t.instrument}: ${fmt(rMultiple(t)!)}R`)],
        confidence: big.length >= 4 ? 'high' : 'medium',
        windowStart: big[0].openTime, windowEnd: big[big.length - 1].closeTime,
        action: 'Use hard stops and exit at the planned invalidation level.',
        tradeIds: big.map((t) => t.id),
      }));
    }
  }

  // 11. Correlated exposure — many simultaneously open positions leaning the same way on one currency
  {
    for (const t of trades) {
      const open = trades.filter((o) => o.openTime <= t.openTime && o.closeTime > t.openTime);
      const exposure = new Map<string, Trade[]>();
      for (const o of open) {
        for (const [ccy, sign] of currencyLegs(o)) {
          const k = `${ccy}:${sign}`;
          (exposure.get(k) ?? exposure.set(k, []).get(k)!).push(o);
        }
      }
      for (const [k, ts] of exposure) {
        if (ts.length >= plan.maxCorrelatedPositions) {
          const [ccy, sign] = k.split(':');
          alerts.push(mk('correlated_exposure', `${dayKey(t.openTime)}:${k}`, {
            title: 'Correlated exposure',
            evidence: [`${ts.length} open positions are ${sign === '1' ? 'long' : 'short'} ${ccy}: ${ts.map((x) => x.instrument).join(', ')}`],
            confidence: 'medium',
            windowStart: t.openTime, windowEnd: t.openTime,
            action: 'Treat correlated positions as one bet and size them together.',
            tradeIds: ts.map((x) => x.id),
          }));
        }
      }
    }
  }

  // 12. Missing or incomplete journaling
  {
    const recent = trades.slice(-20);
    if (recent.length >= 5) {
      const incomplete = recent.filter((t) => !isJournaled(t));
      if (incomplete.length / recent.length > 0.3) {
        alerts.push(mk('missing_journal', recent[recent.length - 1].id, {
          title: 'Incomplete journaling',
          evidence: [`${incomplete.length} of your last ${recent.length} trades are missing strategy, plan check or notes`],
          confidence: 'high',
          windowStart: recent[0].openTime, windowEnd: recent[recent.length - 1].closeTime,
          action: 'Spend two minutes tagging each trade right after it closes.',
          provenance: 'imported',
          tradeIds: incomplete.map((t) => t.id),
        }));
      }
    }
  }

  // 13. Averaging down — adding to a position that is already losing (same instrument + direction,
  // overlapping in time, new entry worse than the earlier one)
  {
    const adds = new Map<string, Trade[]>(); // keyed by the first (anchor) trade id
    for (const t of trades) {
      const anchor = trades.find((o) =>
        o.id !== t.id && o.instrument === t.instrument && o.direction === t.direction &&
        o.openTime < t.openTime && o.closeTime > t.openTime &&
        (t.direction === 'buy' ? t.entry < o.entry : t.entry > o.entry));
      if (anchor) (adds.get(anchor.id) ?? adds.set(anchor.id, []).get(anchor.id)!).push(t);
    }
    for (const [anchorId, ts] of adds) {
      const anchor = trades.find((o) => o.id === anchorId)!;
      const escalating = ts.some((t) => t.size > anchor.size);
      const confidence: Confidence = ts.length >= 2 || escalating ? 'high' : 'medium';
      const evidence = [
        `${ts.length} add${ts.length > 1 ? 's' : ''} to a ${anchor.direction} ${anchor.instrument} position at a worse price than the first entry (${fmt(anchor.entry)})`,
      ];
      if (escalating) evidence.push('At least one add was larger than the original position');
      alerts.push(mk('averaging_down', anchorId, {
        title: 'Possible averaging down',
        evidence,
        confidence,
        windowStart: anchor.openTime,
        windowEnd: ts[ts.length - 1].openTime,
        action: 'Treat a losing position as invalid at your stop. Add only to winners, and only if your plan says so.',
        tradeIds: [anchorId, ...ts.map((t) => t.id)],
      }));
    }
  }

  // 14. Inverted risk-reward — "small wins, big losses". Needs a real sample; compares the average
  // loss to the average win and the break-even win rate to the actual win rate.
  {
    if (trades.length >= 15) {
      const wins = trades.filter((t) => t.netPnl > 0);
      const losses = trades.filter((t) => t.netPnl < 0);
      if (wins.length >= 3 && losses.length >= 3) {
        const avgWin = wins.reduce((a, t) => a + t.netPnl, 0) / wins.length;
        const avgLoss = Math.abs(losses.reduce((a, t) => a + t.netPnl, 0) / losses.length);
        const winRate = wins.length / trades.length;
        const breakEven = avgLoss / (avgWin + avgLoss);
        const expectancy = trades.reduce((a, t) => a + t.netPnl, 0) / trades.length;
        if (avgLoss > 1.5 * avgWin && winRate > 0.4) {
          const confidence: Confidence = expectancy < 0 && trades.length >= 30 ? 'high' : expectancy < 0 ? 'medium' : 'low';
          alerts.push(mk('inverted_rr', `${trades.length >= 30 ? 'n30' : 'n15'}:${dayKey(trades[trades.length - 1].openTime)}`, {
            title: 'Small wins, big losses',
            evidence: [
              `Average loss ${fmt(avgLoss)} vs average win ${fmt(avgWin)} (${fmt(avgLoss / avgWin)}× larger)`,
              `You need to win ${fmt(breakEven * 100)}% of trades to break even; your win rate is ${fmt(winRate * 100)}%`,
              `Expectancy per trade: ${fmt(expectancy)}`,
            ],
            confidence,
            windowStart: trades[0].openTime,
            windowEnd: trades[trades.length - 1].closeTime,
            action: 'Cap losses at the planned stop and let winners reach at least 1.5× the risk, or accept that the win rate must be much higher.',
            tradeIds: losses.sort((a, b) => a.netPnl - b.netPnl).slice(0, 5).map((t) => t.id),
          }));
        }
      }
    }
  }

  // de-duplicate by id (correlated exposure can repeat)
  const seen = new Set<string>();
  return alerts.filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true)));
}

export const isJournaled = (t: Trade) =>
  !!(t.strategy || t.setup) && t.followedPlan !== null && t.followedPlan !== undefined;

function groupDays(ts: Trade[]) {
  const m = new Map<string, Trade[]>();
  for (const t of ts) (m.get(dayKey(t.openTime)) ?? m.set(dayKey(t.openTime), []).get(dayKey(t.openTime))!).push(t);
  return m;
}

/** EURUSD buy => long EUR (+1), short USD (-1). Only six-letter currency pairs. */
export function currencyLegs(t: Trade): [string, number][] {
  if (!/^[A-Z]{6}$/.test(t.instrument)) return [];
  const base = t.instrument.slice(0, 3);
  const quote = t.instrument.slice(3);
  const s = t.direction === 'buy' ? 1 : -1;
  return [[base, s], [quote, -s]];
}

/** Applies trader feedback: dismissed alerts are hidden; confirmed/corrected are annotated. */
export function applyFeedback(alerts: Alert[], feedback: AlertFeedback[]) {
  const map = new Map(feedback.map((f) => [f.alertId, f]));
  return alerts
    .map((a) => ({ alert: a, feedback: map.get(a.id) }))
    .filter((x) => x.feedback?.status !== 'dismissed');
}
