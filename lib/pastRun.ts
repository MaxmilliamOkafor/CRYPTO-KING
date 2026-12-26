/**
 * lib/pastRun.ts — what the price did before we started looking. Pure.
 *
 * STACK, 26 December 2026: shown as "survived day 1" at 60% while its chart was
 * 77% below its high. We only knew the highs we had seen ourselves. Hourly
 * prices since the pool opened (GeckoTerminal) close that gap.
 *
 * Opening and closing prices only: one freak trade inside an hour is not a high
 * that anybody could have sold at.
 */

import type { Candle } from './geckoClient.ts';

export interface PastRun {
  /** Market cap at its best hour. */
  highMcap: number;
  /** What was left at its worst after a high: 0.2 = it once fell 80%. */
  worstLeft: number;
}

/** Below this share of its high, a coin has already had its crash. */
export const CRASHED_BELOW = 0.35;

export function pastRun(candles: Candle[] | null, priceUsd: number | null, mcap: number | null): PastRun | null {
  if (!candles?.length || !priceUsd || !mcap) return null;
  let high = 0;
  let worst = 1;
  for (const k of candles) {
    high = Math.max(high, k.o, k.c);
    worst = Math.min(worst, k.c / high);
  }
  high = Math.max(high, priceUsd);
  return { highMcap: (high / priceUsd) * mcap, worstLeft: Math.min(worst, priceUsd / high) };
}

/** Share of its high it is worth now (1 = at its high). */
export const ofHigh = (past: PastRun | null | undefined, mcap: number | null): number | null => (past && mcap !== null ? Math.min(1, mcap / past.highMcap) : null);

export const crashed = (past: PastRun | null | undefined, mcap: number | null): boolean => (ofHigh(past, mcap) ?? 1) < CRASHED_BELOW;

/** Hourly → daily candles, so one request answers both questions. */
export function toDaily(hours: Candle[]): Candle[] {
  const days = new Map<number, Candle>();
  for (const k of hours) {
    const t = Math.floor(k.t / 86_400) * 86_400;
    const d = days.get(t);
    if (!d) days.set(t, { ...k, t });
    else {
      d.h = Math.max(d.h, k.h);
      d.l = Math.min(d.l, k.l);
      d.c = k.c;
      d.v += k.v;
    }
  }
  return [...days.values()];
}
