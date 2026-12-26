/**
 * config.ts — single place to flip modes, adjust endpoints, and tune the risk model.
 *
 * ┌──────────────────────────────────────────────────────────────────────────┐
 * │ QUICK START                                                              │
 * │ 1. Leave MOCK_MODE = true → extension works immediately with fixtures.  │
 * │ 2. To go live: set MOCK_MODE = false. The verified GMGN endpoint paths  │
 * │    (captured from DevTools → Network on gmgn.ai) are already below —    │
 * │    update GMGN.commonParams with the query-string values from YOUR      │
 * │    capture if requests start failing, and (recommended) put a free      │
 * │    Helius API key into SOLANA.rpcUrl.                                   │
 * │ 3. All scoring weights/thresholds are tunable — the scorer reads them   │
 * │    at call time; no other code changes needed.                          │
 * └──────────────────────────────────────────────────────────────────────────┘
 */

import type { Signal } from './lib/types.ts';

/**
 * LIVE by default — real GMGN/pump.fun/Solana-RPC data, no keys or setup needed.
 * Set to true to demo with deterministic fixtures (mock/fixtures.ts) instead.
 */
export const MOCK_MODE = false;

/**
 * true = log every source's raw response + the merged analysis to the SERVICE
 * WORKER console (chrome://extensions → CRYPTO-KING → "service worker"). Turn
 * this on to see exactly what each API returned and pin any value that doesn't
 * match the site — then correct the field mapping in the matching lib/*Client.
 */
export const DEBUG = false;

/** Display currency. Meme markets (pump.fun/GMGN/DexScreener) quote in USD, so
 *  we display native USD to MATCH the sites exactly — no conversion drift. */
export const DISPLAY_CURRENCY = 'USD' as const;

/**
 * Currency multiplier applied to source (USD) values. Kept at 1.0 so displayed
 * numbers equal what you see on the sites. (Field names use an `Eur` suffix for
 * historical reasons but the values are USD.) Change only if you deliberately
 * want a different display currency — it never affects risk scores.
 */
export const EUR_PER_USD = 1;

/* ────────────────────────────── Data sources ────────────────────────────── */

/**
 * GMGN internal endpoints — verified live (2026-07) via DevTools → Network.
 * All same-origin GET under gmgn.ai, all wrapped in a {code, message, data}
 * envelope, all sharing the common query string in `commonParams`.
 * These are UNDOCUMENTED and may change without notice: if a call starts
 * failing, re-capture from DevTools and update the path / params here.
 * Set any entry to '' to disable it — the aggregator degrades gracefully.
 */
export const GMGN = {
  baseUrl: 'https://gmgn.ai',
  endpoints: {
    /** Core security object: renounced_mint, renounced_freeze_account, burn_ratio/burn_status,
     *  top_10_holder_rate, is_honeypot, is_blacklist, buy_tax/sell_tax/average_tax, lock_summary. */
    security: '/api/v1/mutil_window_token_security_launchpad/sol/{address}',
    /** decimals, holder_count, total_supply, circulating_supply, liquidity, creation_timestamp, biggest_pool_address. */
    tokenInfo: '/api/v1/token_info/sol/{address}',
    /** mc, symbol, name, socials (twitter/website/telegram), price_24_change. */
    tokenPreview: '/api/v1/live/token_preview/sol/{address}',
    /** launchpad, fee_authority, is_locked, royalty bps (Token-2022 fee data). */
    feeDistribution: '/api/v1/token_fee_distribution/sol/{address}',
    /** recommend_sell_slippage, has_tax — honeypot / high-slippage signal. */
    recommendSlippage: '/api/v1/recommend_slippage/sol/{address}',
    /** Holder concentration: top_10_holder_rate, top70_sniper_hold_rate, per-wallet maker_token_tags, smart-money counts. */
    topBuyers: '/defi/quotation/v1/tokens/top_buyers/sol/{address}',
  },
  /**
   * Common query string GMGN attaches to every call. Values below are neutral
   * defaults; replace with the ones from your own DevTools capture if GMGN
   * starts rejecting requests (they are tracking params, not auth).
   */
  commonParams: {
    device_id: 'crypto-king-ext',
    client_id: 'gmgn_web',
    from_app: 'gmgn',
    app_ver: '1.0.0',
    tz_name: 'Europe/Berlin',
    tz_offset: '3600',
    app_lang: 'en',
    os: 'web',
  } as Record<string, string>,
  /** Extra headers if GMGN requires them (keep empty unless needed). */
  headers: {} as Record<string, string>,
};

/**
 * Live feed (real-time auto-scanner). Polls the newest launches and risk-scores
 * each so you can spot lower-risk fresh coins fast. Tunables:
 */
