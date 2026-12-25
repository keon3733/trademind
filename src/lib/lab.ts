import type { Trade } from './types';
import { computeMetrics, groupMetrics, sampleWarning, by, type Metrics } from './metrics';

export interface LabSide { label: string; metrics: Metrics; warning: string | null }

export interface LabResult {
  followed: LabSide;
  broken: LabSide;
  unrecorded: number;
  caveat: string;
  /** Per-dimension split: for each key, followed vs broken metrics. */
  dimensions: Record<string, { key: string; followed: LabSide | null; broken: LabSide | null }[]>;
}

const side = (label: string, ts: Trade[]): LabSide => ({ label, metrics: computeMetrics(ts), warning: sampleWarning(ts.length) });

export function compareCompliance(trades: Trade[]): LabResult {
  const followed = trades.filter((t) => t.followedPlan === true);
  const broken = trades.filter((t) => t.followedPlan === false);
  const dims: LabResult['dimensions'] = {};
  const specs: [string, (t: Trade) => string][] = [
    ['Instrument', by.instrument],
    ['Strategy', by.strategy],
    ['Session', by.session],
  ];
  for (const [name, fn] of specs) {
    const keys = new Set([...followed, ...broken].map((t) => fn(t) || 'Unspecified'));
    dims[name] = [...keys].map((key) => {
      const f = followed.filter((t) => (fn(t) || 'Unspecified') === key);
      const b = broken.filter((t) => (fn(t) || 'Unspecified') === key);
      return { key, followed: f.length ? side('Followed', f) : null, broken: b.length ? side('Broke rules', b) : null };
    });
  }
  // Behavior tags
  const tags = new Set([...followed, ...broken].flatMap((t) => t.tags));
  dims['Behavior tag'] = [...tags].map((tag) => {
    const f = followed.filter((t) => t.tags.includes(tag));
    const b = broken.filter((t) => t.tags.includes(tag));
    return { key: tag, followed: f.length ? side('Followed', f) : null, broken: b.length ? side('Broke rules', b) : null };
  });
  return {
    followed: side('Followed rules', followed),
    broken: side('Broke rules', broken),
    unrecorded: trades.length - followed.length - broken.length,
    caveat: 'These are correlations in your own history. They do not prove that breaking rules caused the results, and they do not predict future results.',
    dimensions: dims,
  };
}

export { groupMetrics };
