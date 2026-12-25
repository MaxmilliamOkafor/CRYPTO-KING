/**
 * lib/overnight.ts — coins that have been steadiest over a night. Pure.
 *
 * Measured 24–25 December 2026: coins with a $15k–5M market cap and 100+
 * holders, looked up again about 20 hours later.
 *
 *                                 coins   halved   down 20%+   average
 *   7+ days old, pool $40k+          72      0         6%       0.99×
 *   7+ days old, smaller pool       151      7        22%       0.95×
 *   12 hours to 7 days old           67      8        45%       0.96×
 *
 * So these held their value; they did not make money on average. The $40k line
 * was picked in this same data, from one day. Every lock must be shut as well,
 * which was not part of the test.
 *
 * Which of them have bad nights? Hourly prices of 270 such coins (7+ days old,
 * $100k–5M), bought at 22:00 UTC on each of 49 nights and looked at 24 hours
 * later. "Calm" = up 7% or less that day AND traded 10% of its cap or less:
 *
 *                       older 24 nights        newer 25 nights
 *   calm, fell 20%+        6% of 520              4% of 1064
 *   others, fell 20%+     17% of 320             15% of 893
 *
 * Nothing we tried picked coins that GREW: the average came to about zero for
 * calm and busy alike, and the best sign on the older nights (far below its
 * high, +5.4%) made +0.4% on the newer ones. Only coins still alive at the end
 * could be tested, so the real figures are somewhat worse.
 */

import type { JupToken } from './jupiterTokens.ts';

export const OVERNIGHT = {
  minAgeDays: 7,
  minPoolUsd: 40_000,
  minHolders: 1_000,
  minMcapUsd: 100_000,
  maxMcapUsd: 5_000_000,
  maxTop10Pct: 25,
  /** Already falling hard: not a coin to leave alone. */
  maxDrop24hPct: 20,
  /** Calm: rose no more than this in 24 h… */
  calmMaxRise24hPct: 7,
  /** …and traded no more than this share of its market cap. */
  calmMaxTurnover: 0.1,
  maxRows: 12,
  /** Full background checks per radar sweep, and how long one stays good. */
  checksPerSweep: 3,
  recheckHours: 4,
};

export interface OvernightRow {
  address: string;
  symbol: string | null;
  marketCapUsd: number;
  liquidityUsd: number;
  holders: number;
  ageDays: number;
  change24hPct: number | null;
  /** Quiet day: fell hard overnight about a third as often in our test. */
  calm: boolean;
}

/** The coin as a row if it is old, deep and spread out enough; null if not. */
export function overnightRow(j: JupToken, now: number, t = OVERNIGHT): OvernightRow | null {
  const { marketCapUsd: cap, liquidityUsd: pool, holderCount: holders, createdMs: born, top10Pct: top } = j;
  if (cap === null || pool === null || holders === null || born === null || top === null) return null;
  const ageDays = (now - born) / 86_400_000;
  const day = j.h24.priceChange;
  if (ageDays < t.minAgeDays || pool < t.minPoolUsd || holders < t.minHolders || cap < t.minMcapUsd || cap > t.maxMcapUsd) return null;
  if (top > t.maxTop10Pct || j.suspicious || j.mayhem || j.mintAuthorityActive !== false || j.freezeAuthorityActive !== false) return null;
  if (day === null || day <= -t.maxDrop24hPct || (j.h1.priceChange ?? 0) <= -10) return null;
  return { address: j.mint, symbol: j.symbol, marketCapUsd: cap, liquidityUsd: pool, holders, ageDays, change24hPct: day, calm: day <= t.calmMaxRise24hPct && j.h24.volumeUsd !== null && j.h24.volumeUsd <= cap * t.calmMaxTurnover };
}
