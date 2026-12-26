// config.ts
var MOCK_MODE = false;
var DEBUG = false;
var EUR_PER_USD = 1;
var LIVE_FEED = {
  enabled: true,
  /** Panel refresh / sweep interval. Each sweep pulls the 30 newest launches
   *  (they span about 40 seconds, so none slips through) and re-measures up to
   *  198 watched ones. ~40 requests a minute, split over Jupiter's two free
   *  hosts, which allow about 60 and 30. */
  pollIntervalMs: 5e3,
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
  notifyMaxScore: 39,
  // CONSIDER / NEUTRAL territory
  /** "Low caps only" feed filter threshold (early-stage hunting ground).
   *  💎 gem-grade coins stay visible even above this cap. */
  lowCapMaxEur: 1e5,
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
  safeMinGrade: 40
};
var GECKO = {
  enabled: true,
  baseUrl: "https://api.geckoterminal.com/api/v2",
  /** Daily candles to request per coin (max useful window for the pillars). */
  historyDays: 90
};
var LAUNCH_SERVICE_MIN = 1e3;
var ACTIVITY = {
  churnVolLiq: 20,
  extremeVolLiq: 150,
  fakeMaxPeople: 4,
  realMinPeople: 15
};
var EARLY_LISTS = ["toptrending/1h", "toporganicscore/1h", "toptraded/1h", "toptrending/5m", "toptrending/6h", "toporganicscore/6h"];
var NURSERY = {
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
  maxSize: 2e3,
  /** Re-measured per sweep (99 per request). */
  recheckPerSweep: 198,
  /** [age below (min), re-measure every (min)] */
  schedule: [
    [2, 0.4],
    [6, 1],
    [30, 3],
    [120, 6],
    [1e5, 12]
  ],
  /** [measured at age ≥ (min), needs at least this many holders] */
  minHolders: [
    [4, 8],
    [12, 20],
    [40, 40],
    [120, 80]
  ],
  /** Dropped once below this share of its own peak market cap. */
  minPeakShare: 0.2
};
var EARLY_GEM = {
  enabled: true,
  /** Only coins at or below this market cap are spotted — "early" means early. */
  maxSpotMcapUsd: 3e5,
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
  maxInsiderPct: 20,
  // supply held by wallets RugCheck's funding graph flags as insiders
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
  followDroppedDays: 31
};
var LONG_HOLD = {
  enabled: true,
  /** Younger than this = inside the rug/abandon window — can't judge durability. */
  minAgeDays: 3,
  /** Above this market cap the coin is already "discovered" — tier LATE. */
  lateMcapUsd: 25e7,
  /** "Still early" strength shown below this cap. */
  earlyMcapUsd: 1e7,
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
  radarEveryMinutes: 1,
  // CONSTANT: a tick every minute, panel open or not
  radarDeepChecksPerSweep: 10,
  // stops earlier when the minute is nearly used up
  radarBudgetMs: 4e4,
  /** Radar = YOUNG survivors at LOW caps: old/big coins already did their run.
   *  1 day = past the first-48h kill zone's worst; coins < 3 days are judged
   *  by early conviction, 3+ days by the long-hold screen. */
  radarMinAgeDays: 0.5,
  // 12 hours: younger coins nearly all die (lib/youth.ts)
  /** Watched coins re-screened per tick (99 per request). */
  radarScreenPerTick: 400,
  radarMaxAgeDays: 21,
  /** Low on purpose: early gems sit at $12–30k with ~$5k in the pool. (💎 still
   *  needs $7.5k; below it a sale moves the price too much.) */
  radarMinLiquidityUsd: 5e3,
  radarMinMcapUsd: 12e3,
  radarMaxMcapUsd: 5e6,
  /** Keep this many coins in the radar list (deep-checked + quick-screened). */
  radarMaxRows: 80,
  /** Launches the live feed has seen are remembered (newest N) and revisited
   *  once they're old enough — the best source of young survivors. */
  seenLaunchesMax: 4e3,
  /** Re-assess a radar coin after this long. */
  reassessHours: 6,
  /** Outcome checks for the long-hold report card. */
  ledgerCheckDays: [7, 30]
};
var JUPITER = {
  enabled: true,
  /** Hosts tried in order. lite-api is the keyless host Jupiter is retiring;
   *  api.jup.ag is its keyless successor (slower limit). Both verified live. */
  bases: ["https://lite-api.jup.ag", "https://api.jup.ag"],
  /** Wide tolerance: we want the route and its price impact, not a tight fill. */
  slippageBps: 5e3
};
var DEXSCREENER = {
  enabled: true,
  /** Recently-updated token profiles across chains; we filter chainId === 'solana'. */
  latestProfilesUrl: "https://api.dexscreener.com/token-profiles/latest/v1",
  /** Paid boosts (latest + most boosted). A team paying for promotion is still
   *  active — a radar SOURCE only, never a score input (boosts can be bought). */
  boostsUrls: ["https://api.dexscreener.com/token-boosts/latest/v1", "https://api.dexscreener.com/token-boosts/top/v1"],
  /** Pair lookup — up to ~30 comma-joined pair addresses per call. */
  pairsUrl: "https://api.dexscreener.com/latest/dex/pairs/solana/{pairs}"
};
var SOLANA = {
  /**
   * Your own RPC endpoint, if you have one ('' = none). There is no working
   * default: the free public endpoint answers browser extensions with 403.
   * RugCheck's report covers the same on-chain checks without a key; a free
   * Helius key (paste it in the popup) adds a direct, faster second opinion.
   */
  rpcUrl: "",
  /** DAS (getAsset) is only available on Helius-style RPCs. Auto-detected from the URL. */
  get supportsDas() {
    return this.rpcUrl.includes("helius");
  },
  /**
   * Belt-and-braces only. Pools are recognised STRUCTURALLY (any token-account
   * owner that is itself owned by a program rather than the System Program —
   * see lib/holderMath.ts), which covers PumpSwap, Meteora, Orca and bonding
   * curves that no static list can enumerate. These entries just guarantee
   * the two big Raydium authorities are excluded even if that lookup fails.
   */
  knownPoolAuthorities: [
    "5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1",
    // Raydium AMM v4 authority
    "GpMZbSM2GgvTKHJirzeGfMFoaZ8UR2X7F4v8vHTvxFbL"
    // Raydium CPMM vault authority
  ],
  burnAddresses: [
    "1nc1nerator11111111111111111111111111111111",
    // Solana incinerator
    "11111111111111111111111111111111"
    // system program (used as burn dest by some tools)
  ]
};
var SMART_MONEY_WALLETS = [];
var TRENDING_NARRATIVES = {
  AI: ["ai", "gpt", "agent", "neural", "grok"],
  Dog: ["dog", "doge", "shib", "inu", "wif", "pup"],
  Cat: ["cat", "kitty", "meow"],
  Political: ["trump", "maga", "biden", "election", "president"],
  Celebrity: ["elon", "musk", "kanye", "drake"],
  Frog: ["pepe", "frog", "toad"]
};
var RUGCHECK = {
  /** ON: the keyless summary is the only source of LP lock status off gmgn.ai
   *  (see lib/lpStatus.ts). Full scans only — never the lite feed sweep. */
  enabled: true,
  /** Public, keyless FULL report: top holders (+insider flags), known AMM
   *  accounts, LP lock, authorities, metadata mutability, "rugged" verdict —
   *  the second source for everything the free RPC refuses to serve. */
  endpoint: "https://api.rugcheck.xyz/v1/tokens/{address}/report"
};
var RATE_LIMITS_MS = {
  default: 1100,
  "gmgn.ai": 400,
  /** Jupiter keyless: ~60/min on lite-api, ~30/min on api.jup.ag. */
  "lite-api.jup.ag": 1050,
  "api.jup.ag": 2100,
  /** DexScreener publishes 300 req/min for its token/pair endpoints (=200ms);
   *  250ms stays under it. It drives the rug/dump checks, so it must not crawl
   *  at the 1.1s default. */
  "api.dexscreener.com": 250,
  /** GeckoTerminal says 30 calls/min, but in practice refuses after about a dozen
   *  quick ones and at 4.5s and 6s too (measured 26 December 2026). At 10s it
   *  always answered. */
  "api.geckoterminal.com": 1e4
};
var FETCH_TIMEOUT_MS = 1e4;
var CACHE_TTL_MS = 5 * 6e4;
var RECENT_MAX = 100;
var WEIGHTS = {
  // Token structure (high weight — the actual Solana rug surface)
  mintAuthorityActive: 25,
  freezeAuthorityActive: 20,
  transferFeeHigh: 10,
  // fee > LIMITS.transferFeeHighBps
  transferFeeVeryHigh: 15,
  // fee > LIMITS.transferFeeVeryHighBps (replaces, not additive)
  feeAuthorityActive: 15,
  metadataMutable: 5,
  lpNotSecured: 20,
  // LP neither burned nor locked
  sellSimulationFailed: 30,
  // sell fails / honeypot flag / slippage > LIMITS.sellSlippageMaxPct
  // Live state — the rug already happened / is happening (lib/liveState.ts)
  alreadyDead: 60,
  // liquidity pulled or price collapsed: do not enter
  activelyDumping: 30,
  // falling hard / sells dominating right now
  // Token-2022 trap extensions — the current generation of rug tricks
  permanentDelegate: 30,
  // delegate can SEIZE tokens from any holder wallet
  nonTransferable: 30,
  // soulbound — you cannot sell at all
  defaultAccountFrozen: 25,
  // new holder accounts start frozen
  transferHook: 20,
  // transfers run dev code that can block sells
  // Holder concentration (medium-high)
  top10Concentrated: 15,
  // top 10 > LIMITS.top10Pct (LP/burn excluded)
  singleWalletDominant: 10,
  // one non-LP wallet > LIMITS.singleWalletPct
  top5EffectiveConcentration: 15,
  // top 5 > LIMITS.top5Pct despite ≥ LIMITS.top5MinHolders holders
  bundledLaunch: 15,
  // bundled/sniped supply > LIMITS.bundledPct
  // Liquidity & market cap (medium)
  thinLiquidityVsMcap: 10,
  // liq < LIMITS.thinLiquidityEur while mcap > LIMITS.thinLiqMcapEur
  microMcapUnlockedLp: 15,
  // mcap < LIMITS.microMcapEur AND LP not secured
  mcapSpikeNoOrganicVolume: 10,
  // Launch-platform reality (applies when the launchpad is identified)
  platformBanned: 30,
  // banned/flagged on its own launch platform
  bondingCurveActive: 10,
  // still on the bonding curve — ultra-early, pre-AMM
  brandNewLaunch: 10,
  // launchpad coin younger than LIMITS.youngAgeMinutes — peak failure window
  // Early-stage concentration: for coins STILL ON THE CURVE, whale thresholds
  // are much lower — a wallet holding 5%+ of total supply minutes after launch
  // is the dev/snipers, and they can dump at any second.
  earlyWhaleWallet: 15,
  // one non-curve wallet ≥ LIMITS.earlyWhalePct this early
  earlyTopConcentration: 10,
  // top-10 non-curve wallets ≥ LIMITS.earlyTop10Pct this early
  // Age & behavior (medium)
  youngTokenAbnormalVolume: 10,
  // age < LIMITS.youngAgeMinutes with abnormal volume
  mayhemActive: 25,
  // platform bot holds half the supply and moves the price
  flaggedSuspicious: 40,
  // Jupiter's own suspicious-token flag
  repeatLauncher: 5,
  // a few earlier coins, none graduated
  serialDeployer: 15,
  // creator launched many coins, most dead (see LIMITS.serial*)
  devHoldingsHigh: 10,
  // creator wallet holds ≥ LIMITS.devHoldsPct of supply — can dump on you
  deployerLinkedSelling: 15,
  deployerPriorRugs: 20,
  // deployer wallet linked to ≥1 prior rug
  deployerFundedByRugger: 15,
  // deployer funded from a known rugger wallet
  noSocials: 10,
  unverifiedSocials: 5,
  volumeSpikeFlatPrice: 10,
  manySmallBuysOneHugeSell: 10,
  smartMoneyExiting: 10,
  // Mitigating signals (negative; total capped at -MITIGATION_CAP)
  smartMoneyAccumulatingStrong: -10,
  // ≥ LIMITS.smartMoneyStrongWallets wallets
  smartMoneyAccumulatingLight: -5,
  verifiedSocials: -5
};
var LIMITS = {
  transferFeeHighBps: 1e3,
  // 10%
  transferFeeVeryHighBps: 2e3,
  // 20%
  sellSlippageMaxPct: 40,
  top10Pct: 60,
  singleWalletPct: 30,
  top5Pct: 80,
  top5MinHolders: 500,
  // "looks distributed but is effectively concentrated"
  bundledPct: 20,
  thinLiquidityEur: 5e4,
  thinLiqMcapEur: 15e5,
  microMcapEur: 5e4,
  youngAgeMinutes: 30,
  smartMoneyStrongWallets: 3,
  serialMinLaunches: 20,
  // serial-deployer factor needs at least this many prior coins…
  serialDeadRatio: 0.9,
  // …with at least this share dead/abandoned
  earlyWhalePct: 5,
  // % of TOTAL supply in one non-curve wallet while still on the curve
  earlyTop10Pct: 32,
  // % of TOTAL supply in top-10 non-curve wallets while on the curve
  devHoldsPct: 5
  // creator holdings at/above this % → devHoldingsHigh risk
};
var WATCHLIST = {
  maxCoins: 10,
  // full re-scans are RPC-heavy; keep the list focused
  pollMinutes: 5,
  alerts: {
    liquidityDropPct: 50,
    // liquidity fell ≥ this % from your baseline
    marketCapDropPct: 60,
    // mcap fell ≥ this % from your baseline
    devSoldPointsDrop: 2,
    // dev holdings fell ≥ this many percentage points
    gradeDrop: 20
    // King Grade fell ≥ this many points
  }
};
var QUALITY_WEIGHTS = {
  smartMoneyStrong: 20,
  // ≥ LIMITS.smartMoneyStrongWallets smart wallets accumulating
  smartMoneyLight: 10,
  verifiedSocials: 10,
  fullSocialPresence: 5,
  // website + twitter + telegram all present
  lpBurned: 15,
  lpLocked: 10,
  authoritiesRevoked: 10,
  // BOTH mint and freeze authority revoked
  healthyDistribution: 10,
  // top-10 holders ≤ QUALITY_LIMITS.healthyTop10Pct
  holderBaseLarge: 10,
  // ≥ QUALITY_LIMITS.largeHolderCount holders
  holderBase: 5,
  // ≥ QUALITY_LIMITS.minHolderCount holders
  liquidityDepth: 10,
  // liq ≥ minLiquidityEur AND liq/mcap ≥ minLiqMcapRatio
  realBuyers: 10,
  // ≥ QUALITY_LIMITS.minRealBuyers people (bots excluded) bought in 24h
  realBuyersMany: 5,
  // …and three times that
  graduated: 10,
  // bonding curve completed — survived the launchpad
  survived7d: 10,
  survived24h: 5,
  curveTraction: 10,
  // still on the curve but real buyers pushed mcap ≥ curveTractionMinEur
  smartWalletStrong: 20,
  // YOUR tracked wallets hold ≥ smartWalletStrongPct of supply
  smartWalletLight: 10,
  // …or ≥ smartWalletLightPct
  provenDeployer: 10
  // creator's prior launches mostly graduated (track record)
};
var QUALITY_LIMITS = {
  healthyTop10Pct: 30,
  minHolderCount: 500,
  largeHolderCount: 3e3,
  minLiquidityEur: 15e3,
  minLiqMcapRatio: 0.08,
  minRealBuyers: 15,
  smartWalletStrongPct: 15,
  smartWalletLightPct: 5,
  minGraduationRate: 0.5,
  // provenDeployer needs ≥ this share of prior launches graduated…
  minLaunchesForProven: 2
  // …across at least this many prior launches
};
var OUTCOME_LEDGER = {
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
  winnerRatio: 2
};
var EXIT_REALITY = {
  /** Your typical position size (USD) — the card reports its real exit cost. */
  referencePositionUsd: 100,
  /** "Gentle" exit: price impact you'd barely notice. */
  gentleImpactPct: 2,
  /** Most you'd tolerate losing to slippage on the way out. */
  toleratedImpactPct: 5,
  /** If even a gentle exit is under this, the pool is unusably thin. */
  dangerouslyThinUsd: 50
};
var LIVE_STATE = {
  /** Liquidity below this (USD) on a listed coin = effectively pulled. */
  deadLiquidityUsd: 1500,
  /** Price change ≤ this % (6h or 24h) = the collapse already happened. */
  deadDropPct: -70,
  /** Price change ≤ this % (1h or 6h) = actively dumping. */
  dumpingDropPct: -30,
  /** Price change ≤ this % in 5 minutes: the hourly figure can still look fine. */
  dumpingDrop5mPct: -30,
  /** Sells > buys × this (1h) = holders exiting. */
  sellDominanceRatio: 1.8,
  /** Minimum 1h transactions before buy/sell flow is meaningful. */
  minTxnsForFlow: 15
};
var KING_GRADE = {
  safetyWeight: 0.5,
  // (100 - riskScore) share
  qualityWeight: 0.3,
  // qualityScore share
  coverageWeight: 0.2,
  // % of the 10 audit checks actually verified
  caps: {
    confirmedTrap: 10,
    // active mint/freeze auth, trap extension, honeypot, deployer-held LP
    highRisk: 15,
    // riskScore ≥ 60
    rejected: 30,
    // under 3 days old and rejected by the early check
    onBondingCurve: 40,
    // dev/insiders can dump any second
    partialData: 50,
    // holders or LP not verified yet
    noGemPass: 79
    // 80%+ is reserved for coins that passed the full background check
  }
};
var GRADE_META = [
  {
    min: 80,
    label: "GEM GRADE",
    color: "#d4a017",
    textColor: "#1b1b18",
    blurb: 'Passed every check we can run \u2014 still speculative, never "safe".'
  },
  {
    min: 60,
    label: "STRONG",
    color: "#46a758",
    textColor: "#ffffff",
    blurb: "Most checks passed \u2014 read the remaining flags before anything."
  },
  {
    min: 40,
    label: "MIXED",
    color: "#ffb224",
    textColor: "#1b1b18",
    blurb: "Real flags or unverified checks \u2014 not an opportunity signal."
  },
  {
    min: 20,
    label: "WEAK",
    color: "#f76b15",
    textColor: "#ffffff",
    blurb: "Serious problems found \u2014 the odds are against you here."
  },
  {
    min: 0,
    label: "AVOID",
    color: "#e5484d",
    textColor: "#ffffff",
    blurb: "Severe red flags \u2014 this looks like a scam/rug setup."
  }
];
var GEM_CRITERIA = {
  /** Must be OFF the bonding curve (graduated) — on-curve devs can dump any second. */
  requireGraduated: true,
  /** LP must be burned or locked. */
  requireLpSecured: true,
  /** No single non-LP wallet may hold more than this % of supply. */
  maxLargestWalletPct: 10,
  /** A clean audit isn't enough: people have to actually want it. */
  minHolders: 250,
  minRealBuyers24h: 10,
  minLiquidityUsd: 7500
  /** Risk score must be at or below LIVE_FEED.notifyMaxScore, quality at or above LIVE_FEED.gemMinQuality. */
};
var MITIGATION_CAP = 15;
var SIGNAL_THRESHOLDS = [
  { min: 80, signal: "AVOID" },
  { min: 60, signal: "HIGH_RISK" },
  { min: 40, signal: "WATCH" },
  { min: 20, signal: "CONSIDER" },
  { min: 0, signal: "NEUTRAL" }
];
var LIVE = {
  /** Coins followed live at once: DexScreener answers for 30 per request. */
  maxCoins: 30,
  /** Price: one request a second covers every coin (its limit is 300 a minute). */
  priceEveryMs: 1e3,
  /** The same with the panel closed, while the user holds a coin. */
  guardEveryMs: 2e3,
  /** Holders, buyers and the dev's balance, all coins in one request. Shares
   *  Jupiter's ~60 a minute with the scanner, so it can't run every second. */
  detailEveryMs: 5e3,
  /** Sell check for coins the user holds. */
  sellCheckEveryMs: 6e4,
  /** …but never more often than this in total: it shares Jupiter's allowance. */
  sellSpacingMs: 8e3,
  /** Points kept per coin; older ones are thinned to one per 15 seconds. */
  fineMs: 2 * 6e4,
  coarseStepMs: 15e3,
  keepMs: 70 * 6e4,
  /** The same alert stays quiet this long after firing. */
  alertQuietMs: 20 * 6e4,
  /** …and must hold this long before it fires, so one odd tick can't. */
  alertConfirmMs: 6e3,
  /** A crash is told sooner: seconds matter, and a wild single price is already filtered. */
  crashConfirmMs: 1500,
  logMax: 400,
  /** When each logged alert is compared with the price. */
  checkAfterMinutes: [15, 60, 360, 1440]
};
var PRICES = { everyMs: 2e3, droppedEveryMs: 1e4, maxCoins: 90, staleMs: 6e4 };
var LOCK_RETRY_MS = 3 * 6e4;
var SIGNALS = {
  staleMs: 6 * 6e4,
  deadLiquidityUsd: 100,
  devSoldPoints: 1.5,
  // points of supply…
  devSoldShare: 0.25,
  // …and at least this share of what the dev had
  liquidityWindowMs: 15 * 6e4,
  minLiquidityUsd: 2e3,
  liquidityPulledShare: 0.35,
  holderWindowMs: 12 * 6e4,
  minHolders: 40,
  holdersLeavingPct: 8,
  holdersGrowingPct: 5,
  highWindowMs: 60 * 6e4,
  stopLossPct: 35,
  trailFromMultiple: 1.8,
  trailPct: 40,
  fastDropPct: 20,
  /** 💥 This far below the highest price of the last minute or so. */
  crashPct: 25,
  crashWindowMs: 75e3,
  minTrades: 20,
  sellHeavy: 1.5,
  profitMultiple: 2,
  profitSteps: [2, 3, 5, 10, 25, 50, 100],
  chasingPct: 60
};

// lib/alertLog.ts
var GONE = /* @__PURE__ */ new Set(["pressure", "collapse", "dip", "entry"]);
function upgradeLog(log) {
  return log.filter((e) => !GONE.has(e.rule)).map((e) => e.kind !== "EXIT" || e.rule === "drained" ? e : { ...e, kind: e.rule === "stop" || e.rule === "trail" ? "LIMIT" : "WARN" });
}
function dueCheck(e, now2, mins = LIVE.checkAfterMinutes) {
  for (const m of mins) {
    if (String(m) in e.after) continue;
    const late = now2 - (e.at + m * 6e4);
    if (late < 0) return null;
    return { min: m, missed: late > Math.max(10, m * 0.25) * 6e4 };
  }
  return null;
}
function scoreAlerts(log, minutes = 60) {
  const out = [];
  for (const kind of ["EXIT", "WARN"]) {
    const r = log.filter((e) => e.kind === kind).map((e) => e.after[String(minutes)]).filter((v) => typeof v === "number").sort((a, b) => a - b);
    if (!r.length) continue;
    const mid = r.length >> 1;
    const med = r.length % 2 ? r[mid] : (r[mid - 1] + r[mid]) / 2;
    out.push({ kind, minutes, measured: r.length, right: r.filter((v) => v < 1).length, medianPct: (med - 1) * 100 });
  }
  return out;
}

// lib/http.ts
function rateLimitFor(host) {
  const bare = host.replace(/^www\./, "");
  return RATE_LIMITS_MS[bare] ?? RATE_LIMITS_MS.default;
}
var hostState = /* @__PURE__ */ new Map();
function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return "invalid";
  }
}
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
var cooldown = /* @__PURE__ */ new Map();
var COOLDOWN_429_MS = 15e3;
var COOLDOWN_FAILS_MS = 45e3;
async function fetchJson(url, init, opts = {}) {
  const host = hostOf(url);
  const isRpc = init?.method === "POST";
  const queue = opts.lane ? `${host}#${opts.lane}` : host;
  let st = hostState.get(queue);
  if (!st) {
    st = { nextAt: 0, chain: Promise.resolve() };
    hostState.set(queue, st);
  }
  const state = st;
  const run = state.chain.then(async () => {
    if (!isRpc && Date.now() < (cooldown.get(host)?.until ?? 0)) return null;
    const wait = state.nextAt - Date.now();
    if (wait > 0) await sleep(wait);
    state.nextAt = Date.now() + rateLimitFor(host);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    const failed = (status) => {
      record(host, false, status);
      if (isRpc) return;
      const c = cooldown.get(host) ?? { until: 0, fails: 0 };
      c.fails++;
      if (status === 429) c.until = Date.now() + COOLDOWN_429_MS;
      else if (c.fails >= 3) c.until = Date.now() + COOLDOWN_FAILS_MS;
      cooldown.set(host, c);
    };
    try {
      const res = await fetch(url, { ...init, signal: ctrl.signal });
      opts.onStatus?.(res.status);
      if (!res.ok) {
        if (res.status === 404 && opts.missOk || res.status === 400 && opts.refusalOk) {
          record(host, true, res.status);
          cooldown.delete(host);
        } else {
          failed(res.status);
          console.warn(`[CRYPTO-KING] ${host} responded ${res.status} for ${url.slice(0, 200)}`);
        }
        return null;
      }
      const body = await res.json();
      record(host, true, res.status);
      cooldown.delete(host);
      return body;
    } catch (err) {
      failed(0);
      console.warn(`[CRYPTO-KING] fetch failed for ${url.slice(0, 200)}:`, err);
      return null;
    } finally {
      clearTimeout(timer);
    }
  });
  state.chain = run.catch(() => void 0);
  return run;
}
async function rpcCall(rpcUrl, method, params) {
  const urls = Array.isArray(rpcUrl) ? rpcUrl : [rpcUrl];
  const body = JSON.stringify({ jsonrpc: "2.0", id: "crypto-king", method, params });
  for (const url of urls) {
    const key = `${hostOf(url)} ${method}`;
    const blockedUntil = methodBlock.get(key);
    if (blockedUntil !== void 0 && Date.now() < blockedUntil) continue;
    const json = await fetchJson(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body
    });
    const ok = Boolean(json && typeof json === "object" && "result" in json);
    recordKey(key, ok);
    if (ok) {
      methodFails.delete(key);
      methodBlock.delete(key);
      return json.result ?? null;
    }
    const fails = (methodFails.get(key) ?? 0) + 1;
    methodFails.set(key, fails);
    if (fails >= METHOD_FAILS_BEFORE_BLOCK) methodBlock.set(key, Date.now() + METHOD_BLOCK_MS);
  }
  return null;
}
var methodFails = /* @__PURE__ */ new Map();
var methodBlock = /* @__PURE__ */ new Map();
var METHOD_FAILS_BEFORE_BLOCK = 3;
var METHOD_BLOCK_MS = 5 * 6e4;
var health = /* @__PURE__ */ new Map();
function recordKey(key, ok, status = null) {
  let h = health.get(key);
  if (!h) {
    h = { key, ok: 0, fail: 0, lastOkAt: null, lastFailAt: null, lastStatus: null, recent: [], blocked: false };
    health.set(key, h);
  }
  if (ok) {
    h.ok++;
    h.lastOkAt = Date.now();
  } else {
    h.fail++;
    h.lastFailAt = Date.now();
  }
  if (status !== null) h.lastStatus = status;
  h.recent.push(ok);
  if (h.recent.length > 20) h.recent.shift();
}
function record(host, ok, status) {
  recordKey(host, ok, status);
}
function getSourceHealth() {
  const now2 = Date.now();
  return [...health.values()].map((h) => ({
    ...h,
    recent: [...h.recent],
    blocked: (methodBlock.get(h.key) ?? 0) > now2
  }));
}
function pick(obj, paths) {
  for (const path of paths) {
    let cur = obj;
    let ok = true;
    for (const key of path.split(".")) {
      if (cur !== null && typeof cur === "object" && key in cur) {
        cur = cur[key];
      } else {
        ok = false;
        break;
      }
    }
    if (ok && cur !== void 0 && cur !== null) return cur;
  }
  return void 0;
}
function asNumber(v) {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}
function asString(v) {
  return typeof v === "string" && v.length > 0 ? v : null;
}

// lib/lpStatus.ts
var PUMP_MIGRATION_DEXES = /* @__PURE__ */ new Set(["pumpswap", "raydium"]);
var CURVE_DEXES = /* @__PURE__ */ new Set(["pumpfun", "moonshot", "launchlab"]);
function onLaunchCurve(pumpGraduated, deepestDexId) {
  if (pumpGraduated !== null) return !pumpGraduated;
  return deepestDexId !== null && CURVE_DEXES.has(deepestDexId);
}
function resolveLpStatus(i) {
  if (onLaunchCurve(i.pumpGraduated, i.deepestDexId)) return "unknown";
  if (i.lockedPct != null && i.lockedPct < LP_LOCKED_MIN_PCT && !(i.gmgn === "unlocked" || i.gmgn === "deployer_held")) return i.lockedPct <= 50 ? "unlocked" : "unknown";
  if (i.gmgn && i.gmgn !== "unknown") return i.gmgn;
  if (i.pumpGraduated === true) {
    if (i.deepestDexId !== null && PUMP_MIGRATION_DEXES.has(i.deepestDexId)) return "burned";
    if (i.deepestDexId === null) return i.audit === "unlocked" ? "unknown" : i.audit ?? "unknown";
  }
  return i.audit ?? "unknown";
}
var LP_LOCKED_MIN_PCT = 80;
function lpStatusFromLockedPct(pct4) {
  if (pct4 === null || !Number.isFinite(pct4)) return null;
  if (pct4 >= LP_LOCKED_MIN_PCT) return "locked";
  if (pct4 <= 50) return "unlocked";
  return null;
}

// lib/dexscreenerClient.ts
var BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
async function fetchPairBaseTokens(pairAddresses) {
  const out = {};
  if (MOCK_MODE || !DEXSCREENER.enabled || pairAddresses.length === 0) return out;
  for (let i = 0; i < pairAddresses.length; i += 30) {
    const chunk = pairAddresses.slice(i, i + 30);
    const json = await fetchJson(DEXSCREENER.pairsUrl.replace("{pairs}", chunk.join(",")));
    const pairs = json?.pairs;
    if (!Array.isArray(pairs)) continue;
    for (const p of pairs) {
      const pairAddr = asString(pick(p, ["pairAddress"]));
      const base = asString(pick(p, ["baseToken.address"]));
      if (pairAddr && base && BASE58_RE.test(base)) {
        out[pairAddr] = { address: base, symbol: asString(pick(p, ["baseToken.symbol"])), liquidityUsd: asNumber(pick(p, ["liquidity.usd"])) };
      }
    }
  }
  return out;
}
function linkOf(list, type) {
  if (!Array.isArray(list)) return null;
  const hit = type === null ? list[0] : list.find((x) => asString(pick(x, ["type"])) === type);
  return asString(pick(hit, ["url"]));
}
function toMarket(best) {
  return {
    priceUsd: asNumber(pick(best, ["priceUsd"])),
    marketCapUsd: asNumber(pick(best, ["marketCap", "fdv"])),
    liquidityUsd: asNumber(pick(best, ["liquidity.usd"])),
    volume24hUsd: asNumber(pick(best, ["volume.h24"])),
    priceChange5m: asNumber(pick(best, ["priceChange.m5"])),
    priceChange1h: asNumber(pick(best, ["priceChange.h1"])),
    priceChange6h: asNumber(pick(best, ["priceChange.h6"])),
    priceChange24h: asNumber(pick(best, ["priceChange.h24"])),
    buys1h: asNumber(pick(best, ["txns.h1.buys"])),
    sells1h: asNumber(pick(best, ["txns.h1.sells"])),
    symbol: asString(pick(best, ["baseToken.symbol"])),
    name: asString(pick(best, ["baseToken.name"])),
    pairCreatedMs: asNumber(pick(best, ["pairCreatedAt"])),
    pairAddress: asString(pick(best, ["pairAddress"])),
    dexId: asString(pick(best, ["dexId"])),
    quoteMint: asString(pick(best, ["quoteToken.address"])),
    quoteSymbol: asString(pick(best, ["quoteToken.symbol"])),
    website: linkOf(pick(best, ["info.websites"]), null),
    twitter: linkOf(pick(best, ["info.socials"]), "twitter"),
    telegram: linkOf(pick(best, ["info.socials"]), "telegram")
  };
}
function pairRank(p) {
  const liq = asNumber(pick(p, ["liquidity.usd"]));
  if (liq !== null && liq >= 100) return liq;
  const dex = asString(pick(p, ["dexId"]));
  if (liq === null) return dex === "pumpswap" ? 99 : dex !== null && CURVE_DEXES.has(dex) ? 98 : 97;
  return liq / 100;
}
function deepestByMint(pairs) {
  const best = /* @__PURE__ */ new Map();
  const bestLiq = /* @__PURE__ */ new Map();
  for (const p of pairs) {
    if (asString(pick(p, ["chainId"])) !== "solana") continue;
    const base = asString(pick(p, ["baseToken.address"]));
    if (!base) continue;
    const liq = pairRank(p);
    if (liq > (bestLiq.get(base) ?? -1)) {
      bestLiq.set(base, liq);
      best.set(base, p);
    }
  }
  return best;
}
var marketCache = /* @__PURE__ */ new Map();
var MARKET_TTL_MS = 6e4;
var MARKET_CACHE_MAX = 600;
function cacheMarket(mint, m) {
  if (marketCache.size > MARKET_CACHE_MAX) marketCache.clear();
  marketCache.set(mint, { m, at: Date.now() });
}
async function fetchDexscreenerToken(mint, fresh = false) {
  const r = await lookupDexscreenerToken(mint, fresh);
  return r.status === "ok" ? r.market : null;
}
async function lookupDexscreenerToken(mint, fresh = false) {
  if (MOCK_MODE || !DEXSCREENER.enabled || !BASE58_RE.test(mint)) return { status: "error" };
  const hit = marketCache.get(mint);
  if (!fresh && hit && Date.now() - hit.at < MARKET_TTL_MS) return { status: "ok", market: hit.m };
  const json = await fetchJson(`https://api.dexscreener.com/latest/dex/tokens/${mint}`);
  const pairs = json?.pairs;
  if (json === null) return { status: "error" };
  if (!Array.isArray(pairs)) {
    cacheMarket(mint, null);
    return { status: "ok", market: null };
  }
  const best = deepestByMint(pairs).get(mint) ?? null;
  const market = best ? toMarket(best) : null;
  cacheMarket(mint, market);
  return { status: "ok", market };
}
async function fetchLivePrices(mints) {
  const ask = mints.filter((m) => BASE58_RE.test(m)).slice(0, 30);
  if (MOCK_MODE || !DEXSCREENER.enabled || ask.length === 0) return null;
  const json = await fetchJson(`https://api.dexscreener.com/tokens/v1/solana/${ask.join(",")}`, void 0, { lane: "live" });
  return Array.isArray(json) ? parseLivePrices(json) : null;
}
function parseLivePrices(json) {
  const out = /* @__PURE__ */ new Map();
  for (const [mint, p] of deepestByMint(json)) {
    const m = toMarket(p);
    if (m.liquidityUsd === null && (m.buys1h ?? 0) + (m.sells1h ?? 0) === 0) continue;
    out.set(mint, { mcap: m.marketCapUsd, priceUsd: m.priceUsd, launchPool: m.dexId !== null && (CURVE_DEXES.has(m.dexId) || m.dexId === "meteoradbc") });
  }
  return out;
}
async function fetchDexscreenerNewSolana(limit) {
  if (MOCK_MODE || !DEXSCREENER.enabled) return [];
  const json = await fetchJson(DEXSCREENER.latestProfilesUrl);
  const arr = Array.isArray(json) ? json : Array.isArray(json?.profiles) ? json.profiles : [];
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const item of arr) {
    const chain = asString(pick(item, ["chainId", "chain"]));
    if (chain !== "solana") continue;
    const addr = asString(pick(item, ["tokenAddress", "address"]));
    if (!addr || !BASE58_RE.test(addr) || seen.has(addr)) continue;
    seen.add(addr);
    out.push(addr);
    if (out.length >= limit) break;
  }
  return out;
}
async function fetchDexscreenerBoostedSolana() {
  if (MOCK_MODE || !DEXSCREENER.enabled) return [];
  const out = /* @__PURE__ */ new Set();
  for (const url of DEXSCREENER.boostsUrls) {
    const json = await fetchJson(url);
    const arr = Array.isArray(json) ? json : [];
    for (const item of arr) {
      if (asString(pick(item, ["chainId"])) !== "solana") continue;
      const addr = asString(pick(item, ["tokenAddress"]));
      if (addr && BASE58_RE.test(addr)) out.add(addr);
    }
  }
  return [...out];
}

