/**
 * lib/nursery.ts — watch every launch as it grows. Pure, unit-tested.
 *
 * About 45 coins launch on Solana every minute and nearly all are dead within
 * ten. Scoring one at second zero is guesswork: there are no holders, no
 * volume and no trend yet. So each launch goes into the nursery, is
 * re-measured on a schedule (100 coins per free request), and leaves as soon
 * as it is clearly dead. What survives is ranked on traction it has SHOWN.
 */

import { NURSERY } from '../config.ts';
import type { JupToken } from './jupiterTokens.ts';
import type { GemSnapshot } from './types.ts';

export interface Seedling {
  mint: string;
  /** Created at (ms). */
  t: number;
  /** Last measured (ms). */
  at: number;
  /** Highest market cap seen. */
  peak: number;
  /** Our own measurements, oldest first — is it still growing? */
  h?: GemSnapshot[];
  j: JupToken;
}

export type Nursery = Map<string, Seedling>;

/** How often to re-measure a coin of this age. Young coins change fastest. */
export function recheckEveryMs(ageMin: number, t = NURSERY): number {
  for (const [maxAge, every] of t.schedule) if (ageMin < maxAge) return every * 60_000;
  return t.schedule[t.schedule.length - 1][1] * 60_000;
}

/** Add or update one measurement. Ignores coins outside the age window. */
export function plant(n: Nursery, j: JupToken, now: number, t = NURSERY): void {
  const born = j.createdMs ?? now;
  if (now - born > t.maxAgeMinutes * 60_000) return;
  const prev = n.get(j.mint);
  const cap = j.marketCapUsd ?? 0;
  n.set(j.mint, { mint: j.mint, t: prev?.t ?? born, at: j.at, peak: Math.max(prev?.peak ?? 0, cap), h: remember(prev?.h ?? [], j, t), j });
}

function remember(h: GemSnapshot[], j: JupToken, t = NURSERY): GemSnapshot[] {
  const last = h[h.length - 1];
  if (last && j.at - last.at < t.historyEveryMinutes * 60_000) return h;
  const next = [...h, { at: j.at, mcap: j.marketCapUsd, holders: j.holderCount, liquidity: j.liquidityUsd, score: null, dead: false }];
  // Full: thin out the older half, so the first measurement (the baseline) stays.
  return next.length <= t.historyMax ? next : next.filter((_, i) => i === 0 || i >= next.length / 2 || i % 2 === 0);
}

/** Coins due a re-measure, most overdue first. */
export function due(n: Nursery, now: number, max: number): string[] {
  return [...n.values()]
    .map((s) => ({ s, late: now - s.at - recheckEveryMs((now - s.t) / 60_000) / ((s.j.holderCount ?? 0) >= NURSERY.hotHolders ? 2 : 1) }))
    .filter((x) => x.late >= 0)
    .sort((a, b) => b.late - a.late)
    .slice(0, max)
    .map((x) => x.s.mint);
}

/** Why this coin should leave, or null to keep watching. */
export function whyDrop(s: Seedling, now: number, t = NURSERY): string | null {
  const age = (now - s.t) / 60_000;
  if (age > t.maxAgeMinutes) return 'aged out';
  // Judge only on a measurement taken at that age, never on a stale one.
  const measuredAt = (s.at - s.t) / 60_000;
  const holders = s.j.holderCount ?? 0;
  for (const [atAge, minHolders] of t.minHolders) {
    if (measuredAt >= atAge && holders < minHolders) return `only ${holders} holders after ${Math.round(measuredAt)} min`;
  }
  if (measuredAt >= 5 && s.peak > 0 && (s.j.marketCapUsd ?? 0) < s.peak * t.minPeakShare) return 'collapsed from its peak';
  return null;
}

/** Remove the dead; cap the size (fewest holders go first). Returns how many left. */
export function prune(n: Nursery, now: number, t = NURSERY): number {
  let gone = 0;
  for (const s of [...n.values()]) {
    if (whyDrop(s, now, t) !== null) {
      n.delete(s.mint);
      gone++;
    }
  }
  if (n.size > t.maxSize) {
    const grown = [...n.values()].filter((s) => now - s.t > 3 * 60_000).sort((a, b) => (a.j.holderCount ?? 0) - (b.j.holderCount ?? 0));
    for (const s of grown.slice(0, n.size - t.maxSize)) {
      n.delete(s.mint);
      gone++;
    }
  }
  return gone;
}
