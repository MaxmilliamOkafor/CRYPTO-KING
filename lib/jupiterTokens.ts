/**
 * lib/jupiterTokens.ts — Jupiter Token API v2: the PRIMARY source for launches.
 *
 * pump.fun closed its frontend API to outside clients in late 2026 (the list
 * and per-coin routes are gone; the replacement answers "Client not allowed").
 * Jupiter's token API is public, keyless, covers EVERY launchpad, and answers
 * up to 100 coins per request with what the scanner needs most:
 *   - newest launches, seconds after creation          → /recent
 *   - young coins with real traction                   → /toptrending, /toporganicscore
 *   - holders, top-10 %, dev %, authorities            → audit
 *   - how many coins this dev has launched / graduated → audit.devMints / devMigrations
 *   - organic (non-bot) buyers and holder growth       → stats*
 *
 * Field meanings below were checked against live responses AND against
 * RugCheck / the chain (Dec 2026): top-10 % excludes pools and matched
 * RugCheck's independent figure to 0.1 point on 20+ coins.
 *
 * Parsing is defensive: missing or implausible → null ("unknown").
 */

import { nameKey } from './names.ts';
import { JUPITER, MOCK_MODE } from '../config.ts';
import { asNumber, asString, fetchJson, pick } from './http.ts';

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const SOL_MINT = 'So11111111111111111111111111111111111111112';

export interface JupStats {
  /** % change over the window. */
  priceChange: number | null;
  holderChange: number | null;
  volumeUsd: number | null;
  /** Volume Jupiter attributes to real people rather than bots. */
  organicVolumeUsd: number | null;
  buys: number | null;
  sells: number | null;
  traders: number | null;
  organicBuyers: number | null;
  netBuyers: number | null;
}

export interface JupToken {
  mint: string;
  symbol: string | null;
  name: string | null;
  decimals: number | null;
  twitter: string | null;
  telegram: string | null;
  website: string | null;
  dev: string | null;
  isToken2022: boolean | null;
  launchpad: string | null;
  /** true = left its bonding curve; false = still on it; null = not a launchpad coin. */
  graduated: boolean | null;
  createdMs: number | null;
  holderCount: number | null;
  priceUsd: number | null;
  marketCapUsd: number | null;
  liquidityUsd: number | null;
  mintAuthorityActive: boolean | null;
  freezeAuthorityActive: boolean | null;
  /** % of supply in the top 10 wallets, pools excluded. */
  top10Pct: number | null;
  devPct: number | null;
  /** Coins this dev has launched, including this one. */
  devLaunches: number | null;
  /** …and how many of those ever graduated. */
  devGraduated: number | null;
  /** Jupiter's own "suspicious" flag. */
  suspicious: boolean;
  /**
   * pump.fun "Mayhem mode": the platform mints a second billion to its own
   * trading bot, which then moves the price. Market cap is NOT real demand —
   * coins were observed at $2.6k "market cap" with 0.00 SOL in the curve.
   */
  mayhem: boolean;
  organicScore: number | null;
  m5: JupStats;
  h1: JupStats;
  h6: JupStats;
  h24: JupStats;
  /** 0–100 toward graduation; null when it can't be known (Mayhem, other pads). */
  curveProgressPct: number | null;
  graduatedMs: number | null;
  /** When this record was fetched. */
  at: number;
}

const pos = (v: number | null) => (v !== null && v >= 0 ? v : null);
const pct = (v: number | null) => (v !== null && v >= 0 && v <= 100 ? v : null);

function parseStats(x: unknown): JupStats {
  const n = (k: string) => asNumber(pick(x, [k]));
  const sum = (a: number | null, b: number | null) => (a === null && b === null ? null : (a ?? 0) + (b ?? 0));
  // Zero counts are left out of the answer. If the window has trades or traders
  // at all, a missing sibling IS zero ("9 buys, no sells"), not unknown.
  const zero = (v: number | null, seen: number | null) => v ?? (seen !== null ? 0 : null);
  const traders = pos(n('numTraders'));
  const buys = pos(n('numBuys'));
  const sells = pos(n('numSells'));
  return {
    priceChange: n('priceChange'),
    holderChange: n('holderChange'),
    volumeUsd: sum(n('buyVolume'), n('sellVolume')),
    organicVolumeUsd: sum(n('buyOrganicVolume'), n('sellOrganicVolume')),
    buys: zero(buys, sells),
    sells: zero(sells, buys),
    traders,
    organicBuyers: pos(n('numOrganicBuyers')),
    netBuyers: zero(n('numNetBuyers'), traders),
  };
}

/** Coins a curve starts with and is left with when it graduates (millions, virtual). */
const CURVE_START_M = 1073;
const CURVE_END_M = 279.9;

