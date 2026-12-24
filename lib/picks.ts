/**
 * lib/picks.ts — 🏆 TOP PICKS: one ranked answer to "what is worth my
 * attention right now?". Pure, unit-tested.
 *
 * The extension watches three streams — minute-old launches (live feed),
 * young survivors (radar) and coins already being followed (gem tracker) —
 * and each had its own list. Top Picks merges them into a single short list,
 * best first, with only coins that currently PASS their checks:
 *
 *   tier 1  deep-checked and top verdict (long-hold CANDIDATE / STRONG early)
 *   tier 2  deep-checked and passing (WATCH / PROMISING)
 *   tier 3  launches passing on their launch score, 10+ minutes old unless
 *           STRONG (not deep-checked yet)
 *
 * Low caps under a day old come first and have their own places: ranked in one
 * list, bigger coins with a longer record would always push them out.
 *
 * Never listed: dead or dumping coins, dropped gems, rejected coins, and
 * coins that only passed the radar's quick screen. A pick is "worth
 * researching", never "buy".
 */

import type { FeedRow, RadarRow, TrackedGem } from './types.ts';

export interface PickRow {
  address: string;
  symbol: string | null;
  /** Where the evidence comes from. */
  source: 'tracked' | 'radar' | 'launch';
  tier: 1 | 2 | 3;
  /** 0–100, higher = better (early conviction / staying power / launch score). */
  score: number | null;
  /** Short verdict text for the chip. */
  verdict: string;
  /** 🌱 SEED / 🌿 SPROUT / 🌳 ROOTED. */
  stage: 'SEED' | 'SPROUT' | 'ROOTED';
  marketCapUsd: number | null;
  ageHours: number | null;
  headline: string | null;
  /** Tracked coins only: market cap now ÷ when spotted. */
  multiple: number | null;
  /** Under a day old and under $100k — the early-entry section. */
  lowCap: boolean;
  /** true = full background check done (tiers 1–2). */
  deepChecked: boolean;
}

const TOP = new Set(['CANDIDATE', 'STRONG']);
const PASS = new Set(['CANDIDATE', 'STRONG', 'WATCH', 'PROMISING']);

/** "604 holders · 81% of the way to graduating after 14 min." */
function launchReason(feed: FeedRow[], address: string): string | null {
  const f = feed.find((r) => r.address === address);
  if (!f?.early?.headline) return null;
  return (f.holderCount != null && !/holders/.test(f.early.headline) ? `${f.holderCount.toLocaleString('en-US')} holders · ` : '') + f.early.headline;
}

export const LOW_CAP = { maxMcapUsd: 100_000, maxAgeHours: 24 };

export function buildPicks(gems: TrackedGem[], radar: RadarRow[], feed: FeedRow[], max = 20, now = Date.now()): PickRow[] {
  const out = new Map<string, Omit<PickRow, 'lowCap'>>();

  // Radar: deep-checked young coins (1–21 days).
  for (const r of radar) {
    if (r.kind !== 'deep' || !r.passed || r.verdict === null || !PASS.has(r.verdict)) continue;
    out.set(r.address, {
      address: r.address,
      symbol: r.symbol,
      source: 'radar',
      tier: TOP.has(r.verdict) ? 1 : 2,
      score: r.score,
      verdict: r.verdict,
      stage: r.stage,
      marketCapUsd: r.marketCapUsd,
      ageHours: r.ageDays !== null ? r.ageDays * 24 : null,
      headline: r.headline,
      multiple: null,
      deepChecked: true,
    });
  }

  // Tracked gems: every one was deep-checked when spotted and on each re-check.
  // They override a radar row for the same coin (they carry the multiple).
  for (const g of gems) {
    if (g.status !== 'ACTIVE' || !PASS.has(g.verdict)) continue;
    const last = g.snapshots[g.snapshots.length - 1];
    if (last?.dead) continue;
    const seen = out.get(g.address); // its radar row, if it has one
    const event = g.events[0]?.text ?? null;
    out.set(g.address, {
      address: g.address,
      symbol: g.symbol,
      source: 'tracked',
      tier: TOP.has(g.verdict) ? 1 : 2,
      score: g.score,
      verdict: g.verdict,
      stage: g.stage,
      marketCapUsd: g.lastMcap,
      ageHours: g.bornAt != null ? (now - g.bornAt) / 3_600_000 : (seen?.ageHours ?? null),
      // "Spotted at $X" says nothing about WHY — prefer the reason it passed.
      headline: event?.startsWith('Spotted') ? (seen?.headline ?? launchReason(feed, g.address) ?? event) : event,
      multiple: g.lastMcap !== null && g.spottedMcap > 0 ? g.lastMcap / g.spottedMcap : null,
      deepChecked: true,
    });
  }

  // Launches: passing on what they have shown, and only while nothing is wrong.
  for (const f of feed) {
    if (out.has(f.address)) continue;
    if (f.insufficientData || f.liveState === 'DEAD' || f.liveState === 'DUMPING' || f.rugVerdict === 'HIGH') continue;
    if (!f.early || !(f.early.verdict === 'STRONG' || (f.early.verdict === 'PROMISING' && (f.ageMinutes ?? 0) >= 10))) continue;
    out.set(f.address, {
      address: f.address,
      symbol: f.symbol,
      source: 'launch',
      tier: 3,
      score: f.early.score,
      verdict: f.early.verdict,
      stage: f.ageMinutes !== null && f.ageMinutes >= 4320 ? 'ROOTED' : f.ageMinutes !== null && f.ageMinutes >= 1440 ? 'SPROUT' : 'SEED',
      marketCapUsd: f.marketCapEur,
      ageHours: f.ageMinutes !== null ? f.ageMinutes / 60 : null,
      headline: launchReason(feed, f.address),
      multiple: null,
      deepChecked: false,
    });
  }

  const ranked = [...out.values()]
    .map((p): PickRow => ({ ...p, lowCap: p.marketCapUsd !== null && p.marketCapUsd <= LOW_CAP.maxMcapUsd && p.ageHours !== null && p.ageHours < LOW_CAP.maxAgeHours }))
    .sort((a, b) => a.tier - b.tier || (b.score ?? -1) - (a.score ?? -1));
  return [...ranked.filter((p) => p.lowCap).slice(0, max), ...ranked.filter((p) => !p.lowCap).slice(0, max)];
}
