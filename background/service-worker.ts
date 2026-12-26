/**
 * background/service-worker.ts — the ONLY place network calls happen.
 *
 * Responsibilities:
 *  - answer ANALYZE_TOKEN messages from the content script & popup,
 *  - aggregate GMGN (primary) + Solana RPC (authoritative on-chain) +
 *    pump.fun (secondary) + RugCheck (optional) + deployer stub,
 *  - merge with clear precedence: on-chain RPC beats GMGN for authority
 *    facts; GMGN beats pump.fun for market facts; nulls stay null,
 *  - score via the pure riskScorer,
 *  - cache per address (config.CACHE_TTL_MS) + dedupe in-flight requests,
 *  - persist a RecentToken row for the dashboard (chrome.storage.local).
 *
 * Read-only by design: no keys, no wallets, no signing, no trading.
 */

import {
  CACHE_TTL_MS,
  DEBUG,
  EARLY_GEM,
  EUR_PER_USD,
  EXIT_REALITY,
  LIVE_FEED,
  LONG_HOLD,
  LOCK_RETRY_MS,
  MOCK_MODE,
  PRICES,
  NURSERY,
  EARLY_LISTS,
  OUTCOME_LEDGER,
  RECENT_MAX,
  WATCHLIST,
} from '../config.ts';
import { createLive } from './live.ts';
import { classifyOutcome, computeAccuracy, computeLongHoldAccuracy, type LedgerEntry, type Outcome } from '../lib/outcomeLedger.ts';
import { fetchDailyCandles, fetchHourlyCandles, type Candle } from '../lib/geckoClient.ts';
import { assessEarlyGem, computeGemPortfolio, stageForAge } from '../lib/earlyGem.ts';
import { summarizeHealth } from '../lib/health.ts';
import { buildPicks, isEarly, nextInLine, whyHidden, type HiddenWhy, type PickRow } from '../lib/picks.ts';
import { millionaireGems } from '../lib/millionaire.ts';
import { pastRun, toDaily, type PastRun } from '../lib/pastRun.ts';
import { getSourceHealth } from '../lib/http.ts';
import { priceMove } from '../lib/activity.ts';
import { quickScreen } from '../lib/radarScreen.ts';
import { assessLongHold } from '../lib/longHold.ts';
import {
  fetchJupList,
  fetchJupRecent,
  getJupToken,
  peekJupToken,
  primeJupTokens,
  type JupToken, fetchSameName } from '../lib/jupiterTokens.ts';
import { mergeSources } from '../lib/merge.ts';
import { due, plant, prune, type Nursery, type Seedling } from '../lib/nursery.ts';
import {
  fetchDexscreenerNewSolana,
  fetchDexscreenerToken,
  fetchLivePrices,
  fetchDexscreenerBoostedSolana,
  fetchPairBaseTokens,
} from '../lib/dexscreenerClient.ts';
import { gemBackgroundCheck } from '../lib/gemCriteria.ts';
import { fetchSellQuote } from '../lib/jupiterClient.ts';
import { isNamesake, nameIndex, nameKey, othersNamed, type Named } from '../lib/names.ts';
import { nightDue, nightScore, noteListed, type NightEntry } from '../lib/nightLog.ts';
import { OVERNIGHT, overnightRow, type OvernightRow } from '../lib/overnight.ts';
import { checkLocks, isUnsure, poolIcon, summarizeLocks, type LockSummary, type PoolIcon } from '../lib/locks.ts';
import { settled, SETTLE_HOURS } from '../lib/youth.ts';
import { computeKingGrade, gradeLabel } from '../lib/kingGrade.ts';
import { assessLiveState } from '../lib/liveState.ts';
import { emptyGmgnData, parseGmgn, type GmgnRaw } from '../lib/gmgnClient.ts';
import { scoreQuality } from '../lib/qualityScorer.ts';
import { scoreToken } from '../lib/riskScorer.ts';
import { assessRugPotential } from '../lib/rugPotential.ts';
import {
  getSettings,
  hasHelius,
  hasX,
  loadSettings,
  setSettings,
  type Settings,
  xBearerToken,
} from '../lib/settings.ts';
import { fetchXBuzz } from '../lib/twitterClient.ts';
import { computeWatchAlerts } from '../lib/watchAlerts.ts';
import { fixtureForAddress } from '../mock/fixtures.ts';
import { EMPTY_AUDIT, rugcheckAdapter } from '../lib/rugcheckClient.ts';
import { fetchSolanaData, peekMintInfo, primeMintInfos } from '../lib/solanaClient.ts';
import type {
  AccuracyResponse,
  AnalyzeResponse,
  BgRequest,
  EarlyGemResult,
  FeedRow,
  GemSnapshot,
  GemsResponse,
  HealthResponse,
  PicksResponse,
  PricesResponse,
  LiveFeedResponse,
  LiveViewResponse,
  LongHoldAccuracyResponse,
  LongHoldLedgerEntry,
  LongHoldResponse,
  LongHoldResult,
  QualityResult,
  RadarResponse,
  RadarRow,
  RecentResponse,
  RecentToken,
  ResolvePairsResponse,
  SameNameResponse,
  RiskResult,
  SettingsResponse,
  TokenAnalysis,
  TrackedGem,
  WatchedCoin,
  WatchlistResponse,
  WatchSnapshot,
  XBuzzResponse,
} from '../lib/types.ts';

/** Resolved from this script's own location, so it works whether the
 *  extension was loaded from the project folder (…/dist/icons) or dist/. */
const ICON_URL = new URL('../icons/icon128.png', self.location.href).href;

const RECENT_KEY = 'ck:recent';
const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

interface CacheEntry {
  analysis: TokenAnalysis;
  risk: RiskResult;
  quality: QualityResult;
  at: number;
  /** true = produced by a lite feed scan (mint-only); a full request re-scans. */
  lite: boolean;
}

const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<AnalyzeResponse>>();

/**
 * Chrome shuts an idle extension worker down after ~30s, and network requests
 * alone don't count as activity. A scan that outlives that was silently killed
 * half-way. While `job` runs, a trivial extension call every 20s keeps it up.
 */
async function keepAlive<T>(job: () => Promise<T>): Promise<T> {
  const beat = setInterval(() => void chrome.runtime.getPlatformInfo(), 20_000);
  try {
    return await job();
  } finally {
    clearInterval(beat);
  }
}

chrome.runtime.onMessage.addListener((msg: BgRequest, _sender, sendResponse) => {
  handle(msg)
    .then(sendResponse)
    .catch((err: unknown) => sendResponse({ ok: false, error: String(err) }));
  return true; // async sendResponse
});

function settingsResponse(): SettingsResponse {
  const s = getSettings();
  return {
    ok: true,
    hasHelius: hasHelius(),
    heliusKeySet: Boolean(s.heliusKey),
    hasX: hasX(),
    xTokenSet: Boolean(s.xBearerToken),
    bankrollUsd: s.bankrollUsd,
    riskPct: s.riskPct,
  };
}

async function handle(
  msg: BgRequest,
): Promise<
  | AnalyzeResponse
  | RecentResponse
  | LiveFeedResponse
  | ResolvePairsResponse
  | SameNameResponse
  | WatchlistResponse
  | SettingsResponse
  | XBuzzResponse
  | AccuracyResponse
  | RadarResponse
  | LongHoldResponse
  | LongHoldAccuracyResponse
  | GemsResponse
  | HealthResponse
  | PicksResponse
  | PricesResponse
  | LiveViewResponse
> {
  switch (msg.type) {
    case 'ANALYZE_TOKEN':
      return keepAlive(() => analyzeToken(msg.address, msg.force === true, msg.rawGmgn, msg.lite === true));
    case 'GET_RECENT': {
      const recent = await loadRecent();
      return { ok: true, recent };
    }
    case 'CLEAR_RECENT':
      await chrome.storage.local.set({ [RECENT_KEY]: [] });
      return { ok: true, recent: [] };
    case 'GET_LIVE_FEED':
      return getLiveFeed();
    case 'RESOLVE_PAIRS': {
      const valid = msg.pairAddresses.filter((p) => BASE58_RE.test(p)).slice(0, 90);
      return { ok: true, tokens: await fetchPairBaseTokens(valid) };
    }
    case 'SAME_NAME': {
      const all = BASE58_RE.test(msg.address) && msg.symbol.trim() ? await fetchSameName(msg.symbol) : null;
      if (!all) return { ok: false, error: 'Could not look up coins with this name.' };
      const big = all[0] ?? null;
      return { ok: true, others: all.filter((t) => t.mint !== msg.address).length, biggest: big && { address: big.mint, marketCapUsd: big.marketCapUsd }, isBiggest: big?.mint === msg.address };
    }
    case 'WATCH_TOKEN':
      return watchToken(msg.address, msg.symbol);
    case 'UNWATCH_TOKEN':
      return unwatchToken(msg.address);
    case 'GET_WATCHLIST':
      return { ok: true, watchlist: await loadWatchlist() };
    case 'GET_SETTINGS': {
      await loadSettings();
      return settingsResponse();
    }
    case 'SET_SETTINGS': {
      const patch: Partial<Settings> = {};
      if ('heliusKey' in msg) patch.heliusKey = msg.heliusKey ?? null;
      if ('xBearerToken' in msg) patch.xBearerToken = msg.xBearerToken ?? null;
      if ('bankrollUsd' in msg) patch.bankrollUsd = msg.bankrollUsd ?? null;
      if ('riskPct' in msg) patch.riskPct = msg.riskPct ?? null;
      await setSettings(patch);
      if ('heliusKey' in msg) cache.clear(); // RPC changed → re-scan everything
      return settingsResponse();
    }
    case 'CHECK_X': {
      const buzz = await fetchXBuzz(msg.symbol, msg.address, xBearerToken());
      return { ok: true, buzz, hasToken: hasX() };
    }
    case 'GET_ACCURACY':
      return { ok: true, accuracy: computeAccuracy(await loadLedger()) };
    case 'GET_PRICES':
      return getPrices(msg.addresses);
    case 'GET_RADAR':
      return getRadar(false);
    case 'RUN_RADAR':
      return getRadar(true);
    case 'GET_LONGHOLD': {
      if (!BASE58_RE.test(msg.address)) return { ok: false, error: 'Not a valid Solana address.' };
      const res = await assessLongHoldFor(msg.address, false, true);
      if (!res) return { ok: false, error: 'Long-hold check unavailable.' };
      const tracked = (await loadGems()).gems.some((g) => g.address === msg.address && g.status === 'ACTIVE');
      return { ok: true, result: res.result, early: res.early, symbol: res.symbol, tracked };
    }
    case 'GET_PICKS': {
      if (MOCK_MODE) return { ok: false, error: 'Top Picks needs live mode (MOCK_MODE=false).' };
      // Reading the radar also kicks a scan if it's stale, so the list fills
      // even if the alarm hasn't fired yet (fresh install).
      const radar = await getRadar(false);
      const names = await knownNames();
      const { picks, crashed, hidden, million } = await pickLists(names);
      const night = (await loadOvernight()).rows;
      const log = await loadNightLog();
      void lookUpNamesakes([...picks, ...night].map((p) => p.symbol));
      const overnight = await shownOvernight(names);
      const next = nextInLine(feedRows, names);
      return {
        ok: true,
        picks,
        crashed,
        hidden,
        million: { ...million, scores: [8, 24].map((h) => nightScore(log, 'million', h)).filter((x) => x !== null) },
        next,
        prices: knownPrices([...picks, ...crashed, ...million.near, ...next, ...overnight].map((p) => p.address)),
        overnight,
        nightScores: [8, 24].map((h) => nightScore(log, 'overnight', h)).filter((x) => x !== null),
        watching: radar.ok ? radar.watching : 0,
        scannedLaunches: nursery?.size ?? 0,
        sweptAt: radar.ok ? radar.sweptAt : null,
      };
    }
    case 'GET_HEALTH':
      return { ok: true, sources: summarizeHealth(getSourceHealth()) };
    case 'GET_GEMS':
      return getGems();
    case 'TRACK_GEM':
      if (!BASE58_RE.test(msg.address)) return { ok: false, error: 'Not a valid Solana address.' };
      return trackGemManually(msg.address);
    case 'UNTRACK_GEM':
      return untrackGem(msg.address);
    case 'GET_LIVE':
      return { ok: true, view: await live.snapshot() };
    case 'SET_POSITION':
      if (!BASE58_RE.test(msg.address)) return { ok: false, error: 'Not a valid Solana address.' };
      if (!(msg.entryMcap > 0)) return { ok: false, error: 'Enter the market cap you bought at.' };
      await live.setPosition(msg.address, msg.symbol, msg.entryMcap, msg.amountUsd !== null && msg.amountUsd > 0 ? msg.amountUsd : null);
      // Held coins also get the full rug re-scan every few minutes.
      void keepAlive(() => watchToken(msg.address, msg.symbol));
      return { ok: true, view: await live.snapshot() };
    case 'CLOSE_POSITION':
      await live.closePosition(msg.address);
      return { ok: true, view: await live.snapshot() };
    case 'ALARM':
      if (msg.do === 'test') await soundAlarm(true);
      else {
        if (msg.do === 'off') await stopAlarm();
        await live.setAlarm(msg.do === 'on');
      }
      return { ok: true, view: await live.snapshot() };
    case 'GET_LH_ACCURACY': {
      const entries = await loadLhLedger();
      return { ok: true, rows: computeLongHoldAccuracy(entries, LONG_HOLD.ledgerCheckDays), tracked: entries.length };
    }
    default:
      return { ok: false, error: `Unknown message type: ${(msg as { type?: string }).type}` };
  }
}

