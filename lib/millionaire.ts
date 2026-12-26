/**
 * lib/millionaire.ts — 💰 Millionaire Gems: the small group of coins that big
 * overnight rises come from. Pure. Research, 26 December 2026 (README):
 *
 * Hourly prices of 186 coins, 71,720 coin-hours at $15k–$250k. How often a coin
 * reached 5x within the next 24 hours:
 *
 *   24h volume ÷ cap   under 0.1   0.1–0.5   0.5–1.5   over 1.5
 *   reached 5x            0.09%      0.66%      1.35%      3.64%
 *   halved instead           0%         1%         2%        10%
 *
 *   age    12–24 h  1–3 days  3–7 days  1–3 weeks
 *   5x        6.5%      2.7%      1.4%      0.5%
 *
 *   cap    $15–30k  $30–60k  $60–120k  $120–250k
 *   5x        1.7%     1.5%      0.5%      0.3%
 *
 * So: young, tiny and heavily traded. The same three things also halve most
 * often, and all of these coins were still alive when measured, so real odds
 * are worse. Locked money is a must here because it is the one theft nobody can
 * sell their way out of. It does not stop holders from selling.
 */

import type { PickRow } from './picks.ts';

export const MILLION = { minAgeHours: 12, maxAgeHours: 168, minCapUsd: 12_000, maxCapUsd: 120_000, minVolumeX: 0.5, minLockedPct: 90, hotVolumeX: 1.5, hotCapUsd: 60_000 };

export interface MillionRow extends PickRow {
  /** 24-hour volume ÷ market cap. */
  volumeX: number;
  /** Tiny and heavily traded: the group with the most big rises, and the most crashes. */
  hot: boolean;
}

export interface NearMiss {
  address: string;
  symbol: string | null;
  marketCapUsd: number | null;
  ageHours: number | null;
  /** The one thing it lacks. */
  lacks: string;
}

/** What keeps a coin off the list. Empty = it is on it. */
export function lacking(p: PickRow, c = MILLION): string[] {
  const out: string[] = [];
  const pct = p.locks?.pool?.pct ?? null;
  if (p.locks?.pool?.shut !== true) out.push('its liquidity is not confirmed locked');
  else if (pct !== null && pct < c.minLockedPct) out.push(`only ${Math.floor(pct)}% of its liquidity is locked (needs ${c.minLockedPct}%)`);
  if (p.locks?.theft) out.push(p.locks.theft);
  if (p.ageHours === null || p.ageHours < c.minAgeHours || p.ageHours > c.maxAgeHours) out.push('it is not between 12 hours and 7 days old');
  if (p.marketCapUsd === null || p.marketCapUsd > c.maxCapUsd) out.push(`it is already above $${c.maxCapUsd / 1000}k`);
  else if (p.marketCapUsd < c.minCapUsd) out.push('it is too small to trade');
  if (p.volume24hUsd == null || !p.marketCapUsd || p.volume24hUsd / p.marketCapUsd < c.minVolumeX) out.push('too little trading for a big move');
  if (p.sameName > 0) out.push(`its name is used by ${p.sameName} other coin${p.sameName === 1 ? '' : 's'}`);
  return out;
}

export function millionaireGems(picks: PickRow[], c = MILLION): { rows: MillionRow[]; near: NearMiss[] } {
  const rows: MillionRow[] = [];
  const near: NearMiss[] = [];
  for (const p of picks) {
    const lacks = lacking(p, c);
    if (lacks.length === 0) {
      const volumeX = p.volume24hUsd! / p.marketCapUsd!;
      rows.push({ ...p, volumeX, hot: volumeX >= c.hotVolumeX && p.marketCapUsd! < c.hotCapUsd });
    } else if (lacks.length === 1) near.push({ address: p.address, symbol: p.symbol, marketCapUsd: p.marketCapUsd, ageHours: p.ageHours, lacks: lacks[0] });
  }
  rows.sort((a, b) => Number(b.hot) - Number(a.hot) || (b.score ?? 0) - (a.score ?? 0));
  return { rows, near: near.slice(0, 6) };
}

/**
 * What `stake` dollars would really pay out if the coin went `times` higher.
 * The price on the screen is not what a sale gets: every sale is paid from the
 * dollar half of the pool, which grows only with the square root of the price.
 * Constant-product pool, before fees; other people selling first makes it less.
 */
export function payout(stake: number, liquidityUsd: number, times: number): number {
  const half = liquidityUsd / 2;
  if (!(half > 0)) return 0;
  const worth = ((stake * half) / (half + stake)) * times;
  const pool = half * Math.sqrt(times);
  return (worth * pool) / (worth + pool);
}

/** How many times higher it has to go before `stake` really pays out `target`. */
export function timesForPayout(stake: number, liquidityUsd: number, target: number): number | null {
  if (!(liquidityUsd > 0) || !(stake > 0)) return null;
  let lo = 1;
  let hi = 1e12;
  if (payout(stake, liquidityUsd, hi) < target) return null;
  for (let i = 0; i < 80; i++) {
    const mid = Math.sqrt(lo * hi);
    if (payout(stake, liquidityUsd, mid) < target) lo = mid;
    else hi = mid;
  }
  return hi;
}
