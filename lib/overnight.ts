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
  return { address: j.mint, symbol: j.symbol, marketCapUsd: cap, liquidityUsd: pool, holders, ageDays, change24hPct: day };
}