/* ── Live feed: real-time auto-scan of the newest launches ─────────────── */

/* Every launch of the last few hours, being re-measured as it grows. Survives
 * worker restarts (session storage), so the feed never starts from zero. */
const NURSERY_KEY = 'ck:nursery';
let nursery: Nursery | null = null;
let nurseryLoading: Promise<Nursery> | null = null;
let nurserySavedAt = 0;
/** Launches seen since the worker started — shown in the status line. */
let launchesSeen = 0;
let feedSweeps = 0;

function loadNursery(): Promise<Nursery> {
  if (nursery) return Promise.resolve(nursery);
  nurseryLoading ??= chrome.storage.session.get(NURSERY_KEY).then((d) => {
    const v = d[NURSERY_KEY] as { seen?: number; coins?: Seedling[] } | undefined;
    nursery ??= new Map((v?.coins ?? []).map((c) => [c.mint, c]));
    launchesSeen = Math.max(launchesSeen, v?.seen ?? 0);
    return nursery;
  });
  return nurseryLoading;
}

async function saveNursery(n: Nursery): Promise<void> {
  if (Date.now() - nurserySavedAt < 25_000) return;
  nurserySavedAt = Date.now();
  await chrome.storage.session.set({ [NURSERY_KEY]: { seen: launchesSeen, coins: [...n.values()] } });
}

let feedRows: FeedRow[] = [];
let feedInFlight: Promise<LiveFeedResponse> | null = null;
/** When the last feed sweep ran — the gem alarm runs one if nothing else has. */
let lastFeedSweepAt = 0;

/** Concurrent polls (multiple tabs) share one sweep instead of doubling the scans. */
function getLiveFeed(): Promise<LiveFeedResponse> {
  if (!LIVE_FEED.enabled) return Promise.resolve({ ok: false, error: 'Live feed disabled in config.' });
  if (feedInFlight) return feedInFlight;
  // Several open tabs poll independently; one sweep per interval serves all.
  if (feedRows.length > 0 && Date.now() - lastFeedSweepAt < LIVE_FEED.pollIntervalMs * 0.8) return Promise.resolve(feedResponse());
  feedInFlight = keepAlive(doLiveFeedSweep).finally(() => {
    feedInFlight = null;
  });
  return feedInFlight;
}

function feedResponse(): LiveFeedResponse {
  return { ok: true, feed: feedRows, source: 'ok', watching: nursery?.size ?? 0, launchesSeen };
}

/**
 * One sweep = one "newest launches" request plus up to two 99-coin re-measure
 * requests, whatever the number of coins. Every watched coin is then scored
 * from that data with no further network calls.
 */
async function doLiveFeedSweep(): Promise<LiveFeedResponse> {
  if (MOCK_MODE) return { ok: false, error: 'Live feed needs live mode (MOCK_MODE=false).' };
  lastFeedSweepAt = Date.now();
  const n = await loadNursery();
  const now = Date.now();

  const recent = await fetchJupRecent();
  for (const j of recent ?? []) {
    if (!n.has(j.mint)) launchesSeen++;
    plant(n, j, now);
  }
  // Catch up on young coins that launched while nobody was watching.
  const sweep = feedSweeps++;
  if (sweep < NURSERY.catchUpAtStart || sweep % NURSERY.catchUpEverySweeps === 0) {
    const i = sweep < NURSERY.catchUpAtStart ? sweep : Math.floor(now / 30_000);
    for (const j of await fetchJupList(EARLY_LISTS[i % EARLY_LISTS.length])) if (j.createdMs !== null) plant(n, j, now);
  }
  await primeJupTokens(due(n, now, NURSERY.recheckPerSweep), true);
  for (const mint of [...n.keys()]) {
    const j = peekJupToken(mint);
    if (j) plant(n, j, now);
  }
  prune(n, now);
  await saveNursery(n);

  if (recent === null && n.size === 0) {
    return { ok: false, error: 'The launch source (Jupiter) is not answering right now — retrying automatically.' };
  }

  const scored = [...n.values()].map((s) => ({ mint: s.mint, j: s.j, entry: liteEntry(s.j) }));
  // Token-2022 traps aren't in Jupiter's data. One RPC call covers the best 99,
  // then those are re-scored with the on-chain facts.
  const ranked = scored
    .map((x) => ({ x, early: earlyFor(x.entry) }))
    // Coins that can pass first, then the most promising ones still too new.
    .sort((a, b) => Number(settled(b.early.ageHours)) - Number(settled(a.early.ageHours)) || (b.early.raw ?? 0) - (a.early.raw ?? 0));
  const old = ranked.filter((r) => settled(r.early.ageHours)).slice(0, 40);
  const best = [...old, ...ranked.filter((r) => !settled(r.early.ageHours))].slice(0, LIVE_FEED.maxRows);
  await primeMintInfos(best.slice(0, 99).map((b) => b.x.mint));
  for (const b of best) b.x.entry = liteEntry(b.x.j);

  // The list: the strongest coins, plus the newest so launches stay visible.
  const top = best.map((b) => b.x);
  const newest = [...scored].sort((a, b) => (b.j.createdMs ?? 0) - (a.j.createdMs ?? 0)).slice(0, LIVE_FEED.newestRows);
  const rows = new Map<string, FeedRow>();
  for (const x of [...top, ...newest]) {
    // A coin that was fully scanned recently keeps that richer result.
    const full = cache.get(x.mint);
    const entry = full && !full.lite && now - full.at < CACHE_TTL_MS ? full : x.entry;
    rows.set(x.mint, feedRowOf(x.mint, entry));
  }
  feedRows = [...rows.values()];
  for (const r of feedRows) maybeNotifyGem(r);

  // 🌱 Spot early gems (full checks run in the background so the feed isn't held up).
  queueSeedCandidates(best.map((b) => ({ mint: b.x.mint, entry: b.x.entry })));
  return feedResponse();
}

/** Score a coin from Jupiter + already-loaded chain data. No network. */
function liteEntry(j: JupToken): CacheEntry {
  const analysis = mergeSources({
    address: j.mint,
    gmgn: emptyGmgnData(),
    solana: peekMintInfo(j.mint),
    jup: j,
    audit: { ...EMPTY_AUDIT, status: 'disabled' },
    dex: null,
    sellQuote: null,
  });
  analysis.seen = nursery?.get(j.mint)?.h ?? [];
  return { analysis, risk: scoreToken(analysis), quality: scoreQuality(analysis), at: Date.now(), lite: true };
}

function feedRowOf(mint: string, entry: CacheEntry): FeedRow {
  const { analysis: a, risk, quality } = entry;
  const early = earlyFor(entry);
  const king = computeKingGrade(a, risk, quality);
  return {
    address: mint,
    symbol: a.identity.symbol,
    name: a.identity.name,
    ageMinutes: a.identity.ageMinutes,
    marketCapEur: a.market?.marketCapEur ?? null,
    priceUsd: a.market?.priceEur != null ? a.market.priceEur / EUR_PER_USD : null,
    riskScore: risk.riskScore,
    signal: risk.signal,
    topReason: risk.reasons[0]?.text ?? null,
    qualityScore: quality.insufficientData ? null : quality.qualityScore,
    grade: king.grade,
    // Gem verdict strictly requires full-scan data (never lite).
    gem: !entry.lite && gemBackgroundCheck(a, risk, quality).gem,
    rugVerdict: assessRugPotential(a, risk).verdict,
    liveState: assessLiveState(a.market).state,
    graduated: a.launch?.bondingCurveComplete ?? null,
    holderCount: a.holders?.holderCount ?? null,
    curveProgressPct: a.launch?.curveProgressPct ?? null,
    narratives: a.narratives,
    twitter: a.socials?.twitter ?? null,
    tracked: trackedMints.has(mint),
    early: { score: early.score, raw: early.raw, verdict: early.verdict, headline: early.disqualifiers[0] ?? early.strengths[0] ?? early.concerns[0] ?? null },
    tooNew: king.tooNew !== null,
    insufficientData: risk.insufficientData,
    unverified: entry.lite || a.holders?.largestNonLpWalletPct == null || a.market === null,
    scannedAt: Date.now(),
  };
}

/**
 * Desktop notification ONLY for coins that passed the FULL 💎 background check
 * (graduated, LP secured, no whale wallet, creator history screened). Fires
 * once per mint; copy stays risk-framed — "passed checks", never "buy".
 */
const GEM_NOTIFIED_KEY = 'ck:gem-notified';
function maybeNotifyGem(row: FeedRow): void {
  if (!LIVE_FEED.notifyLowRisk || !row.gem) return;
  void withLock(GEM_NOTIFIED_KEY, async () => {
    // Persisted: the worker restarts many times a day, and an in-memory list
    // meant the same coin could alert again after every restart.
    const d = await chrome.storage.local.get(GEM_NOTIFIED_KEY);
    const seen = Array.isArray(d[GEM_NOTIFIED_KEY]) ? (d[GEM_NOTIFIED_KEY] as string[]) : [];
    if (seen.includes(row.address)) return;
    await chrome.storage.local.set({ [GEM_NOTIFIED_KEY]: [...seen, row.address].slice(-500) });
    const sym = row.symbol ?? `${row.address.slice(0, 4)}…${row.address.slice(-4)}`;
    chrome.notifications.create(`ck-${row.address}`, {
      type: 'basic',
      iconUrl: ICON_URL,
      // King Grade only — one number, higher = better.
      title: `💎 ${sym} — King Grade ${row.grade ?? '?'}% ${gradeLabel(row.grade)}`,
      message:
        'Graduated, LP secured, no whale wallet, creator screened. Still speculative — research it yourself. Click to open on GMGN.',
    });
  });
}

chrome.notifications?.onClicked.addListener((id) => {
  // Watch alerts and long-hold alerts have their own handlers.
  if (!id.startsWith('ck-') || id.startsWith('ck-watch-') || id.startsWith('ck-lh-') || id.startsWith('ck-gem-')) return;
  const address = id.slice(3);
  void chrome.tabs.create({ url: `https://gmgn.ai/sol/token/${address}` });
  chrome.notifications.clear(id);
});

async function analyzeToken(address: string, force: boolean, rawGmgn?: unknown, lite = false): Promise<AnalyzeResponse> {
  if (!BASE58_RE.test(address)) {
    return { ok: false, error: 'Not a valid Solana address.' };
  }

  // A cached lite (mint-only) result satisfies lite requests, but a full
  // request upgrades it with the complete scan.
  const cached = cache.get(address);
  if (!force && cached && Date.now() - cached.at < CACHE_TTL_MS && (!cached.lite || lite)) {
    return { ok: true, analysis: cached.analysis, risk: cached.risk, quality: cached.quality, mock: MOCK_MODE };
  }

  // Join a scan already running — but never hand a light result to someone who
  // asked for the full check (clicking a chip while it was still loading).
  const liteKey = `${address}:lite`;
  const pending = inFlight.get(address) ?? (lite ? inFlight.get(liteKey) : undefined);
  if (pending) return pending;

  const key = lite ? liteKey : address;
  const job = doAnalyze(address, rawGmgn, lite, force).finally(() => inFlight.delete(key));
  inFlight.set(key, job);
  return job;
}

