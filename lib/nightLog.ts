/**
 * lib/nightLog.ts — did the overnight list keep its word? Pure.
 *
 * Every coin that appears on the list is written down with its market cap, once
 * a day at most, and looked up again 8 and 24 hours later. The list then shows
 * its own record: how many were up, the average, and how many halved. The log
 * only counts what was listed at the time, so a coin that dies stays in it.
 */

export interface NightEntry {
  address: string;
  symbol: string | null;
  at: number;
  mcap: number;
  /** Which list it was on. */
  list: string;
  /** hours → market cap then ÷ when listed. 0 = dead, null = the browser was closed at the time. */
  after: Record<string, number | null>;
}

export const NIGHT_LOG = { hours: [8, 24] as const, everyHours: 24, max: 1_500 };

const H = 3_600_000;

/** Write down what is listed now. Changes nothing for a coin noted within the last day. */
export function noteListed(log: NightEntry[], rows: Array<{ address: string; symbol: string | null; marketCapUsd: number }>, list: string, now: number, c = NIGHT_LOG): NightEntry[] {
  const recent = new Set(log.filter((e) => e.list === list && now - e.at < c.everyHours * H).map((e) => e.address));
  const add = rows.filter((r) => !recent.has(r.address) && r.marketCapUsd > 0).map((r): NightEntry => ({ address: r.address, symbol: r.symbol, at: now, mcap: r.marketCapUsd, list, after: {} }));
  return add.length ? [...add, ...log].slice(0, c.max) : log;
}

/** The check due for this entry, if any. More than a quarter late = missed. */
export function nightDue(e: NightEntry, now: number, c = NIGHT_LOG): { hours: number; missed: boolean } | null {
  for (const h of c.hours) {
    if (String(h) in e.after) continue;
    const late = now - e.at - h * H;
    if (late < 0) return null;
    return { hours: h, missed: late > h * H * 0.25 };
  }
  return null;
}

export interface NightScore {
  hours: number;
  checked: number;
  up: number;
  halved: number;
  /** Average of market cap then ÷ when listed: what equal amounts in each would have become, before fees. */
  average: number;
}

export function nightScore(log: NightEntry[], list: string, hours: number): NightScore | null {
  const v = log.filter((e) => e.list === list).map((e) => e.after[String(hours)]).filter((x): x is number => typeof x === 'number');
  if (v.length === 0) return null;
  return { hours, checked: v.length, up: v.filter((x) => x > 1).length, halved: v.filter((x) => x < 0.5).length, average: v.reduce((a, b) => a + b, 0) / v.length };
}