export const LIVE_FEED = {
  enabled: true,
  /** Panel refresh / sweep interval. Each sweep pulls the 30 newest launches
   *  (they span about 40 seconds, so none slips through) and re-measures up to
   *  198 watched ones. ~40 requests a minute, split over Jupiter's two free
   *  hosts, which allow about 60 and 30. */
  pollIntervalMs: 5_000,
  /** Drop coins older than this many minutes from the feed (keep it "fresh launches"). */
  maxAgeMinutes: 180,
  /** Feed cache size. */
  maxRows: 120,
  /** Newest launches always listed, however little they have shown yet. */
  newestRows: 60,
  /**
   * Desktop notification when a fresh launch scans at or below notifyMaxScore
   * (with the on-chain authority checks actually completed). Framed as "lower
   * observed risk ≠ safe" — informational, never a buy signal.
   */
  notifyLowRisk: true,
  notifyMaxScore: 39, // CONSIDER / NEUTRAL territory
  /** "Low caps only" feed filter threshold (early-stage hunting ground).
   *  💎 gem-grade coins stay visible even above this cap. */
  lowCapMaxEur: 100_000,
  /**
   * 💎 gem-alert threshold: a feed coin pulses gold when risk ≤ notifyMaxScore
   * AND quality ≥ gemMinQuality. An attention aid for candidates worth YOUR
   * research — emphatically not a buy signal.
   */
  gemMinQuality: 30,
  /**
   * "Hide risky coins" cut-off, expressed in King Grade (higher = better) so the
   * toggle, the ⚠ counter and the % on each row all read the same direction.
   * 40 = the bottom of the MIXED band; WEAK/AVOID are hidden.
   */
  safeMinGrade: 40,
};

/**
 * GeckoTerminal public API — keyless (~30 calls/min). Provides what every other
 * source lacks: DAILY PRICE HISTORY (did the coin survive its crashes?), holder
 * counts, unique buyers/sellers, and lists of established Solana pools for the
 * long-hold radar. See lib/geckoClient.ts.
 */
export const GECKO = {
  enabled: true,
  baseUrl: 'https://api.geckoterminal.com/api/v2',
  /** Daily candles to request per coin (max useful window for the pillars). */
  historyDays: 90,
};

/* ────────────── Real people vs bots (lib/activity.ts) ──────────────────────
 * Calibrated on 75 live young coins, Dec 2026: median volume/liquidity 10×,
 * top tenth 72×; median 19 real buyers a day, bottom tenth 3.
 */
/**
 * A "dev" wallet with this many launches is a launch SERVICE many people
 * share (one had 197,523), not a person. Measured Dec 2026 on 425 launches vs
 * 75 coins with traction: such wallets made 11% of launches but 17% of the
 * coins that got somewhere — so they say nothing bad about a coin. Wallets
 * with 5–999 launches did the opposite (42% of launches, 22% of traction).
 */
export const LAUNCH_SERVICE_MIN = 1000;

export const ACTIVITY = {
  churnVolLiq: 20,
  extremeVolLiq: 150,
  fakeMaxPeople: 4,
  realMinPeople: 15,
};

/* ────────────── Launch nursery ─────────────────────────────────────────────
 * Every new launch is watched and re-measured as it ages (lib/nursery.ts).
 */
/** Traction lists that surface coins only minutes or hours old. */
export const EARLY_LISTS = ['toptrending/1h', 'toporganicscore/1h', 'toptraded/1h', 'toptrending/5m', 'toptrending/6h', 'toporganicscore/6h'] as const;