async function doAnalyze(address: string, rawGmgn?: unknown, lite = false, force = false): Promise<AnalyzeResponse> {
  try {
    if (MOCK_MODE) {
      const analysis = fixtureForAddress(address);
      return { ok: true, analysis, risk: scoreToken(analysis), quality: scoreQuality(analysis), mock: true };
    }

    // Light scan (page badges, lists): everything from one shared batch request.
    if (lite) {
      const j = await jupBatched(address);
      if (j) {
        const entry = liteEntry(j);
        // Never downgrade: a full check may have finished while this ran.
        const have = cache.get(address);
        if (!have || have.lite || Date.now() - have.at >= CACHE_TTL_MS) cache.set(address, entry);
        return { ok: true, analysis: entry.analysis, risk: entry.risk, quality: entry.quality, mock: false };
      }
      // Not indexed by Jupiter → fall through to the full scan.
    }

    const jup = await getJupToken(address, force);
    const [solana, audit, dex] = await Promise.all([
      fetchSolanaData(address, jup?.dev ?? null, force),
      rugcheckAdapter.fetchAudit(address, jup?.dev ?? null),
      fetchDexscreenerToken(address, force), // socials + which venue the pool is on
    ]);
    // GMGN only when the page itself supplied it (gmgn.ai, same-origin): it
    // refuses background requests, and trying cost seconds on every scan.
    const gmgn = rawGmgn ? parseGmgn(rawGmgn as GmgnRaw) : emptyGmgnData();

    // "Can I actually sell?" — a read-only sell QUOTE, never a swap.
    const sellQuote =
      gmgn.isHoneypot !== null || gmgn.sellSlippagePct !== null
        ? null
        : await fetchSellQuote(address, jup?.priceUsd ?? dex?.priceUsd ?? gmgn.priceEur, solana.decimals ?? jup?.decimals ?? null, EXIT_REALITY.referencePositionUsd);

    const analysis = mergeSources({ address, gmgn, solana, jup, audit, dex, sellQuote });
    if (DEBUG) console.log('[CRYPTO-KING] merged analysis', address, { analysis, jup, dex, audit });

    // What the price did before we first saw it: a crash we did not witness.
    analysis.past =
      dex?.pairAddress && analysis.launch?.bondingCurveComplete !== false && settled((analysis.identity.ageMinutes ?? 0) / 60)
        ? await pastOf(address, dex.pairAddress, analysis.market?.priceEur ?? null, analysis.market?.marketCapEur ?? null, 'no')
        : null;

    const risk = scoreToken(analysis);
    const quality = scoreQuality(analysis);
    // Our own earlier readings, so every place scores this coin the same way.
    analysis.seen = (trackedMints.has(address) ? (await loadGems()).gems.find((g) => g.address === address)?.snapshots : undefined) ?? (await loadNursery()).get(address)?.h ?? [];
    if (cache.size > 1500) cache.clear();
    cache.set(address, { analysis, risk, quality, at: Date.now(), lite: false });
    await rememberPool(address, poolIcon(analysis));
    await saveRecent(analysis, risk, quality);
    // Every full grade is a prediction — log it so it can be scored later.
    await recordPrediction(analysis, computeKingGrade(analysis, risk, quality).grade, assessRugPotential(analysis, risk).verdict);
    return { ok: true, analysis, risk, quality, mock: false };
  } catch (err) {
    console.error('[CRYPTO-KING] analysis failed:', err);
    return { ok: false, error: 'Analysis failed — data unavailable.' };
  }
}

/** Light scans arrive one per badge. Collect them for a moment and fetch them
 *  together: a page of 80 coins becomes one request instead of 80. */
let jupWaiting: Array<{ mint: string; done: (j: JupToken | null) => void }> = [];
function jupBatched(mint: string): Promise<JupToken | null> {
  return new Promise((done) => {
    jupWaiting.push({ mint, done });
    if (jupWaiting.length > 1) return;
    setTimeout(() => {
      const batch = jupWaiting;
      jupWaiting = [];
      void primeJupTokens(batch.map((b) => b.mint)).finally(() => batch.forEach((b) => b.done(peekJupToken(b.mint) ?? null)));
    }, 200);
  });
}

/* ── Storage lock ────────────────────────────────────────────────────────
 * chrome.storage has no transactions. Every read-modify-write below used to
 * be load → (await network for seconds) → save, so a concurrent writer's
 * change was silently overwritten: clicking Watch/Unwatch during a watchlist
 * sweep was lost, and parallel full scans dropped ledger predictions.
 * withLock() serialises writers per key; slow network work happens OUTSIDE
 * the lock and results are merged into a FRESH read inside it.
 */
const locks = new Map<string, Promise<unknown>>();
function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(key) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  locks.set(
    key,
    run.catch(() => undefined),
  );
  return run;
}

/* ── 👁 Watchlist: post-entry rug alerts ─────────────────────────────────
 * The pre-buy scan can't see a dev who dumps tomorrow. Watched coins are
 * re-scanned on a chrome.alarms timer; lib/watchAlerts.ts diffs each fresh
 * snapshot against the baseline and fires a desktop notification ONCE per
 * alert kind per coin.
 */

const WATCHLIST_KEY = 'ck:watchlist';

async function loadWatchlist(): Promise<WatchedCoin[]> {
  const data = await chrome.storage.local.get(WATCHLIST_KEY);
  return Array.isArray(data[WATCHLIST_KEY]) ? (data[WATCHLIST_KEY] as WatchedCoin[]) : [];
}

async function saveWatchlist(list: WatchedCoin[]): Promise<void> {
  await chrome.storage.local.set({ [WATCHLIST_KEY]: list });
}

function snapshotOf(entry: CacheEntry): WatchSnapshot {
  return {
    at: Date.now(),
    grade: computeKingGrade(entry.analysis, entry.risk, entry.quality).grade,
    liquidityEur: entry.analysis.market?.liquidityEur ?? null,
    marketCapEur: entry.analysis.market?.marketCapEur ?? null,
    lpStatus: entry.analysis.market?.lpStatus ?? 'unknown',
    devHoldsPct: entry.analysis.holders?.devHoldsPct ?? null,
    largestNonLpWalletPct: entry.analysis.holders?.largestNonLpWalletPct ?? null,
    liveState: assessLiveState(entry.analysis.market).state,
  };
}

async function watchToken(address: string, symbol: string | null): Promise<WatchlistResponse> {
  if (!BASE58_RE.test(address)) return { ok: false, error: 'Not a valid Solana address.' };
  const list = await loadWatchlist();
  if (list.some((w) => w.address === address)) return { ok: true, watchlist: list };
  if (list.length >= WATCHLIST.maxCoins) {
    return { ok: false, error: `Watchlist is full (${WATCHLIST.maxCoins} coins) — unwatch one first.` };
  }

  const res = await analyzeToken(address, false); // full scan for a solid baseline
  if (!res.ok) return { ok: false, error: res.error };
  const entry = cache.get(address);
  if (!entry) return { ok: false, error: 'Scan failed — cannot watch.' };

  const snap = snapshotOf(entry);
  const coin: WatchedCoin = {
    address,
    symbol: entry.analysis.identity.symbol ?? symbol,
    addedAt: Date.now(),
    baseline: snap,
    last: snap,
    alerted: [],
  };
  // Re-read under the lock: the scan above took seconds and the list may have
  // changed meanwhile (another tab, or a sweep finishing).
  const next = await withLock(WATCHLIST_KEY, async () => {
    const fresh = await loadWatchlist();
    if (fresh.some((w) => w.address === address)) return fresh;
    if (fresh.length >= WATCHLIST.maxCoins) return null;
    const out = [...fresh, coin];
    await saveWatchlist(out);
    return out;
  });
  if (!next) return { ok: false, error: `Watchlist is full (${WATCHLIST.maxCoins} coins) — unwatch one first.` };
  ensureWatchAlarm();
  return { ok: true, watchlist: next };
}

async function unwatchToken(address: string): Promise<WatchlistResponse> {
  const next = await withLock(WATCHLIST_KEY, async () => {
    const out = (await loadWatchlist()).filter((w) => w.address !== address);
    await saveWatchlist(out);
    return out;
  });
  return { ok: true, watchlist: next };
}

async function sweepWatchlist(): Promise<void> {
  const list = await loadWatchlist();
  if (list.length === 0) return;

  // Scan OUTSIDE the lock (this takes a while), collect fresh snapshots…
  const fresh = new Map<string, WatchSnapshot>();
  for (const coin of list) {
    const res = await analyzeToken(coin.address, /*force*/ true); // fresh full scan
    if (!res.ok) continue; // transient failure → try again next sweep, never alert on missing data
    const entry = cache.get(coin.address);
    if (entry) fresh.set(coin.address, snapshotOf(entry));
  }
  if (fresh.size === 0) return;

  // …then merge into the CURRENT list under the lock, so a Watch/Unwatch that
  // happened during the scans survives, and alerts fire exactly once.
  const toNotify: Array<{ coin: WatchedCoin; alert: { kind: string; message: string } }> = [];
  await withLock(WATCHLIST_KEY, async () => {
    const current = await loadWatchlist();
    for (const coin of current) {
      const snap = fresh.get(coin.address);
      if (!snap) continue; // unwatched mid-sweep, or scan failed
      coin.last = snap;
      for (const alert of computeWatchAlerts(coin.baseline, snap)) {
        if (coin.alerted.includes(alert.kind)) continue;
        coin.alerted.push(alert.kind);
        toNotify.push({ coin, alert });
      }
    }
    await saveWatchlist(current);
  });

  for (const { coin, alert } of toNotify) {
    const sym = coin.symbol ?? `${coin.address.slice(0, 4)}…${coin.address.slice(-4)}`;
    chrome.notifications.create(`ck-watch-${coin.address}-${alert.kind}`, {
      type: 'basic',
      iconUrl: ICON_URL,
      title: `🚨 ${sym} — watched coin alert`,
      message: `${alert.message} Click to open on GMGN.`,
      priority: 2,
    });
  }
}

/* ── ⚡ Live view ─────────────────────────────────────────────────────── */

const PASSING = new Set<string>(['CANDIDATE', 'STRONG', 'WATCH', 'PROMISING']);

const ALARM_URL = ICON_URL.replace(/icons\/.*$/, 'offscreen/alarm.html');

async function stopAlarm(): Promise<void> {
  await chrome.offscreen.closeDocument().catch(() => undefined); // none open
}

async function soundAlarm(test = false): Promise<void> {
  await stopAlarm();
  await chrome.offscreen
    .createDocument({ url: ALARM_URL + (test ? '#test' : ''), reasons: ['AUDIO_PLAYBACK' as chrome.offscreen.Reason], justification: 'Sounds an alarm when a coin the user holds crashes.' })
    .catch((e: unknown) => console.warn('[CRYPTO-KING] alarm', e));
}
// Clicking the alert or closing it silences the alarm.
chrome.notifications.onClicked.addListener(() => void stopAlarm());
chrome.notifications.onClosed.addListener((_id, byUser) => void (byUser && stopAlarm()));

const live = createLive({
  async followed() {
    const watched = (await loadWatchlist()).map((w) => ({ address: w.address, symbol: w.symbol, source: 'watch' as const }));
    const mine = new Set(watched.map((w) => w.address));
    const gems = (await loadGems()).gems
      .filter((g) => g.status === 'ACTIVE' && !mine.has(g.address))
      // Coins the user picked come first and alert like watched ones.
      .sort((a, b) => Number(b.source === 'manual') - Number(a.source === 'manual') || Number(PASSING.has(b.verdict)) - Number(PASSING.has(a.verdict)) || (b.score ?? 0) - (a.score ?? 0))
      .map((g) => ({ address: g.address, symbol: g.symbol, source: g.source === 'manual' ? ('watch' as const) : ('gem' as const), passes: PASSING.has(g.verdict), blocker: null }));
    return [...watched, ...gems];
  },
  async history(address) {
    return (await loadGems()).gems.find((g) => g.address === address)?.snapshots ?? (await loadNursery()).get(address)?.h ?? [];
  },
  async check(address) {
    const out = await assessLongHoldFor(address, /*fresh*/ true); // "passes" must mean now
    if (!out) return null;
    const rooted = out.early.stage === 'ROOTED';
    const passes = PASSING.has(rooted ? out.result.tier : out.early.verdict);
    return { passes, blocker: passes ? null : ((rooted ? out.result.disqualifiers[0] : out.early.disqualifiers[0]) ?? null) };
  },
  measure: measureNow,
  stayAwake: () => void chrome.runtime.getPlatformInfo(),
  notify(id, title, message, loud) {
    // A loud one stays on screen until it is dealt with.
    chrome.notifications.create(`ck-gem-${id}`, { type: 'basic', iconUrl: ICON_URL, title, message, priority: 2, requireInteraction: loud });
    if (loud) void soundAlarm();
  },
});

chrome.runtime.onConnect.addListener((port) => {
  if (port.name === 'ck-live' && !MOCK_MODE) live.attach(port);
});

/**
 * Create each alarm ONLY if it's missing. Calling alarms.create() for an alarm
 * that exists resets its timer — and since the worker wakes every minute, an
 * unconditional create would keep pushing the 5-minute watchlist alarm back so
 * it never fired. Also runs on every worker wake (not just install/startup),
 * so a cleared alarm can't silently stop the scanning.
 */
function ensureWatchAlarm(): void {
  const want: Array<[string, number]> = [['ck-watch', WATCHLIST.pollMinutes]];
  if (LONG_HOLD.enabled && !MOCK_MODE) want.push(['ck-radar', LONG_HOLD.radarEveryMinutes]);
  if (EARLY_GEM.enabled && !MOCK_MODE) want.push(['ck-gems', 1]); // due re-checks only — idle ticks cost nothing
  for (const [name, period] of want) {
    chrome.alarms.get(name, (existing) => {
      if (!existing || existing.periodInMinutes !== period) {
        chrome.alarms.create(name, { periodInMinutes: period, delayInMinutes: Math.min(1, period) });
      }
    });
  }
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'ck-watch') {
    void keepAlive(async () => {
      await sweepWatchlist();
      await recheckLedger(); // score past predictions on the same tick
      await recheckLhLedger();
    });
  } else if (alarm.name === 'ck-radar') {
    void keepAlive(runRadarSweep);
  } else if (alarm.name === 'ck-gems') {
    void keepAlive(runGemTick);
    void keepAlive(() => live.minute());
    // Keep spotting seeds even when no panel is open: the feed sweep is what
    // feeds the spotter, so run one if nothing has polled it recently.
    // Constant: a sweep at least every minute so no launch slips past while
    // the panel is closed (the panel itself polls every few seconds).
    if (Date.now() - lastFeedSweepAt > 55_000) void getLiveFeed();
  }
});
chrome.runtime.onInstalled.addListener(ensureWatchAlarm);
chrome.runtime.onStartup.addListener(ensureWatchAlarm);
// Load user settings (Helius key) as soon as the service worker wakes, and
// the tracked-gem list so feed rows are tagged 🌱 from the first sweep.
void loadSettings();
void loadGems();
ensureWatchAlarm();

