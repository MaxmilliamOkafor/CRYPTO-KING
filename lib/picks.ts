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
 * Early coins (12 hours to 3 days) come before older ones, whatever they score.
 * Hourly prices of 90 coins that were still alive on 24 December 2026:
 *
 *   age              12 h   1 day   3 days   5 days   7 days
 *   already past
 *   its high          27%    38%     50%      62%      66%
 *   rose 5x+ later    41%    33%     26%      20%      16%
 *
 * Only survivors could be measured, so those are not the odds of a coin picked
 * today. Every coin seen that day, dead ones included, about 22 hours later:
 * under 1 hour old 0 of 221 were higher; 12 hours to 3 days old 14 of 39 were
 * higher, one had doubled and 7 had halved.
 *
 * Within the early group, low caps have their own places: ranked in one list,
 * bigger coins with a longer record would always push them out.
 *
 * Never listed: dead or dumping coins, dropped gems, rejected coins, and
 * coins that only passed the radar's quick screen. A pick is "worth
 * researching", never "buy".
 */

import type { FeedRow, RadarRow, TrackedGem } from './types.ts';
import type { LockSummary } from './locks.ts';
import { settled } from './youth.ts';
import { madeUpCrowd } from './activity.ts';
import { othersNamed } from './names.ts';
import { crashed, ofHigh, type PastRun } from './pastRun.ts';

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
  /** 12 hours to a week old and under $100k: early, but past the hours when nearly all die. */
  lowCap: boolean;
  /** 12 hours to 3 days old. */
  early: boolean;
  /** Rug routes confirmed shut; null = not fully checked yet. */
  locks: LockSummary | null;
  /** true = full background check done (tiers 1–2). */
  deepChecked: boolean;
  /** How many other recent coins use this name (lib/names.ts). */
  sameName: number;
  /** Its price history before we saw it. */
  past?: PastRun | null;
  /** Holders now ÷ the most we ever counted (tracked coins). */
  holdersKept?: number | null;
  liquidityUsd?: number | null;
  volume24hUsd?: number | null;
}

export type HiddenWhy = 'pool' | 'falling' | 'leaving' | 'crashed' | 'bots';

/** Holders gone since the peak we counted: above this share lost, no pick. */
export const HOLDERS_KEPT_MIN = 0.85;

/**
 * Why a coin that passed its last full check still does not belong on the list
 * right now. The same rule for every source: until 3.6 it only covered the
 * radar, so a followed coin stayed on top at 77% while it was dumping (ZECT).
 */
export function whyHidden(p: PickRow, live: { pass: boolean } | null, crowd: { holders: number | null; realBuyers24h: number | null } | null = null): HiddenWhy | null {
  if (crowd && madeUpCrowd(crowd.holders, crowd.realBuyers24h, p.ageHours)) return 'bots';
  if (live && !live.pass) return 'falling';
  if ((p.holdersKept ?? 1) < HOLDERS_KEPT_MIN) return 'leaving';
  if (p.locks?.pool?.shut !== true) return 'pool'; // open, partly open, or not confirmed
  // An unknown history is said on the row, not hidden: its source is slow.
  if (crashed(p.past, p.marketCapUsd)) return 'crashed';
  return null;
}

/** 3 to 7 days old and still small: these held up best in both of our tests. */
export const SMALL_CAP = { maxMcapUsd: 250_000, maxAgeHours: 168 };
export const stillSmall = (p: PickRow): boolean => !p.early && p.ageHours !== null && p.ageHours <= SMALL_CAP.maxAgeHours && p.marketCapUsd !== null && p.marketCapUsd <= SMALL_CAP.maxMcapUsd;

/** "36% below its high" */
export function belowHigh(p: Pick<PickRow, 'past' | 'marketCapUsd'>): string {
  const f = ofHigh(p.past, p.marketCapUsd);
  return f === null ? '⏳ earlier high not known yet' : f >= 0.95 ? 'at its high' : `${Math.round((1 - f) * 100)}% below its high`;
}

const TOP = new Set(['CANDIDATE', 'STRONG']);
const PASS = new Set(['CANDIDATE', 'STRONG', 'WATCH', 'PROMISING']);

/** "604 holders · 81% of the way to graduating after 14 min." */
function launchReason(feed: FeedRow[], address: string): string | null {
  const f = feed.find((r) => r.address === address);
  if (!f?.early?.headline) return null;
  return (f.holderCount != null && !/holders/.test(f.early.headline) ? `${f.holderCount.toLocaleString('en-US')} holders · ` : '') + f.early.headline;
}

export const fullyLocked = (p: Pick<PickRow, 'locks'>): boolean => p.locks !== null && p.locks.open === null;

export const EARLY_MAX_HOURS = 72;
export const isEarly = (ageHours: number | null): boolean => settled(ageHours) && ageHours! <= EARLY_MAX_HOURS;

export const LOW_CAP = { maxMcapUsd: 100_000, maxAgeHours: 7 * 24 };

