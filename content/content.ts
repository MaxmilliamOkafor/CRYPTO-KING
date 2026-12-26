/**
 * content/content.ts — token detection + shadow-DOM overlay on GMGN.AI
 * (and pump.fun coin pages).
 *
 * Ground rules honored here:
 *  - All SCORING and non-GMGN network calls happen in the background worker.
 *    The one deliberate exception: on gmgn.ai we fetch GMGN's own same-origin
 *    endpoints from the page, because they sit behind Cloudflare and only
 *    respond to requests carrying the page's session cookies — a background
 *    fetch gets challenged. We fetch the raw JSON here and forward it to the
 *    background, which does all parsing, merging and scoring. No keys, no
 *    writes, no wallet access — strictly reads of data GMGN already served us.
 *  - The overlay lives inside a closed shadow root on a fixed-position host
 *    element appended to <body>, so host-page CSS can't leak in and we can't
 *    break GMGN's layout.
 *  - Both sites are SPAs: we watch location.href on an interval (content
 *    scripts can't reliably hook the page's history in the isolated world)
 *    and re-detect the token on every route change.
 *
 * Detection order: URL first (GMGN /sol/token/<addr>, pump.fun /coin/<addr>),
 * then DOM fallback (Solscan links near the token header).
 */

import { DISCLAIMER, EARLY_GEM, EXIT_REALITY, INLINE_BADGES, LIVE_FEED, MOCK_MODE, PRICES } from '../config.ts';
import { gemBackgroundCheck } from '../lib/gemCriteria.ts';
import { checkLocks, summarizeLocks, poolIcon, poolIconText, type PoolIcon } from '../lib/locks.ts';
import { belowHigh, EARLY_MAX_HOURS, stillSmall, timesTo, type NextRow, type PickRow } from '../lib/picks.ts';
import type { OvernightRow } from '../lib/overnight.ts';
import type { NightScore } from '../lib/nightLog.ts';
import { fmtPrice, priceTitle } from '../lib/price.ts';
import { payout, timesForPayout, type MillionRow } from '../lib/millionaire.ts';
import { SETTLE_HOURS, TOO_NEW_META, type Youth } from '../lib/youth.ts';
import { computeKingGrade, gradeBlurb, gradeColors, gradeLabel } from '../lib/kingGrade.ts';
import { assessEarlyGem, EARLY_VERDICT_META, GEM_STAGE_META } from '../lib/earlyGem.ts';
import { LONG_HOLD_TIER_META } from '../lib/longHold.ts';
import { planPosition, type SizingStage } from '../lib/sizing.ts';
import {
  matchFirst,
  MINT_HREF_RES,
  PAIR_HREF_RES,
  pairLinksAreSolana as pairLinksAreSolanaFor,
} from '../lib/linkTargets.ts';
import { assessExitReality } from '../lib/exitReality.ts';
import { assessLiveState, LIVE_STATE_META } from '../lib/liveState.ts';
import { assessRugPotential, RUG_VERDICT_META } from '../lib/rugPotential.ts';
import { xMonitorQuery, xSearchUrl } from '../lib/twitterClient.ts';
import { fetchGmgnRaw, type GmgnRaw } from '../lib/gmgnClient.ts';
import { createLivePane, LIVE_PANE_HTML, LIVE_STYLES, positionForm } from './liveView.ts';
import type {
  AnalyzeResponse,
  EarlyVerdict,
  FeedRow,
  LiveFeedResponse,
  GemsResponse,
  HealthResponse,
  LongHoldResponse,
  LongHoldResult,
  PicksResponse,
  KnownPrices,
  PoolIcons,
  PricesResponse,
  RadarRow,
  RadarResponse,
  QualityResult,
  ResolvePairsResponse,
  RiskResult,
  SettingsResponse,
  Signal,
  TokenAnalysis,
  WatchlistResponse,
  SameNameResponse,
  XBuzzResponse,
} from '../lib/types.ts';

const BASE58 = '[1-9A-HJ-NP-Za-km-z]{32,44}';
const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const URL_PATTERNS = [
  new RegExp(`/sol/token/(${BASE58})(?:[/?#]|$)`), // gmgn.ai
  new RegExp(`/coin/(${BASE58})(?:[/?#]|$)`), // pump.fun
];

const isDextools = (): boolean => location.hostname.endsWith('dextools.io');
const solanaPairRoute = (): boolean => pairLinksAreSolanaFor(location.hostname, location.pathname);

/* ── Pair → mint resolution (shared by inline badges and the page scan) ──
 * Tri-state with a bounded retry: a pair that DexScreener hasn't indexed yet
 * (very common on a LIVE NEW PAIRS page — the pool is seconds old) used to be
 * cached as a permanent failure on the first miss and never looked at again.
 */
type PairEntry = { state: 'pending' | 'done' | 'failed'; mint?: string; liquidityUsd?: number | null; attempts: number };
const pairState = new Map<string, PairEntry>();
const PAIR_MAX_ATTEMPTS = 4;

/** Pairs we should ask about right now (never in flight, never exhausted). */
function pairsToResolve(found: string[]): string[] {
  const out: string[] = [];
  for (const p of found) {
    const e = pairState.get(p);
    if (!e) out.push(p);
    else if (e.state === 'failed' && e.attempts < PAIR_MAX_ATTEMPTS) out.push(p);
  }
  return [...new Set(out)];
}

/** Resolve pair addresses → base-token mints. Returns only what resolved. */
async function resolvePairMints(pairs: string[]): Promise<Map<string, string>> {
  const ask = pairsToResolve(pairs);
  const known = new Map<string, string>();
  for (const p of pairs) {
    const e = pairState.get(p);
    if (e?.state === 'done' && e.mint) known.set(p, e.mint);
  }
  if (ask.length === 0) return known;

  for (const p of ask) {
    const prev = pairState.get(p);
    pairState.set(p, { state: 'pending', attempts: (prev?.attempts ?? 0) + 1 });
  }
  const res = await new Promise<ResolvePairsResponse | undefined>((resolve) => {
    chrome.runtime.sendMessage({ type: 'RESOLVE_PAIRS', pairAddresses: ask }, (r: ResolvePairsResponse | undefined) =>
      resolve(r),
    );
  });
  for (const p of ask) {
    const tok = res?.ok ? res.tokens[p] : undefined;
    const attempts = pairState.get(p)?.attempts ?? 1;
    if (tok?.address) {
      pairState.set(p, { state: 'done', mint: tok.address, liquidityUsd: tok.liquidityUsd ?? null, attempts });
      known.set(p, tok.address);
      if (tok.symbol && !symbolHints.has(tok.address)) symbolHints.set(tok.address, tok.symbol.toUpperCase());
    } else {
      // Not indexed yet → retry on a later sweep instead of dying silently.
      pairState.set(p, { state: 'failed', attempts });
    }
  }
  return known;
}

let currentAddress: string | null = null;
let lastHref = '';
let view: 'none' | 'home' | 'token' = 'none';

/* ── Address detection ─────────────────────────────────────────────────── */

function addressFromUrl(): string | null {
  for (const re of URL_PATTERNS) {
    const m = location.pathname.match(re);
    if (m) return m[1];
  }
  // A DEXTools pair-explorer URL ends in a base58 PAIR address, not a mint —
  // scanning it as a token returns garbage, so it is handled separately by
  // detect() (resolved through DexScreener first).
  if (isDextools()) return null;
  // Fallback: a bare base58 mint as the last path segment (some pump.fun routes).
  const seg = location.pathname.split('/').filter(Boolean).pop() ?? '';
  return BASE58_RE.test(seg) ? seg : null;
}

/** The PAIR address in a DEXTools pair-explorer URL, if we're on one. */
function pairFromUrl(): string | null {
  return matchFirst(PAIR_HREF_RES, location.pathname);
}

/** DOM fallback: a Solscan token link near the header is the most stable anchor. */
function addressFromDom(): string | null {
  const link = document.querySelector<HTMLAnchorElement>('a[href*="solscan.io/token/"]');
  const m = link?.href.match(new RegExp(`solscan\\.io/token/(${BASE58})`));
  return m ? m[1] : null;
}

/** React to the current page. Auto-scan ONLY when the URL itself is a token
 *  page, and only ONCE per navigation — never from stray DOM links (that used
 *  to hijack the panel into scanning a random coin off the page), and never
 *  re-hijacking after the user clicks "← Scan another token". */
let lastAutoScanned: string | null = null;

function detect(): void {
  if (collapsed) return; // user minimized us; don't pop back open on navigation
  const urlAddr = addressFromUrl();

  if (urlAddr && urlAddr !== lastAutoScanned) {
    lastAutoScanned = urlAddr; // one auto-scan per navigation to this token
    view = 'token';
    void analyze(urlAddr);
    return;
  }

  // DEXTools pair-explorer: the URL holds a POOL address. Resolve it to the
  // base token first, then auto-scan exactly like a token page.
  const urlPair = solanaPairRoute() ? pairFromUrl() : null;
  if (urlPair && urlPair !== lastAutoScanned) {
    lastAutoScanned = urlPair; // one attempt per navigation, resolved or not
    void resolvePairMints([urlPair]).then((map) => {
      const mint = map.get(urlPair);
      if (!mint || collapsed || pairFromUrl() !== urlPair) return;
      view = 'token';
      void analyze(mint);
    });
    // fall through to the home view meanwhile — never leave the panel blank
  }

  // Everything else (list pages, or the user navigated back home on a token
  // page) → keep/show the home view; user scans coins by clicking, only.
  if (view === 'token') return; // a card is showing (auto or user-chosen); leave it alone
  if (view !== 'home') {
    view = 'home';
    currentAddress = null;
    renderHome();
  } else if (!scanning) {
    void scanPage(); // infinite-scroll may have loaded more coins; pick them up (no re-render)
  }
}

/**
 * Ask the background to analyze one token. On gmgn.ai (live mode) we first grab
 * GMGN's same-origin JSON with the page's cookies and forward it; failures
 * degrade to null so the background falls back to its own fetch and unfetchable
 * checks become honest "data unavailable" — never a faked score.
 * `lite` limits GMGN to a single call (used for bulk page scans).
 */
async function requestAnalysis(address: string, lite = false): Promise<AnalyzeResponse> {
  let rawGmgn: GmgnRaw | undefined;
  if (!MOCK_MODE && !lite && location.hostname.endsWith('gmgn.ai')) {
    try {
      rawGmgn = await fetchGmgnRaw(address, lite);
    } catch {
      rawGmgn = undefined;
    }
  }
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: 'ANALYZE_TOKEN', address, rawGmgn, lite }, (res: AnalyzeResponse | undefined) => {
      if (chrome.runtime.lastError || !res) resolve({ ok: false, error: 'Risk data unavailable.' });
      else resolve(res);
    });
  });
}

/** Scan a single token and show its full card. */
async function analyze(address: string, _manual = false): Promise<void> {
  stopLiveFeed(); // we're leaving the home/live view
  view = 'token'; // set here (not just in detect) so feed-row clicks count too
  currentAddress = address;
  showLoading(address);
  const res = await requestAnalysis(address, false);
  if (address !== currentAddress) return; // superseded by another scan/navigation
  if (!res.ok) {
    showError(res.error);
    return;
  }
  render(res.analysis, res.risk, res.quality, res.mock);
}

/* ── Persistent on-page assistant (shadow DOM) ─────────────────────────── */

let host: HTMLDivElement | null = null;
let shadow: ShadowRoot | null = null;
let collapsed = false;