// lib/jupiterClient.ts
var SOL_MINT = "So11111111111111111111111111111111111111112";
var lastGood = /* @__PURE__ */ new Map();
var SELL_QUOTE_GOOD_MS = 36e5;
async function fetchSellQuote(mint, priceUsd, decimals, sizeUsd) {
  if (MOCK_MODE || !JUPITER.enabled) return null;
  if (priceUsd === null || !(priceUsd > 0) || decimals === null || decimals < 0 || decimals > 18) return null;
  const raw = rawAmountFor(sizeUsd, priceUsd, decimals);
  if (raw === null) return null;
  const query = `/swap/v1/quote?inputMint=${mint}&outputMint=${SOL_MINT}&amount=${raw}&slippageBps=${JUPITER.slippageBps}&swapMode=ExactIn`;
  for (const base of JUPITER.bases) {
    let status = 0;
    const q = parseSellQuote(await fetchJson(base + query, void 0, { refusalOk: true, onStatus: (s) => status = s }), sizeUsd);
    if (q) {
      if (lastGood.size > 500) lastGood.clear();
      lastGood.set(mint, { q, at: Date.now() });
      return q;
    }
    if (status === 400) {
      lastGood.delete(mint);
      return null;
    }
  }
  const old = lastGood.get(mint);
  return old && Date.now() - old.at < SELL_QUOTE_GOOD_MS ? old.q : null;
}
function rawAmountFor(sizeUsd, priceUsd, decimals) {
  const tokens = sizeUsd / priceUsd;
  if (!Number.isFinite(tokens) || tokens <= 0) return null;
  const [whole, frac = ""] = tokens.toFixed(Math.min(decimals, 12)).split(".");
  const digits = (whole + frac.padEnd(decimals, "0").slice(0, decimals)).replace(/^0+/, "");
  return digits.length > 0 ? digits : null;
}
function parseSellQuote(json, sizeUsd) {
  if (!json || typeof json !== "object") return null;
  const q = json;
  const out = asNumber(q.outAmount);
  if (out === null || out <= 0 || !Array.isArray(q.routePlan) || q.routePlan.length === 0) return null;
  const frac = asNumber(q.priceImpactPct);
  if (frac === null || frac < 0) return null;
  return { priceImpactPct: Math.min(100, Math.round(frac * 1e3) / 10), sizeUsd };
}

// lib/names.ts
var nameKey = (s) => (s ?? "").trim().replace(/^\$/, "").toUpperCase();
function isNamesake(j, now2) {
  return j.createdMs !== null && now2 - j.createdMs <= 7 * 864e5 && (j.holderCount ?? 0) >= 100;
}
function nameIndex(coins) {
  const out = /* @__PURE__ */ new Map();
  for (const c of coins) {
    const k = nameKey(c.symbol);
    if (!k) continue;
    const set = out.get(k);
    if (set) set.add(c.mint);
    else out.set(k, /* @__PURE__ */ new Set([c.mint]));
  }
  return out;
}
function othersNamed(index, mint, symbol) {
  const set = index.get(nameKey(symbol));
  return set ? set.size - (set.has(mint) ? 1 : 0) : 0;
}

// lib/jupiterTokens.ts
var BASE58_RE2 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
var TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
var SOL_MINT2 = "So11111111111111111111111111111111111111112";
var pos = (v) => v !== null && v >= 0 ? v : null;
var pct = (v) => v !== null && v >= 0 && v <= 100 ? v : null;
function parseStats(x) {
  const n = (k) => asNumber(pick(x, [k]));
  const sum = (a, b) => a === null && b === null ? null : (a ?? 0) + (b ?? 0);
  const zero = (v, seen) => v ?? (seen !== null ? 0 : null);
  const traders = pos(n("numTraders"));
  const buys = pos(n("numBuys"));
  const sells = pos(n("numSells"));
  return {
    priceChange: n("priceChange"),
    holderChange: n("holderChange"),
    volumeUsd: sum(n("buyVolume"), n("sellVolume")),
    organicVolumeUsd: sum(n("buyOrganicVolume"), n("sellOrganicVolume")),
    buys: zero(buys, sells),
    sells: zero(sells, buys),
    traders,
    organicBuyers: pos(n("numOrganicBuyers")),
    netBuyers: zero(n("numNetBuyers"), traders)
  };
}
var CURVE_START_M = 1073;
var CURVE_END_M = 279.9;
function curveProgressFromLiquidity(liquidityUsd, priceUsd) {
  if (liquidityUsd === null || priceUsd === null || liquidityUsd <= 0 || priceUsd <= 0) return null;
  const leftM = liquidityUsd / priceUsd / 1e6;
  if (leftM > CURVE_START_M * 1.05 || leftM < CURVE_END_M * 0.95) return null;
  const pctDone = (30 * CURVE_START_M / leftM - 30) / 85;
  return Math.min(100, Math.max(0, pctDone * 100));
}
function parseJupToken(x, now2 = Date.now()) {
  const mint = asString(pick(x, ["id"]));
  if (!mint || !BASE58_RE2.test(mint)) return null;
  const launchpad = asString(pick(x, ["launchpad"]));
  const graduated = pick(x, ["graduatedPool", "graduatedAt"]) !== void 0 ? true : launchpad !== null ? false : null;
  const circ = asNumber(pick(x, ["circSupply"]));
  const total = asNumber(pick(x, ["totalSupply"]));
  const mayhem = launchpad === "pump.fun" && circ !== null && total !== null && circ > 0 && total / circ > 1.5;
  const created = asString(pick(x, ["createdAt"])) ?? asString(pick(x, ["firstPool.createdAt"]));
  const createdMs = created ? Date.parse(created) : NaN;
  const audit = pick(x, ["audit"]);
  const flag = (k) => {
    const v = pick(audit, [k]);
    return typeof v === "boolean" ? v : null;
  };
  const mintOff = flag("mintAuthorityDisabled");
  const freezeOff = flag("freezeAuthorityDisabled");
  const rawTop = pct(asNumber(pick(audit, ["topHoldersPercentage"])));
  const share = circ !== null && total !== null && circ > 0 ? total / circ : 1;
  const unmayhem = (v, botShare) => v === null ? null : mayhem ? Math.min(100, Math.max(0, v - botShare) * share) : v;
  const top10Pct = unmayhem(rawTop, 50);
  const rawDev = pct(asNumber(pick(audit, ["devBalancePercentage"])));
  const devPct = rawDev !== null ? unmayhem(rawDev, 0) : rawTop !== null ? 0 : null;
  const priceUsd = pos(asNumber(pick(x, ["usdPrice"])));
  const liquidityUsd = pos(asNumber(pick(x, ["liquidity"])));
  return {
    mint,
    symbol: asString(pick(x, ["symbol"])),
    name: asString(pick(x, ["name"])),
    decimals: asNumber(pick(x, ["decimals"])),
    twitter: asString(pick(x, ["twitter"])),
    telegram: asString(pick(x, ["telegram"])),
    website: asString(pick(x, ["website"])),
    dev: asString(pick(x, ["dev"])),
    isToken2022: asString(pick(x, ["tokenProgram"])) === null ? null : pick(x, ["tokenProgram"]) === TOKEN_2022_PROGRAM,
    launchpad,
    graduated,
    createdMs: Number.isFinite(createdMs) ? createdMs : null,
    graduatedMs: Date.parse(asString(pick(x, ["graduatedAt"])) ?? "") || null,
    holderCount: pos(asNumber(pick(x, ["holderCount"]))),
    priceUsd,
    marketCapUsd: pos(asNumber(pick(x, ["mcap", "fdv"]))),
    liquidityUsd,
    // Jupiter only ever sends the flag as true; a missing flag with an audit
    // present means the authority is still there.
    mintAuthorityActive: mintOff !== null ? !mintOff : pick(x, ["mintAuthority"]) !== void 0 ? true : null,
    freezeAuthorityActive: freezeOff !== null ? !freezeOff : pick(x, ["freezeAuthority"]) !== void 0 ? true : null,
    top10Pct,
    devPct,
    devLaunches: pos(asNumber(pick(audit, ["devMints"]))),
    devGraduated: pick(audit, ["devMints"]) !== void 0 ? pos(asNumber(pick(audit, ["devMigrations"]))) ?? 0 : null,
    suspicious: flag("isSus") === true,
    mayhem,
    organicScore: asNumber(pick(x, ["organicScore"])),
    m5: parseStats(pick(x, ["stats5m"])),
    h1: parseStats(pick(x, ["stats1h"])),
    h6: parseStats(pick(x, ["stats6h"])),
    h24: parseStats(pick(x, ["stats24h"])),
    curveProgressPct: graduated === true ? 100 : launchpad === "pump.fun" && !mayhem ? curveProgressFromLiquidity(liquidityUsd, priceUsd) : null,
    at: now2
  };
}
function realBuyers(j, w) {
  if (w.organicBuyers !== null) return w.organicBuyers;
  if (w.traders === null) return null;
  const judged = (j.organicScore ?? 0) > 0 || j.createdMs !== null && j.at - j.createdMs >= 24 * 36e5;
  return judged ? 0 : null;
}
var cache = /* @__PURE__ */ new Map();
var TTL_MS = 45e3;
var CACHE_MAX = 8e3;
async function jupGet(path, second = false) {
  for (const base of second ? [...JUPITER.bases].reverse() : JUPITER.bases) {
    const json = await fetchJson(base + path);
    if (json !== null) return json;
  }
  return null;
}
function remember(list) {
  if (!Array.isArray(list)) return [];
  if (cache.size > CACHE_MAX) cache.clear();
  const out = [];
  for (const x of list) {
    const j = parseJupToken(x);
    if (!j || j.mint === SOL_MINT2) continue;
    cache.set(j.mint, { j, at: j.at });
    out.push(j);
  }
  return out;
}
async function primeJupTokens(mints, fresh = false) {
  if (MOCK_MODE || !JUPITER.enabled) return;
  const now2 = Date.now();
  const need = [...new Set(mints)].filter((m) => {
    if (!BASE58_RE2.test(m)) return false;
    const hit = cache.get(m);
    return fresh || !hit || now2 - hit.at > TTL_MS;
  });
  for (let i = 0; i < need.length; i += 100) {
    const chunk = need.slice(i, i + 100);
    const list = await jupGet(`/tokens/v2/search?query=${chunk.join(",")}`);
    if (!Array.isArray(list)) continue;
    const got = new Set(remember(list).map((j) => j.mint));
    for (const m of chunk) if (!got.has(m)) cache.set(m, { j: null, at: Date.now() });
  }
}
function peekJupToken(mint) {
  return cache.get(mint)?.j;
}
async function getJupToken(mint, fresh = false) {
  await primeJupTokens([mint], fresh);
  return cache.get(mint)?.j ?? null;
}
async function fetchJupRecent() {
  if (MOCK_MODE || !JUPITER.enabled) return null;
  const list = await jupGet("/tokens/v2/recent", true);
  return Array.isArray(list) ? remember(list) : null;
}
async function fetchJupList(list) {
  if (MOCK_MODE || !JUPITER.enabled) return [];
  return remember(await jupGet(`/tokens/v2/${list}?limit=100`, true));
}
async function fetchSameName(symbol) {
  if (MOCK_MODE || !JUPITER.enabled) return null;
  const list = await jupGet(`/tokens/v2/search?query=${encodeURIComponent(symbol)}`, true);
  return Array.isArray(list) ? sameName(remember(list), symbol) : null;
}
function sameName(list, symbol) {
  const want = nameKey(symbol);
  return list.filter((t) => nameKey(t.symbol) === want).sort((a, b) => (b.marketCapUsd ?? 0) - (a.marketCapUsd ?? 0));
}

