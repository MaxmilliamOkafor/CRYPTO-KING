/**
 * lib/geckoClient.ts — GeckoTerminal public API (keyless): daily price history.
 *
 * Everything else the scanner reads is a snapshot. Judging whether a coin can
 * be HELD needs its history: did it survive its first crashes, is it making
 * higher lows. Limit is ~30 calls/min, so only deep checks of coins old enough
 * to have daily candles use it. Unexpected shapes read as unknown.
 */

import { GECKO, MOCK_MODE } from '../config.ts';
import { asNumber, fetchJson, pick } from './http.ts';

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** One daily candle, oldest → newest after normalisation. USD. */
export interface Candle {
  /** Unix seconds (start of the day). */
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  /** USD volume traded that day. */
  v: number;
}

/** Daily candles for a pool, oldest first. null = unavailable. */
export async function fetchDailyCandles(poolAddress: string, days = GECKO.historyDays): Promise<Candle[] | null> {
  if (MOCK_MODE || !GECKO.enabled || !BASE58_RE.test(poolAddress)) return null;
  const url = `${GECKO.baseUrl}/networks/solana/pools/${poolAddress}/ohlcv/day?aggregate=1&limit=${days}&currency=usd`;
  return parseCandles(await fetchJson(url, undefined, { missOk: true })); // 404 = pool not indexed yet
}

/** Hourly candles since the pool opened (about 41 days fit), oldest first. */
export async function fetchHourlyCandles(poolAddress: string): Promise<Candle[] | null> {
  if (MOCK_MODE || !GECKO.enabled || !BASE58_RE.test(poolAddress)) return null;
  return parseCandles(await fetchJson(`${GECKO.baseUrl}/networks/solana/pools/${poolAddress}/ohlcv/hour?aggregate=1&limit=1000&currency=usd`, undefined, { missOk: true }));
}

/** GeckoTerminal OHLCV body → candles. Shape: data.attributes.ohlcv_list = [[t,o,h,l,c,v], …] newest-first. */
export function parseCandles(json: unknown): Candle[] | null {
  const list = pick(json, ['data.attributes.ohlcv_list']);
  if (!Array.isArray(list)) return null;
  const out: Candle[] = [];
  for (const row of list) {
    if (!Array.isArray(row) || row.length < 6) continue;
    const [t, o, h, l, c, v] = row.map((x: unknown) => asNumber(x));
    if (t === null || o === null || h === null || l === null || c === null || v === null) continue;
    if (h <= 0 || l <= 0 || c <= 0) continue; // a zero price is a bad row, not a real candle
    out.push({ t, o, h, l, c, v });
  }
  if (out.length === 0) return null;
  out.sort((a, b) => a.t - b.t);
  // De-duplicate days (keep the last row per timestamp).
  const byDay = new Map<number, Candle>();
  for (const k of out) byDay.set(k.t, k);
  return [...byDay.values()];
}