/**
 * Progress from the coins still in the curve, whatever they are sold FOR.
 * pump.fun curves are no longer priced only in SOL: of 60 live curves (Dec
 * 2026), 32 were priced in USDC, ZEC, WBTC, tokenised stocks and others, with
 * their own starting price. Working from the SOL price read those up to 31
 * points too high (91% when the chain said 60%). Jupiter's curve "liquidity" is the
 * value of the coins left, so dividing by the price gives the count itself:
 * median error 0.2 points against the curve accounts.
 */
export function curveProgressFromLiquidity(liquidityUsd: number | null, priceUsd: number | null): number | null {
  if (liquidityUsd === null || priceUsd === null || liquidityUsd <= 0 || priceUsd <= 0) return null;
  const leftM = liquidityUsd / priceUsd / 1e6;
  if (leftM > CURVE_START_M * 1.05 || leftM < CURVE_END_M * 0.95) return null; // not this curve
  const pctDone = ((30 * CURVE_START_M) / leftM - 30) / 85;
  return Math.min(100, Math.max(0, pctDone * 100));
}

/** One Jupiter token object → our shape. Pure; exported for tests. */
export function parseJupToken(x: unknown, now = Date.now()): JupToken | null {
  const mint = asString(pick(x, ['id']));
  if (!mint || !BASE58_RE.test(mint)) return null;
  const launchpad = asString(pick(x, ['launchpad']));
  const graduated = pick(x, ['graduatedPool', 'graduatedAt']) !== undefined ? true : launchpad !== null ? false : null;
  const circ = asNumber(pick(x, ['circSupply']));
  const total = asNumber(pick(x, ['totalSupply']));
  const mayhem = launchpad === 'pump.fun' && circ !== null && total !== null && circ > 0 && total / circ > 1.5;
  const created = asString(pick(x, ['createdAt'])) ?? asString(pick(x, ['firstPool.createdAt']));
  const createdMs = created ? Date.parse(created) : NaN;
  const audit = pick(x, ['audit']);
  const flag = (k: string): boolean | null => {
    const v = pick(audit, [k]);
    return typeof v === 'boolean' ? v : null;
  };
  const mintOff = flag('mintAuthorityDisabled');
  const freezeOff = flag('freezeAuthorityDisabled');

  // In Mayhem mode the platform bot's wallet is 50 points of the reported
  // figure; what's left, rescaled to the circulating half, is real people.
  const rawTop = pct(asNumber(pick(audit, ['topHoldersPercentage'])));
  const share = circ !== null && total !== null && circ > 0 ? total / circ : 1;
  const unmayhem = (v: number | null, botShare: number) =>
    v === null ? null : mayhem ? Math.min(100, Math.max(0, v - botShare) * share) : v;
  const top10Pct = unmayhem(rawTop, 50);
  // Jupiter omits the dev field once the dev holds nothing. That only reads as
  // zero when the rest of the audit is there; otherwise it's simply unknown.
  const rawDev = pct(asNumber(pick(audit, ['devBalancePercentage'])));
  const devPct = rawDev !== null ? unmayhem(rawDev, 0) : rawTop !== null ? 0 : null;
  const priceUsd = pos(asNumber(pick(x, ['usdPrice'])));
  const liquidityUsd = pos(asNumber(pick(x, ['liquidity'])));

  return {
    mint,
    symbol: asString(pick(x, ['symbol'])),
    name: asString(pick(x, ['name'])),
    decimals: asNumber(pick(x, ['decimals'])),
    twitter: asString(pick(x, ['twitter'])),
    telegram: asString(pick(x, ['telegram'])),
    website: asString(pick(x, ['website'])),
    dev: asString(pick(x, ['dev'])),
    isToken2022: asString(pick(x, ['tokenProgram'])) === null ? null : pick(x, ['tokenProgram']) === TOKEN_2022_PROGRAM,
    launchpad,
    graduated,
    createdMs: Number.isFinite(createdMs) ? createdMs : null,
    graduatedMs: Date.parse(asString(pick(x, ['graduatedAt'])) ?? '') || null,
    holderCount: pos(asNumber(pick(x, ['holderCount']))),
    priceUsd,
    marketCapUsd: pos(asNumber(pick(x, ['mcap', 'fdv']))),
    liquidityUsd,
    // Jupiter only ever sends the flag as true; a missing flag with an audit
    // present means the authority is still there.
    mintAuthorityActive: mintOff !== null ? !mintOff : pick(x, ['mintAuthority']) !== undefined ? true : null,
    freezeAuthorityActive: freezeOff !== null ? !freezeOff : pick(x, ['freezeAuthority']) !== undefined ? true : null,
    top10Pct,
    devPct,
    devLaunches: pos(asNumber(pick(audit, ['devMints']))),
    devGraduated: pick(audit, ['devMints']) !== undefined ? (pos(asNumber(pick(audit, ['devMigrations']))) ?? 0) : null,
    suspicious: flag('isSus') === true,
    mayhem,
    organicScore: asNumber(pick(x, ['organicScore'])),
    m5: parseStats(pick(x, ['stats5m'])),
    h1: parseStats(pick(x, ['stats1h'])),
    h6: parseStats(pick(x, ['stats6h'])),
    h24: parseStats(pick(x, ['stats24h'])),
    curveProgressPct:
      graduated === true ? 100 : launchpad === 'pump.fun' && !mayhem ? curveProgressFromLiquidity(liquidityUsd, priceUsd) : null,
    at: now,
  };
}