chrome.notifications?.onClicked.addListener((id) => {
  if (!id.startsWith('ck-watch-')) return;
  const address = id.slice('ck-watch-'.length).split('-')[0];
  void chrome.tabs.create({ url: `https://gmgn.ai/sol/token/${address}` });
  chrome.notifications.clear(id);
});

/* ── Outcome ledger: grade every prediction, then check if it was right ──
 * Recorded on full scans; re-checked on the watch alarm after
 * OUTCOME_LEDGER.recheckAfterHours. computeAccuracy() turns it into a report
 * card so "is this accurate?" becomes a measured number.
 */

const LEDGER_KEY = 'ck:ledger';

async function loadLedger(): Promise<LedgerEntry[]> {
  const d = await chrome.storage.local.get(LEDGER_KEY);
  return Array.isArray(d[LEDGER_KEY]) ? (d[LEDGER_KEY] as LedgerEntry[]) : [];
}

async function recordPrediction(analysis: TokenAnalysis, grade: number | null, rugVerdict: string): Promise<void> {
  if (!OUTCOME_LEDGER.enabled || MOCK_MODE || grade === null) return;
  // No baseline market cap → the outcome can never be measured; don't log a
  // prediction that would sit as PENDING forever and skew the report card.
  const baselineMcap = analysis.market?.marketCapEur ?? null;
  if (baselineMcap === null || baselineMcap <= 0) return;
  await withLock(LEDGER_KEY, async () => {
    const ledger = await loadLedger();
    if (ledger.some((e) => e.address === analysis.identity.address)) return; // first grade only
    ledger.unshift({
      address: analysis.identity.address,
      symbol: analysis.identity.symbol,
      gradedAt: Date.now(),
      grade,
      rugVerdict,
      baselineMcap,
    });
    await chrome.storage.local.set({ [LEDGER_KEY]: ledger.slice(0, OUTCOME_LEDGER.maxEntries) });
  });
}

/** Re-check due predictions and score them. Bounded per sweep to stay cheap. */
async function recheckLedger(): Promise<void> {
  if (!OUTCOME_LEDGER.enabled || MOCK_MODE) return;
  const dueAt = Date.now() - OUTCOME_LEDGER.recheckAfterHours * 3_600_000;
  const due = (await loadLedger()).filter((e) => !e.outcome && e.gradedAt <= dueAt).slice(0, 99);
  if (due.length === 0) return;

  // Network OUTSIDE the lock; results applied to a fresh read inside it.
  const results = new Map<string, Pick<LedgerEntry, 'checkedAt' | 'finalMcap' | 'outcome'>>();
  const measured = await measureNow(due.map((e) => e.address));
  for (const entry of due) {
    const m = measured.get(entry.address);
    if (!m) continue; // a failed request is NOT evidence of a rug — retry next tick
    results.set(entry.address, {
      checkedAt: Date.now(),
      finalMcap: m.mcap,
      outcome: classifyOutcome(entry.baselineMcap, m.mcap, m.dead),
    });
  }
  if (results.size === 0) return;

  await withLock(LEDGER_KEY, async () => {
    const ledger = await loadLedger();
    for (const e of ledger) {
      const res = results.get(e.address);
      if (res && !e.outcome) Object.assign(e, res);
    }
    await chrome.storage.local.set({ [LEDGER_KEY]: ledger });
  });
}

interface Measurement {
  mcap: number | null;
  liquidity: number | null;
  holders: number | null;
  dead: boolean;
}

/** Fresh market cap / alive-or-dead for many coins in one batched request.
 *  Coins missing from the result could not be measured (request failed). */
async function measureNow(mints: string[]): Promise<Map<string, Measurement>> {
  const out = new Map<string, Measurement>();
  const startedAt = Date.now();
  await primeJupTokens(mints, true);
  for (const mint of mints) {
    const j = peekJupToken(mint);
    if (j === undefined) continue;
    if (j === null) {
      out.set(mint, { mcap: null, liquidity: null, holders: null, dead: true }); // answered: no longer exists
      continue;
    }
    if (j.at < startedAt) continue; // stale copy — the refresh failed
    out.set(mint, {
      mcap: j.marketCapUsd,
      liquidity: j.liquidityUsd,
      holders: j.holderCount,
      dead: assessLiveState(liteEntry(j).analysis.market).state === 'DEAD',
    });
  }
  return out;
}

/* ── 🏔 Long-hold radar ───────────────────────────────────────────────────
 * Finds coins that are days-to-months old (past the window where ~95% of
 * launches die) and scores their STAYING POWER (lib/longHold.ts). Sources:
 * GeckoTerminal trending + most-traded Solana pools, plus any coin the user
 * opens. Each assessment = full scan + daily price history + unique buyers +
 * holder count. GeckoTerminal allows ~30 calls/min, so sweeps are small and
 * spread out (LONG_HOLD.radarDeepChecksPerSweep every radarEveryMinutes).
 */

const RADAR_KEY = 'ck:radar';
const LH_LEDGER_KEY = 'ck:lh-ledger';

interface RadarStore {
  rows: RadarRow[];
  sweptAt: number | null;
  checked: number;
  /** Mints already announced (never notify twice). */
  notified: string[];
}

const LH_CACHE_MS = 30 * 60_000;
const candleCache = new Map<string, { k: Candle[] | null; at: number }>();
let radarSweep: Promise<void> | null = null;
let radarTicks = 0;

async function loadRadar(): Promise<RadarStore> {
  const d = await chrome.storage.local.get(RADAR_KEY);
  const v = d[RADAR_KEY] as Partial<RadarStore> | undefined;
  // Rows from the old radar format (no `kind`) are dropped — they were the
  // old/big coins the new filters exist to exclude.
  const rows = (v?.rows ?? []).filter((r) => (r as Partial<RadarRow>).kind !== undefined);
  return { rows, sweptAt: v?.sweptAt ?? null, checked: v?.checked ?? 0, notified: v?.notified ?? [] };
}

/** Everything that passes, sorted into what is shown and what is kept back. */
async function pickLists(names: Map<string, Set<string>>): Promise<{ picks: PickRow[]; crashed: PickRow[]; hidden: Partial<Record<HiddenWhy, number>>; million: ReturnType<typeof millionaireGems> }> {
  const { gems } = await loadGems();
  const picks: PickRow[] = [];
  const crashed: PickRow[] = [];
  const hidden: Partial<Record<HiddenWhy, number>> = {};
  for (const p of buildPicks(gems, (await loadRadar()).rows, feedRows, 40, undefined, names)) {
    const j = peekJupToken(p.address);
    // The numbers of this minute, not those of its last full check.
    const row: PickRow = j ? { ...p, marketCapUsd: j.marketCapUsd ?? p.marketCapUsd, liquidityUsd: j.liquidityUsd, volume24hUsd: j.h24.volumeUsd } : p;
    const why = whyHidden(row, j ? quickScreen(j, Math.min((p.ageHours ?? 0) / 24, LONG_HOLD.radarMaxAgeDays)) : null, j ? { holders: j.holderCount, realBuyers24h: j.h24.organicBuyers } : null);
    if (why === null) picks.push(row);
    else if (why === 'crashed') crashed.push(row);
    else hidden[why] = (hidden[why] ?? 0) + 1;
  }
  return { picks, crashed, hidden, million: millionaireGems(picks) };
}

/* 💰 One pop-up the first time a coin makes the Millionaire Gems list. */
const MILLION_TOLD_KEY = 'ck:million-told';
async function announceMillion(rows: Array<{ address: string; symbol: string | null; marketCapUsd: number | null; locks: PickRow['locks'] }>): Promise<void> {
  const v = (await chrome.storage.local.get(MILLION_TOLD_KEY))[MILLION_TOLD_KEY];
  const told = Array.isArray(v) ? (v as string[]) : [];
  const fresh = rows.filter((r) => !told.includes(r.address));
  if (fresh.length === 0) return;
  await chrome.storage.local.set({ [MILLION_TOLD_KEY]: [...fresh.map((r) => r.address), ...told].slice(0, 500) });
  for (const r of fresh.slice(0, 3)) {
    const pct = r.locks?.pool?.pct;
    chrome.notifications.create(`ck-lh-${r.address}`, {
      type: 'basic',
      iconUrl: ICON_URL,
      title: `💰 ${r.symbol ?? short4(r.address)} joined Millionaire Gems at ${usdK(r.marketCapUsd ?? 0)}`,
      message: `${pct == null ? 'Liquidity burned' : `${Math.floor(pct)}% of its liquidity locked`}, tiny and heavily traded. Most of these still fall. Not a buy signal. Click to open.`,
    });
  }
}

async function getRadar(force: boolean): Promise<RadarResponse> {
  if (!LONG_HOLD.enabled) return { ok: false, error: 'Radar disabled in config.' };
  if (MOCK_MODE) return { ok: false, error: 'Radar needs live mode (MOCK_MODE=false).' };
  const store = await loadRadar();
  const stale = !store.sweptAt || Date.now() - store.sweptAt > LONG_HOLD.radarEveryMinutes * 90_000;
  if ((force || stale) && !radarSweep) void runRadarSweep(); // never block the UI on a sweep
  const seen = await loadSeen();
  return { ok: true, rows: store.rows, prices: knownPrices(store.rows.map((r) => r.address)), sweptAt: store.sweptAt, sweeping: radarSweep !== null, watching: seen.size, checked: store.checked };
}

const FIRST_CHECKS = 3;
let sweepAgain = false;
/** Once per start: with a source down, "first" could otherwise repeat for ever. */
let wentOn = false;

function runRadarSweep(): Promise<void> {
  if (radarSweep) return radarSweep;
  radarSweep = doRadarSweep()
    .catch((err: unknown) => console.warn('[CRYPTO-KING] radar sweep failed:', err))
    .finally(() => {
      radarSweep = null;
      if (sweepAgain) {
        sweepAgain = false;
        void runRadarSweep();
      }
    });
  return radarSweep;
}

/* Seen launches: every coin that became tradeable on a DEX, remembered so it
 * can be revisited once it has survived a day. Dead ones are pruned. */
const SEEN_KEY = 'ck:seen';
type Seen = { t: number | null; s: string | null; q: number };
let seenMem: Map<string, Seen> | null = null;
let seenLoading: Promise<Map<string, Seen>> | null = null;

/** ONE shared load. Two concurrent first loads (panel poll + a scan tick)
 *  used to each build their own map; the scan filled one and saved the other,
 *  silently wiping every captured coin. The promise is memoised instead. */
function loadSeen(): Promise<Map<string, Seen>> {
  if (seenMem) return Promise.resolve(seenMem);
  seenLoading ??= chrome.storage.local.get(SEEN_KEY).then((d) => {
    seenMem ??= new Map(Object.entries((d[SEEN_KEY] ?? {}) as Record<string, Seen>));
    return seenMem;
  });
  return seenLoading;
}

async function saveSeen(): Promise<void> {
  if (!seenMem) return;
  // Bound storage: keep the newest N by first-seen time.
  if (seenMem.size > LONG_HOLD.seenLaunchesMax) {
    // Prune IN PLACE — callers hold a reference to this same map.
    const drop = [...seenMem.entries()].sort((a, b) => (b[1].t ?? 0) - (a[1].t ?? 0)).slice(LONG_HOLD.seenLaunchesMax);
    for (const [m] of drop) seenMem.delete(m);
  }
  await chrome.storage.local.set({ [SEEN_KEY]: Object.fromEntries(seenMem) });
}

function rememberLaunch(seen: Map<string, Seen>, mint: string, createdMs: number | null, symbol: string | null): void {
  const prev = seen.get(mint);
  if (prev) {
    if (prev.t === null && createdMs !== null) prev.t = createdMs;
    return;
  }
  seen.set(mint, { t: createdMs, s: symbol, q: 0 });
}

/** Traction lists, three per tick in rotation, so each is re-read every 4 min.
 *  The 5-minute ones turn over fastest and found coins that no other list had. */
const RADAR_LISTS = [
  'toptrending/1h',
  'toporganicscore/6h',
  'toptrending/6h',
  'toporganicscore/24h',
  'toptrending/24h',
  'toporganicscore/1h',
  'toptraded/6h',
  'toptraded/24h',
  'toporganicscore/5m',
  'toptrending/5m',
  'toptraded/5m',
  'toptraded/1h',
];

/**
 * One radar tick — runs EVERY MINUTE (alarm), panel open or not:
 *  1. discover: traction lists, coins that outgrew the launch nursery, and
 *     (every 5th tick) DexScreener profiles/boosts;
 *  2. quick-screen a rotating batch of watched coins (99 per request) — dead
 *     ones are pruned, passing ones become rows, rows that stop passing drop;
 *  3. deep-check the best few not checked recently;
 *  4. rank: deep-passed first (best score), then quick-screened by rank.
 */
/* 👥 Other recent coins with a pick's name. What we have seen ourselves is not
   enough: a freshly started extension has seen almost nothing. */
const NAMESAKES_KEY = 'ck:namesakes';
const NAMESAKE_TTL_MS = 3_600_000;
type Namesakes = Map<string, { at: number; coins: Named[] }>;
let namesakes: Namesakes | null = null;
let namesakesBusy = false;

