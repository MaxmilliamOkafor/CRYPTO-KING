/**
 * lib/liveSeries.ts — the last hour of one followed coin. Pure.
 *
 * Fine-grained for the last two minutes, one point per 15 seconds before that,
 * so an hour of a coin watched every second stays small.
 */

import { LIVE } from '../config.ts';
import type { LiveTick } from './signals.ts';
import type { GemSnapshot } from './types.ts';

export interface LiveSeries {
  ticks: LiveTick[];
  /** A price that jumped too far to believe on one reading. */
  odd: { mcap: number; t: number } | null;
}

export const emptySeries = (): LiveSeries => ({ ticks: [], odd: null });

/** More than this many times up or down between two readings needs a second one. */
const JUMP = 3;

/** Add a measurement. Impossible-looking prices wait for a second opinion. */
export function addTick(s: LiveSeries, tick: LiveTick, c = LIVE): void {
  const t = { ...tick };
  if (t.mcap !== null && t.mcap > 0) {
    let last: number | null = null;
    for (let i = s.ticks.length - 1; i >= 0 && last === null; i--) last = s.ticks[i].mcap;
    const jump = last !== null && last > 0 ? Math.max(t.mcap / last, last / t.mcap) : 1;
    if (jump > JUMP) {
      const agrees = s.odd !== null && Math.max(t.mcap / s.odd.mcap, s.odd.mcap / t.mcap) < 1.3;
      if (!agrees) {
        s.odd = { mcap: t.mcap, t: t.t };
        t.mcap = null;
      } else s.odd = null;
    } else s.odd = null;
  }
  s.ticks.push(t);
  thin(s, t.t, c);
}

function thin(s: LiveSeries, now: number, c: typeof LIVE): void {
  const fineFrom = now - c.fineMs;
  const out: LiveTick[] = [];
  for (const x of s.ticks) {
    if (x.t < now - c.keepMs) continue;
    const prev = out[out.length - 1];
    // Merge into the previous point of the same 15 seconds, newest value wins.
    if (prev && x.t < fineFrom && Math.floor(prev.t / c.coarseStepMs) === Math.floor(x.t / c.coarseStepMs)) {
      out[out.length - 1] = {
        t: x.t,
        mcap: x.mcap ?? prev.mcap,
        liquidity: x.liquidity ?? prev.liquidity,
        holders: x.holders ?? prev.holders,
        devPct: x.devPct ?? prev.devPct,
        buys: x.buys ?? prev.buys,
        sells: x.sells ?? prev.sells,
        netBuyers: x.netBuyers ?? prev.netBuyers,
      };
    } else out.push(x);
  }
  s.ticks = out;
}

/** What the scanner already measured, so a coin isn't judged from zero. */
export function fromHistory(h: GemSnapshot[], now: number, c = LIVE): LiveSeries {
  const s = emptySeries();
  for (const x of h) {
    if (x.at < now - c.keepMs || x.at > now || x.dead) continue;
    s.ticks.push({ t: x.at, mcap: x.mcap, liquidity: x.liquidity, holders: x.holders, devPct: null, buys: null, sells: null, netBuyers: null });
  }
  return s;
}

/** About `n` evenly spaced market caps for a sparkline. */
export function sparkline(s: LiveSeries, n = 40): number[] {
  const p = s.ticks.filter((x) => x.mcap !== null && x.mcap > 0);
  if (p.length < 2) return [];
  const from = p[0].t;
  const step = Math.max(1, (p[p.length - 1].t - from) / (n - 1));
  const out: number[] = [];
  let i = 0;
  for (let k = 0; k < n; k++) {
    while (i + 1 < p.length && p[i + 1].t <= from + k * step + 1) i++;
    out.push(p[i].mcap!);
  }
  return out;
}