const STYLES = `
  :host { all: initial; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  .wrap {
    position: fixed; bottom: 16px; right: 16px; z-index: 2147483000;
    font: 13px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif;
  }
  .card {
    width: 430px; max-width: calc(100vw - 32px);
    max-height: calc(100vh - 24px);
    display: flex; flex-direction: column;
    background: #16181d; color: #e6e8ee;
    border: 1px solid #2c303a; border-radius: 14px;
    box-shadow: 0 10px 34px rgba(0,0,0,.5);
    overflow: hidden;
  }
  .body { flex: 1 1 auto; overflow-y: auto; overflow-x: hidden; }
  .titlebar { flex: 0 0 auto; }
  .titlebar {
    display: flex; align-items: center; gap: 8px; padding: 9px 10px 9px 12px;
    background: linear-gradient(90deg,#1d2027,#16181d); border-bottom: 1px solid #2c303a;
  }
  .crown { font-size: 15px; }
  .title { font-weight: 800; font-size: 12.5px; letter-spacing: .04em; flex: 1; }
  .title small { font-weight: 500; color: #8a91a0; letter-spacing: 0; }
  .mock { font-size: 9.5px; color: #ffb224; border: 1px solid #ffb224; border-radius: 4px; padding: 1px 5px; }
  button { background: none; border: none; color: #9aa1af; cursor: pointer; font: inherit; }
  button:hover { color: #fff; }
  .icon-btn { font-size: 15px; line-height: 1; padding: 2px 5px; border-radius: 6px; }
  .icon-btn:hover { background: #2a2f3e; }
  .body { padding: 12px; }
  /* home / scan box */
  .home-hint { color: #9aa1af; margin-bottom: 8px; }
  .scan-row { display: flex; gap: 6px; }
  .scan-row input {
    flex: 1; min-width: 0; background: #1c1f26; color: #e6e8ee;
    border: 1px solid #2c303a; border-radius: 8px; padding: 8px 10px; font: inherit; font-size: 12px;
  }
  .scan-row input::placeholder { color: #6b7280; }
  .scan-btn {
    background: #2f6df6; color: #fff; border-radius: 8px; padding: 8px 12px; font-weight: 700; font-size: 12px;
  }
  .scan-btn:hover { background: #4a82ff; color: #fff; }
  .home-note { color: #6b7280; font-size: 11px; margin-top: 8px; }
  /* result */
  .head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
  .badge { font-weight: 700; font-size: 11px; letter-spacing: .04em; padding: 3px 8px; border-radius: 999px; white-space: nowrap; }
  .score { font-weight: 800; font-size: 18px; }
  .sym { color: #cfd3dc; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
  .top-reason { color: #c8cdd8; margin-bottom: 8px; }
  .row { display: flex; justify-content: space-between; align-items: center; }
  .details-btn { color: #7aa2ff; font-size: 12px; }
  .back-btn { color: #7aa2ff; font-size: 12px; padding: 2px 0; }
  .x-row { display: flex; gap: 10px; flex-wrap: wrap; }
  .x-link { color: #7aa2ff; text-decoration: none; font-size: 12px; }
  .x-link:hover { text-decoration: underline; }
  .x-warn { color: #ffb076; font-size: 11px; }
  .x-icon { flex: none; text-decoration: none; font-size: 13px; padding: 3px 5px; border-radius: 6px; color: #8a91a0; }
  .x-icon.has { color: #7aa2ff; }
  .x-icon:hover { background: #2a2f3e; color: #fff; }
  .rug-banner { display: flex; flex-direction: column; gap: 2px; padding: 7px 10px; border-radius: 8px; margin-bottom: 8px; font-size: 11.5px; }
  .rug-banner span { font-weight: 400; opacity: .92; }
  .watch-btn { color: #ffc83c; font-size: 12px; padding: 2px 6px; border: 1px solid #4d3f1e; border-radius: 6px; }
  .watch-btn:hover { border-color: #ffc83c; }
  .watch-btn:disabled { opacity: .7; cursor: default; }
  .panel { border-top: 1px solid #2c303a; margin-top: 10px; padding-top: 10px; max-height: 48vh; overflow-y: auto; }
  .panel h4, .lh-box h4 { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: #9aa1af; margin: 8px 0 4px; }
  .panel h4:first-child { margin-top: 0; }
  .panel li, .lh-box li { list-style: none; padding: 2px 0; display: flex; gap: 6px; font-size: 11px; }
  .lh-box ul { padding: 0; }
  .pts { font-weight: 700; min-width: 30px; text-align: right; }
  .pts.bad { color: #ff8589; } .pts.good { color: #6fd08c; }
  .gap { color: #8a91a0; font-style: italic; }
  .links { display: flex; gap: 12px; margin-top: 8px; }
  .links a { color: #7aa2ff; text-decoration: none; font-size: 12px; }
  .disclaimer { margin-top: 10px; padding-top: 8px; border-top: 1px solid #2c303a; color: #8a91a0; font-size: 10.5px; }
  .spin { display: inline-block; width: 14px; height: 14px; border: 2px solid #3a3f4c; border-top-color: #7aa2ff; border-radius: 50%; animation: r 0.8s linear infinite; vertical-align: middle; }
  @keyframes r { to { transform: rotate(360deg); } }
  .muted { color: #9aa1af; }
  /* collapsed floating button */
  .fab {
    position: relative;
    width: 46px; height: 46px; border-radius: 50%;
    background: linear-gradient(135deg,#2f6df6,#1b3fae); color: #fff;
    box-shadow: 0 8px 24px rgba(0,0,0,.5); display: flex; align-items: center; justify-content: center;
    font-size: 22px; cursor: pointer; border: 1px solid #3a5bd0;
  }
  .fab:hover { filter: brightness(1.1); }
  @keyframes gemPulse {
    0%, 100% { box-shadow: 0 0 0 0 rgba(255,200,60,.65); }
    50% { box-shadow: 0 0 14px 5px rgba(255,200,60,.25); }
  }
  .fab.gem-alert { border-color: #ffc83c; animation: gemPulse 1.2s infinite; }
  .fab-badge {
    position: absolute; top: -4px; right: -4px;
    min-width: 18px; height: 18px; border-radius: 999px;
    background: #ffc83c; color: #1b1b18; font: 800 11px/18px system-ui, sans-serif;
    text-align: center; padding: 0 4px; border: 1px solid #b8860b;
  }
  .scan-item.gem {
    border: 1px solid #b8860b; border-radius: 8px;
    background: linear-gradient(90deg, #251f0e, #1a1d24);
    animation: gemPulse 1.8s infinite;
  }
  .scan-item.gem:hover { background: linear-gradient(90deg, #2c2510, #1e222b); }
  /* page scan list */
  .scan-section { margin-top: 12px; border-top: 1px solid #2c303a; padding-top: 10px; }
  .scan-head { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
  .scan-head .t { font-weight: 700; font-size: 11.5px; letter-spacing: .04em; flex: 1; color: #cfd3dc; }
  .scan-head .rescan { color: #7aa2ff; font-size: 11px; }
  .scan-status { color: #8a91a0; font-size: 11px; margin-bottom: 6px; }
  .scanlist { max-height: calc(100vh - 292px); overflow-y: auto; margin: 0 -4px; }
  .scan-item {
    display: flex; align-items: center; gap: 8px; padding: 6px 6px; border-radius: 8px; cursor: pointer;
  }
  .scan-item:hover { background: #1c1f26; }
  .mini-badge { font-weight: 800; font-size: 10px; letter-spacing: .03em; padding: 2px 6px; border-radius: 6px; min-width: 58px; text-align: center; flex: 0 0 auto; white-space: nowrap; }
  /* Rows must never be wider than the panel: chips wrap onto a second line and
     the reason wraps to two — the old nowrap rows pushed the whole panel into
     a horizontal scrollbar and hid the last chips. */
  .si-main { flex: 1 1 0; min-width: 0; overflow: hidden; }
  .si-sym { font-weight: 700; font-size: 12px; display: flex; align-items: center; flex-wrap: wrap; gap: 3px 6px; }
  .si-reason { color: #9aa1af; font-size: 10.5px; line-height: 1.35; margin-top: 1px; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .scan-item > .copy, .scan-item > a { flex: 0 0 auto; }
  .replica { background: #4a1d1d; color: #ff9b9b; border: 1px solid #7a2e2e; font-size: 9px; font-weight: 700; padding: 1px 5px; border-radius: 5px; letter-spacing: .02em; }
  .tabs { display: flex; gap: 2px; margin: -4px -4px 10px; padding: 3px; background: #10131a; border: 1px solid #262b36; border-radius: 10px; position: sticky; top: -12px; z-index: 5; }
  .tab { flex: 1 1 0; padding: 6px 2px; border-radius: 7px; font: 700 11px/1.2 system-ui, sans-serif; color: #9aa1af; background: transparent; border: 0; cursor: pointer; white-space: nowrap; }
  .tab.wide { flex: 1 1 100%; font-size: 12px; } .tabs { flex-wrap: wrap; }
  .pay { display: block; margin-top: 3px; font-size: 11px; color: #cfd6e4; } .pay b { color: #ffd76a; }
  .tab:hover { color: #e6e8ee; background: #1a1e27; }
  .tab.on { color: #1b1b18; background: #d4a017; }
  .tab-n { display: inline-block; min-width: 0; margin-left: 4px; padding: 0 5px; border-radius: 8px; background: rgba(0,0,0,.28); font-size: 10px; }
  .tab-n:empty { display: none; }
  .pane { display: none; }
  .pane.on { display: block; }
  .pane > .scan-section:first-child { margin-top: 0; border-top: 0; padding-top: 0; }
  .picks-status, .million-status, .radar-status { color: #9aa1af; font-size: 11px; margin: 4px 0 6px; }
  .health { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 9px; margin-top: 12px; padding-top: 8px; border-top: 1px solid #2c303a; font-size: 10px; color: #8a91a0; }
  .h-title { font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: #6f7686; }
  .h-item { display: inline-flex; align-items: center; gap: 4px; cursor: help; }
  .h-dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
  .health-note { display: none; margin-top: 5px; padding: 5px 8px; border-radius: 6px; background: #2a2110; border: 1px solid #4a3a16; color: #f0d48a; font-size: 10.5px; line-height: 1.4; }
  .size-line { margin-top: 6px; padding: 6px 8px; border-radius: 7px; background: #141a24; border: 1px solid #263246; font-size: 11px; }
  .size-line b { color: #9fd0ff; }
  .size-line ul { margin: 3px 0 0; padding: 0; }
  .size-line li { list-style: none; color: #9aa1af; font-size: 10.5px; padding: 1px 0; }
  .pf-line { font-size: 11px; color: #cfd3dc; margin: 2px 0 6px; line-height: 1.6; }
  .pf-chip { display: inline-block; padding: 0 6px; border-radius: 5px; margin-right: 3px; font-size: 10.5px; }
  .pf-chip.up { background: #1f3d2a; color: #9be3b0; } .pf-chip.down { background: #3d1f1f; color: #ffb3b3; }
  .lh-tier { font-size: 9.5px; font-weight: 800; letter-spacing: .03em; padding: 1px 6px; border-radius: 5px; white-space: nowrap; }
  .lh-box { margin-top: 10px; padding: 9px 10px; border: 1px solid #3a3320; border-radius: 9px; background: #17150f; }
  .lh-box.muted { border-color: #2c303a; background: transparent; color: #8a91a0; font-size: 11px; }
  .lh-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .lh-score { font-size: 18px; font-weight: 800; }
  .lh-lead { font-size: 11.5px; margin: 5px 0 2px; color: #d8dbe2; }
  .lh-box details summary { cursor: pointer; font-size: 11px; color: #7aa2ff; margin-top: 4px; }
  .lh-pillar { margin-top: 8px; }
  .lh-row { display: flex; justify-content: space-between; font-size: 11px; font-weight: 700; }
  .lh-bar { height: 4px; background: #2c303a; border-radius: 3px; overflow: hidden; margin: 3px 0; }
  .lh-bar > div { height: 100%; }
  .lh-pillar ul { margin: 2px 0 0; }
  .scan-empty { color: #8a91a0; font-size: 11.5px; font-style: italic; padding: 4px; }
  /* live feed */
  .live-section { margin-bottom: 4px; }
  .live-dot { width: 8px; height: 8px; border-radius: 50%; background: #ff4d4d; box-shadow: 0 0 0 0 rgba(255,77,77,.6); animation: pulse 1.6s infinite; }
  @keyframes pulse { 0% { box-shadow: 0 0 0 0 rgba(255,77,77,.6); } 70% { box-shadow: 0 0 0 6px rgba(255,77,77,0); } 100% { box-shadow: 0 0 0 0 rgba(255,77,77,0); } }
  .live-status { color: #9aa1af; font-size: 11px; margin: 4px 0 6px; }
  .grade-legend { color: #8fb3ff; background: #171d2b; border: 1px solid #2a3550; border-radius: 6px; padding: 5px 8px; font-size: 10.5px; margin: 4px 0; line-height: 1.4; }
  .locks { margin: 8px 0; font-size: 12px; } .locks summary { cursor: pointer; } .locks ul { list-style: none; margin: 6px 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 4px 10px; } .locks li { display: flex; gap: 5px; line-height: 1.3; } .locks li b { width: 16px; flex: none; text-align: center; } .locks li i { display: block; font-style: normal; font-size: 10.5px; color: #9aa1af; } .locks .muted { font-size: 11px; }
  .livelist { max-height: calc(100vh - 292px); overflow-y: auto; margin: 0 -4px; }
  .safe-toggle { display: flex; align-items: center; gap: 4px; font-size: 10.5px; color: #8a91a0; cursor: pointer; }
  .safe-toggle input { accent-color: #2f6df6; }
  .age { color: #6b7280; font-size: 10px; font-weight: 500; }
  .live-controls { display: flex; align-items: center; gap: 10px; margin: 6px 0 2px; flex-wrap: wrap; }
  .night-rec { font-size: 11px; line-height: 1.5; color: #b9c4e6; background: #171d2e; border: 1px solid #26345a; border-radius: 7px; padding: 5px 8px; margin: 4px 0; }
  .lh-long { white-space: normal; }
  .fold { margin-top: 10px; border: 1px solid #262b36; border-radius: 8px; padding: 6px 8px; } .fold > summary { cursor: pointer; font-size: 11.5px; color: #aeb6c6; }
  .sort-toggle { color: #7aa2ff; font-size: 10.5px; padding: 1px 6px; border: 1px solid #2c303a; border-radius: 6px; }
  .sort-toggle:hover { border-color: #7aa2ff; }
  .mcap { color: #b8c0cf; font-size: 10px; font-weight: 600; }
  .divider { margin: 8px 2px 4px; padding-top: 6px; border-top: 1px dashed #333a48; color: #8b93a3; font-size: 10.5px; }
  .hold { color: #9fb0c8; font-size: 10px; font-weight: 600; }
  .price { color: #6fd08c; font-size: 11.5px; font-weight: 700; font-variant-numeric: tabular-nums; border-radius: 4px; padding: 0 3px; white-space: nowrap; transition: background .6s; }
  .price.up { background: #1f5a37; transition: none; } .price.down { background: #6a2323; color: #ffd0d2; transition: none; } .price.stale { color: #8a91a0; }
  .pane .scan-head + .grade-legend { display: none; } .pane .scan-head + .grade-legend.open { display: block; }
  .info-btn { background: none; border: 0; color: #8fb0ff; font-size: 14px; cursor: pointer; padding: 0 4px; margin-left: 4px; line-height: 1; }
  .lock-ic { font-size: 11px; font-weight: 700; white-space: nowrap; cursor: help; }
  .head .price { font-size: 14px; }
  .new-flash { background: #2f6df6; color: #fff; font-size: 8.5px; font-weight: 800; padding: 1px 4px; border-radius: 4px; letter-spacing: .04em; animation: newpulse 1s ease-in-out infinite; }
  @keyframes newpulse { 0%,100% { opacity: 1; } 50% { opacity: .45; } }
  .qchip { background: #143024; color: #6fd08c; border: 1px solid #245c3f; font-size: 9px; font-weight: 800; padding: 1px 5px; border-radius: 5px; }
  .ntag { background: #221a33; color: #b79bff; border: 1px solid #45348a; font-size: 9px; font-weight: 700; padding: 1px 5px; border-radius: 5px; }
  .rug-tag { font-size: 9px; font-weight: 800; padding: 1px 5px; border-radius: 5px; letter-spacing: .02em; }
  .rug-tag.high { background: #4a1414; color: #ff8589; border: 1px solid #8a2626; }
  .rug-tag.poss { background: #3d260f; color: #ffb076; border: 1px solid #7a4a1e; }
  .quality-line { color: #9fd8b1; font-size: 11.5px; margin: -2px 0 8px; }
  .quality-line .muted { color: #8a91a0; font-size: 10px; }
  .copy { color: #8a91a0; font-size: 13px; line-height: 1; padding: 3px 6px; border-radius: 6px; flex: none; }
  .copy:hover { color: #fff; background: #2a2f3e; }
  .copy.copied { color: #6fd08c; }
  .uv { background: #1f2a3f; color: #8fb3ff; border: 1px solid #2e4a7a; font-size: 9px; font-weight: 700; padding: 1px 5px; border-radius: 5px; letter-spacing: .02em; }
  ${LIVE_STYLES}
`;

function ensureHost(): ShadowRoot {
  if (host && shadow && document.body.contains(host)) return shadow;
  host = document.createElement('div');
  host.id = 'crypto-king-overlay';
  shadow = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = STYLES;
  shadow.appendChild(style);
  const wrap = document.createElement('div');
  wrap.className = 'wrap';
  shadow.appendChild(wrap);
  document.body.appendChild(host);
  return shadow;
}

function wrapEl(): HTMLDivElement {
  const root = ensureHost();
  return root.querySelector('.wrap') as HTMLDivElement;
}

/** Render the collapsed crown button. Live polling KEEPS running while
 *  minimized so the crown can pulse gold when a 💎 candidate appears. */
function renderCollapsed(): void {
  const w = wrapEl();
  w.innerHTML = `
    <div class="fab" title="Open CRYPTO-KING">👑
      <span class="fab-badge" hidden>0</span>
    </div>`;
  refreshGemAlerts();
  w.querySelector('.fab')?.addEventListener('click', () => {
    collapsed = false;
    // Re-show whatever we last had: a scanned token, or the home scan box.
    if (currentAddress) {
      view = 'token';
      void analyze(currentAddress);
    } else {
      view = 'home';
      renderHome();
    }
  });
}

/** Build the card shell with titlebar; returns the .body element to fill. */
function cardBody(): HTMLDivElement {
  const w = wrapEl();
  w.innerHTML = `
    <div class="card">
      <div class="titlebar">
        <span class="crown">👑</span>
        <span class="title">CRYPTO-KING <small>· gem finder &amp; rug scanner</small></span>
        <button class="icon-btn collapse" title="Collapse">–</button>
      </div>
      <div class="body"></div>
    </div>`;
  w.querySelector('.collapse')?.addEventListener('click', () => {
    collapsed = true;
    renderCollapsed();
  });
  return w.querySelector('.body') as HTMLDivElement;
}