async function loadNamesakes(): Promise<Namesakes> {
  if (namesakes) return namesakes;
  const v = (await chrome.storage.session.get(NAMESAKES_KEY))[NAMESAKES_KEY] as Record<string, { at: number; coins: Named[] }> | undefined;
  return (namesakes ??= new Map(Object.entries(v ?? {})));
}

/** A few names per call, one after another; each is good for an hour. */
async function lookUpNamesakes(symbols: Array<string | null>): Promise<void> {
  if (namesakesBusy) return;
  namesakesBusy = true;
  try {
    const known = await loadNamesakes();
    const now = Date.now();
    for (const [k, v] of known) if (now - v.at > NAMESAKE_TTL_MS * 2) known.delete(k);
    const due = [...new Set(symbols.map(nameKey).filter(Boolean))].filter((k) => now - (known.get(k)?.at ?? 0) > NAMESAKE_TTL_MS).slice(0, 4);
    for (const k of due) {
      const found = await fetchSameName(k);
      if (found === null) break; // refused or offline: try again on the next refresh
      known.set(k, { at: now, coins: found.filter((j) => isNamesake(j, now)).map((j) => ({ mint: j.mint, symbol: j.symbol })) });
    }
    if (due.length > 0) await chrome.storage.session.set({ [NAMESAKES_KEY]: Object.fromEntries(known) });
  } finally {
    namesakesBusy = false;
  }
}

/* 💲 Current prices for whatever is on screen. Shared by every open tab. */
const priceCache = new Map<string, { p: number | null; at: number; asked: number }>();
let priceAsk: Promise<void> | null = null;
let lastJupPrices = 0;

/** The newest price already in memory: sent along with every list, so none opens blank. */
function knownPrices(want: string[]): Record<string, { p: number; at: number }> {
  const prices: Record<string, { p: number; at: number }> = {};
  for (const a of want) {
    const d = priceCache.get(a);
    const j = peekJupToken(a);
    // Whichever source is newer. A coin still on its bonding curve is often only known to Jupiter.
    const jup = j?.priceUsd ? { p: j.priceUsd, at: j.at } : null;
    const dex = d?.p ? { p: d.p, at: d.at } : null;
    const best = dex && jup ? (dex.at >= jup.at ? dex : jup) : (dex ?? jup);
    if (best) prices[a] = best;
  }
  return prices;
}

/* The lock icon of every coin, from its last full check. */
const POOLS_KEY = 'ck:pools';
const POOL_UNSURE_KEEPS_MS = 6 * 3_600_000;
let pools: Record<string, PoolIcon & { at: number }> | null = null;
const loadPools = async () => (pools ??= ((await chrome.storage.local.get(POOLS_KEY))[POOLS_KEY] as typeof pools) ?? {});

async function rememberPool(address: string, icon: PoolIcon): Promise<void> {
  const all = await loadPools();
  // A check that got no answer doesn't wipe out the last real one.
  if (icon.s === 'unsure' && all[address] && all[address].s !== 'curve' && Date.now() - all[address].at < POOL_UNSURE_KEEPS_MS) return;
  all[address] = { ...icon, at: Date.now() };
  const list = Object.entries(all);
  if (list.length > 1_200) pools = Object.fromEntries(list.sort((a, b) => b[1].at - a[1].at).slice(0, 1_000));
  await chrome.storage.local.set({ [POOLS_KEY]: pools });
}

async function poolIcons(want: string[]): Promise<Record<string, PoolIcon>> {
  const all = await loadPools();
  return Object.fromEntries(
    want.map((a) => {
      const known = all[a];
      // Not fully checked yet, or graduated since: only the curve is certain, never "locked".
      const curve = peekJupToken(a)?.graduated;
      if (curve === false) return [a, { s: 'curve', pct: null }];
      return [a, known && known.s !== 'curve' ? { s: known.s, pct: known.pct } : { s: 'unsure', pct: null }];
    }),
  );
}

async function getPrices(addresses: unknown): Promise<PricesResponse> {
  const want = [...new Set(Array.isArray(addresses) ? addresses.filter((a): a is string => typeof a === 'string' && BASE58_RE.test(a)) : [])].slice(0, PRICES.maxCoins);
  await priceAsk; // another tab may be asking for the same coins right now
  const due = want.filter((a) => Date.now() - (priceCache.get(a)?.asked ?? 0) >= PRICES.everyMs * 0.75);
  if (due.length) {
    const now0 = Date.now();
    priceAsk = (async () => {
      for (let i = 0; i < due.length; i += 30) {
        const part = due.slice(i, i + 30);
        const got = await fetchLivePrices(part);
        const now = Date.now();
        for (const a of part) {
          const old = priceCache.get(a);
          const g = got?.get(a);
          const p = g && !(g.launchPool && peekJupToken(a)?.graduated) ? g.priceUsd : null;
          priceCache.set(a, p !== null ? { p, at: now, asked: now } : { p: old?.p ?? null, at: old?.at ?? 0, asked: now });
        }
      }
      // Not on DexScreener (yet, or any more): ask Jupiter, but not every 2 seconds.
      const missing = due.filter((a) => now0 - (priceCache.get(a)?.at ?? 0) > 10_000 && now0 - (peekJupToken(a)?.at ?? 0) > 10_000);
      if (missing.length && now0 - lastJupPrices > 10_000) {
        lastJupPrices = now0;
        await primeJupTokens(missing, true);
      }
    })().finally(() => (priceAsk = null));
    await priceAsk;
  }
  const prices = knownPrices(want);
  if (priceCache.size > 2_000) for (const [a, v] of priceCache) if (Date.now() - v.asked > 60_000) priceCache.delete(a);
  return { ok: true, prices, pools: await poolIcons(want) };
}

/** Every name in use that we know of → the coins using it. */
async function knownNames(): Promise<Map<string, Set<string>>> {
  return nameIndex([
    ...[...(await loadNursery()).values()].filter((c) => isNamesake(c.j, Date.now())).map((c) => ({ mint: c.mint, symbol: c.j.symbol })),
    ...[...(await loadSeen())].map(([mint, s]) => ({ mint, symbol: s.s })),
    ...[...(await loadNamesakes()).values()].flatMap((n) => n.coins),
  ]);
}

/** The overnight list exactly as the user sees it. */
async function shownOvernight(names?: Map<string, Set<string>>): Promise<OvernightRow[]> {
  const ix = names ?? (await knownNames());
  return (await loadOvernight()).rows.filter((r) => othersNamed(ix, r.address, r.symbol) === 0).sort((a, b) => Number(b.calm) - Number(a.calm)).slice(0, OVERNIGHT.maxRows);
}

/* 🌙 Older, deeper coins with every lock shut (lib/overnight.ts). */
const OVERNIGHT_KEY = 'ck:overnight';
interface OvernightStore {
  /** mint → when it was last fully checked, and whether every lock was shut. */
  checked: Record<string, { at: number; locked: boolean }>;
  rows: OvernightRow[];
}

async function loadOvernight(): Promise<OvernightStore> {
  const v = (await chrome.storage.local.get(OVERNIGHT_KEY))[OVERNIGHT_KEY] as Partial<OvernightStore> | undefined;
  return { checked: v?.checked ?? {}, rows: v?.rows ?? [] };
}

async function updateOvernight(found: Set<string>, now: number): Promise<void> {
  const { checked } = await loadOvernight();
  for (const m of found) checked[m] ??= { at: 0, locked: false };
  // The numbers of every candidate, fresh each minute; a full check every few hours.
  const mints = Object.keys(checked).slice(-99);
  await primeJupTokens(mints);
  const rows = mints
    .map((m) => ({ m, j: peekJupToken(m) }))
    .map(({ m, j }) => ({ m, asked: j !== undefined, row: j ? overnightRow(j, now) : null }));
  for (const r of rows) if (r.asked && !r.row) delete checked[r.m];
  const good = rows.filter((r): r is { m: string; asked: boolean; row: OvernightRow } => r.row !== null).sort((a, b) => b.row.liquidityUsd - a.row.liquidityUsd);
  const due = good.filter((r) => now - checked[r.m].at > OVERNIGHT.recheckHours * 3_600_000).slice(0, OVERNIGHT.checksPerSweep);
  for (const { m } of due) {
    const out = await analyzeToken(m, true);
    if (out.ok) checked[m] = { at: now, locked: summarizeLocks(checkLocks(out.analysis), out.analysis).open === null };
  }
  const store: OvernightStore = { checked, rows: good.filter((r) => checked[r.m].locked).map((r) => r.row) };
  await chrome.storage.local.set({ [OVERNIGHT_KEY]: store });
}

/* 📓 The overnight list marks itself (lib/nightLog.ts). */
const NIGHT_LOG_KEY = 'ck:night-log';

async function loadNightLog(): Promise<NightEntry[]> {
  const v = (await chrome.storage.local.get(NIGHT_LOG_KEY))[NIGHT_LOG_KEY];
  return Array.isArray(v) ? (v as NightEntry[]) : [];
}

/** Write down what the user is being shown, and look up what is due. */
async function updateNightLog(shown: OvernightRow[], million: PickRow[], now: number): Promise<void> {
  let log = await loadNightLog();
  const before = log;
  log = noteListed(log, shown, 'overnight', now);
  log = noteListed(log, million.map((m) => ({ address: m.address, symbol: m.symbol, marketCapUsd: m.marketCapUsd ?? 0 })), 'million', now);
  const due = log.map((e) => ({ e, d: nightDue(e, now) })).filter((x) => x.d !== null);
  const got = await measureNow([...new Set(due.filter((x) => !x.d!.missed).map((x) => x.e.address))].slice(0, 100));
  let changed = log !== before;
  for (const { e, d } of due) {
    const m = got.get(e.address);
    const v = d!.missed ? null : m?.dead ? 0 : m?.mcap ? m.mcap / e.mcap : undefined;
    if (v === undefined) continue; // no answer: ask again next minute
    e.after[String(d!.hours)] = v;
    changed = true;
  }
  if (changed) await chrome.storage.local.set({ [NIGHT_LOG_KEY]: log });
}