export const NURSERY = {
  /** Read one traction list every N sweeps (N × 5 s) so coins launched before
   *  the browser opened, or while it slept, are caught up on. */
  catchUpEverySweeps: 6,
  /** …and one on each of the first sweeps after a start. */
  catchUpAtStart: 6,
  /** Measurements kept per coin, at least this far apart. */
  historyMax: 24,
  historyEveryMinutes: 3,
  /** Coins with this many holders are re-measured twice as often. */
  hotHolders: 60,
  /** A full day: past the 12 hours a coin must survive before it can pass. */
  maxAgeMinutes: 1440,
  maxSize: 2000,
  /** Re-measured per sweep (99 per request). */
  recheckPerSweep: 198,
  /** [age below (min), re-measure every (min)] */
  schedule: [
    [2, 0.4],
    [6, 1],
    [30, 3],
    [120, 6],
    [100_000, 12],
  ] as ReadonlyArray<readonly [number, number]>,
  /** [measured at age ≥ (min), needs at least this many holders] */
  minHolders: [
    [4, 8],
    [12, 20],
    [40, 40],
    [120, 80],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Dropped once below this share of its own peak market cap. */
  minPeakShare: 0.2,
};

/* ────────────── Risk plan (position sizing) ────────────────────────────────
 * The user enters a bankroll in the popup; every coin card then shows the MOST
 * that coin can justify (lib/sizing.ts). A ceiling for risk control, never a
 * suggestion to buy.
 */
export const SIZING = {
  /** % of bankroll risked per pick when the user hasn't chosen one. */
  defaultRiskPct: 2,
  minRiskPct: 0.25,
  maxRiskPct: 5, // the tool refuses to plan more than this per coin
  /** Less evidence → smaller size. */
  stageFactor: { launch: 0.5, young: 1, rooted: 1.5, reject: 0 },
} as const;

/* ────────────── 🌱 Early gems: spot at launch, follow while you hold ───────
 * The entry point for a long hold is EARLY — low market cap, first hours. At
 * that stage there is little evidence, and ~80% of launches die within 48h;
 * even launches with all three socials graduate only ~1.9% of the time. So the
 * tracker's job is (1) surface the few launches with the strongest early
 * evidence while the cap is still low, (2) keep re-checking each one while you
 * hold — milestone alerts AND "the thesis just broke" alerts — and (3) report
 * honestly what buying every pick at first sight would have returned.
 */
export const EARLY_GEM = {
  enabled: true,
  /** Only coins at or below this market cap are spotted — "early" means early. */
  maxSpotMcapUsd: 300_000,
  /** Lite (feed) score needed before spending a full background check. */
  prelimMinScore: 40,
  /** Full-scan score needed to be added to the tracker. */
  spotMinScore: 55,
  /** Verdict cut-offs. */
  strongScore: 65,
  promisingScore: 45,
  /** Full checks of new launches per feed sweep (run in the background). */
  fullChecksPerSweep: 1,
  /** Max coins followed at once (oldest dropped ones fall off first). */
  maxTracked: 40,
  /** Re-check cadence by stage (minutes). */
  recheckMinutes: { SEED: 5, SPROUT: 20, ROOTED: 60, DROPPED: 360 },
  /** Coins re-checked per tick (keeps the shared RPC budget sane). */
  checksPerTick: 6,
  /** Disqualifiers at launch. */
  /** Below this many holders, how the supply is spread says nothing yet. */
  /** Nothing passes before this age: bots buy the first seconds of everything,
   *  and scores were only ever tested from 3 minutes on. */
  minAgeToPassMinutes: 2.5,
  /** Graduated faster than this = bought up by bots or insiders. */
  instantGraduationMinutes: 2,
  /** Our own measurements must span this long before they count as a trend. */
  minTrendMinutes: 9,
  /** Lost this share of its holders on day one = people are getting out. */
  maxHolderLossPct: 15,
  /** Down this much in 24h can still pass, but never as STRONG. */
  fallingPct: 30,
  /** A coin whose creator opened the pool themselves can't pass this young
   *  unless its liquidity is PROVEN locked: of 49 such launches with 40+
   *  holders at 3 minutes, 26 were drained by minute 10 (launchpads: 3 of 35). */
  ownPoolRiskHours: 24,
  minHoldersForSpread: 25,
  maxInsiderPct: 20, // supply held by wallets RugCheck's funding graph flags as insiders
  maxDevPct: 5,
  maxLargestWalletPct: 8,
  maxTop10Pct: 38,
  /** Holder growth benchmarks (new holders per hour) from early-winner data. */
  strongHoldersPerHour: 50,
  okHoldersPerHour: 15,
  /** Multiples since first sight that trigger a milestone alert. */
  multipleMilestones: [2, 5, 10, 25, 100],
  /** "If you'd bought every pick at first sight" horizons (days). */
  reportHorizonsDays: [1, 7, 30],
  /** Keep following DROPPED coins (price only) this long, so the report
   *  includes the losers too — otherwise it would be survivorship bias. */
  followDroppedDays: 31,
} as const;

/* ────────────── 🏔 Long-hold radar ("staying power") ─────────────────────
 * Research-based screen for coins that might be HELD for weeks/months, the way
 * early PEPE/BONK/WIF holders did — as opposed to the live feed's minutes-old
 * launches. Grounded in what the data says (sources in README):
 *   - 68.7% of pump.fun coins die on launch day, 80% within 48h, 4.55% last
 *     90+ days → age past the rug window is the strongest single filter.
 *   - Telegram presence: 8.9× graduation rate; all three socials: 17.4×.
 *   - 82.6% of 100%+ gainers showed ARTIFICIAL growth (wash trading, LP price
 *     inflation) → fast pumps are suspect; real unique buyers matter.
 *   - Whale dominance + persistent extreme volatility = measurable fragility.
 *   - Survivors (BONK: −96% then recovered) are defined by recovery and higher
 *     lows, not by never crashing.
 * Score = "Staying Power" 0–100%, higher = better. NEVER a profit prediction.
 */
export const LONG_HOLD = {
  enabled: true,
  /** Younger than this = inside the rug/abandon window — can't judge durability. */
  minAgeDays: 3,
  /** Above this market cap the coin is already "discovered" — tier LATE. */
  lateMcapUsd: 250_000_000,
  /** "Still early" strength shown below this cap. */
  earlyMcapUsd: 10_000_000,
  /** Score thresholds for tiers. */
  candidateScore: 70,
  watchScore: 50,
  /** Hard disqualifiers (any one → NOT A HOLD). */
  maxLargestWalletPct: 8,
  maxDevPct: 5,
  maxTop10Pct: 38,
  /** Close below this share of the all-time high WITH lower lows = death spiral. */
  deathSpiralAthShare: 0.1,
  /** Radar sweep: how often, and how many candidates get a full deep check
   *  (full scan + price history + holders) per sweep. Everything else gets a
   *  cheap quick screen (DexScreener, 30 coins per request). */
  radarEveryMinutes: 1, // CONSTANT: a tick every minute, panel open or not
  radarDeepChecksPerSweep: 10, // stops earlier when the minute is nearly used up
  radarBudgetMs: 40_000,
  /** Radar = YOUNG survivors at LOW caps: old/big coins already did their run.
   *  1 day = past the first-48h kill zone's worst; coins < 3 days are judged
   *  by early conviction, 3+ days by the long-hold screen. */
  radarMinAgeDays: 0.5, // 12 hours: younger coins nearly all die (lib/youth.ts)
  /** Watched coins re-screened per tick (99 per request). */
  radarScreenPerTick: 400,
  radarMaxAgeDays: 21,
  /** Low on purpose: early gems sit at $12–30k with ~$5k in the pool. (💎 still
   *  needs $7.5k; below it a sale moves the price too much.) */
  radarMinLiquidityUsd: 5_000,
  radarMinMcapUsd: 12_000,
  radarMaxMcapUsd: 5_000_000,
  /** Keep this many coins in the radar list (deep-checked + quick-screened). */
  radarMaxRows: 80,
  /** Launches the live feed has seen are remembered (newest N) and revisited
   *  once they're old enough — the best source of young survivors. */
  seenLaunchesMax: 4000,
  /** Re-assess a radar coin after this long. */
  reassessHours: 6,
  /** Outcome checks for the long-hold report card. */
  ledgerCheckDays: [7, 30],
} as const;

/**
 * Jupiter quote API — keyless, read-only. Used ONLY to request a sell QUOTE
 * (never a swap: no wallet, no signing) so the "can I actually exit?" check
 * works on every site, not just gmgn.ai. See lib/jupiterClient.ts.
 */
export const JUPITER = {
  enabled: true,
  /** Hosts tried in order. lite-api is the keyless host Jupiter is retiring;
   *  api.jup.ag is its keyless successor (slower limit). Both verified live. */
  bases: ['https://lite-api.jup.ag', 'https://api.jup.ag'],
  /** Wide tolerance: we want the route and its price impact, not a tight fill. */
  slippageBps: 5000,
};

/**
 * DexScreener — keyless, CORS-friendly public API. Used as a FALLBACK source of
 * fresh Solana token addresses for the Live feed, and to resolve DEXTools pair
 * addresses → base token mints for inline badges.
 */
export const DEXSCREENER = {
  enabled: true,
  /** Recently-updated token profiles across chains; we filter chainId === 'solana'. */
  latestProfilesUrl: 'https://api.dexscreener.com/token-profiles/latest/v1',
  /** Paid boosts (latest + most boosted). A team paying for promotion is still
   *  active — a radar SOURCE only, never a score input (boosts can be bought). */
  boostsUrls: ['https://api.dexscreener.com/token-boosts/latest/v1', 'https://api.dexscreener.com/token-boosts/top/v1'],
  /** Pair lookup — up to ~30 comma-joined pair addresses per call. */
  pairsUrl: 'https://api.dexscreener.com/latest/dex/pairs/solana/{pairs}',
};

/**
 * Inline badges: inject a small risk chip next to every Solana token link on
 * the page itself (gmgn lists, pump.fun boards, dextools pair tables), scanned
 * automatically as rows appear — see it in place while browsing.
 */
export const INLINE_BADGES = {
  enabled: true,
  /** Max distinct mints badged per page (protects the RPC budget). */
  maxPerPage: 120,
  /** Parallel lite scans for inline badges (per tab; per-host rate limits still apply). */
  scanConcurrency: 4,
};

export const SOLANA = {
  /**
   * Your own RPC endpoint, if you have one ('' = none). There is no working
   * default: the free public endpoint answers browser extensions with 403.
   * RugCheck's report covers the same on-chain checks without a key; a free
   * Helius key (paste it in the popup) adds a direct, faster second opinion.
   */
  rpcUrl: '',
  /** DAS (getAsset) is only available on Helius-style RPCs. Auto-detected from the URL. */
  get supportsDas(): boolean {
    return this.rpcUrl.includes('helius');
  },
  /**
   * Belt-and-braces only. Pools are recognised STRUCTURALLY (any token-account
   * owner that is itself owned by a program rather than the System Program —
   * see lib/holderMath.ts), which covers PumpSwap, Meteora, Orca and bonding
   * curves that no static list can enumerate. These entries just guarantee
   * the two big Raydium authorities are excluded even if that lookup fails.
   */
  knownPoolAuthorities: [
    '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1', // Raydium AMM v4 authority
    'GpMZbSM2GgvTKHJirzeGfMFoaZ8UR2X7F4v8vHTvxFbL', // Raydium CPMM vault authority
  ],
  burnAddresses: [
    '1nc1nerator11111111111111111111111111111111', // Solana incinerator
    '11111111111111111111111111111111', // system program (used as burn dest by some tools)
  ],
};

/**
 * Smart-money wallets YOU track (KOLs, proven snipers…). Full scans compute
 * what % of supply the top holders owned by these wallets control, feeding the
 * quality score. Edit freely — addresses only, base58.
 */
export const SMART_MONEY_WALLETS: string[] = [];

/**
 * Narrative keyword table — matched against token name/symbol, shown as an
 * INFORMATIONAL tag only (e.g. "Narrative: AI"). Deliberately worth ZERO
 * points: naming a coin after a trend is free, and copycat scammers do exactly
 * that. Edit the lists to track what's currently running.
 */
export const TRENDING_NARRATIVES: Record<string, string[]> = {
  AI: ['ai', 'gpt', 'agent', 'neural', 'grok'],
  Dog: ['dog', 'doge', 'shib', 'inu', 'wif', 'pup'],
  Cat: ['cat', 'kitty', 'meow'],
  Political: ['trump', 'maga', 'biden', 'election', 'president'],
  Celebrity: ['elon', 'musk', 'kanye', 'drake'],
  Frog: ['pepe', 'frog', 'toad'],
};

export const RUGCHECK = {
  /** ON: the keyless summary is the only source of LP lock status off gmgn.ai
   *  (see lib/lpStatus.ts). Full scans only — never the lite feed sweep. */
  enabled: true,
  /** Public, keyless FULL report: top holders (+insider flags), known AMM
   *  accounts, LP lock, authorities, metadata mutability, "rugged" verdict —
   *  the second source for everything the free RPC refuses to serve. */
  endpoint: 'https://api.rugcheck.xyz/v1/tokens/{address}/report',
};

/* ─────────────────────────── Networking behavior ─────────────────────────── */

/**
 * Minimum ms between calls to the same host. gmgn.ai gets a tighter interval
 * because a single analysis fans out to up to 6 same-origin endpoints.
 */
export const RATE_LIMITS_MS: Record<string, number> = {
  default: 1100,
  'gmgn.ai': 400,
  /** Jupiter keyless: ~60/min on lite-api, ~30/min on api.jup.ag. */
  'lite-api.jup.ag': 1050,
  'api.jup.ag': 2100,
  /** DexScreener publishes 300 req/min for its token/pair endpoints (=200ms);
   *  250ms stays under it. It drives the rug/dump checks, so it must not crawl
   *  at the 1.1s default. */
  'api.dexscreener.com': 250,
  /** GeckoTerminal says 30 calls/min, but in practice refuses after about a dozen
   *  quick ones and at 4.5s and 6s too (measured 26 December 2026). At 10s it
   *  always answered. */
  'api.geckoterminal.com': 10_000,
};
/** Per-request timeout. */
export const FETCH_TIMEOUT_MS = 10_000;
/** Cache a finished analysis this long before re-fetching. */
export const CACHE_TTL_MS = 5 * 60_000;
/** Max rows kept in the dashboard's "recently analyzed" table. */
export const RECENT_MAX = 100;

/* ───────────────────────────── Scoring model ─────────────────────────────
 * Additive points, clamped 0–100. Every triggered factor pushes a
 * human-readable reason. Mitigations are negative and capped (MITIGATION_CAP).
 */

export const WEIGHTS = {
  // Token structure (high weight — the actual Solana rug surface)
  mintAuthorityActive: 25,
  freezeAuthorityActive: 20,
  transferFeeHigh: 10, // fee > LIMITS.transferFeeHighBps
  transferFeeVeryHigh: 15, // fee > LIMITS.transferFeeVeryHighBps (replaces, not additive)
  feeAuthorityActive: 15,
  metadataMutable: 5,
  lpNotSecured: 20, // LP neither burned nor locked
  sellSimulationFailed: 30, // sell fails / honeypot flag / slippage > LIMITS.sellSlippageMaxPct

  // Live state — the rug already happened / is happening (lib/liveState.ts)
  alreadyDead: 60, // liquidity pulled or price collapsed: do not enter
  activelyDumping: 30, // falling hard / sells dominating right now

  // Token-2022 trap extensions — the current generation of rug tricks
  permanentDelegate: 30, // delegate can SEIZE tokens from any holder wallet
  nonTransferable: 30, // soulbound — you cannot sell at all
  defaultAccountFrozen: 25, // new holder accounts start frozen
  transferHook: 20, // transfers run dev code that can block sells

  // Holder concentration (medium-high)
  top10Concentrated: 15, // top 10 > LIMITS.top10Pct (LP/burn excluded)
  singleWalletDominant: 10, // one non-LP wallet > LIMITS.singleWalletPct
  top5EffectiveConcentration: 15, // top 5 > LIMITS.top5Pct despite ≥ LIMITS.top5MinHolders holders
  bundledLaunch: 15, // bundled/sniped supply > LIMITS.bundledPct

  // Liquidity & market cap (medium)
  thinLiquidityVsMcap: 10, // liq < LIMITS.thinLiquidityEur while mcap > LIMITS.thinLiqMcapEur
  microMcapUnlockedLp: 15, // mcap < LIMITS.microMcapEur AND LP not secured
  mcapSpikeNoOrganicVolume: 10,

  // Launch-platform reality (applies when the launchpad is identified)
  platformBanned: 30, // banned/flagged on its own launch platform
  bondingCurveActive: 10, // still on the bonding curve — ultra-early, pre-AMM
  brandNewLaunch: 10, // launchpad coin younger than LIMITS.youngAgeMinutes — peak failure window
  // Early-stage concentration: for coins STILL ON THE CURVE, whale thresholds
  // are much lower — a wallet holding 5%+ of total supply minutes after launch
  // is the dev/snipers, and they can dump at any second.
  earlyWhaleWallet: 15, // one non-curve wallet ≥ LIMITS.earlyWhalePct this early
  earlyTopConcentration: 10, // top-10 non-curve wallets ≥ LIMITS.earlyTop10Pct this early

  // Age & behavior (medium)
  youngTokenAbnormalVolume: 10, // age < LIMITS.youngAgeMinutes with abnormal volume
  mayhemActive: 25, // platform bot holds half the supply and moves the price
  flaggedSuspicious: 40, // Jupiter's own suspicious-token flag
  repeatLauncher: 5, // a few earlier coins, none graduated
  serialDeployer: 15, // creator launched many coins, most dead (see LIMITS.serial*)
  devHoldingsHigh: 10, // creator wallet holds ≥ LIMITS.devHoldsPct of supply — can dump on you
  deployerLinkedSelling: 15,
  deployerPriorRugs: 20, // deployer wallet linked to ≥1 prior rug
  deployerFundedByRugger: 15, // deployer funded from a known rugger wallet
  noSocials: 10,
  unverifiedSocials: 5,
  volumeSpikeFlatPrice: 10,
  manySmallBuysOneHugeSell: 10,
  smartMoneyExiting: 10,

  // Mitigating signals (negative; total capped at -MITIGATION_CAP)
  smartMoneyAccumulatingStrong: -10, // ≥ LIMITS.smartMoneyStrongWallets wallets
  smartMoneyAccumulatingLight: -5,
  verifiedSocials: -5,
} as const;

export const LIMITS = {
  transferFeeHighBps: 1000, // 10%
  transferFeeVeryHighBps: 2000, // 20%
  sellSlippageMaxPct: 40,
  top10Pct: 60,
  singleWalletPct: 30,
  top5Pct: 80,
  top5MinHolders: 500, // "looks distributed but is effectively concentrated"
  bundledPct: 20,
  thinLiquidityEur: 50_000,
  thinLiqMcapEur: 1_500_000,
  microMcapEur: 50_000,
  youngAgeMinutes: 30,
  smartMoneyStrongWallets: 3,
  serialMinLaunches: 20, // serial-deployer factor needs at least this many prior coins…
  serialDeadRatio: 0.9, // …with at least this share dead/abandoned
  earlyWhalePct: 5, // % of TOTAL supply in one non-curve wallet while still on the curve
  earlyTop10Pct: 32, // % of TOTAL supply in top-10 non-curve wallets while on the curve
  devHoldsPct: 5, // creator holdings at/above this % → devHoldingsHigh risk
} as const;

/* ─────────────────────── 👁 Watchlist (rug alerts) ────────────────────────
 * Coins you're holding get re-scanned on a timer; you're alerted the moment
 * rug conditions DEVELOP (post-entry protection — the pre-buy scan can't see
 * a dev who dumps tomorrow). All thresholds tunable.
 */
export const WATCHLIST = {
  maxCoins: 10, // full re-scans are RPC-heavy; keep the list focused
  pollMinutes: 5,
  alerts: {
    liquidityDropPct: 50, // liquidity fell ≥ this % from your baseline
    marketCapDropPct: 60, // mcap fell ≥ this % from your baseline
    devSoldPointsDrop: 2, // dev holdings fell ≥ this many percentage points
    gradeDrop: 20, // King Grade fell ≥ this many points
  },
} as const;

/* ─────────────────────── Quality/momentum model ───────────────────────────
 * The positive axis: additive points for OBSERVABLE good signals, clamp 0–100.
 * Explicitly NOT a profit prediction — meme coins with perfect signals still
 * go to zero. Used to rank candidates worth researching (🏆 sort in the feed).
 */

export const QUALITY_WEIGHTS = {
  smartMoneyStrong: 20, // ≥ LIMITS.smartMoneyStrongWallets smart wallets accumulating
  smartMoneyLight: 10,
  verifiedSocials: 10,
  fullSocialPresence: 5, // website + twitter + telegram all present
  lpBurned: 15,
  lpLocked: 10,
  authoritiesRevoked: 10, // BOTH mint and freeze authority revoked
  healthyDistribution: 10, // top-10 holders ≤ QUALITY_LIMITS.healthyTop10Pct
  holderBaseLarge: 10, // ≥ QUALITY_LIMITS.largeHolderCount holders
  holderBase: 5, // ≥ QUALITY_LIMITS.minHolderCount holders
  liquidityDepth: 10, // liq ≥ minLiquidityEur AND liq/mcap ≥ minLiqMcapRatio
  realBuyers: 10, // ≥ QUALITY_LIMITS.minRealBuyers people (bots excluded) bought in 24h
  realBuyersMany: 5, // …and three times that
  graduated: 10, // bonding curve completed — survived the launchpad
  survived7d: 10,
  survived24h: 5,
  curveTraction: 10, // still on the curve but real buyers pushed mcap ≥ curveTractionMinEur
  smartWalletStrong: 20, // YOUR tracked wallets hold ≥ smartWalletStrongPct of supply
  smartWalletLight: 10, // …or ≥ smartWalletLightPct
  provenDeployer: 10, // creator's prior launches mostly graduated (track record)
} as const;

export const QUALITY_LIMITS = {
  healthyTop10Pct: 30,
  minHolderCount: 500,
  largeHolderCount: 3000,
  minLiquidityEur: 15_000,
  minLiqMcapRatio: 0.08,
  minRealBuyers: 15,
  smartWalletStrongPct: 15,
  smartWalletLightPct: 5,
  minGraduationRate: 0.5, // provenDeployer needs ≥ this share of prior launches graduated…
  minLaunchesForProven: 2, // …across at least this many prior launches
} as const;

/* ─────────────────────── 💎 gem background check ──────────────────────────
 * A coin only earns the gold gem highlight after a FULL background check
 * passes every gate below. Rationale: the gem must never point at a coin
 * whose dev can still nuke it in one transaction.
 */
/* ────────────── Outcome ledger (does the scanner actually work?) ──────────
 * Every grade is a prediction. The ledger re-checks graded coins later and
 * reports the real hit rate per grade band, so accuracy is measured, not argued.
 */
export const OUTCOME_LEDGER = {
  enabled: true,
  /** Re-check a graded coin after this many hours. */
  recheckAfterHours: 24,
  /** Max predictions kept (rolling). */
  maxEntries: 400,
  /** mcap ratio ≤ this vs baseline = rugged. */
  ruggedRatio: 0.25,
  /** ≤ this = faded. */
  fadedRatio: 0.7,
  /** ≥ this = winner. */
  winnerRatio: 2,
} as const;

/* ─────────────────── Exit reality (position sizing) ───────────────────────
 * "Can I actually get out?" — your own sell moves the price in a thin pool.
 * Set referencePositionUsd to the size you typically buy; the card will tell
 * you what exiting that size actually costs.
 */
export const EXIT_REALITY = {
  /** Your typical position size (USD) — the card reports its real exit cost. */
  referencePositionUsd: 100,
  /** "Gentle" exit: price impact you'd barely notice. */
  gentleImpactPct: 2,
  /** Most you'd tolerate losing to slippage on the way out. */
  toleratedImpactPct: 5,
  /** If even a gentle exit is under this, the pool is unusably thin. */
  dangerouslyThinUsd: 50,
} as const;

/* ──────────────── Live state: already-rugged / dumping detection ──────────
 * Thresholds for lib/liveState.ts. These answer "what is happening NOW",
 * separate from the structural audit. Tuned to catch corpses and active exits.
 */
export const LIVE_STATE = {
  /** Liquidity below this (USD) on a listed coin = effectively pulled. */
  deadLiquidityUsd: 1_500,
  /** Price change ≤ this % (6h or 24h) = the collapse already happened. */
  deadDropPct: -70,
  /** Price change ≤ this % (1h or 6h) = actively dumping. */
  dumpingDropPct: -30,
  /** Price change ≤ this % in 5 minutes: the hourly figure can still look fine. */
  dumpingDrop5mPct: -30,
  /** Sells > buys × this (1h) = holders exiting. */
  sellDominanceRatio: 1.8,
  /** Minimum 1h transactions before buy/sell flow is meaningful. */
  minTxnsForFlow: 15,
} as const;

/* ───────────────────────── King Grade (0–100%) ────────────────────────────
 * One strict percentage per coin: 100% = passed every audit we can run,
 * 0% = confirmed danger. Composite of safety (inverted risk), quality and
 * AUDIT COVERAGE — unknowns actively hurt the grade, so a coin cannot score
 * high on a shallow scan; it must prove itself on a full background check.
 * Hard caps below keep it strict. Still not a profit prediction.
 */
export const KING_GRADE = {
  safetyWeight: 0.5, // (100 - riskScore) share
  qualityWeight: 0.3, // qualityScore share
  coverageWeight: 0.2, // % of the 10 audit checks actually verified
  caps: {
    confirmedTrap: 10, // active mint/freeze auth, trap extension, honeypot, deployer-held LP
    highRisk: 15, // riskScore ≥ 60
    rejected: 30, // under 3 days old and rejected by the early check
    onBondingCurve: 40, // dev/insiders can dump any second
    partialData: 50, // holders or LP not verified yet
    noGemPass: 79, // 80%+ is reserved for coins that passed the full background check
  },
} as const;

/** Grade buckets for display. */
export const GRADE_META: Array<{
  min: number;
  label: string;
  color: string;
  textColor: string;
  /** One line, written in the SAME direction as the grade: higher = better. */
  blurb: string;
}> = [
  {
    min: 80,
    label: 'GEM GRADE',
    color: '#d4a017',
    textColor: '#1b1b18',
    blurb: 'Passed every check we can run — still speculative, never "safe".',
  },
  {
    min: 60,
    label: 'STRONG',
    color: '#46a758',
    textColor: '#ffffff',
    blurb: 'Most checks passed — read the remaining flags before anything.',
  },
  {
    min: 40,
    label: 'MIXED',
    color: '#ffb224',
    textColor: '#1b1b18',
    blurb: 'Real flags or unverified checks — not an opportunity signal.',
  },
  {
    min: 20,
    label: 'WEAK',
    color: '#f76b15',
    textColor: '#ffffff',
    blurb: 'Serious problems found — the odds are against you here.',
  },
  {
    min: 0,
    label: 'AVOID',
    color: '#e5484d',
    textColor: '#ffffff',
    blurb: 'Severe red flags — this looks like a scam/rug setup.',
  },
];

export const GEM_CRITERIA = {
  /** Must be OFF the bonding curve (graduated) — on-curve devs can dump any second. */
  requireGraduated: true,
  /** LP must be burned or locked. */
  requireLpSecured: true,
  /** No single non-LP wallet may hold more than this % of supply. */
  maxLargestWalletPct: 10,
  /** A clean audit isn't enough: people have to actually want it. */
  minHolders: 250,
  minRealBuyers24h: 10,
  minLiquidityUsd: 7_500,
  /** Risk score must be at or below LIVE_FEED.notifyMaxScore, quality at or above LIVE_FEED.gemMinQuality. */
} as const;

/** Total mitigation is capped at this many points (applied as a floor of -15). */
export const MITIGATION_CAP = 15;

/** Score → signal thresholds (inclusive lower bounds, checked top-down). */
export const SIGNAL_THRESHOLDS: Array<{ min: number; signal: Signal }> = [
  { min: 80, signal: 'AVOID' },
  { min: 60, signal: 'HIGH_RISK' },
  { min: 40, signal: 'WATCH' },
  { min: 20, signal: 'CONSIDER' },
  { min: 0, signal: 'NEUTRAL' },
];

/**
 * NOTE: there is deliberately no SIGNAL_META here any more.
 * `Signal` is an INTERNAL coarse bucket of the raw risk score (higher = worse).
 * It must never reach the UI: every user-facing number and label is the King
 * Grade (lib/kingGrade.ts — 0–100%, higher = better). Mixing the two directions
 * in one panel is what made the old UI unreadable. If you need display text for
 * a coin, use gradeLabel() / gradeColors() / gradeBlurb().
 */

/* ───────────────────────── Live view and alerts ──────────────────────── */

export const LIVE = {
  /** Coins followed live at once: DexScreener answers for 30 per request. */
  maxCoins: 30,
  /** Price: one request a second covers every coin (its limit is 300 a minute). */
  priceEveryMs: 1000,
  /** The same with the panel closed, while the user holds a coin. */
  guardEveryMs: 2000,
  /** Holders, buyers and the dev's balance, all coins in one request. Shares
   *  Jupiter's ~60 a minute with the scanner, so it can't run every second. */
  detailEveryMs: 5000,
  /** Sell check for coins the user holds. */
  sellCheckEveryMs: 60_000,
  /** …but never more often than this in total: it shares Jupiter's allowance. */
  sellSpacingMs: 8_000,
  /** Points kept per coin; older ones are thinned to one per 15 seconds. */
  fineMs: 2 * 60_000,
  coarseStepMs: 15_000,
  keepMs: 70 * 60_000,
  /** The same alert stays quiet this long after firing. */
  alertQuietMs: 20 * 60_000,
  /** …and must hold this long before it fires, so one odd tick can't. */
  alertConfirmMs: 6_000,
  /** A crash is told sooner: seconds matter, and a wild single price is already filtered. */
  crashConfirmMs: 1_500,
  logMax: 400,
  /** When each logged alert is compared with the price. */
  checkAfterMinutes: [15, 60, 360, 1440],
} as const;

/** 💲 Current prices in every list: one request per 30 coins on screen. */
export const PRICES = { everyMs: 2_000, droppedEveryMs: 10_000, maxCoins: 90, staleMs: 60_000 } as const;

/** A lock that could not be checked (a source didn't answer) is asked again this soon, not hours later. */
export const LOCK_RETRY_MS = 3 * 60_000;

export const SIGNALS = {
  staleMs: 6 * 60_000,
  deadLiquidityUsd: 100,
  devSoldPoints: 1.5, // points of supply…
  devSoldShare: 0.25, // …and at least this share of what the dev had
  liquidityWindowMs: 15 * 60_000,
  minLiquidityUsd: 2_000,
  liquidityPulledShare: 0.35,
  holderWindowMs: 12 * 60_000,
  minHolders: 40,
  holdersLeavingPct: 8,
  holdersGrowingPct: 5,
  highWindowMs: 60 * 60_000,
  stopLossPct: 35,
  trailFromMultiple: 1.8,
  trailPct: 40,
  fastDropPct: 20,
  /** 💥 This far below the highest price of the last minute or so. */
  crashPct: 25,
  crashWindowMs: 75_000,
  minTrades: 20,
  sellHeavy: 1.5,
  profitMultiple: 2,
  profitSteps: [2, 3, 5, 10, 25, 50, 100],
  chasingPct: 60,
} as const;

/** Mandatory disclaimer — rendered in overlay details, popup footer, dashboard, README. */
export const DISCLAIMER =
  'Meme coins are extremely speculative and frequently go to zero. This tool reduces some risks; ' +
  'it cannot detect all scams and does not guarantee profits. Only risk money you can afford to lose. ' +
  'Not financial advice.';
