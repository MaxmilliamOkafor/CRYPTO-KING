// config.ts
var MOCK_MODE = false;
var GMGN = {
  baseUrl: "https://gmgn.ai",
  endpoints: {
    /** Core security object: renounced_mint, renounced_freeze_account, burn_ratio/burn_status,
     *  top_10_holder_rate, is_honeypot, is_blacklist, buy_tax/sell_tax/average_tax, lock_summary. */
    security: "/api/v1/mutil_window_token_security_launchpad/sol/{address}",
    /** decimals, holder_count, total_supply, circulating_supply, liquidity, creation_timestamp, biggest_pool_address. */
    tokenInfo: "/api/v1/token_info/sol/{address}",
    /** mc, symbol, name, socials (twitter/website/telegram), price_24_change. */
    tokenPreview: "/api/v1/live/token_preview/sol/{address}",
    /** launchpad, fee_authority, is_locked, royalty bps (Token-2022 fee data). */
    feeDistribution: "/api/v1/token_fee_distribution/sol/{address}",
    /** recommend_sell_slippage, has_tax — honeypot / high-slippage signal. */
    recommendSlippage: "/api/v1/recommend_slippage/sol/{address}",
    /** Holder concentration: top_10_holder_rate, top70_sniper_hold_rate, per-wallet maker_token_tags, smart-money counts. */
    topBuyers: "/defi/quotation/v1/tokens/top_buyers/sol/{address}"
  },
  /**
   * Common query string GMGN attaches to every call. Values below are neutral
   * defaults; replace with the ones from your own DevTools capture if GMGN
   * starts rejecting requests (they are tracking params, not auth).
   */
  commonParams: {
    device_id: "crypto-king-ext",
    client_id: "gmgn_web",
    from_app: "gmgn",
    app_ver: "1.0.0",
    tz_name: "Europe/Berlin",
    tz_offset: "3600",
    app_lang: "en",
    os: "web"
  },
  /** Extra headers if GMGN requires them (keep empty unless needed). */
  headers: {}
};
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
var ACTIVITY = {
  churnVolLiq: 20,
  extremeVolLiq: 150,
  fakeMaxPeople: 4,
  realMinPeople: 15
};
var SIZING = {
  /** % of bankroll risked per pick when the user hasn't chosen one. */
  defaultRiskPct: 2,
  minRiskPct: 0.25,
  maxRiskPct: 5,
  // the tool refuses to plan more than this per coin
  /** Less evidence → smaller size. */
  stageFactor: { launch: 0.5, young: 1, rooted: 1.5, reject: 0 }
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
var INLINE_BADGES = {
  enabled: true,
  /** Max distinct mints badged per page (protects the RPC budget). */
  maxPerPage: 120,
  /** Parallel lite scans for inline badges (per tab; per-host rate limits still apply). */
  scanConcurrency: 4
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
var DISCLAIMER = "Meme coins are extremely speculative and frequently go to zero. This tool reduces some risks; it cannot detect all scams and does not guarantee profits. Only risk money you can afford to lose. Not financial advice.";

// lib/activity.ts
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
var LIVE_STATE_META = {
  DEAD: { label: "\u{1F480} ALREADY RUGGED/DEAD", color: "#7a1d1d", textColor: "#ffd9d9" },
  DUMPING: { label: "\u{1F4C9} DUMPING NOW", color: "#8a3a10", textColor: "#ffe0c9" },
  HEALTHY: { label: "no collapse detected", color: "#2e5a3c", textColor: "#c9f0d4" },
  UNKNOWN: { label: "momentum unknown", color: "#3a3f4c", textColor: "#e6e8ee" }
};

// lib/pastRun.ts
var CRASHED_BELOW = 0.35;
var ofHigh = (past, mcap) => past && mcap !== null ? Math.min(1, mcap / past.highMcap) : null;
var crashed = (past, mcap) => (ofHigh(past, mcap) ?? 1) < CRASHED_BELOW;

// lib/socials.ts
var hasOwnXAccount = (url) => Boolean(url) && !/\/status\//.test(url);

// lib/capCurve.ts
function capCurve(raw, ceiling) {
  if (ceiling >= 100) return raw;
  const knee = ceiling * 0.7;
  if (raw <= knee) return raw;
  return knee + (ceiling - knee) * ((Math.min(raw, 100) - knee) / (100 - knee));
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
  const live = assessLiveState(a.market);
  if (live.state === "DEAD") hard(`Already rugged/dead \u2014 ${live.reasons[0] ?? "market collapsed."}`);
  if (live.state === "DUMPING") dq.push(`Dumping right now \u2014 ${live.reasons[0] ?? "falling hard."}`);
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
var GEM_STAGE_META = {
  SEED: { label: "\u{1F331} SEED", color: "#2f6f3e", textColor: "#dff5e3" },
  SPROUT: { label: "\u{1F33F} SPROUT", color: "#3f8f4f", textColor: "#ffffff" },
  ROOTED: { label: "\u{1F333} ROOTED", color: "#d4a017", textColor: "#1b1b18" },
  DROPPED: { label: "\u2702 DROPPED", color: "#5a2a2a", textColor: "#ffd9d9" }
};
var EARLY_VERDICT_META = {
  STRONG: { label: "\u{1F331} STRONG EARLY SIGNALS", color: "#d4a017", textColor: "#1b1b18" },
  PROMISING: { label: "\u{1F33F} PROMISING", color: "#46a758", textColor: "#ffffff" },
  TOO_NEW: TOO_NEW_META,
  WEAK: { label: "WEAK", color: "#f76b15", textColor: "#ffffff" },
  REJECT: { label: "\u26D4 REJECT", color: "#e5484d", textColor: "#ffffff" },
  NO_DATA: { label: "NO DATA", color: "#3a3f4c", textColor: "#e6e8ee" }
};
function fmtAge(h) {
  return h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${h.toFixed(1)}h` : `${Math.floor(h / 24)} days`;
}

// lib/lpStatus.ts
var LP_LOCKED_MIN_PCT = 80;

// lib/locks.ts
var LOCK_LIMITS = { devPct: 2, walletPct: 5, top10Pct: 25, insiderPct: 10, taxBps: 0 };
var not = (v) => v == null ? null : !v;
var atMost = (v, max) => v == null ? null : v <= max;
var pct = (v) => v == null ? "not known" : `${v.toFixed(1)}%`;
var all = (...v) => v.includes(false) ? false : v.includes(null) ? null : true;
var LP_MIN_LOCK_DAYS = 30;
var usd = (v) => v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(0)}k` : `$${Math.round(v)}`;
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
  const poolMoney = lpPct === null ? "" : ` ${Math.floor(lpPct)}%${a.market?.lpPoolsUsd ? ` of the ${usd(a.market.lpPoolsUsd)} in its pools` : " of the money in its pools"} is burned or locked.`;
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
    { label: "The dev holds almost nothing", shut: atMost(h?.devHoldsPct, t.devPct), note: `Dev: ${pct(h?.devHoldsPct)} (limit ${t.devPct}%).`, bad: `dev holds ${pct(h?.devHoldsPct)} (limit ${t.devPct}%)` },
    { label: "No whale can sink it alone", shut: atMost(h?.largestNonLpWalletPct, t.walletPct), note: `Biggest wallet: ${pct(h?.largestNonLpWalletPct)} (limit ${t.walletPct}%).`, bad: `one wallet holds ${pct(h?.largestNonLpWalletPct)} (limit ${t.walletPct}%)` },
    { label: "Supply is spread out", shut: atMost(h?.top10Pct, t.top10Pct), note: `Top 10 wallets: ${pct(h?.top10Pct)} (limit ${t.top10Pct}%).`, bad: `top 10 wallets hold ${pct(h?.top10Pct)} (limit ${t.top10Pct}%)` },
    { label: "No linked insider wallets", shut: atMost(h?.bundledLaunchPct, t.insiderPct), note: `Insider wallets: ${pct(h?.bundledLaunchPct)} (limit ${t.insiderPct}%).`, bad: `linked wallets hold ${pct(h?.bundledLaunchPct)} (limit ${t.insiderPct}%)` },
    { label: `Has lived ${SETTLE_HOURS}+ hours`, shut: age === null ? null : settled(age / 60), note: "Nearly all coins younger than this die.", bad: `under ${SETTLE_HOURS} hours old` }
  ];
}
var THEFT_LOCKS = 5;
var inWords = (l) => l.shut === false ? l.bad : `not checked yet: ${l.label.charAt(0).toLowerCase()}${l.label.slice(1)}`;
function summarizeLocks(locks, a) {
  const theft = locks.slice(0, THEFT_LOCKS).find((l) => l.shut !== true);
  const first = locks.find((l) => l.shut === false) ?? locks.find((l) => l.shut === null) ?? null;
  return {
    shut: locks.filter((l) => l.shut === true).length,
    total: locks.length,
    open: first?.label ?? null,
    why: first === null ? null : inWords(first),
    unsure: locks.some((l) => l.shut === null),
    pool: { shut: locks[2].shut, pct: a?.market?.lpLockedPct ?? null, usd: a?.market?.lpPoolsUsd ?? a?.market?.liquidityEur ?? null },
    theft: theft ? inWords(theft) : null
  };
}
function poolIcon(a) {
  const shut = checkLocks(a)[2].shut;
  const pct2 = a.market?.lpLockedPct ?? null;
  return { s: a.launch?.bondingCurveComplete === false ? "curve" : shut === true ? "locked" : shut === false ? "open" : "unsure", pct: pct2 };
}
function poolIconText(i) {
  const pct2 = i?.pct == null ? "" : ` ${Math.floor(i.pct)}%`;
  if (i?.s === "locked") return { text: `\u{1F512}${pct2}`, title: "Liquidity locked or burned: that money cannot be pulled out. Holders can still sell.", color: "#8fe0a6" };
  if (i?.s === "open") return { text: `\u{1F513}${pct2 || " open"}`, title: i.pct == null ? "Liquidity is NOT locked: it can be pulled out at any moment." : `Only${pct2} of the liquidity is locked: the rest can be pulled out at any moment.`, color: "#ff8589" };
  if (i?.s === "curve") return { text: "\u26FD no pool yet", title: "Still on its bonding curve: there is no pool to lock yet.", color: "#8a91a0" };
  return { text: "\u2754 lock", title: "Liquidity lock not confirmed yet. Treat it as open.", color: "#c9b56a" };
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
  const live = assessLiveState(a.market);
  if (live.state === "DEAD") {
    blockers.push(`Already rugged/dead: ${live.reasons[0] ?? "market collapsed."}`);
  } else if (live.state === "DUMPING") {
    blockers.push(`Dumping right now: ${live.reasons[0] ?? "price falling hard."}`);
  }
  if (a.deployer?.viaService) {
    blockers.push("Made with a shared launch service \u2014 the real dev's history can't be checked.");
  } else if (a.deployer === null || a.deployer.priorLaunches === null && a.launch != null) {
    blockers.push("Creator's launch history not checked yet.");
  }
  return { gem: blockers.length === 0, blockers };
}

// lib/picks.ts
var SMALL_CAP = { maxMcapUsd: 25e4, maxAgeHours: 168 };
var stillSmall = (p) => !p.early && p.ageHours !== null && p.ageHours <= SMALL_CAP.maxAgeHours && p.marketCapUsd !== null && p.marketCapUsd <= SMALL_CAP.maxMcapUsd;
function belowHigh(p) {
  const f = ofHigh(p.past, p.marketCapUsd);
  return f === null ? "\u23F3 earlier high not known yet" : f >= 0.95 ? "at its high" : `${Math.round((1 - f) * 100)}% below its high`;
}
var EARLY_MAX_HOURS = 72;
var LOW_CAP = { maxMcapUsd: 1e5, maxAgeHours: 7 * 24 };
var timesTo = (capUsd, targetUsd = 1e6) => capUsd !== null && capUsd > 0 && capUsd < targetUsd / 1.5 ? targetUsd / capUsd : null;

// lib/price.ts
function fmtPrice(v) {
  if (!(v > 0)) return "";
  if (v >= 1) return `$${v.toFixed(v >= 100 ? 2 : 4)}`;
  const [digits, exp] = v.toExponential(3).split("e");
  const d = digits.replace(".", "");
  const zeros = -Number(exp) - 1;
  if (zeros < 0) return "$1.0000";
  return zeros >= 4 ? `$0.0(${zeros})${d}` : `$0.${"0".repeat(zeros)}${d}`;
}
function priceTitle(v) {
  if (!(v > 0)) return "";
  return v >= 1 ? `$${v}` : `$${v.toFixed(Math.min(20, 5 - Math.floor(Math.log10(v)))).replace(/0+$/, "")}`;
}

// lib/millionaire.ts
function payout(stake, liquidityUsd, times) {
  const half = liquidityUsd / 2;
  if (!(half > 0)) return 0;
  const worth = stake * half / (half + stake) * times;
  const pool = half * Math.sqrt(times);
  return worth * pool / (worth + pool);
}
function timesForPayout(stake, liquidityUsd, target) {
  if (!(liquidityUsd > 0) || !(stake > 0)) return null;
  let lo = 1;
  let hi = 1e12;
  if (payout(stake, liquidityUsd, hi) < target) return null;
  for (let i = 0; i < 80; i++) {
    const mid = Math.sqrt(lo * hi);
    if (payout(stake, liquidityUsd, mid) < target) lo = mid;
    else hi = mid;
  }
  return hi;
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
  const live = assessLiveState(a.market);
  if (live.state === "DEAD") applyCap(KING_GRADE.caps.confirmedTrap, "already rugged/dead \u2014 market collapsed.");
  else if (live.state === "DUMPING") applyCap(KING_GRADE.caps.highRisk, "dumping right now.");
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
  const waiting = young !== null && !confirmedTrap && risk.riskScore < 60 && live.state !== "DEAD" && live.state !== "DUMPING";
  return { grade, label: waiting ? TOO_NEW_META.label : early?.verdict === "PROMISING" && grade >= 45 ? "PROMISING" : gradeLabel(grade), tooNew: waiting ? young : null, caps, parts: { safety, quality: quality.qualityScore, coveragePct } };
}
function gradeLabel(grade) {
  if (grade === null) return "NO DATA";
  for (const bucket of GRADE_META) if (grade >= bucket.min) return bucket.label;
  return "AVOID";
}
function gradeBlurb(grade) {
  if (grade === null) return "Not enough verified data to grade this coin.";
  for (const bucket of GRADE_META) if (grade >= bucket.min) return bucket.blurb;
  return "Severe red flags \u2014 this looks like a scam/rug setup.";
}
function gradeColors(grade) {
  if (grade === null) return { color: "#3a3f4c", textColor: "#e6e8ee" };
  for (const bucket of GRADE_META) if (grade >= bucket.min) return { color: bucket.color, textColor: bucket.textColor };
  return { color: "#e5484d", textColor: "#ffffff" };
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
var RUG_VERDICT_META = {
  HIGH: { color: "#e5484d", textColor: "#ffffff", label: "\u{1F6A9} RUG POTENTIAL: HIGH" },
  POSSIBLE: { color: "#f76b15", textColor: "#ffffff", label: "\u{1F6A9} RUG POTENTIAL: POSSIBLE" },
  LOW: { color: "#2e5a3c", textColor: "#c9f0d4", label: "RUG VECTORS: none found (\u2260 safe)" },
  UNVERIFIED: { color: "#3a3f4c", textColor: "#e6e8ee", label: "RUG CHECK: not fully verified yet" }
};

// lib/longHold.ts
var LONG_HOLD_TIER_META = {
  CANDIDATE: { label: "\u{1F3D4} LONG-HOLD CANDIDATE", color: "#d4a017", textColor: "#1b1b18" },
  WATCH: { label: "\u{1F440} WATCH", color: "#46a758", textColor: "#ffffff" },
  WEAK: { label: "WEAK", color: "#f76b15", textColor: "#ffffff" },
  TOO_EARLY: { label: "\u23F3 TOO EARLY", color: "#3a3f4c", textColor: "#e6e8ee" },
  LATE: { label: "\u{1F4C8} ALREADY BIG", color: "#5b4bb7", textColor: "#ffffff" },
  NOT_A_HOLD: { label: "\u26D4 NOT A HOLD", color: "#e5484d", textColor: "#ffffff" },
  NO_DATA: { label: "NO DATA", color: "#3a3f4c", textColor: "#e6e8ee" }
};

// lib/sizing.ts
function planPosition(bankrollUsd, riskPct, stage, poolCapUsd, t = SIZING) {
  if (stage === "reject") {
    return { maxUsd: 0, headline: "Max size: $0 \u2014 this coin does not pass its checks.", notes: [] };
  }
  if (bankrollUsd === null || !(bankrollUsd > 0)) {
    return {
      maxUsd: null,
      headline: "Set your bankroll (toolbar icon \u2192 Risk plan) to get a max size for every coin.",
      notes: []
    };
  }
  const pct2 = Math.min(t.maxRiskPct, Math.max(t.minRiskPct, riskPct ?? t.defaultRiskPct));
  const factor = t.stageFactor[stage];
  const byBankroll = bankrollUsd * (pct2 / 100) * factor;
  const capped = poolCapUsd !== null && poolCapUsd < byBankroll;
  const max = roundDown(capped ? poolCapUsd : byBankroll);
  const notes = [];
  notes.push(
    stage === "launch" ? `Half size: a launch this new has the least evidence (${pct2}% \xD7 ${factor} of your $${fmt(bankrollUsd)}).` : stage === "rooted" ? `Passed the long-hold screen, so up to ${factor}\xD7 your normal ${pct2}% per pick.` : `${pct2}% of your $${fmt(bankrollUsd)} bankroll per pick.`
  );
  if (capped) notes.push(`Capped by the pool: selling more than ~$${fmt(poolCapUsd)} would move the price against you.`);
  if (poolCapUsd === null && stage !== "launch") notes.push("Pool depth unknown \u2014 the real exit limit could be lower.");
  if (max > 0) {
    const share = max / bankrollUsd * 100;
    notes.push(`If it goes to zero you lose $${fmt(max)} \u2014 ${share < 0.1 ? "<0.1" : share.toFixed(1)}% of your bankroll. You could take ${Math.floor(bankrollUsd / max)} such losses in a row.`);
  }
  return { maxUsd: max, headline: `Max size: $${fmt(max)}`, notes };
}
function roundDown(v) {
  if (v < 1) return 0;
  if (v < 20) return Math.floor(v);
  if (v < 200) return Math.floor(v / 5) * 5;
  if (v < 2e3) return Math.floor(v / 25) * 25;
  return Math.floor(v / 100) * 100;
}
function fmt(v) {
  return v >= 1e3 ? Math.round(v).toLocaleString("en-US") : String(Math.round(v * 100) / 100);
}

// lib/linkTargets.ts
var BASE58 = "[1-9A-HJ-NP-Za-km-z]{32,44}";
var MINT_HREF_RES = [
  new RegExp(`/sol/token/(${BASE58})`),
  // gmgn.ai
  new RegExp(`/coin/(${BASE58})`),
  // pump.fun
  new RegExp(`solscan\\.io/token/(${BASE58})`),
  new RegExp(`birdeye\\.so/token/(${BASE58})`)
];
var PAIR_HREF_RES = [
  new RegExp(`/pair-explorer/(${BASE58})`),
  // dextools, all chains
  new RegExp(`dexscreener\\.com/solana/(${BASE58})`)
];
function matchFirst(res, href) {
  for (const re of res) {
    const m = href.match(re);
    if (m) return m[1];
  }
  return null;
}
function pairLinksAreSolana(hostname, pathname) {
  if (!hostname.endsWith("dextools.io")) return true;
  return /(^|\/)solana(\/|$)/.test(pathname);
}

// lib/exitReality.ts
function assessExitReality(market, mint, t = EXIT_REALITY) {
  const liquidity = market?.liquidityEur ?? null;
  const feePct = mint?.transferFeeBps != null ? mint.transferFeeBps / 100 : mint?.isToken2022 === false ? 0 : null;
  if (liquidity === null || liquidity <= 0) {
    return {
      maxGentleUsd: null,
      maxToleratedUsd: null,
      refPositionImpactPct: null,
      transferFeePct: feePct,
      note: "Liquidity unknown \u2014 exit cost cannot be estimated. Assume you may not get out cleanly."
    };
  }
  const reserve = liquidity / 2;
  const maxFor = (impact) => reserve * impact / (1 - impact);
  const maxGentleUsd = maxFor(t.gentleImpactPct / 100);
  const maxToleratedUsd = maxFor(t.toleratedImpactPct / 100);
  const ref = t.referencePositionUsd;
  const rawImpact = ref / (ref + reserve) * 100;
  const refPositionImpactPct = rawImpact + (feePct ?? 0);
  let note;
  if (maxGentleUsd < t.dangerouslyThinUsd) {
    note = `Dangerously thin: even a $${Math.round(maxGentleUsd)} exit moves the price. You likely cannot sell a real position without collapsing it.`;
  } else if (refPositionImpactPct > t.toleratedImpactPct) {
    note = `A $${ref} position would cost ~${refPositionImpactPct.toFixed(1)}% to exit. Size down to ~$${Math.round(maxToleratedUsd)} or less.`;
  } else {
    note = `A $${ref} position exits at ~${refPositionImpactPct.toFixed(1)}% cost. Rough ceiling before it hurts: ~$${Math.round(maxToleratedUsd)}.`;
  }
  return { maxGentleUsd, maxToleratedUsd, refPositionImpactPct, transferFeePct: feePct, note };
}

// lib/http.ts
function rateLimitFor(host2) {
  const bare = host2.replace(/^www\./, "");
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
  const host2 = hostOf(url);
  const isRpc = init?.method === "POST";
  const queue = opts.lane ? `${host2}#${opts.lane}` : host2;
  let st = hostState.get(queue);
  if (!st) {
    st = { nextAt: 0, chain: Promise.resolve() };
    hostState.set(queue, st);
  }
  const state = st;
  const run = state.chain.then(async () => {
    if (!isRpc && Date.now() < (cooldown.get(host2)?.until ?? 0)) return null;
    const wait = state.nextAt - Date.now();
    if (wait > 0) await sleep(wait);
    state.nextAt = Date.now() + rateLimitFor(host2);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    const failed = (status) => {
      record(host2, false, status);
      if (isRpc) return;
      const c = cooldown.get(host2) ?? { until: 0, fails: 0 };
      c.fails++;
      if (status === 429) c.until = Date.now() + COOLDOWN_429_MS;
      else if (c.fails >= 3) c.until = Date.now() + COOLDOWN_FAILS_MS;
      cooldown.set(host2, c);
    };
    try {
      const res = await fetch(url, { ...init, signal: ctrl.signal });
      opts.onStatus?.(res.status);
      if (!res.ok) {
        if (res.status === 404 && opts.missOk || res.status === 400 && opts.refusalOk) {
          record(host2, true, res.status);
          cooldown.delete(host2);
        } else {
          failed(res.status);
          console.warn(`[CRYPTO-KING] ${host2} responded ${res.status} for ${url.slice(0, 200)}`);
        }
        return null;
      }
      const body = await res.json();
      record(host2, true, res.status);
      cooldown.delete(host2);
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
function record(host2, ok, status) {
  recordKey(host2, ok, status);
}

// lib/twitterClient.ts
function xSearchUrl(query, live = true) {
  return `https://x.com/search?q=${encodeURIComponent(query)}${live ? "&f=live" : ""}`;
}
function xMonitorQuery(symbol, address) {
  const sym = (symbol ?? "").replace(/[^A-Za-z0-9]/g, "");
  return sym ? `$${sym}` : address;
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

// lib/gmgnClient.ts
async function fetchGmgnRaw(address, lite = false) {
  if (lite) {
    return { security: await call("security", address), tokenInfo: null, preview: null, feeDist: null, slippage: null, topBuyers: null };
  }
  const [security, tokenInfo, preview, feeDist, slippage, topBuyers] = await Promise.all([
    call("security", address),
    call("tokenInfo", address),
    call("tokenPreview", address),
    call("feeDistribution", address),
    call("recommendSlippage", address),
    call("topBuyers", address)
  ]);
  return { security, tokenInfo, preview, feeDist, slippage, topBuyers };
}
async function call(name, address) {
  const path = GMGN.endpoints[name];
  if (!path) return null;
  const qs = new URLSearchParams(GMGN.commonParams).toString();
  const url = `${GMGN.baseUrl}${path.replace("{address}", address)}${qs ? `?${qs}` : ""}`;
  const json = await fetchJson(url, {
    headers: { accept: "application/json", ...GMGN.headers },
    credentials: "include"
  });
  if (json === null || typeof json !== "object") return null;
  const env = json;
  if (env.code !== void 0 && env.code !== 0 && env.code !== "0") return null;
  return env.data ?? json;
}

// lib/signals.ts
var CALL_META = {
  EXIT: { label: "\u{1F534} RUGGED: POOL EMPTY", color: "#8a1f1f", text: "#ffffff" },
  LIMIT: { label: "\u{1F3AF} YOUR LIMIT HIT", color: "#8a1f1f", text: "#ffffff" },
  WARN: { label: "\u{1F7E0} HEADS UP", color: "#8a4a10", text: "#ffffff" },
  PROFIT: { label: "\u{1F4B0} PROFIT TARGET", color: "#b8860b", text: "#1b1b18" },
  CALM: { label: "NO ALERT", color: "#2c303a", text: "#cfd3dc" },
  WAIT: { label: "WAIT", color: "#2c303a", text: "#9aa1af" }
};

// content/liveView.ts
var LIVE_STYLES = `
  .lv-row { padding: 7px 6px 8px; border-radius: 8px; border: 1px solid transparent; }
  .lv-row + .lv-row { border-top-color: #232833; }
  .lv-row.LIMIT, .lv-row.EXIT { border-color: #8a1f1f; background: #221214; }
  .lv-row.PROFIT { border-color: #8a6a10; background: #211b0e; }
  .lv-top { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 7px; }
  .lv-sym { font-weight: 800; font-size: 12.5px; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 110px; flex: none; }
  .lv-sym:hover { text-decoration: underline; }
  .lv-cap { font-weight: 700; font-size: 12.5px; font-variant-numeric: tabular-nums; border-radius: 5px; padding: 0 4px; transition: background .6s; }
  .lv-price { font-weight: 800; font-size: 12.5px; color: #6fd08c; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .lv-cap.up { background: #1f5a37; transition: none; } .lv-cap.down { background: #6a2323; transition: none; }
  .lv-move { font-size: 11px; font-variant-numeric: tabular-nums; } .lv-good { color: #6fd08c; } .lv-bad { color: #ff8589; }
  .lv-spark { margin-left: auto; flex: none; }
  .lv-call { font-size: 9.5px; font-weight: 800; letter-spacing: .03em; padding: 2px 7px; border-radius: 5px; white-space: nowrap; }
  .lv-why { font-size: 11px; color: #cfd3dc; margin-top: 4px; line-height: 1.4; }
  .lv-facts { display: flex; flex-wrap: wrap; gap: 2px 10px; margin-top: 3px; font-size: 10.5px; color: #9aa1af; font-variant-numeric: tabular-nums; }
  .lv-pos { margin-top: 4px; font-size: 11.5px; }
  .lv-alarm { font-size: 11px; color: #9aa1af; margin: 2px 0 6px; } .lv-alarm button { color: #7aa2ff; font-size: 11px; padding: 1px 7px; border: 1px solid #2c303a; border-radius: 6px; margin-left: 5px; }
  .lv-bottom { display: flex; align-items: flex-end; gap: 8px; }
  .lv-btns { display: flex; gap: 5px; margin-left: auto; flex: none; }
  .lv-btns button, .lv-form button { color: #cfd3dc; font-size: 10.5px; border: 1px solid #333a48; border-radius: 6px; padding: 2px 8px; }
  .lv-form { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 6px; font-size: 11px; color: #9aa1af; }
  .lv-form input { width: 84px; background: #1c1f26; color: #e6e8ee; border: 1px solid #333a48; border-radius: 6px; padding: 4px 6px; font: inherit; }
  .lv-form .lv-err { color: #ff8589; flex-basis: 100%; }
  .lv-status { color: #9aa1af; font-size: 11px; margin: 4px 0 6px; }
  .lv-alerts div { font-size: 11px; color: #cfd3dc; padding: 2px 0; line-height: 1.4; }
  .lv-alerts .muted { color: #8a91a0; }
`;
var esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
var cap = (v) => v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e4 ? `$${(v / 1e3).toFixed(1)}k` : v >= 1e3 ? `$${(v / 1e3).toFixed(2)}k` : `$${v.toFixed(0)}`;
var signed = (v, unit = "%") => `${v >= 0 ? "+" : "\u2212"}${Math.abs(v) >= 100 ? Math.round(Math.abs(v)).toLocaleString("en-US") : Math.abs(v).toFixed(1)}${unit}`;
var ago = (ms) => ms < 6e4 ? `${Math.max(0, Math.round(ms / 1e3))}s` : ms < 36e5 ? `${Math.round(ms / 6e4)}m` : ms < 864e5 ? `${Math.round(ms / 36e5)}h` : `${Math.round(ms / 864e5)}d`;
function parseMoney(raw) {
  const m = raw.trim().replace(/[$,\s]/g, "").match(/^(\d+(?:\.\d+)?)([kmb])?$/i);
  if (!m) return null;
  const v = Number(m[1]) * ({ k: 1e3, m: 1e6, b: 1e9 }[(m[2] ?? "").toLowerCase()] ?? 1);
  return v > 0 ? v : null;
}
function positionForm(box, address, symbol, mcapNow, now2, done) {
  box.innerHTML = `<div class="lv-form">Market cap when you bought <input class="lv-cap-in" value="${now2 ? Math.round(now2.entryMcap) : mcapNow ? Math.round(mcapNow) : ""}" placeholder="45k" />
    you put in $<input class="lv-amt-in" value="${now2?.amountUsd ?? ""}" placeholder="optional" /><button class="lv-save">Save</button><button class="lv-cancel">Cancel</button><span class="lv-err"></span></div>`;
  const q = (s) => box.querySelector(s);
  box.querySelectorAll("input").forEach((i) => ["keydown", "keyup", "keypress"].forEach((k) => i.addEventListener(k, (e) => e.stopPropagation())));
  q(".lv-cancel").addEventListener("click", () => done(false));
  q(".lv-save").addEventListener("click", () => {
    const entryMcap = parseMoney(q(".lv-cap-in").value);
    const rawAmt = q(".lv-amt-in").value.trim();
    const amountUsd = rawAmt ? parseMoney(rawAmt) : null;
    if (entryMcap === null || rawAmt && amountUsd === null) {
      q(".lv-err").textContent = "Type a number like 45000 or 45k.";
      return;
    }
    chrome.runtime.sendMessage({ type: "SET_POSITION", address, symbol, entryMcap, amountUsd }, (r) => {
      if (chrome.runtime.lastError || !r?.ok) q(".lv-err").textContent = r && !r.ok ? r.error : "Could not save. Try again.";
      else done(true);
    });
  });
}
function sparkSvg(v) {
  if (v.length < 2) return "";
  const lo = Math.min(...v);
  const span = Math.max(...v) - lo || 1;
  const pts = v.map((y, i) => `${(i / (v.length - 1) * 70).toFixed(1)},${(17 - (y - lo) / span * 16).toFixed(1)}`).join(" ");
  return `<svg width="56" height="18" viewBox="0 0 70 18" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${v[v.length - 1] >= v[0] ? "#6fd08c" : "#ff8589"}" stroke-width="1.5"/></svg>`;
}
function factsHtml(c, lockTag2) {
  const f = [];
  if (c.curvePct === null) f.push(lockTag2(c.address));
  if (c.holders !== null) {
    const m = c.holdersMove;
    f.push(`\u{1F465} ${c.holders.toLocaleString("en-US")}${m ? ` <span class="${m > 0 ? "lv-good" : "lv-bad"}">${m > 0 ? "+" : "\u2212"}${Math.abs(m).toLocaleString("en-US")} in ${c.overMin}m</span>` : ""}`);
  }
  if (c.buys !== null && c.sells !== null && c.buys + c.sells > 0) f.push(`5m: <span class="lv-good">${c.buys} buys</span> / <span class="lv-bad">${c.sells} sells</span>`);
  if (c.devPct !== null) f.push(`dev ${c.devPct < 0.05 ? "holds none" : `holds ${c.devPct.toFixed(1)}%`}`);
  if (c.curvePct !== null) f.push(`\u26FD curve ${Math.round(c.curvePct)}%`);
  else if (c.liquidity !== null) f.push(`pool ${cap(c.liquidity)}`);
  return f.map((x) => `<span>${x}</span>`).join("");
}
function posHtml(c) {
  const p = c.position;
  if (!p) return "";
  const x = p.x;
  const money = p.valueUsd !== null && p.amountUsd !== null ? ` \xB7 $${p.amountUsd.toLocaleString("en-US")} \u2192 <b>$${p.valueUsd.toLocaleString("en-US", { maximumFractionDigits: p.valueUsd < 100 ? 2 : 0 })}</b>` : "";
  const sell = c.sellImpactPct !== null ? ` \xB7 selling ${p.amountUsd !== null ? "it all" : "$100"} now loses ${c.sellImpactPct.toFixed(1)}% to the pool` : "";
  const then = c.priceUsd !== null && c.mcap ? ` (${fmtPrice(c.priceUsd * p.entryMcap / c.mcap)})` : "";
  return `\u{1F4BC} Bought at ${cap(p.entryMcap)}${then}${x === null ? "" : ` \xB7 <b class="${x >= 1 ? "lv-good" : "lv-bad"}">${x >= 2 ? `${x.toFixed(1)}\xD7` : signed((x - 1) * 100)}</b>`}${money}${sell}`;
}
function scoreLine(s) {
  const what = { EXIT: "empty-pool alerts", WARN: "heads-ups" };
  return `<div>${s.measured} ${what[s.kind]}: price was lower an hour later in <b>${s.right}</b> (typical move ${signed(s.medianPct)})</div>`;
}
function closedLine(closed) {
  const known2 = closed.filter((c) => c.exitMcap !== null);
  if (!known2.length) return "";
  const money = known2.filter((c) => c.amountUsd !== null);
  const pnl = money.reduce((t, c) => t + c.amountUsd * (c.exitMcap / c.entryMcap - 1), 0);
  return `<div class="muted">Finished: ${known2.length} \xB7 ${known2.filter((c) => c.exitMcap > c.entryMcap).length} in profit${money.length ? ` \xB7 about ${pnl >= 0 ? "+" : "\u2212"}$${Math.abs(pnl).toFixed(0)} before fees` : ""}</div>`;
}
function createLivePane(getRoot, open, copy, lockTag2, seen) {
  let port = null;
  const lastCap = /* @__PURE__ */ new Map();
  function paint(v) {
    const root = getRoot();
    if (!root) return;
    const list = root.querySelector(".lv-list");
    const held = v.coins.filter((c) => c.position?.valueUsd != null);
    const total = held.reduce((t, c) => t + c.position.valueUsd, 0);
    const paid = held.reduce((t, c) => t + (c.position.amountUsd ?? 0), 0);
    root.querySelector(".lv-status").innerHTML = v.coins.length ? `<span class="${v.live ? "lv-good" : "lv-bad"}">\u25CF</span> ${v.live ? "Live" : "Waiting for prices"}: ${v.coins.length} coin${v.coins.length === 1 ? "" : "s"}, checked every second${paid ? ` \xB7 yours: $${paid.toFixed(0)} \u2192 <b>$${total.toFixed(0)}</b>` : ""}` : "";
    if (!v.coins.length) {
      list.innerHTML = `<div class="scan-empty">No coins followed yet. Open any coin and press "\u{1F441} Watch" or "\u{1F4BC} I bought this", or wait: coins that survive 12 hours and pass are added by themselves.</div>`;
    } else list.querySelector(".scan-empty")?.remove();
    const al = root.querySelector(".lv-alarm");
    if (al.dataset.on !== String(v.alarm)) {
      al.dataset.on = String(v.alarm);
      al.innerHTML = `${v.alarm ? '\u{1F514} Loud alarm is <b>on</b> for coins you marked "I bought"' : "\u{1F515} Loud alarm is <b>off</b>: pop-ups only"} <button data-do="${v.alarm ? "off" : "on"}">${v.alarm ? "Turn off" : "Turn on"}</button><button data-do="test">Test sound</button>`;
      al.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => chrome.runtime.sendMessage({ type: "ALARM", do: b.dataset.do }, () => void chrome.runtime.lastError)));
    }
    const rows = new Map([...list.querySelectorAll(".lv-row")].map((r) => [r.dataset.a, r]));
    const busy = list.querySelector(".lv-form") !== null;
    v.coins.forEach((c, i) => {
      let r = rows.get(c.address);
      rows.delete(c.address);
      if (!r) {
        r = document.createElement("div");
        r.dataset.a = c.address;
        r.innerHTML = `<div class="lv-top"><span class="lv-sym" title="Open the full check"></span><span class="lv-price"></span><span class="lv-cap"></span><span class="lv-call"></span><span class="lv-spark"></span></div>
          <div class="lv-pos"></div><div class="lv-why"></div><div class="lv-bottom"><div><div class="lv-move"></div><div class="lv-facts"></div></div><div class="lv-btns"><button class="lv-copy" title="Copy token address">\u29C9</button><button class="lv-buy"></button><button class="lv-sold">I sold</button></div></div><div class="lv-slot"></div>`;
        const row = r;
        r.querySelector(".lv-sym").addEventListener("click", () => open(c.address));
        const copyBtn = r.querySelector(".lv-copy");
        copyBtn.addEventListener("click", () => copy(c.address, copyBtn));
        r.querySelector(".lv-buy").addEventListener("click", () => {
          const slot = row.querySelector(".lv-slot");
          const cur = latest.get(c.address);
          positionForm(slot, c.address, cur?.symbol ?? null, cur?.mcap ?? null, cur?.position ?? null, () => slot.innerHTML = "");
        });
        r.querySelector(".lv-sold").addEventListener("click", () => chrome.runtime.sendMessage({ type: "CLOSE_POSITION", address: c.address }, () => void chrome.runtime.lastError));
      }
      const set = (sel, html2) => {
        const el = r.querySelector(sel);
        if (el.dataset.h !== html2) {
          el.dataset.h = html2;
          el.innerHTML = html2;
        }
        return el;
      };
      const cls = `lv-row ${c.call.kind}`;
      if (r.className !== cls) r.className = cls;
      set(".lv-sym", esc(c.symbol ?? `${c.address.slice(0, 4)}\u2026`));
      set(".lv-price", c.priceUsd === null ? "" : fmtPrice(c.priceUsd)).title = c.priceUsd === null ? "" : `Price now: ${priceTitle(c.priceUsd)}`;
      const capEl = set(".lv-cap", c.mcap === null ? "\u2014" : cap(c.mcap));
      capEl.title = c.changedAt ? `Price last moved ${ago(v.at - c.changedAt)} ago` : "";
      const prev = lastCap.get(c.address);
      if (c.mcap !== null) {
        if (prev !== void 0 && prev !== c.mcap) {
          capEl.classList.add(c.mcap > prev ? "up" : "down");
          setTimeout(() => capEl.classList.remove("up", "down"), 500);
        }
        lastCap.set(c.address, c.mcap);
      }
      set(".lv-move", c.move === null ? "" : `<span class="${c.move >= 0 ? "lv-good" : "lv-bad"}">${signed(c.move)} in ${c.overMin}m</span>`);
      const m = CALL_META[c.call.kind];
      const call2 = set(".lv-call", esc(m.label));
      call2.style.background = m.color;
      call2.style.color = m.text;
      set(".lv-spark", sparkSvg(c.spark));
      set(".lv-pos", posHtml(c));
      set(".lv-why", esc(c.call.reasons.length ? c.call.reasons.join(" ") : c.call.title));
      set(".lv-facts", factsHtml(c, lockTag2));
      set(".lv-buy", c.position ? "\u270E" : "\u{1F4BC} I bought");
      r.querySelector(".lv-sold").style.display = c.position ? "" : "none";
      latest.set(c.address, c);
      if (!r.isConnected) list.appendChild(r);
      if (!busy && list.children[i] !== r) list.insertBefore(r, list.children[i] ?? null);
    });
    for (const gone of rows.values()) gone.remove();
    const alerts = root.querySelector(".lv-alerts");
    const html = (v.alerts.length ? v.alerts.map((a) => {
      const h1 = a.after["60"] ?? a.after["15"];
      const res = typeof h1 === "number" ? ` <span class="${h1 >= 1 ? "lv-good" : "lv-bad"}">\u2192 ${h1 === 0 ? "dead" : signed((h1 - 1) * 100)} after ${typeof a.after["60"] === "number" ? "1h" : "15m"}</span>` : "";
      return `<div><span class="muted">${ago(v.at - a.at)} ago</span> ${esc(CALL_META[a.kind].label)} <b>${esc(a.symbol ?? a.address.slice(0, 4))}</b> at ${cap(a.mcap)}: ${esc(a.title)}${res}</div>`;
    }).join("") : `<div class="muted">No alerts yet.</div>`) + (v.score.length ? `<div class="divider">Were they right so far?</div>${v.score.map(scoreLine).join("")}` : "") + closedLine(v.closed);
    if (alerts.dataset.h !== html) {
      alerts.dataset.h = html;
      alerts.innerHTML = html;
    }
  }
  const latest = /* @__PURE__ */ new Map();
  return {
    sync(visible) {
      if (visible && !port) {
        try {
          port = chrome.runtime.connect({ name: "ck-live" });
        } catch {
          return;
        }
        port.onMessage.addListener((v) => {
          paint(v);
          seen(v);
        });
        port.onDisconnect.addListener(() => {
          void chrome.runtime.lastError;
          port = null;
        });
      } else if (!visible && port) {
        port.disconnect();
        port = null;
      }
    }
  };
}
var LIVE_PANE_HTML = `
  <div class="scan-section">
    <div class="scan-head"><span class="live-dot"></span><span class="t">\u26A1 Your coins, live</span></div>
    <div class="grade-legend">Price is checked <b>every second</b> (every two with this closed, for coins you hold), holders, buyers and the dev's coins about every 5 seconds. Labels say <b>what happened</b>, not what comes next. There are no "buy now" labels: we tested them and they were no better than chance.</div>
    <div class="lv-status">Connecting\u2026</div>
    <div class="lv-alarm"></div>
    <div class="lv-list"></div>
  </div>
  <div class="scan-section">
    <div class="scan-head"><span class="t">\u{1F514} Alerts, and how they turned out</span></div>
    <div class="lv-alerts"></div>
  </div>`;

// content/content.ts
var BASE582 = "[1-9A-HJ-NP-Za-km-z]{32,44}";
var BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
var URL_PATTERNS = [
  new RegExp(`/sol/token/(${BASE582})(?:[/?#]|$)`),
  // gmgn.ai
  new RegExp(`/coin/(${BASE582})(?:[/?#]|$)`)
  // pump.fun
];
var isDextools = () => location.hostname.endsWith("dextools.io");
var solanaPairRoute = () => pairLinksAreSolana(location.hostname, location.pathname);
var pairState = /* @__PURE__ */ new Map();
var PAIR_MAX_ATTEMPTS = 4;
function pairsToResolve(found) {
  const out = [];
  for (const p of found) {
    const e = pairState.get(p);
    if (!e) out.push(p);
    else if (e.state === "failed" && e.attempts < PAIR_MAX_ATTEMPTS) out.push(p);
  }
  return [...new Set(out)];
}
async function resolvePairMints(pairs) {
  const ask = pairsToResolve(pairs);
  const known2 = /* @__PURE__ */ new Map();
  for (const p of pairs) {
    const e = pairState.get(p);
    if (e?.state === "done" && e.mint) known2.set(p, e.mint);
  }
  if (ask.length === 0) return known2;
  for (const p of ask) {
    const prev = pairState.get(p);
    pairState.set(p, { state: "pending", attempts: (prev?.attempts ?? 0) + 1 });
  }
  const res = await new Promise((resolve) => {
    chrome.runtime.sendMessage(
      { type: "RESOLVE_PAIRS", pairAddresses: ask },
      (r) => resolve(r)
    );
  });
  for (const p of ask) {
    const tok = res?.ok ? res.tokens[p] : void 0;
    const attempts = pairState.get(p)?.attempts ?? 1;
    if (tok?.address) {
      pairState.set(p, { state: "done", mint: tok.address, liquidityUsd: tok.liquidityUsd ?? null, attempts });
      known2.set(p, tok.address);
      if (tok.symbol && !symbolHints.has(tok.address)) symbolHints.set(tok.address, tok.symbol.toUpperCase());
    } else {
      pairState.set(p, { state: "failed", attempts });
    }
  }
  return known2;
}
var currentAddress = null;
var lastHref = "";
var view = "none";
function addressFromUrl() {
  for (const re of URL_PATTERNS) {
    const m = location.pathname.match(re);
    if (m) return m[1];
  }
  if (isDextools()) return null;
  const seg = location.pathname.split("/").filter(Boolean).pop() ?? "";
  return BASE58_RE.test(seg) ? seg : null;
}
function pairFromUrl() {
  return matchFirst(PAIR_HREF_RES, location.pathname);
}
function addressFromDom() {
  const link = document.querySelector('a[href*="solscan.io/token/"]');
  const m = link?.href.match(new RegExp(`solscan\\.io/token/(${BASE582})`));
  return m ? m[1] : null;
}
var lastAutoScanned = null;
function detect() {
  if (collapsed) return;
  const urlAddr = addressFromUrl();
  if (urlAddr && urlAddr !== lastAutoScanned) {
    lastAutoScanned = urlAddr;
    view = "token";
    void analyze(urlAddr);
    return;
  }
  const urlPair = solanaPairRoute() ? pairFromUrl() : null;
  if (urlPair && urlPair !== lastAutoScanned) {
    lastAutoScanned = urlPair;
    void resolvePairMints([urlPair]).then((map) => {
      const mint = map.get(urlPair);
      if (!mint || collapsed || pairFromUrl() !== urlPair) return;
      view = "token";
      void analyze(mint);
    });
  }
  if (view === "token") return;
  if (view !== "home") {
    view = "home";
    currentAddress = null;
    renderHome();
  } else if (!scanning) {
    void scanPage();
  }
}
async function requestAnalysis(address, lite = false) {
  let rawGmgn;
  if (!MOCK_MODE && !lite && location.hostname.endsWith("gmgn.ai")) {
    try {
      rawGmgn = await fetchGmgnRaw(address, lite);
    } catch {
      rawGmgn = void 0;
    }
  }
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: "ANALYZE_TOKEN", address, rawGmgn, lite }, (res) => {
      if (chrome.runtime.lastError || !res) resolve({ ok: false, error: "Risk data unavailable." });
      else resolve(res);
    });
  });
}
async function analyze(address, _manual = false) {
  stopLiveFeed();
  view = "token";
  currentAddress = address;
  showLoading(address);
  const res = await requestAnalysis(address, false);
  if (address !== currentAddress) return;
  if (!res.ok) {
    showError(res.error);
    return;
  }
  render(res.analysis, res.risk, res.quality, res.mock);
}
var host = null;
var shadow = null;
var collapsed = false;
var STYLES = `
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
     the reason wraps to two \u2014 the old nowrap rows pushed the whole panel into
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
function ensureHost() {
  if (host && shadow && document.body.contains(host)) return shadow;
  host = document.createElement("div");
  host.id = "crypto-king-overlay";
  shadow = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = STYLES;
  shadow.appendChild(style);
  const wrap = document.createElement("div");
  wrap.className = "wrap";
  shadow.appendChild(wrap);
  document.body.appendChild(host);
  return shadow;
}
function wrapEl() {
  const root = ensureHost();
  return root.querySelector(".wrap");
}
function renderCollapsed() {
  const w = wrapEl();
  w.innerHTML = `
    <div class="fab" title="Open CRYPTO-KING">\u{1F451}
      <span class="fab-badge" hidden>0</span>
    </div>`;
  refreshGemAlerts();
  w.querySelector(".fab")?.addEventListener("click", () => {
    collapsed = false;
    if (currentAddress) {
      view = "token";
      void analyze(currentAddress);
    } else {
      view = "home";
      renderHome();
    }
  });
}
function cardBody() {
  const w = wrapEl();
  w.innerHTML = `
    <div class="card">
      <div class="titlebar">
        <span class="crown">\u{1F451}</span>
        <span class="title">CRYPTO-KING <small>\xB7 gem finder &amp; rug scanner</small></span>
        <button class="icon-btn collapse" title="Collapse">\u2013</button>
      </div>
      <div class="body"></div>
    </div>`;
  w.querySelector(".collapse")?.addEventListener("click", () => {
    collapsed = true;
    renderCollapsed();
  });
  return w.querySelector(".body");
}
function renderHome() {
  if (collapsed) return renderCollapsed();
  const body = cardBody();
  const onThisPage = addressFromUrl() ?? addressFromDom();
  body.innerHTML = `
    <div class="tabs">
      <button class="tab wide" data-tab="million">\u{1F4B0} Millionaire Gems<span class="tab-n" data-n="million"></span></button>
      <button class="tab" data-tab="picks">\u{1F3C6} Picks<span class="tab-n" data-n="picks"></span></button>
      <button class="tab" data-tab="live">\u{1F4E1} Launches</button>
      <button class="tab" data-tab="radar">\u{1F3D4} Radar</button>
      <button class="tab" data-tab="holds">\u26A1 My coins<span class="tab-n" data-n="holds"></span></button>
      <button class="tab" data-tab="scan">\u{1F50D} Scan</button>
    </div>

    <div class="pane" data-pane="picks">
      <div class="scan-head"><span class="live-dot"></span><span class="t">Early picks right now</span></div>
      <div class="grade-legend">Coins that <b>lived through their first 12 hours</b>, passed the background check and are <b>under 3 days old</b>. Younger ones wait under \u201Cnext in line\u201D and move up if they survive. Higher % = better. \u{1F512} Only coins with 80%+ of their liquidity locked or burned are listed. <b>How groups like these did</b> 7 to 30 hours later, dead coins included: 12 hours to 3 days old: 74 checks, 17 higher, 1 doubled, 15 halved. 3 to 7 days and under $250k: 50 checks, 26 higher, 5 doubled, 4 halved. Worth researching, never a buy signal.</div>
      <div class="picks-status">Scanning\u2026</div>
      <div class="picks-box"></div>
    </div>

    <div class="pane" data-pane="million">
      <div class="scan-head"><span class="live-dot"></span><span class="t">Millionaire Gems: early, tiny, liquidity locked</span></div>
      <div class="grade-legend">Every coin here has <b>90%+ of its liquidity locked or burned</b>, is <b>12 hours to 7 days old</b>, under <b>$120k</b>, heavily traded, and passed the full check. Most of the big overnight rises we found came from this group. It is also the group that <b>halves most often</b>, so use small, equal amounts. \u{1F525} = under $60k and traded 1.5\xD7 its own cap or more: most big rises, most crashes. The payout is what the pool could really pay, not the price on the chart. Never a buy signal.</div>
      <div class="million-status">Scanning\u2026</div>
      <div class="million-box"></div>
    </div>

    <div class="pane live-section" data-pane="live">
      <div class="scan-head">
        <span class="live-dot"></span>
        <span class="t">Live Solana launches \u2014 auto-scanning</span>
      </div>
      <div class="grade-legend"><b>Higher = better on every score.</b> Every launch on Solana is recorded and re-measured as it ages; the dead ones drop out. \u{1F512} = liquidity locked, \u{1F513} = it can be pulled, \u2754 = not confirmed. \u23F3 = under 12 hours old: too new to count yet. <b>Why wait?</b> We followed 1,663 launches: of the 39 that looked alive at 5 minutes, none was higher 8 hours later, and $100 spread over them became $11. Coins that did live cost about the same at 12 hours as after their first hour, and 47% were cheapest after 12 hours. \u{1F331} = <b>launch score</b> from what it has shown so far (holders, real buyers, fair spread, dev's record). \u{1F451} = <b>King Grade</b> after the full check (click a coin). Never a buy signal.</div>
      <div class="live-controls">
        <label class="safe-toggle"><input type="checkbox" class="safe-only" /> best only</label>
        <label class="safe-toggle"><input type="checkbox" class="low-cap" /> low caps only</label>
        <label class="safe-toggle"><input type="checkbox" class="fresh-only" /> fresh &lt;1h</label>
        <label class="safe-toggle"><input type="checkbox" class="grad-only" /> graduated</label>
        <button class="sort-toggle" title="Toggle between newest-first and best quality\u2212risk first">Sort: newest</button>
      </div>
      <div class="live-status">Starting live scan\u2026</div>
      <div class="livelist"></div>
    </div>

    <div class="pane" data-pane="holds">
    ${LIVE_PANE_HTML}
    <div class="scan-section gems-section">
      <div class="scan-head"><span class="t">\u{1F331} Gem tracker \u2014 survivors, followed while you hold</span></div>
      <div class="grade-legend">Low-cap coins that <b>lived past 12 hours</b> and pass their checks are added here, then re-checked for you: alerts on milestones and the moment something breaks. Many still fail, so use small, equal sizes.</div>
      <div class="gem-portfolio"></div>
      <div class="gems-box"><div class="scan-empty">Waiting for a young coin that survives and passes\u2026</div></div>
    </div>
    <div class="scan-section">
      <div class="scan-head"><span class="t">\u{1F441} Watching (rug alerts)</span></div>
      <div class="watchlist-box"><div class="scan-empty">Nothing watched \u2014 open a coin and hit "\u{1F441} Watch".</div></div>
    </div>
    </div>

    <div class="pane" data-pane="radar">
    <div class="scan-section radar-section">
      <div class="scan-head">
        <span class="t">\u{1F3D4} Young-gem radar, under $5M</span>
        <button class="rescan radar-run" title="Run a scan tick now">\u21BB Scan now</button>
      </div>
      <div class="grade-legend">Scans <b>continuously</b> (every minute, even with this panel closed): coins gaining real traction, plus every launch that survives its first hours, are screened and the best get the full check. Only coins that <b>pass</b> are shown. % = early conviction (&lt;3 days) or staying power (3+ days) \u2014 higher = better. ~95% of coins still die; this improves odds, never guarantees them.</div>
      <div class="radar-status">Loading radar\u2026</div>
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
      ${onThisPage ? `<div class="home-note">On this page: <a href="#" class="detected">${esc2(short(onThisPage))}</a></div>` : ""}
    </div>

    <div class="scan-section">
      <div class="scan-head">
        <span class="t">Coins linked on this page</span>
        <button class="rescan">\u21BB Rescan</button>
      </div>
      <div class="scan-status"></div>
      <div class="scanlist"></div>
    </div>
    </div>

    <div class="health" title="Is each data source answering? Green = yes."></div>
    <div class="health-note"></div>
    <div class="disclaimer" title="${esc2(DISCLAIMER)}">Most meme coins go to zero. No tool catches every scam. Not financial advice.</div>`;
  body.querySelectorAll(".pane .grade-legend").forEach((box) => {
    const head = box.previousElementSibling;
    if (!head?.classList.contains("scan-head")) return;
    const b = document.createElement("button");
    b.className = "info-btn";
    b.textContent = "\u24D8";
    b.title = "What does this mean?";
    b.setAttribute("aria-expanded", "false");
    b.addEventListener("click", () => b.setAttribute("aria-expanded", String(box.classList.toggle("open"))));
    head.appendChild(b);
  });
  const showTab = (name) => {
    homeTab = name;
    body.querySelectorAll(".tab").forEach((t) => t.classList.toggle("on", t.dataset.tab === name));
    body.querySelectorAll(".pane").forEach((p) => p.classList.toggle("on", p.dataset.pane === name));
    syncLivePane();
  };
  body.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => showTab(t.dataset.tab)));
  showTab(homeTab);
  const input = body.querySelector(".scan-input");
  const go = () => {
    const addr = extractAddress(input?.value ?? "");
    if (addr) void analyze(
      addr,
      /*manual*/
      true
    );
    else if (input) {
      input.style.borderColor = "#e5484d";
      input.placeholder = "Not a valid Solana address";
      input.value = "";
    }
  };
  body.querySelector(".scan-btn")?.addEventListener("click", go);
  input?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") go();
  });
  body.querySelector(".detected")?.addEventListener("click", (e) => {
    e.preventDefault();
    if (onThisPage) void analyze(onThisPage, true);
  });
  body.querySelector(".rescan")?.addEventListener("click", () => {
    pageScan.clear();
    void scanPage();
  });
  const safeToggle = body.querySelector(".safe-only");
  if (safeToggle) {
    safeToggle.checked = liveSafeOnly;
    safeToggle.addEventListener("change", () => {
      liveSafeOnly = safeToggle.checked;
      updateLiveList();
    });
  }
  const lowCapToggle = body.querySelector(".low-cap");
  if (lowCapToggle) {
    lowCapToggle.checked = liveLowCapOnly;
    lowCapToggle.addEventListener("change", () => {
      liveLowCapOnly = lowCapToggle.checked;
      updateLiveList();
    });
  }
  const freshToggle = body.querySelector(".fresh-only");
  if (freshToggle) {
    freshToggle.checked = liveFreshOnly;
    freshToggle.addEventListener("change", () => {
      liveFreshOnly = freshToggle.checked;
      updateLiveList();
    });
  }
  const gradToggle = body.querySelector(".grad-only");
  if (gradToggle) {
    gradToggle.checked = liveGraduatedOnly;
    gradToggle.addEventListener("change", () => {
      liveGraduatedOnly = gradToggle.checked;
      updateLiveList();
    });
  }
  const sortToggle = body.querySelector(".sort-toggle");
  if (sortToggle) {
    sortToggle.textContent = liveSortBest ? "Sort: \u{1F3C6} best" : "Sort: newest";
    sortToggle.addEventListener("click", () => {
      liveSortBest = !liveSortBest;
      sortToggle.textContent = liveSortBest ? "Sort: \u{1F3C6} best" : "Sort: newest";
      updateLiveList();
    });
  }
  updateLiveList();
  refreshWatchlistBox();
  startLiveFeed();
  body.querySelector(".radar-run")?.addEventListener("click", () => refreshRadarBox(true));
  refreshRadarBox(false);
  refreshGemsBox();
  refreshPicksBox();
  refreshHealth();
  startRadarPoll();
  updateScanList();
  void scanPage();
}
var MAX_SCAN = 40;
var pageScan = /* @__PURE__ */ new Map();
var symbolHints = /* @__PURE__ */ new Map();
var scanning = false;
async function collectMints() {
  const set = /* @__PURE__ */ new Set();
  const pairLinks = /* @__PURE__ */ new Map();
  document.querySelectorAll("a[href]").forEach((a) => {
    const href = a.getAttribute("href") ?? "";
    const text = a.textContent ?? "";
    const mint = matchFirst(MINT_HREF_RES, href);
    if (mint) {
      set.add(mint);
      const hint = symbolFromText(text);
      if (hint && !symbolHints.has(mint)) symbolHints.set(mint, hint);
      return;
    }
    if (!solanaPairRoute()) return;
    const pair = matchFirst(PAIR_HREF_RES, href);
    if (pair && !pairLinks.has(pair)) pairLinks.set(pair, symbolFromText(text) ?? "");
  });
  if (pairLinks.size > 0) {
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
function symbolFromText(t) {
  const m = t.trim().match(/\$?([A-Za-z][A-Za-z0-9]{0,14})/);
  return m ? m[1].toUpperCase() : null;
}
async function scanPage() {
  if (scanning || collapsed) return;
  scanning = true;
  let queue;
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
  setScanStatus(`Scanning ${queue.length} coin${queue.length > 1 ? "s" : ""}\u2026`);
  let i = 0;
  const worker = async () => {
    while (i < queue.length) {
      const mint = queue[i++];
      const res = await requestAnalysis(
        mint,
        /*lite*/
        true
      );
      const hint = symbolHints.get(mint) ?? null;
      pageScan.set(
        mint,
        res.ok ? {
          address: mint,
          symbol: res.analysis.identity.symbol ?? hint,
          name: res.analysis.identity.name,
          grade: computeKingGrade(res.analysis, res.risk, res.quality).grade,
          label: computeKingGrade(res.analysis, res.risk, res.quality).label,
          topReason: res.risk.reasons[0]?.text ?? null,
          rugVerdict: assessRugPotential(res.analysis, res.risk).verdict,
          insufficient: res.risk.insufficientData
        } : { address: mint, symbol: hint, name: null, grade: null, topReason: null, rugVerdict: "UNVERIFIED", insufficient: true }
      );
      updateScanList();
    }
  };
  await Promise.all([worker(), worker()]);
  scanning = false;
  updateScanList();
}
function replicaSymbols() {
  const counts = /* @__PURE__ */ new Map();
  for (const r of pageScan.values()) {
    if (!r.symbol) continue;
    const k = r.symbol.trim().toUpperCase();
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return new Set([...counts].filter(([, n]) => n > 1).map(([k]) => k));
}
function pendingPairCount() {
  let n = 0;
  for (const e of pairState.values()) if (e.state === "pending" || e.state === "failed" && e.attempts < PAIR_MAX_ATTEMPTS) n++;
  return n;
}
function emptyScanStatus() {
  const p = pendingPairCount();
  if (p > 0) return `Resolving ${p} pool${p > 1 ? "s" : ""} \u2192 token\u2026`;
  return "No coin links found on this page.";
}
function emptyScanHelp() {
  if (pendingPairCount() > 0) {
    return "Looking up the tokens behind this page\u2019s pools \u2014 brand-new pools can take a minute to be indexed.";
  }
  if (isDextools()) {
    return "DEXTools renders its table dynamically, so links may not be readable here. The \u{1F534} live feed above pulls new Solana launches directly from the API and works on every page \u2014 or paste an address into the scan box.";
  }
  return "No token links detected here yet. Use the scan box above, or open a coin.";
}
function setScanStatus(text) {
  const el = shadow?.querySelector(".scan-status");
  if (el) el.textContent = text;
}
function updateScanList() {
  const list = shadow?.querySelector(".scanlist");
  if (!list) return;
  const replicas = replicaSymbols();
  const rows = [...pageScan.values()].sort((a, b) => {
    if (a.insufficient !== b.insufficient) return a.insufficient ? 1 : -1;
    return (b.grade ?? -1) - (a.grade ?? -1);
  });
  const replicaCount = rows.filter((r) => r.symbol && replicas.has(r.symbol.trim().toUpperCase())).length;
  const avoid = rows.filter(
    (r) => !r.insufficient && (r.grade !== null && r.grade < 40 || r.rugVerdict === "HIGH")
  ).length;
  if (!scanning) {
    const parts = [];
    parts.push(rows.length ? `${rows.length} scanned` : "");
    if (avoid) parts.push(`\u26A0 ${avoid} high-risk`);
    if (replicaCount) parts.push(`\u{1F465} ${replicaCount} possible copycat${replicaCount > 1 ? "s" : ""}`);
    setScanStatus(parts.filter(Boolean).join(" \xB7 ") || emptyScanStatus());
  }
  if (rows.length === 0) {
    list.innerHTML = `<div class="scan-empty">${esc2(emptyScanHelp())}</div>`;
    return;
  }
  list.innerHTML = rows.map((r) => {
    const isReplica = r.symbol && replicas.has(r.symbol.trim().toUpperCase());
    const gc = gradeColors(r.grade);
    const label = r.insufficient || r.grade === null ? "NO DATA" : `${r.grade}% ${r.label ?? gradeLabel(r.grade)}`;
    const bg = r.insufficient ? "#3a3f4c" : gc.color;
    const fg = r.insufficient ? "#e6e8ee" : gc.textColor;
    const sym = r.symbol ?? short(r.address);
    const reason = r.insufficient ? "Not enough data to assess" : isReplica ? "Shares a symbol with another coin here \u2014 possible copycat/rug" : r.topReason ?? "No red flags found \u2014 still speculative, not a buy signal";
    const rugTag = r.rugVerdict === "HIGH" ? '<span class="rug-tag high">\u{1F6A9} RUG RISK</span>' : r.rugVerdict === "POSSIBLE" ? '<span class="rug-tag poss">\u{1F6A9} possible</span>' : "";
    return `
        <div class="scan-item" data-addr="${esc2(r.address)}">
          <span class="mini-badge" style="background:${bg};color:${fg}">${esc2(label)}</span>
          <span class="si-main">
            <span class="si-sym">${esc2(sym)}${rugTag}${isReplica ? '<span class="replica">COPYCAT?</span>' : ""}</span>
            <span class="si-reason">${esc2(reason)}</span>
          </span>
          ${xIconLink(null, r.symbol, r.address)}
          <button class="copy" data-copy="${esc2(r.address)}" title="Copy token address">\u29C9</button>
        </div>`;
  }).join("");
  wireRowHandlers(list);
}
var liveRows = [];
var liveTimer = null;
var livePolling = false;
var liveSafeOnly = true;
var liveLowCapOnly = false;
var liveFreshOnly = false;
var liveGraduatedOnly = false;
var liveSortBest = true;
function startLiveFeed() {
  if (liveTimer) return;
  void pollLiveFeed();
  liveTimer = setInterval(() => void pollLiveFeed(), LIVE_FEED.pollIntervalMs);
}
function stopLiveFeed() {
  if (liveTimer) {
    clearInterval(liveTimer);
    liveTimer = null;
  }
}
async function pollLiveFeed() {
  if (livePolling || view !== "home") return;
  livePolling = true;
  try {
    const res = await new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: "GET_LIVE_FEED" }, (r) => resolve(r));
    });
    if (view !== "home") return;
    if (!res || !res.ok) {
      if (!collapsed) setLiveStatus(res?.ok === false ? res.error : "Live feed unavailable.");
      return;
    }
    liveRows = res.feed;
    if (!collapsed) {
      updateLiveList();
      const passing = liveRows.filter((r) => !r.insufficientData && passesSafeFilter(r)).length;
      const gems = liveRows.filter(isGem).length;
      setLiveStatus(
        `\u{1F534} live \xB7 ${res.launchesSeen.toLocaleString("en-US")} launches seen \xB7 watching ${res.watching.toLocaleString("en-US")} still alive \xB7 \u2705 ${passing} pass right now` + (gems > 0 ? ` \xB7 \u{1F48E} ${gems} gem${gems > 1 ? "s" : ""}` : "")
      );
    }
    refreshGemAlerts();
  } finally {
    livePolling = false;
  }
}
var gemSeen = /* @__PURE__ */ new Set();
function isGem(r) {
  return r.gem;
}
function refreshGemAlerts() {
  const gems = liveRows.filter(isGem);
  if (!collapsed && view === "home") {
    for (const g of gems) gemSeen.add(g.address);
  }
  const fab = shadow?.querySelector(".fab");
  const badge = shadow?.querySelector(".fab-badge");
  if (!fab || !badge) return;
  const unseen = gems.filter((g) => !gemSeen.has(g.address)).length;
  fab.classList.toggle("gem-alert", unseen > 0);
  badge.hidden = unseen === 0;
  badge.textContent = String(unseen);
  fab.title = unseen > 0 ? `CRYPTO-KING: ${unseen} \u{1F48E} candidate${unseen > 1 ? "s" : ""} \u2014 click to review` : "Open CRYPTO-KING";
}
function setLiveStatus(text) {
  const el = shadow?.querySelector(".live-status");
  if (el) el.textContent = text;
}
var RUNNERS_UP_MAX = 15;
var RUNNER_UP_MIN = 25;
var WAITING_MAX = 60;
function passesSafeFilter(r) {
  if (r.liveState === "DEAD" || r.liveState === "DUMPING") return false;
  if (poolNow.get(r.address)?.s !== "locked") return false;
  if (r.unverified) return r.early !== null && r.early.verdict !== "REJECT" && (r.early.score ?? 0) >= EARLY_GEM.promisingScore;
  return r.grade !== null && r.grade >= LIVE_FEED.safeMinGrade && r.rugVerdict !== "HIGH";
}
var hoursLeft = (ageMinutes) => {
  const m = Math.max(1, SETTLE_HOURS * 60 - ageMinutes);
  return m >= 60 ? `${Math.floor(m / 60)}h` : `${Math.round(m)}m`;
};
function rowScore(r) {
  if (r.tooNew && r.early?.verdict !== "REJECT") {
    const value = r.unverified && r.early ? r.early.score : r.grade;
    return { value, kind: "early", label: `\u23F3 ${value ?? "\u2014"}%${r.ageMinutes === null ? " TOO NEW" : ""}`, color: TOO_NEW_META.color, text: TOO_NEW_META.textColor };
  }
  if (r.unverified && r.early) {
    const v = r.early.verdict;
    const m = EARLY_VERDICT_META[v];
    const word2 = v === "STRONG" ? "STRONG" : v === "PROMISING" ? "PROMISING" : v === "REJECT" ? "REJECT" : v === "WEAK" ? "WEAK" : v === "TOO_NEW" ? "AGE UNKNOWN" : "NO DATA";
    const value = v === "REJECT" ? 0 : r.early.score;
    return { value, kind: "early", label: r.early.score === null ? "\u{1F331} \u2014" : `\u{1F331} ${r.early.score}% ${word2}`, color: m.color, text: m.textColor };
  }
  const gc = gradeColors(r.grade);
  const word = r.grade === null ? "" : r.early?.verdict === "PROMISING" && r.grade >= 45 ? "PROMISING" : gradeLabel(r.grade);
  return { value: r.grade, kind: "grade", label: r.grade === null ? "NO DATA" : `\u{1F451} ${r.grade}% ${word}`, color: gc.color, text: gc.textColor };
}
var fewHolders = (r) => r.holderCount !== null && r.holderCount <= 5 && (r.marketCapEur ?? 0) >= 8e3;
function updateLiveList() {
  const list = shadow?.querySelector(".livelist");
  if (!list) return;
  let rows = [...liveRows];
  if (liveLowCapOnly) {
    rows = rows.filter((r) => r.marketCapEur !== null && r.marketCapEur <= LIVE_FEED.lowCapMaxEur || isGem(r));
  }
  if (liveFreshOnly) rows = rows.filter((r) => r.ageMinutes !== null && r.ageMinutes < 60);
  if (liveGraduatedOnly) rows = rows.filter((r) => r.graduated === true);
  if (liveSortBest) {
    rows.sort((a, b) => (rowScore(b).value ?? -1) - (rowScore(a).value ?? -1));
  }
  rows.sort((a, b) => stateRank(a.liveState) - stateRank(b.liveState));
  let runnersUp = [];
  let waiting = [];
  let justOut = [];
  let turnedAway = 0;
  if (liveSafeOnly) {
    const pass = rows.filter((r) => !r.insufficientData && passesSafeFilter(r));
    const ok = new Set(pass);
    runnersUp = rows.filter((r) => !ok.has(r) && !r.tooNew && !r.insufficientData && r.liveState !== "DEAD" && r.liveState !== "DUMPING" && r.rugVerdict !== "HIGH" && (rowScore(r).value ?? 0) >= RUNNER_UP_MIN).sort((a, b) => (rowScore(b).value ?? 0) - (rowScore(a).value ?? 0)).slice(0, Math.max(0, RUNNERS_UP_MAX - pass.length));
    const minute = rows.filter((r) => r.ageMinutes !== null && r.ageMinutes <= 1);
    const fresh = new Set(minute);
    justOut = minute.filter((r) => r.early?.verdict !== "REJECT" && r.liveState !== "DEAD" && r.liveState !== "DUMPING" && r.rugVerdict !== "HIGH" && !fewHolders(r) && !(r.ageMinutes >= 0.5 && (r.holderCount ?? 0) < 5)).sort((a, b) => (b.early?.raw ?? 0) - (a.early?.raw ?? 0)).filter((r, i, all2) => r.symbol === null || all2.findIndex((x) => x.symbol?.toUpperCase() === r.symbol.toUpperCase()) === i);
    turnedAway = minute.length - justOut.length;
    waiting = rows.filter((r) => r.tooNew && !fresh.has(r) && !fewHolders(r) && r.early?.verdict !== "REJECT" && r.liveState !== "DEAD" && r.liveState !== "DUMPING" && r.rugVerdict !== "HIGH").sort((a, b) => (b.early?.raw ?? 0) - (a.early?.raw ?? 0)).slice(0, WAITING_MAX);
    rows = pass;
  }
  if (rows.length + runnersUp.length + waiting.length + justOut.length === 0) {
    list.innerHTML = `<div class="scan-empty">${liveRows.length === 0 ? "Waiting for the first live results\u2026" : 'Nothing worth showing right now \u2014 most launches fail within minutes. New ones are measured every few seconds; untick "best only" to see everything.'}</div>`;
    return;
  }
  const line = liveRows.filter((r) => r.tooNew && r.early?.raw != null && r.early.verdict !== "REJECT" && !fewHolders(r) && r.liveState !== "DEAD" && r.liveState !== "DUMPING").sort((a, b) => (b.early?.raw ?? 0) - (a.early?.raw ?? 0));
  const place = new Map(line.map((r, i) => [r.address, i + 1]));
  const rowHtml = (r) => {
    const sc = rowScore(r);
    const label = sc.label;
    const bg = sc.color;
    const fg = sc.text;
    const sym = r.symbol ?? short(r.address);
    const reason = r.insufficientData ? "Not enough data yet" : sc.kind === "early" ? r.early?.headline ?? "Launch score from first-minute signals \u2014 click for the full scan" : r.topReason ?? r.early?.headline ?? "No risk factors triggered \u2014 still not a buy signal";
    const gem = isGem(r);
    const stateTag = r.liveState === "DEAD" ? '<span class="rug-tag high">\u{1F480} ALREADY RUGGED</span>' : r.liveState === "DUMPING" ? '<span class="rug-tag poss">\u{1F4C9} DUMPING</span>' : "";
    const rugTag = stateTag || (r.rugVerdict === "HIGH" ? '<span class="rug-tag high">\u{1F6A9} RUG RISK</span>' : r.rugVerdict === "POSSIBLE" && !r.unverified ? '<span class="rug-tag poss">\u{1F6A9} possible</span>' : "");
    return `
        <div class="scan-item${gem ? " gem" : ""}" data-addr="${esc2(r.address)}">
          <span class="mini-badge" style="background:${bg};color:${fg}"${r.tooNew && r.ageMinutes !== null ? ` title="Too new to trust: ${esc2(hoursLeft(r.ageMinutes))} until it can count"` : ""}>${esc2(label)}</span>
          <span class="si-main">
            <span class="si-sym">${r.ageMinutes !== null && r.ageMinutes < 2 ? '<span class="new-flash">NEW</span> ' : ""}${gem ? "\u{1F48E} " : ""}${r.tracked ? '<span title="Followed by the gem tracker">\u{1F331}</span> ' : ""}${esc2(sym)}${rugTag}${fewHolders(r) ? ` <span class="rug-tag high" title="A market cap this size with this few holders is made by the owner's own wallets">\u{1F3AD} ${r.holderCount} holders: fake</span>` : ""}${place.has(r.address) ? ` <span class="hold" title="Strongest signs so far among the coins under ${SETTLE_HOURS} hours old: holders, real buyers, fair spread, dev's record. Not a forecast.">\u{1F3C1} #${place.get(r.address)} of ${line.length} new</span>` : ""}
              <span class="age">${esc2(ageShort(r.ageMinutes))}</span>
              ${priceTag(r.address, r.priceUsd)}
              ${r.marketCapEur !== null ? `<span class="mcap">${esc2(eurShort(r.marketCapEur))}</span>` : ""}
              ${r.holderCount !== null ? `<span class="hold" title="Holders">\u{1F465} ${r.holderCount.toLocaleString("en-US")}</span>` : ""}
              ${r.graduated === false && r.curveProgressPct !== null ? `<span class="hold" title="Progress to graduating off the bonding curve">${Math.round(r.curveProgressPct)}% to a pool</span>` : ""}
              ${r.narratives.length > 0 ? `<span class="ntag" title="Narrative tag \u2014 informational only, scammers ride trends too">${esc2(r.narratives.slice(0, 2).join("\xB7"))}</span>` : ""}
              </span>
            <span class="si-reason">${esc2(reason)}</span>
          </span>
          ${xIconLink(r.twitter, r.symbol, r.address)}
          <button class="copy" data-copy="${esc2(r.address)}" title="Copy token address">\u29C9</button>
        </div>`;
  };
  const section = (title, items) => items.length ? `<div class="divider">${title}</div>${items.map(rowHtml).join("")}` : "";
  list.innerHTML = liveSafeOnly ? (rows.length ? section(`\u2705 Lived ${SETTLE_HOURS}+ hours and passing (${rows.length})`, rows) : `<div class="divider">\u2705 Nothing that has lived ${SETTLE_HOURS}+ hours passes right now</div>`) + section("Old enough, but not passing yet", runnersUp) + section(`\u{1F195} Dropped in the last minute (${justOut.length}) \xB7 watch only${turnedAway ? ` \xB7 ${turnedAway} failed or copies hidden` : ""}`, justOut) + section(`\u23F3 Too new to trust, strongest first (${waiting.length}) \xB7 95 in 100 this young lose 80%+ in a day`, waiting) : rows.map(rowHtml).join("");
  wireRowHandlers(list);
}
var radarTimer = null;
function startRadarPoll() {
  if (radarTimer) return;
  radarTimer = setInterval(() => {
    if (view === "home" && !collapsed) {
      refreshPicksBox();
      refreshRadarBox(false);
      refreshGemsBox();
      refreshHealth();
    }
  }, 15e3);
}
var livePane = createLivePane(
  () => view === "home" && !collapsed ? shadow?.querySelector('[data-pane="holds"]') ?? null : null,
  (address) => void analyze(address, true),
  copyToClipboard,
  lockTag,
  (v) => {
    if (!v.live) return;
    const got = Object.fromEntries(v.coins.flatMap((x) => x.priceUsd === null ? [] : [[x.address, { p: x.priceUsd, at: Date.now() }]]));
    takePrices(got, Object.keys(got));
  }
);
function syncLivePane() {
  livePane.sync(!MOCK_MODE && view === "home" && !collapsed && homeTab === "holds" && !document.hidden);
}
document.addEventListener("visibilitychange", syncLivePane);
var homeTab = "picks";
function setTabCount(name, n) {
  const el = shadow?.querySelector(`.tab-n[data-n="${name}"]`);
  if (el) el.textContent = n > 0 ? String(n) : "";
}
var priceNow = /* @__PURE__ */ new Map();
var poolNow = /* @__PURE__ */ new Map();
function lockTag(address) {
  const i = poolIconText(poolNow.get(address));
  return `<span class="lock-ic" data-lock="${esc2(address)}" style="color:${i.color}" title="${esc2(i.title)}">${i.text}</span>`;
}
function takePools(got) {
  for (const [a, v] of Object.entries(got)) poolNow.set(a, v);
  shadow?.querySelectorAll("[data-lock]").forEach((el) => {
    if (!(el.dataset.lock in got)) return;
    const i = poolIconText(poolNow.get(el.dataset.lock));
    el.textContent = i.text;
    el.title = i.title;
    el.style.color = i.color;
  });
}
function priceTag(address, known2 = null, lock = true) {
  if (known2 !== null && known2 > 0 && !priceNow.has(address)) priceNow.set(address, { p: known2, at: 0 });
  const v = priceNow.get(address);
  return `<span class="price" data-price="${esc2(address)}"${v ? ` title="${esc2(priceTitle(v.p))}"` : ""}>${v ? esc2(fmtPrice(v.p)) : "$\u2026"}</span>${lock ? ` ${lockTag(address)}` : ""}`;
}
function takeKnown(got) {
  for (const [a, v] of Object.entries(got)) if (v.at > (priceNow.get(a)?.at ?? -1)) priceNow.set(a, v);
}
function takePrices(got, asked) {
  const was = new Map(asked.map((a) => [a, priceNow.get(a)?.p]));
  for (const [a, v] of Object.entries(got)) priceNow.set(a, v);
  const now2 = Date.now();
  shadow?.querySelectorAll("[data-price]").forEach((el) => {
    const a = el.dataset.price;
    if (!was.has(a)) return;
    const v = priceNow.get(a);
    if (!v) {
      el.textContent = "no price";
      return;
    }
    const old = was.get(a);
    el.textContent = fmtPrice(v.p);
    const stale = now2 - v.at > PRICES.staleMs;
    el.classList.toggle("stale", stale);
    el.title = `${priceTitle(v.p)}${stale ? ` \xB7 ${v.at ? `${Math.round((now2 - v.at) / 1e3)}s old` : "from the last scan"}, no newer price yet` : ""}`;
    if (old !== void 0 && old !== v.p) {
      el.classList.add(v.p > old ? "up" : "down");
      setTimeout(() => el.classList.remove("up", "down"), 600);
    }
  });
}
var askingPrices = false;
var askedAt = /* @__PURE__ */ new Map();
function refreshPrices() {
  if (!shadow || collapsed || document.hidden || askingPrices) return;
  const on = [...shadow.querySelectorAll("[data-price], [data-lock]")].filter((el) => el.offsetParent !== null);
  const every = view === "home" && homeTab === "holds" ? PRICES.droppedEveryMs : PRICES.everyMs * 0.75;
  const due = (a) => Date.now() - Math.max(priceNow.get(a)?.at ?? 0, askedAt.get(a) ?? 0) > every || !poolNow.has(a) && Date.now() - (askedAt.get(a) ?? 0) > PRICES.everyMs;
  const want = [...new Set(on.map((el) => el.dataset.price ?? el.dataset.lock))].filter(due).slice(0, PRICES.maxCoins);
  if (want.length === 0) return;
  askingPrices = true;
  want.forEach((a) => askedAt.set(a, Date.now()));
  chrome.runtime.sendMessage({ type: "GET_PRICES", addresses: want }, (res) => {
    askingPrices = false;
    if (chrome.runtime.lastError || !res?.ok) return;
    takePrices(res.prices, want);
    takePools(res.pools);
  });
}
setInterval(refreshPrices, PRICES.everyMs);
function nightRecordHtml(scores) {
  if (scores.length === 0) return '<div class="night-rec">\u{1F4D3} This list marks itself: each coin is looked up again 8 and 24 hours after it was listed. No results yet.</div>';
  return `<div class="night-rec">\u{1F4D3} <b>How this list has really done</b>${scores.map((s) => `<br>After ${s.hours}h: ${s.checked} checked \xB7 <b>${s.up}</b> up \xB7 ${s.halved} halved \xB7 average <b>${s.average.toFixed(2)}\xD7</b>`).join("")}${scores[0].checked < 30 ? "<br>Too few to judge yet (30+ needed)." : ""}</div>`;
}
function overnightHtml(rows, scores) {
  const head = `<div class="divider">\u{1F319} Steadiest overnight${rows.length ? ` (${rows.length})` : ""}: 7+ days old, $40k+ pool, every lock confirmed, no recycled name. \u{1F60C} <b>Calm</b> ones come first. We tested 270 coins this old over 49 nights: calm ones fell 20% or more about 5% of the time, busier ones about 16%. On average neither grew overnight, so this list is for not losing, not for profit. Nothing here can sell for you while you sleep: set a stop-loss where you trade.</div>${nightRecordHtml(scores)}`;
  if (rows.length === 0) return head + '<div class="scan-empty">None confirmed yet. Three are fully checked each minute.</div>';
  return head + rows.map((r) => {
    const c = r.change24hPct;
    return `<div class="scan-item" data-addr="${esc2(r.address)}">
        <span class="mini-badge" style="background:#26345a;color:#cfdcff">\u{1F319} ${Math.floor(r.ageDays)}d</span>
        <span class="si-main"><span class="si-sym">${esc2(r.symbol ?? short(r.address))} <span class="lh-tier" style="background:#232833;color:#8fe0a6">\u{1F512} all locks</span> ${priceTag(r.address)} <span class="lh-tier" style="background:#232833;color:${r.calm ? "#8fe0a6" : "#c9b56a"}" title="${r.calm ? "Up 7% or less today and little traded" : "Up more than 7% today, or heavily traded"}">${r.calm ? "\u{1F60C} calm" : "\u{1F30A} busy"}</span></span>
          <span class="si-reason">${esc2(eurShort(r.marketCapUsd))} cap \xB7 ${esc2(eurShort(r.liquidityUsd))} pool \xB7 ${r.holders.toLocaleString("en-US")} holders${c === null ? "" : ` \xB7 ${c >= 0 ? "+" : ""}${c.toFixed(0)}% in 24h`}</span></span>
        <button class="copy follow" data-follow="${esc2(r.address)}" title="Follow it live under \u26A1 My coins">\u26A1</button>
        <button class="copy" data-copy="${esc2(r.address)}" title="Copy token address">\u29C9</button>
      </div>`;
  }).join("");
}
var openFolds = /* @__PURE__ */ new Set();
function fold(id, title, inside, show) {
  return show ? `<details class="fold" data-fold="${id}"${openFolds.has(id) ? " open" : ""}><summary>${title}</summary>${inside}</details>` : "";
}
function wireFolds(box) {
  box.querySelectorAll(".fold").forEach(
    (d) => d.addEventListener("toggle", () => {
      if (d.open) openFolds.add(d.dataset.fold);
      else openFolds.delete(d.dataset.fold);
      refreshPrices();
    })
  );
}
function nextHtml(rows) {
  if (rows.length === 0) return "";
  return `<div class="divider">\u23F3 <b>Next in line: 1 to 12 hours</b> (${rows.length}) \xB7 watch only: in our test 0 of 9 rose, 5 halved</div>` + rows.map((r) => {
    const left = Math.max(1, Math.ceil(SETTLE_HOURS - r.ageHours));
    return `<div class="scan-item" data-addr="${esc2(r.address)}">
          <span class="mini-badge" style="background:#2c3340;color:#cfd6e4" title="Can become a pick in about ${left} hours">\u23F3 ${r.ageHours.toFixed(0)}h</span>
          <span class="si-main"><span class="si-sym">${esc2(r.symbol ?? short(r.address))} ${priceTag(r.address)}${r.sameName > 0 ? ' <span class="lh-tier" style="background:#5a4a12;color:#ffeeb0">\u{1F465} recycled name</span>' : ""}</span>
            <span class="si-reason">${esc2([r.marketCapUsd !== null ? `${eurShort(r.marketCapUsd)} cap` : null, r.holders !== null ? `${r.holders.toLocaleString("en-US")} holders` : null, `can become a pick in about ${left}h`].filter(Boolean).join(" \xB7 "))}</span></span>
          <button class="copy follow" data-follow="${esc2(r.address)}" title="Follow it live under \u26A1 My coins">\u26A1</button>
          <button class="copy" data-copy="${esc2(r.address)}" title="Copy token address">\u29C9</button>
        </div>`;
  }).join("");
}
function poolTag(p) {
  const l = p.locks?.pool;
  if (!l || l.shut !== true) return ' <span class="lh-tier lh-long" style="background:#4a1f1f;color:#ffd0d0">\u{1F513} liquidity not confirmed locked</span>';
  const money = l.usd !== null && l.usd > 0 ? ` of ${eurShort(l.usd)}` : "";
  return ` <span class="lh-tier lh-long" style="background:#173a26;color:#9ff0bd" title="Locked or burned: that share of the money in its pools cannot be pulled out. Holders can still sell.">\u{1F512} ${l.pct === null ? "liquidity burned" : `${Math.floor(l.pct)}%${money} liquidity locked`}</span>`;
}
function pickHtml(p, extra = "") {
  const gc = gradeColors(p.score);
  const v = p.verdict;
  const m = v in LONG_HOLD_TIER_META ? LONG_HOLD_TIER_META[v] : EARLY_VERDICT_META[v];
  const age = p.ageHours === null ? null : p.ageHours < 1 ? `${Math.max(1, Math.round(p.ageHours * 60))}m old` : p.ageHours < 48 ? `${Math.round(p.ageHours)}h old` : `${Math.floor(p.ageHours / 24)}d old`;
  const meta = [
    p.marketCapUsd !== null ? eurShort(p.marketCapUsd) : null,
    age,
    belowHigh(p),
    p.multiple !== null ? `${p.multiple >= 10 ? p.multiple.toFixed(0) : p.multiple.toFixed(1)}\xD7 since spotted` : null,
    p.early && timesTo(p.marketCapUsd) !== null ? `$1M would be ${Math.round(timesTo(p.marketCapUsd))}\xD7` : null
  ].filter(Boolean).join(" \xB7 ");
  return `
          <div class="scan-item${p.tier === 1 ? " gem" : ""}" data-addr="${esc2(p.address)}">
            <span class="mini-badge" style="background:${gc.color};color:${gc.textColor}">${p.score === null ? "\u2014" : `${p.score}%`}</span>
            <span class="si-main">
              <span class="si-sym">${p.source === "tracked" ? '<span title="You are tracking this coin">\u{1F4BC}</span> ' : ""}${esc2(p.symbol ?? short(p.address))} ${priceTag(p.address, null, false)}
${m ? `<span class="lh-tier" style="background:${m.color};color:${m.textColor}">${esc2(m.label.replace(/^[^A-Za-z]+/, ""))}</span>` : ""}
                ${p.deepChecked ? "" : '<span class="lh-tier" style="background:#232833;color:#c9b56a" title="Launch score only: click to run the full check">\u{1F331} not fully checked</span>'}${poolTag(p)}${p.locks ? ` <span class="lh-tier lh-long" style="background:#232833;color:${p.locks.open ? "#c9b56a" : "#8fe0a6"}" title="${esc2(p.locks.open ? `Not confirmed: ${p.locks.open}` : "Every rug route checked is shut")}">${p.locks.open ? "\u{1F513}" : "\u2705"} ${p.locks.shut}/${p.locks.total} checks${p.locks.open ? ` \xB7 ${esc2(p.locks.why ?? p.locks.open)}` : ""}</span>` : ""}${p.sameName > 0 ? ` <span class="lh-tier" style="background:#5a4a12;color:#ffeeb0" title="Recycled name. In our test, coins 12+ hours old with one halved more often: 7 of 39, against 8 of 268. Check the address.">\u{1F465} name used by ${p.sameName} other${p.sameName === 1 ? "" : "s"}</span>` : ""}</span>
              <span class="si-reason">${esc2(meta)}${meta && p.headline ? " \xB7 " : ""}${esc2(p.headline ?? "")}</span>${extra}
            </span>
            ${p.source === "tracked" ? "" : `<button class="copy follow" data-follow="${esc2(p.address)}" title="Follow it live under \u26A1 My coins">\u26A1</button>`}
            <button class="copy" data-copy="${esc2(p.address)}" title="Copy token address">\u29C9</button>
          </div>`;
}
var STAKE = 100;
var poolUsd = (p) => p.locks?.pool?.usd ?? p.liquidityUsd ?? 0;
var dollars = (v) => `$${Math.round(v).toLocaleString("en-US")}`;
function payHtml(p) {
  const liq = poolUsd(p);
  if (!(liq > 0)) return "";
  return `<span class="pay" title="Sales are paid out of the pool, which grows slower than the price. Before fees, and less if others sell first.">$${STAKE} would pay out about <b>${dollars(payout(STAKE, liq, 10))}</b> at 10\xD7, <b>${dollars(payout(STAKE, liq, 100))}</b> at 100\xD7</span>`;
}
function renderMillion(res) {
  const box = shadow?.querySelector(".million-box");
  const status = shadow?.querySelector(".million-status");
  if (!box || !status) return;
  const { rows, near, scores } = res.million;
  setTabCount("million", rows.length);
  status.textContent = `\u{1F440} ${res.watching.toLocaleString("en-US")} young coins + ${res.scannedLaunches} launches watched \xB7 \u{1F4B0} ${rows.length} on the list right now`;
  const tag = (p) => `<span class="pay">${p.hot ? "\u{1F525} " : ""}traded ${p.volumeX.toFixed(1)}\xD7 its cap in 24h</span>${payHtml(p)}`;
  const liq = rows[0] ? poolUsd(rows[0]) : 0;
  const need = liq > 0 ? timesForPayout(STAKE, liq, 1e6) : null;
  box.innerHTML = `<div class="divider">\u{1F4CA} Of 50 coins like these, a day later: 6 had doubled, none 5\xD7, 10 halved. $100 in each \u2192 <b>$91</b> on average</div>` + (rows.length ? rows.map((p) => pickHtml(p, tag(p))).join("") : '<div class="scan-empty">No coin meets every rule right now. That is normal: the rules are strict. You get a pop-up the moment one does.</div>') + (need !== null ? `<div class="divider">\u{1F9EE} $${STAKE} \u2192 $1M would need ${dollars(need).slice(1)}\xD7 (${eurShort(need * (rows[0].marketCapUsd ?? 0))} cap). Best of those 50: about 4\xD7</div>` : "") + (near.length ? `<div class="divider">\u{1F50E} <b>One thing missing</b> (${near.length})</div>${near.map(
    (n) => `<div class="scan-item" data-addr="${esc2(n.address)}"><span class="mini-badge" style="background:#2c3340;color:#cfd6e4">${n.ageHours === null ? "?" : n.ageHours < 48 ? `${Math.round(n.ageHours)}h` : `${Math.floor(n.ageHours / 24)}d`}</span>
          <span class="si-main"><span class="si-sym">${esc2(n.symbol ?? short(n.address))} ${priceTag(n.address)}</span><span class="si-reason">${esc2([n.marketCapUsd !== null ? `${eurShort(n.marketCapUsd)} cap` : "", n.lacks].filter(Boolean).join(" \xB7 "))}</span></span>
          <button class="copy" data-copy="${esc2(n.address)}" title="Copy token address">\u29C9</button></div>`
  ).join("")}` : "") + nightRecordHtml(scores);
  wireRowHandlers(box);
  wireFollow(box);
}
function wireFollow(box) {
  box.querySelectorAll(".follow").forEach(
    (btn) => btn.addEventListener("click", () => {
      btn.textContent = "\u2026";
      chrome.runtime.sendMessage({ type: "TRACK_GEM", address: btn.dataset.follow ?? "" }, (r) => {
        const ok = !chrome.runtime.lastError && r?.ok;
        btn.textContent = ok ? "\u2713" : "\u2715";
        btn.title = ok ? "Following: see \u26A1 My coins" : r && !r.ok ? r.error : "Could not follow it. Try again.";
      });
    })
  );
}
function refreshPicksBox() {
  const box = shadow?.querySelector(".picks-box");
  const status = shadow?.querySelector(".picks-status");
  if (!box || !status) return;
  chrome.runtime.sendMessage({ type: "GET_PICKS" }, (res) => {
    if (chrome.runtime.lastError || !box.isConnected) return;
    if (!res || !res.ok) {
      status.textContent = res && !res.ok ? res.error : "Top Picks unavailable.";
      return;
    }
    takeKnown(res.prices);
    renderMillion(res);
    const early = res.picks.filter((p) => p.early);
    const small = res.picks.filter(stillSmall);
    const older = res.picks.filter((p) => !p.early && !stillSmall(p));
    setTabCount("picks", early.length);
    status.textContent = `\u{1F440} ${res.watching.toLocaleString("en-US")} young coins + ${res.scannedLaunches} launches watched \xB7 \u{1F331} ${early.length} early pick${early.length === 1 ? "" : "s"} right now`;
    const h = res.hidden;
    const kept = [
      h.pool ? `${h.pool} not locked` : "",
      h.falling ? `${h.falling} falling or bot-traded` : "",
      h.bots ? `${h.bots} bot-made crowd` : "",
      h.leaving ? `${h.leaving} losing holders` : ""
    ].filter(Boolean);
    box.innerHTML = `<div class="divider">\u{1F512} 80%+ locked only${kept.length ? ` \xB7 hidden: ${kept.join(", ")}` : ""}</div><div class="divider">\u{1F331} <b>Early: 12 hours to 3 days</b> (${early.length}) \xB7 in our test 17 of 74 rose, 15 halved</div>` + (early.length === 0 ? '<div class="scan-empty">None passes right now. Scanning goes on every minute, even with this closed, and you get a pop-up when a strong one passes.</div>' : early.map((p) => pickHtml(p)).join("")) + (small.length ? `<div class="divider">\u{1F48E} <b>Still small: 3 to 7 days</b> (${small.length}) \xB7 in our test 26 of 50 rose, 4 halved</div>${small.map((p) => pickHtml(p)).join("")}` : "") + nextHtml(res.next) + fold("crashed", `\u{1F4C9} Already crashed once (${res.crashed.length}): 65%+ below their high`, `<div class="divider">Kept apart because the early gains are gone. To be fair to them: in our test, 16 of 41 coins this far down were higher later, about as many as the rest.</div>${res.crashed.map((p) => pickHtml(p)).join("")}`, res.crashed.length > 0) + fold("older", `\u{1F570} Older or bigger (${older.length})`, older.map((p) => pickHtml(p)).join(""), older.length > 0) + fold("night", `\u{1F319} Steadiest overnight (${res.overnight.length}): old coins, for not losing rather than growing`, overnightHtml(res.overnight, res.nightScores), true);
    wireFolds(box);
    refreshPrices();
    wireRowHandlers(box);
    wireFollow(box);
  });
}
function refreshHealth() {
  const el = shadow?.querySelector(".health");
  const noteEl = shadow?.querySelector(".health-note");
  if (!el || !noteEl) return;
  chrome.runtime.sendMessage({ type: "GET_HEALTH" }, (res) => {
    if (chrome.runtime.lastError || !el.isConnected || !res?.ok) return;
    const color = { ok: "#46a758", degraded: "#ffb224", down: "#e5484d", idle: "#4a5060" };
    const word = { ok: "working", degraded: "unreliable", down: "not answering", idle: "not used yet" };
    el.innerHTML = '<span class="h-title">Data</span>' + res.sources.map((r) => `<span class="h-item" title="${esc2(r.label)}: ${word[r.status]}${r.note ? ` \u2014 ${esc2(r.note)}` : ""}"><span class="h-dot" style="background:${color[r.status]}"></span>${esc2(r.label)}</span>`).join("");
    const notes = res.sources.filter((r) => r.note && r.status !== "idle").map((r) => r.note);
    noteEl.textContent = notes[0] ?? "";
    noteEl.style.display = notes.length ? "block" : "none";
  });
}
var radarShowRejected = false;
function refreshRadarBox(force) {
  const box = shadow?.querySelector(".radar-box");
  const status = shadow?.querySelector(".radar-status");
  if (!box || !status) return;
  chrome.runtime.sendMessage({ type: force ? "RUN_RADAR" : "GET_RADAR" }, (res) => {
    if (chrome.runtime.lastError || !box.isConnected) return;
    if (!res || !res.ok) {
      status.textContent = res && !res.ok ? res.error : "Radar unavailable.";
      return;
    }
    takeKnown(res.prices);
    const best = res.rows.filter((r) => r.kind === "deep" && r.passed && (r.verdict === "CANDIDATE" || r.verdict === "STRONG")).length;
    const deepPassed = res.rows.filter((r) => r.kind === "deep" && r.passed).length;
    const rejected = res.rows.filter((r) => r.kind === "deep" && !r.passed);
    const ago2 = res.sweptAt ? Math.max(0, Math.round((Date.now() - res.sweptAt) / 1e3)) : null;
    status.innerHTML = `${res.sweeping ? '<span class="live-dot"></span> scanning \xB7 ' : ""}\u{1F440} ${res.watching.toLocaleString("en-US")} young coins watched \xB7 \u2705 ${deepPassed} passed the deep check \xB7 \u{1F3C6} ${best} best` + (ago2 !== null ? ` \xB7 ${ago2 < 90 ? `${ago2}s` : `${Math.round(ago2 / 60)}m`} ago` : " \xB7 first scan running");
    const shown = res.rows.filter((r) => radarShowRejected || r.passed);
    const toggle = rejected.length ? `<button class="rescan radar-rej">${radarShowRejected ? "hide" : "show"} ${rejected.length} rejected</button>` : "";
    if (shown.length === 0) {
      box.innerHTML = `<div class="scan-empty">${res.rows.length === 0 ? "First scan in progress \u2014 young coins (12 hours \u2013 21 days, under $5M) appear here within a few minutes and keep updating every minute." : "Nothing passes right now \u2014 most young coins don\u2019t. Scanning continues every minute."}</div>${toggle}`;
    } else {
      const young = shown.filter((r) => r.ageDays !== null && r.ageDays <= EARLY_MAX_HOURS / 24);
      const rest = shown.filter((r) => !young.includes(r));
      const rowsHtml = (list) => list.map((r) => {
        const meta = [r.ageDays !== null ? r.ageDays < 2 ? `${Math.round(r.ageDays * 24)}h old` : `${Math.floor(r.ageDays)}d old` : null, r.marketCapUsd !== null ? eurShort(r.marketCapUsd) : null].filter(Boolean).join(" \xB7 ");
        let badge;
        let tag;
        if (r.kind === "quick") {
          badge = `<span class="mini-badge" style="background:#2c3340;color:#cfd6e4" title="Passed the quick screen. Gets its score after the full check, best first.">\u23F3</span>`;
          tag = '<span class="lh-tier" style="background:#2c3340;color:#9fb0c8">full check next</span>';
        } else {
          const gc = gradeColors(r.score);
          const v = r.verdict;
          const m = v in LONG_HOLD_TIER_META ? LONG_HOLD_TIER_META[v] : EARLY_VERDICT_META[v];
          badge = `<span class="mini-badge" style="background:${gc.color};color:${gc.textColor}">${r.score === null ? "\u2014" : `${r.score}%`}</span>`;
          tag = m ? `<span class="lh-tier" style="background:${m.color};color:${m.textColor}">${esc2(m.label)}</span>` : "";
        }
        const top = r.kind === "deep" && r.passed && (r.verdict === "CANDIDATE" || r.verdict === "STRONG");
        return `
          <div class="scan-item${top ? " gem" : ""}" data-addr="${esc2(r.address)}">
            ${badge}
            <span class="si-main">
              <span class="si-sym">${esc2(r.symbol ?? short(r.address))} ${priceTag(r.address)}${tag}</span>
              <span class="si-reason">${esc2(r.kind === "quick" ? r.headline ?? meta : `${meta}${meta && r.headline ? " \xB7 " : ""}${r.headline ?? ""}`)}</span>
            </span>
            <button class="copy" data-copy="${esc2(r.address)}" title="Copy token address">\u29C9</button>
          </div>`;
      }).join("");
      box.innerHTML = `<div class="divider">\u{1F331} Early: 12 hours to 3 days old (${young.length})</div>${young.length ? rowsHtml(young) : '<div class="scan-empty">None right now.</div>'}` + fold("radar-older", `\u{1F570} Older than 3 days (${rest.length})`, rowsHtml(rest), rest.length > 0) + toggle;
      wireFolds(box);
    }
    wireRowHandlers(box);
    box.querySelector(".radar-rej")?.addEventListener("click", () => {
      radarShowRejected = !radarShowRejected;
      refreshRadarBox(false);
    });
  });
}
function refreshGemsBox() {
  const box = shadow?.querySelector(".gems-box");
  const pf = shadow?.querySelector(".gem-portfolio");
  if (!box || !pf) return;
  chrome.runtime.sendMessage({ type: "GET_GEMS" }, (res) => {
    if (chrome.runtime.lastError || !box.isConnected) return;
    if (!res || !res.ok) {
      box.innerHTML = `<div class="scan-empty">${esc2(res && !res.ok ? res.error : "Gem tracker unavailable.")}</div>`;
      return;
    }
    takeKnown(res.prices);
    const rows = res.portfolio.filter((p) => p.measured > 0);
    pf.innerHTML = rows.length ? `<div class="pf-line">If you'd put the same amount into <b>every</b> pick at first sight: ${rows.map((p) => {
      const m = p.portfolioMultiple ?? 0;
      return `<span class="pf-chip ${m >= 1 ? "up" : "down"}" title="${p.measured} picks measured \xB7 ${p.alive} still alive \xB7 best ${p.bestSymbol ?? "\u2014"} ${p.bestMultiple?.toFixed(1) ?? "\u2014"}\xD7">${p.horizonDays}d: <b>${m.toFixed(2)}\xD7</b></span>`;
    }).join(" ")}</div>` : "";
    setTabCount("holds", res.gems.filter((g) => g.status === "ACTIVE").length);
    if (res.gems.length === 0) {
      box.innerHTML = `<div class="scan-empty">Nothing yet. Coins that survive 12 hours and pass appear here automatically (keep the browser open). Or open any coin and hit "\u{1F331} Track".</div>`;
      return;
    }
    box.innerHTML = res.gems.slice(0, 25).map((g) => {
      const sm = GEM_STAGE_META[g.status === "DROPPED" ? "DROPPED" : g.stage];
      const mult = g.lastMcap !== null ? g.lastMcap / g.spottedMcap : null;
      const multTxt = mult === null ? "" : `${mult >= 10 ? mult.toFixed(0) : mult.toFixed(1)}\xD7`;
      const ev = g.status === "DROPPED" ? `\u2702 ${g.dropReason ?? "dropped"}` : g.events[0]?.text ?? "";
      return `
          <div class="scan-item${g.status === "ACTIVE" && mult !== null && mult >= 2 ? " gem" : ""}" data-addr="${esc2(g.address)}">
            <span class="mini-badge" style="background:${mult === null ? "#3a3f4c" : mult >= 1 ? "#2e7d4f" : "#8a3a10"};color:#fff">${esc2(multTxt || "\u2014")}</span>
            <span class="si-main">
              <span class="si-sym">${esc2(g.symbol ?? short(g.address))} ${priceTag(g.address)}<span class="lh-tier" style="background:${sm.color};color:${sm.textColor}">${esc2(sm.label)}</span><span class="mcap">${esc2(eurShort(g.spottedMcap))} \u2192 ${esc2(g.lastMcap !== null ? eurShort(g.lastMcap) : "?")}</span></span>
              <span class="si-reason">${esc2(ev)}</span>
            </span>
            <button class="copy" data-copy="${esc2(g.address)}" title="Copy token address">\u29C9</button>
            <button class="copy untrack" data-untrack="${esc2(g.address)}" title="Stop tracking">\u2715</button>
          </div>`;
    }).join("");
    wireRowHandlers(box);
    box.querySelectorAll(".untrack").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        chrome.runtime.sendMessage({ type: "UNTRACK_GEM", address: btn.getAttribute("data-untrack") ?? "" }, () => refreshGemsBox());
      });
    });
  });
}
function renderTwins(el, a) {
  const symbol = a.identity.symbol;
  if (!el || !symbol) return;
  chrome.runtime.sendMessage({ type: "SAME_NAME", address: a.identity.address, symbol }, (r) => {
    if (chrome.runtime.lastError || !el.isConnected || !r?.ok || r.others === 0) return;
    const n = r.others;
    el.innerHTML = `<div class="rug-banner" style="background:#5a4a12;color:#ffeeb0"><b>\u{1F465} ${n} other coin${n === 1 ? "" : "s"} use${n === 1 ? "s" : ""} the name ${esc2(symbol)}</b><span>${r.isBiggest ? "This is the biggest of them, which does not make it the original." : `This is not the biggest: that one is ${esc2(short(r.biggest?.address ?? ""))}${r.biggest?.marketCapUsd ? ` at ${esc2(eurShort(r.biggest.marketCapUsd))}` : ""}.`} Always check the address, not the name.</span></div>`;
  });
}
function locksHtml(a) {
  const locks = checkLocks(a);
  const s = summarizeLocks(locks, a);
  const mark = (v) => v === true ? '<b style="color:#8fe0a6">\u{1F512}</b>' : v === false ? '<b style="color:#ff8f8f">\u2717</b>' : '<b style="color:#c9b56a">?</b>';
  return `<details class="locks"${s.open ? " open" : ""}><summary>${s.open ? "\u{1F513}" : "\u{1F512}"} <b>${s.shut} of ${s.total} locks confirmed</b>${s.open ? "" : ": no known way for its makers to take your money"}</summary>
    <ul>${locks.map((l) => `<li title="${esc2(l.note)}">${mark(l.shut)} <span>${esc2(l.label)}${l.shut === true ? "" : `<i>${esc2(l.note)}</i>`}</span></li>`).join("")}</ul>
    <div class="muted">Locks stop theft. They don't stop holders selling, so a fully locked coin can still go to zero.</div></details>`;
}
function sidePoolHtml(a) {
  const pair = isDextools() ? pairFromUrl() : null;
  const here = pair ? pairState.get(pair)?.liquidityUsd ?? null : null;
  const main = a.market?.liquidityEur ?? null;
  if (here === null || main === null || here >= main * 0.05) return "";
  const usd2 = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
  return `<div class="rug-banner" style="background:#5a4a12;color:#ffeeb0"><b>\u26A0 This page shows a side pool with only ${usd2(here)} in it</b><span>The coin's main pool holds ${usd2(main)}. The chart and price here can be far off. The checks below use the main pool.</span></div>`;
}
function pillarsHtml(pillars, disqualifiers) {
  const dq = disqualifiers.length ? `<h4>\u26D4 Disqualified</h4><ul>${disqualifiers.map((d) => `<li><span class="pts bad">\u2717</span><span>${esc2(d)}</span></li>`).join("")}</ul>` : "";
  return dq + pillars.map((p) => {
    const pct2 = Math.round(p.score / p.max * 100);
    const notes = [
      ...p.good.map((g) => `<li><span class="pts good">\u2713</span><span>${esc2(g)}</span></li>`),
      ...p.bad.map((b) => `<li><span class="pts bad">\u2717</span><span>${esc2(b)}</span></li>`),
      ...p.unknown.map((u) => `<li class="gap">Not verified: ${esc2(u)}</li>`)
    ].join("");
    return `<div class="lh-pillar"><div class="lh-row"><span>${esc2(p.label)}</span><span>${p.score}/${p.max}</span></div>
          <div class="lh-bar"><div style="width:${pct2}%;background:${gradeColors(pct2).color}"></div></div><ul>${notes}</ul></div>`;
  }).join("");
}
function sizeLineHtml(stage, analysis, settings) {
  const s = settings && settings.ok ? settings : null;
  const exit = assessExitReality(analysis.market, analysis.mint);
  const plan = planPosition(s?.bankrollUsd ?? null, s?.riskPct ?? null, stage, exit.maxToleratedUsd);
  return `<div class="size-line">\u{1F9EE} <b>${esc2(plan.headline)}</b>${plan.notes.length ? `<ul>${plan.notes.map((n) => `<li>${esc2(n)}</li>`).join("")}</ul>` : ""}</div>`;
}
function renderLongHold(el, address, analysis) {
  if (!el) return;
  let settings;
  chrome.runtime.sendMessage({ type: "GET_SETTINGS" }, (r) => {
    void chrome.runtime.lastError;
    settings = r;
    const slot = el.querySelector(".size-slot");
    if (slot?.dataset.stage) slot.innerHTML = sizeLineHtml(slot.dataset.stage, analysis, settings);
  });
  const sizeSlot = (stage) => `<div class="size-slot" data-stage="${stage}">${sizeLineHtml(stage, analysis, settings)}</div>`;
  el.innerHTML = '<div class="lh-box muted">\u{1F3D4} Long-hold check: loading price history\u2026</div>';
  chrome.runtime.sendMessage({ type: "GET_LONGHOLD", address }, (res) => {
    if (chrome.runtime.lastError || !el.isConnected || currentAddress !== address) return;
    if (!res || !res.ok) {
      el.innerHTML = `<div class="lh-box muted">\u{1F3D4} Long-hold check unavailable${res && !res.ok ? ` \u2014 ${esc2(res.error)}` : ""}.</div>`;
      return;
    }
    const trackBtn = res.tracked ? '<button class="watch-btn track-btn" disabled>\u{1F331} Tracking \u2713</button>' : '<button class="watch-btn track-btn" title="Follow this coin from now: milestone alerts, and an alert the moment the thesis breaks">\u{1F331} Follow this coin</button>';
    const wireTrack = () => {
      const b = el.querySelector(".track-btn");
      if (!b || res.tracked) return;
      b.addEventListener("click", () => {
        b.disabled = true;
        b.textContent = "\u{1F331} adding\u2026";
        chrome.runtime.sendMessage({ type: "TRACK_GEM", address }, (r2) => {
          b.textContent = r2?.ok ? "\u{1F331} Tracking \u2713" : `\u2715 ${r2 && !r2.ok ? r2.error : "failed"}`;
          if (!r2?.ok) b.disabled = false;
        });
      });
    };
    const e = res.early;
    if (e && e.stage !== "ROOTED") {
      const vm = EARLY_VERDICT_META[e.verdict];
      const sm = GEM_STAGE_META[e.stage];
      const lead2 = e.disqualifiers[0] ?? (e.verdict === "TOO_NEW" ? e.concerns[0] : e.strengths[0]) ?? e.concerns[0] ?? "";
      const age = e.ageHours === null ? "" : e.ageHours < 1 ? `${Math.round(e.ageHours * 60)} min old` : e.ageHours < 48 ? `${e.ageHours.toFixed(1)}h old` : `${Math.floor(e.ageHours / 24)} days old`;
      const curve = e.curveProgressPct !== null && e.curveProgressPct < 100 ? ` \xB7 curve ${e.curveProgressPct.toFixed(0)}%` : "";
      el.innerHTML = `
        <div class="lh-box">
          <div class="lh-head">
            <span class="lh-tier" style="background:${sm.color};color:${sm.textColor}">${esc2(sm.label)}</span>
            <span class="lh-tier" style="background:${vm.color};color:${vm.textColor}">${esc2(vm.label)}</span>
            <span class="lh-score">${e.score === null ? "\u2014" : `${e.score}%`}</span>
            <span class="muted" style="font-size:10.5px">Early conviction \xB7 ${esc2(age)}${esc2(curve)}</span>
          </div>
          <div class="lh-lead">${esc2(lead2)}</div>
          ${sizeSlot(e.verdict === "STRONG" || e.verdict === "PROMISING" ? e.stage === "SEED" ? "launch" : "young" : "reject")}
          <div class="row" style="margin-top:6px">${trackBtn}</div>
          <details><summary>Why \u2014 4 pillars</summary>${pillarsHtml(e.pillars, e.disqualifiers)}
            <div class="disclaimer">There is little evidence this early, and most young coins still die, whatever they score. Tracking re-checks it for you and alerts if the thesis breaks. Size it to lose.</div>
          </details>
        </div>`;
      wireTrack();
      return;
    }
    const r = res.result;
    const tm = LONG_HOLD_TIER_META[r.tier];
    const lead = r.tier === "TOO_EARLY" ? `Only ${r.ageDays !== null ? `${Math.max(0, r.ageDays).toFixed(1)} days` : "hours"} old \u2014 about 80% of launches die within 48h. Check back after day 3.` : r.disqualifiers[0] ?? r.strengths[0] ?? r.concerns[0] ?? "";
    el.innerHTML = `
      <div class="lh-box">
        <div class="lh-head">
          <span class="lh-tier" style="background:${tm.color};color:${tm.textColor}">${esc2(tm.label)}</span>
          <span class="lh-score">${r.score === null ? "\u2014" : `${r.score}%`}</span>
          <span class="muted" style="font-size:10.5px">Staying Power \xB7 ${r.historyDays}d of price history</span>
        </div>
        <div class="lh-lead">${esc2(lead)}</div>
        ${sizeSlot(r.tier === "CANDIDATE" ? "rooted" : r.tier === "WATCH" || r.tier === "LATE" ? "young" : "reject")}
        <div class="row" style="margin-top:6px">${trackBtn}</div>
        <details><summary>Why \u2014 6 pillars</summary>${pillarsHtml(r.pillars, r.disqualifiers)}
          <div class="disclaimer">Built from what separated survivors from the ~95% that die. Even CANDIDATE coins often fail \u2014 size every position to lose it.</div>
        </details>
      </div>`;
    wireTrack();
  });
}
function refreshWatchlistBox() {
  const box = shadow?.querySelector(".watchlist-box");
  if (!box) return;
  chrome.runtime.sendMessage({ type: "GET_WATCHLIST" }, (res) => {
    if (chrome.runtime.lastError || !res?.ok || !box.isConnected) return;
    if (res.watchlist.length === 0) {
      box.innerHTML = `<div class="scan-empty">Nothing watched \u2014 open a coin and hit "\u{1F441} Watch".</div>`;
      return;
    }
    box.innerHTML = res.watchlist.map((w) => {
      const gc = gradeColors(w.last.grade);
      const liqDrift = w.baseline.liquidityEur && w.last.liquidityEur ? Math.round((w.last.liquidityEur / w.baseline.liquidityEur - 1) * 100) : null;
      const drift = liqDrift === null ? "" : ` \xB7 liq ${liqDrift >= 0 ? "+" : ""}${liqDrift}%`;
      return `
          <div class="scan-item" data-addr="${esc2(w.address)}">
            <span class="mini-badge" style="background:${gc.color};color:${gc.textColor}">${w.last.grade === null ? "\u2014" : `${w.last.grade}%`}</span>
            <span class="si-main">
              <span class="si-sym">${esc2(w.symbol ?? short(w.address))}</span>
              <span class="si-reason">${w.alerted.length > 0 ? `\u{1F6A8} ${w.alerted.length} alert${w.alerted.length > 1 ? "s" : ""} fired` : "no rug conditions detected"}${esc2(drift)}</span>
            </span>
            <button class="copy unwatch" data-unwatch="${esc2(w.address)}" title="Stop watching">\u2715</button>
          </div>`;
    }).join("");
    box.querySelectorAll(".scan-item").forEach((el) => {
      el.addEventListener("click", () => {
        const addr = el.getAttribute("data-addr");
        if (addr) void analyze(addr, true);
      });
    });
    box.querySelectorAll(".unwatch").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        chrome.runtime.sendMessage(
          { type: "UNWATCH_TOKEN", address: btn.getAttribute("data-unwatch") ?? "" },
          () => refreshWatchlistBox()
        );
      });
    });
  });
}
function xIconLink(twitter, symbol, address) {
  if (twitter) {
    const url = twitter.startsWith("http") ? twitter : `https://x.com/${twitter.replace(/^@/, "")}`;
    return `<a class="x-icon has" href="${esc2(url)}" target="_blank" rel="noreferrer" title="Open this coin's X account">\u{1D54F}</a>`;
  }
  return `<a class="x-icon" href="${esc2(xSearchUrl(xMonitorQuery(symbol, address), true))}" target="_blank" rel="noreferrer" title="No linked X \u2014 click to search live chatter on X">\u{1D54F}?</a>`;
}
function stateRank(s) {
  return s === "DEAD" ? 3 : s === "DUMPING" ? 2 : s === "UNKNOWN" ? 1 : 0;
}
function eurShort(v) {
  if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(0)}k`;
  return `$${v.toFixed(0)}`;
}
function wireRowHandlers(list) {
  list.querySelectorAll(".scan-item").forEach((el) => {
    el.addEventListener("click", () => {
      const addr = el.getAttribute("data-addr");
      if (addr) void analyze(addr, true);
    });
  });
  list.querySelectorAll(".copy").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (btn.dataset.copy === void 0) return;
      copyToClipboard(btn.getAttribute("data-copy") ?? "", btn);
    });
  });
  list.querySelectorAll(".x-icon").forEach((a) => {
    a.addEventListener("click", (e) => e.stopPropagation());
  });
}
function copyToClipboard(text, btn) {
  if (!text) return;
  const label = btn.dataset.label ??= btn.textContent ?? "\u29C9";
  const show = (mark, ok) => {
    btn.textContent = mark;
    btn.classList.toggle("copied", ok);
    setTimeout(() => {
      btn.textContent = label;
      btn.classList.remove("copied");
    }, 1200);
  };
  void navigator.clipboard.writeText(text).then(() => show("\u2713", true), () => show("\u2715", false));
}
function ageShort(m) {
  if (m === null) return "";
  if (m < 60) return `${Math.round(m)}m`;
  if (m < 1440) return `${(m / 60).toFixed(1)}h`;
  return `${(m / 1440).toFixed(0)}d`;
}
var inlineResults = /* @__PURE__ */ new Map();
var badgeEls = /* @__PURE__ */ new Map();
var badgedLinks = /* @__PURE__ */ new WeakSet();
var inlineQueue = [];
var inlineWorkers = 0;
var resolvingPairs = false;
function sweepInlineBadges() {
  if (!INLINE_BADGES.enabled || inlineResults.size >= INLINE_BADGES.maxPerPage) return;
  const pendingPairs = [];
  document.querySelectorAll("a[href]").forEach((a) => {
    if (badgedLinks.has(a)) return;
    const href = a.getAttribute("href") ?? "";
    const mint = matchFirst(MINT_HREF_RES, href);
    if (mint) {
      badgedLinks.add(a);
      attachBadge(a, mint);
      queueInlineScan(mint);
      return;
    }
    if (!solanaPairRoute()) return;
    const pair = matchFirst(PAIR_HREF_RES, href);
    if (!pair) return;
    const entry = pairState.get(pair);
    if (entry?.state === "done" && entry.mint) {
      badgedLinks.add(a);
      attachBadge(a, entry.mint);
      queueInlineScan(entry.mint);
    } else if (!entry || entry.state === "failed" && entry.attempts < PAIR_MAX_ATTEMPTS) {
      pendingPairs.push({ a, pair });
    }
  });
  if (pendingPairs.length > 0 && !resolvingPairs) {
    resolvingPairs = true;
    void resolvePairMints(pendingPairs.map((p) => p.pair)).then((map) => {
      for (const { a, pair } of pendingPairs) {
        const mintAddr = map.get(pair);
        if (!mintAddr || !a.isConnected || badgedLinks.has(a)) continue;
        badgedLinks.add(a);
        attachBadge(a, mintAddr);
        queueInlineScan(mintAddr);
      }
    }).finally(() => {
      resolvingPairs = false;
    });
  }
}
function attachBadge(anchor, mint) {
  const chip = document.createElement("span");
  chip.setAttribute("data-ck-badge", mint);
  chip.style.cssText = "all:initial;display:inline-flex;align-items:center;gap:3px;margin-left:6px;padding:1px 7px;border-radius:999px;font:700 10px/1.7 system-ui,sans-serif;letter-spacing:.02em;cursor:pointer;vertical-align:middle;white-space:nowrap;background:#3a3f4c;color:#e6e8ee;";
  chip.textContent = "\u{1F451} \u2026";
  chip.title = "CRYPTO-KING: scanning\u2026";
  chip.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    collapsed = false;
    void analyze(mint, true);
  });
  anchor.appendChild(chip);
  let set = badgeEls.get(mint);
  if (!set) {
    set = /* @__PURE__ */ new Set();
    badgeEls.set(mint, set);
  }
  set.add(chip);
  paintBadges(mint);
}
function queueInlineScan(mint) {
  if (inlineResults.has(mint)) return;
  inlineResults.set(mint, "pending");
  inlineQueue.push(mint);
  pumpInlineQueue();
}
function pumpInlineQueue() {
  while (inlineWorkers < INLINE_BADGES.scanConcurrency && inlineQueue.length > 0) {
    const mint = inlineQueue.shift();
    if (!mint) break;
    inlineWorkers++;
    void requestAnalysis(
      mint,
      /*lite*/
      true
    ).then((res) => {
      inlineResults.set(
        mint,
        res.ok ? {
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
          early: launchScore(res.analysis, res.risk)
        } : { score: 0, signal: "NEUTRAL", topReason: null, quality: null, grade: null, tooNew: null, pool: "unsure", rugVerdict: "UNVERIFIED", insufficient: true, unverified: true, early: null }
      );
      paintBadges(mint);
    }).finally(() => {
      inlineWorkers--;
      pumpInlineQueue();
    });
  }
}
function paintBadges(mint) {
  const result = inlineResults.get(mint);
  const els = badgeEls.get(mint);
  if (!result || result === "pending" || !els) return;
  const rugFlag = result.rugVerdict === "HIGH" ? "\u{1F6A9}" : "";
  const useEarly = result.unverified && result.early !== null && !result.insufficient;
  const em = useEarly ? EARLY_VERDICT_META[result.early.verdict] : null;
  const gc = gradeColors(result.grade);
  const wait = result.tooNew && result.early?.verdict !== "REJECT" ? result.tooNew : null;
  const label = result.insufficient ? "\u{1F451} ?" : wait ? `${rugFlag}\u23F3 ${(useEarly ? result.early.score : result.grade) ?? "?"}%` : useEarly ? `${rugFlag}\u{1F331} ${result.early.verdict === "REJECT" ? "\u2717" : `${result.early.score ?? "?"}%`}` : `${rugFlag}\u{1F451} ${result.grade}%`;
  const bg = result.insufficient ? "#3a3f4c" : wait ? TOO_NEW_META.color : em ? em.color : gc.color;
  const fg = result.insufficient ? "#e6e8ee" : wait ? TOO_NEW_META.textColor : em ? em.textColor : gc.textColor;
  const tip = result.insufficient ? "CRYPTO-KING: not enough data \u2014 click for details" : wait ? `CRYPTO-KING \u23F3 TOO NEW: ${wait.headline}` : useEarly ? `CRYPTO-KING \u{1F331} launch score ${result.early.score ?? "?"}% (${EARLY_VERDICT_META[result.early.verdict].label}) \u2014 ${result.early.headline ?? "first-minute signals"}. Holders/LP not fully verified yet \u2014 click for the full audit.` : `CRYPTO-KING: ${result.rugVerdict === "HIGH" ? "\u{1F6A9} RUG POTENTIAL HIGH \xB7 " : result.rugVerdict === "POSSIBLE" ? "\u{1F6A9} rug possible \xB7 " : ""}King Grade ${result.grade}% (${gradeLabel(result.grade)}) \xB7 safety ${100 - result.score}/100${result.quality !== null ? ` \xB7 quality ${result.quality}/100` : ""}${result.unverified ? " \u2014 holders/LP not verified yet, grade capped" : ""}${result.topReason ? ` \u2014 top risk: ${result.topReason}` : ""} \xB7 click for full breakdown`;
  const lock = result.pool === "locked" ? " \u{1F512}" : result.pool === "open" ? " \u{1F513}" : "";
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
function launchScore(a, risk) {
  const e = assessEarlyGem(a, risk, { history: a.seen ?? [] });
  return { score: e.score, verdict: e.verdict, headline: e.disqualifiers[0] ?? e.strengths[0] ?? e.concerns[0] ?? null };
}
function extractAddress(raw) {
  const s = raw.trim();
  if (BASE58_RE.test(s)) return s;
  const patterns = [/\/sol\/token\/(\S+)/, /\/coin\/(\S+)/, /solscan\.io\/token\/(\S+)/, new RegExp(`(${BASE582})`)];
  for (const re of patterns) {
    const m = s.match(re);
    if (m && BASE58_RE.test(m[1])) return m[1];
  }
  return null;
}
function showLoading(address) {
  if (collapsed) return;
  const body = cardBody();
  body.innerHTML = `<div><span class="spin"></span> <span class="muted">Scanning ${esc2(short(address))}\u2026</span></div>`;
}
function showError(message) {
  if (collapsed) return;
  const body = cardBody();
  body.innerHTML = `
    <div class="head">
      <span class="badge" style="background:#3a3f4c;color:#e6e8ee">NO DATA</span>
      <span class="sym">${esc2(message)}</span>
    </div>
    <button class="back-btn">\u2190 Scan another token</button>`;
  body.querySelector(".back-btn")?.addEventListener("click", backToHome);
}
function render(analysis, risk, quality, mock) {
  if (collapsed) return;
  if (risk.insufficientData) {
    showError("Not enough data to assess this token.");
    return;
  }
  const body = cardBody();
  const kg = computeKingGrade(analysis, risk, quality);
  const gc = kg.tooNew ? TOO_NEW_META : gradeColors(kg.grade);
  const topReason = kg.tooNew?.headline ?? risk.reasons[0]?.text ?? "No single risk factor triggered. That is not proof of safety.";
  const sym = analysis.identity.symbol ?? short(analysis.identity.address);
  const rug = assessRugPotential(analysis, risk);
  const rm = RUG_VERDICT_META[rug.verdict];
  const rugDetail = rug.verdict === "LOW" ? "" : esc2(rug.vectors[0] ?? (rug.unverified.length ? `Unverified: ${rug.unverified.join(", ")}.` : ""));
  const live = assessLiveState(analysis.market);
  const lm = LIVE_STATE_META[live.state];
  const rugBanner = live.state === "DEAD" || live.state === "DUMPING" ? `<div class="rug-banner" style="background:${lm.color};color:${lm.textColor}">
           <b>${esc2(lm.label)}</b>
           ${live.reasons.slice(0, 2).map((x) => `<span>${esc2(x)}</span>`).join("")}
           <span>Do not enter \u2014 this is not an early opportunity.</span>
         </div>` : kg.tooNew && rug.verdict !== "HIGH" ? `<div class="rug-banner" style="background:${TOO_NEW_META.color};color:${TOO_NEW_META.textColor}">
           <b>\u23F3 TOO NEW TO TRUST: do not read this as safe</b><span>Clean contract checks only mean nobody can block your sale or mint more coins. They don't stop the holders selling all at once, which is how most new coins die.</span>
         </div>` : `<div class="rug-banner" style="background:${rm.color};color:${rm.textColor}">
           <b>${esc2(rm.label)}</b>${rugDetail ? `<span>${rugDetail}</span>` : ""}
           ${rug.vectors.length > 1 ? `<span>+${rug.vectors.length - 1} more vector${rug.vectors.length > 2 ? "s" : ""} \u2014 see Details</span>` : ""}
         </div>`;
  const subLine = quality.insufficientData ? "" : `<div class="quality-line">Safety <b>${Math.round(kg.parts.safety)}/100</b> \xB7 Quality <b>${quality.qualityScore}/100</b> \xB7 Audit coverage <b>${Math.round(kg.parts.coveragePct)}%</b></div>`;
  body.innerHTML = `
    <div class="head">
      <span class="badge" style="background:${gc.color};color:${gc.textColor}">${esc2(kg.label)}</span>
      <span class="score">${kg.grade === null ? "\u2014" : `${kg.grade}%`}</span>
      <span class="sym" title="${esc2(analysis.identity.address)}">${esc2(sym)}</span>
      ${priceTag(analysis.identity.address, analysis.market?.priceEur ?? null)}
      ${mock ? '<span class="mock">MOCK</span>' : ""}
      <button class="copy" data-copy="${esc2(analysis.identity.address)}" title="Copy token address">\u29C9</button>
    </div>
    ${rugBanner}
    ${sidePoolHtml(analysis)}
    <div class="twins"></div>
    ${locksHtml(analysis)}
    <div class="top-reason">${esc2(topReason)}</div>
    ${subLine}
    <div class="row">
      <button class="details-btn">Details \u25BE</button>
      <span class="muted" style="font-size:11px">${esc2(kg.tooNew ? `Under ${SETTLE_HOURS} hours old: no alarm is fast enough here. When coins this new dumped, 7 in 10 had lost half by the first price that showed it.` : gradeBlurb(kg.grade))}</span>
    </div>
    <div class="x-monitor"></div>
    <div class="longhold"></div>
    <div class="panel" hidden></div>
    <div class="row" style="margin-top:10px">
      <button class="back-btn">\u2190 Scan another token</button>
      <button class="watch-btn" title="For coins you ALREADY hold: re-scans every few minutes and alerts you if rug conditions develop (LP change, liquidity drop, dev selling, grade collapse)">\u{1F441} Watch</button>
      <button class="watch-btn bought-btn" title="Enter what you paid and get exit, profit and dip alerts based on your own entry. Nothing is read from your wallet.">\u{1F4BC} I bought this</button>
    </div>
    <div class="bought-slot"></div>`;
  body.querySelector(".back-btn")?.addEventListener("click", backToHome);
  const copyBtn = body.querySelector(".copy");
  copyBtn?.addEventListener("click", () => copyToClipboard(analysis.identity.address, copyBtn));
  renderTwins(body.querySelector(".twins"), analysis);
  renderXMonitor(body.querySelector(".x-monitor"), analysis);
  renderLongHold(body.querySelector(".longhold"), analysis.identity.address, analysis);
  const watchBtn = body.querySelector(".watch-btn:not(.bought-btn)");
  watchBtn?.addEventListener("click", () => {
    watchBtn.disabled = true;
    watchBtn.textContent = "\u{1F441} setting up\u2026";
    chrome.runtime.sendMessage(
      { type: "WATCH_TOKEN", address: analysis.identity.address, symbol: analysis.identity.symbol },
      (res) => {
        if (chrome.runtime.lastError || !res?.ok) {
          watchBtn.textContent = `\u2715 ${res && !res.ok ? res.error : "failed"}`;
          watchBtn.disabled = false;
          return;
        }
        watchBtn.textContent = "\u2713 watching \u2014 you will be alerted";
      }
    );
  });
  const boughtBtn = body.querySelector(".bought-btn");
  const boughtSlot = body.querySelector(".bought-slot");
  boughtBtn?.addEventListener("click", () => {
    if (!boughtSlot) return;
    positionForm(boughtSlot, analysis.identity.address, analysis.identity.symbol, analysis.market?.marketCapEur ?? null, null, (saved) => {
      boughtSlot.innerHTML = saved ? '<div class="quality-line">\u2713 Saved. Follow it live under \u26A1 My coins.</div>' : "";
    });
  });
  const panel = body.querySelector(".panel");
  const btn = body.querySelector(".details-btn");
  btn?.addEventListener("click", () => {
    if (!panel) return;
    const open = !panel.hidden;
    panel.hidden = open;
    if (btn) btn.textContent = open ? "Details \u25BE" : "Details \u25B4";
    if (!open && panel.childElementCount === 0) fillPanel(panel, analysis, risk, quality);
  });
}
function backToHome() {
  currentAddress = null;
  view = "home";
  renderHome();
}
function renderXMonitor(box, analysis) {
  if (!box) return;
  const sym = analysis.identity.symbol;
  const addr = analysis.identity.address;
  const query = xMonitorQuery(sym, addr);
  const handle = analysis.socials?.twitter ?? null;
  const handleUrl = handle ? handle.startsWith("http") ? handle : `https://x.com/${handle.replace(/^@/, "")}` : null;
  box.innerHTML = `
    <h4 style="font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#9aa1af;margin:10px 0 4px">\u{1D54F} Monitor</h4>
    <div class="x-row">
      <a class="x-link" href="${esc2(xSearchUrl(query, true))}" target="_blank" rel="noreferrer">\u{1F50D} Watch ${esc2(query)} live on X \u2197</a>
      ${handleUrl ? `<a class="x-link" href="${esc2(handleUrl)}" target="_blank" rel="noreferrer">Token's X \u2197</a>` : '<span class="x-warn">no X account linked</span>'}
    </div>
    <div class="x-buzz muted" style="font-size:11px;margin-top:4px">checking recent X activity\u2026</div>`;
  const buzzEl = box.querySelector(".x-buzz");
  chrome.runtime.sendMessage({ type: "CHECK_X", symbol: sym, address: addr }, (res) => {
    if (!buzzEl) return;
    if (!res || !res.ok) {
      buzzEl.textContent = "";
      return;
    }
    if (!res.hasToken) {
      buzzEl.innerHTML = `<span class="muted">Automated buzz needs an X API token (Settings) \u2014 use the live search above meanwhile.</span>`;
      return;
    }
    if (!res.buzz) {
      buzzEl.innerHTML = `<span class="muted">X buzz unavailable (rate-limited or no recent posts).</span>`;
      return;
    }
    const n = res.buzz.notableAuthors;
    buzzEl.innerHTML = `<b>${res.buzz.tweetCount}+</b> recent posts` + (n.length ? ` \xB7 notable: ${esc2(n.slice(0, 3).join(", "))}` : "") + ` <span class="muted">(hype \u2260 value \u2014 bots fake this)</span>`;
  });
}
function fillPanel(panel, analysis, risk, quality) {
  const addr = analysis.identity.address;
  const reasons = risk.reasons.slice(0, 6).map((r) => `<li><span class="pts bad">+${r.points}</span><span>${esc2(r.text)}</span></li>`).join("");
  const mitigations = risk.mitigations.map((m) => `<li><span class="pts good">${m.points}</span><span>${esc2(m.text)}</span></li>`).join("");
  const qualityItems = quality.reasons.slice(0, 6).map((q) => `<li><span class="pts good">+${q.points}</span><span>${esc2(q.text)}</span></li>`).join("");
  const rug = assessRugPotential(analysis, risk);
  const rugItems = rug.vectors.map((v) => `<li><span class="pts bad">\u{1F6A9}</span><span>${esc2(v)}</span></li>`).join("") + rug.unverified.map((u) => `<li class="gap">Not verified: ${esc2(u)}</li>`).join("");
  const xr = assessExitReality(analysis.market, analysis.mint);
  const exitSection = `<h4>Can you actually get out?</h4><ul>
      <li><span class="pts ${xr.maxGentleUsd !== null && xr.maxGentleUsd < 50 ? "bad" : "good"}">\u21A9</span><span>${esc2(xr.note)}</span></li>
      ${xr.transferFeePct ? `<li><span class="pts bad">+${xr.transferFeePct.toFixed(1)}%</span><span>Token-2022 transfer fee charged on the way out too.</span></li>` : ""}
      ${sellQuoteLine(analysis)}
    </ul>`;
  const rugSection = rugItems ? `<h4>Rug-pull vectors</h4><ul>${rugItems}</ul>` : `<h4>Rug-pull vectors</h4><ul><li><span class="pts good">\u2713</span><span>None found on verified data \u2014 market risk still applies.</span></li></ul>`;
  const verdict = gemBackgroundCheck(analysis, risk, quality);
  const kg = computeKingGrade(analysis, risk, quality);
  const capItems = kg.caps.map((c) => `<li><span class="pts bad">\u25BC</span><span>${esc2(c)}</span></li>`).join("");
  const gemSection = (verdict.gem ? `<h4>\u{1F48E} Background check</h4><ul><li><span class="pts good">\u2713</span><span>PASSED \u2014 mint &amp; freeze authority revoked, no Token-2022 traps, graduated, LP secured, no whale or dev bag, creator screened, not dumping. Still speculative; research it yourself.</span></li></ul>` : `<h4>\u{1F48E} Background check \u2014 not passed</h4><ul>${verdict.blockers.map((b) => `<li><span class="pts bad">\u2717</span><span>${esc2(b)}</span></li>`).join("")}</ul>`) + (capItems ? `<h4>Why the grade is capped</h4><ul>${capItems}</ul>` : "");
  const gaps = risk.dataGaps.slice(0, 5).map((g) => `<li class="gap">${esc2(g)}</li>`).join("");
  panel.innerHTML = `
    ${rugSection}
    ${exitSection}
    ${reasons ? `<h4>Red flags (each one lowers the grade)</h4><ul>${reasons}</ul>` : '<h4>Red flags</h4><ul><li class="gap">None triggered on the data we could check.</li></ul>'}
    ${gemSection}
    ${mitigations ? `<h4>Mitigating signals</h4><ul>${mitigations}</ul>` : ""}
    ${qualityItems ? `<h4>Quality signals (not a profit prediction)</h4><ul>${qualityItems}</ul>` : ""}
    ${gaps ? `<h4>Not checked (data unavailable)</h4><ul>${gaps}</ul>` : ""}
    <div class="links">
      <a href="https://solscan.io/token/${addr}" target="_blank" rel="noreferrer">Solscan \u2197</a>
      <a href="https://rugcheck.xyz/tokens/${addr}" target="_blank" rel="noreferrer">RugCheck \u2197</a>
    </div>
    <div class="disclaimer">${esc2(DISCLAIMER)}</div>`;
}
function sellQuoteLine(a) {
  const sim = a.market?.sellSimulation;
  if (!sim) {
    return '<li class="gap">No live sell quote yet \u2014 sellability not confirmed.</li>';
  }
  if (!sim.ok) {
    return '<li><span class="pts bad">\u2717</span><span>A simulated SELL FAILS \u2014 honeypot behaviour. Do not buy.</span></li>';
  }
  if (sim.slippagePct === null) {
    return '<li><span class="pts good">\u2713</span><span>A sell route exists (not a honeypot on current checks).</span></li>';
  }
  const bad = sim.slippagePct > 10;
  return `<li><span class="pts ${bad ? "bad" : "good"}">${bad ? "\u26A0" : "\u2713"}</span><span>Live sell check: selling costs ~${sim.slippagePct.toFixed(1)}% in slippage right now (sized at ~$${EXIT_REALITY.referencePositionUsd}).</span></li>`;
}
function short(addr) {
  return `${addr.slice(0, 4)}\u2026${addr.slice(-4)}`;
}
function esc2(s) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
function tick() {
  if (location.href !== lastHref) {
    lastHref = location.href;
    currentAddress = null;
    view = "none";
    lastAutoScanned = null;
    pageScan.clear();
    symbolHints.clear();
    inlineResults.clear();
    badgeEls.clear();
    inlineQueue = [];
    for (const [pair, e] of pairState) if (e.state !== "done") pairState.delete(pair);
    if (!collapsed) detect();
  } else if (!collapsed) {
    detect();
  }
  syncLivePane();
  sweepInlineBadges();
}
function boot() {
  detect();
  setInterval(tick, 1500);
}
if (document.body) boot();
else document.addEventListener("DOMContentLoaded", boot);