async function doRadarSweep(): Promise<void> {
  if (!LONG_HOLD.enabled || MOCK_MODE) return;
  const tick = radarTicks++;
  const now = Date.now();
  const seen = await loadSeen();
  const maxAgeMs = LONG_HOLD.radarMaxAgeDays * 86_400_000;

  // 1. Discover.
  // Minute-of-day, not a counter: the worker restarts often, and a counter
  // that resets to 0 would read the same two lists over and over.
  const slot = Math.floor(now / 60_000) * 3;
  const steady = new Set<string>();
  // Little known yet (first start, or cleared): read every list once.
  const lists = seen.size < 100 ? RADAR_LISTS.map((_, i) => i) : [slot, slot + 1, slot + 2];
  for (const i of lists) {
    for (const j of await fetchJupList(RADAR_LISTS[i % RADAR_LISTS.length])) {
      if (overnightRow(j, now)) steady.add(j.mint);
      if (j.createdMs !== null && now - j.createdMs <= maxAgeMs && (j.marketCapUsd ?? 0) <= LONG_HOLD.radarMaxMcapUsd * 1.5) {
        rememberLaunch(seen, j.mint, j.createdMs, j.symbol);
      }
    }
  }
  for (const c of (await loadNursery()).values()) {
    if ((now - c.t) / 86_400_000 >= LONG_HOLD.radarMinAgeDays * 0.8) rememberLaunch(seen, c.mint, c.t, c.j.symbol);
  }
  if (tick % 5 === 0) {
    for (const m of [...(await fetchDexscreenerBoostedSolana()), ...(await fetchDexscreenerNewSolana(60))]) {
      rememberLaunch(seen, m, null, null);
    }
  }

  // 2. Quick screen. Current rows every tick (so a dump shows within a
  //    minute), plus the watched coins screened longest ago.
  const store = await loadRadar();
  const rotation = [...seen.entries()]
    .filter(([, v]) => v.t === null || (now - v.t <= maxAgeMs && now - v.t >= LONG_HOLD.radarMinAgeDays * 86_400_000))
    .sort((a, b) => a[1].q - b[1].q)
    .slice(0, LONG_HOLD.radarScreenPerTick)
    .map(([m]) => m);
  const followed = (await loadGems()).gems.filter((g) => g.status === 'ACTIVE').map((g) => g.address);
  const batch = [...new Set([...store.rows.map((r) => r.address), ...followed, ...rotation])];
  await primeJupTokens(batch);

  const quick = new Map<string, { rank: number; headline: string; ageDays: number; j: JupToken }>();
  for (const mint of batch) {
    const j = peekJupToken(mint);
    if (j === undefined) continue; // request failed — not evidence of anything
    const entry = seen.get(mint);
    if (entry) entry.q = now;
    if (j === null) {
      seen.delete(mint); // Jupiter answered: no such token
      continue;
    }
    const created = j.createdMs ?? entry?.t ?? null;
    const ageDays = created !== null ? (now - created) / 86_400_000 : null;
    if (entry && entry.t === null) entry.t = created;
    const qs = quickScreen(j, ageDays);
    if (qs.dead || ageDays === null || ageDays > LONG_HOLD.radarMaxAgeDays) seen.delete(mint);
    if (qs.pass && ageDays !== null) quick.set(mint, { rank: qs.rank, headline: qs.headline, ageDays, j });
  }
  await saveSeen();

  fillHistory(now + 50_000);

  // 3. Deep checks: best-ranked first, skipping ones checked recently.
  const prevRows = new Map(store.rows.map((r) => [r.address, r]));
  // Fresh start: show the first few quickly, then go straight on with the rest.
  const first = !store.rows.some((r) => r.deepAt != null);
  sweepAgain = first && !wentOn && quick.size > FIRST_CHECKS;
  wentOn = true;
  const deepDue = [...quick.entries()]
    .filter(([mint]) => {
      const prev = prevRows.get(mint);
      return !prev?.deepAt || now - prev.deepAt > (prev.passed && isUnsure(prev.locks) ? LOCK_RETRY_MS : LONG_HOLD.reassessHours * 3_600_000);
    })
    // New finds before repeats, early coins before older ones, then best first.
    .sort((a, b) => Number(prevRows.get(a[0])?.deepAt != null) - Number(prevRows.get(b[0])?.deepAt != null) || Number(isEarly(b[1].ageDays * 24)) - Number(isEarly(a[1].ageDays * 24)) || b[1].rank - a[1].rank)
    .slice(0, first ? FIRST_CHECKS : LONG_HOLD.radarDeepChecksPerSweep);

  const deep = new Map<string, RadarRow>();
  const autoTrack: Array<{ mint: string; out: NonNullable<LhOut> }> = [];
  for (const [mint, q] of deepDue) {
    if (Date.now() - now > LONG_HOLD.radarBudgetMs) break; // the rest leads the next minute
    const out = await assessLongHoldFor(mint);
    if (!out) continue;
    const row = deepRowOf(mint, out, q.rank, q.ageDays);
    deep.set(mint, row);
    if (row.verdict === 'CANDIDATE' || row.verdict === 'STRONG') autoTrack.push({ mint, out });
  }

  // 4. Merge and rank.
  const toNotify: RadarRow[] = [];
  await withLock(RADAR_KEY, async () => {
    const cur = await loadRadar();
    const old = new Map(cur.rows.map((r) => [r.address, r]));
    const rows: RadarRow[] = [];
    for (const [mint, q] of quick) {
      const d = deep.get(mint);
      const prev = old.get(mint);
      if (d) rows.push(d);
      else if (prev && prev.kind === 'deep') {
        // Keep the deep verdict, refresh the live numbers.
        rows.push({ ...prev, rank: q.rank, ageDays: q.ageDays, marketCapUsd: q.j.marketCapUsd, liquidityUsd: q.j.liquidityUsd, checkedAt: now });
      } else {
        rows.push(quickRowOf(mint, q.j, q.rank, q.headline, q.ageDays));
      }
    }
    // Rows not screened this tick (rotation) are kept if seen in the last 20 min.
    for (const r of cur.rows) if (!quick.has(r.address) && !batch.includes(r.address) && now - r.checkedAt < 20 * 60_000) rows.push(r);
    rows.sort(radarOrder);
    const notified = new Set(cur.notified);
    for (const r of deep.values()) {
      if ((r.verdict === 'CANDIDATE' || r.verdict === 'STRONG') && !notified.has(r.address)) {
        notified.add(r.address);
        toNotify.push(r);
      }
    }
    await chrome.storage.local.set({
      [RADAR_KEY]: {
        rows: rows.slice(0, LONG_HOLD.radarMaxRows),
        sweptAt: now,
        checked: cur.checked + deep.size,
        notified: [...notified].slice(-1000),
      } satisfies RadarStore,
    });
  });

  await fillSales();
  await updateOvernight(steady, now);
  const million = (await pickLists(await knownNames())).million.rows;
  await updateNightLog(await shownOvernight(), million, now);
  await announceMillion(million);

  // Best finds go straight into the gem tracker (alerts while you hold).
  for (const { mint, out } of autoTrack) await enlistGem(mint, out, 'auto');

  for (const r of toNotify) {
    const sym = r.symbol ?? `${r.address.slice(0, 4)}…${r.address.slice(-4)}`;
    const what = r.verdict === 'CANDIDATE' ? 'Long-hold candidate' : 'Strong young coin';
    chrome.notifications.create(`ck-lh-${r.address}`, {
      type: 'basic',
      iconUrl: ICON_URL,
      title: `🏔 ${what}: ${sym} — ${r.score ?? '?'}% at ${r.marketCapUsd !== null ? usdK(r.marketCapUsd) : '?'}`,
      message: `${r.headline ?? 'Passed every check.'} Now tracked for you. Not a buy signal — size it to lose. Click to open.`,
    });
  }
}

/** Best first: deep-passed (CANDIDATE/STRONG, then WATCH/PROMISING) by score,
 *  then quick-screened by rank, then deep-failed (hidden by default in the UI). */
function radarOrder(a: RadarRow, b: RadarRow): number {
  const tierOf = (r: RadarRow) =>
    r.kind === 'deep' && r.passed
      ? r.verdict === 'CANDIDATE' || r.verdict === 'STRONG'
        ? 0
        : 1
      : r.kind === 'quick'
        ? 2
        : 3;
  return tierOf(a) - tierOf(b) || (b.score ?? b.rank) - (a.score ?? a.rank);
}

function quickRowOf(mint: string, m: JupToken, rank: number, headline: string, ageDays: number): RadarRow {
  return {
    address: mint,
    symbol: m.symbol,
    name: m.name,
    kind: 'quick',
    stage: stageForAge(ageDays * 24),
    verdict: null,
    score: null,
    rank,
    passed: true,
    ageDays,
    marketCapUsd: m.marketCapUsd,
    liquidityUsd: m.liquidityUsd,
    headline,
    checkedAt: Date.now(),
    deepAt: null,
  };
}

/** "1,400 holders · 62 real buyers 24h · +12% in 24h" */
function factsOf(a: TokenAnalysis): string {
  const n = (v: number) => v.toLocaleString('en-US');
  const h = a.holders?.holderCount ?? null;
  const p = a.activity?.organicBuyers24h ?? null;
  const age = a.identity.ageMinutes;
  return [h !== null && `${n(h)} holders`, p !== null && `${n(p)} real buyers 24h`, priceMove(a.market?.priceChange24h ?? null, age === null ? null : age / 60)].filter(Boolean).join(' · ');
}

/** The facts first, then its best point. */
function whyOf(out: NonNullable<LhOut>): string {
  const src = out.early.stage === 'ROOTED' ? out.result : out.early;
  return [factsOf(out.analysis), src.strengths[0]].filter(Boolean).join(' — ');
}

function deepRowOf(mint: string, out: NonNullable<LhOut>, rank: number, ageDays: number): RadarRow {
  const e = out.early;
  const rooted = e.stage === 'ROOTED';
  const verdict = rooted ? out.result.tier : e.verdict;
  const passed = rooted
    ? out.result.tier === 'CANDIDATE' || out.result.tier === 'WATCH'
    : e.verdict === 'STRONG' || e.verdict === 'PROMISING';
  const src = rooted ? out.result : e;
  return {
    address: mint,
    symbol: out.symbol,
    name: out.analysis.identity.name,
    kind: 'deep',
    stage: e.stage,
    verdict,
    score: rooted ? out.result.score : e.score,
    locks: summarizeLocks(checkLocks(out.analysis), out.analysis),
    past: out.analysis.past ?? null,
    rank,
    passed,
    ageDays,
    marketCapUsd: out.mcap,
    liquidityUsd: out.liq,
    headline: passed ? whyOf(out) : (src.disqualifiers[0] ?? src.concerns[0] ?? null),
    checkedAt: Date.now(),
    deepAt: Date.now(),
  };
}

chrome.notifications?.onClicked.addListener((id) => {
  if (!id.startsWith('ck-lh-')) return;
  void chrome.tabs.create({ url: `https://gmgn.ai/sol/token/${id.slice('ck-lh-'.length)}` });
  chrome.notifications.clear(id);
});

/**
 * Full staying-power assessment for one coin. `hint` = discovery data from the
 * radar (saves calls); without it, the pool is found via DexScreener.
 */
type LhOut = {
  result: LongHoldResult;
  /** Early-conviction view (always computed; the UI shows it for coins < 3 days). */
  early: EarlyGemResult;
  symbol: string | null;
  mcap: number | null;
  liq: number | null;
  holderCount: number | null;
  analysis: TokenAnalysis;
} | null;
const lhInFlight = new Map<string, Promise<LhOut>>();
const lhOutCache = new Map<string, { out: NonNullable<LhOut>; at: number }>();

/** De-duplicated: overlapping requests for one coin (card re-render, radar,
 *  tracker, popup) share a single assessment — GeckoTerminal allows ~30/min.
 *  `opened` = you are looking at it: its price history may be asked for now.
 *  `fresh` = the tracker's re-check: bypass every cache so a dump is seen now. */
function assessLongHoldFor(address: string, fresh = false, opened = false): Promise<LhOut> {
  const pending = lhInFlight.get(address);
  if (pending) return pending;
  const job = doAssessLongHold(address, fresh, opened).finally(() => lhInFlight.delete(address));
  lhInFlight.set(address, job);
  return job;
}

async function doAssessLongHold(address: string, fresh = false, opened = false): Promise<LhOut> {
  const hit = lhOutCache.get(address);
  if (hit && Date.now() - hit.at < LH_CACHE_MS && !fresh) return hit.out;

  const res = await analyzeToken(address, fresh); // full scan (5-min cache unless fresh)
  if (!res.ok) return null;
  const { analysis, risk } = res;

  const dex = await fetchDexscreenerToken(address); // just refreshed by the forced scan above when `fresh`
  const pool = dex?.pairAddress ?? null;
  const onCurve = analysis.launch?.bondingCurveComplete === false;
  // Price history exists only once there's a pool, and only says something
  // about coins old enough to have daily candles.
  const oldEnough = (analysis.identity.ageMinutes ?? 0) >= LONG_HOLD.minAgeDays * 1440;
  // Hourly prices reach back 41 days; the scan above asked for them.
  const longLife = (analysis.identity.ageMinutes ?? 0) > 40 * 1440;
  if (pool && !onCurve) analysis.past ??= await pastOf(address, pool, analysis.market?.priceEur ?? null, analysis.market?.marketCapEur ?? null, opened ? 'briefly' : 'no');
  const candles = !pool || onCurve || !oldEnough ? null : longLife ? await cachedCandles(pool, 'day') : (pastStore?.[address]?.days ?? null);

  const ageDays = analysis.identity.ageMinutes !== null ? analysis.identity.ageMinutes / 1440 : null;
  const holderCount = analysis.holders?.holderCount ?? null;
  const result = assessLongHold(analysis, risk, { ageDays, candles });
  const tracked = (await loadGems()).gems.find((g) => g.address === address);
  analysis.seen = tracked?.snapshots ?? (await loadNursery()).get(address)?.h ?? [];
  const early = assessEarlyGem(analysis, risk, { history: analysis.seen });

  const symbol = analysis.identity.symbol;
  const mcap = analysis.market?.marketCapEur ?? null;
  const out = { result, early, symbol, mcap, liq: analysis.market?.liquidityEur ?? null, holderCount, analysis };
  if (lhOutCache.size > 300) lhOutCache.clear();
  lhOutCache.set(address, { out, at: Date.now() });
  await recordLhPrediction(address, symbol, result, mcap);
  return out;
}

/* Price history before we saw a coin. Kept on disk: asking again costs a slot of
 * a slow source, and Chrome restarts this worker many times an hour. */
const PAST_KEY = 'ck:past';
const PAST_FRESH_MS = 12 * 3_600_000;
let pastStore: Record<string, PastRun & { at: number; days: Candle[] }> | null = null;
/** Requests waiting for that source. It answers about 6 a minute, so they go to
 *  coins that pass (fillHistory) and to the coin you open, not to every scan. */
let pastWaiting = 0;
const PAST_WAIT_MS = 4_000;

async function pastOf(address: string, pool: string, priceUsd: number | null, mcap: number | null, ask: 'no' | 'briefly' | 'yes'): Promise<PastRun | null> {
  pastStore ??= ((await chrome.storage.local.get(PAST_KEY))[PAST_KEY] as typeof pastStore) ?? {};
  const known = pastStore[address];
  if (known && Date.now() - known.at < PAST_FRESH_MS) {
    const highMcap = Math.max(known.highMcap, mcap ?? 0);
    return { highMcap, worstLeft: mcap ? Math.min(known.worstLeft, mcap / highMcap) : known.worstLeft };
  }
  if (ask === 'no') return known ? { highMcap: known.highMcap, worstLeft: known.worstLeft } : null;
  const load = async () => {
    pastWaiting++;
    try {
      return await loadPast(address, pool, priceUsd, mcap);
    } finally {
      pastWaiting--;
    }
  };
  const past = ask === 'yes' ? await load() : pastWaiting < 2 ? await Promise.race([load(), new Promise<null>((ok) => setTimeout(() => ok(null), PAST_WAIT_MS))]) : null;
  if (past) return past;
  return known ? { highMcap: known.highMcap, worstLeft: known.worstLeft } : null;
}