/** Home view: the live auto-scanning feed + manual scan box + page-link scan. */
function renderHome(): void {
  if (collapsed) return renderCollapsed();
  const body = cardBody();
  const onThisPage = addressFromUrl() ?? addressFromDom();
  body.innerHTML = `
    <div class="tabs">
      <button class="tab wide" data-tab="million">💰 Millionaire Gems<span class="tab-n" data-n="million"></span></button>
      <button class="tab" data-tab="picks">🏆 Picks<span class="tab-n" data-n="picks"></span></button>
      <button class="tab" data-tab="live">📡 Launches</button>
      <button class="tab" data-tab="radar">🏔 Radar</button>
      <button class="tab" data-tab="holds">⚡ My coins<span class="tab-n" data-n="holds"></span></button>
      <button class="tab" data-tab="scan">🔍 Scan</button>
    </div>

    <div class="pane" data-pane="picks">
      <div class="scan-head"><span class="live-dot"></span><span class="t">Early picks right now</span></div>
      <div class="grade-legend">Coins that <b>lived through their first 12 hours</b>, passed the background check and are <b>under 3 days old</b>. Younger ones wait under “next in line” and move up if they survive. Higher % = better. 🔒 Only coins with 80%+ of their liquidity locked or burned are listed. <b>How groups like these did</b> 7 to 30 hours later, dead coins included: 12 hours to 3 days old: 74 checks, 17 higher, 1 doubled, 15 halved. 3 to 7 days and under $250k: 50 checks, 26 higher, 5 doubled, 4 halved. Worth researching, never a buy signal.</div>
      <div class="picks-status">Scanning…</div>
      <div class="picks-box"></div>
    </div>

    <div class="pane" data-pane="million">
      <div class="scan-head"><span class="live-dot"></span><span class="t">Millionaire Gems: early, tiny, liquidity locked</span></div>
      <div class="grade-legend">Every coin here has <b>90%+ of its liquidity locked or burned</b>, is <b>12 hours to 7 days old</b>, under <b>$120k</b>, heavily traded, and passed the full check. Most of the big overnight rises we found came from this group. It is also the group that <b>halves most often</b>, so use small, equal amounts. 🔥 = under $60k and traded 1.5× its own cap or more: most big rises, most crashes. The payout is what the pool could really pay, not the price on the chart. Never a buy signal.</div>
      <div class="million-status">Scanning…</div>
      <div class="million-box"></div>
    </div>

    <div class="pane live-section" data-pane="live">
      <div class="scan-head">
        <span class="live-dot"></span>
        <span class="t">Live Solana launches — auto-scanning</span>
      </div>
      <div class="grade-legend"><b>Higher = better on every score.</b> Every launch on Solana is recorded and re-measured as it ages; the dead ones drop out. 🔒 = liquidity locked, 🔓 = it can be pulled, ❔ = not confirmed. ⏳ = under 12 hours old: too new to count yet. <b>Why wait?</b> We followed 1,663 launches: of the 39 that looked alive at 5 minutes, none was higher 8 hours later, and $100 spread over them became $11. Coins that did live cost about the same at 12 hours as after their first hour, and 47% were cheapest after 12 hours. 🌱 = <b>launch score</b> from what it has shown so far (holders, real buyers, fair spread, dev's record). 👑 = <b>King Grade</b> after the full check (click a coin). Never a buy signal.</div>
      <div class="live-controls">
        <label class="safe-toggle"><input type="checkbox" class="safe-only" /> best only</label>
        <label class="safe-toggle"><input type="checkbox" class="low-cap" /> low caps only</label>
        <label class="safe-toggle"><input type="checkbox" class="fresh-only" /> fresh &lt;1h</label>
        <label class="safe-toggle"><input type="checkbox" class="grad-only" /> graduated</label>
        <button class="sort-toggle" title="Toggle between newest-first and best quality−risk first">Sort: newest</button>
      </div>
      <div class="live-status">Starting live scan…</div>
      <div class="livelist"></div>
    </div>

    <div class="pane" data-pane="holds">
    ${LIVE_PANE_HTML}
    <div class="scan-section gems-section">
      <div class="scan-head"><span class="t">🌱 Gem tracker — survivors, followed while you hold</span></div>
      <div class="grade-legend">Low-cap coins that <b>lived past 12 hours</b> and pass their checks are added here, then re-checked for you: alerts on milestones and the moment something breaks. Many still fail, so use small, equal sizes.</div>
      <div class="gem-portfolio"></div>
      <div class="gems-box"><div class="scan-empty">Waiting for a young coin that survives and passes…</div></div>
    </div>
    <div class="scan-section">
      <div class="scan-head"><span class="t">👁 Watching (rug alerts)</span></div>
      <div class="watchlist-box"><div class="scan-empty">Nothing watched — open a coin and hit "👁 Watch".</div></div>
    </div>
    </div>

    <div class="pane" data-pane="radar">
    <div class="scan-section radar-section">
      <div class="scan-head">
        <span class="t">🏔 Young-gem radar, under $5M</span>
        <button class="rescan radar-run" title="Run a scan tick now">↻ Scan now</button>
      </div>
      <div class="grade-legend">Scans <b>continuously</b> (every minute, even with this panel closed): coins gaining real traction, plus every launch that survives its first hours, are screened and the best get the full check. Only coins that <b>pass</b> are shown. % = early conviction (&lt;3 days) or staying power (3+ days) — higher = better. ~95% of coins still die; this improves odds, never guarantees them.</div>
      <div class="radar-status">Loading radar…</div>
      <div class="radar-box"></div>
    </div>
    </div>

    <div class="pane" data-pane="scan">
    <div class="scan-section">
      <div class="scan-head"><span class="t">Scan a specific coin (Solana only)</span></div>
      <div class="scan-row">
        <input type="text" class="scan-input" placeholder="Token mint address or link" spellcheck="false" />
        <button class="scan-btn">Scan</button>
      </div>
      ${
        onThisPage
          ? `<div class="home-note">On this page: <a href="#" class="detected">${esc(short(onThisPage))}</a></div>`
          : ''
      }
    </div>

    <div class="scan-section">
      <div class="scan-head">
        <span class="t">Coins linked on this page</span>
        <button class="rescan">↻ Rescan</button>
      </div>
      <div class="scan-status"></div>
      <div class="scanlist"></div>
    </div>
    </div>

    <div class="health" title="Is each data source answering? Green = yes."></div>
    <div class="health-note"></div>
    <div class="disclaimer" title="${esc(DISCLAIMER)}">Most meme coins go to zero. No tool catches every scam. Not financial advice.</div>`;

  // Explanations stay behind a small ⓘ: the space belongs to the coins.
  body.querySelectorAll<HTMLElement>('.pane .grade-legend').forEach((box) => {
    const head = box.previousElementSibling;
    if (!head?.classList.contains('scan-head')) return;
    const b = document.createElement('button');
    b.className = 'info-btn';
    b.textContent = 'ⓘ';
    b.title = 'What does this mean?';
    b.setAttribute('aria-expanded', 'false');
    b.addEventListener('click', () => b.setAttribute('aria-expanded', String(box.classList.toggle('open'))));
    head.appendChild(b);
  });

  // Tabs: one thing on screen at a time (the old panel stacked six lists).
  const showTab = (name: HomeTab) => {
    homeTab = name;
    body.querySelectorAll<HTMLElement>('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === name));
    body.querySelectorAll<HTMLElement>('.pane').forEach((p) => p.classList.toggle('on', p.dataset.pane === name));
    syncLivePane();
  };
  body.querySelectorAll<HTMLElement>('.tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab as HomeTab)));
  showTab(homeTab);

  const input = body.querySelector<HTMLInputElement>('.scan-input');
  const go = () => {
    const addr = extractAddress(input?.value ?? '');
    if (addr) void analyze(addr, /*manual*/ true);
    else if (input) {
      input.style.borderColor = '#e5484d';
      input.placeholder = 'Not a valid Solana address';
      input.value = '';
    }
  };
  body.querySelector('.scan-btn')?.addEventListener('click', go);
  input?.addEventListener('keydown', (e) => {
    if ((e as KeyboardEvent).key === 'Enter') go();
  });
  body.querySelector('.detected')?.addEventListener('click', (e) => {
    e.preventDefault();
    if (onThisPage) void analyze(onThisPage, true);
  });
  body.querySelector('.rescan')?.addEventListener('click', () => {
    pageScan.clear();
    void scanPage();
  });
  const safeToggle = body.querySelector<HTMLInputElement>('.safe-only');
  if (safeToggle) {
    safeToggle.checked = liveSafeOnly;
    safeToggle.addEventListener('change', () => {
      liveSafeOnly = safeToggle.checked;
      updateLiveList();
    });
  }
  const lowCapToggle = body.querySelector<HTMLInputElement>('.low-cap');
  if (lowCapToggle) {
    lowCapToggle.checked = liveLowCapOnly;
    lowCapToggle.addEventListener('change', () => {
      liveLowCapOnly = lowCapToggle.checked;
      updateLiveList();
    });
  }
  const freshToggle = body.querySelector<HTMLInputElement>('.fresh-only');
  if (freshToggle) {
    freshToggle.checked = liveFreshOnly;
    freshToggle.addEventListener('change', () => {
      liveFreshOnly = freshToggle.checked;
      updateLiveList();
    });
  }
  const gradToggle = body.querySelector<HTMLInputElement>('.grad-only');
  if (gradToggle) {
    gradToggle.checked = liveGraduatedOnly;
    gradToggle.addEventListener('change', () => {
      liveGraduatedOnly = gradToggle.checked;
      updateLiveList();
    });
  }
  const sortToggle = body.querySelector<HTMLButtonElement>('.sort-toggle');
  if (sortToggle) {
    sortToggle.textContent = liveSortBest ? 'Sort: 🏆 best' : 'Sort: newest';
    sortToggle.addEventListener('click', () => {
      liveSortBest = !liveSortBest;
      sortToggle.textContent = liveSortBest ? 'Sort: 🏆 best' : 'Sort: newest';
      updateLiveList();
    });
  }

  updateLiveList();
  refreshWatchlistBox();
  startLiveFeed();
  body.querySelector('.radar-run')?.addEventListener('click', () => refreshRadarBox(true));
  refreshRadarBox(false);
  refreshGemsBox();
  refreshPicksBox();
  refreshHealth();
  startRadarPoll();

  updateScanList();
  void scanPage(); // auto-scan the coins visible on this page
}

/* ── Whole-page scanning + replica/copycat detection ───────────────────── */

interface ScanRow {
  address: string;
  symbol: string | null;
  name: string | null;
  /** King Grade 0–100% — higher = better, consistent with every other list. */
  grade: number | null;
  label?: string;
  topReason: string | null;
  rugVerdict: 'HIGH' | 'POSSIBLE' | 'LOW' | 'UNVERIFIED';
  insufficient: boolean;
}

const MAX_SCAN = 40; // cap coins per sweep so we never hammer GMGN
const pageScan = new Map<string, ScanRow>();
const symbolHints = new Map<string, string>(); // mint → symbol read from the page link text
let scanning = false;

/**
 * Every distinct token mint linked from the current page, capturing a symbol
 * hint from each link's text for replica detection + display.
 *
 * Two link shapes: direct MINT links (gmgn / pump.fun / solscan / birdeye) and
 * PAIR links (dextools pair-explorer, dexscreener), which have to be resolved
 * through DexScreener. Missing the second shape is why DEXTools list pages —
 * live-new-pairs above all — scanned nothing at all.
 */
async function collectMints(): Promise<string[]> {
  const set = new Set<string>();
  const pairLinks = new Map<string, string>(); // pair → symbol hint from the link text

  document.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((a) => {
    const href = a.getAttribute('href') ?? '';
    const text = a.textContent ?? '';

    const mint = matchFirst(MINT_HREF_RES, href);
    if (mint) {
      set.add(mint);
      const hint = symbolFromText(text);
      if (hint && !symbolHints.has(mint)) symbolHints.set(mint, hint);
      return;
    }

    if (!solanaPairRoute()) return;
    const pair = matchFirst(PAIR_HREF_RES, href);
    if (pair && !pairLinks.has(pair)) pairLinks.set(pair, symbolFromText(text) ?? '');
  });

  if (pairLinks.size > 0) {
    // Cap the resolve batch — a virtualized DEXTools table can hold hundreds.
    const pairs = [...pairLinks.keys()].slice(0, MAX_SCAN);
    const resolved = await resolvePairMints(pairs);
    for (const [pair, mintAddr] of resolved) {
      set.add(mintAddr);
      const hint = pairLinks.get(pair);
      if (hint && !symbolHints.has(mintAddr)) symbolHints.set(mintAddr, hint);
    }
  }

  return [...set].slice(0, MAX_SCAN);
}

/** Best-effort leading ticker from a link's text, e.g. "$W26 / SOL" → "W26". */
function symbolFromText(t: string): string | null {
  const m = t.trim().match(/\$?([A-Za-z][A-Za-z0-9]{0,14})/);
  return m ? m[1].toUpperCase() : null;
}

async function scanPage(): Promise<void> {
  if (scanning || collapsed) return;
  scanning = true; // held across the pair-resolution await too, so ticks don't stack
  let queue: string[];
  try {
    queue = (await collectMints()).filter((m) => !pageScan.has(m));
  } catch {
    scanning = false;
    return;
  }
  if (queue.length === 0) {
    scanning = false;
    updateScanList();
    return;
  }
  setScanStatus(`Scanning ${queue.length} coin${queue.length > 1 ? 's' : ''}…`);

  let i = 0;
  const worker = async () => {
    while (i < queue.length) {
      const mint = queue[i++];
      const res = await requestAnalysis(mint, /*lite*/ true);
      const hint = symbolHints.get(mint) ?? null;
      pageScan.set(
        mint,
        res.ok
          ? {
              address: mint,
              symbol: res.analysis.identity.symbol ?? hint,
              name: res.analysis.identity.name,
              grade: computeKingGrade(res.analysis, res.risk, res.quality).grade,
              label: computeKingGrade(res.analysis, res.risk, res.quality).label,
              topReason: res.risk.reasons[0]?.text ?? null,
              rugVerdict: assessRugPotential(res.analysis, res.risk).verdict,
              insufficient: res.risk.insufficientData,
            }
          : { address: mint, symbol: hint, name: null, grade: null, topReason: null, rugVerdict: 'UNVERIFIED', insufficient: true },
      );
      updateScanList();
    }
  };
  await Promise.all([worker(), worker()]); // concurrency 2; per-host rate limiter throttles further
  scanning = false;
  updateScanList();
}

/** Symbols that appear on more than one distinct mint → likely copycats/replicas. */
function replicaSymbols(): Set<string> {
  const counts = new Map<string, number>();
  for (const r of pageScan.values()) {
    if (!r.symbol) continue;
    const k = r.symbol.trim().toUpperCase();
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return new Set([...counts].filter(([, n]) => n > 1).map(([k]) => k));
}

/**
 * An empty list used to say nothing useful, so a page where link detection
 * failed (DEXTools' virtualized table is the worst case) looked like a broken
 * extension. Say what is actually happening instead.
 */
function pendingPairCount(): number {
  let n = 0;
  for (const e of pairState.values()) if (e.state === 'pending' || (e.state === 'failed' && e.attempts < PAIR_MAX_ATTEMPTS)) n++;
  return n;
}

function emptyScanStatus(): string {
  const p = pendingPairCount();
  if (p > 0) return `Resolving ${p} pool${p > 1 ? 's' : ''} → token…`;
  return 'No coin links found on this page.';
}

function emptyScanHelp(): string {
  if (pendingPairCount() > 0) {
    return 'Looking up the tokens behind this page’s pools — brand-new pools can take a minute to be indexed.';
  }
  if (isDextools()) {
    return 'DEXTools renders its table dynamically, so links may not be readable here. The 🔴 live feed above pulls new Solana launches directly from the API and works on every page — or paste an address into the scan box.';
  }
  return 'No token links detected here yet. Use the scan box above, or open a coin.';
}

function setScanStatus(text: string): void {
  const el = shadow?.querySelector('.scan-status');
  if (el) el.textContent = text;
}

function updateScanList(): void {
  const list = shadow?.querySelector<HTMLDivElement>('.scanlist');
  if (!list) return; // home view not mounted right now; data is retained in pageScan

  const replicas = replicaSymbols();
  const rows = [...pageScan.values()].sort((a, b) => {
    // BEST first (highest King Grade), matching the live feed's direction;
    // no-data rows last.
    if (a.insufficient !== b.insufficient) return a.insufficient ? 1 : -1;
    return (b.grade ?? -1) - (a.grade ?? -1);
  });

  const replicaCount = rows.filter((r) => r.symbol && replicas.has(r.symbol.trim().toUpperCase())).length;
  // Low grade OR a live rug vector = the ones to steer clear of.
  const avoid = rows.filter(
    (r) => !r.insufficient && ((r.grade !== null && r.grade < 40) || r.rugVerdict === 'HIGH'),
  ).length;
  if (!scanning) {
    const parts: string[] = [];
    parts.push(rows.length ? `${rows.length} scanned` : '');
    if (avoid) parts.push(`⚠ ${avoid} high-risk`);
    if (replicaCount) parts.push(`👥 ${replicaCount} possible copycat${replicaCount > 1 ? 's' : ''}`);
    setScanStatus(parts.filter(Boolean).join(' · ') || emptyScanStatus());
  }

  if (rows.length === 0) {
    list.innerHTML = `<div class="scan-empty">${esc(emptyScanHelp())}</div>`;
    return;
  }

  list.innerHTML = rows
    .map((r) => {
      // King Grade, same as every other list: HIGHER = BETTER. (This list used
      // to show the raw risk score with risk labels — the opposite direction,
      // which made 55 mean "risky" here and "decent" in the feed.)
      const isReplica = r.symbol && replicas.has(r.symbol.trim().toUpperCase());
      const gc = gradeColors(r.grade);
      const label = r.insufficient || r.grade === null ? 'NO DATA' : `${r.grade}% ${r.label ?? gradeLabel(r.grade)}`;
      const bg = r.insufficient ? '#3a3f4c' : gc.color;
      const fg = r.insufficient ? '#e6e8ee' : gc.textColor;
      const sym = r.symbol ?? short(r.address);
      const reason = r.insufficient
        ? 'Not enough data to assess'
        : isReplica
          ? 'Shares a symbol with another coin here — possible copycat/rug'
          : (r.topReason ?? 'No red flags found — still speculative, not a buy signal');
      const rugTag =
        r.rugVerdict === 'HIGH'
          ? '<span class="rug-tag high">🚩 RUG RISK</span>'
          : r.rugVerdict === 'POSSIBLE'
            ? '<span class="rug-tag poss">🚩 possible</span>'
            : '';
      return `
        <div class="scan-item" data-addr="${esc(r.address)}">
          <span class="mini-badge" style="background:${bg};color:${fg}">${esc(label)}</span>
          <span class="si-main">
            <span class="si-sym">${esc(sym)}${rugTag}${isReplica ? '<span class="replica">COPYCAT?</span>' : ''}</span>
            <span class="si-reason">${esc(reason)}</span>
          </span>
          ${xIconLink(null, r.symbol, r.address)}
          <button class="copy" data-copy="${esc(r.address)}" title="Copy token address">⧉</button>
        </div>`;
    })
    .join('');

  wireRowHandlers(list);
}

/* ── Live feed: real-time auto-scan of the newest launches ─────────────── */

let liveRows: FeedRow[] = [];
let liveTimer: ReturnType<typeof setInterval> | null = null;
let livePolling = false;
let liveSafeOnly = true; // "best only" by default — the user wants the best, not everything
let liveLowCapOnly = false;
let liveFreshOnly = false;
let liveGraduatedOnly = false;
let liveSortBest = true; // default: best King Grade at the top

function startLiveFeed(): void {
  if (liveTimer) return; // already running
  void pollLiveFeed();
  liveTimer = setInterval(() => void pollLiveFeed(), LIVE_FEED.pollIntervalMs);
}

function stopLiveFeed(): void {
  if (liveTimer) {
    clearInterval(liveTimer);
    liveTimer = null;
  }
}

async function pollLiveFeed(): Promise<void> {
  // Keeps polling while COLLAPSED too — the crown pulses gold on 💎 candidates.
  if (livePolling || view !== 'home') return;
  livePolling = true;
  try {
    const res = await new Promise<LiveFeedResponse | undefined>((resolve) => {
      chrome.runtime.sendMessage({ type: 'GET_LIVE_FEED' }, (r: LiveFeedResponse | undefined) => resolve(r));
    });
    if (view !== 'home') return;
    if (!res || !res.ok) {
      if (!collapsed) setLiveStatus(res?.ok === false ? res.error : 'Live feed unavailable.');
      return;
    }
    liveRows = res.feed;
    if (!collapsed) {
      updateLiveList();
      const passing = liveRows.filter((r) => !r.insufficientData && passesSafeFilter(r)).length;
      const gems = liveRows.filter(isGem).length;
      setLiveStatus(
        `🔴 live · ${res.launchesSeen.toLocaleString('en-US')} launches seen · watching ${res.watching.toLocaleString('en-US')} still alive · ✅ ${passing} pass right now` +
          (gems > 0 ? ` · 💎 ${gems} gem${gems > 1 ? 's' : ''}` : ''),
      );
    }
    refreshGemAlerts();
  } finally {
    livePolling = false;
  }
}

/* ── 💎 gem alerts: eye-catching pulse for research candidates ──────────
 * "Gem" = low observed risk AND real quality signals — worth the user's OWN
 * research, never a buy signal. Rows pulse gold in the feed; when the panel is
 * collapsed the crown pulses with an unseen-count bubble so nothing is missed.
 */

const gemSeen = new Set<string>();

/** Gem status comes from the background's FULL background check — never
 *  recomputed here from partial data (that's how a rug got highlighted once). */
function isGem(r: FeedRow): boolean {
  return r.gem;
}

function refreshGemAlerts(): void {
  const gems = liveRows.filter(isGem);
  if (!collapsed && view === 'home') {
    // Panel visible → the pulsing rows themselves are the alert; mark as seen.
    for (const g of gems) gemSeen.add(g.address);
  }
  const fab = shadow?.querySelector<HTMLElement>('.fab');
  const badge = shadow?.querySelector<HTMLElement>('.fab-badge');
  if (!fab || !badge) return;
  const unseen = gems.filter((g) => !gemSeen.has(g.address)).length;
  fab.classList.toggle('gem-alert', unseen > 0);
  badge.hidden = unseen === 0;
  badge.textContent = String(unseen);
  fab.title = unseen > 0 ? `CRYPTO-KING: ${unseen} 💎 candidate${unseen > 1 ? 's' : ''} — click to review` : 'Open CRYPTO-KING';
}

function setLiveStatus(text: string): void {
  const el = shadow?.querySelector('.live-status');
  if (el) el.textContent = text;
}

/** The one definition of "not obviously bad" — same direction as the grade
 *  (higher = better), so the "hide risky" toggle and the ⚠ counter can never
 *  disagree with the % shown on the row. A null grade is NOT treated as safe. */
/** Runners-up shown under the passing coins: how many rows in total, and the
 *  lowest score worth showing. */
const RUNNERS_UP_MAX = 15;
const RUNNER_UP_MIN = 25;
/** Young coins being followed, shown under the passing ones. */
const WAITING_MAX = 60;

function passesSafeFilter(r: FeedRow): boolean {
  if (r.liveState === 'DEAD' || r.liveState === 'DUMPING') return false;
  if (poolNow.get(r.address)?.s !== 'locked') return false; // open, or not confirmed yet: it moves up once it is
  // Not fully scanned → judge by the launch score, not an audit grade that
  // missing data capped. Fully scanned → the King Grade, as before.
  if (r.unverified) return r.early !== null && r.early.verdict !== 'REJECT' && (r.early.score ?? 0) >= EARLY_GEM.promisingScore;
  return r.grade !== null && r.grade >= LIVE_FEED.safeMinGrade && r.rugVerdict !== 'HIGH';
}

/** What a feed row DISPLAYS and sorts by: 🌱 launch score until the coin has
 *  been fully scanned, 👑 King Grade after. Both read higher = better. */
const hoursLeft = (ageMinutes: number): string => {
  const m = Math.max(1, SETTLE_HOURS * 60 - ageMinutes);
  return m >= 60 ? `${Math.floor(m / 60)}h` : `${Math.round(m)}m`;
};

function rowScore(r: FeedRow): { value: number | null; kind: 'early' | 'grade'; label: string; color: string; text: string } {
  if (r.tooNew && r.early?.verdict !== 'REJECT') {
    const value = r.unverified && r.early ? r.early.score : r.grade;
    return { value, kind: 'early', label: `⏳ ${value ?? '—'}%${r.ageMinutes === null ? ' TOO NEW' : ''}`, color: TOO_NEW_META.color, text: TOO_NEW_META.textColor };
  }
  if (r.unverified && r.early) {
    const v = r.early.verdict;
    const m = EARLY_VERDICT_META[v];
    const word = v === 'STRONG' ? 'STRONG' : v === 'PROMISING' ? 'PROMISING' : v === 'REJECT' ? 'REJECT' : v === 'WEAK' ? 'WEAK' : v === 'TOO_NEW' ? 'AGE UNKNOWN' : 'NO DATA';
    const value = v === 'REJECT' ? 0 : r.early.score;
    return { value, kind: 'early', label: r.early.score === null ? '🌱 —' : `🌱 ${r.early.score}% ${word}`, color: m.color, text: m.textColor };
  }
  const gc = gradeColors(r.grade);
  // The same word as Picks and the coin card: a young coin that passes is PROMISING, not STRONG.
  const word = r.grade === null ? '' : r.early?.verdict === 'PROMISING' && r.grade >= 45 ? 'PROMISING' : gradeLabel(r.grade);
  return { value: r.grade, kind: 'grade', label: r.grade === null ? 'NO DATA' : `👑 ${r.grade}% ${word}`, color: gc.color, text: gc.textColor };
}

/** 16 of the 17 biggest 8-hour-old coins in our test were one owner's wallets. */
const fewHolders = (r: FeedRow): boolean => r.holderCount !== null && r.holderCount <= 5 && (r.marketCapEur ?? 0) >= 8_000;

function updateLiveList(): void {
  const list = shadow?.querySelector<HTMLDivElement>('.livelist');
  if (!list) return;

  let rows = [...liveRows];
  // "Low caps only" keeps 💎 gem-grade coins visible even above the cap —
  // a strong candidate shouldn't vanish just because it already grew.
  if (liveLowCapOnly) {
    rows = rows.filter((r) => (r.marketCapEur !== null && r.marketCapEur <= LIVE_FEED.lowCapMaxEur) || isGem(r));
  }
  if (liveFreshOnly) rows = rows.filter((r) => r.ageMinutes !== null && r.ageMinutes < 60);
  if (liveGraduatedOnly) rows = rows.filter((r) => r.graduated === true);
  if (liveSortBest) {
    // 🏆 best first (launch score or King Grade — both higher = better). A
    // ranking aid for research — NOT a profit prediction.
    rows.sort((a, b) => (rowScore(b).value ?? -1) - (rowScore(a).value ?? -1));
  }
  // Applied LAST so it's the primary key (sort is stable): corpses and active
  // dumps sink below live coins regardless of how good their structure looks.
  rows.sort((a, b) => stateRank(a.liveState) - stateRank(b.liveState));

  // "Best only": coins that pass, then the closest runners-up under a divider
  // — clearly separate, so a thin moment isn't an empty panel.
  let runnersUp: FeedRow[] = [];
  let waiting: FeedRow[] = [];
  let justOut: FeedRow[] = [];
  let turnedAway = 0;
  if (liveSafeOnly) {
    const pass = rows.filter((r) => !r.insufficientData && passesSafeFilter(r));
    const ok = new Set(pass);
    runnersUp = rows
      .filter((r) => !ok.has(r) && !r.tooNew && !r.insufficientData && r.liveState !== 'DEAD' && r.liveState !== 'DUMPING' && r.rugVerdict !== 'HIGH' && (rowScore(r).value ?? 0) >= RUNNER_UP_MIN)
      .sort((a, b) => (rowScore(b).value ?? 0) - (rowScore(a).value ?? 0))
      .slice(0, Math.max(0, RUNNERS_UP_MAX - pass.length));
    const minute = rows.filter((r) => r.ageMinutes !== null && r.ageMinutes <= 1);
    const fresh = new Set(minute);
    justOut = minute
      .filter((r) => r.early?.verdict !== 'REJECT' && r.liveState !== 'DEAD' && r.liveState !== 'DUMPING' && r.rugVerdict !== 'HIGH' && !fewHolders(r) && !(r.ageMinutes! >= 0.5 && (r.holderCount ?? 0) < 5))
      .sort((a, b) => (b.early?.raw ?? 0) - (a.early?.raw ?? 0))
      // Copies of one name dropped in the same minute: only the strongest.
      .filter((r, i, all) => r.symbol === null || all.findIndex((x) => x.symbol?.toUpperCase() === r.symbol!.toUpperCase()) === i);
    turnedAway = minute.length - justOut.length;
    waiting = rows
      .filter((r) => r.tooNew && !fresh.has(r) && !fewHolders(r) && r.early?.verdict !== 'REJECT' && r.liveState !== 'DEAD' && r.liveState !== 'DUMPING' && r.rugVerdict !== 'HIGH')
      .sort((a, b) => (b.early?.raw ?? 0) - (a.early?.raw ?? 0))
      .slice(0, WAITING_MAX);
    rows = pass;
  }

  if (rows.length + runnersUp.length + waiting.length + justOut.length === 0) {
    list.innerHTML = `<div class="scan-empty">${
      liveRows.length === 0
        ? 'Waiting for the first live results…'
        : 'Nothing worth showing right now — most launches fail within minutes. New ones are measured every few seconds; untick "best only" to see everything.'
    }</div>`;
    return;
  }

  // Everything this young is held to a low %, so the place in line is what tells them apart.
  const line = liveRows
    .filter((r) => r.tooNew && r.early?.raw != null && r.early.verdict !== 'REJECT' && !fewHolders(r) && r.liveState !== 'DEAD' && r.liveState !== 'DUMPING')
    .sort((a, b) => (b.early?.raw ?? 0) - (a.early?.raw ?? 0));
  const place = new Map(line.map((r, i) => [r.address, i + 1]));

  const rowHtml = (r: FeedRow): string => {
      const sc = rowScore(r);
      const label = sc.label;
      const bg = sc.color;
      const fg = sc.text;
      const sym = r.symbol ?? short(r.address);
      const reason = r.insufficientData
        ? 'Not enough data yet'
        : sc.kind === 'early'
          ? (r.early?.headline ?? 'Launch score from first-minute signals — click for the full scan')
          : (r.topReason ?? r.early?.headline ?? 'No risk factors triggered — still not a buy signal');
      const gem = isGem(r);
      // Already-rugged / dumping is the loudest thing on the row — it's the
      // difference between "worth a look" and "this already took someone's money".
      const stateTag =
        r.liveState === 'DEAD'
          ? '<span class="rug-tag high">💀 ALREADY RUGGED</span>'
          : r.liveState === 'DUMPING'
            ? '<span class="rug-tag poss">📉 DUMPING</span>'
            : '';
      const rugTag =
        stateTag ||
        (r.rugVerdict === 'HIGH'
          ? '<span class="rug-tag high">🚩 RUG RISK</span>'
          : r.rugVerdict === 'POSSIBLE' && !r.unverified // on an unscanned coin it's always "possible" — noise
            ? '<span class="rug-tag poss">🚩 possible</span>'
            : '');
      return `
        <div class="scan-item${gem ? ' gem' : ''}" data-addr="${esc(r.address)}">
          <span class="mini-badge" style="background:${bg};color:${fg}"${r.tooNew && r.ageMinutes !== null ? ` title="Too new to trust: ${esc(hoursLeft(r.ageMinutes))} until it can count"` : ''}>${esc(label)}</span>
          <span class="si-main">
            <span class="si-sym">${r.ageMinutes !== null && r.ageMinutes < 2 ? '<span class="new-flash">NEW</span> ' : ''}${gem ? '💎 ' : ''}${r.tracked ? '<span title="Followed by the gem tracker">🌱</span> ' : ''}${esc(sym)}${rugTag}${fewHolders(r) ? ` <span class="rug-tag high" title="A market cap this size with this few holders is made by the owner's own wallets">🎭 ${r.holderCount} holders: fake</span>` : ''}${place.has(r.address) ? ` <span class="hold" title="Strongest signs so far among the coins under ${SETTLE_HOURS} hours old: holders, real buyers, fair spread, dev's record. Not a forecast.">🏁 #${place.get(r.address)} of ${line.length} new</span>` : ''}
              <span class="age">${esc(ageShort(r.ageMinutes))}</span>
              ${priceTag(r.address, r.priceUsd)}
              ${r.marketCapEur !== null ? `<span class="mcap">${esc(eurShort(r.marketCapEur))}</span>` : ''}
              ${r.holderCount !== null ? `<span class="hold" title="Holders">👥 ${r.holderCount.toLocaleString('en-US')}</span>` : ''}
              ${r.graduated === false && r.curveProgressPct !== null ? `<span class="hold" title="Progress to graduating off the bonding curve">${Math.round(r.curveProgressPct)}% to a pool</span>` : ''}
              ${r.narratives.length > 0 ? `<span class="ntag" title="Narrative tag — informational only, scammers ride trends too">${esc(r.narratives.slice(0, 2).join('·'))}</span>` : ''}
              </span>
            <span class="si-reason">${esc(reason)}</span>
          </span>
          ${xIconLink(r.twitter, r.symbol, r.address)}
          <button class="copy" data-copy="${esc(r.address)}" title="Copy token address">⧉</button>
        </div>`;
  };
  const section = (title: string, items: FeedRow[]) => (items.length ? `<div class="divider">${title}</div>${items.map(rowHtml).join('')}` : '');
  list.innerHTML = liveSafeOnly
    ? (rows.length ? section(`✅ Lived ${SETTLE_HOURS}+ hours and passing (${rows.length})`, rows) : `<div class="divider">✅ Nothing that has lived ${SETTLE_HOURS}+ hours passes right now</div>`) +
      section('Old enough, but not passing yet', runnersUp) +
      section(`🆕 Dropped in the last minute (${justOut.length}) · watch only${turnedAway ? ` · ${turnedAway} failed or copies hidden` : ''}`, justOut) +
      section(`⏳ Too new to trust, strongest first (${waiting.length}) · 95 in 100 this young lose 80%+ in a day`, waiting)
    : rows.map(rowHtml).join('');

  wireRowHandlers(list);
}

/** Watched coins list on the home panel: current grade, liq drift, unwatch. */
/* ── 🏔 Long-hold radar (home) + long-hold check (token card) ──────────── */

let radarTimer: ReturnType<typeof setInterval> | null = null;

/** Re-read the radar + gem lists every 15s while the home view is open (the
 *  background scans every minute on its own; this just shows new results). */
function startRadarPoll(): void {
  if (radarTimer) return;
  radarTimer = setInterval(() => {
    if (view === 'home' && !collapsed) {
      refreshPicksBox();
      refreshRadarBox(false);
      refreshGemsBox();
      refreshHealth();
    }
  }, 15_000);
}

/** The live board only runs while someone can see it. */
const livePane = createLivePane(
  () => (view === 'home' && !collapsed ? (shadow?.querySelector<HTMLElement>('[data-pane="holds"]') ?? null) : null),
  (address) => void analyze(address, true),
  copyToClipboard,
  lockTag,
  (v) => {
    if (!v.live) return;
    const got = Object.fromEntries(v.coins.flatMap((x) => (x.priceUsd === null ? [] : [[x.address, { p: x.priceUsd, at: Date.now() }]])));
    takePrices(got, Object.keys(got));
  },
);
function syncLivePane(): void {
  livePane.sync(!MOCK_MODE && view === 'home' && !collapsed && homeTab === 'holds' && !document.hidden);
}
document.addEventListener('visibilitychange', syncLivePane);

type HomeTab = 'million' | 'picks' | 'live' | 'radar' | 'holds' | 'scan';
let homeTab: HomeTab = 'picks';

function setTabCount(name: string, n: number): void {
  const el = shadow?.querySelector<HTMLElement>(`.tab-n[data-n="${name}"]`);
  if (el) el.textContent = n > 0 ? String(n) : '';
}

/* ── 💲 Current price, everywhere a coin is shown ─────────────────────────
   Any element with data-price="<address>" is kept up to date while visible. */
const priceNow = new Map<string, { p: number; at: number }>();

/** 🔒 / 🔓 beside every coin, on every tab. Filled in and kept up to date with the prices. */
const poolNow = new Map<string, PoolIcon>();
function lockTag(address: string): string {
  const i = poolIconText(poolNow.get(address));
  return `<span class="lock-ic" data-lock="${esc(address)}" style="color:${i.color}" title="${esc(i.title)}">${i.text}</span>`;
}

function takePools(got: PoolIcons): void {
  for (const [a, v] of Object.entries(got)) poolNow.set(a, v);
  shadow?.querySelectorAll<HTMLElement>('[data-lock]').forEach((el) => {
    if (!(el.dataset.lock! in got)) return;
    const i = poolIconText(poolNow.get(el.dataset.lock!));
    el.textContent = i.text;
    el.title = i.title;
    el.style.color = i.color;
  });
}

function priceTag(address: string, known: number | null = null, lock = true): string {
  if (known !== null && known > 0 && !priceNow.has(address)) priceNow.set(address, { p: known, at: 0 });
  const v = priceNow.get(address);
  return `<span class="price" data-price="${esc(address)}"${v ? ` title="${esc(priceTitle(v.p))}"` : ''}>${v ? esc(fmtPrice(v.p)) : '$…'}</span>${lock ? ` ${lockTag(address)}` : ''}`;
}

/** Prices that came along with a list: only used where nothing newer is known. */
function takeKnown(got: KnownPrices): void {
  for (const [a, v] of Object.entries(got)) if (v.at > (priceNow.get(a)?.at ?? -1)) priceNow.set(a, v);
}

/** Take in new prices and rewrite the ones on screen. */
function takePrices(got: Record<string, { p: number; at: number }>, asked: string[]): void {
  const was = new Map(asked.map((a) => [a, priceNow.get(a)?.p]));
  for (const [a, v] of Object.entries(got)) priceNow.set(a, v);
  const now = Date.now();
  shadow?.querySelectorAll<HTMLElement>('[data-price]').forEach((el) => {
    const a = el.dataset.price!;
    if (!was.has(a)) return;
    const v = priceNow.get(a);
    if (!v) {
      el.textContent = 'no price';
      return;
    }
    const old = was.get(a);
    el.textContent = fmtPrice(v.p);
    const stale = now - v.at > PRICES.staleMs;
    el.classList.toggle('stale', stale);
    el.title = `${priceTitle(v.p)}${stale ? ` · ${v.at ? `${Math.round((now - v.at) / 1000)}s old` : 'from the last scan'}, no newer price yet` : ''}`;
    if (old !== undefined && old !== v.p) {
      el.classList.add(v.p > old ? 'up' : 'down');
      setTimeout(() => el.classList.remove('up', 'down'), 600);
    }
  });
}

let askingPrices = false;
const askedAt = new Map<string, number>();
function refreshPrices(): void {
  if (!shadow || collapsed || document.hidden || askingPrices) return;
  const on = [...shadow.querySelectorAll<HTMLElement>('[data-price], [data-lock]')].filter((el) => el.offsetParent !== null);
  // The live board already brings a price every second for the coins it follows;
  // what is left on that tab is coins the tracker has dropped.
  const every = view === 'home' && homeTab === 'holds' ? PRICES.droppedEveryMs : PRICES.everyMs * 0.75;
  const due = (a: string) => Date.now() - Math.max(priceNow.get(a)?.at ?? 0, askedAt.get(a) ?? 0) > every || (!poolNow.has(a) && Date.now() - (askedAt.get(a) ?? 0) > PRICES.everyMs);
  const want = [...new Set(on.map((el) => (el.dataset.price ?? el.dataset.lock)!))].filter(due).slice(0, PRICES.maxCoins);
  if (want.length === 0) return;
  askingPrices = true;
  want.forEach((a) => askedAt.set(a, Date.now()));
  chrome.runtime.sendMessage({ type: 'GET_PRICES', addresses: want }, (res: PricesResponse | undefined) => {
    askingPrices = false;
    if (chrome.runtime.lastError || !res?.ok) return;
    takePrices(res.prices, want);
    takePools(res.pools);
  });
}
setInterval(refreshPrices, PRICES.everyMs);

/** 🏆 Top Picks — tracked gems + radar + strong launches, merged, best first. */
/** The list's own record, from what it really listed. */
function nightRecordHtml(scores: NightScore[]): string {
  if (scores.length === 0) return '<div class="night-rec">📓 This list marks itself: each coin is looked up again 8 and 24 hours after it was listed. No results yet.</div>';
  return `<div class="night-rec">📓 <b>How this list has really done</b>${scores.map((s) => `<br>After ${s.hours}h: ${s.checked} checked · <b>${s.up}</b> up · ${s.halved} halved · average <b>${s.average.toFixed(2)}×</b>`).join('')}${scores[0].checked < 30 ? '<br>Too few to judge yet (30+ needed).' : ''}</div>`;
}

function overnightHtml(rows: OvernightRow[], scores: NightScore[]): string {
  const head = `<div class="divider">🌙 Steadiest overnight${rows.length ? ` (${rows.length})` : ''}: 7+ days old, $40k+ pool, every lock confirmed, no recycled name. 😌 <b>Calm</b> ones come first. We tested 270 coins this old over 49 nights: calm ones fell 20% or more about 5% of the time, busier ones about 16%. On average neither grew overnight, so this list is for not losing, not for profit. Nothing here can sell for you while you sleep: set a stop-loss where you trade.</div>${nightRecordHtml(scores)}`;
  if (rows.length === 0) return head + '<div class="scan-empty">None confirmed yet. Three are fully checked each minute.</div>';
  return head + rows
    .map((r) => {
      const c = r.change24hPct;
      return `<div class="scan-item" data-addr="${esc(r.address)}">
        <span class="mini-badge" style="background:#26345a;color:#cfdcff">🌙 ${Math.floor(r.ageDays)}d</span>
        <span class="si-main"><span class="si-sym">${esc(r.symbol ?? short(r.address))} <span class="lh-tier" style="background:#232833;color:#8fe0a6">🔒 all locks</span> ${priceTag(r.address)} <span class="lh-tier" style="background:#232833;color:${r.calm ? '#8fe0a6' : '#c9b56a'}" title="${r.calm ? 'Up 7% or less today and little traded' : 'Up more than 7% today, or heavily traded'}">${r.calm ? '😌 calm' : '🌊 busy'}</span></span>
          <span class="si-reason">${esc(eurShort(r.marketCapUsd))} cap · ${esc(eurShort(r.liquidityUsd))} pool · ${r.holders.toLocaleString('en-US')} holders${c === null ? '' : ` · ${c >= 0 ? '+' : ''}${c.toFixed(0)}% in 24h`}</span></span>
        <button class="copy follow" data-follow="${esc(r.address)}" title="Follow it live under ⚡ My coins">⚡</button>
        <button class="copy" data-copy="${esc(r.address)}" title="Copy token address">⧉</button>
      </div>`;
    })
    .join('');
}

/** Sections the user opened stay open through the refreshes. */
const openFolds = new Set<string>();
function fold(id: string, title: string, inside: string, show: boolean): string {
  return show ? `<details class="fold" data-fold="${id}"${openFolds.has(id) ? ' open' : ''}><summary>${title}</summary>${inside}</details>` : '';
}
function wireFolds(box: HTMLElement): void {
  box.querySelectorAll<HTMLDetailsElement>('.fold').forEach((d) =>
    d.addEventListener('toggle', () => {
      if (d.open) openFolds.add(d.dataset.fold!);
      else openFolds.delete(d.dataset.fold!);
      refreshPrices();
    }),
  );
}

/** ⏳ The ones that become picks if they live to 12 hours. */
function nextHtml(rows: NextRow[]): string {
  if (rows.length === 0) return '';
  return (
    `<div class="divider">⏳ <b>Next in line: 1 to 12 hours</b> (${rows.length}) · watch only: in our test 0 of 9 rose, 5 halved</div>` +
    rows
      .map((r) => {
        const left = Math.max(1, Math.ceil(SETTLE_HOURS - r.ageHours));
        return `<div class="scan-item" data-addr="${esc(r.address)}">
          <span class="mini-badge" style="background:#2c3340;color:#cfd6e4" title="Can become a pick in about ${left} hours">⏳ ${r.ageHours.toFixed(0)}h</span>
          <span class="si-main"><span class="si-sym">${esc(r.symbol ?? short(r.address))} ${priceTag(r.address)}${r.sameName > 0 ? ' <span class="lh-tier" style="background:#5a4a12;color:#ffeeb0">👥 recycled name</span>' : ''}</span>
            <span class="si-reason">${esc([r.marketCapUsd !== null ? `${eurShort(r.marketCapUsd)} cap` : null, r.holders !== null ? `${r.holders.toLocaleString('en-US')} holders` : null, `can become a pick in about ${left}h`].filter(Boolean).join(' · '))}</span></span>
          <button class="copy follow" data-follow="${esc(r.address)}" title="Follow it live under ⚡ My coins">⚡</button>
          <button class="copy" data-copy="${esc(r.address)}" title="Copy token address">⧉</button>
        </div>`;
      })
      .join('')
  );
}

/** 🔒 The liquidity on its own, in dollars: the first thing to know about a coin. */
function poolTag(p: PickRow): string {
  const l = p.locks?.pool;
  if (!l || l.shut !== true) return ' <span class="lh-tier lh-long" style="background:#4a1f1f;color:#ffd0d0">🔓 liquidity not confirmed locked</span>';
  const money = l.usd !== null && l.usd > 0 ? ` of ${eurShort(l.usd)}` : '';
  return ` <span class="lh-tier lh-long" style="background:#173a26;color:#9ff0bd" title="Locked or burned: that share of the money in its pools cannot be pulled out. Holders can still sell.">🔒 ${l.pct === null ? 'liquidity burned' : `${Math.floor(l.pct)}%${money} liquidity locked`}</span>`;
}

/** One coin that passed, the same wherever it is shown. */
function pickHtml(p: PickRow, extra = ''): string {
        const gc = gradeColors(p.score);
        const v = p.verdict;
        const m = v in LONG_HOLD_TIER_META ? LONG_HOLD_TIER_META[v as keyof typeof LONG_HOLD_TIER_META] : EARLY_VERDICT_META[v as keyof typeof EARLY_VERDICT_META];
        const age = p.ageHours === null ? null : p.ageHours < 1 ? `${Math.max(1, Math.round(p.ageHours * 60))}m old` : p.ageHours < 48 ? `${Math.round(p.ageHours)}h old` : `${Math.floor(p.ageHours / 24)}d old`;
        const meta = [
          p.marketCapUsd !== null ? eurShort(p.marketCapUsd) : null,
          age,
          belowHigh(p),
          p.multiple !== null ? `${p.multiple >= 10 ? p.multiple.toFixed(0) : p.multiple.toFixed(1)}× since spotted` : null,
          p.early && timesTo(p.marketCapUsd) !== null ? `$1M would be ${Math.round(timesTo(p.marketCapUsd)!)}×` : null,
        ]
          .filter(Boolean)
          .join(' · ');
        return `
          <div class="scan-item${p.tier === 1 ? ' gem' : ''}" data-addr="${esc(p.address)}">
            <span class="mini-badge" style="background:${gc.color};color:${gc.textColor}">${p.score === null ? '—' : `${p.score}%`}</span>
            <span class="si-main">
              <span class="si-sym">${p.source === 'tracked' ? '<span title="You are tracking this coin">💼</span> ' : ''}${esc(p.symbol ?? short(p.address))} ${priceTag(p.address, null, false)}
${m ? `<span class="lh-tier" style="background:${m.color};color:${m.textColor}">${esc(m.label.replace(/^[^A-Za-z]+/, ''))}</span>` : ''}
                ${p.deepChecked ? '' : '<span class="lh-tier" style="background:#232833;color:#c9b56a" title="Launch score only: click to run the full check">🌱 not fully checked</span>'}${poolTag(p)}${p.locks ? ` <span class="lh-tier lh-long" style="background:#232833;color:${p.locks.open ? '#c9b56a' : '#8fe0a6'}" title="${esc(p.locks.open ? `Not confirmed: ${p.locks.open}` : 'Every rug route checked is shut')}">${p.locks.open ? '🔓' : '✅'} ${p.locks.shut}/${p.locks.total} checks${p.locks.open ? ` · ${esc(p.locks.why ?? p.locks.open)}` : ''}</span>` : ''}${p.sameName > 0 ? ` <span class="lh-tier" style="background:#5a4a12;color:#ffeeb0" title="Recycled name. In our test, coins 12+ hours old with one halved more often: 7 of 39, against 8 of 268. Check the address.">👥 name used by ${p.sameName} other${p.sameName === 1 ? '' : 's'}</span>` : ''}</span>
              <span class="si-reason">${esc(meta)}${meta && p.headline ? ' · ' : ''}${esc(p.headline ?? '')}</span>${extra}
            </span>
            ${p.source === 'tracked' ? '' : `<button class="copy follow" data-follow="${esc(p.address)}" title="Follow it live under ⚡ My coins">⚡</button>`}
            <button class="copy" data-copy="${esc(p.address)}" title="Copy token address">⧉</button>
          </div>`;
}

const STAKE = 100;
/** Both sides of all its pools (RugCheck). Jupiter's figure counts one side for
 *  some pools and two for others, which would make the payout wrong by up to 2x. */
const poolUsd = (p: PickRow): number => p.locks?.pool?.usd ?? p.liquidityUsd ?? 0;
const dollars = (v: number): string => `$${Math.round(v).toLocaleString('en-US')}`;

/** 💰 What a sale would really pay, from the size of the pool. */
function payHtml(p: MillionRow): string {
  const liq = poolUsd(p);
  if (!(liq > 0)) return '';
  return `<span class="pay" title="Sales are paid out of the pool, which grows slower than the price. Before fees, and less if others sell first.">$${STAKE} would pay out about <b>${dollars(payout(STAKE, liq, 10))}</b> at 10×, <b>${dollars(payout(STAKE, liq, 100))}</b> at 100×</span>`;
}

function renderMillion(res: Extract<PicksResponse, { ok: true }>): void {
  const box = shadow?.querySelector<HTMLDivElement>('.million-box');
  const status = shadow?.querySelector<HTMLDivElement>('.million-status');
  if (!box || !status) return;
  const { rows, near, scores } = res.million;
  setTabCount('million', rows.length);
  status.textContent = `👀 ${res.watching.toLocaleString('en-US')} young coins + ${res.scannedLaunches} launches watched · 💰 ${rows.length} on the list right now`;
  const tag = (p: MillionRow): string => `<span class="pay">${p.hot ? '🔥 ' : ''}traded ${p.volumeX.toFixed(1)}× its cap in 24h</span>${payHtml(p)}`;
  const liq = rows[0] ? poolUsd(rows[0]) : 0;
  const need = liq > 0 ? timesForPayout(STAKE, liq, 1_000_000) : null;
  box.innerHTML =
    `<div class="divider">📊 Of 50 coins like these, a day later: 6 had doubled, none 5×, 10 halved. $100 in each → <b>$91</b> on average</div>` +
    (rows.length ? rows.map((p) => pickHtml(p, tag(p))).join('') : '<div class="scan-empty">No coin meets every rule right now. That is normal: the rules are strict. You get a pop-up the moment one does.</div>') +
    (need !== null ? `<div class="divider">🧮 $${STAKE} → $1M would need ${dollars(need).slice(1)}× (${eurShort(need * (rows[0].marketCapUsd ?? 0))} cap). Best of those 50: about 4×</div>` : '') +
    (near.length
      ? `<div class="divider">🔎 <b>One thing missing</b> (${near.length})</div>${near
          .map(
            (n) => `<div class="scan-item" data-addr="${esc(n.address)}"><span class="mini-badge" style="background:#2c3340;color:#cfd6e4">${n.ageHours === null ? '?' : n.ageHours < 48 ? `${Math.round(n.ageHours)}h` : `${Math.floor(n.ageHours / 24)}d`}</span>
          <span class="si-main"><span class="si-sym">${esc(n.symbol ?? short(n.address))} ${priceTag(n.address)}</span><span class="si-reason">${esc([n.marketCapUsd !== null ? `${eurShort(n.marketCapUsd)} cap` : '', n.lacks].filter(Boolean).join(' · '))}</span></span>
          <button class="copy" data-copy="${esc(n.address)}" title="Copy token address">⧉</button></div>`,
          )
          .join('')}`
      : '') +
    nightRecordHtml(scores);
  wireRowHandlers(box);
  wireFollow(box);
}

function wireFollow(box: HTMLElement): void {
    box.querySelectorAll<HTMLButtonElement>('.follow').forEach((btn) =>
      btn.addEventListener('click', () => {
        btn.textContent = '…';
        chrome.runtime.sendMessage({ type: 'TRACK_GEM', address: btn.dataset.follow ?? '' }, (r: GemsResponse | undefined) => {
          const ok = !chrome.runtime.lastError && r?.ok;
          btn.textContent = ok ? '✓' : '✕';
          btn.title = ok ? 'Following: see ⚡ My coins' : r && !r.ok ? r.error : 'Could not follow it. Try again.';
        });
      }),
    );
}

function refreshPicksBox(): void {
  const box = shadow?.querySelector<HTMLDivElement>('.picks-box');
  const status = shadow?.querySelector<HTMLDivElement>('.picks-status');
  if (!box || !status) return;
  chrome.runtime.sendMessage({ type: 'GET_PICKS' }, (res: PicksResponse | undefined) => {
    if (chrome.runtime.lastError || !box.isConnected) return;
    if (!res || !res.ok) {
      status.textContent = res && !res.ok ? res.error : 'Top Picks unavailable.';
      return;
    }
    takeKnown(res.prices);
    renderMillion(res);
    const early = res.picks.filter((p) => p.early);
    const small = res.picks.filter(stillSmall);
    const older = res.picks.filter((p) => !p.early && !stillSmall(p));
    setTabCount('picks', early.length);
    status.textContent = `👀 ${res.watching.toLocaleString('en-US')} young coins + ${res.scannedLaunches} launches watched · 🌱 ${early.length} early pick${early.length === 1 ? '' : 's'} right now`;
    const h = res.hidden;
    const kept = [
      h.pool ? `${h.pool} not locked` : '',
      h.falling ? `${h.falling} falling or bot-traded` : '',
      h.bots ? `${h.bots} bot-made crowd` : '',
      h.leaving ? `${h.leaving} losing holders` : '',
    ].filter(Boolean);
    box.innerHTML =
      `<div class="divider">🔒 80%+ locked only${kept.length ? ` · hidden: ${kept.join(', ')}` : ''}</div>` +
      `<div class="divider">🌱 <b>Early: 12 hours to 3 days</b> (${early.length}) · in our test 17 of 74 rose, 15 halved</div>` +
      (early.length === 0 ? '<div class="scan-empty">None passes right now. Scanning goes on every minute, even with this closed, and you get a pop-up when a strong one passes.</div>' : early.map((p) => pickHtml(p)).join('')) +
      (small.length ? `<div class="divider">💎 <b>Still small: 3 to 7 days</b> (${small.length}) · in our test 26 of 50 rose, 4 halved</div>${small.map((p) => pickHtml(p)).join('')}` : '') +
      nextHtml(res.next) +
      fold('crashed', `📉 Already crashed once (${res.crashed.length}): 65%+ below their high`, `<div class="divider">Kept apart because the early gains are gone. To be fair to them: in our test, 16 of 41 coins this far down were higher later, about as many as the rest.</div>${res.crashed.map((p) => pickHtml(p)).join('')}`, res.crashed.length > 0) +
      fold('older', `🕰 Older or bigger (${older.length})`, older.map((p) => pickHtml(p)).join(''), older.length > 0) +
      fold('night', `🌙 Steadiest overnight (${res.overnight.length}): old coins, for not losing rather than growing`, overnightHtml(res.overnight, res.nightScores), true);
    wireFolds(box);
    refreshPrices();
    wireRowHandlers(box);
    wireFollow(box);
  });
}

/** One dot per data source, so a failing API is visible instead of mysterious. */
function refreshHealth(): void {
  const el = shadow?.querySelector<HTMLDivElement>('.health');
  const noteEl = shadow?.querySelector<HTMLDivElement>('.health-note');
  if (!el || !noteEl) return;
  chrome.runtime.sendMessage({ type: 'GET_HEALTH' }, (res: HealthResponse | undefined) => {
    if (chrome.runtime.lastError || !el.isConnected || !res?.ok) return;
    const color = { ok: '#46a758', degraded: '#ffb224', down: '#e5484d', idle: '#4a5060' } as const;
    const word = { ok: 'working', degraded: 'unreliable', down: 'not answering', idle: 'not used yet' } as const;
    el.innerHTML =
      '<span class="h-title">Data</span>' +
      res.sources
        .map((r) => `<span class="h-item" title="${esc(r.label)}: ${word[r.status]}${r.note ? ` — ${esc(r.note)}` : ''}"><span class="h-dot" style="background:${color[r.status]}"></span>${esc(r.label)}</span>`)
        .join('');
    const notes = res.sources.filter((r) => r.note && r.status !== 'idle').map((r) => r.note as string);
    noteEl.textContent = notes[0] ?? '';
    noteEl.style.display = notes.length ? 'block' : 'none';
  });
}

let radarShowRejected = false;

function refreshRadarBox(force: boolean): void {
  const box = shadow?.querySelector<HTMLDivElement>('.radar-box');
  const status = shadow?.querySelector<HTMLDivElement>('.radar-status');
  if (!box || !status) return;
  chrome.runtime.sendMessage({ type: force ? 'RUN_RADAR' : 'GET_RADAR' }, (res: RadarResponse | undefined) => {
    if (chrome.runtime.lastError || !box.isConnected) return;
    if (!res || !res.ok) {
      status.textContent = res && !res.ok ? res.error : 'Radar unavailable.';
      return;
    }
    takeKnown(res.prices);
    const best = res.rows.filter((r) => r.kind === 'deep' && r.passed && (r.verdict === 'CANDIDATE' || r.verdict === 'STRONG')).length;
    const deepPassed = res.rows.filter((r) => r.kind === 'deep' && r.passed).length;
    const rejected = res.rows.filter((r) => r.kind === 'deep' && !r.passed);
    const ago = res.sweptAt ? Math.max(0, Math.round((Date.now() - res.sweptAt) / 1000)) : null;
    status.innerHTML =
      `${res.sweeping ? '<span class="live-dot"></span> scanning · ' : ''}` +
      `👀 ${res.watching.toLocaleString('en-US')} young coins watched · ✅ ${deepPassed} passed the deep check · 🏆 ${best} best` +
      (ago !== null ? ` · ${ago < 90 ? `${ago}s` : `${Math.round(ago / 60)}m`} ago` : ' · first scan running');
    const shown = res.rows.filter((r) => radarShowRejected || r.passed);
    const toggle = rejected.length
      ? `<button class="rescan radar-rej">${radarShowRejected ? 'hide' : 'show'} ${rejected.length} rejected</button>`
      : '';
    if (shown.length === 0) {
      box.innerHTML = `<div class="scan-empty">${
        res.rows.length === 0
          ? 'First scan in progress — young coins (12 hours – 21 days, under $5M) appear here within a few minutes and keep updating every minute.'
          : 'Nothing passes right now — most young coins don\u2019t. Scanning continues every minute.'
      }</div>${toggle}`;
    } else {
      const young = shown.filter((r) => r.ageDays !== null && r.ageDays <= EARLY_MAX_HOURS / 24);
      const rest = shown.filter((r) => !young.includes(r));
      const rowsHtml = (list: RadarRow[]) =>
        list
          .map((r) => {
            const meta = [r.ageDays !== null ? (r.ageDays < 2 ? `${Math.round(r.ageDays * 24)}h old` : `${Math.floor(r.ageDays)}d old`) : null, r.marketCapUsd !== null ? eurShort(r.marketCapUsd) : null]
              .filter(Boolean)
              .join(' · ');
            let badge: string;
            let tag: string;
            if (r.kind === 'quick') {
              badge = `<span class="mini-badge" style="background:#2c3340;color:#cfd6e4" title="Passed the quick screen. Gets its score after the full check, best first.">⏳</span>`;
              tag = '<span class="lh-tier" style="background:#2c3340;color:#9fb0c8">full check next</span>';
            } else {
              const gc = gradeColors(r.score);
              const v = r.verdict as string;
              const m = v in LONG_HOLD_TIER_META ? LONG_HOLD_TIER_META[v as keyof typeof LONG_HOLD_TIER_META] : EARLY_VERDICT_META[v as keyof typeof EARLY_VERDICT_META];
              badge = `<span class="mini-badge" style="background:${gc.color};color:${gc.textColor}">${r.score === null ? '—' : `${r.score}%`}</span>`;
              tag = m ? `<span class="lh-tier" style="background:${m.color};color:${m.textColor}">${esc(m.label)}</span>` : '';
            }
            const top = r.kind === 'deep' && r.passed && (r.verdict === 'CANDIDATE' || r.verdict === 'STRONG');
            return `
          <div class="scan-item${top ? ' gem' : ''}" data-addr="${esc(r.address)}">
            ${badge}
            <span class="si-main">
              <span class="si-sym">${esc(r.symbol ?? short(r.address))} ${priceTag(r.address)}${tag}</span>
              <span class="si-reason">${esc(r.kind === 'quick' ? (r.headline ?? meta) : `${meta}${meta && r.headline ? ' · ' : ''}${r.headline ?? ''}`)}</span>
            </span>
            <button class="copy" data-copy="${esc(r.address)}" title="Copy token address">⧉</button>
          </div>`;
          })
          .join('');
      box.innerHTML =
        `<div class="divider">🌱 Early: 12 hours to 3 days old (${young.length})</div>${young.length ? rowsHtml(young) : '<div class="scan-empty">None right now.</div>'}` +
        fold('radar-older', `🕰 Older than 3 days (${rest.length})`, rowsHtml(rest), rest.length > 0) +
        toggle;
      wireFolds(box);
    }
    wireRowHandlers(box);
    box.querySelector('.radar-rej')?.addEventListener('click', () => {
      radarShowRejected = !radarShowRejected;
      refreshRadarBox(false);
    });
  });
}

/** 🌱 Tracked gems: spotted-at → now multiple, stage, latest event. */
function refreshGemsBox(): void {
  const box = shadow?.querySelector<HTMLDivElement>('.gems-box');
  const pf = shadow?.querySelector<HTMLDivElement>('.gem-portfolio');
  if (!box || !pf) return;
  chrome.runtime.sendMessage({ type: 'GET_GEMS' }, (res: GemsResponse | undefined) => {
    if (chrome.runtime.lastError || !box.isConnected) return;
    if (!res || !res.ok) {
      box.innerHTML = `<div class="scan-empty">${esc(res && !res.ok ? res.error : 'Gem tracker unavailable.')}</div>`;
      return;
    }
    takeKnown(res.prices);
    // The honest wallet number: equal money in every pick at first sight.
    const rows = res.portfolio.filter((p) => p.measured > 0);
    pf.innerHTML = rows.length
      ? `<div class="pf-line">If you'd put the same amount into <b>every</b> pick at first sight: ${rows
          .map((p) => {
            const m = p.portfolioMultiple ?? 0;
            return `<span class="pf-chip ${m >= 1 ? 'up' : 'down'}" title="${p.measured} picks measured · ${p.alive} still alive · best ${p.bestSymbol ?? '—'} ${p.bestMultiple?.toFixed(1) ?? '—'}×">${p.horizonDays}d: <b>${m.toFixed(2)}×</b></span>`;
          })
          .join(' ')}</div>`
      : '';
    setTabCount('holds', res.gems.filter((g) => g.status === 'ACTIVE').length);
    if (res.gems.length === 0) {
      box.innerHTML = `<div class="scan-empty">Nothing yet. Coins that survive 12 hours and pass appear here automatically (keep the browser open). Or open any coin and hit "🌱 Track".</div>`;
      return;
    }
    box.innerHTML = res.gems
      .slice(0, 25)
      .map((g) => {
        const sm = GEM_STAGE_META[g.status === 'DROPPED' ? 'DROPPED' : g.stage];
        const mult = g.lastMcap !== null ? g.lastMcap / g.spottedMcap : null;
        const multTxt = mult === null ? '' : `${mult >= 10 ? mult.toFixed(0) : mult.toFixed(1)}×`;
        const ev = g.status === 'DROPPED' ? `✂ ${g.dropReason ?? 'dropped'}` : (g.events[0]?.text ?? '');
        return `
          <div class="scan-item${g.status === 'ACTIVE' && mult !== null && mult >= 2 ? ' gem' : ''}" data-addr="${esc(g.address)}">
            <span class="mini-badge" style="background:${mult === null ? '#3a3f4c' : mult >= 1 ? '#2e7d4f' : '#8a3a10'};color:#fff">${esc(multTxt || '—')}</span>
            <span class="si-main">
              <span class="si-sym">${esc(g.symbol ?? short(g.address))} ${priceTag(g.address)}<span class="lh-tier" style="background:${sm.color};color:${sm.textColor}">${esc(sm.label)}</span><span class="mcap">${esc(eurShort(g.spottedMcap))} → ${esc(g.lastMcap !== null ? eurShort(g.lastMcap) : '?')}</span></span>
              <span class="si-reason">${esc(ev)}</span>
            </span>
            <button class="copy" data-copy="${esc(g.address)}" title="Copy token address">⧉</button>
            <button class="copy untrack" data-untrack="${esc(g.address)}" title="Stop tracking">✕</button>
          </div>`;
      })
      .join('');
    wireRowHandlers(box);
    box.querySelectorAll<HTMLButtonElement>('.untrack').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        chrome.runtime.sendMessage({ type: 'UNTRACK_GEM', address: btn.getAttribute('data-untrack') ?? '' }, () => refreshGemsBox());
      });
    });
  });
}

/** Anyone can launch a coin under a name that is already popular. */
function renderTwins(el: HTMLDivElement | null, a: TokenAnalysis): void {
  const symbol = a.identity.symbol;
  if (!el || !symbol) return;
  chrome.runtime.sendMessage({ type: 'SAME_NAME', address: a.identity.address, symbol }, (r: SameNameResponse | undefined) => {
    if (chrome.runtime.lastError || !el.isConnected || !r?.ok || r.others === 0) return;
    const n = r.others;
    el.innerHTML = `<div class="rug-banner" style="background:#5a4a12;color:#ffeeb0"><b>👥 ${n} other coin${n === 1 ? '' : 's'} use${n === 1 ? 's' : ''} the name ${esc(symbol)}</b><span>${
      r.isBiggest ? 'This is the biggest of them, which does not make it the original.' : `This is not the biggest: that one is ${esc(short(r.biggest?.address ?? ''))}${r.biggest?.marketCapUsd ? ` at ${esc(eurShort(r.biggest.marketCapUsd))}` : ''}.`
    } Always check the address, not the name.</span></div>`;
  });
}

/** The rug routes, one by one: shut, open, or not checked. */
function locksHtml(a: TokenAnalysis): string {
  const locks = checkLocks(a);
  const s = summarizeLocks(locks, a);
  const mark = (v: boolean | null) => (v === true ? '<b style="color:#8fe0a6">🔒</b>' : v === false ? '<b style="color:#ff8f8f">✗</b>' : '<b style="color:#c9b56a">?</b>');
  return `<details class="locks"${s.open ? ' open' : ''}><summary>${s.open ? '🔓' : '🔒'} <b>${s.shut} of ${s.total} locks confirmed</b>${s.open ? '' : ': no known way for its makers to take your money'}</summary>
    <ul>${locks.map((l) => `<li title="${esc(l.note)}">${mark(l.shut)} <span>${esc(l.label)}${l.shut === true ? '' : `<i>${esc(l.note)}</i>`}</span></li>`).join('')}</ul>
    <div class="muted">Locks stop theft. They don't stop holders selling, so a fully locked coin can still go to zero.</div></details>`;
}

/** Dextools lists every pool of a coin, including ones with a few dollars in them. */
function sidePoolHtml(a: TokenAnalysis): string {
  const pair = isDextools() ? pairFromUrl() : null;
  const here = pair ? (pairState.get(pair)?.liquidityUsd ?? null) : null;
  const main = a.market?.liquidityEur ?? null;
  if (here === null || main === null || here >= main * 0.05) return '';
  const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
  return `<div class="rug-banner" style="background:#5a4a12;color:#ffeeb0"><b>⚠ This page shows a side pool with only ${usd(here)} in it</b><span>The coin's main pool holds ${usd(main)}. The chart and price here can be far off. The checks below use the main pool.</span></div>`;
}

/** The 4-pillar breakdown shared by the early and long-hold views. */
function pillarsHtml(pillars: LongHoldResult['pillars'], disqualifiers: string[]): string {
  const dq = disqualifiers.length
    ? `<h4>⛔ Disqualified</h4><ul>${disqualifiers.map((d) => `<li><span class="pts bad">✗</span><span>${esc(d)}</span></li>`).join('')}</ul>`
    : '';
  return (
    dq +
    pillars
      .map((p) => {
        const pct = Math.round((p.score / p.max) * 100);
        const notes = [
          ...p.good.map((g) => `<li><span class="pts good">✓</span><span>${esc(g)}</span></li>`),
          ...p.bad.map((b) => `<li><span class="pts bad">✗</span><span>${esc(b)}</span></li>`),
          ...p.unknown.map((u) => `<li class="gap">Not verified: ${esc(u)}</li>`),
        ].join('');
        return `<div class="lh-pillar"><div class="lh-row"><span>${esc(p.label)}</span><span>${p.score}/${p.max}</span></div>
          <div class="lh-bar"><div style="width:${pct}%;background:${gradeColors(pct).color}"></div></div><ul>${notes}</ul></div>`;
      })
      .join('')
  );
}

/** Long-hold verdict inside the token card (loads after the main grade). */
/** "Max size" line: a ceiling from the user's own bankroll (lib/sizing.ts). */
function sizeLineHtml(stage: SizingStage, analysis: TokenAnalysis, settings: SettingsResponse | undefined): string {
  const s = settings && settings.ok ? settings : null;
  const exit = assessExitReality(analysis.market, analysis.mint);
  const plan = planPosition(s?.bankrollUsd ?? null, s?.riskPct ?? null, stage, exit.maxToleratedUsd);
  return `<div class="size-line">🧮 <b>${esc(plan.headline)}</b>${
    plan.notes.length ? `<ul>${plan.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''
  }</div>`;
}

function renderLongHold(el: HTMLDivElement | null, address: string, analysis: TokenAnalysis): void {
  if (!el) return;
  let settings: SettingsResponse | undefined;
  chrome.runtime.sendMessage({ type: 'GET_SETTINGS' }, (r: SettingsResponse | undefined) => {
    void chrome.runtime.lastError;
    settings = r;
    // Settings can land after the verdict rendered — fill the line in then.
    const slot = el.querySelector<HTMLElement>('.size-slot');
    if (slot?.dataset.stage) slot.innerHTML = sizeLineHtml(slot.dataset.stage as SizingStage, analysis, settings);
  });
  const sizeSlot = (stage: SizingStage) => `<div class="size-slot" data-stage="${stage}">${sizeLineHtml(stage, analysis, settings)}</div>`;
  el.innerHTML = '<div class="lh-box muted">🏔 Long-hold check: loading price history…</div>';
  chrome.runtime.sendMessage({ type: 'GET_LONGHOLD', address }, (res: LongHoldResponse | undefined) => {
    if (chrome.runtime.lastError || !el.isConnected || currentAddress !== address) return;
    if (!res || !res.ok) {
      el.innerHTML = `<div class="lh-box muted">🏔 Long-hold check unavailable${res && !res.ok ? ` — ${esc(res.error)}` : ''}.</div>`;
      return;
    }
    const trackBtn = res.tracked
      ? '<button class="watch-btn track-btn" disabled>🌱 Tracking ✓</button>'
      : '<button class="watch-btn track-btn" title="Follow this coin from now: milestone alerts, and an alert the moment the thesis breaks">🌱 Follow this coin</button>';
    const wireTrack = () => {
      const b = el.querySelector<HTMLButtonElement>('.track-btn');
      if (!b || res.tracked) return;
      b.addEventListener('click', () => {
        b.disabled = true;
        b.textContent = '🌱 adding…';
        chrome.runtime.sendMessage({ type: 'TRACK_GEM', address }, (r2: GemsResponse | undefined) => {
          b.textContent = r2?.ok ? '🌱 Tracking ✓' : `✕ ${r2 && !r2.ok ? r2.error : 'failed'}`;
          if (!r2?.ok) b.disabled = false;
        });
      });
    };

    // Under 3 days old: the EARLY view — this is where a long hold starts.
    const e = res.early;
    if (e && e.stage !== 'ROOTED') {
      const vm = EARLY_VERDICT_META[e.verdict];
      const sm = GEM_STAGE_META[e.stage];
      const lead = e.disqualifiers[0] ?? (e.verdict === 'TOO_NEW' ? e.concerns[0] : e.strengths[0]) ?? e.concerns[0] ?? '';
      const age = e.ageHours === null ? '' : e.ageHours < 1 ? `${Math.round(e.ageHours * 60)} min old` : e.ageHours < 48 ? `${e.ageHours.toFixed(1)}h old` : `${Math.floor(e.ageHours / 24)} days old`;
      const curve = e.curveProgressPct !== null && e.curveProgressPct < 100 ? ` · curve ${e.curveProgressPct.toFixed(0)}%` : '';
      el.innerHTML = `
        <div class="lh-box">
          <div class="lh-head">
            <span class="lh-tier" style="background:${sm.color};color:${sm.textColor}">${esc(sm.label)}</span>
            <span class="lh-tier" style="background:${vm.color};color:${vm.textColor}">${esc(vm.label)}</span>
            <span class="lh-score">${e.score === null ? '—' : `${e.score}%`}</span>
            <span class="muted" style="font-size:10.5px">Early conviction · ${esc(age)}${esc(curve)}</span>
          </div>
          <div class="lh-lead">${esc(lead)}</div>
          ${sizeSlot(e.verdict === 'STRONG' || e.verdict === 'PROMISING' ? (e.stage === 'SEED' ? 'launch' : 'young') : 'reject')}
          <div class="row" style="margin-top:6px">${trackBtn}</div>
          <details><summary>Why — 4 pillars</summary>${pillarsHtml(e.pillars, e.disqualifiers)}
            <div class="disclaimer">There is little evidence this early, and most young coins still die, whatever they score. Tracking re-checks it for you and alerts if the thesis breaks. Size it to lose.</div>
          </details>
        </div>`;
      wireTrack();
      return;
    }

    const r = res.result;
    const tm = LONG_HOLD_TIER_META[r.tier];
    const lead =
      r.tier === 'TOO_EARLY'
        ? `Only ${r.ageDays !== null ? `${Math.max(0, r.ageDays).toFixed(1)} days` : 'hours'} old — about 80% of launches die within 48h. Check back after day 3.`
        : (r.disqualifiers[0] ?? r.strengths[0] ?? r.concerns[0] ?? '');
    el.innerHTML = `
      <div class="lh-box">
        <div class="lh-head">
          <span class="lh-tier" style="background:${tm.color};color:${tm.textColor}">${esc(tm.label)}</span>
          <span class="lh-score">${r.score === null ? '—' : `${r.score}%`}</span>
          <span class="muted" style="font-size:10.5px">Staying Power · ${r.historyDays}d of price history</span>
        </div>
        <div class="lh-lead">${esc(lead)}</div>
        ${sizeSlot(r.tier === 'CANDIDATE' ? 'rooted' : r.tier === 'WATCH' || r.tier === 'LATE' ? 'young' : 'reject')}
        <div class="row" style="margin-top:6px">${trackBtn}</div>
        <details><summary>Why — 6 pillars</summary>${pillarsHtml(r.pillars, r.disqualifiers)}
          <div class="disclaimer">Built from what separated survivors from the ~95% that die. Even CANDIDATE coins often fail — size every position to lose it.</div>
        </details>
      </div>`;
    wireTrack();
  });
}

function refreshWatchlistBox(): void {
  const box = shadow?.querySelector<HTMLDivElement>('.watchlist-box');
  if (!box) return;
  chrome.runtime.sendMessage({ type: 'GET_WATCHLIST' }, (res: WatchlistResponse | undefined) => {
    if (chrome.runtime.lastError || !res?.ok || !box.isConnected) return;
    if (res.watchlist.length === 0) {
      box.innerHTML = `<div class="scan-empty">Nothing watched — open a coin and hit "👁 Watch".</div>`;
      return;
    }
    box.innerHTML = res.watchlist
      .map((w) => {
        const gc = gradeColors(w.last.grade);
        const liqDrift =
          w.baseline.liquidityEur && w.last.liquidityEur
            ? Math.round((w.last.liquidityEur / w.baseline.liquidityEur - 1) * 100)
            : null;
        const drift = liqDrift === null ? '' : ` · liq ${liqDrift >= 0 ? '+' : ''}${liqDrift}%`;
        return `
          <div class="scan-item" data-addr="${esc(w.address)}">
            <span class="mini-badge" style="background:${gc.color};color:${gc.textColor}">${w.last.grade === null ? '—' : `${w.last.grade}%`}</span>
            <span class="si-main">
              <span class="si-sym">${esc(w.symbol ?? short(w.address))}</span>
              <span class="si-reason">${w.alerted.length > 0 ? `🚨 ${w.alerted.length} alert${w.alerted.length > 1 ? 's' : ''} fired` : 'no rug conditions detected'}${esc(drift)}</span>
            </span>
            <button class="copy unwatch" data-unwatch="${esc(w.address)}" title="Stop watching">✕</button>
          </div>`;
      })
      .join('');
    box.querySelectorAll<HTMLElement>('.scan-item').forEach((el) => {
      el.addEventListener('click', () => {
        const addr = el.getAttribute('data-addr');
        if (addr) void analyze(addr, true);
      });
    });
    box.querySelectorAll<HTMLButtonElement>('.unwatch').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        chrome.runtime.sendMessage({ type: 'UNWATCH_TOKEN', address: btn.getAttribute('data-unwatch') ?? '' }, () =>
          refreshWatchlistBox(),
        );
      });
    });
  });
}

/** A tiny 𝕏 link per row: the coin's own account if it has one, else a live
 *  cashtag search — one click, no typing, no card needed. */
function xIconLink(twitter: string | null, symbol: string | null, address: string): string {
  if (twitter) {
    const url = twitter.startsWith('http') ? twitter : `https://x.com/${twitter.replace(/^@/, '')}`;
    return `<a class="x-icon has" href="${esc(url)}" target="_blank" rel="noreferrer" title="Open this coin's X account">𝕏</a>`;
  }
  return `<a class="x-icon" href="${esc(xSearchUrl(xMonitorQuery(symbol, address), true))}" target="_blank" rel="noreferrer" title="No linked X — click to search live chatter on X">𝕏?</a>`;
}

/** Live coins first, then unknown, then dumping, then already-dead. */
function stateRank(s: FeedRow['liveState']): number {
  return s === 'DEAD' ? 3 : s === 'DUMPING' ? 2 : s === 'UNKNOWN' ? 1 : 0;
}

function eurShort(v: number): string {
  if (v >= 1_000_000_000) return `$${(v / 1_000_000_000).toFixed(1)}B`;
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(0)}k`;
  return `$${v.toFixed(0)}`;
}

/** Row click = full scan; ⧉ = one-click copy of the mint address. */
function wireRowHandlers(list: HTMLElement): void {
  list.querySelectorAll<HTMLElement>('.scan-item').forEach((el) => {
    el.addEventListener('click', () => {
      const addr = el.getAttribute('data-addr');
      if (addr) void analyze(addr, true);
    });
  });
  list.querySelectorAll<HTMLButtonElement>('.copy').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (btn.dataset.copy === undefined) return; // another small button sharing the look
      copyToClipboard(btn.getAttribute('data-copy') ?? '', btn);
    });
  });
  // The 𝕏 link opens X in a new tab; don't also trigger the row's scan.
  list.querySelectorAll<HTMLElement>('.x-icon').forEach((a) => {
    a.addEventListener('click', (e) => e.stopPropagation());
  });
}

function copyToClipboard(text: string, btn: HTMLButtonElement): void {
  if (!text) return;
  // Remembered once, so a second quick click can't leave the button stuck on ✓.
  const label = (btn.dataset.label ??= btn.textContent ?? '⧉');
  const show = (mark: string, ok: boolean) => {
    btn.textContent = mark;
    btn.classList.toggle('copied', ok);
    setTimeout(() => {
      btn.textContent = label;
      btn.classList.remove('copied');
    }, 1200);
  };
  void navigator.clipboard.writeText(text).then(() => show('✓', true), () => show('✕', false));
}

function ageShort(m: number | null): string {
  if (m === null) return '';
  if (m < 60) return `${Math.round(m)}m`;
  if (m < 1440) return `${(m / 60).toFixed(1)}h`;
  return `${(m / 1440).toFixed(0)}d`;
}

/* ── Inline badges: risk chips injected into the site's own rows ────────
 * The primary browsing experience: every Solana token link on the page gets a
 * small colored `👑 score SIGNAL` chip appended inside it, scanned automatically
 * as rows appear (the 1.5s tick sweeps new DOM — covers infinite scroll and
 * live-updating lists). Clicking a chip opens the full breakdown in the panel.
 * On dextools.io, links carry PAIR addresses; those are batch-resolved to base
 * token mints via DexScreener in the background first.
 */

interface InlineResult {
  score: number;
  signal: Signal;
  topReason: string | null;
  quality: number | null;
  grade: number | null;
  rugVerdict: 'HIGH' | 'POSSIBLE' | 'LOW' | 'UNVERIFIED';
  insufficient: boolean;
  unverified: boolean;
  tooNew: Youth | null;
  pool: PoolIcon['s'];
  /** 🌱 launch score — shown instead of the grade until the coin is fully scanned. */
  early: { score: number | null; verdict: EarlyVerdict; headline: string | null } | null;
}

const inlineResults = new Map<string, InlineResult | 'pending'>();
const badgeEls = new Map<string, Set<HTMLElement>>(); // mint → live badge elements
const badgedLinks = new WeakSet<HTMLAnchorElement>();
let inlineQueue: string[] = [];
let inlineWorkers = 0;
let resolvingPairs = false;

function sweepInlineBadges(): void {
  if (!INLINE_BADGES.enabled || inlineResults.size >= INLINE_BADGES.maxPerPage) return;

  const pendingPairs: Array<{ a: HTMLAnchorElement; pair: string }> = [];

  document.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((a) => {
    if (badgedLinks.has(a)) return;
    const href = a.getAttribute('href') ?? '';

    const mint = matchFirst(MINT_HREF_RES, href);
    if (mint) {
      badgedLinks.add(a);
      attachBadge(a, mint);
      queueInlineScan(mint);
      return;
    }

    // Pair links (dextools pair-explorer, dexscreener) need a DexScreener
    // lookup first. Do NOT mark the anchor as badged yet: if the pool is too
    // new to be indexed the sweep must be able to come back to it, which is
    // exactly the case on a "live new pairs" page.
    if (!solanaPairRoute()) return;
    const pair = matchFirst(PAIR_HREF_RES, href);
    if (!pair) return;
    const entry = pairState.get(pair);
    if (entry?.state === 'done' && entry.mint) {
      badgedLinks.add(a);
      attachBadge(a, entry.mint);
      queueInlineScan(entry.mint);
    } else if (!entry || (entry.state === 'failed' && entry.attempts < PAIR_MAX_ATTEMPTS)) {
      pendingPairs.push({ a, pair });
    }
  });

  if (pendingPairs.length > 0 && !resolvingPairs) {
    resolvingPairs = true;
    void resolvePairMints(pendingPairs.map((p) => p.pair))
      .then((map) => {
        for (const { a, pair } of pendingPairs) {
          const mintAddr = map.get(pair);
          if (!mintAddr || !a.isConnected || badgedLinks.has(a)) continue;
          badgedLinks.add(a);
          attachBadge(a, mintAddr);
          queueInlineScan(mintAddr);
        }
      })
      .finally(() => {
        resolvingPairs = false;
      });
  }
}

/** Append the chip INSIDE the link (keeps table layouts intact). */
function attachBadge(anchor: HTMLAnchorElement, mint: string): void {
  const chip = document.createElement('span');
  chip.setAttribute('data-ck-badge', mint);
  chip.style.cssText =
    'all:initial;display:inline-flex;align-items:center;gap:3px;margin-left:6px;padding:1px 7px;' +
    'border-radius:999px;font:700 10px/1.7 system-ui,sans-serif;letter-spacing:.02em;' +
    'cursor:pointer;vertical-align:middle;white-space:nowrap;background:#3a3f4c;color:#e6e8ee;';
  chip.textContent = '👑 …';
  chip.title = 'CRYPTO-KING: scanning…';
  chip.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    collapsed = false;
    void analyze(mint, true); // full scan in the panel
  });
  anchor.appendChild(chip);

  let set = badgeEls.get(mint);
  if (!set) {
    set = new Set();
    badgeEls.set(mint, set);
  }
  set.add(chip);
  paintBadges(mint); // paint immediately if a result already exists
}

function queueInlineScan(mint: string): void {
  if (inlineResults.has(mint)) return;
  inlineResults.set(mint, 'pending');
  inlineQueue.push(mint);
  pumpInlineQueue();
}

function pumpInlineQueue(): void {
  while (inlineWorkers < INLINE_BADGES.scanConcurrency && inlineQueue.length > 0) {
    const mint = inlineQueue.shift();
    if (!mint) break;
    inlineWorkers++;
    void requestAnalysis(mint, /*lite*/ true)
      .then((res) => {
        inlineResults.set(
          mint,
          res.ok
            ? {
                score: res.risk.riskScore,
                signal: res.risk.signal,
                topReason: res.risk.reasons[0]?.text ?? null,
                quality: res.quality.insufficientData ? null : res.quality.qualityScore,
                grade: computeKingGrade(res.analysis, res.risk, res.quality).grade,
                tooNew: computeKingGrade(res.analysis, res.risk, res.quality).tooNew,
                rugVerdict: assessRugPotential(res.analysis, res.risk).verdict,
                insufficient: res.risk.insufficientData,
                // Same rule as the feed: only a full check knows the largest wallet.
                unverified: res.analysis.holders?.largestNonLpWalletPct == null || res.analysis.market === null,
                pool: poolIcon(res.analysis).s,
                early: launchScore(res.analysis, res.risk),
              }
            : { score: 0, signal: 'NEUTRAL', topReason: null, quality: null, grade: null, tooNew: null, pool: 'unsure', rugVerdict: 'UNVERIFIED', insufficient: true, unverified: true, early: null },
        );
        paintBadges(mint);
      })
      .finally(() => {
        inlineWorkers--;
        pumpInlineQueue();
      });
  }
}

function paintBadges(mint: string): void {
  const result = inlineResults.get(mint);
  const els = badgeEls.get(mint);
  if (!result || result === 'pending' || !els) return;
  const rugFlag = result.rugVerdict === 'HIGH' ? '🚩' : '';
  // Not fully scanned → the 🌱 launch score (what's knowable now), never an
  // audit grade capped by missing data (that's how unchecked coins all read 50%).
  const useEarly = result.unverified && result.early !== null && !result.insufficient;
  const em = useEarly ? EARLY_VERDICT_META[result.early!.verdict] : null;
  const gc = gradeColors(result.grade);
  const wait = result.tooNew && result.early?.verdict !== 'REJECT' ? result.tooNew : null;
  const label = result.insufficient
    ? '👑 ?'
    : wait
      ? `${rugFlag}⏳ ${(useEarly ? result.early!.score : result.grade) ?? '?'}%`
    : useEarly
      ? `${rugFlag}🌱 ${result.early!.verdict === 'REJECT' ? '✗' : `${result.early!.score ?? '?'}%`}`
      : `${rugFlag}👑 ${result.grade}%`;
  const bg = result.insufficient ? '#3a3f4c' : wait ? TOO_NEW_META.color : em ? em.color : gc.color;
  const fg = result.insufficient ? '#e6e8ee' : wait ? TOO_NEW_META.textColor : em ? em.textColor : gc.textColor;
  // All numbers same direction as the grade: higher = better.
  const tip = result.insufficient
    ? 'CRYPTO-KING: not enough data — click for details'
    : wait
      ? `CRYPTO-KING ⏳ TOO NEW: ${wait.headline}`
    : useEarly
      ? `CRYPTO-KING 🌱 launch score ${result.early!.score ?? '?'}% (${EARLY_VERDICT_META[result.early!.verdict].label}) — ${result.early!.headline ?? 'first-minute signals'}. Holders/LP not fully verified yet — click for the full audit.`
      : `CRYPTO-KING: ${result.rugVerdict === 'HIGH' ? '🚩 RUG POTENTIAL HIGH · ' : result.rugVerdict === 'POSSIBLE' ? '🚩 rug possible · ' : ''}King Grade ${result.grade}% (${gradeLabel(result.grade)}) · safety ${100 - result.score}/100` +
      `${result.quality !== null ? ` · quality ${result.quality}/100` : ''}` +
      `${result.unverified ? ' — holders/LP not verified yet, grade capped' : ''}` +
      `${result.topReason ? ` — top risk: ${result.topReason}` : ''} · click for full breakdown`;
  const lock = result.pool === 'locked' ? ' 🔒' : result.pool === 'open' ? ' 🔓' : '';
  for (const el of els) {
    if (!el.isConnected) {
      els.delete(el);
      continue;
    }
    el.textContent = label + lock;
    el.style.background = bg;
    el.style.color = fg;
    el.title = tip;
  }
}

/** 🌱 launch score from a scan (pure; same model the background uses for the feed). */
function launchScore(a: TokenAnalysis, risk: RiskResult): InlineResult['early'] {
  const e = assessEarlyGem(a, risk, { history: a.seen ?? [] });
  return { score: e.score, verdict: e.verdict, headline: e.disqualifiers[0] ?? e.strengths[0] ?? e.concerns[0] ?? null };
}

/** Pull a base58 mint out of raw input: a bare address, or a gmgn/pump/solscan URL. */
function extractAddress(raw: string): string | null {
  const s = raw.trim();
  if (BASE58_RE.test(s)) return s;
  const patterns = [/\/sol\/token\/(\S+)/, /\/coin\/(\S+)/, /solscan\.io\/token\/(\S+)/, new RegExp(`(${BASE58})`)];
  for (const re of patterns) {
    const m = s.match(re);
    if (m && BASE58_RE.test(m[1])) return m[1];
  }
  return null;
}

function showLoading(address: string): void {
  if (collapsed) return;
  const body = cardBody();
  body.innerHTML = `<div><span class="spin"></span> <span class="muted">Scanning ${esc(short(address))}…</span></div>`;
}

function showError(message: string): void {
  if (collapsed) return;
  const body = cardBody();
  body.innerHTML = `
    <div class="head">
      <span class="badge" style="background:#3a3f4c;color:#e6e8ee">NO DATA</span>
      <span class="sym">${esc(message)}</span>
    </div>
    <button class="back-btn">← Scan another token</button>`;
  body.querySelector('.back-btn')?.addEventListener('click', backToHome);
}

function render(analysis: TokenAnalysis, risk: RiskResult, quality: QualityResult, mock: boolean): void {
  if (collapsed) return;
  if (risk.insufficientData) {
    showError('Not enough data to assess this token.');
    return;
  }
  const body = cardBody();
  const kg = computeKingGrade(analysis, risk, quality);
  const gc = kg.tooNew ? TOO_NEW_META : gradeColors(kg.grade);
  const topReason =
    kg.tooNew?.headline ?? risk.reasons[0]?.text ?? 'No single risk factor triggered. That is not proof of safety.';
  const sym = analysis.identity.symbol ?? short(analysis.identity.address);
  // The PRE-BUY question, answered first: can this coin rug me?
  const rug = assessRugPotential(analysis, risk);
  const rm = RUG_VERDICT_META[rug.verdict];
  const rugDetail =
    rug.verdict === 'LOW'
      ? ''
      : esc(rug.vectors[0] ?? (rug.unverified.length ? `Unverified: ${rug.unverified.join(', ')}.` : ''));
  // If the rug ALREADY happened (or is happening), that outranks everything.
  const live = assessLiveState(analysis.market);
  const lm = LIVE_STATE_META[live.state];
  const rugBanner =
    live.state === 'DEAD' || live.state === 'DUMPING'
      ? `<div class="rug-banner" style="background:${lm.color};color:${lm.textColor}">
           <b>${esc(lm.label)}</b>
           ${live.reasons.slice(0, 2).map((x) => `<span>${esc(x)}</span>`).join('')}
           <span>Do not enter — this is not an early opportunity.</span>
         </div>`
      : kg.tooNew && rug.verdict !== 'HIGH'
        ? `<div class="rug-banner" style="background:${TOO_NEW_META.color};color:${TOO_NEW_META.textColor}">
           <b>⏳ TOO NEW TO TRUST: do not read this as safe</b><span>Clean contract checks only mean nobody can block your sale or mint more coins. They don't stop the holders selling all at once, which is how most new coins die.</span>
         </div>`
        : `<div class="rug-banner" style="background:${rm.color};color:${rm.textColor}">
           <b>${esc(rm.label)}</b>${rugDetail ? `<span>${rugDetail}</span>` : ''}
           ${rug.vectors.length > 1 ? `<span>+${rug.vectors.length - 1} more vector${rug.vectors.length > 2 ? 's' : ''} — see Details</span>` : ''}
         </div>`;
  // Everything here reads the SAME direction as the grade: higher = better.
  const subLine = quality.insufficientData
    ? ''
    : `<div class="quality-line">Safety <b>${Math.round(kg.parts.safety)}/100</b> · Quality <b>${quality.qualityScore}/100</b> · Audit coverage <b>${Math.round(kg.parts.coveragePct)}%</b></div>`;

  body.innerHTML = `
    <div class="head">
      <span class="badge" style="background:${gc.color};color:${gc.textColor}">${esc(kg.label)}</span>
      <span class="score">${kg.grade === null ? '—' : `${kg.grade}%`}</span>
      <span class="sym" title="${esc(analysis.identity.address)}">${esc(sym)}</span>
      ${priceTag(analysis.identity.address, analysis.market?.priceEur ?? null)}
      ${mock ? '<span class="mock">MOCK</span>' : ''}
      <button class="copy" data-copy="${esc(analysis.identity.address)}" title="Copy token address">⧉</button>
    </div>
    ${rugBanner}
    ${sidePoolHtml(analysis)}
    <div class="twins"></div>
    ${locksHtml(analysis)}
    <div class="top-reason">${esc(topReason)}</div>
    ${subLine}
    <div class="row">
      <button class="details-btn">Details ▾</button>
      <span class="muted" style="font-size:11px">${esc(kg.tooNew ? `Under ${SETTLE_HOURS} hours old: no alarm is fast enough here. When coins this new dumped, 7 in 10 had lost half by the first price that showed it.` : gradeBlurb(kg.grade))}</span>
    </div>
    <div class="x-monitor"></div>
    <div class="longhold"></div>
    <div class="panel" hidden></div>
    <div class="row" style="margin-top:10px">
      <button class="back-btn">← Scan another token</button>
      <button class="watch-btn" title="For coins you ALREADY hold: re-scans every few minutes and alerts you if rug conditions develop (LP change, liquidity drop, dev selling, grade collapse)">👁 Watch</button>
      <button class="watch-btn bought-btn" title="Enter what you paid and get exit, profit and dip alerts based on your own entry. Nothing is read from your wallet.">💼 I bought this</button>
    </div>
    <div class="bought-slot"></div>`;

  body.querySelector('.back-btn')?.addEventListener('click', backToHome);
  const copyBtn = body.querySelector<HTMLButtonElement>('.copy');
  copyBtn?.addEventListener('click', () => copyToClipboard(analysis.identity.address, copyBtn));
  renderTwins(body.querySelector<HTMLDivElement>('.twins'), analysis);
  renderXMonitor(body.querySelector<HTMLDivElement>('.x-monitor'), analysis);
  renderLongHold(body.querySelector<HTMLDivElement>('.longhold'), analysis.identity.address, analysis);
  const watchBtn = body.querySelector<HTMLButtonElement>('.watch-btn:not(.bought-btn)');
  watchBtn?.addEventListener('click', () => {
    watchBtn.disabled = true;
    watchBtn.textContent = '👁 setting up…';
    chrome.runtime.sendMessage(
      { type: 'WATCH_TOKEN', address: analysis.identity.address, symbol: analysis.identity.symbol },
      (res: WatchlistResponse | undefined) => {
        if (chrome.runtime.lastError || !res?.ok) {
          watchBtn.textContent = `✕ ${res && !res.ok ? res.error : 'failed'}`;
          watchBtn.disabled = false;
          return;
        }
        watchBtn.textContent = '✓ watching — you will be alerted';
      },
    );
  });

  const boughtBtn = body.querySelector<HTMLButtonElement>('.bought-btn');
  const boughtSlot = body.querySelector<HTMLDivElement>('.bought-slot');
  boughtBtn?.addEventListener('click', () => {
    if (!boughtSlot) return;
    positionForm(boughtSlot, analysis.identity.address, analysis.identity.symbol, analysis.market?.marketCapEur ?? null, null, (saved) => {
      boughtSlot.innerHTML = saved ? '<div class="quality-line">✓ Saved. Follow it live under ⚡ My coins.</div>' : '';
    });
  });

  const panel = body.querySelector<HTMLDivElement>('.panel');
  const btn = body.querySelector<HTMLButtonElement>('.details-btn');
  btn?.addEventListener('click', () => {
    if (!panel) return;
    const open = !panel.hidden;
    panel.hidden = open;
    if (btn) btn.textContent = open ? 'Details ▾' : 'Details ▴';
    if (!open && panel.childElementCount === 0) fillPanel(panel, analysis, risk, quality);
  });
}

function backToHome(): void {
  currentAddress = null;
  view = 'home';
  renderHome();
}

/* ── 𝕏 monitor: live-search links (free) + automated buzz (BYO X token) ── */
function renderXMonitor(box: HTMLDivElement | null, analysis: TokenAnalysis): void {
  if (!box) return;
  const sym = analysis.identity.symbol;
  const addr = analysis.identity.address;
  const query = xMonitorQuery(sym, addr);
  const handle = analysis.socials?.twitter ?? null;
  const handleUrl = handle
    ? handle.startsWith('http')
      ? handle
      : `https://x.com/${handle.replace(/^@/, '')}`
    : null;

  box.innerHTML = `
    <h4 style="font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#9aa1af;margin:10px 0 4px">𝕏 Monitor</h4>
    <div class="x-row">
      <a class="x-link" href="${esc(xSearchUrl(query, true))}" target="_blank" rel="noreferrer">🔍 Watch ${esc(query)} live on X ↗</a>
      ${handleUrl ? `<a class="x-link" href="${esc(handleUrl)}" target="_blank" rel="noreferrer">Token's X ↗</a>` : '<span class="x-warn">no X account linked</span>'}
    </div>
    <div class="x-buzz muted" style="font-size:11px;margin-top:4px">checking recent X activity…</div>`;

  const buzzEl = box.querySelector<HTMLDivElement>('.x-buzz');
  chrome.runtime.sendMessage({ type: 'CHECK_X', symbol: sym, address: addr }, (res: XBuzzResponse | undefined) => {
    if (!buzzEl) return;
    if (!res || !res.ok) {
      buzzEl.textContent = '';
      return;
    }
    if (!res.hasToken) {
      buzzEl.innerHTML = `<span class="muted">Automated buzz needs an X API token (Settings) — use the live search above meanwhile.</span>`;
      return;
    }
    if (!res.buzz) {
      buzzEl.innerHTML = `<span class="muted">X buzz unavailable (rate-limited or no recent posts).</span>`;
      return;
    }
    const n = res.buzz.notableAuthors;
    buzzEl.innerHTML =
      `<b>${res.buzz.tweetCount}+</b> recent posts` +
      (n.length ? ` · notable: ${esc(n.slice(0, 3).join(', '))}` : '') +
      ` <span class="muted">(hype ≠ value — bots fake this)</span>`;
  });
}

function fillPanel(panel: HTMLDivElement, analysis: TokenAnalysis, risk: RiskResult, quality: QualityResult): void {
  const addr = analysis.identity.address;
  const reasons = risk.reasons
    .slice(0, 6)
    .map((r) => `<li><span class="pts bad">+${r.points}</span><span>${esc(r.text)}</span></li>`)
    .join('');
  const mitigations = risk.mitigations
    .map((m) => `<li><span class="pts good">${m.points}</span><span>${esc(m.text)}</span></li>`)
    .join('');
  const qualityItems = quality.reasons
    .slice(0, 6)
    .map((q) => `<li><span class="pts good">+${q.points}</span><span>${esc(q.text)}</span></li>`)
    .join('');
  const rug = assessRugPotential(analysis, risk);
  const rugItems =
    rug.vectors.map((v) => `<li><span class="pts bad">🚩</span><span>${esc(v)}</span></li>`).join('') +
    rug.unverified.map((u) => `<li class="gap">Not verified: ${esc(u)}</li>`).join('');
  const xr = assessExitReality(analysis.market, analysis.mint);
  const exitSection = `<h4>Can you actually get out?</h4><ul>
      <li><span class="pts ${xr.maxGentleUsd !== null && xr.maxGentleUsd < 50 ? 'bad' : 'good'}">↩</span><span>${esc(xr.note)}</span></li>
      ${xr.transferFeePct ? `<li><span class="pts bad">+${xr.transferFeePct.toFixed(1)}%</span><span>Token-2022 transfer fee charged on the way out too.</span></li>` : ''}
      ${sellQuoteLine(analysis)}
    </ul>`;
  const rugSection = rugItems
    ? `<h4>Rug-pull vectors</h4><ul>${rugItems}</ul>`
    : `<h4>Rug-pull vectors</h4><ul><li><span class="pts good">✓</span><span>None found on verified data — market risk still applies.</span></li></ul>`;
  const verdict = gemBackgroundCheck(analysis, risk, quality);
  const kg = computeKingGrade(analysis, risk, quality);
  const capItems = kg.caps.map((c) => `<li><span class="pts bad">▼</span><span>${esc(c)}</span></li>`).join('');
  const gemSection =
    (verdict.gem
      ? `<h4>💎 Background check</h4><ul><li><span class="pts good">✓</span><span>PASSED — mint &amp; freeze authority revoked, no Token-2022 traps, graduated, LP secured, no whale or dev bag, creator screened, not dumping. Still speculative; research it yourself.</span></li></ul>`
      : `<h4>💎 Background check — not passed</h4><ul>${verdict.blockers
          .map((b) => `<li><span class="pts bad">✗</span><span>${esc(b)}</span></li>`)
          .join('')}</ul>`) +
    (capItems ? `<h4>Why the grade is capped</h4><ul>${capItems}</ul>` : '');
  const gaps = risk.dataGaps
    .slice(0, 5)
    .map((g) => `<li class="gap">${esc(g)}</li>`)
    .join('');

  panel.innerHTML = `
    ${rugSection}
    ${exitSection}
    ${reasons ? `<h4>Red flags (each one lowers the grade)</h4><ul>${reasons}</ul>` : '<h4>Red flags</h4><ul><li class="gap">None triggered on the data we could check.</li></ul>'}
    ${gemSection}
    ${mitigations ? `<h4>Mitigating signals</h4><ul>${mitigations}</ul>` : ''}
    ${qualityItems ? `<h4>Quality signals (not a profit prediction)</h4><ul>${qualityItems}</ul>` : ''}
    ${gaps ? `<h4>Not checked (data unavailable)</h4><ul>${gaps}</ul>` : ''}
    <div class="links">
      <a href="https://solscan.io/token/${addr}" target="_blank" rel="noreferrer">Solscan ↗</a>
      <a href="https://rugcheck.xyz/tokens/${addr}" target="_blank" rel="noreferrer">RugCheck ↗</a>
    </div>
    <div class="disclaimer">${esc(DISCLAIMER)}</div>`;
}

/** A REAL sell quote (Jupiter / GMGN), when one exists — the formula above is
 *  an estimate from pool size; this is what a sell actually costs right now. */
function sellQuoteLine(a: TokenAnalysis): string {
  const sim = a.market?.sellSimulation;
  if (!sim) {
    return '<li class="gap">No live sell quote yet — sellability not confirmed.</li>';
  }
  if (!sim.ok) {
    return '<li><span class="pts bad">✗</span><span>A simulated SELL FAILS — honeypot behaviour. Do not buy.</span></li>';
  }
  if (sim.slippagePct === null) {
    return '<li><span class="pts good">✓</span><span>A sell route exists (not a honeypot on current checks).</span></li>';
  }
  const bad = sim.slippagePct > 10;
  return `<li><span class="pts ${bad ? 'bad' : 'good'}">${bad ? '⚠' : '✓'}</span><span>Live sell check: selling costs ~${sim.slippagePct.toFixed(1)}% in slippage right now (sized at ~$${EXIT_REALITY.referencePositionUsd}).</span></li>`;
}

/* ── Utilities & SPA watch loop ────────────────────────────────────────── */

function short(addr: string): string {
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function tick(): void {
  if (location.href !== lastHref) {
    lastHref = location.href;
    currentAddress = null;
    view = 'none'; // new route → re-detect fresh (token page vs list page)
    lastAutoScanned = null; // a NEW token page may auto-scan once again
    pageScan.clear(); // coins differ per page
    symbolHints.clear();
    inlineResults.clear(); // badges died with the old DOM; results re-serve from bg cache
    badgeEls.clear();
    inlineQueue = [];
    // Keep resolved pair→mint mappings (they're permanent), but give pools that
    // weren't indexed yet a fresh retry budget on the new route.
    for (const [pair, e] of pairState) if (e.state !== 'done') pairState.delete(pair);
    if (!collapsed) detect();
  } else if (!collapsed) {
    // Same route: retry detection so we catch a late-rendering token header or
    // newly loaded coins on an infinite-scroll list. detect() is idempotent.
    detect();
  }
  syncLivePane(); // also reconnects after Chrome restarts the worker
  // Inline badges sweep runs even while the panel is collapsed — that's the
  // "see it in place while browsing" experience.
  sweepInlineBadges();
}

// Show the assistant as soon as the page has a <body>, then keep watching the SPA.
function boot(): void {
  detect();
  setInterval(tick, 1500);
}
if (document.body) boot();
else document.addEventListener('DOMContentLoaded', boot);
