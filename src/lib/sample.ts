import type { Trade } from './types';

/**
 * Deterministic sample trades so a new user can explore the app. Everything generated here is
 * marked source:'manual', verified:false — sample data is never presented as broker-verified.
 * The last day deliberately contains an over-limit day and a quick, larger re-entry after a loss.
 */

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const INSTR: { sym: string; price: number; pip: number }[] = [
  { sym: 'EURUSD', price: 1.0765, pip: 0.0001 },
  { sym: 'GBPUSD', price: 1.254, pip: 0.0001 },
  { sym: 'USDJPY', price: 151.2, pip: 0.01 },
  { sym: 'XAUUSD', price: 2320.5, pip: 0.1 },
];
const SETUPS = ['Breakout', 'Pullback', 'Range', 'Trend'];

export function sampleTrades(now: Date = new Date(), seed = 7, days = 45): Omit<Trade, 'id'>[] {
  const rand = rng(seed);
  const out: Omit<Trade, 'id'>[] = [];
  // most recent weekday strictly before today
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  do end.setUTCDate(end.getUTCDate() - 1); while ([0, 6].includes(end.getUTCDay()));

  const day0 = end.getTime();
  const dayList: number[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(day0 - i * 86400000);
    if (![0, 6].includes(d.getUTCDay())) dayList.unshift(d.getTime());
  }

  dayList.forEach((dayMs, di) => {
    const isLast = di === dayList.length - 1;
    const count = isLast ? 7 : 1 + Math.floor(rand() * 4);
    let minute = 7 * 60 + Math.floor(rand() * 90);
    let prevLoss = false;
    for (let k = 0; k < count; k++) {
      const ins = INSTR[Math.floor(rand() * INSTR.length)];
      const buy = rand() > 0.5;
      const followed = rand() > 0.28;
      const setup = SETUPS[Math.floor(rand() * SETUPS.length)];
      const risk = followed ? 90 + Math.round(rand() * 20) : 100 + Math.round(rand() * 160);
      const revenge = isLast && k === 4; // forced pattern on the last day
      const gap = revenge ? 6 : 25 + Math.floor(rand() * 90);
      minute += gap;
      const dur = 12 + Math.floor(rand() * 80);
      // expectancy: followed ≈ +0.35R, broke rules ≈ -0.55R (illustrative sample only)
      let r = (followed ? 0.35 : -0.55) + (rand() - 0.5) * 2.4;
      if (revenge) r = -1;
      if (isLast && k === 3) r = -1; // the loss preceding the quick re-entry
      const fees = Math.round((2 + rand() * 3) * 100) / 100;
      const net = Math.round((r * risk - fees) * 100) / 100;
      const open = dayMs + minute * 60000;
      const close = open + dur * 60000;
      const entry = ins.price * (1 + (rand() - 0.5) * 0.004);
      const move = (net / risk) * 20 * ins.pip;
      const exit = entry + (buy ? 1 : -1) * move;
      const stopDist = 20 * ins.pip;
      const size = revenge && prevLoss ? 1.2 : followed ? 0.5 : 0.7;
      const tags: string[] = [];
      if (!followed && rand() > 0.6) tags.push(rand() > 0.5 ? 'FOMO' : 'Overtrade');
      if (revenge) tags.push('Revenge');
      out.push({
        account: 'Main account',
        instrument: ins.sym,
        direction: buy ? 'buy' : 'sell',
        openTime: new Date(open).toISOString(),
        closeTime: new Date(close).toISOString(),
        entry: +entry.toFixed(ins.pip < 0.01 ? 5 : 2),
        exit: +exit.toFixed(ins.pip < 0.01 ? 5 : 2),
        size,
        grossPnl: Math.round((net + fees) * 100) / 100,
        fees,
        netPnl: net,
        stopLoss: +(entry + (buy ? -1 : 1) * stopDist).toFixed(ins.pip < 0.01 ? 5 : 2),
        finalStopLoss: null,
        target: +(entry + (buy ? 1 : -1) * stopDist * 1.8).toFixed(ins.pip < 0.01 ? 5 : 2),
        plannedRisk: risk,
        plannedRR: 1.8,
        strategy: setup === 'Range' ? 'Mean reversion' : 'Momentum',
        setup,
        session: null,
        followedPlan: rand() > 0.12 ? followed : null,
        emotion: revenge ? 'frustrated' : null,
        tags,
        notes: null,
        source: 'manual',
        verified: false,
        externalId: null,
        positionId: null,
      });
      prevLoss = net < 0;
      minute += dur; // next trade is scheduled relative to this trade's close
    }
  });
  return out;
}