async function loadPast(address: string, pool: string, priceUsd: number | null, mcap: number | null): Promise<PastRun | null> {
  const hours = await cachedCandles(pool, 'hour');
  const past = pastRun(hours, priceUsd, mcap);
  if (!past || !hours) return null;
  const kept = Object.entries({ ...pastStore, [address]: { ...past, at: Date.now(), days: toDaily(hours) } }).sort((a, b) => b[1].at - a[1].at).slice(0, 500);
  pastStore = Object.fromEntries(kept);
  await chrome.storage.local.set({ [PAST_KEY]: pastStore });
  return past;
}

/** Coins that pass, but whose test sale got no answer because Jupiter was busy:
 *  ask for that alone, so the lock doesn't sit there as "not checked yet". */
async function fillSales(): Promise<void> {
  const passed = [...(await loadGems()).gems.filter((g) => g.status === 'ACTIVE'), ...(await loadRadar()).rows.filter((r) => r.passed && r.kind === 'deep')];
  const fixed = new Map<string, LockSummary>();
  let misses = 0;
  for (const address of new Set(passed.map((p) => p.address))) {
    if (misses >= 2 || fixed.size >= 8) break;
    const a = lhOutCache.get(address)?.out.analysis;
    const j = peekJupToken(address);
    if (!a?.market || !j || a.market.sellSimulation !== null) continue;
    const q = await fetchSellQuote(address, j.priceUsd, j.decimals, EXIT_REALITY.referencePositionUsd);
    if (!q) {
      misses++;
      continue;
    }
    a.market.sellSimulation = { ok: true, slippagePct: q.priceImpactPct };
    fixed.set(address, summarizeLocks(checkLocks(a), a));
  }
  if (fixed.size === 0) return;
  await withLock(RADAR_KEY, async () => {
    const cur = await loadRadar();
    await chrome.storage.local.set({ [RADAR_KEY]: { ...cur, rows: cur.rows.map((x) => (fixed.has(x.address) ? { ...x, locks: fixed.get(x.address) } : x)) } });
  });
  await withLock(GEMS_KEY, async () => {
    const store = await loadGems();
    for (const g of store.gems) g.locks = fixed.get(g.address) ?? g.locks;
    await saveGems(store);
  });
}

/** Coins that pass everything but whose history did not come through: ask for
 *  that alone, best first, until the minute is used up. */
const pastTried = new Map<string, number>();
let historyJob: Promise<void> | null = null;
/** Runs beside the scan: its source is so slow that waiting for it would halve the scanning. */
function fillHistory(until: number): void {
  historyJob ??= doFillHistory(until)
    .catch((err: unknown) => console.warn('[CRYPTO-KING] price history failed:', err))
    .finally(() => {
      historyJob = null;
    });
}

async function doFillHistory(until: number): Promise<void> {
  const rows = (await loadRadar()).rows.filter((r) => r.passed && r.kind === 'deep');
  const gems = (await loadGems()).gems.filter((g) => g.status === 'ACTIVE');
  const want = [...new Set([...gems, ...rows].filter((x) => x.past == null && x.locks?.pool?.shut === true).map((x) => x.address))]
    .filter((a) => Date.now() - (pastTried.get(a) ?? 0) > LOCK_RETRY_MS)
    .sort((a, b) => (pastTried.get(a) ?? 0) - (pastTried.get(b) ?? 0));
  for (const a of want) {
    if (Date.now() > until) break;
    const j = peekJupToken(a);
    const dex = await fetchDexscreenerToken(a);
    if (pastTried.size > 500) pastTried.clear();
    pastTried.set(a, Date.now());
    const past = dex?.pairAddress ? await pastOf(a, dex.pairAddress, j?.priceUsd ?? dex.priceUsd, j?.marketCapUsd ?? dex.marketCapUsd, 'yes') : null;
    if (!past) continue;
    lhOutCache.delete(a);
    await withLock(RADAR_KEY, async () => {
      const cur = await loadRadar();
      // Coins of 3+ days are scored on their history: checked again next minute.
      const rows = cur.rows.map((r) => (r.address === a ? { ...r, past, ...(r.stage === 'ROOTED' ? { deepAt: 0 } : {}) } : r));
      await chrome.storage.local.set({ [RADAR_KEY]: { ...cur, rows } });
    });
    await withLock(GEMS_KEY, async () => {
      const store = await loadGems();
      for (const g of store.gems) if (g.address === a) g.past = past;
      await saveGems(store);
    });
  }
}

async function cachedCandles(pool: string, per: 'hour' | 'day'): Promise<Candle[] | null> {
  const key = `${pool}:${per}`;
  const hit = candleCache.get(key);
  if (hit && Date.now() - hit.at < LONG_HOLD.reassessHours * 3_600_000) return hit.k;
  const k = per === 'hour' ? await fetchHourlyCandles(pool) : await fetchDailyCandles(pool);
  if (k !== null) {
    if (candleCache.size > 300) candleCache.clear();
    candleCache.set(key, { k, at: Date.now() });
  }
  return k;
}

/* Long-hold report card: record verdicts, check them at 7d and 30d. */

async function loadLhLedger(): Promise<LongHoldLedgerEntry[]> {
  const d = await chrome.storage.local.get(LH_LEDGER_KEY);
  return Array.isArray(d[LH_LEDGER_KEY]) ? (d[LH_LEDGER_KEY] as LongHoldLedgerEntry[]) : [];
}

async function recordLhPrediction(address: string, symbol: string | null, r: LongHoldResult, mcap: number | null): Promise<void> {
  // Only tiers that make a claim are worth scoring; TOO_EARLY/LATE/NO_DATA aren't predictions.
  if (!['CANDIDATE', 'WATCH', 'WEAK', 'NOT_A_HOLD'].includes(r.tier) || mcap === null || mcap <= 0) return;
  await withLock(LH_LEDGER_KEY, async () => {
    const ledger = await loadLhLedger();
    if (ledger.some((e) => e.address === address)) return; // first verdict only
    ledger.unshift({ address, symbol, at: Date.now(), tier: r.tier, score: r.score, baselineMcap: mcap, outcomes: {} });
    await chrome.storage.local.set({ [LH_LEDGER_KEY]: ledger.slice(0, 600) });
  });
}

async function recheckLhLedger(): Promise<void> {
  if (!LONG_HOLD.enabled || MOCK_MODE) return;
  const ledger = await loadLhLedger();
  const due: Array<{ e: LongHoldLedgerEntry; day: number }> = [];
  for (const e of ledger) {
    for (const day of LONG_HOLD.ledgerCheckDays) {
      if (!e.outcomes[String(day)] && Date.now() - e.at >= day * 86_400_000) due.push({ e, day });
    }
  }
  if (due.length === 0) return;

  const batch = due.slice(0, 99);
  const measured = await measureNow(batch.map((d) => d.e.address));
  const results: Array<{ address: string; day: number; outcome: Outcome; mcap: number | null }> = [];
  for (const { e, day } of batch) {
    const m = measured.get(e.address);
    if (!m) continue; // a failed request is not evidence
    results.push({ address: e.address, day, outcome: classifyOutcome(e.baselineMcap, m.mcap, m.dead), mcap: m.mcap });
  }
  if (results.length === 0) return;

  await withLock(LH_LEDGER_KEY, async () => {
    const cur = await loadLhLedger();
    for (const r of results) {
      const e = cur.find((x) => x.address === r.address);
      if (e && !e.outcomes[String(r.day)]) {
        e.outcomes[String(r.day)] = { outcome: r.outcome, mcap: r.mcap, checkedAt: Date.now() };
      }
    }
    await chrome.storage.local.set({ [LH_LEDGER_KEY]: cur });
  });
}

/* ── 🌱 Gem tracker: spot at launch (low cap), follow while you hold ─────
 * Seeds are spotted from the live feed: a cheap prelim score on the lite scan,
 * then a FULL background check for the best few, then — if the early evidence
 * is strong and the cap still low — the coin is tracked from that moment. The
 * tracker re-checks every coin on a stage-based cadence and alerts on
 * milestones (graduated, day 1, rooted, 2×/5×/10×…) and on broken theses (dev
 * sold, whale/sniper control, rug mechanics, dead). Dropped coins are still
 * price-checked for a month so the "bought every gem" report counts losers.
 */

const GEMS_KEY = 'ck:gems';
interface GemStore {
  gems: TrackedGem[];
}
/** Mirror of tracked ACTIVE mints, for tagging feed rows without storage reads. */
const trackedMints = new Set<string>();

async function loadGems(): Promise<GemStore> {
  const d = await chrome.storage.local.get(GEMS_KEY);
  const v = d[GEMS_KEY] as Partial<GemStore> | undefined;
  const gems = Array.isArray(v?.gems) ? v.gems : [];
  trackedMints.clear();
  for (const g of gems) if (g.status === 'ACTIVE') trackedMints.add(g.address);
  return { gems };
}

async function saveGems(store: GemStore): Promise<void> {
  trackedMints.clear();
  for (const g of store.gems) if (g.status === 'ACTIVE') trackedMints.add(g.address);
  await chrome.storage.local.set({ [GEMS_KEY]: store });
}

async function getGems(): Promise<GemsResponse> {
  if (!EARLY_GEM.enabled) return { ok: false, error: 'Gem tracker disabled in config.' };
  const { gems } = await loadGems();
  const sorted = [...gems].sort(
    (a, b) =>
      Number(a.status === 'DROPPED') - Number(b.status === 'DROPPED') ||
      (b.lastMcap ?? 0) / b.spottedMcap - (a.lastMcap ?? 0) / a.spottedMcap,
  );
  return { ok: true, gems: sorted, prices: knownPrices(sorted.map((g) => g.address)), portfolio: computeGemPortfolio(gems, EARLY_GEM.reportHorizonsDays) };
}

/** Launch score from whatever the scan has (lite or full). Unknowns score 0. */
function earlyFor(entry: CacheEntry): EarlyGemResult {
  return assessEarlyGem(entry.analysis, entry.risk, { history: entry.analysis.seen ?? [] });
}

/* Spotting ─────────────────────────────────────────────────────────────── */

const spotQueue: string[] = [];
const spotConsidered = new Map<string, number>(); // mint → when last full-checked for spotting
let spotDraining = false;

/** Called from the feed sweep with LITE results: pick the best few prelim
 *  seeds and queue them for a full check (runs in the background). */
function queueSeedCandidates(entries: Array<{ mint: string; entry: CacheEntry }>): void {
  if (!EARLY_GEM.enabled || MOCK_MODE) return;
  const now = Date.now();
  const picks = entries
    .filter(({ mint, entry }) => {
      if (trackedMints.has(mint)) return false;
      const seen = spotConsidered.get(mint);
      // Looked at while too new: look again the moment it is old enough.
      const bornAt = entry.analysis.identity.ageMinutes === null ? now : now - entry.analysis.identity.ageMinutes * 60_000;
      const ripeAt = bornAt + SETTLE_HOURS * 3_600_000;
      if (seen && now - seen < 6 * 3_600_000 && !(now >= ripeAt && seen < ripeAt)) return false;
      const mc = entry.analysis.market?.marketCapEur ?? null;
      return mc !== null && mc > 0 && mc <= EARLY_GEM.maxSpotMcapUsd;
    })
    .map(({ mint, entry }) => ({ mint, prelim: earlyFor(entry) }))
    .filter((x) => x.prelim.verdict !== 'REJECT' && (x.prelim.raw ?? 0) >= EARLY_GEM.prelimMinScore)
    .sort((a, b) => Number(settled(b.prelim.ageHours)) - Number(settled(a.prelim.ageHours)) || (b.prelim.raw ?? 0) - (a.prelim.raw ?? 0))
    .slice(0, EARLY_GEM.fullChecksPerSweep);
  for (const p of picks) {
    spotConsidered.set(p.mint, now);
    spotQueue.push(p.mint);
  }
  if (spotConsidered.size > 2000) spotConsidered.clear();
  void drainSpotQueue();
}

async function drainSpotQueue(): Promise<void> {
  if (spotDraining) return;
  spotDraining = true;
  try {
    while (spotQueue.length > 0) {
      const mint = spotQueue.shift() as string;
      await considerSpot(mint).catch((e: unknown) => console.warn('[CRYPTO-KING] spot check failed', e));
    }
  } finally {
    spotDraining = false;
  }
}

async function considerSpot(mint: string): Promise<void> {
  const out = await assessLongHoldFor(mint);
  if (!out) return;
  const e = out.early;
  const ok =
    (e.verdict === 'STRONG' || e.verdict === 'PROMISING') &&
    (e.score ?? 0) >= EARLY_GEM.spotMinScore &&
    out.mcap !== null &&
    out.mcap > 0 &&
    out.mcap <= EARLY_GEM.maxSpotMcapUsd;
  if (!ok) return;
  const added = await enlistGem(mint, out, 'auto');
  if (added) {
    const sym = out.symbol ?? short4(mint);
    chrome.notifications.create(`ck-gem-${mint}-spotted`, {
      type: 'basic',
      iconUrl: ICON_URL,
      title: `🌱 ${sym} survived its first ${SETTLE_HOURS} hours and passes its checks — ${usdK(out.mcap as number)}, score ${e.score}%`,
      message: `${e.strengths[0] ?? 'Strong early signals.'} Now tracking it: you'll be alerted if something breaks. It can still go to zero.`,
    });
  }
}