// lib/liveSeries.ts
var emptySeries = () => ({ ticks: [], odd: null });
var JUMP = 3;
function addTick(s, tick, c = LIVE) {
  const t = { ...tick };
  if (t.mcap !== null && t.mcap > 0) {
    let last = null;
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
function thin(s, now2, c) {
  const fineFrom = now2 - c.fineMs;
  const out = [];
  for (const x of s.ticks) {
    if (x.t < now2 - c.keepMs) continue;
    const prev = out[out.length - 1];
    if (prev && x.t < fineFrom && Math.floor(prev.t / c.coarseStepMs) === Math.floor(x.t / c.coarseStepMs)) {
      out[out.length - 1] = {
        t: x.t,
        mcap: x.mcap ?? prev.mcap,
        liquidity: x.liquidity ?? prev.liquidity,
        holders: x.holders ?? prev.holders,
        devPct: x.devPct ?? prev.devPct,
        buys: x.buys ?? prev.buys,
        sells: x.sells ?? prev.sells,
        netBuyers: x.netBuyers ?? prev.netBuyers
      };
    } else out.push(x);
  }
  s.ticks = out;
}
function fromHistory(h, now2, c = LIVE) {
  const s = emptySeries();
  for (const x of h) {
    if (x.at < now2 - c.keepMs || x.at > now2 || x.dead) continue;
    s.ticks.push({ t: x.at, mcap: x.mcap, liquidity: x.liquidity, holders: x.holders, devPct: null, buys: null, sells: null, netBuyers: null });
  }
  return s;
}
function sparkline(s, n = 40) {
  const p = s.ticks.filter((x) => x.mcap !== null && x.mcap > 0);
  if (p.length < 2) return [];
  const from = p[0].t;
  const step = Math.max(1, (p[p.length - 1].t - from) / (n - 1));
  const out = [];
  let i = 0;
  for (let k = 0; k < n; k++) {
    while (i + 1 < p.length && p[i + 1].t <= from + k * step + 1) i++;
    out.push(p[i].mcap);
  }
  return out;
}

// lib/signals.ts
var popsUp = (rule) => /^(drained|crash|dev-sold|liquidity|stop|trail|profit-)/.test(rule);
var CALL_META = {
  EXIT: { label: "\u{1F534} RUGGED: POOL EMPTY", color: "#8a1f1f", text: "#ffffff" },
  LIMIT: { label: "\u{1F3AF} YOUR LIMIT HIT", color: "#8a1f1f", text: "#ffffff" },
  WARN: { label: "\u{1F7E0} HEADS UP", color: "#8a4a10", text: "#ffffff" },
  PROFIT: { label: "\u{1F4B0} PROFIT TARGET", color: "#b8860b", text: "#1b1b18" },
  CALM: { label: "NO ALERT", color: "#2c303a", text: "#cfd3dc" },
  WAIT: { label: "WAIT", color: "#2c303a", text: "#9aa1af" }
};
function latest(s, k, maxAge = Infinity) {
  const end = s[s.length - 1]?.t ?? 0;
  for (let i = s.length - 1; i >= 0 && end - s[i].t <= maxAge; i--) if (s[i][k] !== null) return s[i][k];
  return null;
}
function before(s, k, ago) {
  const target = s[s.length - 1].t - ago;
  let best = null;
  for (const x of s) if (x[k] !== null && (best === null || Math.abs(x.t - target) < Math.abs(best.t - target))) best = x;
  return best && Math.abs(best.t - target) <= ago * 0.5 ? best[k] : null;
}
var pct2 = (now2, then) => (now2 / then - 1) * 100;
var n0 = (v) => Math.round(v).toLocaleString("en-US");
function judge(series, ctx, c = SIGNALS) {
  const wait = (why) => ({ kind: "WAIT", rule: "wait", title: why, reasons: [], events: [] });
  if (series.length === 0) return wait("Waiting for the first price.");
  const end = series[series.length - 1].t;
  const mcap = latest(series, "mcap", c.staleMs);
  const liq = latest(series, "liquidity", c.staleMs);
  const priced = series.filter((x2) => x2.mcap !== null && x2.mcap > 0);
  const events = [];
  const out = (kind, rule, why) => events.push({ kind, rule, why });
  const drained = series.filter((x2) => x2.liquidity !== null).slice(-2);
  if (drained.length === 2 && drained.every((x2) => x2.liquidity < c.deadLiquidityUsd && (x2.mcap === null || x2.mcap < c.deadLiquidityUsd))) {
    out("EXIT", "drained", "The pool is empty. This coin has been rugged.");
  }
  if (mcap === null && events.length === 0) return wait("No live price right now.");
  const recent = (ms) => priced.filter((x2) => end - x2.t <= ms);
  const top = recent(c.crashWindowMs).reduce((a, x2) => a === null || x2.mcap > a.mcap ? x2 : a, null);
  if (top && mcap !== null && mcap <= top.mcap * (1 - c.crashPct / 100)) {
    out("WARN", "crash", `Crashing: down ${Math.round(-pct2(mcap, top.mcap))}% in ${Math.max(1, Math.round((end - top.t) / 1e3))} seconds.`);
  }
  const devNow = latest(series, "devPct", c.staleMs);
  const devMax = Math.max(...series.map((x2) => x2.devPct ?? 0));
  if (devNow !== null && devMax - devNow >= c.devSoldPoints && devNow <= devMax * (1 - c.devSoldShare)) {
    out("WARN", "dev-sold", `The dev is selling: down from ${devMax.toFixed(1)}% to ${devNow.toFixed(1)}% of all coins.`);
  }
  if (liq !== null && mcap !== null) {
    const then = recent(c.liquidityWindowMs).find((x2) => x2.liquidity !== null && x2.liquidity > c.minLiquidityUsd);
    if (then) {
      const expected = then.liquidity * Math.min(1, Math.sqrt(mcap / then.mcap));
      if (liq < expected * (1 - c.liquidityPulledShare)) out("WARN", "liquidity", `Money is leaving the pool: $${n0(then.liquidity)} \u2192 $${n0(liq)}.`);
    }
  }
  const holders = latest(series, "holders", c.staleMs);
  const holdersThen = before(series, "holders", c.holderWindowMs);
  const holderMove = holders !== null && holdersThen !== null && holdersThen >= c.minHolders ? pct2(holders, holdersThen) : null;
  if (holderMove !== null && holderMove <= -c.holdersLeavingPct) {
    out("WARN", "holders", `Holders are leaving: ${n0(holdersThen)} \u2192 ${n0(holders)}.`);
  }
  const high = Math.max(...recent(c.highWindowMs).map((x2) => x2.mcap));
  const fromHigh = mcap !== null && high > 0 ? pct2(mcap, high) : 0;
  const entry = ctx.entryMcap ?? null;
  const x = entry && mcap !== null ? mcap / entry : null;
  const peak = Math.max(ctx.peakMcap ?? 0, mcap ?? 0);
  if (x !== null && entry) {
    if (x <= 1 - c.stopLossPct / 100) out("LIMIT", "stop", `Down ${Math.round((1 - x) * 100)}% on what you paid.`);
    else if (peak / entry >= c.trailFromMultiple && mcap <= peak * (1 - c.trailPct / 100)) {
      out("LIMIT", "trail", `Was ${(peak / entry).toFixed(1)}\xD7 your entry, now ${x.toFixed(1)}\xD7: the profit is slipping away.`);
    }
  }
  if (x !== null && x >= c.profitMultiple) {
    const step = [...c.profitSteps].reverse().find((v) => x >= v) ?? c.profitMultiple;
    out("PROFIT", `profit-${step}x`, `${x.toFixed(1)}\xD7 what you paid. Selling ${Math.min(100, Math.round(100 / x))}% would return what you put in, before fees; the rest would ride for free.`);
  }
  if (events.length) {
    const rank = ["EXIT", "LIMIT", "WARN", "PROFIT"];
    events.sort((a, b) => rank.indexOf(a.kind) - rank.indexOf(b.kind));
    return { kind: events[0].kind, rule: events[0].rule, title: events[0].why, reasons: events.map((e) => e.why), events };
  }
  const calm = (rule, title) => ({ kind: "CALM", rule, title, reasons: [], events: [] });
  const m10 = before(series, "mcap", 10 * 6e4);
  if (m10 && pct2(mcap, m10) >= c.chasingPct) {
    return { ...wait(`Up ${Math.round(pct2(mcap, m10))}% in 10 minutes: don't chase it. New launches that jumped like this halved within 15 minutes more often than others (27% against 18% in our test).`), rule: "chasing" };
  }
  const m5 = before(series, "mcap", 5 * 6e4);
  const move5 = m5 ? pct2(mcap, m5) : null;
  if (move5 !== null && move5 <= -c.fastDropPct) return calm("falling", `Down ${Math.round(-move5)}% in 5 minutes.`);
  const buys = latest(series, "buys", c.staleMs);
  const sells = latest(series, "sells", c.staleMs);
  if (buys !== null && sells !== null && buys + sells >= c.minTrades && sells > buys * c.sellHeavy) return calm("selling", `Mostly selling: ${sells} sells to ${buys} buys in 5 minutes.`);
  if (ctx.passes === null) return wait("Background check still running.");
  if (!ctx.passes) return wait(ctx.blocker ? `Doesn't pass its check: ${ctx.blocker}` : "Doesn't pass its background check.");
  const seen = [];
  if (fromHigh <= -c.fastDropPct) seen.push(`${Math.round(-fromHigh)}% below its recent high.`);
  if (holderMove !== null && holderMove >= c.holdersGrowingPct) seen.push(`Holders growing: ${n0(holdersThen)} \u2192 ${n0(holders)}.`);
  return seen.length ? calm("moving", seen.join(" ")) : calm("calm", "Nothing to report right now.");
}

// background/live.ts
var POSITIONS = "ck:positions";
var CLOSED = "ck:closed";
var LOG = "ck:alert-log";
var SESSION = "ck:live";
var ALARM = "ck:alarm";
var CHECK_EVERY_MS = 10 * 6e4;
var ORDER = { EXIT: 0, LIMIT: 1, WARN: 2, PROFIT: 3, CALM: 4, WAIT: 5 };
function createLive(deps) {
  const coins = /* @__PURE__ */ new Map();
  const ports = /* @__PURE__ */ new Set();
  let positions = {};
  let closed = [];
  let log = [];
  let alarm = true;
  let loaded = null;
  let timer = null;
  let timerMs = 0;
  let lastAwake = 0;
  let pricing = false;
  let detailing = false;
  let lastDetail = 0;
  let lastFollow = 0;
  let lastSell = 0;
  let lastSave = 0;
  let lastPriceOk = 0;
  function load() {
    loaded ??= (async () => {
      const d = await chrome.storage.local.get([POSITIONS, CLOSED, LOG, ALARM]);
      alarm = d[ALARM] !== false;
      positions = d[POSITIONS] ?? {};
      closed = d[CLOSED] ?? [];
      log = upgradeLog(d[LOG] ?? []);
      const s = (await chrome.storage.session.get(SESSION))[SESSION];
      for (const x of s ?? []) coins.set(x.a, { ...blank({ address: x.a, symbol: null, source: "gem" }), s: x.s, seen: x.seen });
    })();
    return loaded;
  }
  function blank(f) {
    return {
      ...f,
      s: { ticks: [], odd: null },
      dex: null,
      jup: null,
      detailAt: 0,
      changedAt: 0,
      checkedAt: 0,
      checking: false,
      sell: null,
      sellAskedAt: 0,
      call: { kind: "WAIT", rule: "wait", title: "Waiting for the first price.", reasons: [], events: [] },
      since: {},
      seen: {}
    };
  }
  async function refreshFollowed() {
    lastFollow = Date.now();
    const list = await deps.followed();
    const known2 = new Map(list.map((f) => [f.address, f]));
    const held = Object.entries(positions).map(([address, p]) => ({ ...known2.get(address) ?? { address, symbol: p.symbol }, source: "held" }));
    const want = [...held, ...list.filter((f) => !(f.address in positions))].slice(0, LIVE.maxCoins);
    const keep = new Set(want.map((f) => f.address));
    for (const a of coins.keys()) if (!keep.has(a)) coins.delete(a);
    for (const f of want) {
      const c = coins.get(f.address);
      if (c) Object.assign(c, { symbol: f.symbol ?? c.symbol, source: f.source, ...f.passes === void 0 ? {} : { passes: f.passes, blocker: f.blocker } });
      else coins.set(f.address, { ...blank(f), s: fromHistory(await deps.history(f.address), Date.now()) });
    }
  }
  function freshest(c) {
    if (c.dex && c.jup) return c.dex.at >= c.jup.at ? c.dex : c.jup;
    return c.dex ?? c.jup;
  }
  const mcapOf = (c) => freshest(c)?.mcap ?? null;
  async function pollPrices() {
    if (pricing || coins.size === 0) return;
    pricing = true;
    try {
      const got = await fetchLivePrices([...coins.keys()]);
      const now2 = Date.now();
      if (got) lastPriceOk = now2;
      for (const c of coins.values()) {
        const m = got?.get(c.address);
        const left = m?.launchPool === true && peekJupToken(c.address)?.graduated === true;
        if (left) c.dex = null;
        else if (m?.mcap && (!c.dex || c.dex.mcap !== m.mcap)) c.dex = { mcap: m.mcap, price: m.priceUsd, at: now2 };
        const j = peekJupToken(c.address);
        const fresh = j && j.at > c.detailAt ? j : null;
        if (fresh) {
          c.detailAt = fresh.at;
          c.symbol ??= fresh.symbol;
          if (fresh.marketCapUsd === null) c.jup = null;
          else if (!c.jup || c.jup.mcap !== fresh.marketCapUsd) c.jup = { mcap: fresh.marketCapUsd, price: fresh.priceUsd, at: fresh.at };
          if (fresh.marketCapUsd === null && fresh.graduated !== false && (fresh.liquidityUsd ?? 1e9) < 100) c.dex = null;
        }
        const mcap = mcapOf(c);
        const before2 = c.s.ticks[c.s.ticks.length - 1]?.mcap ?? null;
        if (mcap !== null && mcap !== before2) c.changedAt = now2;
        if (mcap === null && !fresh) continue;
        addTick(c.s, {
          t: now2,
          mcap,
          // On a bonding curve there is no pool that could be pulled.
          liquidity: fresh && fresh.graduated !== false ? fresh.liquidityUsd : null,
          holders: fresh?.holderCount ?? null,
          devPct: fresh?.devPct ?? null,
          buys: fresh?.m5.buys ?? null,
          sells: fresh?.m5.sells ?? null,
          netBuyers: fresh?.m5.netBuyers ?? null
        });
        const pos2 = positions[c.address];
        if (pos2 && mcap !== null && mcap > pos2.peakMcap && c.s.odd === null) pos2.peakMcap = mcap;
        const h = c.s.ticks;
        c.call = judge(h, { passes: c.passes ?? null, blocker: c.blocker, entryMcap: pos2?.entryMcap ?? null, peakMcap: pos2?.peakMcap ?? null });
        await maybeAlert(c, now2, mcap);
      }
      if (now2 - lastSave > 3e4) await save(now2);
    } finally {
      pricing = false;
    }
  }
  async function pollDetails() {
    if (detailing || coins.size === 0) return;
    detailing = true;
    lastDetail = Date.now();
    try {
      await primeJupTokens([...coins.keys()], true);
    } finally {
      detailing = false;
    }
  }
  function errands(now2) {
    if (![...coins.values()].some((c) => c.checking)) {
      const c = [...coins.values()].filter((x) => x.source !== "gem" && now2 - x.checkedAt > CHECK_EVERY_MS).sort((a, b) => a.checkedAt - b.checkedAt)[0];
      if (c) {
        c.checking = true;
        c.checkedAt = now2;
        void deps.check(c.address).then((r) => {
          if (r) Object.assign(c, r);
          else c.checkedAt = now2 - CHECK_EVERY_MS + 6e4;
        }).catch(() => void 0).finally(() => c.checking = false);
      }
    }
    if (now2 - lastSell < LIVE.sellSpacingMs) return;
    for (const c of coins.values()) {
      const pos2 = positions[c.address];
      if (!pos2 || now2 - c.sellAskedAt < LIVE.sellCheckEveryMs) continue;
      const j = peekJupToken(c.address);
      const mcap = mcapOf(c);
      if (!j?.priceUsd || mcap === null) continue;
      c.sellAskedAt = now2;
      lastSell = now2;
      const size = pos2.amountUsd ? Math.max(1, pos2.amountUsd * (mcap / pos2.entryMcap)) : EXIT_REALITY.referencePositionUsd;
      void fetchSellQuote(c.address, j.priceUsd, j.decimals, size).then((q) => {
        if (q) c.sell = { impactPct: q.priceImpactPct, at: Date.now() };
      });
      break;
    }
  }
  async function maybeAlert(c, now2, mcap) {
    const events = c.call.events;
    c.since = Object.fromEntries(events.map((e) => [e.rule, c.since[e.rule] ?? now2]));
    const fired = events.filter(({ rule }) => {
      const last = c.seen[rule];
      const quiet = last !== void 0 && now2 - last < LIVE.alertQuietMs;
      if (!quiet && now2 - c.since[rule] < (rule === "crash" ? LIVE.crashConfirmMs : LIVE.alertConfirmMs)) return false;
      c.seen[rule] = now2;
      return !quiet;
    });
    if (!fired.length) return;
    for (const e of fired) log.unshift({ id: `${c.address}-${e.rule}-${now2}`, address: c.address, symbol: c.symbol, kind: e.kind, rule: e.rule, title: e.why, at: now2, mcap: mcap ?? 0, after: {} });
    log = log.slice(0, LIVE.logMax);
    await chrome.storage.local.set({ [LOG]: log });
    if (c.source === "gem") return;
    const loud = fired.filter((e) => popsUp(e.rule));
    if (loud.length) deps.notify(`${c.address}-${loud[0].rule}`, `${CALL_META[loud[0].kind].label}: ${c.symbol ?? `${c.address.slice(0, 4)}\u2026`}`, `${loud.map((e) => e.why).join(" ")} Click to open.`, alarm && c.address in positions && loud.some((e) => e.kind !== "PROFIT"));
  }
  async function save(now2) {
    lastSave = now2;
    await chrome.storage.session.set({ [SESSION]: [...coins.values()].map((c) => ({ a: c.address, s: c.s, seen: c.seen })) });
    if (Object.keys(positions).length) await chrome.storage.local.set({ [POSITIONS]: positions });
  }
  function view() {
    const now2 = Date.now();
    const rows = [...coins.values()].map((c) => {
      const last = (k) => {
        for (let i = c.s.ticks.length - 1; i >= 0; i--) if (c.s.ticks[i][k] !== null) return c.s.ticks[i][k];
        return null;
      };
      const at = (k, ago) => c.s.ticks.find((x2) => x2[k] !== null && x2.t >= now2 - ago)?.[k] ?? null;
      const mcap = mcapOf(c);
      const h = last("holders");
      const h0 = at("holders", 10 * 6e4);
      const m0 = at("mcap", 10 * 6e4);
      const overMin = Math.min(10, Math.round((now2 - (c.s.ticks[0]?.t ?? now2)) / 6e4));
      const pos2 = positions[c.address];
      const x = pos2 && mcap !== null ? mcap / pos2.entryMcap : null;
      const j = peekJupToken(c.address);
      return {
        address: c.address,
        symbol: c.symbol,
        source: c.source,
        priceUsd: mcap === null ? null : freshest(c)?.price ?? null,
        mcap,
        move: mcap !== null && m0 && overMin >= 1 ? (mcap / m0 - 1) * 100 : null,
        overMin,
        holders: h,
        holdersMove: h !== null && h0 !== null ? h - h0 : null,
        buys: last("buys"),
        sells: last("sells"),
        devPct: last("devPct"),
        liquidity: last("liquidity"),
        curvePct: j?.graduated === false ? j.curveProgressPct : null,
        changedAt: c.changedAt || null,
        spark: sparkline(c.s),
        call: c.call,
        position: pos2 ? { ...pos2, x, valueUsd: pos2.amountUsd !== null && x !== null ? pos2.amountUsd * x : null } : null,
        sellImpactPct: c.sell && now2 - c.sell.at < 5 * 6e4 ? c.sell.impactPct : null
      };
    });
    rows.sort((a, b) => Number(b.position !== null) - Number(a.position !== null) || ORDER[a.call.kind] - ORDER[b.call.kind] || (b.mcap ?? 0) - (a.mcap ?? 0));
    return { at: now2, live: now2 - lastPriceOk < 1e4, coins: rows, alerts: log.slice(0, 12), score: scoreAlerts(log), closed: closed.slice(0, 50), alarm };
  }
  function broadcast() {
    const v = view();
    for (const p of ports) {
      try {
        p.postMessage(v);
      } catch {
        ports.delete(p);
      }
    }
  }
  function setClock() {
    const ms = ports.size > 0 ? LIVE.priceEveryMs : Object.keys(positions).length > 0 ? LIVE.guardEveryMs : 0;
    if (ms === timerMs) return;
    if (timer) clearInterval(timer);
    timerMs = ms;
    timer = ms ? setInterval(() => void beat().catch(warn), ms) : null;
  }
  async function beat() {
    const now2 = Date.now();
    if (now2 - lastAwake > 2e4) {
      lastAwake = now2;
      deps.stayAwake();
    }
    if (now2 - lastFollow > 1e4) await refreshFollowed();
    if (now2 - lastDetail > LIVE.detailEveryMs) void pollDetails();
    errands(now2);
    await pollPrices();
    broadcast();
  }
  function attach(port) {
    ports.add(port);
    port.onDisconnect.addListener(() => {
      ports.delete(port);
      if (ports.size === 0) {
        setClock();
        void save(Date.now());
      }
    });
    void load().then(() => {
      lastFollow = 0;
      setClock();
      return beat();
    }).catch(warn);
  }
  const warn = (e) => console.warn("[CRYPTO-KING] live view", e);
  const sleep2 = (ms) => new Promise((r) => setTimeout(r, ms));
  async function minute() {
    if (MOCK_MODE) return;
    await load();
    await scoreDue();
    setClock();
    if (timer) return;
    await refreshFollowed();
    if (coins.size === 0) return;
    for (let i = 0; i < 2 && ports.size === 0; i++) {
      if (i) await sleep2(LIVE.alertConfirmMs + 1500);
      await pollDetails();
      errands(Date.now());
      await pollPrices();
    }
    await save(Date.now());
  }
  async function scoreDue() {
    const now2 = Date.now();
    const due2 = log.map((e) => ({ e, d: dueCheck(e, now2) })).filter((x) => x.d !== null);
    if (!due2.length) return;
    const ask = [...new Set(due2.filter((x) => !x.d.missed).map((x) => x.e.address))].slice(0, 100);
    const got = ask.length ? await deps.measure(ask) : /* @__PURE__ */ new Map();
    for (const { e, d } of due2) {
      const m = got.get(e.address);
      if (d.missed || e.mcap <= 0) e.after[String(d.min)] = null;
      else if (m?.dead) e.after[String(d.min)] = 0;
      else if (m?.mcap) e.after[String(d.min)] = m.mcap / e.mcap;
    }
    await chrome.storage.local.set({ [LOG]: log });
  }
  return {
    attach,
    minute,
    async setAlarm(on) {
      await load();
      alarm = on;
      await chrome.storage.local.set({ [ALARM]: on });
    },
    async setPosition(address, symbol, entryMcap, amountUsd) {
      await load();
      const old = positions[address];
      positions[address] = { symbol: symbol ?? old?.symbol ?? null, entryMcap, amountUsd, at: old?.at ?? Date.now(), peakMcap: Math.max(entryMcap, old?.entryMcap === entryMcap ? old.peakMcap : 0) };
      await chrome.storage.local.set({ [POSITIONS]: positions });
      setClock();
      await refreshFollowed();
    },
    async closePosition(address) {
      await load();
      const p = positions[address];
      if (!p) return;
      const c = coins.get(address);
      const mcap = c ? mcapOf(c) : null;
      closed.unshift({ address, symbol: p.symbol, entryMcap: p.entryMcap, exitMcap: mcap, amountUsd: p.amountUsd, openedAt: p.at, closedAt: Date.now() });
      closed = closed.slice(0, 200);
      delete positions[address];
      await chrome.storage.local.set({ [POSITIONS]: positions, [CLOSED]: closed });
      setClock();
      await refreshFollowed();
    },
    async snapshot() {
      await load();
      if (!coins.size) await refreshFollowed();
      return view();
    }
  };
}

// lib/outcomeLedger.ts
function classifyOutcome(baselineMcap, nowMcap, isDead, t = OUTCOME_LEDGER) {
  if (isDead) return "RUGGED";
  if (baselineMcap === null || nowMcap === null || baselineMcap <= 0) return "PENDING";
  const ratio = nowMcap / baselineMcap;
  if (ratio <= t.ruggedRatio) return "RUGGED";
  if (ratio <= t.fadedRatio) return "FADED";
  if (ratio >= t.winnerRatio) return "WINNER";
  return "SURVIVED";
}
function computeAccuracy(entries) {
  const defs = [
    { band: "80\u2013100% (gem grade)", min: 80, max: 101 },
    { band: "60\u201379% (strong)", min: 60, max: 80 },
    { band: "40\u201359% (mixed)", min: 40, max: 60 },
    { band: "0\u201339% (weak/avoid)", min: 0, max: 40 }
  ];
  let pending = 0;
  let totalChecked = 0;
  const bands = defs.map((d) => ({
    band: d.band,
    total: 0,
    rugged: 0,
    faded: 0,
    survived: 0,
    winners: 0,
    survivalPct: 0
  }));
  for (const e of entries) {
    if (!e.outcome || e.outcome === "PENDING" || e.grade === null) {
      pending++;
      continue;
    }
    const i = defs.findIndex((d) => e.grade >= d.min && e.grade < d.max);
    if (i < 0) continue;
    const b = bands[i];
    b.total++;
    totalChecked++;
    if (e.outcome === "RUGGED") b.rugged++;
    else if (e.outcome === "FADED") b.faded++;
    else if (e.outcome === "SURVIVED") b.survived++;
    else if (e.outcome === "WINNER") b.winners++;
  }
  for (const b of bands) {
    b.survivalPct = b.total > 0 ? Math.round((b.total - b.rugged) / b.total * 100) : 0;
  }
  return { bands, totalChecked, pending };
}
function computeLongHoldAccuracy(entries, days) {
  const tiers = ["CANDIDATE", "WATCH", "WEAK", "NOT_A_HOLD"];
  const rows = [];
  for (const tier of tiers) {
    for (const day of days) {
      const done = entries.filter((e) => e.tier === tier).map((e) => ({ e, o: e.outcomes[String(day)] })).filter((x) => x.o && x.o.outcome !== "PENDING");
      const multiples = done.map((x) => x.o.mcap !== null && x.e.baselineMcap > 0 ? x.o.mcap / x.e.baselineMcap : x.o.outcome === "RUGGED" ? 0 : null).filter((m) => m !== null).sort((a, b) => a - b);
      rows.push({
        tier,
        day,
        checked: done.length,
        survived: done.filter((x) => x.o.outcome === "SURVIVED" || x.o.outcome === "WINNER").length,
        winners: done.filter((x) => x.o.outcome === "WINNER").length,
        medianMultiple: multiples.length ? median(multiples) : null
      });
    }
  }
  return rows;
}
function median(sorted) {
  const m = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
}

// lib/geckoClient.ts
var BASE58_RE3 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
async function fetchDailyCandles(poolAddress, days = GECKO.historyDays) {
  if (MOCK_MODE || !GECKO.enabled || !BASE58_RE3.test(poolAddress)) return null;
  const url = `${GECKO.baseUrl}/networks/solana/pools/${poolAddress}/ohlcv/day?aggregate=1&limit=${days}&currency=usd`;
  return parseCandles(await fetchJson(url, void 0, { missOk: true }));
}
async function fetchHourlyCandles(poolAddress) {
  if (MOCK_MODE || !GECKO.enabled || !BASE58_RE3.test(poolAddress)) return null;
  return parseCandles(await fetchJson(`${GECKO.baseUrl}/networks/solana/pools/${poolAddress}/ohlcv/hour?aggregate=1&limit=1000&currency=usd`, void 0, { missOk: true }));
}
function parseCandles(json) {
  const list = pick(json, ["data.attributes.ohlcv_list"]);
  if (!Array.isArray(list)) return null;
  const out = [];
  for (const row of list) {
    if (!Array.isArray(row) || row.length < 6) continue;
    const [t, o, h, l, c, v] = row.map((x) => asNumber(x));
    if (t === null || o === null || h === null || l === null || c === null || v === null) continue;
    if (h <= 0 || l <= 0 || c <= 0) continue;
    out.push({ t, o, h, l, c, v });
  }
  if (out.length === 0) return null;
  out.sort((a, b) => a.t - b.t);
  const byDay = /* @__PURE__ */ new Map();
  for (const k of out) byDay.set(k.t, k);
  return [...byDay.values()];
}

// lib/pastRun.ts
var CRASHED_BELOW = 0.35;
function pastRun(candles, priceUsd, mcap) {
  if (!candles?.length || !priceUsd || !mcap) return null;
  let high = 0;
  let worst = 1;
  for (const k of candles) {
    high = Math.max(high, k.o, k.c);
    worst = Math.min(worst, k.c / high);
  }
  high = Math.max(high, priceUsd);
  return { highMcap: high / priceUsd * mcap, worstLeft: Math.min(worst, priceUsd / high) };
}
var ofHigh = (past, mcap) => past && mcap !== null ? Math.min(1, mcap / past.highMcap) : null;
var crashed = (past, mcap) => (ofHigh(past, mcap) ?? 1) < CRASHED_BELOW;
function toDaily(hours) {
  const days = /* @__PURE__ */ new Map();
  for (const k of hours) {
    const t = Math.floor(k.t / 86400) * 86400;
    const d = days.get(t);
    if (!d) days.set(t, { ...k, t });
    else {
      d.h = Math.max(d.h, k.h);
      d.l = Math.min(d.l, k.l);
      d.c = k.c;
      d.v += k.v;
    }
  }
  return [...days.values()];
}

// lib/socials.ts
var RESERVED_X = /* @__PURE__ */ new Set(["i", "home", "search", "explore", "intent", "share", "hashtag", "settings", "messages", "notifications"]);
var FAMOUS_X = /* @__PURE__ */ new Set(["elonmusk", "realdonaldtrump", "potus", "whitehouse", "x", "grok", "pumpdotfun", "solana", "toly", "cz_binance", "vitalikbuterin", "openai", "nasa", "a1lon9"]);
var SHARED_HOSTS = /(^|\.)(x\.com|twitter\.com|t\.me|telegram\.(me|org)|youtube\.com|youtu\.be|tiktok\.com|instagram\.com|facebook\.com|reddit\.com|wikipedia\.org|google\.com|medium\.com|discord\.(gg|com)|pump\.fun|dexscreener\.com|dextools\.io|gmgn\.ai|solscan\.io|birdeye\.so|jup\.ag|truthsocial\.com|twitch\.tv|change\.org|flightradar24\.com|polymarket\.com|bloomberg\.com|reuters\.com|bbc\.(com|co\.uk)|cnn\.com|yahoo\.com|gov|gov\.uk)$/i;
function parse(url) {
  if (!url) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    return u.hostname.includes(".") ? u : null;
  } catch {
    return null;
  }
}
var norm = (s) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
function ownX(url, symbol, name) {
  const u = parse(url);
  if (!u || !/(^|\.)(x|twitter)\.com$/i.test(u.hostname)) return null;
  const [first, second, third] = u.pathname.split("/").filter(Boolean);
  if (!first) return null;
  if (first === "i" && second === "communities" && third) return `https://x.com/i/communities/${third}`;
  const handle2 = first.replace(/^@/, "").toLowerCase();
  if (RESERVED_X.has(handle2) || FAMOUS_X.has(handle2) || !/^\w{1,15}$/.test(handle2)) return null;
  if (second) {
    const h = norm(handle2);
    const mine = [norm(symbol), norm(name)].some((n) => n.length >= 3 && h.includes(n));
    if (!mine) return null;
  }
  return `https://x.com/${first.replace(/^@/, "")}`;
}
function ownWebsite(url) {
  const u = parse(url);
  if (!u || SHARED_HOSTS.test(u.hostname)) return null;
  const parts = u.pathname.split("/").filter(Boolean);
  if (parts.length > 1 || (parts[0]?.length ?? 0) > 24) return null;
  return u.href;
}
function ownTelegram(url) {
  const u = parse(url);
  return u && /(^|\.)(t|telegram)\.me$/i.test(u.hostname) && u.pathname.length > 1 ? u.href : null;
}
var hasOwnXAccount = (url) => Boolean(url) && !/\/status\//.test(url);

// lib/activity.ts
function priceMove(change24h, ageHours) {
  if (change24h === null) return null;
  const x = 1 + change24h / 100;
  const size = x >= 3 ? `${x >= 10 ? Math.round(x).toLocaleString("en-US") : x.toFixed(1)}\xD7` : `${change24h >= 0 ? "+" : ""}${Math.round(change24h)}%`;
  return `${size} ${ageHours !== null && ageHours < 24 ? "since launch" : "in 24h"}`;
}
function assessFlow(volume24h, liquidity, a, t = ACTIVITY) {
  const volLiq = volume24h !== null && liquidity ? volume24h / liquidity : null;
  const people = a?.organicBuyers24h ?? null;
  if (volLiq !== null && volLiq > t.churnVolLiq && people !== null && people < t.fakeMaxPeople) {
    return {
      verdict: "fake",
      volLiq,
      note: `Volume is ${Math.round(volLiq)}\xD7 its liquidity but only ${people} real ${people === 1 ? "person" : "people"} bought in 24h \u2014 bots trading with themselves.`
    };
  }
  if (volLiq !== null && people === null && volLiq > t.extremeVolLiq) {
    return { verdict: "fake", volLiq, note: `Volume is ${Math.round(volLiq)}\xD7 its liquidity \u2014 almost certainly wash-traded.` };
  }
  if (people === null) return { verdict: "unknown", volLiq, note: null };
  return people >= t.realMinPeople ? { verdict: "real", volLiq, note: null } : { verdict: "thin", volLiq, note: null };
}
function holderPace(holderCount, ageHours, a) {
  if (holderCount === null) return null;
  if (ageHours !== null && ageHours < 1) return holderCount / Math.max(ageHours, 1 / 12);
  const added = (change) => change == null || change <= -100 ? null : holderCount - holderCount / (1 + change / 100);
  return added(a?.holderChange1h);
}
var madeUpCrowd = (holders, realBuyers24h, ageHours) => holders !== null && holders >= 1e3 && !!realBuyers24h && realBuyers24h / holders < 3e-3 && ageHours !== null && ageHours <= 72;
var crowdNote = (holders, realBuyers24h) => `${holders.toLocaleString("en-US")} holders but only ${realBuyers24h} real ${realBuyers24h === 1 ? "buyer" : "buyers"} in 24h: the crowd looks bot-made.`;

// lib/capCurve.ts
function capCurve(raw, ceiling) {
  if (ceiling >= 100) return raw;
  const knee = ceiling * 0.7;
  if (raw <= knee) return raw;
  return knee + (ceiling - knee) * ((Math.min(raw, 100) - knee) / (100 - knee));
}

// lib/liveState.ts
function assessLiveState(market, t = LIVE_STATE) {
  if (!market) return { state: "UNKNOWN", reasons: ["No market data."] };
  const reasons = [];
  const { priceChange1h: h1, priceChange6h: h6, priceChange24h: h24, liquidityEur: liq, marketCapEur: mcap } = market;
  const haveMomentum = h1 !== null || h6 !== null || h24 !== null;
  let dead = false;
  if (liq !== null && liq < t.deadLiquidityUsd && (mcap === null || mcap > t.deadLiquidityUsd)) {
    dead = true;
    reasons.push(`Liquidity is only $${Math.round(liq)} \u2014 effectively pulled; you could not exit.`);
  }
  if (h24 !== null && h24 <= t.deadDropPct) {
    dead = true;
    reasons.push(`Price down ${Math.abs(Math.round(h24))}% in 24h \u2014 this already collapsed.`);
  }
  if (h6 !== null && h6 <= t.deadDropPct) {
    dead = true;
    reasons.push(`Price down ${Math.abs(Math.round(h6))}% in 6h \u2014 collapse in progress/complete.`);
  }
  if (dead) return { state: "DEAD", reasons };
  const m5 = market.priceChange5m ?? null;
  if (m5 !== null && m5 <= t.dumpingDrop5mPct) reasons.push(`Price down ${Math.abs(Math.round(m5))}% in the last 5 minutes \u2014 falling fast.`);
  if (h1 !== null && h1 <= t.dumpingDropPct) {
    reasons.push(`Price down ${Math.abs(Math.round(h1))}% in the last hour \u2014 actively dumping.`);
  }
  if (h6 !== null && h6 <= t.dumpingDropPct) {
    reasons.push(`Price down ${Math.abs(Math.round(h6))}% in 6h \u2014 sustained bleed.`);
  }
  const { buys1h: buys, sells1h: sells } = market;
  if (buys !== null && sells !== null && buys + sells >= t.minTxnsForFlow && sells > buys * t.sellDominanceRatio) {
    reasons.push(`Sells dominating (${sells} sells vs ${buys} buys in 1h) \u2014 holders exiting.`);
  }
  if (reasons.length > 0) return { state: "DUMPING", reasons };
  if (!haveMomentum) return { state: "UNKNOWN", reasons: ["No price-momentum data yet (unlisted/too fresh)."] };
  return { state: "HEALTHY", reasons: [] };
}

// lib/youth.ts
var SETTLE_HOURS = 12;
var TOO_NEW_META = { label: "\u23F3 TOO NEW", color: "#6b2a2a", textColor: "#ffd9d9" };
function youth(ageMinutes) {
  if (ageMinutes === null || ageMinutes >= SETTLE_HOURS * 60) return null;
  const age = ageMinutes < 60 ? `${Math.max(1, Math.round(ageMinutes))} min old` : `${(ageMinutes / 60).toFixed(1)}h old`;
  return ageMinutes < 180 ? { ceiling: 15, headline: `Only ${age}. We followed 206 coins this young for a day: 95% lost over 80% and none went up.` } : { ceiling: 35, headline: `Only ${age}. Of the 8 coins this age we followed for a day, 4 lost half or more and 2 lost over 80%. Wait until it is ${SETTLE_HOURS} hours old.` };
}
var settled = (ageHours) => ageHours !== null && ageHours >= SETTLE_HOURS;

// lib/earlyGem.ts
var acc = (max) => ({ score: 0, max, good: [], bad: [], unknown: [] });
function stageForAge(ageHours) {
  if (ageHours === null || ageHours < 24) return "SEED";
  return ageHours < 72 ? "SPROUT" : "ROOTED";
}
function assessEarlyGem(a, risk, x, t = EARLY_GEM) {
  const dq = [];
  let softOnly = true;
  const hard = (msg) => {
    dq.push(msg);
    softOnly = false;
  };
  const m = a.mint;
  const L = a.launch;
  const onCurve = L?.bondingCurveComplete === false;
  const mcap = a.market?.marketCapEur ?? null;
  const liq = a.market?.liquidityEur ?? null;
  if (m?.mintAuthorityActive === true) hard("Mint authority active \u2014 supply can be inflated.");
  if (m?.freezeAuthorityActive === true) hard("Freeze authority active \u2014 wallets can be frozen.");
  if (m?.permanentDelegateActive || m?.nonTransferable || m?.defaultAccountFrozen || m?.transferHookActive) {
    hard("Token-2022 trap extension present.");
  }
  if (a.market?.sellSimulation?.ok === false) hard("Simulated sell fails \u2014 honeypot.");
  if (a.audit?.rugged === true) hard("Marked as RUGGED by RugCheck.");
  const bundled = a.holders?.bundledLaunchPct ?? null;
  if (bundled !== null && bundled > t.maxInsiderPct) hard(`Insider-linked wallets hold ${bundled.toFixed(0)}% \u2014 a bundled launch.`);
  const lp = a.market?.lpStatus ?? "unknown";
  if (!onCurve && (lp === "unlocked" || lp === "deployer_held")) hard("Liquidity can be pulled (LP not burned/locked).");
  if (a.ownPool === true && lp === "unknown" && (a.identity.ageMinutes ?? 0) < t.ownPoolRiskHours * 60) {
    dq.push("Not from a launchpad: the dev opened this pool and can pull the money out. Click for the full check to see if it is locked.");
  }
  if (L?.bannedOnPlatform === true) hard("Banned on its own launchpad.");
  const farmer = risk.reasons.some((r) => /^Serial launcher/.test(r.text));
  const dev = a.holders?.devHoldsPct ?? null;
  if (dev !== null && dev > t.maxDevPct) hard(`Dev holds ${dev.toFixed(1)}% \u2014 they'd be selling into your hold.`);
  const whale = a.holders?.largestNonLpWalletPct ?? null;
  if (whale !== null && whale > t.maxLargestWalletPct) hard(`One wallet already holds ${whale.toFixed(1)}%.`);
  const top10 = a.holders?.top10Pct ?? null;
  if (top10 !== null && top10 > t.maxTop10Pct) hard(`Top 10 wallets hold ${top10.toFixed(0)}% \u2014 snipers/insiders own it.`);
  if (a.suspicious === true) hard("Flagged as suspicious by Jupiter.");
  if (L?.mayhem === true) {
    hard("pump.fun's Mayhem bot holds half the supply and is moving the price \u2014 the market cap isn't real demand yet.");
  }
  const flow = assessFlow(a.market?.volume24hEur ?? null, liq, a.activity);
  if (flow.verdict === "fake") hard(flow.note);
  const crowd = { h: a.holders?.holderCount ?? null, real: a.activity?.organicBuyers24h ?? null };
  if (madeUpCrowd(crowd.h, crowd.real, a.identity.ageMinutes === null ? null : a.identity.ageMinutes / 60)) dq.push(crowdNote(crowd.h, crowd.real));
  const peak = Math.max(0, ...x.history.map((h) => h.mcap ?? 0));
  const span = x.history.length ? (x.now ?? Date.now()) - x.history[0].at : 0;
  const trend = span >= t.minTrendMinutes * 6e4;
  const best = Math.max(trend ? peak : 0, a.past?.highMcap ?? 0);
  const fromPeak = best > 0 && mcap !== null ? Math.min(1, mcap / best) : null;
  const fell = crashed(a.past, mcap);
  const live2 = assessLiveState(a.market);
  if (live2.state === "DEAD") hard(`Already rugged/dead \u2014 ${live2.reasons[0] ?? "market collapsed."}`);
  if (live2.state === "DUMPING") dq.push(`Dumping right now \u2014 ${live2.reasons[0] ?? "falling hard."}`);
  const ageHours = a.identity.ageMinutes !== null ? a.identity.ageMinutes / 60 : null;
  const holders = a.holders?.holderCount ?? null;
  const act = a.activity ?? null;
  const cm = acc(25);
  const so = a.socials;
  const has = { site: Boolean(so?.website), x: hasOwnXAccount(so?.twitter), tg: Boolean(so?.telegram) };
  if (has.site) cm.score += 6;
  if (has.x) cm.score += 5;
  if (has.tg) cm.score += 4;
  if (has.site && has.x && has.tg) cm.good.push("Website, X and Telegram \u2014 a team that intends to stay.");
  else if (has.site && has.x) cm.good.push("Has a website and X.");
  else if (!has.site && !has.x && !has.tg) cm.bad.push("No website, X or Telegram of its own \u2014 nowhere for a community to form.");
  else cm.bad.push(`Missing ${[!has.site && "website", !has.x && "X", !has.tg && "Telegram"].filter(Boolean).join(", ")}.`);
  if (so?.twitter && !has.x) cm.bad.push("Its X link is just somebody's post, not an account run by this coin.");
  if (holders === null) cm.unknown.push("holder count");
  else {
    cm.score += holders >= 1e3 ? 10 : holders >= 500 ? 8 : holders >= 250 ? 6 : holders >= 100 ? 4 : holders >= 40 ? 2 : 0;
    if (holders >= 250) cm.good.unshift(`${holders.toLocaleString("en-US")} holders.`);
    else if (holders < 40) cm.bad.push(`Only ${holders} holders so far.`);
  }
  const fl = acc(30);
  const tooFew = holders !== null && holders < t.minHoldersForSpread;
  if (top10 === null || tooFew) fl.unknown.push("top-10 concentration");
  else {
    fl.score += top10 <= 15 ? 11 : top10 <= 20 ? 9 : top10 <= 25 ? 6 : top10 <= 30 ? 3 : 0;
    (top10 <= 22 ? fl.good : fl.bad).push(`Top 10 wallets hold ${top10.toFixed(1)}% (pool excluded).`);
  }
  if (whale === null) fl.unknown.push("largest single wallet (full check)");
  else fl.score += whale <= 3 ? 7 : whale <= 4 ? 5 : whale <= 6 ? 2 : 0;
  if (dev === null || tooFew) fl.unknown.push("dev holdings");
  else {
    fl.score += dev <= 0.5 ? 6 : dev <= 2 ? 4 : dev <= t.maxDevPct ? 2 : 0;
    if (dev <= 0.5) fl.good.push("Dev holds almost nothing \u2014 no team bag over your head.");
  }
  const d = a.deployer;
  if (d?.viaService) fl.unknown.push("dev's launch history (made with a launch service, so the real dev is hidden)");
  else if (d?.priorLaunches == null) fl.unknown.push("dev's launch history");
  else if (d.priorLaunches === 0) {
    fl.score += 4;
    fl.good.push("Dev's first coin \u2014 not a launch farm.");
  } else if ((d.graduatedLaunches ?? 0) / d.priorLaunches >= 0.3) {
    fl.score += 6;
    fl.good.push(`Dev has a track record \u2014 ${d.graduatedLaunches} of ${d.priorLaunches} earlier coins graduated.`);
  } else fl.bad.push(`Dev launched ${d.priorLaunches.toLocaleString("en-US")} coins before; ${d.graduatedLaunches ?? 0} graduated.`);
  if (a.market?.pricedIn) fl.bad.push(`Its pool is priced in ${a.market.pricedIn}, not SOL: if ${a.market.pricedIn} falls, this coin falls with it.`);
  const mo = acc(30);
  const prog = L?.curveProgressPct ?? null;
  if (L?.bondingCurveComplete === true) {
    const took = L.graduatedAfterMinutes ?? null;
    if (took !== null && took < t.instantGraduationMinutes) {
      mo.bad.push(`Filled its whole bonding curve in ${took < 1 ? `${Math.max(1, Math.round(took * 60))} seconds` : `${took.toFixed(1)} minutes`}: that is bots or insiders, not a crowd.`);
    } else {
      mo.score += 8;
      mo.good.push("Graduated off its bonding curve.");
    }
  } else if (prog === null) mo.unknown.push("curve progress");
  else {
    mo.score += prog >= 60 ? 7 : prog >= 35 ? 5 : prog >= 15 ? 3 : prog >= 6 ? 1 : 0;
    if (prog >= 35) mo.good.push(`${prog.toFixed(0)}% of the way to graduating${ageHours !== null ? ` after ${fmtAge(ageHours)}` : ""}.`);
    else if (prog < 6 && ageHours !== null && ageHours > 0.25) mo.bad.push(`Stalling \u2014 ${prog.toFixed(0)}% of the curve after ${fmtAge(ageHours)}.`);
  }
  const people = act?.organicBuyers1h ?? null;
  const net = act?.netBuyers1h ?? null;
  if (people === null) {
    mo.unknown.push("real buyers (bots excluded)");
    if (net !== null) {
      mo.score += net >= 100 ? 8 : net >= 40 ? 6 : net >= 15 ? 4 : net >= 5 ? 1 : 0;
      if (net >= 40) mo.good.push(`${net.toLocaleString("en-US")} more wallets buying than selling this hour.`);
      else if (net < 5 && ageHours !== null && ageHours > 0.08) mo.bad.push("Almost nobody is buying and holding it.");
    }
  } else {
    mo.score += people >= 25 ? 10 : people >= 12 ? 8 : people >= 5 ? 5 : people >= 2 ? 2 : 0;
    if (people >= 12) mo.good.push(`${people} real people (not bots) bought in the last hour.`);
    else if (people === 0) mo.bad.push("No real buyers in the last hour.");
  }
  const pace = holderPace(holders, ageHours, act);
  if (pace === null) mo.unknown.push("holder growth");
  else {
    mo.score += pace >= t.strongHoldersPerHour * 4 ? 8 : pace >= t.strongHoldersPerHour ? 6 : pace >= t.okHoldersPerHour ? 3 : pace > 0 ? 1 : 0;
    if (pace >= t.strongHoldersPerHour)
      mo.good.push(
        ageHours !== null && ageHours < 0.5 && holders !== null ? `${holders.toLocaleString("en-US")} holders in its first ${Math.max(1, Math.round(ageHours * 60))} min.` : `Gaining about ${Math.round(pace).toLocaleString("en-US")} holders an hour.`
      );
    else if (pace < 0) mo.bad.push("Losing holders this hour.");
  }
  const buys = a.market?.buys1h ?? null;
  const sells = a.market?.sells1h ?? null;
  if (buys !== null && sells !== null && buys + sells >= 10) {
    if (buys >= sells) mo.score += 4;
    else if (sells > buys * 1.3) mo.bad.push(`More selling than buying this hour (${sells} vs ${buys}).`);
  }
  const cv = acc(15);
  const ch24 = act?.holderChange24h ?? null;
  if (ageHours !== null && ageHours >= 24 && ch24 !== null) {
    cv.score += ch24 >= 20 ? 6 : ch24 >= 5 ? 4 : ch24 >= 0 ? 2 : 0;
    if (ch24 >= 5) cv.good.push(`Holders up ${ch24.toFixed(0)}% in 24h.`);
    else if (ch24 < -3) cv.bad.push(`Holders down ${Math.abs(ch24).toFixed(0)}% in 24h \u2014 people are leaving.`);
  } else if (trend && holders !== null && x.history[0].holders) {
    const first = x.history[0].holders;
    const grew = (holders / first - 1) * 100;
    cv.score += grew >= 20 ? 6 : grew >= 5 ? 4 : grew >= 0 ? 2 : 0;
    const over = fmtAge(span / 36e5);
    if (grew >= 5) cv.good.push(`Still growing: ${first.toLocaleString("en-US")} \u2192 ${holders.toLocaleString("en-US")} holders over ${over}.`);
    else if (grew < -3) {
      const msg = `Holders leaving: ${first.toLocaleString("en-US")} \u2192 ${holders.toLocaleString("en-US")} over ${over}.`;
      cv.bad.push(msg);
      if (grew <= -t.maxHolderLossPct) dq.push(msg);
    }
  } else cv.unknown.push("holder trend");
  const held = heldThroughDip(x.history);
  if (fell) cv.bad.push(`Already crashed once: ${Math.round((1 - fromPeak) * 100)}% below its high.`);
  else if (held === null) cv.unknown.push("reaction to its first dip");
  else if (held) {
    cv.score += 5;
    cv.good.push("Holders stayed through a 25%+ dip \u2014 they didn't panic.");
  } else cv.bad.push("Holders sold out on the first dip.");
  if (fromPeak === null) cv.unknown.push("trend since first sight");
  else if (fromPeak >= 0.6) cv.score += 4;
  else if (fromPeak >= 0.4) cv.score += 1;
  else if (!fell) cv.bad.push(`${Math.round((1 - fromPeak) * 100)}% below its high.`);
  const parts = [
    ["community", "Community", cm],
    ["fairLaunch", "Fair launch", fl],
    ["momentum", "Real momentum", mo],
    ["conviction", "Holder conviction", cv]
  ];
  const pillars = parts.map(([key, label, p]) => ({
    key,
    label,
    score: Math.min(p.max, Math.max(0, p.score)),
    max: p.max,
    good: p.good,
    bad: p.bad,
    unknown: p.unknown
  }));
  const falling = (a.market?.priceChange24h ?? 0) <= -t.fallingPct;
  const tooNew = ageHours !== null && ageHours * 60 < t.minAgeToPassMinutes;
  const total = pillars.reduce((s, p) => s + p.score, 0);
  const raw = tooNew ? Math.min(total, t.promisingScore - 1) : total;
  const young = youth(a.identity.ageMinutes);
  const limit = Math.min(young?.ceiling ?? (ageHours === null ? 35 : 100), dq.length > 0 ? 30 : 100);
  const score = Math.round(capCurve(raw, limit));
  const coreVerified = m?.mintAuthorityActive === false && m?.freezeAuthorityActive === false && top10 !== null && whale !== null;
  let verdict;
  if (risk.insufficientData) verdict = "NO_DATA";
  else if (dq.length > 0) verdict = "REJECT";
  else if (raw >= t.promisingScore && !settled(ageHours)) verdict = "TOO_NEW";
  else if (score >= t.strongScore && coreVerified && !farmer && !falling) verdict = "STRONG";
  else if (score >= t.promisingScore) verdict = "PROMISING";
  else verdict = "WEAK";
  return {
    stage: stageForAge(ageHours),
    verdict,
    score: verdict === "NO_DATA" ? null : score,
    raw: verdict === "NO_DATA" ? null : raw,
    pillars,
    disqualifiers: dq,
    hardBreak: dq.length > 0 && !softOnly,
    // Evidence of people first — it's what the one-line summary shows.
    strengths: [...mo.good, ...cv.good, ...cm.good, ...fl.good],
    concerns: [...young ? [young.headline] : ageHours === null ? ["Its age is not known, so it cannot pass."] : [], ...tooNew ? ["Under 3 minutes old \u2014 the first buyers are mostly bots. Re-measured shortly."] : [], ...falling ? [`Down ${Math.abs(Math.round(a.market?.priceChange24h ?? 0))}% in 24h \u2014 wait for it to hold a level.`] : [], ...pillars.flatMap((p) => p.bad)],
    unverified: pillars.flatMap((p) => p.unknown),
    ageHours,
    curveProgressPct: prog
  };
}
function heldThroughDip(h) {
  let peakMcap = 0;
  let peakHolders = null;
  for (const s of h) {
    if (s.mcap === null) continue;
    if (s.mcap > peakMcap) {
      peakMcap = s.mcap;
      peakHolders = s.holders;
      continue;
    }
    if (s.mcap <= peakMcap * 0.75 && peakHolders !== null && s.holders !== null) {
      return s.holders >= peakHolders * 0.97;
    }
  }
  return null;
}
function computeGemPortfolio(gems, horizonsDays, now2 = Date.now()) {
  return horizonsDays.map((days) => {
    const ms = days * 864e5;
    const eligible = gems.filter((g) => now2 - g.spottedAt >= ms && g.spottedMcap > 0);
    const results = [];
    for (const g of eligible) {
      const target = g.spottedAt + ms;
      const tol = Math.max(6 * 36e5, ms / 4);
      let best = null;
      for (const s of g.snapshots) {
        if (Math.abs(s.at - target) <= tol && (!best || Math.abs(s.at - target) < Math.abs(best.at - target))) best = s;
      }
      if (!best) continue;
      if (best.dead) results.push({ mult: 0, dead: true, sym: g.symbol });
      else if (best.mcap !== null) results.push({ mult: best.mcap / g.spottedMcap, dead: false, sym: g.symbol });
    }
    const mults = results.map((r) => r.mult).sort((a, b) => a - b);
    const top = results.reduce((b, r) => !b || r.mult > b.mult ? r : b, null);
    return {
      horizonDays: days,
      eligible: eligible.length,
      measured: results.length,
      alive: results.filter((r) => !r.dead && r.mult >= 0.1).length,
      portfolioMultiple: mults.length ? mults.reduce((s, v) => s + v, 0) / mults.length : null,
      medianMultiple: mults.length ? median2(mults) : null,
      bestMultiple: top ? top.mult : null,
      bestSymbol: top ? top.sym : null
    };
  });
}
function median2(sorted) {
  const k = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[k] : (sorted[k - 1] + sorted[k]) / 2;
}
function fmtAge(h) {
  return h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${h.toFixed(1)}h` : `${Math.floor(h / 24)} days`;
}

// lib/health.ts
var RPC_HOST = /solana\.com$|helius-rpc\.com$/;
var WINDOW = 8;
function statusOf(all2) {
  const recent = all2.slice(-WINDOW);
  if (recent.length === 0) return "idle";
  const ok = recent.filter(Boolean).length;
  if (ok === 0) return recent.length >= 3 ? "down" : "degraded";
  return ok / recent.length >= 0.7 ? "ok" : "degraded";
}
function summarizeHealth(raw) {
  const rank = { ok: 3, degraded: 2, down: 1, idle: 0 };
  const host = (h) => raw.find((r) => r.key === h);
  const recentOf = (keys) => keys.flatMap((k) => k.recent);
  const row = (id, label, recent, note = null) => ({
    id,
    label,
    status: statusOf(recent),
    note
  });
  const jup = raw.filter((r) => r.key === "lite-api.jup.ag" || r.key === "api.jup.ag");
  const jupStatus = jup.length ? jup.map((r) => statusOf(r.recent)).sort((a, b) => rank[b] - rank[a])[0] : "idle";
  const rpcHosts = raw.filter((r) => {
    const [h, method] = r.key.split(" ");
    return method !== void 0 && method !== "getTokenLargestAccounts" && RPC_HOST.test(h);
  });
  const holderRpc = raw.filter((r) => r.key.endsWith(" getTokenLargestAccounts"));
  const rug = host("api.rugcheck.xyz");
  const perEndpoint = holderRpc.map((k) => k.blocked ? "down" : statusOf(k.recent));
  const holderRpcStatus = perEndpoint.length ? perEndpoint.reduce((best, cur) => rank[cur] > rank[best] ? cur : best, "idle") : "idle";
  const rugStatus = statusOf(rug?.recent ?? []);
  const holderStatus = rank[holderRpcStatus] >= rank[rugStatus] ? holderRpcStatus : rugStatus;
  const holderNote = holderStatus === "down" || holderStatus === "degraded" ? 'Wallet-level holder checks are failing, so full checks will read "not verified". A free Helius key (toolbar icon \u2192 Turbo) fixes this.' : null;
  const launchNote = jupStatus === "down" ? "The launch source (Jupiter) is not answering. New coins resume automatically when it does." : null;
  return [
    { id: "launches", label: "Launches & prices", status: jupStatus, note: launchNote },
    { id: "holders", label: "Holders", status: holderStatus, note: holderNote },
    row("audit", "Rug audit", rug?.recent ?? []),
    // Only shown when the user has added their own RPC / Helius key.
    ...rpcHosts.length ? [row("chain", "Helius RPC", recentOf(rpcHosts))] : [],
    row("pools", "Pools", host("api.dexscreener.com")?.recent ?? []),
    row("history", "History", host("api.geckoterminal.com")?.recent ?? [])
  ];
}

// lib/picks.ts
var HOLDERS_KEPT_MIN = 0.85;
function whyHidden(p, live2, crowd = null) {
  if (crowd && madeUpCrowd(crowd.holders, crowd.realBuyers24h, p.ageHours)) return "bots";
  if (live2 && !live2.pass) return "falling";
  if ((p.holdersKept ?? 1) < HOLDERS_KEPT_MIN) return "leaving";
  if (p.locks?.pool?.shut !== true) return "pool";
  if (crashed(p.past, p.marketCapUsd)) return "crashed";
  return null;
}
var TOP = /* @__PURE__ */ new Set(["CANDIDATE", "STRONG"]);
var PASS = /* @__PURE__ */ new Set(["CANDIDATE", "STRONG", "WATCH", "PROMISING"]);
function launchReason(feed, address) {
  const f = feed.find((r) => r.address === address);
  if (!f?.early?.headline) return null;
  return (f.holderCount != null && !/holders/.test(f.early.headline) ? `${f.holderCount.toLocaleString("en-US")} holders \xB7 ` : "") + f.early.headline;
}
var fullyLocked = (p) => p.locks !== null && p.locks.open === null;
var EARLY_MAX_HOURS = 72;
var isEarly = (ageHours) => settled(ageHours) && ageHours <= EARLY_MAX_HOURS;
var LOW_CAP = { maxMcapUsd: 1e5, maxAgeHours: 7 * 24 };
function keptOf(g) {
  const h = g.snapshots.map((s) => s.holders).filter((x) => x !== null);
  return h.length ? h[h.length - 1] / Math.max(...h) : null;
}
function buildPicks(gems, radar, feed, max = 20, now2 = Date.now(), names = /* @__PURE__ */ new Map()) {
  const out = /* @__PURE__ */ new Map();
  for (const r of radar) {
    if (r.kind !== "deep" || !r.passed || r.verdict === null || !PASS.has(r.verdict) || !settled(r.ageDays !== null ? r.ageDays * 24 : null)) continue;
    out.set(r.address, {
      address: r.address,
      symbol: r.symbol,
      source: "radar",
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
      deepChecked: true
    });
  }
  for (const g of gems) {
    if (g.status !== "ACTIVE" || !PASS.has(g.verdict)) continue;
    const last = g.snapshots[g.snapshots.length - 1];
    if (last?.dead) continue;
    const seen = out.get(g.address);
    const ageHours = g.bornAt != null ? (now2 - g.bornAt) / 36e5 : seen?.ageHours ?? null;
    if (!settled(ageHours)) continue;
    const event = g.events[0]?.text ?? null;
    out.set(g.address, {
      address: g.address,
      symbol: g.symbol,
      source: "tracked",
      tier: TOP.has(g.verdict) ? 1 : 2,
      score: g.score,
      verdict: g.verdict,
      stage: g.stage,
      marketCapUsd: g.lastMcap,
      ageHours,
      // "Spotted at $X" says nothing about WHY — prefer the reason it passed.
      // Being a day old is no reason either: STACK said so 77% below its high.
      headline: event && !/^(Spotted|Survived day 1|🎓|👥)/u.test(event) ? event : g.why ?? seen?.headline ?? launchReason(feed, g.address),
      locks: g.locks ?? seen?.locks ?? null,
      past: g.past ?? seen?.past ?? null,
      holdersKept: keptOf(g),
      multiple: g.lastMcap !== null && g.spottedMcap > 0 ? g.lastMcap / g.spottedMcap : null,
      deepChecked: true
    });
  }
  for (const f of feed) {
    if (out.has(f.address)) continue;
    if (f.insufficientData || f.liveState === "DEAD" || f.liveState === "DUMPING" || f.rugVerdict === "HIGH") continue;
    if (!f.early || !(f.early.verdict === "STRONG" || f.early.verdict === "PROMISING") || !settled(f.ageMinutes !== null ? f.ageMinutes / 60 : null)) continue;
    out.set(f.address, {
      address: f.address,
      symbol: f.symbol,
      source: "launch",
      tier: 3,
      score: f.early.score,
      verdict: f.early.verdict,
      stage: f.ageMinutes !== null && f.ageMinutes >= 4320 ? "ROOTED" : f.ageMinutes !== null && f.ageMinutes >= 1440 ? "SPROUT" : "SEED",
      marketCapUsd: f.marketCapEur,
      ageHours: f.ageMinutes !== null ? f.ageMinutes / 60 : null,
      headline: launchReason(feed, f.address),
      locks: null,
      multiple: null,
      deepChecked: false
    });
  }
  const ranked = [...out.values()].map((p) => ({ ...p, sameName: othersNamed(names, p.address, p.symbol), early: isEarly(p.ageHours), lowCap: p.marketCapUsd !== null && p.marketCapUsd <= LOW_CAP.maxMcapUsd && p.ageHours !== null && p.ageHours < LOW_CAP.maxAgeHours })).sort((a, b) => a.tier - b.tier || (b.score ?? -1) - (a.score ?? -1));
  const group = (early, locked) => {
    const l = ranked.filter((p) => p.early === early && fullyLocked(p) === locked);
    const list = [...l.filter((p) => p.lowCap).slice(0, max), ...l.filter((p) => !p.lowCap).slice(0, max)];
    return [...list.filter((p) => p.sameName === 0), ...list.filter((p) => p.sameName > 0)];
  };
  return [...group(true, true), ...group(true, false), ...group(false, true), ...group(false, false)];
}
var NEXT_MIN_HOURS = 1;
function nextInLine(feed, names = /* @__PURE__ */ new Map(), max = 12) {
  return feed.filter((f) => f.early?.verdict === "TOO_NEW" && f.ageMinutes !== null && f.ageMinutes >= NEXT_MIN_HOURS * 60 && !settled(f.ageMinutes / 60)).filter((f) => !f.insufficientData && f.liveState !== "DEAD" && f.liveState !== "DUMPING" && f.rugVerdict !== "HIGH").sort((a, b) => (b.early.raw ?? 0) - (a.early.raw ?? 0)).slice(0, max).map((f) => ({ address: f.address, symbol: f.symbol, ageHours: f.ageMinutes / 60, marketCapUsd: f.marketCapEur, holders: f.holderCount, sameName: othersNamed(names, f.address, f.symbol) }));
}

// lib/millionaire.ts
var MILLION = { minAgeHours: 12, maxAgeHours: 168, minCapUsd: 12e3, maxCapUsd: 12e4, minVolumeX: 0.5, minLockedPct: 90, hotVolumeX: 1.5, hotCapUsd: 6e4 };
function lacking(p, c = MILLION) {
  const out = [];
  const pct4 = p.locks?.pool?.pct ?? null;
  if (p.locks?.pool?.shut !== true) out.push("its liquidity is not confirmed locked");
  else if (pct4 !== null && pct4 < c.minLockedPct) out.push(`only ${Math.floor(pct4)}% of its liquidity is locked (needs ${c.minLockedPct}%)`);
  if (p.locks?.theft) out.push(p.locks.theft);
  if (p.ageHours === null || p.ageHours < c.minAgeHours || p.ageHours > c.maxAgeHours) out.push("it is not between 12 hours and 7 days old");
  if (p.marketCapUsd === null || p.marketCapUsd > c.maxCapUsd) out.push(`it is already above $${c.maxCapUsd / 1e3}k`);
  else if (p.marketCapUsd < c.minCapUsd) out.push("it is too small to trade");
  if (p.volume24hUsd == null || !p.marketCapUsd || p.volume24hUsd / p.marketCapUsd < c.minVolumeX) out.push("too little trading for a big move");
  if (p.sameName > 0) out.push(`its name is used by ${p.sameName} other coin${p.sameName === 1 ? "" : "s"}`);
  return out;
}
function millionaireGems(picks, c = MILLION) {
  const rows = [];
  const near = [];
  for (const p of picks) {
    const lacks = lacking(p, c);
    if (lacks.length === 0) {
      const volumeX = p.volume24hUsd / p.marketCapUsd;
      rows.push({ ...p, volumeX, hot: volumeX >= c.hotVolumeX && p.marketCapUsd < c.hotCapUsd });
    } else if (lacks.length === 1) near.push({ address: p.address, symbol: p.symbol, marketCapUsd: p.marketCapUsd, ageHours: p.ageHours, lacks: lacks[0] });
  }
  rows.sort((a, b) => Number(b.hot) - Number(a.hot) || (b.score ?? 0) - (a.score ?? 0));
  return { rows, near: near.slice(0, 6) };
}

// lib/radarScreen.ts
function quickScreen(j, ageDays, t = LONG_HOLD) {
  const liq = j.liquidityUsd;
  const mcap = j.marketCapUsd;
  const fail = (reason, dead = false) => ({ pass: false, dead, reason, rank: 0, headline: reason });
  const live2 = assessLiveState({
    priceEur: j.priceUsd,
    marketCapEur: mcap,
    liquidityEur: liq,
    volume24hEur: j.h24.volumeUsd,
    lpStatus: "unknown",
    sellSimulation: null,
    priceChange5m: j.m5.priceChange,
    priceChange1h: j.h1.priceChange,
    priceChange6h: j.h6.priceChange,
    priceChange24h: j.h24.priceChange,
    buys1h: j.h1.buys,
    sells1h: j.h1.sells
  });
  if (liq === null || liq < 2500 || live2.state === "DEAD") return fail("Dead \u2014 liquidity gone or price collapsed.", true);
  if (ageDays === null) return fail("Age unknown.");
  if (ageDays < t.radarMinAgeDays) return fail("Under 12 hours old \u2014 the Launches tab follows it until then.");
  if (ageDays > t.radarMaxAgeDays) return fail(`${Math.floor(ageDays)} days old \u2014 past the early window.`);
  if (mcap === null || mcap < t.radarMinMcapUsd) return fail("Market cap too small to trade.");
  if (mcap > t.radarMaxMcapUsd) return fail("Already big \u2014 the early run is done.");
  if (liq < t.radarMinLiquidityUsd) return fail("Liquidity too thin.");
  if (liq / mcap < 0.025) return fail("Liquidity under 2.5% of cap \u2014 fragile.");
  if (j.graduated === false) return fail("Still on its bonding curve \u2014 the Launches tab follows it.");
  if (j.mintAuthorityActive === true || j.freezeAuthorityActive === true) return fail("Mint or freeze authority is live.");
  if (j.suspicious) return fail("Flagged as suspicious by Jupiter.");
  if (j.top10Pct !== null && j.top10Pct > t.maxTop10Pct) return fail(`Top 10 hold ${j.top10Pct.toFixed(0)}%.`);
  if (j.devPct !== null && j.devPct > t.maxDevPct) return fail(`Dev holds ${j.devPct.toFixed(1)}%.`);
  const people = realBuyers(j, j.h24);
  const flow = assessFlow(j.h24.volumeUsd, liq, people === null ? null : { ...NO_ACTIVITY, organicBuyers24h: people });
  if (flow.verdict === "fake") return fail(flow.note);
  if (madeUpCrowd(j.holderCount, people, ageDays * 24)) return fail(crowdNote(j.holderCount, people));
  if (people !== null && people < 3) return fail(`Only ${people} real ${people === 1 ? "buyer" : "buyers"} in 24h \u2014 the rest is bots.`);
  if (live2.state === "DUMPING") return fail(`Dumping \u2014 ${live2.reasons[0] ?? "falling hard."}`);
  if (j.h24.priceChange !== null && j.h24.priceChange <= -50) return fail("Down 50%+ in 24h.");
  const steps = (v, table) => v === null ? 0 : table.find(([min]) => v >= min)?.[1] ?? 0;
  const rank = steps(people, [[80, 28], [40, 23], [20, 17], [8, 9], [3, 4]]) + steps(j.h24.holderChange, [[50, 18], [10, 14], [2, 10], [0, 5]]) + steps(j.holderCount, [[2e3, 16], [1e3, 13], [500, 9], [250, 5]]) + (j.top10Pct === null ? 0 : j.top10Pct <= 20 ? 14 : j.top10Pct <= 25 ? 10 : j.top10Pct <= 30 ? 5 : 0) + steps(liq / mcap, [[0.12, 9], [0.07, 6], [0.04, 3]]) + ((j.h24.priceChange ?? 0) > 0 ? 7 : 0) + (ageDays <= 3 ? 8 : ageDays <= 7 ? 6 : ageDays <= 14 ? 3 : 0);
  const headline = `${fmtAge2(ageDays)} \xB7 ${usd(mcap)} cap \xB7 ${usd(liq)} liq` + (j.holderCount !== null ? ` \xB7 ${j.holderCount.toLocaleString("en-US")} holders` : "") + (people !== null ? ` \xB7 ${people} real buyers 24h` : "") + (j.h24.priceChange !== null ? ` \xB7 ${priceMove(j.h24.priceChange, ageDays * 24)}` : "");
  return { pass: true, dead: false, reason: null, rank: Math.min(100, Math.round(rank)), headline };
}
var NO_ACTIVITY = {
  holderChange1h: null,
  holderChange24h: null,
  organicBuyers1h: null,
  organicBuyers24h: null,
  traders1h: null,
  traders24h: null,
  netBuyers1h: null,
  organicShare24h: null,
  organicScore: null
};
function usd(v) {
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(0)}k`;
  return `$${v.toFixed(0)}`;
}
function fmtAge2(d) {
  return d < 2 ? `${Math.round(d * 24)}h old` : `${Math.floor(d)}d old`;
}

// lib/rugPotential.ts
function assessRugPotential(a, risk) {
  const hard = [];
  const soft = [];
  const unverified = [];
  const mint = a.mint;
  if (!mint) {
    unverified.push("mint/freeze authority");
  } else {
    if (mint.mintAuthorityActive === true) hard.push("Supply can be inflated (mint authority active).");
    if (mint.freezeAuthorityActive === true) hard.push("Your wallet can be frozen (freeze authority active).");
    if (mint.permanentDelegateActive === true) hard.push("Dev can seize tokens (permanent delegate).");
    if (mint.nonTransferable === true) hard.push("Token is soulbound \u2014 you cannot sell.");
    if (mint.defaultAccountFrozen === true) hard.push("New holder accounts start frozen.");
    if (mint.transferHookActive === true) hard.push("Transfers run dev code that can block sells.");
    if (mint.transferFeeBps !== null && mint.transferFeeBps > LIMITS.transferFeeVeryHighBps) {
      hard.push(`Every sell pays a ${(mint.transferFeeBps / 100).toFixed(1)}% transfer tax \u2014 exit is taxed away.`);
    }
    if (mint.isToken2022 === true && mint.feeAuthorityActive === true) {
      soft.push("Fee authority is live \u2014 the transfer tax can be raised after you buy.");
    }
    if (mint.mintAuthorityActive === null) unverified.push("mint authority");
    if (mint.freezeAuthorityActive === null) unverified.push("freeze authority");
  }
  if (a.audit?.rugged === true) hard.push("Marked as RUGGED by RugCheck (independent auditor).");
  const sim = a.market?.sellSimulation;
  if (sim?.ok === false) hard.push("Simulated sell FAILS \u2014 honeypot behavior.");
  const lp = a.market?.lpStatus ?? "unknown";
  if (lp === "deployer_held") hard.push("Deployer holds the LP \u2014 liquidity can be pulled in one transaction.");
  else if (lp === "unlocked") soft.push("LP not burned/locked \u2014 liquidity can be pulled.");
  else if (lp === "unknown") unverified.push("LP burn/lock status");
  if (a.launch?.bondingCurveComplete === false) {
    soft.push("Still on the bonding curve \u2014 insiders can dump at any moment.");
  }
  const dev = a.holders?.devHoldsPct ?? null;
  if (dev !== null && dev >= LIMITS.devHoldsPct) soft.push(`Dev wallet holds ${dev.toFixed(1)}% \u2014 positioned to dump.`);
  const whale = a.holders?.largestNonLpWalletPct ?? null;
  if (whale !== null && whale > GEM_CRITERIA.maxLargestWalletPct) {
    soft.push(`A single wallet holds ${whale.toFixed(1)}% \u2014 one seller from a crash.`);
  }
  if (whale === null) unverified.push("holder concentration");
  if (risk.reasons.some((r) => /Serial launcher/.test(r.text))) {
    soft.push("Dev has launched many coins before; almost none lasted.");
  }
  let verdict;
  if (hard.length > 0) verdict = "HIGH";
  else if (soft.length >= 2) verdict = "HIGH";
  else if (soft.length === 1) verdict = "POSSIBLE";
  else if (unverified.length > 0) verdict = "UNVERIFIED";
  else verdict = "LOW";
  return { verdict, vectors: [...hard, ...soft], unverified };
}

// lib/longHold.ts
var acc2 = (max) => ({ score: 0, max, good: [], bad: [], unknown: [] });
function assessLongHold(a, risk, x, t = LONG_HOLD) {
  const disqualifiers = [];
  const mcap = a.market?.marketCapEur ?? null;
  const liq = a.market?.liquidityEur ?? null;
  const k = x.candles && x.candles.length > 0 ? x.candles : null;
  const rug = assessRugPotential(a, risk);
  const live2 = assessLiveState(a.market);
  if (live2.state === "DEAD") disqualifiers.push(`Already rugged/dead \u2014 ${live2.reasons[0] ?? "market collapsed."}`);
  if (live2.state === "DUMPING") disqualifiers.push(`Dumping right now \u2014 ${live2.reasons[0] ?? "price falling hard."}`);
  if (a.mint?.mintAuthorityActive === true) disqualifiers.push("Mint authority active \u2014 supply can be inflated forever.");
  if (a.mint?.freezeAuthorityActive === true) disqualifiers.push("Freeze authority active \u2014 your wallet can be frozen.");
  if (rug.verdict === "HIGH") disqualifiers.push(`Rug vector open: ${rug.vectors[0] ?? "see rug check."}`);
  const lp = a.market?.lpStatus ?? "unknown";
  if (lp === "unlocked" || lp === "deployer_held") disqualifiers.push("Liquidity is not burned or locked \u2014 it can be pulled.");
  const whale = a.holders?.largestNonLpWalletPct ?? null;
  if (whale !== null && whale > t.maxLargestWalletPct) {
    disqualifiers.push(`One wallet holds ${whale.toFixed(1)}% \u2014 a long hold means waiting on their exit.`);
  }
  const dev = a.holders?.devHoldsPct ?? null;
  if (dev !== null && dev > t.maxDevPct) disqualifiers.push(`Dev still holds ${dev.toFixed(1)}% of supply.`);
  const top10 = a.holders?.top10Pct ?? null;
  if (top10 !== null && top10 > t.maxTop10Pct) disqualifiers.push(`Top 10 wallets hold ${top10.toFixed(0)}% \u2014 too concentrated to survive.`);
  const flow = assessFlow(a.market?.volume24hEur ?? null, liq, a.activity);
  if (flow.verdict === "fake") disqualifiers.push(flow.note);
  if (a.suspicious === true) disqualifiers.push("Flagged as suspicious by Jupiter.");
  const farmer = risk.reasons.some((r) => /^Serial launcher/.test(r.text));
  const sv = acc2(20);
  const age = x.ageDays;
  if (age === null) sv.unknown.push("coin age");
  else {
    const pts = age >= 90 ? 16 : age >= 30 ? 14 : age >= 14 ? 12 : age >= 7 ? 9 : age >= t.minAgeDays ? 6 : 0;
    sv.score += pts;
    if (age >= t.minAgeDays) sv.good.push(`Survived ${fmtDays(age)} \u2014 past the window where ~95% of launches die.`);
    else sv.bad.push(`Only ${fmtDays(age)} old \u2014 inside the rug/abandon window.`);
  }
  if (k && age !== null && age >= t.minAgeDays) {
    const span = Math.max(1, Math.round((k[k.length - 1].t - k[0].t) / 86400) + 1);
    const active = k.filter((c) => c.v > 0).length;
    const ratio = Math.min(1, active / span);
    if (ratio >= 0.9) {
      sv.score += 4;
      sv.good.push("Traded every day \u2014 never went quiet.");
    } else if (ratio < 0.7) sv.bad.push("Went quiet for stretches \u2014 interest is not continuous.");
    else sv.score += 2;
  }
  const cm = acc2(15);
  const has = { site: Boolean(a.socials?.website), x: hasOwnXAccount(a.socials?.twitter), tg: Boolean(a.socials?.telegram) };
  if (has.site) cm.score += 2;
  if (has.x) cm.score += 2;
  if (has.tg) cm.score += 1;
  if (has.site && has.x && has.tg) cm.good.push("Website, X and Telegram all active.");
  else if (!has.site && !has.x && !has.tg) cm.bad.push("No website, X or Telegram \u2014 nowhere for a community to live.");
  else cm.bad.push(`Missing ${[!has.site && "website", !has.x && "X", !has.tg && "Telegram"].filter(Boolean).join(", ")}.`);
  const holders = a.holders?.holderCount ?? null;
  if (holders === null) cm.unknown.push("holder count");
  else {
    cm.score += holders >= 5e3 ? 6 : holders >= 2e3 ? 5 : holders >= 1e3 ? 4 : holders >= 500 ? 2 : 0;
    if (holders >= 1e3) cm.good.push(`${fmtInt(holders)} holders.`);
    else if (holders < 500) cm.bad.push(`Only ${fmtInt(holders)} holders.`);
  }
  const growth = a.activity?.holderChange24h ?? null;
  if (growth === null) cm.unknown.push("holder growth");
  else {
    cm.score += growth >= 5 ? 4 : growth >= 0.5 ? 3 : growth >= -1 ? 1 : 0;
    if (growth >= 0.5) cm.good.push(`Holders growing \u2014 up ${growth.toFixed(1)}% in 24h.`);
    else if (growth < -2) cm.bad.push(`Holders down ${Math.abs(growth).toFixed(1)}% in 24h \u2014 people are leaving.`);
  }
  const ds = acc2(20);
  if (top10 === null) ds.unknown.push("top-10 concentration");
  else {
    ds.score += top10 <= 18 ? 10 : top10 <= 23 ? 8 : top10 <= 28 ? 5 : top10 <= 33 ? 2 : 0;
    (top10 <= 25 ? ds.good : ds.bad).push(`Top 10 real wallets hold ${top10.toFixed(0)}%.`);
  }
  if (whale === null) ds.unknown.push("largest wallet");
  else {
    ds.score += whale <= 3 ? 6 : whale <= 4 ? 5 : whale <= 5.5 ? 3 : whale <= t.maxLargestWalletPct ? 1 : 0;
    if (whale <= 3.5) ds.good.push(`No whale \u2014 largest wallet ${whale.toFixed(1)}%.`);
  }
  if (dev === null) ds.unknown.push("dev holdings");
  else {
    ds.score += dev <= 1 ? 4 : dev <= 3 ? 2 : 0;
    if (dev <= 1) ds.good.push("Dev holds ~nothing \u2014 no team bag waiting to sell.");
  }
  if (farmer) {
    ds.score = Math.max(0, ds.score - 5);
    ds.bad.push(`Dev has launched ${a.deployer?.priorLaunches} coins before \u2014 few of them stick around.`);
  }
  const lq = acc2(15);
  if (lp === "burned") {
    lq.score += 5;
    lq.good.push("LP burned \u2014 liquidity can never be pulled.");
  } else if (lp === "locked") {
    lq.score += 4;
    lq.good.push("90%+ of the liquidity is locked or burned (if it is a time-lock, check when it ends).");
  } else if (lp === "unknown") lq.unknown.push("LP burn/lock");
  if (liq === null || mcap === null || mcap <= 0) lq.unknown.push("liquidity depth");
  else {
    const r = liq / mcap;
    lq.score += r >= 0.12 ? 5 : r >= 0.07 ? 3 : r >= 0.03 ? 1 : 0;
    lq.score += liq >= 1e5 ? 5 : liq >= 4e4 ? 4 : liq >= 2e4 ? 3 : liq >= 1e4 ? 1 : 0;
    if (r < 0.03) lq.bad.push(`Liquidity only ${(r * 100).toFixed(1)}% of cap \u2014 price is fragile.`);
    else if (liq >= 4e4) lq.good.push(`Solid liquidity ($${fmtK(liq)}, ${(r * 100).toFixed(0)}% of cap).`);
  }
  const dm = acc2(15);
  const people = a.activity?.organicBuyers24h ?? null;
  if (people === null) dm.unknown.push("real buyers");
  else {
    dm.score += people >= 80 ? 7 : people >= 40 ? 6 : people >= 20 ? 4 : people >= 8 ? 2 : 0;
    if (people >= 40) dm.good.push(`${fmtInt(people)} real people (not bots) bought in 24h.`);
    else if (people < 8) dm.bad.push(`Only ${people} real buyer${people === 1 ? "" : "s"} in 24h \u2014 the rest is bots.`);
  }
  const organic = a.activity?.organicScore ?? null;
  if (organic === null) dm.unknown.push("organic score");
  else dm.score += organic >= 65 ? 5 : organic >= 55 ? 4 : organic >= 45 ? 2 : 0;
  const ch24 = a.market?.priceChange24h ?? null;
  if (ch24 !== null && ch24 >= 100 && people !== null && people < 8) {
    dm.score = Math.max(0, dm.score - 5);
    dm.bad.push(`Up ${ch24.toFixed(0)}% with almost no real buyers \u2014 the signature of an artificial pump.`);
  }
  if (k && k.length >= 14) {
    const recent = avg(k.slice(-7).map((c) => c.v));
    const prior = avg(k.slice(-14, -7).map((c) => c.v));
    if (prior > 0 && recent >= prior * 0.4) {
      dm.score += 3;
      if (recent >= prior) dm.good.push("Volume holding up week over week \u2014 not a one-off spike.");
    } else if (prior > 0) dm.bad.push("Volume collapsed vs the week before \u2014 hype is fading.");
  } else dm.unknown.push("volume persistence (needs 14 days of history)");
  const rs = acc2(15);
  let deathSpiral = false;
  if (!k || k.length < 7) rs.unknown.push("price history (needs 7+ days)");
  else {
    const p = pricePath(k);
    if (k.length >= 14) {
      const lowRecent = Math.min(...k.slice(-7).map((c) => c.l));
      const lowPrior = Math.min(...k.slice(-14, -7).map((c) => c.l));
      if (lowRecent > lowPrior) {
        rs.score += 5;
        rs.good.push("Making higher lows \u2014 buyers are stepping in earlier each dip.");
      } else rs.bad.push("Still making lower lows.");
      deathSpiral = p.closeVsAth < t.deathSpiralAthShare && lowRecent <= lowPrior;
      const volRecent = stdevLogReturns(k.slice(-8));
      const volPrior = stdevLogReturns(k.slice(-15, -7));
      if (volRecent !== null && volPrior !== null && volRecent < volPrior) {
        rs.score += 3;
        rs.good.push("Volatility calming \u2014 the market is maturing.");
      }
    }
    if (p.maxDrawdown >= 0.4 && p.recoveryFromLow >= 1.6) {
      rs.score += 4;
      rs.good.push(`Survived a ${(p.maxDrawdown * 100).toFixed(0)}% shakeout and bounced ${p.recoveryFromLow.toFixed(1)}\xD7 off the low \u2014 holders didn't give up.`);
    } else if (p.maxDrawdown < 0.4 && k.length >= 14) {
      rs.score += 4;
      rs.good.push("No major crash in its history so far.");
    } else if (p.maxDrawdown >= 0.6 && p.recoveryFromLow < 1.15) {
      rs.bad.push(`Down ${(p.maxDrawdown * 100).toFixed(0)}% and still sitting at its lows.`);
    }
    if (p.closeVsAth >= 0.25) rs.score += 3;
    else rs.bad.push(`${((1 - p.closeVsAth) * 100).toFixed(0)}% below its all-time high.`);
  }
  if (deathSpiral) disqualifiers.push("Death spiral \u2014 under 10% of its high and still making lower lows.");
  const parts = [
    ["survival", "Survival", sv],
    ["community", "Community", cm],
    ["distribution", "Fair distribution", ds],
    ["liquidity", "Liquidity", lq],
    ["demand", "Organic demand", dm],
    ["resilience", "Price resilience", rs]
  ];
  const pillars = parts.map(([key, label, p]) => ({
    key,
    label,
    score: Math.min(p.max, Math.max(0, p.score)),
    max: p.max,
    good: p.good,
    bad: p.bad,
    unknown: p.unknown
  }));
  const score = Math.round(pillars.reduce((s, p) => s + p.score, 0));
  const unverified = pillars.flatMap((p) => p.unknown);
  const coreVerified = a.mint?.mintAuthorityActive === false && a.mint?.freezeAuthorityActive === false && (lp === "burned" || lp === "locked") && top10 !== null && whale !== null && k !== null && k.length >= 7;
  let tier;
  if (risk.insufficientData) tier = "NO_DATA";
  else if (disqualifiers.length > 0) tier = "NOT_A_HOLD";
  else if (age !== null && age < t.minAgeDays) tier = "TOO_EARLY";
  else if (mcap !== null && mcap > t.lateMcapUsd) tier = "LATE";
  else if (score >= t.candidateScore && coreVerified && !farmer) tier = "CANDIDATE";
  else if (score >= t.watchScore) tier = "WATCH";
  else tier = "WEAK";
  const strengths = pillars.flatMap((p) => p.good);
  if (mcap !== null && mcap < t.earlyMcapUsd && tier !== "NOT_A_HOLD") {
    strengths.push(`Still early \u2014 $${fmtK(mcap)} market cap.`);
  }
  return {
    tier,
    score: tier === "NO_DATA" ? null : score,
    pillars,
    disqualifiers,
    strengths,
    concerns: pillars.flatMap((p) => p.bad),
    unverified,
    coreVerified,
    ageDays: age,
    historyDays: k ? k.length : 0
  };
}
function pricePath(k) {
  let peak = k[0].h;
  let maxDd = 0;
  let ddLow = k[0].l;
  for (const c of k) {
    if (c.h > peak) peak = c.h;
    const dd = 1 - c.l / peak;
    if (dd > maxDd) {
      maxDd = dd;
      ddLow = c.l;
    }
  }
  const ath = Math.max(...k.map((c) => c.h));
  const close = k[k.length - 1].c;
  return { maxDrawdown: maxDd, recoveryFromLow: ddLow > 0 ? close / ddLow : 1, closeVsAth: ath > 0 ? close / ath : 0 };
}
function stdevLogReturns(k) {
  if (k.length < 3) return null;
  const r = [];
  for (let i = 1; i < k.length; i++) if (k[i - 1].c > 0 && k[i].c > 0) r.push(Math.log(k[i].c / k[i - 1].c));
  if (r.length < 2) return null;
  const m = avg(r);
  return Math.sqrt(avg(r.map((v) => (v - m) ** 2)));
}
var avg = (xs) => xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : 0;
var fmtInt = (n) => Math.round(n).toLocaleString("en-US");
function fmtK(n) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(0)}k`;
  return n.toFixed(0);
}
function fmtDays(d) {
  return d < 1 ? `${Math.round(d * 24)}h` : `${Math.floor(d)} day${Math.floor(d) === 1 ? "" : "s"}`;
}

// lib/narratives.ts
function matchNarratives(name, symbol, table = TRENDING_NARRATIVES) {
  const haystack = `${name ?? ""} ${symbol ?? ""}`.toLowerCase();
  if (haystack.trim() === "") return [];
  const out = [];
  for (const [narrative, keywords] of Object.entries(table)) {
    if (keywords.some((kw) => haystack.includes(kw.toLowerCase()))) out.push(narrative);
  }
  return out;
}

// lib/merge.ts
var PLAIN_QUOTES = /* @__PURE__ */ new Set([
  "So11111111111111111111111111111111111111112",
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"
]);
function mergeSources({ address, gmgn, solana, jup, audit, dex, sellQuote, now: now2 = Date.now() }) {
  const isToken2022 = solana.mint?.isToken2022 ?? audit.mint?.isToken2022 ?? jup?.isToken2022 ?? null;
  let mint = solana.mint ?? audit.mint;
  if (mint) {
    mint = {
      ...mint,
      metadataMutable: mint.metadataMutable ?? audit.mint?.metadataMutable ?? null,
      transferFeeBps: mint.transferFeeBps ?? gmgn.taxBps,
      feeAuthorityActive: mint.feeAuthorityActive ?? gmgn.feeAuthorityActive
    };
  } else {
    const mintAuth = jup?.mintAuthorityActive ?? (gmgn.mintRenounced === null ? null : !gmgn.mintRenounced);
    const freezeAuth = jup?.freezeAuthorityActive ?? (gmgn.freezeRenounced !== null ? !gmgn.freezeRenounced : gmgn.isBlacklist === true ? true : null);
    if (mintAuth !== null || freezeAuth !== null || gmgn.taxBps !== null) {
      const trap = isToken2022 === false ? false : null;
      mint = {
        mintAuthorityActive: mintAuth,
        freezeAuthorityActive: freezeAuth,
        metadataMutable: null,
        isToken2022,
        transferFeeBps: gmgn.taxBps,
        feeAuthorityActive: gmgn.feeAuthorityActive,
        permanentDelegateActive: trap,
        transferHookActive: trap,
        defaultAccountFrozen: trap,
        nonTransferable: trap
      };
    }
  }
  const sh = solana.holders;
  const ah = audit.holders;
  const k = jup?.mayhem ? 2 : 1;
  const scaled = (v) => v == null ? null : Math.min(100, v * k);
  const devSeen = [sh?.devHoldsPct, scaled(ah?.devHoldsPct), jup?.devPct].filter((v) => v != null);
  const holders = sh || ah || jup?.holderCount != null || jup?.top10Pct != null || gmgn.top10Pct !== null || gmgn.holderCount !== null ? {
    holderCount: jup?.holderCount ?? gmgn.holderCount ?? ah?.holderCount ?? null,
    top5Pct: sh?.top5Pct ?? scaled(ah?.top5Pct),
    top10Pct: sh?.top10Pct ?? scaled(ah?.top10Pct) ?? jup?.top10Pct ?? gmgn.top10Pct,
    largestNonLpWalletPct: sh?.largestNonLpWalletPct ?? scaled(ah?.largestNonLpWalletPct),
    bundledLaunchPct: sh?.bundledLaunchPct ?? ah?.bundledLaunchPct ?? gmgn.sniperHoldPct,
    smartMoneyPct: sh?.smartMoneyPct ?? null,
    devHoldsPct: devSeen.length ? Math.max(...devSeen) : null
  } : null;
  const onCurve = jup?.graduated === false || jup?.graduated == null && onLaunchCurve(null, dex?.dexId ?? null);
  const pumpGraduated = jup?.launchpad === "pump.fun" ? jup.graduated : jup?.graduated === false ? false : null;
  const jupLiq = jup?.liquidityUsd ?? null;
  const sawMost = audit.lpPoolsUsd !== null && (jupLiq === null || audit.lpPoolsUsd >= jupLiq * 0.5);
  const madeAt = jup?.createdMs ?? null;
  const lockedPct = !onCurve && sawMost && (madeAt === null || now2 - madeAt > 36e5) ? audit.lpLockedPct : null;
  const lpStatus = resolveLpStatus({
    lockedPct,
    gmgn: gmgn.lpStatus,
    pumpGraduated,
    // No DexScreener answer (light scan, or not listed yet): a graduated
    // pump.fun coin trades in its migration pool, whose LP the protocol burns.
    // Checked on-chain: 46 of 46 recent graduations.
    deepestDexId: dex?.dexId ?? (pumpGraduated === true ? "pumpswap" : null),
    // Of a drained pool only dust is left, and RugCheck calls that dust "locked".
    audit: audit.lpStatus === "locked" && !onCurve && (jup !== null && (jupLiq ?? 0) < LIVE_STATE.deadLiquidityUsd || audit.lpPoolsUsd !== null && !sawMost) ? null : audit.lpStatus
  });
  const sellSimulation = gmgn.isHoneypot === true ? { ok: false, slippagePct: gmgn.sellSlippagePct } : gmgn.sellSlippagePct !== null ? { ok: true, slippagePct: gmgn.sellSlippagePct } : sellQuote !== null ? { ok: true, slippagePct: sellQuote.priceImpactPct } : gmgn.isHoneypot === false ? { ok: true, slippagePct: null } : null;
  const hasMarket = jup?.marketCapUsd != null || !onCurve && jup?.liquidityUsd != null || dex !== null || gmgn.marketCapEur !== null || gmgn.liquidityEur !== null || lpStatus !== "unknown";
  const market = hasMarket ? {
    priceEur: jup?.priceUsd ?? dex?.priceUsd ?? gmgn.priceEur ?? null,
    marketCapEur: jup?.marketCapUsd ?? dex?.marketCapUsd ?? gmgn.marketCapEur ?? null,
    // On a bonding curve there is no pool to pull, and the curve's small
    // balance must not read as "liquidity pulled — already rugged".
    liquidityEur: onCurve ? null : jup?.liquidityUsd ?? dex?.liquidityUsd ?? gmgn.liquidityEur ?? null,
    volume24hEur: jup?.h24.volumeUsd ?? dex?.volume24hUsd ?? gmgn.volume24hEur ?? null,
    lpStatus,
    lpLockedPct: lockedPct,
    lpPoolsUsd: lockedPct === null ? null : audit.lpPoolsUsd,
    lpUnlockAt: audit.lpUnlockAt,
    sellSimulation,
    priceChange5m: jup?.m5.priceChange ?? dex?.priceChange5m ?? null,
    priceChange1h: jup?.h1.priceChange ?? dex?.priceChange1h ?? null,
    priceChange6h: jup?.h6.priceChange ?? dex?.priceChange6h ?? null,
    priceChange24h: jup?.h24.priceChange ?? dex?.priceChange24h ?? null,
    buys1h: jup?.h1.buys ?? dex?.buys1h ?? null,
    sells1h: jup?.h1.sells ?? dex?.sells1h ?? null,
    pricedIn: dex?.quoteMint && !PLAIN_QUOTES.has(dex.quoteMint) ? dex.quoteSymbol ?? "another token" : null
  } : null;
  const vol24 = jup?.h24.volumeUsd ?? null;
  const activity = jup ? {
    holderChange1h: jup.h1.holderChange,
    holderChange24h: jup.h24.holderChange,
    organicBuyers1h: realBuyers(jup, jup.h1),
    organicBuyers24h: realBuyers(jup, jup.h24),
    traders1h: jup.h1.traders,
    traders24h: jup.h24.traders,
    netBuyers1h: jup.h1.netBuyers,
    organicShare24h: vol24 !== null && vol24 > 0 ? (jup.h24.organicVolumeUsd ?? 0) / vol24 : null,
    organicScore: jup.organicScore
  } : null;
  const deployer = (() => {
    if (!jup || jup.devLaunches === null) return null;
    if (jup.devLaunches >= LAUNCH_SERVICE_MIN) {
      return { priorRugs: null, fundingSource: "unknown", priorLaunches: null, priorDeadLaunches: null, graduatedLaunches: null, viaService: true };
    }
    const prior = Math.max(0, jup.devLaunches - 1);
    const grads = Math.min(prior, Math.max(0, (jup.devGraduated ?? 0) - (jup.graduated === true ? 1 : 0)));
    return {
      priorRugs: null,
      // launch records alone never prove a rug
      fundingSource: "unknown",
      priorLaunches: prior,
      priorDeadLaunches: prior - grads,
      graduatedLaunches: grads
    };
  })();
  const symbol = jup?.symbol ?? gmgn.symbol ?? dex?.symbol ?? null;
  const name = jup?.name ?? gmgn.name ?? dex?.name ?? null;
  const from = [gmgn.socials, jup, dex];
  const firstOf = (f) => from.map(f).find((v) => v !== null) ?? null;
  const socials = jup || gmgn.socials || dex ? {
    website: firstOf((s) => ownWebsite(s?.website)),
    twitter: firstOf((s) => ownX(s?.twitter, symbol, name)),
    telegram: firstOf((s) => ownTelegram(s?.telegram)),
    verified: gmgn.socials?.verified ?? null
  } : null;
  const born = [jup?.createdMs, dex?.pairCreatedMs].filter((v) => v != null && v > 0 && v <= now2 + 6e4);
  const ageMinutes = born.length ? Math.max(0, (now2 - Math.min(...born)) / 6e4) : gmgn.ageMinutes;
  return {
    identity: { address, symbol, name, chain: "sol", ageMinutes, logoUri: null },
    narratives: matchNarratives(name, symbol),
    mint,
    holders,
    market,
    behavior: gmgn.behavior,
    deployer,
    socials,
    smartMoney: gmgn.smartMoney,
    activity,
    suspicious: jup?.suspicious ?? false,
    audit: audit.status === "ok" ? { rugged: audit.rugged, flags: audit.externalFlags.slice(0, 8) } : null,
    ownPool: jup !== null && !jup.launchpad && !onCurve,
    launch: jup?.launchpad || onCurve ? {
      platform: jup?.launchpad ?? dex?.dexId ?? null,
      bondingCurveComplete: jup?.graduated ?? !onCurve,
      graduatedAfterMinutes: jup?.graduatedMs && jup.createdMs ? Math.max(0, (jup.graduatedMs - jup.createdMs) / 6e4) : null,
      bannedOnPlatform: null,
      curveProgressPct: jup?.curveProgressPct ?? null,
      mayhem: jup?.mayhem ?? false
    } : null,
    sources: {
      gmgn: gmgn.status,
      solana: solana.status,
      launches: jup ? "ok" : "unavailable",
      rugcheck: audit.status,
      deployer: deployer ? "ok" : "unavailable"
    },
    fetchedAt: now2
  };
}

// lib/nursery.ts
function recheckEveryMs(ageMin, t = NURSERY) {
  for (const [maxAge, every] of t.schedule) if (ageMin < maxAge) return every * 6e4;
  return t.schedule[t.schedule.length - 1][1] * 6e4;
}
function plant(n, j, now2, t = NURSERY) {
  const born = j.createdMs ?? now2;
  if (now2 - born > t.maxAgeMinutes * 6e4) return;
  const prev = n.get(j.mint);
  const cap = j.marketCapUsd ?? 0;
  n.set(j.mint, { mint: j.mint, t: prev?.t ?? born, at: j.at, peak: Math.max(prev?.peak ?? 0, cap), h: remember2(prev?.h ?? [], j, t), j });
}
function remember2(h, j, t = NURSERY) {
  const last = h[h.length - 1];
  if (last && j.at - last.at < t.historyEveryMinutes * 6e4) return h;
  const next = [...h, { at: j.at, mcap: j.marketCapUsd, holders: j.holderCount, liquidity: j.liquidityUsd, score: null, dead: false }];
  return next.length <= t.historyMax ? next : next.filter((_, i) => i === 0 || i >= next.length / 2 || i % 2 === 0);
}
function due(n, now2, max) {
  return [...n.values()].map((s) => ({ s, late: now2 - s.at - recheckEveryMs((now2 - s.t) / 6e4) / ((s.j.holderCount ?? 0) >= NURSERY.hotHolders ? 2 : 1) })).filter((x) => x.late >= 0).sort((a, b) => b.late - a.late).slice(0, max).map((x) => x.s.mint);
}
function whyDrop(s, now2, t = NURSERY) {
  const age = (now2 - s.t) / 6e4;
  if (age > t.maxAgeMinutes) return "aged out";
  const measuredAt = (s.at - s.t) / 6e4;
  const holders = s.j.holderCount ?? 0;
  for (const [atAge, minHolders] of t.minHolders) {
    if (measuredAt >= atAge && holders < minHolders) return `only ${holders} holders after ${Math.round(measuredAt)} min`;
  }
  if (measuredAt >= 5 && s.peak > 0 && (s.j.marketCapUsd ?? 0) < s.peak * t.minPeakShare) return "collapsed from its peak";
  return null;
}
function prune(n, now2, t = NURSERY) {
  let gone = 0;
  for (const s of [...n.values()]) {
    if (whyDrop(s, now2, t) !== null) {
      n.delete(s.mint);
      gone++;
    }
  }
  if (n.size > t.maxSize) {
    const grown = [...n.values()].filter((s) => now2 - s.t > 3 * 6e4).sort((a, b) => (a.j.holderCount ?? 0) - (b.j.holderCount ?? 0));
    for (const s of grown.slice(0, n.size - t.maxSize)) {
      n.delete(s.mint);
      gone++;
    }
  }
  return gone;
}

// lib/locks.ts
var isUnsure = (l) => l != null && (l.pool === void 0 || (l.unsure ?? l.open !== null));
var LOCK_LIMITS = { devPct: 2, walletPct: 5, top10Pct: 25, insiderPct: 10, taxBps: 0 };
var not = (v) => v == null ? null : !v;
var atMost = (v, max) => v == null ? null : v <= max;
var pct3 = (v) => v == null ? "not known" : `${v.toFixed(1)}%`;
var all = (...v) => v.includes(false) ? false : v.includes(null) ? null : true;
var LP_MIN_LOCK_DAYS = 30;
var usd2 = (v) => v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(0)}k` : `$${Math.round(v)}`;
function checkLocks(a, t = LOCK_LIMITS, now2 = Date.now()) {
  const m = a.mint;
  const h = a.holders;
  const lp = a.market?.lpStatus ?? "unknown";
  const onCurve = a.launch?.bondingCurveComplete === false;
  const age = a.identity.ageMinutes;
  const lpPct = a.market?.lpLockedPct ?? null;
  const ends = a.market?.lpUnlockAt ?? null;
  const daysLeft = ends === null ? null : (ends - now2) / 864e5;
  const endsSoon = daysLeft !== null && daysLeft < LP_MIN_LOCK_DAYS;
  const safe = lp === "burned" || lp === "locked";
  const poolMoney = lpPct === null ? "" : ` ${Math.floor(lpPct)}%${a.market?.lpPoolsUsd ? ` of the ${usd2(a.market.lpPoolsUsd)} in its pools` : " of the money in its pools"} is burned or locked.`;
  return [
    { label: "No new coins can be made", shut: not(m?.mintAuthorityActive), note: "Mint authority given up.", bad: "more coins can be made" },
    { label: "Your wallet can\u2019t be frozen", shut: not(m?.freezeAuthorityActive), note: "Freeze authority given up.", bad: "your wallet can be frozen" },
    {
      label: "Its liquidity is locked",
      shut: onCurve ? null : safe && lpPct === null ? null : safe ? !endsSoon : lpPct !== null ? false : lp === "unknown" ? null : false,
      bad: endsSoon ? `its liquidity lock ends in ${Math.max(0, Math.round(daysLeft))} days` : lpPct !== null ? `only ${Math.floor(lpPct)}% of its liquidity is locked (needs ${LP_LOCKED_MIN_PCT}%)` : "its liquidity can be pulled out",
      note: onCurve ? "Still on its bonding curve: there is no pool to lock yet." : safe && lpPct === null ? "Its main pool should be burned, but nobody has counted all its pools yet." : (lp === "burned" ? "Burned: nobody can take it out." : lp === "locked" ? daysLeft === null ? "Locked, no end date found." : `Locked for ${Math.round(daysLeft)} more days.` : lpPct !== null ? "Part of it can be pulled out." : lp === "unknown" ? "Could not be checked." : "It can be pulled out.") + poolMoney
    },
    {
      label: "No trap code or sales tax",
      shut: all(
        not(m?.permanentDelegateActive),
        not(m?.transferHookActive),
        not(m?.defaultAccountFrozen),
        not(m?.nonTransferable),
        m == null || m.permanentDelegateActive == null ? null : (m.transferFeeBps ?? 0) <= t.taxBps
      ),
      note: "Nothing in the token can seize, block or tax your coins.",
      bad: "trap code or a sales tax"
    },
    { label: "A test sale works", shut: a.market?.sellSimulation == null ? null : a.market.sellSimulation.ok, note: "A real price quote for selling was found.", bad: "a test sale failed" },
    { label: "The dev holds almost nothing", shut: atMost(h?.devHoldsPct, t.devPct), note: `Dev: ${pct3(h?.devHoldsPct)} (limit ${t.devPct}%).`, bad: `dev holds ${pct3(h?.devHoldsPct)} (limit ${t.devPct}%)` },
    { label: "No whale can sink it alone", shut: atMost(h?.largestNonLpWalletPct, t.walletPct), note: `Biggest wallet: ${pct3(h?.largestNonLpWalletPct)} (limit ${t.walletPct}%).`, bad: `one wallet holds ${pct3(h?.largestNonLpWalletPct)} (limit ${t.walletPct}%)` },
    { label: "Supply is spread out", shut: atMost(h?.top10Pct, t.top10Pct), note: `Top 10 wallets: ${pct3(h?.top10Pct)} (limit ${t.top10Pct}%).`, bad: `top 10 wallets hold ${pct3(h?.top10Pct)} (limit ${t.top10Pct}%)` },
    { label: "No linked insider wallets", shut: atMost(h?.bundledLaunchPct, t.insiderPct), note: `Insider wallets: ${pct3(h?.bundledLaunchPct)} (limit ${t.insiderPct}%).`, bad: `linked wallets hold ${pct3(h?.bundledLaunchPct)} (limit ${t.insiderPct}%)` },
    { label: `Has lived ${SETTLE_HOURS}+ hours`, shut: age === null ? null : settled(age / 60), note: "Nearly all coins younger than this die.", bad: `under ${SETTLE_HOURS} hours old` }
  ];
}
var THEFT_LOCKS = 5;
var inWords = (l) => l.shut === false ? l.bad : `not checked yet: ${l.label.charAt(0).toLowerCase()}${l.label.slice(1)}`;
function summarizeLocks(locks2, a) {
  const theft = locks2.slice(0, THEFT_LOCKS).find((l) => l.shut !== true);
  const first = locks2.find((l) => l.shut === false) ?? locks2.find((l) => l.shut === null) ?? null;
  return {
    shut: locks2.filter((l) => l.shut === true).length,
    total: locks2.length,
    open: first?.label ?? null,
    why: first === null ? null : inWords(first),
    unsure: locks2.some((l) => l.shut === null),
    pool: { shut: locks2[2].shut, pct: a?.market?.lpLockedPct ?? null, usd: a?.market?.lpPoolsUsd ?? a?.market?.liquidityEur ?? null },
    theft: theft ? inWords(theft) : null
  };
}
function poolIcon(a) {
  const shut = checkLocks(a)[2].shut;
  const pct4 = a.market?.lpLockedPct ?? null;
  return { s: a.launch?.bondingCurveComplete === false ? "curve" : shut === true ? "locked" : shut === false ? "open" : "unsure", pct: pct4 };
}