/**
 * Real (non-bot) buyers in a window. Jupiter leaves the field out both when
 * the answer is zero AND when it hasn't judged the coin yet — which is every
 * coin under an hour old. Only a coin that has been judged, or has traded for
 * a day without a single one, may read as 0.
 */
export function realBuyers(j: JupToken, w: JupStats): number | null {
  if (w.organicBuyers !== null) return w.organicBuyers;
  if (w.traders === null) return null;
  const judged = (j.organicScore ?? 0) > 0 || (j.createdMs !== null && j.at - j.createdMs >= 24 * 3_600_000);
  return judged ? 0 : null;
}

/* ── Network: keyless, batched, with host failover ─────────────────────── */

const cache = new Map<string, { j: JupToken | null; at: number }>();
const TTL_MS = 45_000;
const CACHE_MAX = 8000;

/** Each host has its own free limit: lists go to the second one first, which
 *  leaves the first for re-measuring coins. Either covers for the other. */
async function jupGet(path: string, second = false): Promise<unknown | null> {
  for (const base of second ? [...JUPITER.bases].reverse() : JUPITER.bases) {
    const json = await fetchJson(base + path);
    if (json !== null) return json;
  }
  return null;
}

function remember(list: unknown): JupToken[] {
  if (!Array.isArray(list)) return [];
  if (cache.size > CACHE_MAX) cache.clear();
  const out: JupToken[] = [];
  for (const x of list) {
    const j = parseJupToken(x);
    if (!j || j.mint === SOL_MINT) continue;
    cache.set(j.mint, { j, at: j.at });
    out.push(j);
  }
  return out;
}

/** Batch-load tokens (100 per request). Failures stay uncached. */
export async function primeJupTokens(mints: string[], fresh = false): Promise<void> {
  if (MOCK_MODE || !JUPITER.enabled) return;
  const now = Date.now();
  const need = [...new Set(mints)].filter((m) => {
    if (!BASE58_RE.test(m)) return false;
    const hit = cache.get(m);
    return fresh || !hit || now - hit.at > TTL_MS;
  });
  for (let i = 0; i < need.length; i += 100) {
    const chunk = need.slice(i, i + 100);
    const list = await jupGet(`/tokens/v2/search?query=${chunk.join(',')}`);
    if (!Array.isArray(list)) continue;
    const got = new Set(remember(list).map((j) => j.mint));
    for (const m of chunk) if (!got.has(m)) cache.set(m, { j: null, at: Date.now() }); // a real "not indexed"
  }
}

/** Cached token only — never touches the network. undefined = not loaded. */
export function peekJupToken(mint: string): JupToken | null | undefined {
  return cache.get(mint)?.j;
}

export async function getJupToken(mint: string, fresh = false): Promise<JupToken | null> {
  await primeJupTokens([mint], fresh);
  return cache.get(mint)?.j ?? null;
}

/** The ~30 newest tokens on Solana, seconds old. null = request failed. */
export async function fetchJupRecent(): Promise<JupToken[] | null> {
  if (MOCK_MODE || !JUPITER.enabled) return null;
  const list = await jupGet('/tokens/v2/recent', true);
  return Array.isArray(list) ? remember(list) : null;
}

/** Tokens with traction right now (100 per list). [] on failure. */
export async function fetchJupList(list: string): Promise<JupToken[]> {
  if (MOCK_MODE || !JUPITER.enabled) return [];
  return remember(await jupGet(`/tokens/v2/${list}?limit=100`, true));
}

/** Coins with exactly this symbol, biggest first. null = could not look. */
export async function fetchSameName(symbol: string): Promise<JupToken[] | null> {
  if (MOCK_MODE || !JUPITER.enabled) return null;
  const list = await jupGet(`/tokens/v2/search?query=${encodeURIComponent(symbol)}`, true);
  return Array.isArray(list) ? sameName(remember(list), symbol) : null;
}

export function sameName(list: JupToken[], symbol: string): JupToken[] {
  const want = nameKey(symbol);
  return list.filter((t) => nameKey(t.symbol) === want).sort((a, b) => (b.marketCapUsd ?? 0) - (a.marketCapUsd ?? 0));
}

/** Test hook. */
export function resetJupCache(): void {
  cache.clear();
}