/** Add a coin to the tracker. Returns false if it's already tracked or full. */
async function enlistGem(mint: string, out: NonNullable<LhOut>, source: 'auto' | 'manual'): Promise<boolean> {
  if (out.mcap === null || out.mcap <= 0) return false;
  return withLock(GEMS_KEY, async () => {
    const store = await loadGems();
    const existing = store.gems.find((g) => g.address === mint);
    if (existing && existing.status === 'ACTIVE') return false;
    const active = store.gems.filter((g) => g.status === 'ACTIVE').length;
    if (source === 'auto' && active >= EARLY_GEM.maxTracked) return false;
    if (existing) store.gems = store.gems.filter((g) => g.address !== mint); // re-track a dropped coin fresh
    const now = Date.now();
    const stage = out.early.stage;
    store.gems.unshift({
      address: mint,
      symbol: out.symbol,
      source,
      spottedAt: now,
      spottedMcap: out.mcap as number,
      bornAt: out.analysis.identity.ageMinutes !== null ? now - out.analysis.identity.ageMinutes * 60_000 : null,
      status: 'ACTIVE',
      dropReason: null,
      stage,
      verdict: stage === 'ROOTED' ? out.result.tier : out.early.verdict,
      score: stage === 'ROOTED' ? out.result.score : out.early.score,
      locks: summarizeLocks(checkLocks(out.analysis), out.analysis),
      past: out.analysis.past ?? null,
      why: whyOf(out),
      lastMcap: out.mcap,
      peakMcap: out.mcap,
      lastCheckedAt: now,
      nextCheckAt: now + EARLY_GEM.recheckMinutes[stage] * 60_000,
      fired: [],
      events: [{ at: now, text: `Spotted at ${usdK(out.mcap as number)} (${source === 'auto' ? 'auto' : 'you added it'}).`, tone: 'info' }],
      snapshots: [snapOf(out)],
    });
    // Bound storage: drop the oldest DROPPED coins past the follow window first.
    const cutoff = now - EARLY_GEM.followDroppedDays * 86_400_000;
    store.gems = store.gems.filter((g) => g.status === 'ACTIVE' || g.spottedAt > cutoff).slice(0, EARLY_GEM.maxTracked * 3);
    await saveGems(store);
    return true;
  });
}

async function trackGemManually(address: string): Promise<GemsResponse> {
  const out = await assessLongHoldFor(address);
  if (!out) return { ok: false, error: 'Could not scan this coin — try again.' };
  if (out.mcap === null || out.mcap <= 0) return { ok: false, error: 'No market cap yet — cannot measure your multiple.' };
  await enlistGem(address, out, 'manual');
  return getGems();
}

async function untrackGem(address: string): Promise<GemsResponse> {
  await withLock(GEMS_KEY, async () => {
    const store = await loadGems();
    store.gems = store.gems.filter((g) => g.address !== address);
    await saveGems(store);
  });
  return getGems();
}

/* Re-checking ──────────────────────────────────────────────────────────── */

let gemTick: Promise<void> | null = null;
function runGemTick(): Promise<void> {
  if (gemTick) return gemTick;
  gemTick = doGemTick()
    .catch((e: unknown) => console.warn('[CRYPTO-KING] gem tick failed', e))
    .finally(() => {
      gemTick = null;
    });
  return gemTick;
}

async function doGemTick(): Promise<void> {
  if (!EARLY_GEM.enabled || MOCK_MODE) return;
  const now = Date.now();
  const { gems } = await loadGems();
  const due = gems
    // Checked by an older version: its liquidity and price history are not known yet.
    .filter((g) => g.nextCheckAt <= now || (g.status === 'ACTIVE' && g.locks?.pool === undefined && now - g.lastCheckedAt > LOCK_RETRY_MS))
    .filter((g) => g.status === 'ACTIVE' || now - g.spottedAt < EARLY_GEM.followDroppedDays * 86_400_000)
    .sort((a, b) => a.nextCheckAt - b.nextCheckAt)
    .slice(0, EARLY_GEM.checksPerTick);

  // Network OUTSIDE the lock; results merged into a fresh read inside it.
  const droppedNow = await measureNow(due.filter((g) => g.status === 'DROPPED').map((g) => g.address));
  const updates = new Map<string, (g: TrackedGem) => void>();
  const notes: Array<{ id: string; title: string; message: string }> = [];
  for (const g of due) {
    if (g.status === 'DROPPED') {
      const m = droppedNow.get(g.address);
      const snap: GemSnapshot | null = m ? { at: Date.now(), mcap: m.mcap, holders: m.holders, liquidity: m.liquidity, score: null, dead: m.dead } : null;
      updates.set(g.address, (cur) => {
        if (snap) pushSnap(cur, snap);
        cur.nextCheckAt = Date.now() + EARLY_GEM.recheckMinutes.DROPPED * 60_000;
      });
      continue;
    }
    const out = await assessLongHoldFor(g.address, /*fresh*/ true);
    if (!out) {
      updates.set(g.address, (cur) => {
        cur.nextCheckAt = Date.now() + 15 * 60_000; // transient failure: retry soon, never alert
      });
      continue;
    }
    updates.set(g.address, (cur) => applyCheck(cur, out, notes));
  }
  if (updates.size === 0) return;

  await withLock(GEMS_KEY, async () => {
    const store = await loadGems();
    for (const cur of store.gems) updates.get(cur.address)?.(cur);
    await saveGems(store);
  });
  for (const n of notes) chrome.notifications.create(n.id, { type: 'basic', iconUrl: ICON_URL, title: n.title, message: n.message, priority: 2 });
}

/** Fold one fresh assessment into a tracked coin: snapshot, stage, alerts. */
function applyCheck(g: TrackedGem, out: NonNullable<LhOut>, notes: Array<{ id: string; title: string; message: string }>): void {
  const now = Date.now();
  const sym = g.symbol ?? short4(g.address);
  const fire = (kind: string, tone: 'good' | 'bad' | 'info', text: string, alertTitle?: string) => {
    if (g.fired.includes(kind)) return;
    g.fired.push(kind);
    g.events.unshift({ at: now, text, tone });
    if (alertTitle) notes.push({ id: `ck-gem-${g.address}-${kind}`, title: alertTitle, message: `${text} Click to open.` });
  };

  pushSnap(g, snapOf(out));
  const e = out.early;
  g.stage = e.stage;
  g.verdict = e.stage === 'ROOTED' ? out.result.tier : e.verdict;
  g.score = e.stage === 'ROOTED' ? out.result.score : e.score;
  g.locks = summarizeLocks(checkLocks(out.analysis), out.analysis);
  g.past = out.analysis.past ?? g.past ?? null;
  g.why = whyOf(out);
  g.lastMcap = out.mcap;
  if (out.mcap !== null) g.peakMcap = Math.max(g.peakMcap ?? 0, out.mcap);
  g.lastCheckedAt = now;
  const mult = out.mcap !== null ? out.mcap / g.spottedMcap : null;

  // Thesis broken → drop (and keep following the price for the report).
  const dead = assessLiveState(out.analysis.market).state === 'DEAD';
  if (e.hardBreak || dead) {
    const why = e.disqualifiers.find((d) => !/^Dumping right now/.test(d)) ?? e.disqualifiers[0] ?? 'market collapsed';
    g.status = 'DROPPED';
    g.dropReason = why;
    fire('dropped', 'bad', `Thesis broken — ${why}`, `✂ ${sym}: thesis broken — consider exiting`);
    g.nextCheckAt = now + EARLY_GEM.recheckMinutes.DROPPED * 60_000;
    trimGem(g);
    return;
  }

  // Milestones.
  if (out.analysis.launch?.bondingCurveComplete === true) {
    fire('graduated', 'good', `🎓 Graduated off the bonding curve at ${usdK(out.mcap ?? 0)}.`, `🎓 ${sym} graduated`);
  }
  if (e.ageHours !== null && e.ageHours >= 24) fire('day1', 'good', `Survived day 1${e.ageHours !== null && g.past && out.mcap !== null ? `, ${Math.round((1 - Math.min(1, out.mcap / g.past.highMcap)) * 100)}% below its high` : ''}.`);
  if (e.stage === 'ROOTED' && (out.result.tier === 'CANDIDATE' || out.result.tier === 'WATCH')) {
    fire('rooted', 'good', `🌳 Rooted — passed the long-hold screen at day 3 (Staying Power ${out.result.score}%).`, `🌳 ${sym} is rooted — long-hold screen passed`);
  }
  if (mult !== null) {
    for (const m of EARLY_GEM.multipleMilestones) {
      if (mult >= m) {
        fire(`x${m}`, 'good', `🚀 ${m}× since spotted (${usdK(g.spottedMcap)} → ${usdK(out.mcap ?? 0)}).`, `🚀 ${sym} is ${m}× since you spotted it`);
      }
    }
  }
  const firstHolders = g.snapshots.find((s) => s.holders !== null)?.holders ?? null;
  if (firstHolders && out.holderCount !== null && out.holderCount >= firstHolders * 2) {
    fire('holders2x', 'good', `👥 Holders doubled since spotted (${firstHolders} → ${out.holderCount}).`);
  }

  // Warnings that DON'T end the thesis on their own (long holds see dips).
  const dayKey = new Date(now).toISOString().slice(0, 10);
  const dumping = e.disqualifiers.find((d) => /^Dumping right now/.test(d));
  if (dumping) fire(`dump-${dayKey}`, 'bad', `📉 ${dumping}`, `📉 ${sym} is dumping right now`);
  const peakHolders = Math.max(0, ...g.snapshots.map((s) => s.holders ?? 0));
  if (peakHolders > 0 && out.holderCount !== null && out.holderCount < peakHolders * 0.85) {
    fire('holders-leaving', 'bad', `👋 Holders down ${Math.round((1 - out.holderCount / peakHolders) * 100)}% from their peak — the community is thinning.`, `👋 ${sym}: holders are leaving`);
  }
  if (g.peakMcap && out.mcap !== null && out.mcap < g.peakMcap * 0.4) {
    fire('drawdown60', 'bad', `Down ${Math.round((1 - out.mcap / g.peakMcap) * 100)}% from its peak since you spotted it.`, `⚠ ${sym} is down 60%+ from its peak`);
  }

  g.nextCheckAt = now + Math.min(EARLY_GEM.recheckMinutes[e.stage] * 60_000, isUnsure(g.locks) ? LOCK_RETRY_MS : Infinity);
  trimGem(g);
}

function snapOf(out: NonNullable<LhOut>): GemSnapshot {
  return {
    at: Date.now(),
    mcap: out.mcap,
    holders: out.holderCount,
    liquidity: out.liq,
    score: out.early.stage === 'ROOTED' ? out.result.score : out.early.score,
    dead: assessLiveState(out.analysis.market).state === 'DEAD',
  };
}

function pushSnap(g: TrackedGem, s: GemSnapshot): void {
  g.snapshots.push(s);
  // Thin the middle (keep the first point and the latest 100) so day-1/7/30
  // measurements survive while storage stays bounded.
  if (g.snapshots.length > 400) {
    const head = g.snapshots.slice(0, 1);
    const tail = g.snapshots.slice(-100);
    const mid = g.snapshots.slice(1, -100).filter((_, i) => i % 2 === 0);
    g.snapshots = [...head, ...mid, ...tail];
  }
}

function trimGem(g: TrackedGem): void {
  g.events = g.events.slice(0, 20);
}

const short4 = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
function usdK(v: number): string {
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(0)}k`;
  return `$${v.toFixed(0)}`;
}

chrome.notifications?.onClicked.addListener((id) => {
  if (!id.startsWith('ck-gem-')) return;
  const address = id.slice('ck-gem-'.length).split('-')[0];
  void chrome.tabs.create({ url: `https://gmgn.ai/sol/token/${address}` });
  chrome.notifications.clear(id);
});

/* ── Recent-tokens persistence (dashboard) ────────────────────────────── */

async function loadRecent(): Promise<RecentToken[]> {
  const data = await chrome.storage.local.get(RECENT_KEY);
  const list = data[RECENT_KEY];
  return Array.isArray(list) ? (list as RecentToken[]) : [];
}

async function saveRecent(analysis: TokenAnalysis, risk: RiskResult, quality: QualityResult): Promise<void> {
  const row: RecentToken = {
    address: analysis.identity.address,
    symbol: analysis.identity.symbol,
    name: analysis.identity.name,
    ageMinutes: analysis.identity.ageMinutes,
    marketCapEur: analysis.market?.marketCapEur ?? null,
    liquidityEur: analysis.market?.liquidityEur ?? null,
    priceEur: analysis.market?.priceEur ?? null,
    riskScore: risk.riskScore,
    signal: risk.signal,
    grade: computeKingGrade(analysis, risk, quality).grade,
    label: computeKingGrade(analysis, risk, quality).label,
    insufficientData: risk.insufficientData,
    updatedAt: Date.now(),
  };
  const recent = await loadRecent();
  const rest = recent.filter((r) => r.address !== row.address);
  await chrome.storage.local.set({ [RECENT_KEY]: [row, ...rest].slice(0, RECENT_MAX) });
}