// lib/gemCriteria.ts
function gemBackgroundCheck(a, risk, quality) {
  const blockers = [];
  if (risk.insufficientData || quality.insufficientData) {
    blockers.push("Not enough data for a background check.");
    return { gem: false, blockers };
  }
  if (risk.riskScore > LIVE_FEED.notifyMaxScore) {
    blockers.push(`Too many weighted red flags to clear the gem gate (${risk.reasons.length} flag${risk.reasons.length === 1 ? "" : "s"}).`);
  }
  if (quality.qualityScore < LIVE_FEED.gemMinQuality) {
    blockers.push("Not enough positive signals yet (liquidity depth, holder spread, socials, age).");
  }
  const m = a.mint;
  if (!m) {
    blockers.push("Mint account not verified \u2014 cannot rule out mint/freeze authority.");
  } else {
    if (m.mintAuthorityActive !== false) {
      blockers.push(m.mintAuthorityActive ? "Mint authority is ACTIVE \u2014 dev can print unlimited supply." : "Mint authority not verified.");
    }
    if (m.freezeAuthorityActive !== false) {
      blockers.push(m.freezeAuthorityActive ? "Freeze authority is ACTIVE \u2014 your wallet can be frozen." : "Freeze authority not verified.");
    }
    if (m.permanentDelegateActive === true) blockers.push("Permanent delegate \u2014 dev can take tokens out of your wallet.");
    if (m.nonTransferable === true) blockers.push("Non-transferable token \u2014 you cannot sell.");
    if (m.defaultAccountFrozen === true) blockers.push("New holder accounts start frozen.");
    if (m.transferHookActive === true) blockers.push("Transfer hook \u2014 dev code runs on every transfer and can block sells.");
    if (m.isToken2022 === true && m.feeAuthorityActive === true) {
      blockers.push("Fee authority live \u2014 the transfer tax can be raised after you buy.");
    }
    if (m.transferFeeBps !== null && m.transferFeeBps > LIMITS.transferFeeHighBps) {
      blockers.push(`Transfer tax ${(m.transferFeeBps / 100).toFixed(1)}% on every sell.`);
    }
  }
  if (a.market?.sellSimulation?.ok === false) blockers.push("Simulated sell FAILS \u2014 honeypot.");
  if (a.suspicious === true) blockers.push("Flagged as suspicious by Jupiter.");
  if (a.audit?.rugged === true) blockers.push("Marked as RUGGED by RugCheck.");
  if (a.launch?.mayhem === true) blockers.push("Mayhem mode is running \u2014 the platform's bot is moving the price.");
  if (risk.reasons.some((r) => /^Serial launcher/.test(r.text))) blockers.push("Dev is a serial launcher of coins that never graduate.");
  const flow = assessFlow(a.market?.volume24hEur ?? null, a.market?.liquidityEur ?? null, a.activity);
  if (flow.verdict === "fake") blockers.push(flow.note);
  const young = youth(a.identity.ageMinutes);
  if (young) blockers.push(young.headline);
  else if (a.identity.ageMinutes === null) blockers.push("Its age is not known.");
  else if (a.identity.ageMinutes < 3 * 1440) {
    const e = assessEarlyGem(a, risk, { history: a.seen ?? [] });
    if (e.verdict !== "STRONG") blockers.push(e.disqualifiers[0] ?? `Under 3 days old and its early score is only ${e.score ?? 0}%.`);
  }
  const lock = checkLocks(a).find((l) => l.shut !== true);
  if (lock) blockers.push(`${lock.shut === false ? "Not locked" : "Not confirmed"}: ${lock.label.toLowerCase()}.`);
  const people = a.activity?.organicBuyers24h ?? null;
  if (people === null) blockers.push("Real buyers (bots excluded) not known yet.");
  else if (people < GEM_CRITERIA.minRealBuyers24h) blockers.push(`Only ${people} real buyer${people === 1 ? "" : "s"} in 24h (needs ${GEM_CRITERIA.minRealBuyers24h}+).`);
  const holders = a.holders?.holderCount ?? null;
  if (holders === null) blockers.push("Holder count not known yet.");
  else if (holders < GEM_CRITERIA.minHolders) blockers.push(`Only ${holders} holders (needs ${GEM_CRITERIA.minHolders}+).`);
  const liquidity = a.market?.liquidityEur ?? null;
  if (liquidity !== null && liquidity < GEM_CRITERIA.minLiquidityUsd) blockers.push(`Only $${Math.round(liquidity / 100) / 10}k liquidity \u2014 hard to sell without crashing the price.`);
  if (GEM_CRITERIA.requireGraduated && a.launch?.bondingCurveComplete === false) {
    blockers.push("Still on the bonding curve \u2014 dev/insiders can dump at any moment.");
  }
  const lp = a.market?.lpStatus ?? "unknown";
  if (GEM_CRITERIA.requireLpSecured && lp !== "burned" && lp !== "locked") {
    blockers.push(lp === "unknown" ? "LP status not verified yet." : `LP not secured (${lp.replace("_", " ")}).`);
  }
  const largest = a.holders?.largestNonLpWalletPct ?? null;
  if (largest === null) {
    blockers.push("Holder distribution not verified yet.");
  } else if (largest > GEM_CRITERIA.maxLargestWalletPct) {
    blockers.push(`A single wallet holds ${largest.toFixed(1)}% (max ${GEM_CRITERIA.maxLargestWalletPct}% for gem grade).`);
  }
  const dev = a.holders?.devHoldsPct ?? null;
  if (a.launch != null && dev === null) {
    blockers.push("Dev wallet holdings not verified yet \u2014 cannot clear it as gem grade.");
  } else if (dev !== null && dev > GEM_CRITERIA.maxLargestWalletPct) {
    blockers.push(`Dev wallet holds ${dev.toFixed(1)}% (max ${GEM_CRITERIA.maxLargestWalletPct}% for gem grade).`);
  }
  const live2 = assessLiveState(a.market);
  if (live2.state === "DEAD") {
    blockers.push(`Already rugged/dead: ${live2.reasons[0] ?? "market collapsed."}`);
  } else if (live2.state === "DUMPING") {
    blockers.push(`Dumping right now: ${live2.reasons[0] ?? "price falling hard."}`);
  }
  if (a.deployer?.viaService) {
    blockers.push("Made with a shared launch service \u2014 the real dev's history can't be checked.");
  } else if (a.deployer === null || a.deployer.priorLaunches === null && a.launch != null) {
    blockers.push("Creator's launch history not checked yet.");
  }
  return { gem: blockers.length === 0, blockers };
}

