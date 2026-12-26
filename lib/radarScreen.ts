/**
 * lib/radarScreen.ts — the radar's QUICK SCREEN. Pure, unit-tested.
 *
 * The radar runs continuously and watches thousands of young coins, so it
 * can't deep-check them all (a deep check = full on-chain scan + price
 * history + holders, and the free APIs are rate-limited). Every coin gets this
 * cheap screen first, from one batched Jupiter call per 99 coins; only the
 * top-ranked survivors get the deep check. Wide funnel, short list: the user
 * sees the best few, not everything that was looked at.
 *
 * Filters target YOUNG + LOW-CAP survivors — old/big coins already did their
 * run. Ranking favours real buyers (bots excluded), holder growth, spread and
 * EARLINESS (a 2-day-old coin beats a 20-day-old one).
 */

import { LONG_HOLD } from '../config.ts';
import { assessFlow, crowdNote, madeUpCrowd, priceMove } from './activity.ts';
import { realBuyers, type JupToken } from './jupiterTokens.ts';
import { assessLiveState } from './liveState.ts';
import type { TokenActivity } from './types.ts';

export interface QuickResult {
  /** Passed every filter — worth listing (and maybe a deep check). */
  pass: boolean;
  /** Effectively dead — stop watching it entirely. */
  dead: boolean;
  /** Why it failed (null when it passed). */
  reason: string | null;
  /** 0–100 ranking among passing coins (higher = better). */
  rank: number;
  /** One-line summary for the list. */
  headline: string;
}

export function quickScreen(j: JupToken, ageDays: number | null, t = LONG_HOLD): QuickResult {
  const liq = j.liquidityUsd;
  const mcap = j.marketCapUsd;
  const fail = (reason: string, dead = false): QuickResult => ({ pass: false, dead, reason, rank: 0, headline: reason });

  const live = assessLiveState({
    priceEur: j.priceUsd,
    marketCapEur: mcap,
    liquidityEur: liq,
    volume24hEur: j.h24.volumeUsd,
    lpStatus: 'unknown',
    sellSimulation: null,
    priceChange5m: j.m5.priceChange,
    priceChange1h: j.h1.priceChange,
    priceChange6h: j.h6.priceChange,
    priceChange24h: j.h24.priceChange,
    buys1h: j.h1.buys,
    sells1h: j.h1.sells,
  });
  if (liq === null || liq < 2_500 || live.state === 'DEAD') return fail('Dead — liquidity gone or price collapsed.', true);
  if (ageDays === null) return fail('Age unknown.');
  if (ageDays < t.radarMinAgeDays) return fail('Under 12 hours old — the Launches tab follows it until then.');
  if (ageDays > t.radarMaxAgeDays) return fail(`${Math.floor(ageDays)} days old — past the early window.`);
  if (mcap === null || mcap < t.radarMinMcapUsd) return fail('Market cap too small to trade.');
  if (mcap > t.radarMaxMcapUsd) return fail('Already big — the early run is done.');
  if (liq < t.radarMinLiquidityUsd) return fail('Liquidity too thin.');
  if (liq / mcap < 0.025) return fail('Liquidity under 2.5% of cap — fragile.');
  if (j.graduated === false) return fail('Still on its bonding curve — the Launches tab follows it.');
  if (j.mintAuthorityActive === true || j.freezeAuthorityActive === true) return fail('Mint or freeze authority is live.');
  if (j.suspicious) return fail('Flagged as suspicious by Jupiter.');
  if (j.top10Pct !== null && j.top10Pct > t.maxTop10Pct) return fail(`Top 10 hold ${j.top10Pct.toFixed(0)}%.`);
  if (j.devPct !== null && j.devPct > t.maxDevPct) return fail(`Dev holds ${j.devPct.toFixed(1)}%.`);
  const people = realBuyers(j, j.h24);
  const flow = assessFlow(j.h24.volumeUsd, liq, people === null ? null : { ...NO_ACTIVITY, organicBuyers24h: people });
  if (flow.verdict === 'fake') return fail(flow.note as string);
  if (madeUpCrowd(j.holderCount, people, ageDays * 24)) return fail(crowdNote(j.holderCount!, people!));
  if (people !== null && people < 3) return fail(`Only ${people} real ${people === 1 ? 'buyer' : 'buyers'} in 24h — the rest is bots.`);
  if (live.state === 'DUMPING') return fail(`Dumping — ${live.reasons[0] ?? 'falling hard.'}`);
  if (j.h24.priceChange !== null && j.h24.priceChange <= -50) return fail('Down 50%+ in 24h.');

  /* Rank (0–100): real people first, then growth, holders, spread, earliness. */
  const steps = (v: number | null, table: Array<[number, number]>) => (v === null ? 0 : (table.find(([min]) => v >= min)?.[1] ?? 0));
  const rank =
    steps(people, [[80, 28], [40, 23], [20, 17], [8, 9], [3, 4]]) +
    steps(j.h24.holderChange, [[50, 18], [10, 14], [2, 10], [0, 5]]) +
    steps(j.holderCount, [[2000, 16], [1000, 13], [500, 9], [250, 5]]) +
    (j.top10Pct === null ? 0 : j.top10Pct <= 20 ? 14 : j.top10Pct <= 25 ? 10 : j.top10Pct <= 30 ? 5 : 0) +
    steps(liq / mcap, [[0.12, 9], [0.07, 6], [0.04, 3]]) +
    ((j.h24.priceChange ?? 0) > 0 ? 7 : 0) +
    (ageDays <= 3 ? 8 : ageDays <= 7 ? 6 : ageDays <= 14 ? 3 : 0);

  const headline =
    `${fmtAge(ageDays)} · ${usd(mcap)} cap · ${usd(liq)} liq` +
    (j.holderCount !== null ? ` · ${j.holderCount.toLocaleString('en-US')} holders` : '') +
    (people !== null ? ` · ${people} real buyers 24h` : '') +
    (j.h24.priceChange !== null ? ` · ${priceMove(j.h24.priceChange, ageDays * 24)}` : '');
  return { pass: true, dead: false, reason: null, rank: Math.min(100, Math.round(rank)), headline };
}

const NO_ACTIVITY: TokenActivity = {
  holderChange1h: null,
  holderChange24h: null,
  organicBuyers1h: null,
  organicBuyers24h: null,
  traders1h: null,
  traders24h: null,
  netBuyers1h: null,
  organicShare24h: null,
  organicScore: null,
};

function usd(v: number): string {
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(0)}k`;
  return `$${v.toFixed(0)}`;
}

function fmtAge(d: number): string {
  return d < 2 ? `${Math.round(d * 24)}h old` : `${Math.floor(d)}d old`;
}
