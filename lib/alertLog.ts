/**
 * lib/alertLog.ts — did the alerts turn out right? Pure.
 *
 * Every alert is stored with the market cap at that moment and compared with
 * the price 15 minutes, 1 hour, 6 hours and a day later. A warning was right
 * when the price was lower afterwards; an entry or dip call when it was higher.
 */

import { LIVE } from '../config.ts';
import type { CallKind } from './signals.ts';

export interface AlertEntry {
  id: string;
  address: string;
  symbol: string | null;
  kind: CallKind;
  rule: string;
  title: string;
  at: number;
  mcap: number;
  /** minutes after the alert → market cap then ÷ at the alert (0 = dead, null = couldn't be measured in time). */
  after: Record<string, number | null>;
}

const isWarning = (k: CallKind) => k === 'EXIT' || k === 'WARN';

/** 3.2.0 logged stops and holder losses as EXIT, and two alerts that no longer exist. */
export function upgradeLog(log: AlertEntry[]): AlertEntry[] {
  return log
    .filter((e) => e.rule !== 'pressure' && e.rule !== 'collapse')
    .map((e) => (e.kind !== 'EXIT' || e.rule === 'drained' ? e : { ...e, kind: e.rule === 'stop' || e.rule === 'trail' ? ('LIMIT' as const) : ('WARN' as const) }));
}

/** Which check is due for this entry now, if any. Late ones are given up on. */
export function dueCheck(e: AlertEntry, now: number, mins: readonly number[] = LIVE.checkAfterMinutes): { min: number; missed: boolean } | null {
  for (const m of mins) {
    if (String(m) in e.after) continue;
    const late = now - (e.at + m * 60_000);
    if (late < 0) return null;
    // The browser was closed: a price hours later says nothing about "after 15 minutes".
    return { min: m, missed: late > Math.max(10, m * 0.25) * 60_000 };
  }
  return null;
}

export interface AlertScore {
  kind: CallKind;
  minutes: number;
  measured: number;
  right: number;
  /** Median move after the alert, in %. */
  medianPct: number;
}

/** Track record per kind of alert, at the horizon with the most to say. */
export function scoreAlerts(log: AlertEntry[], minutes = 60): AlertScore[] {
  const out: AlertScore[] = [];
  for (const kind of ['EXIT', 'WARN', 'DIP', 'ENTRY'] as const) {
    const r = log
      .filter((e) => e.kind === kind)
      .map((e) => e.after[String(minutes)])
      .filter((v): v is number => typeof v === 'number')
      .sort((a, b) => a - b);
    if (!r.length) continue;
    const mid = r.length >> 1;
    const med = r.length % 2 ? r[mid] : (r[mid - 1] + r[mid]) / 2;
    out.push({ kind, minutes, measured: r.length, right: r.filter((v) => (isWarning(kind) ? v < 1 : v > 1)).length, medianPct: (med - 1) * 100 });
  }
  return out;
}