// lib/nightLog.ts
var NIGHT_LOG = { hours: [8, 24], everyHours: 24, max: 1500 };
var H = 36e5;
function noteListed(log, rows, list, now2, c = NIGHT_LOG) {
  const recent = new Set(log.filter((e) => e.list === list && now2 - e.at < c.everyHours * H).map((e) => e.address));
  const add = rows.filter((r) => !recent.has(r.address) && r.marketCapUsd > 0).map((r) => ({ address: r.address, symbol: r.symbol, at: now2, mcap: r.marketCapUsd, list, after: {} }));
  return add.length ? [...add, ...log].slice(0, c.max) : log;
}
function nightDue(e, now2, c = NIGHT_LOG) {
  for (const h of c.hours) {
    if (String(h) in e.after) continue;
    const late = now2 - e.at - h * H;
    if (late < 0) return null;
    return { hours: h, missed: late > h * H * 0.25 };
  }
  return null;
}
function nightScore(log, list, hours) {
  const v = log.filter((e) => e.list === list).map((e) => e.after[String(hours)]).filter((x) => typeof x === "number");
  if (v.length === 0) return null;
  return { hours, checked: v.length, up: v.filter((x) => x > 1).length, halved: v.filter((x) => x < 0.5).length, average: v.reduce((a, b) => a + b, 0) / v.length };
}

// lib/overnight.ts
var OVERNIGHT = {
  minAgeDays: 7,
  minPoolUsd: 4e4,
  minHolders: 1e3,
  minMcapUsd: 1e5,
  maxMcapUsd: 5e6,
  maxTop10Pct: 25,
  /** Already falling hard: not a coin to leave alone. */
  maxDrop24hPct: 20,
  /** Calm: rose no more than this in 24 h… */
  calmMaxRise24hPct: 7,
  /** …and traded no more than this share of its market cap. */
  calmMaxTurnover: 0.1,
  maxRows: 12,
  /** Full background checks per radar sweep, and how long one stays good. */
  checksPerSweep: 3,
  recheckHours: 4
};
function overnightRow(j, now2, t = OVERNIGHT) {
  const { marketCapUsd: cap, liquidityUsd: pool, holderCount: holders, createdMs: born, top10Pct: top } = j;
  if (cap === null || pool === null || holders === null || born === null || top === null) return null;
  const ageDays = (now2 - born) / 864e5;
  const day = j.h24.priceChange;
  if (ageDays < t.minAgeDays || pool < t.minPoolUsd || holders < t.minHolders || cap < t.minMcapUsd || cap > t.maxMcapUsd) return null;
  if (top > t.maxTop10Pct || j.suspicious || j.mayhem || j.mintAuthorityActive !== false || j.freezeAuthorityActive !== false) return null;
  if (day === null || day <= -t.maxDrop24hPct || (j.h1.priceChange ?? 0) <= -10) return null;
  return { address: j.mint, symbol: j.symbol, marketCapUsd: cap, liquidityUsd: pool, holders, ageDays, change24hPct: day, calm: day <= t.calmMaxRise24hPct && j.h24.volumeUsd !== null && j.h24.volumeUsd <= cap * t.calmMaxTurnover };
}

// lib/kingGrade.ts
var known = (v) => v !== null && v !== void 0;
function computeKingGrade(a, risk, quality) {
  if (risk.insufficientData) {
    return { grade: null, label: "NO DATA", tooNew: null, caps: [], parts: { safety: 0, quality: 0, coveragePct: 0 } };
  }
  const checks = [
    known(a.mint?.mintAuthorityActive),
    known(a.mint?.freezeAuthorityActive),
    known(a.mint?.permanentDelegateActive),
    // Token-2022 trap extensions readable
    known(a.mint?.metadataMutable),
    a.market !== null && a.market.lpStatus !== "unknown",
    known(a.holders?.top10Pct),
    known(a.holders?.largestNonLpWalletPct),
    a.market?.sellSimulation != null,
    known(a.deployer?.priorLaunches),
    a.socials !== null
  ];
  const coveragePct = checks.filter(Boolean).length / checks.length * 100;
  const safety = 100 - risk.riskScore;
  const raw = Math.min(
    100,
    Math.max(
      0,
      KING_GRADE.safetyWeight * safety + KING_GRADE.qualityWeight * quality.qualityScore + KING_GRADE.coverageWeight * coveragePct
    )
  );
  const caps = [];
  let ceiling = 100;
  const applyCap = (limit, why) => {
    if (limit < ceiling) ceiling = limit;
    if (raw > limit * 0.7) caps.push(`Ceiling ${limit}%: ${why}`);
  };
  const confirmedTrap = a.mint?.mintAuthorityActive === true || a.mint?.freezeAuthorityActive === true || a.mint?.permanentDelegateActive === true || a.mint?.nonTransferable === true || a.mint?.defaultAccountFrozen === true || a.market?.sellSimulation?.ok === false || a.market?.lpStatus === "deployer_held" || a.audit?.rugged === true;
  const live2 = assessLiveState(a.market);
  if (live2.state === "DEAD") applyCap(KING_GRADE.caps.confirmedTrap, "already rugged/dead \u2014 market collapsed.");
  else if (live2.state === "DUMPING") applyCap(KING_GRADE.caps.highRisk, "dumping right now.");
  if (confirmedTrap) applyCap(KING_GRADE.caps.confirmedTrap, "confirmed trap/rug mechanic present.");
  if (risk.riskScore >= 60) applyCap(KING_GRADE.caps.highRisk, "risk score 60+.");
  if (a.launch?.bondingCurveComplete === false) {
    applyCap(KING_GRADE.caps.onBondingCurve, "still on the bonding curve \u2014 dev can dump any second.");
  }
  const young = youth(a.identity.ageMinutes);
  if (young) applyCap(young.ceiling, young.headline);
  else if (a.identity.ageMinutes === null) applyCap(KING_GRADE.caps.partialData, "its age is not known.");
  const early = (a.identity.ageMinutes ?? Infinity) < 3 * 1440 ? assessEarlyGem(a, risk, { history: a.seen ?? [] }) : null;
  if (!young && early?.disqualifiers[0]) applyCap(KING_GRADE.caps.rejected, early.disqualifiers[0]);
  if (!known(a.holders?.largestNonLpWalletPct) || a.market === null || a.market.lpStatus === "unknown") {
    applyCap(KING_GRADE.caps.partialData, "holders/LP not verified yet \u2014 run the full scan.");
  }
  if (!gemBackgroundCheck(a, risk, quality).gem) {
    applyCap(KING_GRADE.caps.noGemPass, "80%+ is reserved for coins that pass the full background check.");
  }
  const own = Math.round(Math.max(0, capCurve(raw, ceiling)));
  const grade = early?.score != null ? Math.min(own, early.score) : own;
  const waiting = young !== null && !confirmedTrap && risk.riskScore < 60 && live2.state !== "DEAD" && live2.state !== "DUMPING";
  return { grade, label: waiting ? TOO_NEW_META.label : early?.verdict === "PROMISING" && grade >= 45 ? "PROMISING" : gradeLabel(grade), tooNew: waiting ? young : null, caps, parts: { safety, quality: quality.qualityScore, coveragePct } };
}
function gradeLabel(grade) {
  if (grade === null) return "NO DATA";
  for (const bucket of GRADE_META) if (grade >= bucket.min) return bucket.label;
  return "AVOID";
}

// mock/fixtures.ts
var now = () => Date.now();
var FIXTURE_AVOID = {
  identity: {
    address: "RugKing111111111111111111111111111111111111",
    symbol: "RUGKING",
    name: "Rug King (mock)",
    chain: "sol",
    ageMinutes: 95,
    logoUri: null
  },
  mint: {
    mintAuthorityActive: true,
    // +25
    freezeAuthorityActive: true,
    // +20
    metadataMutable: false,
    isToken2022: false,
    transferFeeBps: null,
    feeAuthorityActive: false,
    permanentDelegateActive: false,
    transferHookActive: false,
    defaultAccountFrozen: false,
    nonTransferable: false
  },
  holders: {
    holderCount: 3100,
    top5Pct: 68,
    top10Pct: 72,
    // +15
    largestNonLpWalletPct: 18,
    bundledLaunchPct: 10,
    smartMoneyPct: null,
    devHoldsPct: null
  },
  market: {
    priceEur: 31e-5,
    marketCapEur: 3e5,
    liquidityEur: 6e4,
    volume24hEur: 41e4,
    lpStatus: "deployer_held",
    // +20
    sellSimulation: { ok: true, slippagePct: 12 },
    priceChange1h: null,
    priceChange6h: null,
    priceChange24h: null,
    buys1h: null,
    sells1h: null
  },
  behavior: {
    volumeSpikeFlatPrice: false,
    manySmallBuysOneHugeSell: false,
    mcapSpikeNoOrganicVolume: false,
    deployerLinkedSelling: false,
    abnormalEarlyVolume: false
  },
  deployer: { priorRugs: 0, fundingSource: "cex", priorLaunches: null, priorDeadLaunches: null, graduatedLaunches: null },
  socials: { website: null, twitter: null, telegram: null, verified: null },
  // +10 no socials
  smartMoney: { accumulating: false, exiting: false, walletCount: 0 },
  launch: null,
  // launchpad factors don't apply to fixtures — keeps the walkthrough arithmetic exact
  narratives: [],
  sources: { gmgn: "mock", solana: "mock", launches: "mock", rugcheck: "mock", deployer: "mock" },
  fetchedAt: now()
};
var FIXTURE_WATCH = {
  identity: {
    address: "WifCat22222222222222222222222222222222222222",
    symbol: "WIFCAT",
    name: "Wif Cat (mock)",
    chain: "sol",
    ageMinutes: 22,
    // +10 with abnormalEarlyVolume
    logoUri: null
  },
  mint: {
    mintAuthorityActive: false,
    freezeAuthorityActive: false,
    metadataMutable: true,
    // +5
    isToken2022: false,
    transferFeeBps: null,
    feeAuthorityActive: false,
    permanentDelegateActive: false,
    transferHookActive: false,
    defaultAccountFrozen: false,
    nonTransferable: false
  },
  holders: {
    holderCount: 5400,
    top5Pct: 58,
    top10Pct: 65,
    // +15
    largestNonLpWalletPct: 11,
    bundledLaunchPct: 9,
    smartMoneyPct: null,
    devHoldsPct: null
  },
  market: {
    priceEur: 14e-4,
    marketCapEur: 17e5,
    // +10 with thin liquidity below
    liquidityEur: 38e3,
    volume24hEur: 95e4,
    lpStatus: "burned",
    sellSimulation: { ok: true, slippagePct: 6 },
    priceChange1h: null,
    priceChange6h: null,
    priceChange24h: null,
    buys1h: null,
    sells1h: null
  },
  behavior: {
    volumeSpikeFlatPrice: false,
    manySmallBuysOneHugeSell: false,
    mcapSpikeNoOrganicVolume: false,
    deployerLinkedSelling: false,
    abnormalEarlyVolume: true
  },
  deployer: { priorRugs: 0, fundingSource: "cex", priorLaunches: null, priorDeadLaunches: null, graduatedLaunches: null },
  socials: { website: "https://wifcat.example", twitter: "https://x.com/wifcat", telegram: null, verified: false },
  // +5
  smartMoney: { accumulating: false, exiting: false, walletCount: 0 },
  launch: null,
  // launchpad factors don't apply to fixtures — keeps the walkthrough arithmetic exact
  narratives: [],
  sources: { gmgn: "mock", solana: "mock", launches: "mock", rugcheck: "mock", deployer: "mock" },
  fetchedAt: now()
};
var FIXTURE_NEUTRAL = {
  identity: {
    address: "Quokka33333333333333333333333333333333333333",
    symbol: "QUOKKA",
    name: "Quokka (mock)",
    chain: "sol",
    ageMinutes: 4320,
    // 3 days
    logoUri: null
  },
  mint: {
    mintAuthorityActive: false,
    freezeAuthorityActive: false,
    metadataMutable: false,
    isToken2022: false,
    transferFeeBps: null,
    feeAuthorityActive: false,
    permanentDelegateActive: false,
    transferHookActive: false,
    defaultAccountFrozen: false,
    nonTransferable: false
  },
  holders: {
    holderCount: 18200,
    top5Pct: 15,
    top10Pct: 24,
    largestNonLpWalletPct: 4.5,
    bundledLaunchPct: 2,
    smartMoneyPct: null,
    devHoldsPct: 0.4
  },
  market: {
    priceEur: 0.021,
    marketCapEur: 19e5,
    liquidityEur: 26e4,
    volume24hEur: 78e4,
    lpLockedPct: 100,
    lpStatus: "burned",
    sellSimulation: { ok: true, slippagePct: 2 },
    priceChange1h: null,
    priceChange6h: null,
    priceChange24h: null,
    buys1h: null,
    sells1h: null
  },
  behavior: {
    volumeSpikeFlatPrice: false,
    manySmallBuysOneHugeSell: false,
    mcapSpikeNoOrganicVolume: false,
    deployerLinkedSelling: false,
    abnormalEarlyVolume: false
  },
  deployer: { priorRugs: 0, fundingSource: "cex", priorLaunches: null, priorDeadLaunches: null, graduatedLaunches: null },
  socials: {
    website: "https://quokka.example",
    twitter: "https://x.com/quokka",
    telegram: "https://t.me/quokka",
    verified: true
    // -5
  },
  smartMoney: { accumulating: true, exiting: false, walletCount: 6 },
  // -10 (strong)
  activity: {
    holderChange1h: 1,
    holderChange24h: 6,
    organicBuyers1h: 9,
    organicBuyers24h: 60,
    traders1h: 90,
    traders24h: 1500,
    netBuyers1h: 8,
    organicShare24h: 0.07,
    organicScore: 66
  },
  launch: null,
  // launchpad factors don't apply to fixtures — keeps the walkthrough arithmetic exact
  narratives: [],
  sources: { gmgn: "mock", solana: "mock", launches: "mock", rugcheck: "mock", deployer: "mock" },
  fetchedAt: now()
};
var ALL_FIXTURES = [FIXTURE_AVOID, FIXTURE_WATCH, FIXTURE_NEUTRAL];
function fixtureForAddress(address) {
  const exact = ALL_FIXTURES.find((f) => f.identity.address === address);
  const base = exact ?? ALL_FIXTURES[simpleHash(address) % ALL_FIXTURES.length];
  return {
    ...base,
    identity: { ...base.identity, address },
    fetchedAt: Date.now()
  };
}
function simpleHash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = h * 31 + s.charCodeAt(i) >>> 0;
  }
  return h;
}

// lib/gmgnClient.ts
function parseGmgn(raw) {
  const { security, tokenInfo, preview, feeDist, slippage, topBuyers } = raw;
  const out = { ...EMPTY };
  if (security !== null) {
    out.mintRenounced = asBool(pick(security, ["renounced_mint", "security.renounced_mint"]));
    out.freezeRenounced = asBool(pick(security, ["renounced_freeze_account", "security.renounced_freeze_account"]));
    out.isHoneypot = asBool(pick(security, ["is_honeypot", "security.is_honeypot"]));
    out.isBlacklist = asBool(pick(security, ["is_blacklist", "security.is_blacklist"]));
    out.top10Pct = ratioToPct(asNumber(pick(security, ["top_10_holder_rate", "security.top_10_holder_rate"])));
    const buyTax = asNumber(pick(security, ["buy_tax", "security.buy_tax"]));
    const sellTax = asNumber(pick(security, ["sell_tax", "security.sell_tax"]));
    const avgTax = asNumber(pick(security, ["average_tax", "security.average_tax"]));
    const maxTax = [buyTax, sellTax, avgTax].reduce(
      (m, t) => t === null ? m : m === null ? t : Math.max(m, t),
      null
    );
    out.taxBps = taxToBps(maxTax);
    out.lpStatus = deriveLpStatus(security);
  }
  if (tokenInfo !== null) {
    out.holderCount = out.holderCount ?? asNumber(pick(tokenInfo, ["holder_count"]));
    out.liquidityEur = usdToEur(asNumber(pick(tokenInfo, ["liquidity"])));
    const createdSec = asNumber(pick(tokenInfo, ["creation_timestamp", "open_timestamp"]));
    if (createdSec !== null) out.ageMinutes = Math.max(0, (Date.now() / 1e3 - createdSec) / 60);
  }
  if (preview !== null) {
    out.symbol = asString(pick(preview, ["symbol", "token.symbol"]));
    out.name = asString(pick(preview, ["name", "token.name"]));
    out.marketCapEur = usdToEur(asNumber(pick(preview, ["mc", "market_cap", "usd_market_cap"])));
    out.priceEur = usdToEur(asNumber(pick(preview, ["price", "usd_price"])));
    out.volume24hEur = usdToEur(asNumber(pick(preview, ["volume_24h", "volume24h", "v24h"])));
    const twitter = asString(pick(preview, ["twitter", "socials.twitter", "twitter_username", "link.twitter_username"]));
    const website = asString(pick(preview, ["website", "socials.website", "link.website"]));
    const telegram = asString(pick(preview, ["telegram", "socials.telegram", "link.telegram"]));
    out.socials = { website, twitter, telegram, verified: null };
  }
  if (feeDist !== null) {
    const feeAuth = pick(feeDist, ["fee_authority"]);
    out.feeAuthorityActive = feeAuth === void 0 ? null : feeAuth !== null && feeAuth !== "";
    const royaltyBps = asNumber(pick(feeDist, ["royalty", "royalty_bps"]));
    if (out.taxBps === null && royaltyBps !== null) out.taxBps = royaltyBps;
  }
  if (slippage !== null) {
    out.sellSlippagePct = ratioToPct(asNumber(pick(slippage, ["recommend_sell_slippage", "sell_slippage"])));
    out.hasTax = asBool(pick(slippage, ["has_tax"]));
  }
  if (topBuyers !== null) {
    out.top10Pct = out.top10Pct ?? ratioToPct(asNumber(pick(topBuyers, ["top_10_holder_rate", "holders.top_10_holder_rate"])));
    out.sniperHoldPct = ratioToPct(
      asNumber(pick(topBuyers, ["top70_sniper_hold_rate", "holders.top70_sniper_hold_rate", "sniper_hold_rate"]))
    );
    const smartCount = asNumber(
      pick(topBuyers, ["smart_degen_count", "holders.smart_degen_count", "smart_wallets", "smart_money_count"])
    );
    const smartSells = asNumber(pick(topBuyers, ["smart_sell_count", "holders.smart_sell_count"]));
    if (smartCount !== null || smartSells !== null) {
      out.smartMoney = {
        accumulating: smartCount !== null && smartCount > 0,
        exiting: smartSells !== null && smartSells > Math.max(1, smartCount ?? 0),
        walletCount: smartCount
      };
    }
  }
  const anyData = out.mintRenounced !== null || out.marketCapEur !== null || out.liquidityEur !== null || out.holderCount !== null;
  const allCore = security !== null && tokenInfo !== null && preview !== null;
  out.status = anyData ? allCore ? "ok" : "partial" : "unavailable";
  return out;
}
function deriveLpStatus(security) {
  const burnStatus = asString(pick(security, ["burn_status", "security.burn_status"]));
  const burnRatio = ratioToPct(asNumber(pick(security, ["burn_ratio", "security.burn_ratio"])));
  if (burnStatus === "burn" || burnRatio !== null && burnRatio >= 95) return "burned";
  const lockSummary = pick(security, ["lock_summary", "security.lock_summary"]);
  if (lockSummary && typeof lockSummary === "object") {
    const isLocked = asBool(pick(lockSummary, ["is_locked"]));
    const lockPct = ratioToPct(asNumber(pick(lockSummary, ["lock_percent"])));
    const details = pick(lockSummary, ["lock_detail"]);
    const blackhole = Array.isArray(details) && details.some((d) => asBool(pick(d, ["is_blackhole"])) === true);
    if (isLocked === true && (lockPct === null || lockPct >= 90)) return blackhole ? "burned" : "locked";
  }
  if (burnStatus !== null || burnRatio !== null) return "unlocked";
  return "unknown";
}
var usdToEur = (v) => v === null ? null : v * EUR_PER_USD;
function ratioToPct(v) {
  if (v === null) return null;
  return v <= 1 ? v * 100 : v;
}
function taxToBps(v) {
  if (v === null) return null;
  if (v <= 1) return Math.round(v * 1e4);
  if (v <= 100) return Math.round(v * 100);
  return Math.round(v);
}
function asBool(v) {
  if (typeof v === "boolean") return v;
  if (v === 1 || v === "1" || v === "true") return true;
  if (v === 0 || v === "0" || v === "false") return false;
  return null;
}
function emptyGmgnData() {
  return { ...EMPTY };
}
var EMPTY = {
  status: "unavailable",
  symbol: null,
  name: null,
  ageMinutes: null,
  priceEur: null,
  marketCapEur: null,
  liquidityEur: null,
  volume24hEur: null,
  mintRenounced: null,
  freezeRenounced: null,
  isHoneypot: null,
  isBlacklist: null,
  taxBps: null,
  lpStatus: null,
  feeAuthorityActive: null,
  sellSlippagePct: null,
  hasTax: null,
  holderCount: null,
  top10Pct: null,
  sniperHoldPct: null,
  socials: null,
  smartMoney: null,
  behavior: null
};