function keptOf(g: TrackedGem): number | null {
  const h = g.snapshots.map((s) => s.holders).filter((x): x is number => x !== null);
  return h.length ? h[h.length - 1] / Math.max(...h) : null;
}

export function buildPicks(gems: TrackedGem[], radar: RadarRow[], feed: FeedRow[], max = 20, now = Date.now(), names: Map<string, Set<string>> = new Map()): PickRow[] {
  const out = new Map<string, Omit<PickRow, 'lowCap' | 'early' | 'sameName'>>();

  // Radar: deep-checked young coins (1–21 days).
  for (const r of radar) {
    if (r.kind !== 'deep' || !r.passed || r.verdict === null || !PASS.has(r.verdict) || !settled(r.ageDays !== null ? r.ageDays * 24 : null)) continue;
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
      locks: r.locks ?? null,
      past: r.past ?? null,
      liquidityUsd: r.liquidityUsd,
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
    const ageHours = g.bornAt != null ? (now - g.bornAt) / 3_600_000 : (seen?.ageHours ?? null);
    if (!settled(ageHours)) continue;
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
      ageHours,
      // "Spotted at $X" says nothing about WHY — prefer the reason it passed.
      // Being a day old is no reason either: STACK said so 77% below its high.
      headline: event && !/^(Spotted|Survived day 1|🎓|👥)/u.test(event) ? event : (g.why ?? seen?.headline ?? launchReason(feed, g.address)),
      locks: g.locks ?? seen?.locks ?? null,
      past: g.past ?? seen?.past ?? null,
      holdersKept: keptOf(g),
      multiple: g.lastMcap !== null && g.spottedMcap > 0 ? g.lastMcap / g.spottedMcap : null,
      deepChecked: true,
    });
  }

  // Launches: passing on what they have shown, and only while nothing is wrong.
  for (const f of feed) {
    if (out.has(f.address)) continue;
    if (f.insufficientData || f.liveState === 'DEAD' || f.liveState === 'DUMPING' || f.rugVerdict === 'HIGH') continue;
    if (!f.early || !(f.early.verdict === 'STRONG' || f.early.verdict === 'PROMISING') || !settled(f.ageMinutes !== null ? f.ageMinutes / 60 : null)) continue;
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
      locks: null,
      multiple: null,
      deepChecked: false,
    });
  }

  const ranked = [...out.values()]
    .map((p): PickRow => ({ ...p, sameName: othersNamed(names, p.address, p.symbol), early: isEarly(p.ageHours), lowCap: p.marketCapUsd !== null && p.marketCapUsd <= LOW_CAP.maxMcapUsd && p.ageHours !== null && p.ageHours < LOW_CAP.maxAgeHours }))
    .sort((a, b) => a.tier - b.tier || (b.score ?? -1) - (a.score ?? -1));
  // Early before older; in each, every rug route confirmed shut comes first, low
  // caps lead, and coins with a recycled name go to the end.
  const group = (early: boolean, locked: boolean): PickRow[] => {
    const l = ranked.filter((p) => p.early === early && fullyLocked(p) === locked);
    const list = [...l.filter((p) => p.lowCap).slice(0, max), ...l.filter((p) => !p.lowCap).slice(0, max)];
    return [...list.filter((p) => p.sameName === 0), ...list.filter((p) => p.sameName > 0)];
  };
  return [...group(true, true), ...group(true, false), ...group(false, true), ...group(false, false)];
}

/** A coin still too young to be a pick, but alive and passing everything else. */
export interface NextRow {
  address: string;
  symbol: string | null;
  ageHours: number;
  marketCapUsd: number | null;
  holders: number | null;
  sameName: number;
}

export const NEXT_MIN_HOURS = 1;

/** ⏳ 1 to 12 hours old: past the first hour, in which all 221 we followed were
 *  lost. Strongest first. Not picks. */
export function nextInLine(feed: FeedRow[], names: Map<string, Set<string>> = new Map(), max = 12): NextRow[] {
  return feed
    .filter((f) => f.early?.verdict === 'TOO_NEW' && f.ageMinutes !== null && f.ageMinutes >= NEXT_MIN_HOURS * 60 && !settled(f.ageMinutes / 60))
    .filter((f) => !f.insufficientData && f.liveState !== 'DEAD' && f.liveState !== 'DUMPING' && f.rugVerdict !== 'HIGH')
    .sort((a, b) => (b.early!.raw ?? 0) - (a.early!.raw ?? 0))
    .slice(0, max)
    .map((f) => ({ address: f.address, symbol: f.symbol, ageHours: f.ageMinutes! / 60, marketCapUsd: f.marketCapEur, holders: f.holderCount, sameName: othersNamed(names, f.address, f.symbol) }));
}

/** How many times this cap has to grow to reach a target. Arithmetic, not a forecast. */
export const timesTo = (capUsd: number | null, targetUsd = 1_000_000): number | null => (capUsd !== null && capUsd > 0 && capUsd < targetUsd / 1.5 ? targetUsd / capUsd : null);