// lib/qualityScorer.ts
function fmtK2(n) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(0)}k`;
  return n.toFixed(0);
}
function scoreQuality(a, w = QUALITY_WEIGHTS, l = QUALITY_LIMITS) {
  const reasons = [];
  const hit = (points, text) => reasons.push({ points, text });
  const insufficientData = a.mint === null && a.market === null && a.holders === null;
  if (insufficientData) {
    return { qualityScore: 0, reasons, insufficientData: true };
  }
  const sm = a.smartMoney;
  const trackedPct = a.holders?.smartMoneyPct ?? null;
  if (sm?.accumulating === true && sm.exiting !== true) {
    const strong = sm.walletCount !== null && sm.walletCount >= 3;
    hit(
      strong ? w.smartMoneyStrong : w.smartMoneyLight,
      `Smart-money wallets accumulating${sm.walletCount ? ` (${sm.walletCount})` : ""}.`
    );
  } else if (trackedPct !== null && trackedPct >= l.smartWalletLightPct) {
    const strong = trackedPct >= l.smartWalletStrongPct;
    hit(
      strong ? w.smartWalletStrong : w.smartWalletLight,
      `Your tracked wallets hold ${trackedPct.toFixed(1)}% of supply.`
    );
  }
  const d = a.deployer;
  if (d?.priorLaunches !== null && d?.priorLaunches !== void 0 && d.graduatedLaunches !== null && d.priorLaunches >= l.minLaunchesForProven && d.graduatedLaunches / d.priorLaunches >= l.minGraduationRate) {
    hit(w.provenDeployer, `Creator track record: ${d.graduatedLaunches}/${d.priorLaunches} prior launches graduated.`);
  }
  const s = a.socials;
  if (s?.verified === true) hit(w.verifiedSocials, "Verified website/Twitter/Telegram.");
  if (s && s.website && hasOwnXAccount(s.twitter) && s.telegram) {
    hit(w.fullSocialPresence, "Full social presence (site + Twitter + Telegram).");
  }
  const lp = a.market?.lpStatus;
  if (lp === "burned") hit(w.lpBurned, "LP burned \u2014 liquidity cannot be pulled.");
  else if (lp === "locked") hit(w.lpLocked, "LP locked with a third-party locker.");
  if (a.mint?.mintAuthorityActive === false && a.mint?.freezeAuthorityActive === false) {
    hit(w.authoritiesRevoked, "Mint AND freeze authority revoked.");
  }
  const h = a.holders;
  if (h?.top10Pct !== null && h?.top10Pct !== void 0 && h.top10Pct <= l.healthyTop10Pct) {
    hit(w.healthyDistribution, `Healthy distribution \u2014 top 10 hold only ${h.top10Pct.toFixed(0)}%.`);
  }
  if (h?.holderCount !== null && h?.holderCount !== void 0) {
    if (h.holderCount >= l.largeHolderCount) hit(w.holderBaseLarge, `${h.holderCount.toLocaleString()} holders.`);
    else if (h.holderCount >= l.minHolderCount) hit(w.holderBase, `${h.holderCount.toLocaleString()} holders.`);
  }
  const m = a.market;
  if (m?.liquidityEur !== null && m?.liquidityEur !== void 0 && m.marketCapEur !== null) {
    if (m.liquidityEur >= l.minLiquidityEur && m.liquidityEur / m.marketCapEur >= l.minLiqMcapRatio) {
      hit(w.liquidityDepth, `Real liquidity depth ($${Math.round(m.liquidityEur / 1e3)}k, ${(m.liquidityEur / m.marketCapEur * 100).toFixed(0)}% of cap).`);
    }
  }
  if (a.launch?.bondingCurveComplete === true) {
    hit(w.graduated, "Graduated its bonding curve \u2014 survived the launchpad.");
  } else if (a.launch?.bondingCurveComplete === false && a.market?.marketCapEur != null) {
    const progress = a.launch.curveProgressPct != null ? a.launch.curveProgressPct / 100 : null;
    const pts = progress === null ? 0 : Math.round(w.curveTraction * progress);
    if (pts > 0 && progress !== null) {
      hit(pts, `Curve traction: $${fmtK2(a.market.marketCapEur)} cap (${Math.round(progress * 100)}% to graduation).`);
    }
  }
  const people = a.activity?.organicBuyers24h ?? null;
  if (people !== null && people >= l.minRealBuyers) {
    hit(w.realBuyers, `${people} real people (not bots) bought in 24h.`);
    if (people >= l.minRealBuyers * 3) hit(w.realBuyersMany, "Broad real demand.");
  }
  const age = a.identity.ageMinutes;
  if (age !== null) {
    if (age >= 7 * 1440) hit(w.survived7d, "Survived 7+ days with data intact.");
    else if (age >= 1440) hit(w.survived24h, "Survived 24+ hours.");
  }
  reasons.sort((x, y) => y.points - x.points);
  const qualityScore = Math.min(
    100,
    Math.max(0, Math.round(reasons.reduce((sum, r) => sum + r.points, 0)))
  );
  return { qualityScore, reasons, insufficientData: false };
}

// lib/riskScorer.ts
function signalForScore(score, thresholds = SIGNAL_THRESHOLDS) {
  for (const t of thresholds) {
    if (score >= t.min) return t.signal;
  }
  return "NEUTRAL";
}
function scoreToken(a, w = WEIGHTS, l = LIMITS) {
  const reasons = [];
  const mitigations = [];
  const dataGaps = [];
  const hit = (points, text) => reasons.push({ points, text });
  const mitigate = (points, text) => mitigations.push({ points, text });
  const gap = (text) => dataGaps.push(text);
  const mint = a.mint;
  if (!mint) {
    gap("On-chain mint data unavailable \u2014 mint/freeze authority and Token-2022 fees were NOT checked.");
  } else {
    if (mint.mintAuthorityActive === true) {
      hit(w.mintAuthorityActive, "Mint authority active \u2014 supply can be inflated at any time.");
    } else if (mint.mintAuthorityActive === null) {
      gap("Mint authority status unknown.");
    }
    if (mint.freezeAuthorityActive === true) {
      hit(w.freezeAuthorityActive, "Freeze authority active \u2014 dev can freeze holder wallets (honeypot-style trap).");
    } else if (mint.freezeAuthorityActive === null) {
      gap("Freeze authority status unknown.");
    }
    if (mint.transferFeeBps !== null) {
      if (mint.transferFeeBps > l.transferFeeVeryHighBps) {
        hit(
          w.transferFeeVeryHigh,
          `Token-2022 transfer fee is ${(mint.transferFeeBps / 100).toFixed(1)}% \u2014 very high transfer tax reduces exit value.`
        );
      } else if (mint.transferFeeBps > l.transferFeeHighBps) {
        hit(
          w.transferFeeHigh,
          `Token-2022 transfer fee is ${(mint.transferFeeBps / 100).toFixed(1)}% \u2014 high transfer tax reduces exit value.`
        );
      }
    } else if (mint.isToken2022 === true) {
      gap("Token-2022 mint but transfer-fee extension could not be read.");
    }
    if (mint.feeAuthorityActive === true) {
      hit(w.feeAuthorityActive, "Fee/withdraw authority still active \u2014 fees can be changed after you buy.");
    }
    if (mint.metadataMutable === true) {
      hit(w.metadataMutable, "Metadata mutable \u2014 token identity (name/symbol/socials) can be changed post-launch.");
    } else if (mint.metadataMutable === null) {
      gap("Metadata mutability unknown (needs a DAS-capable RPC such as Helius).");
    }
    if (mint.permanentDelegateActive === true) {
      hit(w.permanentDelegate, "PERMANENT DELEGATE set \u2014 the dev can seize tokens out of your wallet.");
    }
    if (mint.nonTransferable === true) {
      hit(w.nonTransferable, "Token is NON-TRANSFERABLE (soulbound) \u2014 you cannot sell at all.");
    }
    if (mint.defaultAccountFrozen === true) {
      hit(w.defaultAccountFrozen, "New holder accounts start FROZEN \u2014 classic modern honeypot setup.");
    }
    if (mint.transferHookActive === true) {
      hit(w.transferHook, "Transfer hook installed \u2014 transfers run dev code that can block sells.");
    }
    if (mint.isToken2022 === true && (mint.permanentDelegateActive === null || mint.transferHookActive === null)) {
      gap("Token-2022 extension traps (permanent delegate / transfer hook) could not be read.");
    }
  }
  const market = a.market;
  const lpSecured = market ? market.lpStatus === "burned" || market.lpStatus === "locked" : null;
  if (!market) {
    gap("Market data (liquidity, market cap, LP status) unavailable.");
  } else {
    if (market.lpStatus === "unknown") {
      gap("LP burn/lock status could not be determined.");
    } else if (lpSecured === false) {
      const detail = market.lpStatus === "deployer_held" ? "held by the deployer" : "unlocked";
      hit(w.lpNotSecured, `LP not burned/locked (${detail}) \u2014 liquidity can be pulled: classic rug vector.`);
    }
    const sim = market.sellSimulation;
    if (sim === null) {
      gap("Sell simulation unavailable \u2014 honeypot-like behavior was NOT checked.");
    } else if (!sim.ok || sim.slippagePct !== null && sim.slippagePct > l.sellSlippageMaxPct) {
      const why = !sim.ok ? "a simulated sell fails" : `simulated sell slippage is ${sim.slippagePct}%`;
      hit(w.sellSimulationFailed, `Honeypot-like behavior detected \u2014 ${why}.`);
    }
    if (market.liquidityEur !== null && market.marketCapEur !== null) {
      if (market.liquidityEur < l.thinLiquidityEur && market.marketCapEur > l.thinLiqMcapEur) {
        hit(
          w.thinLiquidityVsMcap,
          `Thin liquidity ($${fmtK3(market.liquidityEur)}) vs. cap ($${fmtK3(market.marketCapEur)}) \u2014 easy to manipulate.`
        );
      }
      if (market.marketCapEur < l.microMcapEur && lpSecured === false) {
        hit(w.microMcapUnlockedLp, `Micro cap ($${fmtK3(market.marketCapEur)}) with unsecured LP \u2014 high rug exposure.`);
      }
    } else {
      gap("Liquidity/market-cap figures incomplete.");
    }
  }
  const live2 = assessLiveState(a.market);
  if (live2.state === "DEAD") {
    hit(w.alreadyDead, `ALREADY RUGGED/DEAD \u2014 ${live2.reasons[0] ?? "market collapsed."}`);
  } else if (live2.state === "DUMPING") {
    hit(w.activelyDumping, `DUMPING NOW \u2014 ${live2.reasons[0] ?? "price falling hard."}`);
  } else if (live2.state === "UNKNOWN" && a.market !== null) {
    gap("Live price momentum unavailable \u2014 cannot tell if it is already dumping.");
  }
  if (a.audit?.rugged === true && live2.state !== "DEAD") {
    hit(w.alreadyDead, "Marked as RUGGED by RugCheck (independent auditor).");
  }
  const h = a.holders;
  if (!h) {
    gap("Holder distribution unavailable.");
  } else {
    if (h.top10Pct !== null && h.top10Pct > l.top10Pct) {
      hit(w.top10Concentrated, `Top 10 holders control ${h.top10Pct.toFixed(0)}% of supply (LP/burn excluded).`);
    }
    if (h.largestNonLpWalletPct !== null && h.largestNonLpWalletPct > l.singleWalletPct) {
      hit(w.singleWalletDominant, `A single non-LP wallet holds ${h.largestNonLpWalletPct.toFixed(0)}% of supply.`);
    }
    if (h.top5Pct !== null && h.holderCount !== null && h.top5Pct > l.top5Pct && h.holderCount >= l.top5MinHolders) {
      hit(
        w.top5EffectiveConcentration,
        `Top 5 wallets hold ${h.top5Pct.toFixed(0)}% despite ${h.holderCount} holders \u2014 looks distributed but is effectively concentrated.`
      );
    }
    if (h.devHoldsPct !== null && h.devHoldsPct >= l.devHoldsPct) {
      hit(w.devHoldingsHigh, `Dev wallet holds ${h.devHoldsPct.toFixed(1)}% of supply \u2014 can dump on holders.`);
    }
    if (h.bundledLaunchPct !== null && h.bundledLaunchPct > l.bundledPct) {
      hit(
        w.bundledLaunch,
        `${h.bundledLaunchPct.toFixed(0)}% of supply was bundled/sniped at launch by wallets funded from one source.`
      );
    }
  }
  if (a.suspicious === true) hit(w.flaggedSuspicious, "Flagged as suspicious by Jupiter.");
  const launch = a.launch;
  if (launch) {
    if (launch.bannedOnPlatform === true) {
      hit(w.platformBanned, "Banned/flagged on its own launch platform.");
    }
    if (launch.mayhem === true) {
      hit(w.mayhemActive, "Mayhem mode \u2014 the platform's bot holds half the supply and moves the price; the market cap isn't real demand.");
    }
    if (launch.bondingCurveComplete === false) {
      hit(w.bondingCurveActive, "Still on the launch bonding curve \u2014 ultra-early, most such coins fail.");
    }
    if (a.identity.ageMinutes !== null && a.identity.ageMinutes < l.youngAgeMinutes) {
      hit(
        w.brandNewLaunch,
        `Brand-new launch (${Math.round(a.identity.ageMinutes)} min) \u2014 the peak rug/failure window.`
      );
    }
    if (launch.bondingCurveComplete === false && a.holders) {
      const lw = a.holders.largestNonLpWalletPct;
      if (lw !== null && lw >= l.earlyWhalePct) {
        hit(w.earlyWhaleWallet, `One wallet already grabbed ${lw.toFixed(1)}% of total supply this early \u2014 dev/sniper dump risk.`);
      }
      const t10 = a.holders.top10Pct;
      if (t10 !== null && t10 >= l.earlyTop10Pct) {
        hit(w.earlyTopConcentration, `Top wallets already hold ${t10.toFixed(1)}% of supply this early.`);
      }
    }
  }
  const b = a.behavior;
  if (b) {
    if (b.mcapSpikeNoOrganicVolume === true) {
      hit(w.mcapSpikeNoOrganicVolume, "Market cap spiked with no matching organic volume.");
    }
    if (a.identity.ageMinutes !== null && a.identity.ageMinutes < l.youngAgeMinutes && b.abnormalEarlyVolume === true) {
      hit(
        w.youngTokenAbnormalVolume,
        `Token is only ${Math.round(a.identity.ageMinutes)} min old with abnormal volume.`
      );
    }
    if (b.deployerLinkedSelling === true) {
      hit(w.deployerLinkedSelling, "Deployer-linked wallets are selling shortly after launch.");
    }
    if (b.volumeSpikeFlatPrice === true) {
      hit(w.volumeSpikeFlatPrice, "Volume spike with flat price \u2014 wash-trading pattern.");
    }
    if (b.manySmallBuysOneHugeSell === true) {
      hit(w.manySmallBuysOneHugeSell, "Many small buys followed by one huge sell \u2014 exit-scam pattern.");
    }
  } else {
    gap("Trade-behavior heuristics unavailable.");
  }
  const d = a.deployer;
  if (!d) {
    gap("Deployer wallet history unavailable.");
  } else {
    if (d.priorRugs !== null && d.priorRugs > 0) {
      hit(w.deployerPriorRugs, `Deployer wallet linked to ${d.priorRugs} prior rug${d.priorRugs > 1 ? "s" : ""}.`);
    }
    if (d.fundingSource === "known_rugger") {
      hit(w.deployerFundedByRugger, "Deployer was funded from a wallet linked to known rugs.");
    }
    if (d.priorLaunches !== null && d.priorDeadLaunches !== null && d.priorLaunches >= l.serialMinLaunches && d.priorDeadLaunches / d.priorLaunches >= l.serialDeadRatio) {
      hit(
        w.serialDeployer,
        `Serial launcher \u2014 this dev made ${d.priorLaunches.toLocaleString("en-US")} coins before; ${(d.priorLaunches - d.priorDeadLaunches).toLocaleString("en-US")} ever graduated.`
      );
    } else if (d.priorLaunches !== null && d.priorLaunches >= 3 && (d.graduatedLaunches ?? 0) === 0) {
      hit(w.repeatLauncher, `Dev launched ${d.priorLaunches} coins before and none graduated.`);
    }
  }
  const s = a.socials;
  if (!s) {
    gap("Social links unavailable.");
  } else {
    const hasAny = Boolean(s.website || s.twitter || s.telegram);
    if (!hasAny) {
      hit(w.noSocials, "No website, Twitter or Telegram found.");
    } else if (s.verified === false) {
      hit(w.unverifiedSocials, "Socials present but unverified.");
    } else if (s.verified === true) {
      mitigate(w.verifiedSocials, "Verified website/Twitter/Telegram.");
    }
  }
  const sm = a.smartMoney;
  if (sm) {
    if (sm.exiting === true) {
      hit(w.smartMoneyExiting, "Smart-money wallets are exiting this token.");
    } else if (sm.accumulating === true) {
      const strong = sm.walletCount !== null && sm.walletCount >= l.smartMoneyStrongWallets;
      mitigate(
        strong ? w.smartMoneyAccumulatingStrong : w.smartMoneyAccumulatingLight,
        `Known smart-money wallets accumulating${sm.walletCount ? ` (${sm.walletCount} wallets)` : ""}.`
      );
    }
  } else {
    gap("Smart-money flow data unavailable.");
  }
  const positive = reasons.reduce((sum, r) => sum + r.points, 0);
  const rawMitigation = mitigations.reduce((sum, r) => sum + r.points, 0);
  const terminal = live2.state === "DEAD" || a.audit?.rugged === true;
  const cappedMitigation = terminal ? 0 : Math.max(rawMitigation, -MITIGATION_CAP);
  const riskScore = clamp(Math.round(positive + cappedMitigation), 0, 100);
  reasons.sort((x, y) => y.points - x.points);
  const insufficientData = a.mint === null && a.market === null && a.holders === null;
  return {
    riskScore,
    signal: signalForScore(riskScore),
    reasons,
    mitigations,
    dataGaps,
    insufficientData
  };
}
function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}
function fmtK3(n) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(0)}k`;
  return n.toFixed(0);
}

// lib/settings.ts
var KEY = "ck:settings";
var current = { heliusKey: null, xBearerToken: null, bankrollUsd: null, riskPct: null };
var clean = (v) => typeof v === "string" && v.trim() ? v.trim() : null;
var posNum = (v) => typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
async function loadSettings() {
  const d = await chrome.storage.local.get(KEY);
  const s = d[KEY];
  if (s) {
    current = {
      heliusKey: clean(s.heliusKey),
      xBearerToken: clean(s.xBearerToken),
      bankrollUsd: posNum(s.bankrollUsd),
      riskPct: posNum(s.riskPct)
    };
  }
}
async function setSettings(patch) {
  current = {
    heliusKey: "heliusKey" in patch ? clean(patch.heliusKey) : current.heliusKey,
    xBearerToken: "xBearerToken" in patch ? clean(patch.xBearerToken) : current.xBearerToken,
    bankrollUsd: "bankrollUsd" in patch ? posNum(patch.bankrollUsd) : current.bankrollUsd,
    riskPct: "riskPct" in patch ? posNum(patch.riskPct) : current.riskPct
  };
  await chrome.storage.local.set({ [KEY]: current });
  return current;
}
function getSettings() {
  return current;
}
function hasHelius() {
  return Boolean(current.heliusKey);
}
function xBearerToken() {
  return current.xBearerToken;
}
function hasX() {
  return Boolean(current.xBearerToken);
}
function rpcUrlPool() {
  if (current.heliusKey) return [`https://mainnet.helius-rpc.com/?api-key=${current.heliusKey}`];
  return SOLANA.rpcUrl ? [SOLANA.rpcUrl] : [];
}
function activeSupportsDas() {
  return hasHelius() || SOLANA.supportsDas;
}

// lib/twitterClient.ts
function xMonitorQuery(symbol, address) {
  const sym = (symbol ?? "").replace(/[^A-Za-z0-9]/g, "");
  return sym ? `$${sym}` : address;
}
async function fetchXBuzz(symbol, address, bearer) {
  if (!bearer) return null;
  const base = xMonitorQuery(symbol, address);
  const query = `${base} -is:retweet`;
  const url = `https://api.twitter.com/2/tweets/search/recent?query=${encodeURIComponent(query)}&max_results=50&expansions=author_id&user.fields=verified,public_metrics`;
  try {
    const res = await fetch(url, { headers: { authorization: `Bearer ${bearer}` } });
    if (!res.ok) return null;
    const json = await res.json();
    const tweetCount = Array.isArray(json.data) ? json.data.length : 0;
    const users = json.includes?.users ?? [];
    const notableAuthors = users.filter((u) => {
      const followers = asNumber(u.public_metrics?.followers_count) ?? 0;
      return u.verified === true || followers >= 1e4;
    }).map((u) => `@${String(u.username ?? "")}`).filter((h) => h.length > 1).slice(0, 5);
    return { tweetCount, notableAuthors, query: base };
  } catch {
    return null;
  }
}

// lib/watchAlerts.ts
function computeWatchAlerts(baseline, current2) {
  const alerts = [];
  const t = WATCHLIST.alerts;
  const lpWasSecured = baseline.lpStatus === "burned" || baseline.lpStatus === "locked";
  const lpNowSecured = current2.lpStatus === "burned" || current2.lpStatus === "locked";
  if (lpWasSecured && !lpNowSecured && current2.lpStatus !== "unknown") {
    alerts.push({
      kind: "lp-unsecured",
      message: `LP is no longer ${baseline.lpStatus} (now ${current2.lpStatus.replace("_", " ")}) \u2014 rug risk changed.`
    });
  }
  if (baseline.liquidityEur !== null && current2.liquidityEur !== null && baseline.liquidityEur > 0) {
    const dropPct = (1 - current2.liquidityEur / baseline.liquidityEur) * 100;
    if (dropPct >= t.liquidityDropPct) {
      alerts.push({ kind: "liquidity-drop", message: `Liquidity down ${dropPct.toFixed(0)}% since you started watching.` });
    }
  }
  if (baseline.marketCapEur !== null && current2.marketCapEur !== null && baseline.marketCapEur > 0) {
    const dropPct = (1 - current2.marketCapEur / baseline.marketCapEur) * 100;
    if (dropPct >= t.marketCapDropPct) {
      alerts.push({ kind: "mcap-drop", message: `Market cap down ${dropPct.toFixed(0)}% since you started watching.` });
    }
  }
  if (baseline.devHoldsPct !== null && current2.devHoldsPct !== null && baseline.devHoldsPct - current2.devHoldsPct >= t.devSoldPointsDrop) {
    alerts.push({
      kind: "dev-selling",
      message: `Dev wallet cut holdings from ${baseline.devHoldsPct.toFixed(1)}% to ${current2.devHoldsPct.toFixed(1)}% \u2014 dev is selling.`
    });
  }
  if (current2.liveState === "DEAD" && baseline.liveState !== "DEAD") {
    alerts.push({ kind: "dead", message: "Liquidity pulled / price collapsed \u2014 this coin looks rugged. Exit if you still can." });
  } else if (current2.liveState === "DUMPING" && baseline.liveState !== "DUMPING" && baseline.liveState !== "DEAD") {
    alerts.push({ kind: "dumping", message: "Dumping right now \u2014 sharp drop and/or sells dominating in the last hour." });
  }
  if (baseline.grade !== null && current2.grade !== null && baseline.grade - current2.grade >= t.gradeDrop) {
    alerts.push({
      kind: "grade-collapse",
      message: `King Grade fell ${baseline.grade}% \u2192 ${current2.grade}% \u2014 risk profile worsened.`
    });
  }
  return alerts;
}

// lib/ed25519.ts
var P = (1n << 255n) - 19n;
var D = 37095705934669439343138083508754565189542113879843219016388785533085940283555n;
var ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function powMod(b, e) {
  let r = 1n;
  let base = b % P;
  for (let x = e; x > 0n; x >>= 1n) {
    if (x & 1n) r = r * base % P;
    base = base * base % P;
  }
  return r;
}
var memo = /* @__PURE__ */ new Map();
function isWalletAddress(addr) {
  const hit = memo.get(addr);
  if (hit !== void 0) return hit;
  const r = compute(addr);
  if (memo.size > 5e3) memo.clear();
  memo.set(addr, r);
  return r;
}
function compute(addr) {
  let n = 0n;
  for (const c of addr) {
    const i = ALPHABET.indexOf(c);
    if (i < 0) return null;
    n = n * 58n + BigInt(i);
  }
  if (n >> 256n || addr.length < 32) return null;
  let y = 0n;
  for (let i = 0; i < 32; i++) {
    y = y << 8n | n & 255n;
    n >>= 8n;
  }
  y &= (1n << 255n) - 1n;
  if (y >= P) return false;
  const y2 = y * y % P;
  const x2 = (y2 - 1n + P) % P * powMod((D * y2 + 1n) % P, P - 2n) % P;
  return x2 === 0n || powMod(x2, (P - 1n) / 2n) === 1n;
}

// lib/holderMath.ts
var SYSTEM_PROGRAM = "11111111111111111111111111111111";
function classifyHolder(acc3, burnAddresses, knownPoolOwners) {
  if (acc3.owner !== null && burnAddresses.has(acc3.owner)) return "burn";
  if (acc3.owner !== null && knownPoolOwners.has(acc3.owner)) return "program";
  if (acc3.ownerProgram !== null && acc3.ownerProgram !== SYSTEM_PROGRAM) return "program";
  if (acc3.owner !== null && isWalletAddress(acc3.owner) === false) return "program";
  return "wallet";
}
function computeConcentration(accounts, supply, burnAddresses, knownPoolOwners = /* @__PURE__ */ new Set()) {
  if (!(supply > 0)) return null;
  const pct4 = (xs) => Math.min(100, xs.reduce((s, a) => s + a.amount, 0) / supply * 100);
  const wallets = [];
  const programs = [];
  const burns = [];
  for (const a of accounts) {
    const kind = classifyHolder(a, burnAddresses, knownPoolOwners);
    (kind === "wallet" ? wallets : kind === "program" ? programs : burns).push(a);
  }
  const byOwner = /* @__PURE__ */ new Map();
  for (const w of wallets) {
    const k = w.owner ?? `acct:${w.address}`;
    byOwner.set(k, (byOwner.get(k) ?? 0) + w.amount);
  }
  const ranked = [...byOwner.values()].sort((a, b) => b - a).map((amount) => ({ amount }));
  return {
    top5Pct: pct4(ranked.slice(0, 5)),
    top10Pct: pct4(ranked.slice(0, 10)),
    largestWalletPct: ranked.length > 0 ? pct4(ranked.slice(0, 1)) : null,
    programHeldPct: pct4(programs),
    burnedPct: pct4(burns)
  };
}
function effectiveTransferFeeBps(olderBps, newerBps) {
  if (olderBps === null && newerBps === null) return null;
  return Math.max(olderBps ?? 0, newerBps ?? 0);
}
function uiAmountOf(v) {
  if (!v) return null;
  for (const raw of [v.uiAmountString, v.uiAmount]) {
    const n = typeof raw === "string" ? Number(raw) : typeof raw === "number" ? raw : NaN;
    if (Number.isFinite(n)) return n;
  }
  return null;
}

// lib/rugcheckClient.ts
var EMPTY_AUDIT = {
  status: "unavailable",
  lpStatus: null,
  lpLockedPct: null,
  lpPoolsUsd: null,
  lpUnlockAt: null,
  externalFlags: [],
  holders: null,
  mint: null,
  rugged: null
};
var rugcheckAdapter = {
  async fetchAudit(address, creator = null) {
    if (MOCK_MODE) return { ...EMPTY_AUDIT, status: "mock" };
    if (!RUGCHECK.enabled) return { ...EMPTY_AUDIT, status: "disabled" };
    const json = await fetchJson(RUGCHECK.endpoint.replace("{address}", address), void 0, { missOk: true });
    if (json === null) return { ...EMPTY_AUDIT };
    return parseRugcheckReport(json, creator);
  }
};
function parseRugcheckReport(json, creatorHint = null) {
  const externalFlags = [];
  const risks = pick(json, ["risks"]);
  if (Array.isArray(risks)) {
    for (const r of risks) {
      const name = pick(r, ["name", "description"]);
      if (typeof name === "string") externalFlags.push(`RugCheck: ${name}`);
    }
  }
  const markets = pick(json, ["markets"]);
  let lockedPct = null;
  let poolsUsd = 0;
  let lockedUsd = 0;
  const vaults = /* @__PURE__ */ new Set();
  if (Array.isArray(markets)) {
    for (const m of markets) {
      for (const k of ["liquidityA", "liquidityB", "pubkey", "liquidityAAccount.owner", "liquidityBAccount.owner"]) {
        const v = asString(pick(m, [k]));
        if (v) vaults.add(v);
      }
      const pct4 = asNumber(pick(m, ["lp.lpLockedPct"]));
      if (pct4 === null || asString(pick(m, ["marketType"])) === "pump_fun") continue;
      const usd3 = (asNumber(pick(m, ["lp.quoteUSD"])) ?? 0) + (asNumber(pick(m, ["lp.baseUSD"])) ?? 0) || (asNumber(pick(m, ["lp.lpLockedUSD"])) ?? 0);
      lockedPct ??= pct4;
      poolsUsd += usd3;
      lockedUsd += usd3 * Math.min(100, Math.max(0, pct4)) / 100;
    }
    if (poolsUsd > 0) lockedPct = lockedUsd / poolsUsd * 100;
  }
  lockedPct ??= asNumber(pick(json, ["lpLockedPct"]));
  const lockers = pick(json, ["lockers"]);
  const ends = (lockers && typeof lockers === "object" ? Object.values(lockers) : []).map((l) => asNumber(pick(l, ["unlockDate"]))).filter((x) => x !== null && x > 0);
  const rugged = pick(json, ["rugged"]);
  return {
    status: "ok",
    lpStatus: lpStatusFromLockedPct(lockedPct),
    lpLockedPct: lockedPct,
    lpPoolsUsd: poolsUsd > 0 ? poolsUsd : null,
    lpUnlockAt: ends.length ? Math.min(...ends) * 1e3 : null,
    externalFlags,
    holders: parseHolders(json, vaults, creatorHint),
    mint: parseMint(json),
    rugged: typeof rugged === "boolean" ? rugged : null
  };
}
function parseMint(json) {
  const token = pick(json, ["token"]);
  if (!token || typeof token !== "object") return null;
  const live2 = (v) => typeof v === "string" && v.length > 0;
  const program = asString(pick(json, ["tokenProgram"]));
  const is2022 = program === null ? null : program === TOKEN_2022_PROGRAM2;
  const ext = pick(json, ["token_extensions"]);
  const known2 = is2022 === false || ext !== void 0 && typeof ext === "object";
  const has = (paths) => known2 ? pick(ext, paths) !== void 0 : null;
  const fees = [
    asNumber(pick(ext, ["transferFeeConfig.olderTransferFee.transferFeeBasisPoints"])),
    asNumber(pick(ext, ["transferFeeConfig.newerTransferFee.transferFeeBasisPoints"]))
  ];
  const mutable = pick(json, ["tokenMeta.mutable"]);
  return {
    mintAuthorityActive: live2(pick(token, ["mintAuthority"])),
    // "Pausable" lets the issuer stop ALL transfers — a freeze by another name.
    freezeAuthorityActive: live2(pick(token, ["freezeAuthority"])) || has(["pausableConfig.authority"]) === true,
    metadataMutable: typeof mutable === "boolean" ? mutable : null,
    isToken2022: is2022,
    transferFeeBps: known2 ? effectiveTransferFeeBps(fees[0], fees[1]) ?? 0 : null,
    feeAuthorityActive: has(["transferFeeConfig.transferFeeConfigAuthority", "transferFeeConfig.withdrawWithheldAuthority"]),
    permanentDelegateActive: has(["permanentDelegate.delegate"]),
    transferHookActive: has(["transferHook.programId"]),
    defaultAccountFrozen: known2 ? asNumber(pick(ext, ["defaultAccountState.state"])) === 2 : null,
    nonTransferable: known2 ? pick(ext, ["nonTransferable"]) === true : null
  };
}
var TOKEN_2022_PROGRAM2 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
function parseHolders(json, vaults, creatorHint) {
  const top = pick(json, ["topHolders"]);
  if (!Array.isArray(top) || top.length === 0) {
    return null;
  }
  const pools2 = /* @__PURE__ */ new Set([...vaults, ...SOLANA.knownPoolAuthorities]);
  const known2 = pick(json, ["knownAccounts"]);
  if (known2 && typeof known2 === "object") {
    for (const [addr, v] of Object.entries(known2)) {
      const type = (asString(pick(v, ["type"])) ?? "").toUpperCase();
      if (type.includes("AMM") || type.includes("LOCK") || type.includes("POOL")) pools2.add(addr);
    }
  }
  const burns = new Set(SOLANA.burnAddresses);
  const creator = asString(pick(json, ["creator"])) ?? creatorHint;
  const byOwner = /* @__PURE__ */ new Map();
  let insiderPct = 0;
  let devPct = 0;
  let sawPct = false;
  for (const h of top) {
    const pct4 = asNumber(pick(h, ["pct"]));
    if (pct4 === null || pct4 < 0 || pct4 > 100) continue;
    sawPct = true;
    const address = asString(pick(h, ["address"])) ?? "";
    const owner = asString(pick(h, ["owner"])) ?? `acct:${address}`;
    if (pools2.has(address) || pools2.has(owner) || burns.has(owner) || isWalletAddress(owner) === false) continue;
    byOwner.set(owner, (byOwner.get(owner) ?? 0) + pct4);
    if (pick(h, ["insider"]) === true) insiderPct += pct4;
    if (creator && owner === creator) devPct += pct4;
  }
  if (!sawPct) return null;
  const ranked = [...byOwner.values()].sort((a, b) => b - a);
  const sum = (xs) => Math.min(100, xs.reduce((s, v) => s + v, 0));
  return {
    holderCount: null,
    top5Pct: sum(ranked.slice(0, 5)),
    top10Pct: sum(ranked.slice(0, 10)),
    largestNonLpWalletPct: ranked.length > 0 ? Math.min(100, ranked[0]) : 0,
    // Supply held by wallets the auditor's funding-graph analysis flags as
    // insiders — the "bundled launch" signal the plain RPC can't compute.
    bundledLaunchPct: Math.min(100, insiderPct),
    smartMoneyPct: null,
    devHoldsPct: creator ? Math.min(100, devPct) : null
  };
}

// lib/solanaClient.ts
var TOKEN_2022_PROGRAM3 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
async function fetchSolanaData(address, creatorAddress = null, fresh = false) {
  if (MOCK_MODE) {
    const f = fixtureForAddress(address);
    return { mint: f.mint, holders: f.holders, decimals: null, status: "mock" };
  }
  if (rpcUrlPool().length === 0) return { mint: null, holders: null, decimals: null, status: "disabled" };
  const mi = await fetchMintInfo(address, fresh);
  const holders = await fetchHolderInfo(address, creatorAddress, mi?.supply ?? null);
  const mint = mi?.mint ?? null;
  const status = mint && holders ? "ok" : mint || holders ? "partial" : "unavailable";
  return { mint, holders, decimals: mi?.decimals ?? null, status };
}
function peekMintInfo(address) {
  const v = mintCache.get(address)?.v;
  return v ? { mint: { ...v.mint, metadataMutable: null }, holders: null, decimals: v.decimals, status: "partial" } : { mint: null, holders: null, decimals: null, status: "unavailable" };
}
var mintCache = /* @__PURE__ */ new Map();
var MINT_TTL_MS = 6e4;
async function primeMintInfos(mints) {
  if (MOCK_MODE || rpcUrlPool().length === 0) return;
  const now2 = Date.now();
  const need = [...new Set(mints)].filter((m) => {
    const hit = mintCache.get(m);
    return !hit || now2 - hit.at > MINT_TTL_MS;
  });
  for (let i = 0; i < need.length; i += 100) {
    const chunk = need.slice(i, i + 100);
    const result = await rpcCall(rpcUrlPool(), "getMultipleAccounts", [
      chunk,
      { encoding: "jsonParsed", commitment: "confirmed" }
    ]);
    const values = result?.value;
    if (!Array.isArray(values)) continue;
    if (mintCache.size > 1500) mintCache.clear();
    chunk.forEach((m, idx) => mintCache.set(m, { v: parseMintAccount(values[idx]), at: Date.now() }));
  }
}
async function fetchMintInfo(address, fresh = false) {
  let hit = mintCache.get(address);
  if (fresh || !hit || Date.now() - hit.at > MINT_TTL_MS) {
    const result = await rpcCall(rpcUrlPool(), "getAccountInfo", [
      address,
      { encoding: "jsonParsed", commitment: "confirmed" }
    ]);
    if (result === null) return null;
    hit = { v: parseMintAccount(result.value), at: Date.now() };
    mintCache.set(address, hit);
  }
  if (!hit.v) return null;
  return { ...hit.v, mint: { ...hit.v.mint, metadataMutable: await fetchMetadataMutable(address) } };
}
function parseMintAccount(value) {
  const parsed = value?.data?.parsed;
  if (!value || !parsed || parsed.type !== "mint" || !parsed.info) return null;
  const info = parsed.info;
  const isToken2022 = value.owner === TOKEN_2022_PROGRAM3;
  const mintAuthorityActive = info.mintAuthority != null;
  const freezeAuthorityActive = info.freezeAuthority != null;
  let transferFeeBps = null;
  let feeAuthorityActive = isToken2022 ? false : null;
  let permanentDelegateActive = false;
  let transferHookActive = false;
  let defaultAccountFrozen = false;
  let nonTransferable = false;
  const extensions = Array.isArray(info.extensions) ? info.extensions : [];
  for (const ext of extensions) {
    const state = ext.state ?? {};
    switch (ext.extension) {
      case "transferFeeConfig": {
        const older = state.olderTransferFee ?? {};
        const newer = state.newerTransferFee ?? {};
        transferFeeBps = effectiveTransferFeeBps(asNumber(older.transferFeeBasisPoints), asNumber(newer.transferFeeBasisPoints)) ?? 0;
        feeAuthorityActive = state.transferFeeConfigAuthority != null || state.withdrawWithheldAuthority != null;
        break;
      }
      case "permanentDelegate":
        permanentDelegateActive = state.delegate != null;
        break;
      case "transferHook":
        transferHookActive = state.programId != null;
        break;
      case "defaultAccountState":
        defaultAccountFrozen = state.accountState === "frozen";
        break;
      case "nonTransferable":
      case "nonTransferableAccount":
        nonTransferable = true;
        break;
    }
  }
  const decimals = asNumber(info.decimals);
  const rawSupply = asNumber(info.supply);
  return {
    mint: {
      mintAuthorityActive,
      freezeAuthorityActive,
      isToken2022,
      transferFeeBps,
      feeAuthorityActive,
      permanentDelegateActive,
      transferHookActive,
      defaultAccountFrozen,
      nonTransferable
    },
    decimals,
    supply: rawSupply !== null && decimals !== null && rawSupply > 0 ? rawSupply / 10 ** decimals : null
  };
}
async function fetchMetadataMutable(address) {
  if (!activeSupportsDas()) return null;
  const asset = await rpcCall(rpcUrlPool(), "getAsset", { id: address });
  return typeof asset?.mutable === "boolean" ? asset.mutable : null;
}
async function fetchHolderInfo(address, creatorAddress = null, knownSupply = null) {
  const largestRes = await rpcCall(rpcUrlPool(), "getTokenLargestAccounts", [address, { commitment: "confirmed" }]);
  const raw = parseLargest(largestRes);
  if (raw.length === 0) return null;
  const supply = knownSupply ?? await fetchSupply(address);
  if (supply === null || supply <= 0 || raw.length === 0) return null;
  const owners = await fetchOwners(raw.map((a) => a.address));
  const ownerPrograms = await fetchOwnerPrograms(owners);
  const accounts = raw.map((a, i) => ({
    address: a.address,
    amount: a.amount,
    owner: owners[i],
    ownerProgram: owners[i] ? ownerPrograms.get(owners[i]) ?? null : null
  }));
  const conc = computeConcentration(
    accounts,
    supply,
    new Set(SOLANA.burnAddresses),
    new Set(SOLANA.knownPoolAuthorities)
  );
  if (!conc) return null;
  const pctOf = (pred) => Math.min(100, accounts.reduce((s, a) => pred(a) ? s + a.amount : s, 0) / supply * 100);
  const smartSet = new Set(SMART_MONEY_WALLETS);
  const smartMoneyPct = smartSet.size === 0 ? null : pctOf((a) => a.owner !== null && smartSet.has(a.owner));
  const devHoldsPct = creatorAddress === null ? null : pctOf((a) => a.owner === creatorAddress);
  return {
    holderCount: null,
    // plain RPC has no cheap holder count; GMGN fills this in when live
    top5Pct: conc.top5Pct,
    top10Pct: conc.top10Pct,
    largestNonLpWalletPct: conc.largestWalletPct,
    bundledLaunchPct: null,
    // needs block-0..2 funding-graph analysis; honest "unknown" for now
    smartMoneyPct,
    devHoldsPct
  };
}
function parseLargest(largestRes) {
  const value = largestRes?.value;
  return (value ?? []).map((a) => ({ address: a.address ?? "", amount: uiAmountOf(a) ?? 0 })).filter((a) => a.address && a.amount > 0);
}
async function fetchSupply(address) {
  const res = await rpcCall(rpcUrlPool(), "getTokenSupply", [address, { commitment: "confirmed" }]);
  return uiAmountOf(res?.value);
}
async function fetchOwners(tokenAccounts) {
  const result = await rpcCall(rpcUrlPool(), "getMultipleAccounts", [
    tokenAccounts,
    { encoding: "jsonParsed", commitment: "confirmed" }
  ]);
  const values = result?.value ?? [];
  return tokenAccounts.map((_, i) => values[i]?.data?.parsed?.info?.owner ?? null);
}
async function fetchOwnerPrograms(owners) {
  const unique = [...new Set(owners.filter((o) => o !== null))];
  const out = /* @__PURE__ */ new Map();
  if (unique.length === 0) return out;
  const result = await rpcCall(rpcUrlPool(), "getMultipleAccounts", [
    unique,
    { encoding: "base64", dataSlice: { offset: 0, length: 0 }, commitment: "confirmed" }
  ]);
  const values = result?.value ?? [];
  unique.forEach((o, i) => {
    const prog = values[i]?.owner;
    if (typeof prog === "string") out.set(o, prog);
  });
  return out;
}

// background/service-worker.ts
var ICON_URL = new URL("../icons/icon128.png", self.location.href).href;
var RECENT_KEY = "ck:recent";
var BASE58_RE4 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
var cache2 = /* @__PURE__ */ new Map();
var inFlight = /* @__PURE__ */ new Map();
async function keepAlive(job) {
  const beat = setInterval(() => void chrome.runtime.getPlatformInfo(), 2e4);
  try {
    return await job();
  } finally {
    clearInterval(beat);
  }
}
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  handle(msg).then(sendResponse).catch((err) => sendResponse({ ok: false, error: String(err) }));
  return true;
});
function settingsResponse() {
  const s = getSettings();
  return {
    ok: true,
    hasHelius: hasHelius(),
    heliusKeySet: Boolean(s.heliusKey),
    hasX: hasX(),
    xTokenSet: Boolean(s.xBearerToken),
    bankrollUsd: s.bankrollUsd,
    riskPct: s.riskPct
  };
}
async function handle(msg) {
  switch (msg.type) {
    case "ANALYZE_TOKEN":
      return keepAlive(() => analyzeToken(msg.address, msg.force === true, msg.rawGmgn, msg.lite === true));
    case "GET_RECENT": {
      const recent = await loadRecent();
      return { ok: true, recent };
    }
    case "CLEAR_RECENT":
      await chrome.storage.local.set({ [RECENT_KEY]: [] });
      return { ok: true, recent: [] };
    case "GET_LIVE_FEED":
      return getLiveFeed();
    case "RESOLVE_PAIRS": {
      const valid = msg.pairAddresses.filter((p) => BASE58_RE4.test(p)).slice(0, 90);
      return { ok: true, tokens: await fetchPairBaseTokens(valid) };
    }
    case "SAME_NAME": {
      const all2 = BASE58_RE4.test(msg.address) && msg.symbol.trim() ? await fetchSameName(msg.symbol) : null;
      if (!all2) return { ok: false, error: "Could not look up coins with this name." };
      const big = all2[0] ?? null;
      return { ok: true, others: all2.filter((t) => t.mint !== msg.address).length, biggest: big && { address: big.mint, marketCapUsd: big.marketCapUsd }, isBiggest: big?.mint === msg.address };
    }
    case "WATCH_TOKEN":
      return watchToken(msg.address, msg.symbol);
    case "UNWATCH_TOKEN":
      return unwatchToken(msg.address);
    case "GET_WATCHLIST":
      return { ok: true, watchlist: await loadWatchlist() };
    case "GET_SETTINGS": {
      await loadSettings();
      return settingsResponse();
    }
    case "SET_SETTINGS": {
      const patch = {};
      if ("heliusKey" in msg) patch.heliusKey = msg.heliusKey ?? null;
      if ("xBearerToken" in msg) patch.xBearerToken = msg.xBearerToken ?? null;
      if ("bankrollUsd" in msg) patch.bankrollUsd = msg.bankrollUsd ?? null;
      if ("riskPct" in msg) patch.riskPct = msg.riskPct ?? null;
      await setSettings(patch);
      if ("heliusKey" in msg) cache2.clear();
      return settingsResponse();
    }
    case "CHECK_X": {
      const buzz = await fetchXBuzz(msg.symbol, msg.address, xBearerToken());
      return { ok: true, buzz, hasToken: hasX() };
    }
    case "GET_ACCURACY":
      return { ok: true, accuracy: computeAccuracy(await loadLedger()) };
    case "GET_PRICES":
      return getPrices(msg.addresses);
    case "GET_RADAR":
      return getRadar(false);
    case "RUN_RADAR":
      return getRadar(true);
    case "GET_LONGHOLD": {
      if (!BASE58_RE4.test(msg.address)) return { ok: false, error: "Not a valid Solana address." };
      const res = await assessLongHoldFor(msg.address, false, true);
      if (!res) return { ok: false, error: "Long-hold check unavailable." };
      const tracked = (await loadGems()).gems.some((g) => g.address === msg.address && g.status === "ACTIVE");
      return { ok: true, result: res.result, early: res.early, symbol: res.symbol, tracked };
    }
    case "GET_PICKS": {
      if (MOCK_MODE) return { ok: false, error: "Top Picks needs live mode (MOCK_MODE=false)." };
      const radar = await getRadar(false);
      const names = await knownNames();
      const { picks, crashed: crashed2, hidden, million } = await pickLists(names);
      const night = (await loadOvernight()).rows;
      const log = await loadNightLog();
      void lookUpNamesakes([...picks, ...night].map((p) => p.symbol));
      const overnight = await shownOvernight(names);
      const next = nextInLine(feedRows, names);
      return {
        ok: true,
        picks,
        crashed: crashed2,
        hidden,
        million: { ...million, scores: [8, 24].map((h) => nightScore(log, "million", h)).filter((x) => x !== null) },
        next,
        prices: knownPrices([...picks, ...crashed2, ...million.near, ...next, ...overnight].map((p) => p.address)),
        overnight,
        nightScores: [8, 24].map((h) => nightScore(log, "overnight", h)).filter((x) => x !== null),
        watching: radar.ok ? radar.watching : 0,
        scannedLaunches: nursery?.size ?? 0,
        sweptAt: radar.ok ? radar.sweptAt : null
      };
    }
    case "GET_HEALTH":
      return { ok: true, sources: summarizeHealth(getSourceHealth()) };
    case "GET_GEMS":
      return getGems();
    case "TRACK_GEM":
      if (!BASE58_RE4.test(msg.address)) return { ok: false, error: "Not a valid Solana address." };
      return trackGemManually(msg.address);
    case "UNTRACK_GEM":
      return untrackGem(msg.address);
    case "GET_LIVE":
      return { ok: true, view: await live.snapshot() };
    case "SET_POSITION":
      if (!BASE58_RE4.test(msg.address)) return { ok: false, error: "Not a valid Solana address." };
      if (!(msg.entryMcap > 0)) return { ok: false, error: "Enter the market cap you bought at." };
      await live.setPosition(msg.address, msg.symbol, msg.entryMcap, msg.amountUsd !== null && msg.amountUsd > 0 ? msg.amountUsd : null);
      void keepAlive(() => watchToken(msg.address, msg.symbol));
      return { ok: true, view: await live.snapshot() };
    case "CLOSE_POSITION":
      await live.closePosition(msg.address);
      return { ok: true, view: await live.snapshot() };
    case "ALARM":
      if (msg.do === "test") await soundAlarm(true);
      else {
        if (msg.do === "off") await stopAlarm();
        await live.setAlarm(msg.do === "on");
      }
      return { ok: true, view: await live.snapshot() };
    case "GET_LH_ACCURACY": {
      const entries = await loadLhLedger();
      return { ok: true, rows: computeLongHoldAccuracy(entries, LONG_HOLD.ledgerCheckDays), tracked: entries.length };
    }
    default:
      return { ok: false, error: `Unknown message type: ${msg.type}` };
  }
}
var NURSERY_KEY = "ck:nursery";
var nursery = null;
var nurseryLoading = null;
var nurserySavedAt = 0;
var launchesSeen = 0;
var feedSweeps = 0;
function loadNursery() {
  if (nursery) return Promise.resolve(nursery);
  nurseryLoading ??= chrome.storage.session.get(NURSERY_KEY).then((d) => {
    const v = d[NURSERY_KEY];
    nursery ??= new Map((v?.coins ?? []).map((c) => [c.mint, c]));
    launchesSeen = Math.max(launchesSeen, v?.seen ?? 0);
    return nursery;
  });
  return nurseryLoading;
}
async function saveNursery(n) {
  if (Date.now() - nurserySavedAt < 25e3) return;
  nurserySavedAt = Date.now();
  await chrome.storage.session.set({ [NURSERY_KEY]: { seen: launchesSeen, coins: [...n.values()] } });
}
var feedRows = [];
var feedInFlight = null;
var lastFeedSweepAt = 0;
function getLiveFeed() {
  if (!LIVE_FEED.enabled) return Promise.resolve({ ok: false, error: "Live feed disabled in config." });
  if (feedInFlight) return feedInFlight;
  if (feedRows.length > 0 && Date.now() - lastFeedSweepAt < LIVE_FEED.pollIntervalMs * 0.8) return Promise.resolve(feedResponse());
  feedInFlight = keepAlive(doLiveFeedSweep).finally(() => {
    feedInFlight = null;
  });
  return feedInFlight;
}
function feedResponse() {
  return { ok: true, feed: feedRows, source: "ok", watching: nursery?.size ?? 0, launchesSeen };
}
async function doLiveFeedSweep() {
  if (MOCK_MODE) return { ok: false, error: "Live feed needs live mode (MOCK_MODE=false)." };
  lastFeedSweepAt = Date.now();
  const n = await loadNursery();
  const now2 = Date.now();
  const recent = await fetchJupRecent();
  for (const j of recent ?? []) {
    if (!n.has(j.mint)) launchesSeen++;
    plant(n, j, now2);
  }
  const sweep = feedSweeps++;
  if (sweep < NURSERY.catchUpAtStart || sweep % NURSERY.catchUpEverySweeps === 0) {
    const i = sweep < NURSERY.catchUpAtStart ? sweep : Math.floor(now2 / 3e4);
    for (const j of await fetchJupList(EARLY_LISTS[i % EARLY_LISTS.length])) if (j.createdMs !== null) plant(n, j, now2);
  }
  await primeJupTokens(due(n, now2, NURSERY.recheckPerSweep), true);
  for (const mint of [...n.keys()]) {
    const j = peekJupToken(mint);
    if (j) plant(n, j, now2);
  }
  prune(n, now2);
  await saveNursery(n);
  if (recent === null && n.size === 0) {
    return { ok: false, error: "The launch source (Jupiter) is not answering right now \u2014 retrying automatically." };
  }
  const scored = [...n.values()].map((s) => ({ mint: s.mint, j: s.j, entry: liteEntry(s.j) }));
  const ranked = scored.map((x) => ({ x, early: earlyFor(x.entry) })).sort((a, b) => Number(settled(b.early.ageHours)) - Number(settled(a.early.ageHours)) || (b.early.raw ?? 0) - (a.early.raw ?? 0));
  const old = ranked.filter((r) => settled(r.early.ageHours)).slice(0, 40);
  const best = [...old, ...ranked.filter((r) => !settled(r.early.ageHours))].slice(0, LIVE_FEED.maxRows);
  await primeMintInfos(best.slice(0, 99).map((b) => b.x.mint));
  for (const b of best) b.x.entry = liteEntry(b.x.j);
  const top = best.map((b) => b.x);
  const newest = [...scored].sort((a, b) => (b.j.createdMs ?? 0) - (a.j.createdMs ?? 0)).slice(0, LIVE_FEED.newestRows);
  const rows = /* @__PURE__ */ new Map();
  for (const x of [...top, ...newest]) {
    const full = cache2.get(x.mint);
    const entry = full && !full.lite && now2 - full.at < CACHE_TTL_MS ? full : x.entry;
    rows.set(x.mint, feedRowOf(x.mint, entry));
  }
  feedRows = [...rows.values()];
  for (const r of feedRows) maybeNotifyGem(r);
  queueSeedCandidates(best.map((b) => ({ mint: b.x.mint, entry: b.x.entry })));
  return feedResponse();
}
function liteEntry(j) {
  const analysis = mergeSources({
    address: j.mint,
    gmgn: emptyGmgnData(),
    solana: peekMintInfo(j.mint),
    jup: j,
    audit: { ...EMPTY_AUDIT, status: "disabled" },
    dex: null,
    sellQuote: null
  });
  analysis.seen = nursery?.get(j.mint)?.h ?? [];
  return { analysis, risk: scoreToken(analysis), quality: scoreQuality(analysis), at: Date.now(), lite: true };
}
function feedRowOf(mint, entry) {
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
    scannedAt: Date.now()
  };
}
var GEM_NOTIFIED_KEY = "ck:gem-notified";
function maybeNotifyGem(row) {
  if (!LIVE_FEED.notifyLowRisk || !row.gem) return;
  void withLock(GEM_NOTIFIED_KEY, async () => {
    const d = await chrome.storage.local.get(GEM_NOTIFIED_KEY);
    const seen = Array.isArray(d[GEM_NOTIFIED_KEY]) ? d[GEM_NOTIFIED_KEY] : [];
    if (seen.includes(row.address)) return;
    await chrome.storage.local.set({ [GEM_NOTIFIED_KEY]: [...seen, row.address].slice(-500) });
    const sym = row.symbol ?? `${row.address.slice(0, 4)}\u2026${row.address.slice(-4)}`;
    chrome.notifications.create(`ck-${row.address}`, {
      type: "basic",
      iconUrl: ICON_URL,
      // King Grade only — one number, higher = better.
      title: `\u{1F48E} ${sym} \u2014 King Grade ${row.grade ?? "?"}% ${gradeLabel(row.grade)}`,
      message: "Graduated, LP secured, no whale wallet, creator screened. Still speculative \u2014 research it yourself. Click to open on GMGN."
    });
  });
}
chrome.notifications?.onClicked.addListener((id) => {
  if (!id.startsWith("ck-") || id.startsWith("ck-watch-") || id.startsWith("ck-lh-") || id.startsWith("ck-gem-")) return;
  const address = id.slice(3);
  void chrome.tabs.create({ url: `https://gmgn.ai/sol/token/${address}` });
  chrome.notifications.clear(id);
});
async function analyzeToken(address, force, rawGmgn, lite = false) {
  if (!BASE58_RE4.test(address)) {
    return { ok: false, error: "Not a valid Solana address." };
  }
  const cached = cache2.get(address);
  if (!force && cached && Date.now() - cached.at < CACHE_TTL_MS && (!cached.lite || lite)) {
    return { ok: true, analysis: cached.analysis, risk: cached.risk, quality: cached.quality, mock: MOCK_MODE };
  }
  const liteKey = `${address}:lite`;
  const pending = inFlight.get(address) ?? (lite ? inFlight.get(liteKey) : void 0);
  if (pending) return pending;
  const key = lite ? liteKey : address;
  const job = doAnalyze(address, rawGmgn, lite, force).finally(() => inFlight.delete(key));
  inFlight.set(key, job);
  return job;
}
async function doAnalyze(address, rawGmgn, lite = false, force = false) {
  try {
    if (MOCK_MODE) {
      const analysis2 = fixtureForAddress(address);
      return { ok: true, analysis: analysis2, risk: scoreToken(analysis2), quality: scoreQuality(analysis2), mock: true };
    }
    if (lite) {
      const j = await jupBatched(address);
      if (j) {
        const entry = liteEntry(j);
        const have = cache2.get(address);
        if (!have || have.lite || Date.now() - have.at >= CACHE_TTL_MS) cache2.set(address, entry);
        return { ok: true, analysis: entry.analysis, risk: entry.risk, quality: entry.quality, mock: false };
      }
    }
    const jup = await getJupToken(address, force);
    const [solana, audit, dex] = await Promise.all([
      fetchSolanaData(address, jup?.dev ?? null, force),
      rugcheckAdapter.fetchAudit(address, jup?.dev ?? null),
      fetchDexscreenerToken(address, force)
      // socials + which venue the pool is on
    ]);
    const gmgn = rawGmgn ? parseGmgn(rawGmgn) : emptyGmgnData();
    const sellQuote = gmgn.isHoneypot !== null || gmgn.sellSlippagePct !== null ? null : await fetchSellQuote(address, jup?.priceUsd ?? dex?.priceUsd ?? gmgn.priceEur, solana.decimals ?? jup?.decimals ?? null, EXIT_REALITY.referencePositionUsd);
    const analysis = mergeSources({ address, gmgn, solana, jup, audit, dex, sellQuote });
    if (DEBUG) console.log("[CRYPTO-KING] merged analysis", address, { analysis, jup, dex, audit });
    analysis.past = dex?.pairAddress && analysis.launch?.bondingCurveComplete !== false && settled((analysis.identity.ageMinutes ?? 0) / 60) ? await pastOf(address, dex.pairAddress, analysis.market?.priceEur ?? null, analysis.market?.marketCapEur ?? null, "no") : null;
    const risk = scoreToken(analysis);
    const quality = scoreQuality(analysis);
    analysis.seen = (trackedMints.has(address) ? (await loadGems()).gems.find((g) => g.address === address)?.snapshots : void 0) ?? (await loadNursery()).get(address)?.h ?? [];
    if (cache2.size > 1500) cache2.clear();
    cache2.set(address, { analysis, risk, quality, at: Date.now(), lite: false });
    await rememberPool(address, poolIcon(analysis));
    await saveRecent(analysis, risk, quality);
    await recordPrediction(analysis, computeKingGrade(analysis, risk, quality).grade, assessRugPotential(analysis, risk).verdict);
    return { ok: true, analysis, risk, quality, mock: false };
  } catch (err) {
    console.error("[CRYPTO-KING] analysis failed:", err);
    return { ok: false, error: "Analysis failed \u2014 data unavailable." };
  }
}
var jupWaiting = [];
function jupBatched(mint) {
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
var locks = /* @__PURE__ */ new Map();
function withLock(key, fn) {
  const prev = locks.get(key) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  locks.set(
    key,
    run.catch(() => void 0)
  );
  return run;
}
var WATCHLIST_KEY = "ck:watchlist";
async function loadWatchlist() {
  const data = await chrome.storage.local.get(WATCHLIST_KEY);
  return Array.isArray(data[WATCHLIST_KEY]) ? data[WATCHLIST_KEY] : [];
}
async function saveWatchlist(list) {
  await chrome.storage.local.set({ [WATCHLIST_KEY]: list });
}
function snapshotOf(entry) {
  return {
    at: Date.now(),
    grade: computeKingGrade(entry.analysis, entry.risk, entry.quality).grade,
    liquidityEur: entry.analysis.market?.liquidityEur ?? null,
    marketCapEur: entry.analysis.market?.marketCapEur ?? null,
    lpStatus: entry.analysis.market?.lpStatus ?? "unknown",
    devHoldsPct: entry.analysis.holders?.devHoldsPct ?? null,
    largestNonLpWalletPct: entry.analysis.holders?.largestNonLpWalletPct ?? null,
    liveState: assessLiveState(entry.analysis.market).state
  };
}
async function watchToken(address, symbol) {
  if (!BASE58_RE4.test(address)) return { ok: false, error: "Not a valid Solana address." };
  const list = await loadWatchlist();
  if (list.some((w) => w.address === address)) return { ok: true, watchlist: list };
  if (list.length >= WATCHLIST.maxCoins) {
    return { ok: false, error: `Watchlist is full (${WATCHLIST.maxCoins} coins) \u2014 unwatch one first.` };
  }
  const res = await analyzeToken(address, false);
  if (!res.ok) return { ok: false, error: res.error };
  const entry = cache2.get(address);
  if (!entry) return { ok: false, error: "Scan failed \u2014 cannot watch." };
  const snap = snapshotOf(entry);
  const coin = {
    address,
    symbol: entry.analysis.identity.symbol ?? symbol,
    addedAt: Date.now(),
    baseline: snap,
    last: snap,
    alerted: []
  };
  const next = await withLock(WATCHLIST_KEY, async () => {
    const fresh = await loadWatchlist();
    if (fresh.some((w) => w.address === address)) return fresh;
    if (fresh.length >= WATCHLIST.maxCoins) return null;
    const out = [...fresh, coin];
    await saveWatchlist(out);
    return out;
  });
  if (!next) return { ok: false, error: `Watchlist is full (${WATCHLIST.maxCoins} coins) \u2014 unwatch one first.` };
  ensureWatchAlarm();
  return { ok: true, watchlist: next };
}
async function unwatchToken(address) {
  const next = await withLock(WATCHLIST_KEY, async () => {
    const out = (await loadWatchlist()).filter((w) => w.address !== address);
    await saveWatchlist(out);
    return out;
  });
  return { ok: true, watchlist: next };
}
async function sweepWatchlist() {
  const list = await loadWatchlist();
  if (list.length === 0) return;
  const fresh = /* @__PURE__ */ new Map();
  for (const coin of list) {
    const res = await analyzeToken(
      coin.address,
      /*force*/
      true
    );
    if (!res.ok) continue;
    const entry = cache2.get(coin.address);
    if (entry) fresh.set(coin.address, snapshotOf(entry));
  }
  if (fresh.size === 0) return;
  const toNotify = [];
  await withLock(WATCHLIST_KEY, async () => {
    const current2 = await loadWatchlist();
    for (const coin of current2) {
      const snap = fresh.get(coin.address);
      if (!snap) continue;
      coin.last = snap;
      for (const alert of computeWatchAlerts(coin.baseline, snap)) {
        if (coin.alerted.includes(alert.kind)) continue;
        coin.alerted.push(alert.kind);
        toNotify.push({ coin, alert });
      }
    }
    await saveWatchlist(current2);
  });
  for (const { coin, alert } of toNotify) {
    const sym = coin.symbol ?? `${coin.address.slice(0, 4)}\u2026${coin.address.slice(-4)}`;
    chrome.notifications.create(`ck-watch-${coin.address}-${alert.kind}`, {
      type: "basic",
      iconUrl: ICON_URL,
      title: `\u{1F6A8} ${sym} \u2014 watched coin alert`,
      message: `${alert.message} Click to open on GMGN.`,
      priority: 2
    });
  }
}
var PASSING = /* @__PURE__ */ new Set(["CANDIDATE", "STRONG", "WATCH", "PROMISING"]);
var ALARM_URL = ICON_URL.replace(/icons\/.*$/, "offscreen/alarm.html");
async function stopAlarm() {
  await chrome.offscreen.closeDocument().catch(() => void 0);
}
async function soundAlarm(test = false) {
  await stopAlarm();
  await chrome.offscreen.createDocument({ url: ALARM_URL + (test ? "#test" : ""), reasons: ["AUDIO_PLAYBACK"], justification: "Sounds an alarm when a coin the user holds crashes." }).catch((e) => console.warn("[CRYPTO-KING] alarm", e));
}
chrome.notifications.onClicked.addListener(() => void stopAlarm());
chrome.notifications.onClosed.addListener((_id, byUser) => void (byUser && stopAlarm()));
var live = createLive({
  async followed() {
    const watched = (await loadWatchlist()).map((w) => ({ address: w.address, symbol: w.symbol, source: "watch" }));
    const mine = new Set(watched.map((w) => w.address));
    const gems = (await loadGems()).gems.filter((g) => g.status === "ACTIVE" && !mine.has(g.address)).sort((a, b) => Number(b.source === "manual") - Number(a.source === "manual") || Number(PASSING.has(b.verdict)) - Number(PASSING.has(a.verdict)) || (b.score ?? 0) - (a.score ?? 0)).map((g) => ({ address: g.address, symbol: g.symbol, source: g.source === "manual" ? "watch" : "gem", passes: PASSING.has(g.verdict), blocker: null }));
    return [...watched, ...gems];
  },
  async history(address) {
    return (await loadGems()).gems.find((g) => g.address === address)?.snapshots ?? (await loadNursery()).get(address)?.h ?? [];
  },
  async check(address) {
    const out = await assessLongHoldFor(
      address,
      /*fresh*/
      true
    );
    if (!out) return null;
    const rooted = out.early.stage === "ROOTED";
    const passes = PASSING.has(rooted ? out.result.tier : out.early.verdict);
    return { passes, blocker: passes ? null : (rooted ? out.result.disqualifiers[0] : out.early.disqualifiers[0]) ?? null };
  },
  measure: measureNow,
  stayAwake: () => void chrome.runtime.getPlatformInfo(),
  notify(id, title, message, loud) {
    chrome.notifications.create(`ck-gem-${id}`, { type: "basic", iconUrl: ICON_URL, title, message, priority: 2, requireInteraction: loud });
    if (loud) void soundAlarm();
  }
});
chrome.runtime.onConnect.addListener((port) => {
  if (port.name === "ck-live" && !MOCK_MODE) live.attach(port);
});
function ensureWatchAlarm() {
  const want = [["ck-watch", WATCHLIST.pollMinutes]];
  if (LONG_HOLD.enabled && !MOCK_MODE) want.push(["ck-radar", LONG_HOLD.radarEveryMinutes]);
  if (EARLY_GEM.enabled && !MOCK_MODE) want.push(["ck-gems", 1]);
  for (const [name, period] of want) {
    chrome.alarms.get(name, (existing) => {
      if (!existing || existing.periodInMinutes !== period) {
        chrome.alarms.create(name, { periodInMinutes: period, delayInMinutes: Math.min(1, period) });
      }
    });
  }
}
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "ck-watch") {
    void keepAlive(async () => {
      await sweepWatchlist();
      await recheckLedger();
      await recheckLhLedger();
    });
  } else if (alarm.name === "ck-radar") {
    void keepAlive(runRadarSweep);
  } else if (alarm.name === "ck-gems") {
    void keepAlive(runGemTick);
    void keepAlive(() => live.minute());
    if (Date.now() - lastFeedSweepAt > 55e3) void getLiveFeed();
  }
});
chrome.runtime.onInstalled.addListener(ensureWatchAlarm);
chrome.runtime.onStartup.addListener(ensureWatchAlarm);
void loadSettings();
void loadGems();
ensureWatchAlarm();
chrome.notifications?.onClicked.addListener((id) => {
  if (!id.startsWith("ck-watch-")) return;
  const address = id.slice("ck-watch-".length).split("-")[0];
  void chrome.tabs.create({ url: `https://gmgn.ai/sol/token/${address}` });
  chrome.notifications.clear(id);
});
var LEDGER_KEY = "ck:ledger";
async function loadLedger() {
  const d = await chrome.storage.local.get(LEDGER_KEY);
  return Array.isArray(d[LEDGER_KEY]) ? d[LEDGER_KEY] : [];
}
async function recordPrediction(analysis, grade, rugVerdict) {
  if (!OUTCOME_LEDGER.enabled || MOCK_MODE || grade === null) return;
  const baselineMcap = analysis.market?.marketCapEur ?? null;
  if (baselineMcap === null || baselineMcap <= 0) return;
  await withLock(LEDGER_KEY, async () => {
    const ledger = await loadLedger();
    if (ledger.some((e) => e.address === analysis.identity.address)) return;
    ledger.unshift({
      address: analysis.identity.address,
      symbol: analysis.identity.symbol,
      gradedAt: Date.now(),
      grade,
      rugVerdict,
      baselineMcap
    });
    await chrome.storage.local.set({ [LEDGER_KEY]: ledger.slice(0, OUTCOME_LEDGER.maxEntries) });
  });
}
async function recheckLedger() {
  if (!OUTCOME_LEDGER.enabled || MOCK_MODE) return;
  const dueAt = Date.now() - OUTCOME_LEDGER.recheckAfterHours * 36e5;
  const due2 = (await loadLedger()).filter((e) => !e.outcome && e.gradedAt <= dueAt).slice(0, 99);
  if (due2.length === 0) return;
  const results = /* @__PURE__ */ new Map();
  const measured = await measureNow(due2.map((e) => e.address));
  for (const entry of due2) {
    const m = measured.get(entry.address);
    if (!m) continue;
    results.set(entry.address, {
      checkedAt: Date.now(),
      finalMcap: m.mcap,
      outcome: classifyOutcome(entry.baselineMcap, m.mcap, m.dead)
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
async function measureNow(mints) {
  const out = /* @__PURE__ */ new Map();
  const startedAt = Date.now();
  await primeJupTokens(mints, true);
  for (const mint of mints) {
    const j = peekJupToken(mint);
    if (j === void 0) continue;
    if (j === null) {
      out.set(mint, { mcap: null, liquidity: null, holders: null, dead: true });
      continue;
    }
    if (j.at < startedAt) continue;
    out.set(mint, {
      mcap: j.marketCapUsd,
      liquidity: j.liquidityUsd,
      holders: j.holderCount,
      dead: assessLiveState(liteEntry(j).analysis.market).state === "DEAD"
    });
  }
  return out;
}
var RADAR_KEY = "ck:radar";
var LH_LEDGER_KEY = "ck:lh-ledger";
var LH_CACHE_MS = 30 * 6e4;
var candleCache = /* @__PURE__ */ new Map();
var radarSweep = null;
var radarTicks = 0;
async function loadRadar() {
  const d = await chrome.storage.local.get(RADAR_KEY);
  const v = d[RADAR_KEY];
  const rows = (v?.rows ?? []).filter((r) => r.kind !== void 0);
  return { rows, sweptAt: v?.sweptAt ?? null, checked: v?.checked ?? 0, notified: v?.notified ?? [] };
}
async function pickLists(names) {
  const { gems } = await loadGems();
  const picks = [];
  const crashed2 = [];
  const hidden = {};
  for (const p of buildPicks(gems, (await loadRadar()).rows, feedRows, 40, void 0, names)) {
    const j = peekJupToken(p.address);
    const row = j ? { ...p, marketCapUsd: j.marketCapUsd ?? p.marketCapUsd, liquidityUsd: j.liquidityUsd, volume24hUsd: j.h24.volumeUsd } : p;
    const why = whyHidden(row, j ? quickScreen(j, Math.min((p.ageHours ?? 0) / 24, LONG_HOLD.radarMaxAgeDays)) : null, j ? { holders: j.holderCount, realBuyers24h: j.h24.organicBuyers } : null);
    if (why === null) picks.push(row);
    else if (why === "crashed") crashed2.push(row);
    else hidden[why] = (hidden[why] ?? 0) + 1;
  }
  return { picks, crashed: crashed2, hidden, million: millionaireGems(picks) };
}
var MILLION_TOLD_KEY = "ck:million-told";
async function announceMillion(rows) {
  const v = (await chrome.storage.local.get(MILLION_TOLD_KEY))[MILLION_TOLD_KEY];
  const told = Array.isArray(v) ? v : [];
  const fresh = rows.filter((r) => !told.includes(r.address));
  if (fresh.length === 0) return;
  await chrome.storage.local.set({ [MILLION_TOLD_KEY]: [...fresh.map((r) => r.address), ...told].slice(0, 500) });
  for (const r of fresh.slice(0, 3)) {
    const pct4 = r.locks?.pool?.pct;
    chrome.notifications.create(`ck-lh-${r.address}`, {
      type: "basic",
      iconUrl: ICON_URL,
      title: `\u{1F4B0} ${r.symbol ?? short4(r.address)} joined Millionaire Gems at ${usdK(r.marketCapUsd ?? 0)}`,
      message: `${pct4 == null ? "Liquidity burned" : `${Math.floor(pct4)}% of its liquidity locked`}, tiny and heavily traded. Most of these still fall. Not a buy signal. Click to open.`
    });
  }
}
async function getRadar(force) {
  if (!LONG_HOLD.enabled) return { ok: false, error: "Radar disabled in config." };
  if (MOCK_MODE) return { ok: false, error: "Radar needs live mode (MOCK_MODE=false)." };
  const store = await loadRadar();
  const stale = !store.sweptAt || Date.now() - store.sweptAt > LONG_HOLD.radarEveryMinutes * 9e4;
  if ((force || stale) && !radarSweep) void runRadarSweep();
  const seen = await loadSeen();
  return { ok: true, rows: store.rows, prices: knownPrices(store.rows.map((r) => r.address)), sweptAt: store.sweptAt, sweeping: radarSweep !== null, watching: seen.size, checked: store.checked };
}
var FIRST_CHECKS = 3;
var sweepAgain = false;
var wentOn = false;
function runRadarSweep() {
  if (radarSweep) return radarSweep;
  radarSweep = doRadarSweep().catch((err) => console.warn("[CRYPTO-KING] radar sweep failed:", err)).finally(() => {
    radarSweep = null;
    if (sweepAgain) {
      sweepAgain = false;
      void runRadarSweep();
    }
  });
  return radarSweep;
}
var SEEN_KEY = "ck:seen";
var seenMem = null;
var seenLoading = null;
function loadSeen() {
  if (seenMem) return Promise.resolve(seenMem);
  seenLoading ??= chrome.storage.local.get(SEEN_KEY).then((d) => {
    seenMem ??= new Map(Object.entries(d[SEEN_KEY] ?? {}));
    return seenMem;
  });
  return seenLoading;
}
async function saveSeen() {
  if (!seenMem) return;
  if (seenMem.size > LONG_HOLD.seenLaunchesMax) {
    const drop = [...seenMem.entries()].sort((a, b) => (b[1].t ?? 0) - (a[1].t ?? 0)).slice(LONG_HOLD.seenLaunchesMax);
    for (const [m] of drop) seenMem.delete(m);
  }
  await chrome.storage.local.set({ [SEEN_KEY]: Object.fromEntries(seenMem) });
}
function rememberLaunch(seen, mint, createdMs, symbol) {
  const prev = seen.get(mint);
  if (prev) {
    if (prev.t === null && createdMs !== null) prev.t = createdMs;
    return;
  }
  seen.set(mint, { t: createdMs, s: symbol, q: 0 });
}
var RADAR_LISTS = [
  "toptrending/1h",
  "toporganicscore/6h",
  "toptrending/6h",
  "toporganicscore/24h",
  "toptrending/24h",
  "toporganicscore/1h",
  "toptraded/6h",
  "toptraded/24h",
  "toporganicscore/5m",
  "toptrending/5m",
  "toptraded/5m",
  "toptraded/1h"
];
var NAMESAKES_KEY = "ck:namesakes";
var NAMESAKE_TTL_MS = 36e5;
var namesakes = null;
var namesakesBusy = false;
async function loadNamesakes() {
  if (namesakes) return namesakes;
  const v = (await chrome.storage.session.get(NAMESAKES_KEY))[NAMESAKES_KEY];
  return namesakes ??= new Map(Object.entries(v ?? {}));
}
async function lookUpNamesakes(symbols) {
  if (namesakesBusy) return;
  namesakesBusy = true;
  try {
    const known2 = await loadNamesakes();
    const now2 = Date.now();
    for (const [k, v] of known2) if (now2 - v.at > NAMESAKE_TTL_MS * 2) known2.delete(k);
    const due2 = [...new Set(symbols.map(nameKey).filter(Boolean))].filter((k) => now2 - (known2.get(k)?.at ?? 0) > NAMESAKE_TTL_MS).slice(0, 4);
    for (const k of due2) {
      const found = await fetchSameName(k);
      if (found === null) break;
      known2.set(k, { at: now2, coins: found.filter((j) => isNamesake(j, now2)).map((j) => ({ mint: j.mint, symbol: j.symbol })) });
    }
    if (due2.length > 0) await chrome.storage.session.set({ [NAMESAKES_KEY]: Object.fromEntries(known2) });
  } finally {
    namesakesBusy = false;
  }
}
var priceCache = /* @__PURE__ */ new Map();
var priceAsk = null;
var lastJupPrices = 0;
function knownPrices(want) {
  const prices = {};
  for (const a of want) {
    const d = priceCache.get(a);
    const j = peekJupToken(a);
    const jup = j?.priceUsd ? { p: j.priceUsd, at: j.at } : null;
    const dex = d?.p ? { p: d.p, at: d.at } : null;
    const best = dex && jup ? dex.at >= jup.at ? dex : jup : dex ?? jup;
    if (best) prices[a] = best;
  }
  return prices;
}
var POOLS_KEY = "ck:pools";
var POOL_UNSURE_KEEPS_MS = 6 * 36e5;
var pools = null;
var loadPools = async () => pools ??= (await chrome.storage.local.get(POOLS_KEY))[POOLS_KEY] ?? {};
async function rememberPool(address, icon) {
  const all2 = await loadPools();
  if (icon.s === "unsure" && all2[address] && all2[address].s !== "curve" && Date.now() - all2[address].at < POOL_UNSURE_KEEPS_MS) return;
  all2[address] = { ...icon, at: Date.now() };
  const list = Object.entries(all2);
  if (list.length > 1200) pools = Object.fromEntries(list.sort((a, b) => b[1].at - a[1].at).slice(0, 1e3));
  await chrome.storage.local.set({ [POOLS_KEY]: pools });
}
async function poolIcons(want) {
  const all2 = await loadPools();
  return Object.fromEntries(
    want.map((a) => {
      const known2 = all2[a];
      const curve = peekJupToken(a)?.graduated;
      if (curve === false) return [a, { s: "curve", pct: null }];
      return [a, known2 && known2.s !== "curve" ? { s: known2.s, pct: known2.pct } : { s: "unsure", pct: null }];
    })
  );
}
async function getPrices(addresses) {
  const want = [...new Set(Array.isArray(addresses) ? addresses.filter((a) => typeof a === "string" && BASE58_RE4.test(a)) : [])].slice(0, PRICES.maxCoins);
  await priceAsk;
  const due2 = want.filter((a) => Date.now() - (priceCache.get(a)?.asked ?? 0) >= PRICES.everyMs * 0.75);
  if (due2.length) {
    const now0 = Date.now();
    priceAsk = (async () => {
      for (let i = 0; i < due2.length; i += 30) {
        const part = due2.slice(i, i + 30);
        const got = await fetchLivePrices(part);
        const now2 = Date.now();
        for (const a of part) {
          const old = priceCache.get(a);
          const g = got?.get(a);
          const p = g && !(g.launchPool && peekJupToken(a)?.graduated) ? g.priceUsd : null;
          priceCache.set(a, p !== null ? { p, at: now2, asked: now2 } : { p: old?.p ?? null, at: old?.at ?? 0, asked: now2 });
        }
      }
      const missing = due2.filter((a) => now0 - (priceCache.get(a)?.at ?? 0) > 1e4 && now0 - (peekJupToken(a)?.at ?? 0) > 1e4);
      if (missing.length && now0 - lastJupPrices > 1e4) {
        lastJupPrices = now0;
        await primeJupTokens(missing, true);
      }
    })().finally(() => priceAsk = null);
    await priceAsk;
  }
  const prices = knownPrices(want);
  if (priceCache.size > 2e3) {
    for (const [a, v] of priceCache) if (Date.now() - v.asked > 6e4) priceCache.delete(a);
  }
  return { ok: true, prices, pools: await poolIcons(want) };
}
async function knownNames() {
  return nameIndex([
    ...[...(await loadNursery()).values()].filter((c) => isNamesake(c.j, Date.now())).map((c) => ({ mint: c.mint, symbol: c.j.symbol })),
    ...[...await loadSeen()].map(([mint, s]) => ({ mint, symbol: s.s })),
    ...[...(await loadNamesakes()).values()].flatMap((n) => n.coins)
  ]);
}
async function shownOvernight(names) {
  const ix = names ?? await knownNames();
  return (await loadOvernight()).rows.filter((r) => othersNamed(ix, r.address, r.symbol) === 0).sort((a, b) => Number(b.calm) - Number(a.calm)).slice(0, OVERNIGHT.maxRows);
}
var OVERNIGHT_KEY = "ck:overnight";
async function loadOvernight() {
  const v = (await chrome.storage.local.get(OVERNIGHT_KEY))[OVERNIGHT_KEY];
  return { checked: v?.checked ?? {}, rows: v?.rows ?? [] };
}
async function updateOvernight(found, now2) {
  const { checked } = await loadOvernight();
  for (const m of found) checked[m] ??= { at: 0, locked: false };
  const mints = Object.keys(checked).slice(-99);
  await primeJupTokens(mints);
  const rows = mints.map((m) => ({ m, j: peekJupToken(m) })).map(({ m, j }) => ({ m, asked: j !== void 0, row: j ? overnightRow(j, now2) : null }));
  for (const r of rows) if (r.asked && !r.row) delete checked[r.m];
  const good = rows.filter((r) => r.row !== null).sort((a, b) => b.row.liquidityUsd - a.row.liquidityUsd);
  const due2 = good.filter((r) => now2 - checked[r.m].at > OVERNIGHT.recheckHours * 36e5).slice(0, OVERNIGHT.checksPerSweep);
  for (const { m } of due2) {
    const out = await analyzeToken(m, true);
    if (out.ok) checked[m] = { at: now2, locked: summarizeLocks(checkLocks(out.analysis), out.analysis).open === null };
  }
  const store = { checked, rows: good.filter((r) => checked[r.m].locked).map((r) => r.row) };
  await chrome.storage.local.set({ [OVERNIGHT_KEY]: store });
}
var NIGHT_LOG_KEY = "ck:night-log";
async function loadNightLog() {
  const v = (await chrome.storage.local.get(NIGHT_LOG_KEY))[NIGHT_LOG_KEY];
  return Array.isArray(v) ? v : [];
}
async function updateNightLog(shown, million, now2) {
  let log = await loadNightLog();
  const before2 = log;
  log = noteListed(log, shown, "overnight", now2);
  log = noteListed(log, million.map((m) => ({ address: m.address, symbol: m.symbol, marketCapUsd: m.marketCapUsd ?? 0 })), "million", now2);
  const due2 = log.map((e) => ({ e, d: nightDue(e, now2) })).filter((x) => x.d !== null);
  const got = await measureNow([...new Set(due2.filter((x) => !x.d.missed).map((x) => x.e.address))].slice(0, 100));
  let changed = log !== before2;
  for (const { e, d } of due2) {
    const m = got.get(e.address);
    const v = d.missed ? null : m?.dead ? 0 : m?.mcap ? m.mcap / e.mcap : void 0;
    if (v === void 0) continue;
    e.after[String(d.hours)] = v;
    changed = true;
  }
  if (changed) await chrome.storage.local.set({ [NIGHT_LOG_KEY]: log });
}
async function doRadarSweep() {
  if (!LONG_HOLD.enabled || MOCK_MODE) return;
  const tick = radarTicks++;
  const now2 = Date.now();
  const seen = await loadSeen();
  const maxAgeMs = LONG_HOLD.radarMaxAgeDays * 864e5;
  const slot = Math.floor(now2 / 6e4) * 3;
  const steady = /* @__PURE__ */ new Set();
  const lists = seen.size < 100 ? RADAR_LISTS.map((_, i) => i) : [slot, slot + 1, slot + 2];
  for (const i of lists) {
    for (const j of await fetchJupList(RADAR_LISTS[i % RADAR_LISTS.length])) {
      if (overnightRow(j, now2)) steady.add(j.mint);
      if (j.createdMs !== null && now2 - j.createdMs <= maxAgeMs && (j.marketCapUsd ?? 0) <= LONG_HOLD.radarMaxMcapUsd * 1.5) {
        rememberLaunch(seen, j.mint, j.createdMs, j.symbol);
      }
    }
  }
  for (const c of (await loadNursery()).values()) {
    if ((now2 - c.t) / 864e5 >= LONG_HOLD.radarMinAgeDays * 0.8) rememberLaunch(seen, c.mint, c.t, c.j.symbol);
  }
  if (tick % 5 === 0) {
    for (const m of [...await fetchDexscreenerBoostedSolana(), ...await fetchDexscreenerNewSolana(60)]) {
      rememberLaunch(seen, m, null, null);
    }
  }
  const store = await loadRadar();
  const rotation = [...seen.entries()].filter(([, v]) => v.t === null || now2 - v.t <= maxAgeMs && now2 - v.t >= LONG_HOLD.radarMinAgeDays * 864e5).sort((a, b) => a[1].q - b[1].q).slice(0, LONG_HOLD.radarScreenPerTick).map(([m]) => m);
  const followed = (await loadGems()).gems.filter((g) => g.status === "ACTIVE").map((g) => g.address);
  const batch = [.../* @__PURE__ */ new Set([...store.rows.map((r) => r.address), ...followed, ...rotation])];
  await primeJupTokens(batch);
  const quick = /* @__PURE__ */ new Map();
  for (const mint of batch) {
    const j = peekJupToken(mint);
    if (j === void 0) continue;
    const entry = seen.get(mint);
    if (entry) entry.q = now2;
    if (j === null) {
      seen.delete(mint);
      continue;
    }
    const created = j.createdMs ?? entry?.t ?? null;
    const ageDays = created !== null ? (now2 - created) / 864e5 : null;
    if (entry && entry.t === null) entry.t = created;
    const qs = quickScreen(j, ageDays);
    if (qs.dead || ageDays === null || ageDays > LONG_HOLD.radarMaxAgeDays) seen.delete(mint);
    if (qs.pass && ageDays !== null) quick.set(mint, { rank: qs.rank, headline: qs.headline, ageDays, j });
  }
  await saveSeen();
  fillHistory(now2 + 5e4);
  const prevRows = new Map(store.rows.map((r) => [r.address, r]));
  const first = !store.rows.some((r) => r.deepAt != null);
  sweepAgain = first && !wentOn && quick.size > FIRST_CHECKS;
  wentOn = true;
  const deepDue = [...quick.entries()].filter(([mint]) => {
    const prev = prevRows.get(mint);
    return !prev?.deepAt || now2 - prev.deepAt > (prev.passed && isUnsure(prev.locks) ? LOCK_RETRY_MS : LONG_HOLD.reassessHours * 36e5);
  }).sort((a, b) => Number(prevRows.get(a[0])?.deepAt != null) - Number(prevRows.get(b[0])?.deepAt != null) || Number(isEarly(b[1].ageDays * 24)) - Number(isEarly(a[1].ageDays * 24)) || b[1].rank - a[1].rank).slice(0, first ? FIRST_CHECKS : LONG_HOLD.radarDeepChecksPerSweep);
  const deep = /* @__PURE__ */ new Map();
  const autoTrack = [];
  for (const [mint, q] of deepDue) {
    if (Date.now() - now2 > LONG_HOLD.radarBudgetMs) break;
    const out = await assessLongHoldFor(mint);
    if (!out) continue;
    const row = deepRowOf(mint, out, q.rank, q.ageDays);
    deep.set(mint, row);
    if (row.verdict === "CANDIDATE" || row.verdict === "STRONG") autoTrack.push({ mint, out });
  }
  const toNotify = [];
  await withLock(RADAR_KEY, async () => {
    const cur = await loadRadar();
    const old = new Map(cur.rows.map((r) => [r.address, r]));
    const rows = [];
    for (const [mint, q] of quick) {
      const d = deep.get(mint);
      const prev = old.get(mint);
      if (d) rows.push(d);
      else if (prev && prev.kind === "deep") {
        rows.push({ ...prev, rank: q.rank, ageDays: q.ageDays, marketCapUsd: q.j.marketCapUsd, liquidityUsd: q.j.liquidityUsd, checkedAt: now2 });
      } else {
        rows.push(quickRowOf(mint, q.j, q.rank, q.headline, q.ageDays));
      }
    }
    for (const r of cur.rows) if (!quick.has(r.address) && !batch.includes(r.address) && now2 - r.checkedAt < 20 * 6e4) rows.push(r);
    rows.sort(radarOrder);
    const notified = new Set(cur.notified);
    for (const r of deep.values()) {
      if ((r.verdict === "CANDIDATE" || r.verdict === "STRONG") && !notified.has(r.address)) {
        notified.add(r.address);
        toNotify.push(r);
      }
    }
    await chrome.storage.local.set({
      [RADAR_KEY]: {
        rows: rows.slice(0, LONG_HOLD.radarMaxRows),
        sweptAt: now2,
        checked: cur.checked + deep.size,
        notified: [...notified].slice(-1e3)
      }
    });
  });
  await fillSales();
  await updateOvernight(steady, now2);
  const million = (await pickLists(await knownNames())).million.rows;
  await updateNightLog(await shownOvernight(), million, now2);
  await announceMillion(million);
  for (const { mint, out } of autoTrack) await enlistGem(mint, out, "auto");
  for (const r of toNotify) {
    const sym = r.symbol ?? `${r.address.slice(0, 4)}\u2026${r.address.slice(-4)}`;
    const what = r.verdict === "CANDIDATE" ? "Long-hold candidate" : "Strong young coin";
    chrome.notifications.create(`ck-lh-${r.address}`, {
      type: "basic",
      iconUrl: ICON_URL,
      title: `\u{1F3D4} ${what}: ${sym} \u2014 ${r.score ?? "?"}% at ${r.marketCapUsd !== null ? usdK(r.marketCapUsd) : "?"}`,
      message: `${r.headline ?? "Passed every check."} Now tracked for you. Not a buy signal \u2014 size it to lose. Click to open.`
    });
  }
}
function radarOrder(a, b) {
  const tierOf = (r) => r.kind === "deep" && r.passed ? r.verdict === "CANDIDATE" || r.verdict === "STRONG" ? 0 : 1 : r.kind === "quick" ? 2 : 3;
  return tierOf(a) - tierOf(b) || (b.score ?? b.rank) - (a.score ?? a.rank);
}
function quickRowOf(mint, m, rank, headline, ageDays) {
  return {
    address: mint,
    symbol: m.symbol,
    name: m.name,
    kind: "quick",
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
    deepAt: null
  };
}
function factsOf(a) {
  const n = (v) => v.toLocaleString("en-US");
  const h = a.holders?.holderCount ?? null;
  const p = a.activity?.organicBuyers24h ?? null;
  const age = a.identity.ageMinutes;
  return [h !== null && `${n(h)} holders`, p !== null && `${n(p)} real buyers 24h`, priceMove(a.market?.priceChange24h ?? null, age === null ? null : age / 60)].filter(Boolean).join(" \xB7 ");
}
function whyOf(out) {
  const src = out.early.stage === "ROOTED" ? out.result : out.early;
  return [factsOf(out.analysis), src.strengths[0]].filter(Boolean).join(" \u2014 ");
}
function deepRowOf(mint, out, rank, ageDays) {
  const e = out.early;
  const rooted = e.stage === "ROOTED";
  const verdict = rooted ? out.result.tier : e.verdict;
  const passed = rooted ? out.result.tier === "CANDIDATE" || out.result.tier === "WATCH" : e.verdict === "STRONG" || e.verdict === "PROMISING";
  const src = rooted ? out.result : e;
  return {
    address: mint,
    symbol: out.symbol,
    name: out.analysis.identity.name,
    kind: "deep",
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
    headline: passed ? whyOf(out) : src.disqualifiers[0] ?? src.concerns[0] ?? null,
    checkedAt: Date.now(),
    deepAt: Date.now()
  };
}
chrome.notifications?.onClicked.addListener((id) => {
  if (!id.startsWith("ck-lh-")) return;
  void chrome.tabs.create({ url: `https://gmgn.ai/sol/token/${id.slice("ck-lh-".length)}` });
  chrome.notifications.clear(id);
});
var lhInFlight = /* @__PURE__ */ new Map();
var lhOutCache = /* @__PURE__ */ new Map();
function assessLongHoldFor(address, fresh = false, opened = false) {
  const pending = lhInFlight.get(address);
  if (pending) return pending;
  const job = doAssessLongHold(address, fresh, opened).finally(() => lhInFlight.delete(address));
  lhInFlight.set(address, job);
  return job;
}
async function doAssessLongHold(address, fresh = false, opened = false) {
  const hit = lhOutCache.get(address);
  if (hit && Date.now() - hit.at < LH_CACHE_MS && !fresh) return hit.out;
  const res = await analyzeToken(address, fresh);
  if (!res.ok) return null;
  const { analysis, risk } = res;
  const dex = await fetchDexscreenerToken(address);
  const pool = dex?.pairAddress ?? null;
  const onCurve = analysis.launch?.bondingCurveComplete === false;
  const oldEnough = (analysis.identity.ageMinutes ?? 0) >= LONG_HOLD.minAgeDays * 1440;
  const longLife = (analysis.identity.ageMinutes ?? 0) > 40 * 1440;
  if (pool && !onCurve) analysis.past ??= await pastOf(address, pool, analysis.market?.priceEur ?? null, analysis.market?.marketCapEur ?? null, opened ? "briefly" : "no");
  const candles = !pool || onCurve || !oldEnough ? null : longLife ? await cachedCandles(pool, "day") : pastStore?.[address]?.days ?? null;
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
var PAST_KEY = "ck:past";
var PAST_FRESH_MS = 12 * 36e5;
var pastStore = null;
var pastWaiting = 0;
var PAST_WAIT_MS = 4e3;
async function pastOf(address, pool, priceUsd, mcap, ask) {
  pastStore ??= (await chrome.storage.local.get(PAST_KEY))[PAST_KEY] ?? {};
  const known2 = pastStore[address];
  if (known2 && Date.now() - known2.at < PAST_FRESH_MS) {
    const highMcap = Math.max(known2.highMcap, mcap ?? 0);
    return { highMcap, worstLeft: mcap ? Math.min(known2.worstLeft, mcap / highMcap) : known2.worstLeft };
  }
  if (ask === "no") return known2 ? { highMcap: known2.highMcap, worstLeft: known2.worstLeft } : null;
  const load = async () => {
    pastWaiting++;
    try {
      return await loadPast(address, pool, priceUsd, mcap);
    } finally {
      pastWaiting--;
    }
  };
  const past = ask === "yes" ? await load() : pastWaiting < 2 ? await Promise.race([load(), new Promise((ok) => setTimeout(() => ok(null), PAST_WAIT_MS))]) : null;
  if (past) return past;
  return known2 ? { highMcap: known2.highMcap, worstLeft: known2.worstLeft } : null;
}
async function loadPast(address, pool, priceUsd, mcap) {
  const hours = await cachedCandles(pool, "hour");
  const past = pastRun(hours, priceUsd, mcap);
  if (!past || !hours) return null;
  const kept = Object.entries({ ...pastStore, [address]: { ...past, at: Date.now(), days: toDaily(hours) } }).sort((a, b) => b[1].at - a[1].at).slice(0, 500);
  pastStore = Object.fromEntries(kept);
  await chrome.storage.local.set({ [PAST_KEY]: pastStore });
  return past;
}
async function fillSales() {
  const passed = [...(await loadGems()).gems.filter((g) => g.status === "ACTIVE"), ...(await loadRadar()).rows.filter((r) => r.passed && r.kind === "deep")];
  const fixed = /* @__PURE__ */ new Map();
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
    await chrome.storage.local.set({ [RADAR_KEY]: { ...cur, rows: cur.rows.map((x) => fixed.has(x.address) ? { ...x, locks: fixed.get(x.address) } : x) } });
  });
  await withLock(GEMS_KEY, async () => {
    const store = await loadGems();
    for (const g of store.gems) g.locks = fixed.get(g.address) ?? g.locks;
    await saveGems(store);
  });
}
var pastTried = /* @__PURE__ */ new Map();
var historyJob = null;
function fillHistory(until) {
  historyJob ??= doFillHistory(until).catch((err) => console.warn("[CRYPTO-KING] price history failed:", err)).finally(() => {
    historyJob = null;
  });
}
async function doFillHistory(until) {
  const rows = (await loadRadar()).rows.filter((r) => r.passed && r.kind === "deep");
  const gems = (await loadGems()).gems.filter((g) => g.status === "ACTIVE");
  const want = [...new Set([...gems, ...rows].filter((x) => x.past == null && x.locks?.pool?.shut === true).map((x) => x.address))].filter((a) => Date.now() - (pastTried.get(a) ?? 0) > LOCK_RETRY_MS).sort((a, b) => (pastTried.get(a) ?? 0) - (pastTried.get(b) ?? 0));
  for (const a of want) {
    if (Date.now() > until) break;
    const j = peekJupToken(a);
    const dex = await fetchDexscreenerToken(a);
    if (pastTried.size > 500) pastTried.clear();
    pastTried.set(a, Date.now());
    const past = dex?.pairAddress ? await pastOf(a, dex.pairAddress, j?.priceUsd ?? dex.priceUsd, j?.marketCapUsd ?? dex.marketCapUsd, "yes") : null;
    if (!past) continue;
    lhOutCache.delete(a);
    await withLock(RADAR_KEY, async () => {
      const cur = await loadRadar();
      const rows2 = cur.rows.map((r) => r.address === a ? { ...r, past, ...r.stage === "ROOTED" ? { deepAt: 0 } : {} } : r);
      await chrome.storage.local.set({ [RADAR_KEY]: { ...cur, rows: rows2 } });
    });
    await withLock(GEMS_KEY, async () => {
      const store = await loadGems();
      for (const g of store.gems) if (g.address === a) g.past = past;
      await saveGems(store);
    });
  }
}
async function cachedCandles(pool, per) {
  const key = `${pool}:${per}`;
  const hit = candleCache.get(key);
  if (hit && Date.now() - hit.at < LONG_HOLD.reassessHours * 36e5) return hit.k;
  const k = per === "hour" ? await fetchHourlyCandles(pool) : await fetchDailyCandles(pool);
  if (k !== null) {
    if (candleCache.size > 300) candleCache.clear();
    candleCache.set(key, { k, at: Date.now() });
  }
  return k;
}
async function loadLhLedger() {
  const d = await chrome.storage.local.get(LH_LEDGER_KEY);
  return Array.isArray(d[LH_LEDGER_KEY]) ? d[LH_LEDGER_KEY] : [];
}
async function recordLhPrediction(address, symbol, r, mcap) {
  if (!["CANDIDATE", "WATCH", "WEAK", "NOT_A_HOLD"].includes(r.tier) || mcap === null || mcap <= 0) return;
  await withLock(LH_LEDGER_KEY, async () => {
    const ledger = await loadLhLedger();
    if (ledger.some((e) => e.address === address)) return;
    ledger.unshift({ address, symbol, at: Date.now(), tier: r.tier, score: r.score, baselineMcap: mcap, outcomes: {} });
    await chrome.storage.local.set({ [LH_LEDGER_KEY]: ledger.slice(0, 600) });
  });
}
async function recheckLhLedger() {
  if (!LONG_HOLD.enabled || MOCK_MODE) return;
  const ledger = await loadLhLedger();
  const due2 = [];
  for (const e of ledger) {
    for (const day of LONG_HOLD.ledgerCheckDays) {
      if (!e.outcomes[String(day)] && Date.now() - e.at >= day * 864e5) due2.push({ e, day });
    }
  }
  if (due2.length === 0) return;
  const batch = due2.slice(0, 99);
  const measured = await measureNow(batch.map((d) => d.e.address));
  const results = [];
  for (const { e, day } of batch) {
    const m = measured.get(e.address);
    if (!m) continue;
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
var GEMS_KEY = "ck:gems";
var trackedMints = /* @__PURE__ */ new Set();
async function loadGems() {
  const d = await chrome.storage.local.get(GEMS_KEY);
  const v = d[GEMS_KEY];
  const gems = Array.isArray(v?.gems) ? v.gems : [];
  trackedMints.clear();
  for (const g of gems) if (g.status === "ACTIVE") trackedMints.add(g.address);
  return { gems };
}
async function saveGems(store) {
  trackedMints.clear();
  for (const g of store.gems) if (g.status === "ACTIVE") trackedMints.add(g.address);
  await chrome.storage.local.set({ [GEMS_KEY]: store });
}
async function getGems() {
  if (!EARLY_GEM.enabled) return { ok: false, error: "Gem tracker disabled in config." };
  const { gems } = await loadGems();
  const sorted = [...gems].sort(
    (a, b) => Number(a.status === "DROPPED") - Number(b.status === "DROPPED") || (b.lastMcap ?? 0) / b.spottedMcap - (a.lastMcap ?? 0) / a.spottedMcap
  );
  return { ok: true, gems: sorted, prices: knownPrices(sorted.map((g) => g.address)), portfolio: computeGemPortfolio(gems, EARLY_GEM.reportHorizonsDays) };
}
function earlyFor(entry) {
  return assessEarlyGem(entry.analysis, entry.risk, { history: entry.analysis.seen ?? [] });
}
var spotQueue = [];
var spotConsidered = /* @__PURE__ */ new Map();
var spotDraining = false;
function queueSeedCandidates(entries) {
  if (!EARLY_GEM.enabled || MOCK_MODE) return;
  const now2 = Date.now();
  const picks = entries.filter(({ mint, entry }) => {
    if (trackedMints.has(mint)) return false;
    const seen = spotConsidered.get(mint);
    const bornAt = entry.analysis.identity.ageMinutes === null ? now2 : now2 - entry.analysis.identity.ageMinutes * 6e4;
    const ripeAt = bornAt + SETTLE_HOURS * 36e5;
    if (seen && now2 - seen < 6 * 36e5 && !(now2 >= ripeAt && seen < ripeAt)) return false;
    const mc = entry.analysis.market?.marketCapEur ?? null;
    return mc !== null && mc > 0 && mc <= EARLY_GEM.maxSpotMcapUsd;
  }).map(({ mint, entry }) => ({ mint, prelim: earlyFor(entry) })).filter((x) => x.prelim.verdict !== "REJECT" && (x.prelim.raw ?? 0) >= EARLY_GEM.prelimMinScore).sort((a, b) => Number(settled(b.prelim.ageHours)) - Number(settled(a.prelim.ageHours)) || (b.prelim.raw ?? 0) - (a.prelim.raw ?? 0)).slice(0, EARLY_GEM.fullChecksPerSweep);
  for (const p of picks) {
    spotConsidered.set(p.mint, now2);
    spotQueue.push(p.mint);
  }
  if (spotConsidered.size > 2e3) spotConsidered.clear();
  void drainSpotQueue();
}
async function drainSpotQueue() {
  if (spotDraining) return;
  spotDraining = true;
  try {
    while (spotQueue.length > 0) {
      const mint = spotQueue.shift();
      await considerSpot(mint).catch((e) => console.warn("[CRYPTO-KING] spot check failed", e));
    }
  } finally {
    spotDraining = false;
  }
}
async function considerSpot(mint) {
  const out = await assessLongHoldFor(mint);
  if (!out) return;
  const e = out.early;
  const ok = (e.verdict === "STRONG" || e.verdict === "PROMISING") && (e.score ?? 0) >= EARLY_GEM.spotMinScore && out.mcap !== null && out.mcap > 0 && out.mcap <= EARLY_GEM.maxSpotMcapUsd;
  if (!ok) return;
  const added = await enlistGem(mint, out, "auto");
  if (added) {
    const sym = out.symbol ?? short4(mint);
    chrome.notifications.create(`ck-gem-${mint}-spotted`, {
      type: "basic",
      iconUrl: ICON_URL,
      title: `\u{1F331} ${sym} survived its first ${SETTLE_HOURS} hours and passes its checks \u2014 ${usdK(out.mcap)}, score ${e.score}%`,
      message: `${e.strengths[0] ?? "Strong early signals."} Now tracking it: you'll be alerted if something breaks. It can still go to zero.`
    });
  }
}
async function enlistGem(mint, out, source) {
  if (out.mcap === null || out.mcap <= 0) return false;
  return withLock(GEMS_KEY, async () => {
    const store = await loadGems();
    const existing = store.gems.find((g) => g.address === mint);
    if (existing && existing.status === "ACTIVE") return false;
    const active = store.gems.filter((g) => g.status === "ACTIVE").length;
    if (source === "auto" && active >= EARLY_GEM.maxTracked) return false;
    if (existing) store.gems = store.gems.filter((g) => g.address !== mint);
    const now2 = Date.now();
    const stage = out.early.stage;
    store.gems.unshift({
      address: mint,
      symbol: out.symbol,
      source,
      spottedAt: now2,
      spottedMcap: out.mcap,
      bornAt: out.analysis.identity.ageMinutes !== null ? now2 - out.analysis.identity.ageMinutes * 6e4 : null,
      status: "ACTIVE",
      dropReason: null,
      stage,
      verdict: stage === "ROOTED" ? out.result.tier : out.early.verdict,
      score: stage === "ROOTED" ? out.result.score : out.early.score,
      locks: summarizeLocks(checkLocks(out.analysis), out.analysis),
      past: out.analysis.past ?? null,
      why: whyOf(out),
      lastMcap: out.mcap,
      peakMcap: out.mcap,
      lastCheckedAt: now2,
      nextCheckAt: now2 + EARLY_GEM.recheckMinutes[stage] * 6e4,
      fired: [],
      events: [{ at: now2, text: `Spotted at ${usdK(out.mcap)} (${source === "auto" ? "auto" : "you added it"}).`, tone: "info" }],
      snapshots: [snapOf(out)]
    });
    const cutoff = now2 - EARLY_GEM.followDroppedDays * 864e5;
    store.gems = store.gems.filter((g) => g.status === "ACTIVE" || g.spottedAt > cutoff).slice(0, EARLY_GEM.maxTracked * 3);
    await saveGems(store);
    return true;
  });
}
async function trackGemManually(address) {
  const out = await assessLongHoldFor(address);
  if (!out) return { ok: false, error: "Could not scan this coin \u2014 try again." };
  if (out.mcap === null || out.mcap <= 0) return { ok: false, error: "No market cap yet \u2014 cannot measure your multiple." };
  await enlistGem(address, out, "manual");
  return getGems();
}
async function untrackGem(address) {
  await withLock(GEMS_KEY, async () => {
    const store = await loadGems();
    store.gems = store.gems.filter((g) => g.address !== address);
    await saveGems(store);
  });
  return getGems();
}
var gemTick = null;
function runGemTick() {
  if (gemTick) return gemTick;
  gemTick = doGemTick().catch((e) => console.warn("[CRYPTO-KING] gem tick failed", e)).finally(() => {
    gemTick = null;
  });
  return gemTick;
}
async function doGemTick() {
  if (!EARLY_GEM.enabled || MOCK_MODE) return;
  const now2 = Date.now();
  const { gems } = await loadGems();
  const due2 = gems.filter((g) => g.nextCheckAt <= now2 || g.status === "ACTIVE" && g.locks?.pool === void 0 && now2 - g.lastCheckedAt > LOCK_RETRY_MS).filter((g) => g.status === "ACTIVE" || now2 - g.spottedAt < EARLY_GEM.followDroppedDays * 864e5).sort((a, b) => a.nextCheckAt - b.nextCheckAt).slice(0, EARLY_GEM.checksPerTick);
  const droppedNow = await measureNow(due2.filter((g) => g.status === "DROPPED").map((g) => g.address));
  const updates = /* @__PURE__ */ new Map();
  const notes = [];
  for (const g of due2) {
    if (g.status === "DROPPED") {
      const m = droppedNow.get(g.address);
      const snap = m ? { at: Date.now(), mcap: m.mcap, holders: m.holders, liquidity: m.liquidity, score: null, dead: m.dead } : null;
      updates.set(g.address, (cur) => {
        if (snap) pushSnap(cur, snap);
        cur.nextCheckAt = Date.now() + EARLY_GEM.recheckMinutes.DROPPED * 6e4;
      });
      continue;
    }
    const out = await assessLongHoldFor(
      g.address,
      /*fresh*/
      true
    );
    if (!out) {
      updates.set(g.address, (cur) => {
        cur.nextCheckAt = Date.now() + 15 * 6e4;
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
  for (const n of notes) chrome.notifications.create(n.id, { type: "basic", iconUrl: ICON_URL, title: n.title, message: n.message, priority: 2 });
}
function applyCheck(g, out, notes) {
  const now2 = Date.now();
  const sym = g.symbol ?? short4(g.address);
  const fire = (kind, tone, text, alertTitle) => {
    if (g.fired.includes(kind)) return;
    g.fired.push(kind);
    g.events.unshift({ at: now2, text, tone });
    if (alertTitle) notes.push({ id: `ck-gem-${g.address}-${kind}`, title: alertTitle, message: `${text} Click to open.` });
  };
  pushSnap(g, snapOf(out));
  const e = out.early;
  g.stage = e.stage;
  g.verdict = e.stage === "ROOTED" ? out.result.tier : e.verdict;
  g.score = e.stage === "ROOTED" ? out.result.score : e.score;
  g.locks = summarizeLocks(checkLocks(out.analysis), out.analysis);
  g.past = out.analysis.past ?? g.past ?? null;
  g.why = whyOf(out);
  g.lastMcap = out.mcap;
  if (out.mcap !== null) g.peakMcap = Math.max(g.peakMcap ?? 0, out.mcap);
  g.lastCheckedAt = now2;
  const mult = out.mcap !== null ? out.mcap / g.spottedMcap : null;
  const dead = assessLiveState(out.analysis.market).state === "DEAD";
  if (e.hardBreak || dead) {
    const why = e.disqualifiers.find((d) => !/^Dumping right now/.test(d)) ?? e.disqualifiers[0] ?? "market collapsed";
    g.status = "DROPPED";
    g.dropReason = why;
    fire("dropped", "bad", `Thesis broken \u2014 ${why}`, `\u2702 ${sym}: thesis broken \u2014 consider exiting`);
    g.nextCheckAt = now2 + EARLY_GEM.recheckMinutes.DROPPED * 6e4;
    trimGem(g);
    return;
  }
  if (out.analysis.launch?.bondingCurveComplete === true) {
    fire("graduated", "good", `\u{1F393} Graduated off the bonding curve at ${usdK(out.mcap ?? 0)}.`, `\u{1F393} ${sym} graduated`);
  }
  if (e.ageHours !== null && e.ageHours >= 24) fire("day1", "good", `Survived day 1${e.ageHours !== null && g.past && out.mcap !== null ? `, ${Math.round((1 - Math.min(1, out.mcap / g.past.highMcap)) * 100)}% below its high` : ""}.`);
  if (e.stage === "ROOTED" && (out.result.tier === "CANDIDATE" || out.result.tier === "WATCH")) {
    fire("rooted", "good", `\u{1F333} Rooted \u2014 passed the long-hold screen at day 3 (Staying Power ${out.result.score}%).`, `\u{1F333} ${sym} is rooted \u2014 long-hold screen passed`);
  }
  if (mult !== null) {
    for (const m of EARLY_GEM.multipleMilestones) {
      if (mult >= m) {
        fire(`x${m}`, "good", `\u{1F680} ${m}\xD7 since spotted (${usdK(g.spottedMcap)} \u2192 ${usdK(out.mcap ?? 0)}).`, `\u{1F680} ${sym} is ${m}\xD7 since you spotted it`);
      }
    }
  }
  const firstHolders = g.snapshots.find((s) => s.holders !== null)?.holders ?? null;
  if (firstHolders && out.holderCount !== null && out.holderCount >= firstHolders * 2) {
    fire("holders2x", "good", `\u{1F465} Holders doubled since spotted (${firstHolders} \u2192 ${out.holderCount}).`);
  }
  const dayKey = new Date(now2).toISOString().slice(0, 10);
  const dumping = e.disqualifiers.find((d) => /^Dumping right now/.test(d));
  if (dumping) fire(`dump-${dayKey}`, "bad", `\u{1F4C9} ${dumping}`, `\u{1F4C9} ${sym} is dumping right now`);
  const peakHolders = Math.max(0, ...g.snapshots.map((s) => s.holders ?? 0));
  if (peakHolders > 0 && out.holderCount !== null && out.holderCount < peakHolders * 0.85) {
    fire("holders-leaving", "bad", `\u{1F44B} Holders down ${Math.round((1 - out.holderCount / peakHolders) * 100)}% from their peak \u2014 the community is thinning.`, `\u{1F44B} ${sym}: holders are leaving`);
  }
  if (g.peakMcap && out.mcap !== null && out.mcap < g.peakMcap * 0.4) {
    fire("drawdown60", "bad", `Down ${Math.round((1 - out.mcap / g.peakMcap) * 100)}% from its peak since you spotted it.`, `\u26A0 ${sym} is down 60%+ from its peak`);
  }
  g.nextCheckAt = now2 + Math.min(EARLY_GEM.recheckMinutes[e.stage] * 6e4, isUnsure(g.locks) ? LOCK_RETRY_MS : Infinity);
  trimGem(g);
}
function snapOf(out) {
  return {
    at: Date.now(),
    mcap: out.mcap,
    holders: out.holderCount,
    liquidity: out.liq,
    score: out.early.stage === "ROOTED" ? out.result.score : out.early.score,
    dead: assessLiveState(out.analysis.market).state === "DEAD"
  };
}
function pushSnap(g, s) {
  g.snapshots.push(s);
  if (g.snapshots.length > 400) {
    const head = g.snapshots.slice(0, 1);
    const tail = g.snapshots.slice(-100);
    const mid = g.snapshots.slice(1, -100).filter((_, i) => i % 2 === 0);
    g.snapshots = [...head, ...mid, ...tail];
  }
}
function trimGem(g) {
  g.events = g.events.slice(0, 20);
}
var short4 = (a) => `${a.slice(0, 4)}\u2026${a.slice(-4)}`;
function usdK(v) {
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(0)}k`;
  return `$${v.toFixed(0)}`;
}
chrome.notifications?.onClicked.addListener((id) => {
  if (!id.startsWith("ck-gem-")) return;
  const address = id.slice("ck-gem-".length).split("-")[0];
  void chrome.tabs.create({ url: `https://gmgn.ai/sol/token/${address}` });
  chrome.notifications.clear(id);
});
async function loadRecent() {
  const data = await chrome.storage.local.get(RECENT_KEY);
  const list = data[RECENT_KEY];
  return Array.isArray(list) ? list : [];
}
async function saveRecent(analysis, risk, quality) {
  const row = {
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
    updatedAt: Date.now()
  };
  const recent = await loadRecent();
  const rest = recent.filter((r) => r.address !== row.address);
  await chrome.storage.local.set({ [RECENT_KEY]: [row, ...rest].slice(0, RECENT_MAX) });
}
