// config.ts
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

// lib/youth.ts
var SETTLE_HOURS = 12;
var TOO_NEW_META = { label: "\u23F3 TOO NEW", color: "#6b2a2a", textColor: "#ffd9d9" };
function youth(ageMinutes) {
  if (ageMinutes === null || ageMinutes >= SETTLE_HOURS * 60) return null;
  const age2 = ageMinutes < 60 ? `${Math.max(1, Math.round(ageMinutes))} min old` : `${(ageMinutes / 60).toFixed(1)}h old`;
  return ageMinutes < 180 ? { ceiling: 15, headline: `Only ${age2}. We followed 206 coins this young for a day: 95% lost over 80% and none went up.` } : { ceiling: 35, headline: `Only ${age2}. Of the 8 coins this age we followed for a day, 4 lost half or more and 2 lost over 80%. Wait until it is ${SETTLE_HOURS} hours old.` };
}
var settled = (ageHours) => ageHours !== null && ageHours >= SETTLE_HOURS;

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
  const span2 = x.history.length ? (x.now ?? Date.now()) - x.history[0].at : 0;
  const trend = span2 >= t.minTrendMinutes * 6e4;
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
    const over = fmtAge(span2 / 36e5);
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
function checkLocks(a, t = LOCK_LIMITS, now = Date.now()) {
  const m = a.mint;
  const h = a.holders;
  const lp = a.market?.lpStatus ?? "unknown";
  const onCurve = a.launch?.bondingCurveComplete === false;
  const age2 = a.identity.ageMinutes;
  const lpPct = a.market?.lpLockedPct ?? null;
  const ends = a.market?.lpUnlockAt ?? null;
  const daysLeft = ends === null ? null : (ends - now) / 864e5;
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
    { label: `Has lived ${SETTLE_HOURS}+ hours`, shut: age2 === null ? null : settled(age2 / 60), note: "Nearly all coins younger than this die.", bad: `under ${SETTLE_HOURS} hours old` }
  ];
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

// popup/popup.ts
var BASE58 = "[1-9A-HJ-NP-Za-km-z]{32,44}";
var URL_PATTERNS = [
  new RegExp(`/sol/token/(${BASE58})(?:[/?#]|$)`),
  new RegExp(`/coin/(${BASE58})(?:[/?#]|$)`)
];
var $ = (id) => document.getElementById(id);
document.addEventListener("DOMContentLoaded", () => {
  $("disclaimer").textContent = DISCLAIMER;
  $("open-dashboard").addEventListener("click", () => {
    chrome.tabs.create({ url: new URL("../dashboard/dashboard.html", location.href).href });
  });
  initSettings();
  void init();
});
function initSettings() {
  const input = $("helius-key");
  const status = $("turbo-status");
  const msg = $("settings-msg");
  const xInput = $("x-token");
  const xStatus = $("x-status");
  const xMsg = $("x-msg");
  const bankroll = $("bankroll");
  const riskPct = $("risk-pct");
  const riskStatus = $("risk-status");
  const riskMsg = $("risk-msg");
  const paint = (res) => {
    if (!res || !res.ok) return;
    riskStatus.textContent = res.bankrollUsd ? `$${res.bankrollUsd.toLocaleString("en-US")} \xB7 ${res.riskPct ?? 2}% per pick` : "not set";
    riskStatus.className = res.bankrollUsd ? "turbo-on" : "turbo-off";
    if (res.bankrollUsd && !bankroll.value) bankroll.value = String(res.bankrollUsd);
    if (res.riskPct && !riskPct.value) riskPct.value = String(res.riskPct);
    status.textContent = res.hasHelius ? "ON" : "off";
    status.className = res.hasHelius ? "turbo-on" : "turbo-off";
    if (res.hasHelius) input.placeholder = "Helius key saved \u2713 (paste a new one to change)";
    xStatus.textContent = res.hasX ? "ON" : "off";
    xStatus.className = res.hasX ? "turbo-on" : "turbo-off";
    if (res.hasX) xInput.placeholder = "X token saved \u2713 (paste a new one to change)";
  };
  chrome.runtime.sendMessage({ type: "GET_SETTINGS" }, paint);
  $("save-risk").addEventListener("click", () => {
    const b = Number(bankroll.value);
    const r = Number(riskPct.value);
    riskMsg.textContent = "Saving\u2026";
    riskMsg.className = "settings-msg";
    chrome.runtime.sendMessage(
      { type: "SET_SETTINGS", bankrollUsd: b > 0 ? b : null, riskPct: r > 0 ? Math.min(5, Math.max(0.25, r)) : null },
      (res) => {
        if (chrome.runtime.lastError || !res || !res.ok) {
          riskMsg.textContent = "Could not save.";
          riskMsg.className = "settings-msg err";
          return;
        }
        paint(res);
        riskMsg.textContent = res.bankrollUsd ? `Saved \u2014 a normal pick is capped at $${Math.floor(res.bankrollUsd * (res.riskPct ?? 2) / 100)}, a brand-new launch at half that.` : "Risk plan cleared.";
        riskMsg.className = "settings-msg ok";
      }
    );
  });
  chrome.runtime.sendMessage({ type: "GET_HEALTH" }, (res) => {
    if (chrome.runtime.lastError || !res?.ok) return;
    const color = { ok: "#46a758", degraded: "#ffb224", down: "#e5484d", idle: "#4a5060" };
    const word = { ok: "working", degraded: "unreliable", down: "not answering", idle: "not used yet" };
    const box = $("health");
    box.innerHTML = "";
    for (const r of res.sources) {
      const item = document.createElement("span");
      item.className = "h-item";
      item.title = `${r.label}: ${word[r.status]}`;
      const dot = document.createElement("span");
      dot.className = "h-dot";
      dot.style.background = color[r.status];
      item.append(dot, document.createTextNode(r.label));
      box.appendChild(item);
    }
    const note = res.sources.find((r) => r.note && r.status !== "idle")?.note;
    $("health-note").textContent = note ?? "Green = answering \xB7 grey = not used yet (open a coin or the panel to start scanning).";
  });
  $("save-key").addEventListener("click", () => {
    const key = input.value.trim();
    msg.textContent = "Saving\u2026";
    msg.className = "settings-msg";
    chrome.runtime.sendMessage({ type: "SET_SETTINGS", heliusKey: key || null }, (res) => {
      if (chrome.runtime.lastError || !res || !res.ok) {
        msg.textContent = "Could not save.";
        msg.className = "settings-msg err";
        return;
      }
      input.value = "";
      paint(res);
      msg.textContent = res.hasHelius ? "\u26A1 Helius ON \u2014 holders and authorities now also read straight from the blockchain." : "Key cleared \u2014 on-chain checks come from RugCheck.";
      msg.className = "settings-msg ok";
    });
  });
  $("save-x").addEventListener("click", () => {
    const token = xInput.value.trim();
    xMsg.textContent = "Saving\u2026";
    xMsg.className = "settings-msg";
    chrome.runtime.sendMessage({ type: "SET_SETTINGS", xBearerToken: token || null }, (res) => {
      if (chrome.runtime.lastError || !res || !res.ok) {
        xMsg.textContent = "Could not save.";
        xMsg.className = "settings-msg err";
        return;
      }
      xInput.value = "";
      paint(res);
      xMsg.textContent = res.hasX ? "\u{1D54F} automated buzz ON." : "X token cleared \u2014 live search still works.";
      xMsg.className = "settings-msg ok";
    });
  });
}
async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const address = extractAddress(tab?.url ?? "");
  if (!address) {
    await showRecent();
    return;
  }
  $("state").textContent = "Analyzing token\u2026";
  chrome.runtime.sendMessage({ type: "ANALYZE_TOKEN", address }, (res) => {
    if (chrome.runtime.lastError || !res) {
      $("state").textContent = "Risk data unavailable.";
      return;
    }
    if (!res.ok) {
      $("state").textContent = res.error;
      return;
    }
    render(res.analysis, res.risk, res.quality, res.mock);
  });
}
function extractAddress(url) {
  try {
    const path = new URL(url).pathname;
    for (const re of URL_PATTERNS) {
      const m = path.match(re);
      if (m) return m[1];
    }
  } catch {
  }
  return null;
}
function render(analysis, risk, quality, mock) {
  $("state").hidden = true;
  $("mock-badge").hidden = !mock;
  if (risk.insufficientData) {
    $("state").hidden = false;
    $("state").textContent = "Not enough data to assess this token \u2014 no score shown.";
    return;
  }
  $("result").hidden = false;
  const addr = analysis.identity.address;
  $("token-symbol").textContent = analysis.identity.symbol ?? "(unknown symbol)";
  $("token-address").textContent = addr;
  const kg = computeKingGrade(analysis, risk, quality);
  const gc = gradeColors(kg.grade);
  const badge = $("signal-badge");
  badge.textContent = kg.label;
  badge.style.background = gc.color;
  badge.style.color = gc.textColor;
  const fill = $("score-fill");
  fill.style.width = `${kg.grade ?? 0}%`;
  fill.style.background = gc.color;
  $("score-num").textContent = kg.grade === null ? "\u2014 no grade" : `${kg.grade}% King Grade`;
  $("grade-blurb").textContent = kg.tooNew?.headline ?? gradeBlurb(kg.grade);
  renderStatusBanner(analysis, risk);
  const reasons = $("reasons");
  reasons.innerHTML = "";
  if (risk.reasons.length === 0) {
    reasons.appendChild(li("gap-item", "No individual risk factors triggered \u2014 low observed risk \u2260 safe."));
  }
  for (const r of risk.reasons.slice(0, 6)) {
    reasons.appendChild(reasonLi(`+${r.points}`, r.text, "bad"));
  }
  const mitigations = $("mitigations");
  mitigations.innerHTML = "";
  for (const m of risk.mitigations) {
    mitigations.appendChild(reasonLi(`${m.points}`, m.text, "good"));
  }
  const gaps = $("gaps");
  gaps.innerHTML = "";
  for (const g of risk.dataGaps) gaps.appendChild(li("gap-item", g));
  $("gaps-details").hidden = risk.dataGaps.length === 0;
  renderMetrics(analysis, quality);
  $("link-solscan").href = `https://solscan.io/token/${addr}`;
  $("link-rugcheck").href = `https://rugcheck.xyz/tokens/${addr}`;
  $("link-gmgn").href = `https://gmgn.ai/sol/token/${addr}`;
}
function renderStatusBanner(a, risk) {
  const el = $("status-banner");
  el.innerHTML = "";
  el.hidden = false;
  const live = assessLiveState(a.market);
  if (live.state === "DEAD" || live.state === "DUMPING") {
    const lm = LIVE_STATE_META[live.state];
    el.style.background = lm.color;
    el.style.color = lm.textColor;
    el.append(strong(lm.label));
    for (const r of live.reasons.slice(0, 2)) el.append(span(r));
    el.append(span("Do not enter \u2014 this is not an early opportunity."));
    return;
  }
  const rug = assessRugPotential(a, risk);
  const young = youth(a.identity.ageMinutes);
  if (young && rug.verdict !== "HIGH") {
    el.style.background = TOO_NEW_META.color;
    el.style.color = TOO_NEW_META.textColor;
    el.append(strong("\u23F3 TOO NEW TO TRUST: do not read this as safe"));
    return;
  }
  const rm = RUG_VERDICT_META[rug.verdict];
  el.style.background = rm.color;
  el.style.color = rm.textColor;
  el.append(strong(rm.label));
  if (rug.vectors.length > 0) el.append(span(rug.vectors[0]));
  else if (rug.unverified.length > 0) el.append(span(`Unverified: ${rug.unverified.join(", ")}.`));
  if (rug.vectors.length > 1) el.append(span(`+${rug.vectors.length - 1} more open vector${rug.vectors.length > 2 ? "s" : ""}.`));
}
function strong(text) {
  const el = document.createElement("b");
  el.textContent = text;
  return el;
}
function span(text) {
  const el = document.createElement("span");
  el.textContent = text;
  return el;
}
function renderMetrics(a, quality) {
  const m = a.market;
  const h = a.holders;
  const mint = a.mint;
  const lpText = {
    burned: { v: "Burned", cls: "good" },
    locked: { v: "Locked", cls: "good" },
    deployer_held: { v: "Deployer-held", cls: "bad" },
    unlocked: { v: "Unlocked", cls: "bad" },
    unknown: { v: "unknown", cls: "unknown" }
  };
  const lp = lpText[m?.lpStatus ?? "unknown"];
  const metrics = [
    { k: "Liquidity", v: eur(m?.lpPoolsUsd ?? m?.liquidityEur) },
    { k: "Market cap", v: eur(m?.marketCapEur) },
    { k: "Top-10 holders", v: pct2(h?.top10Pct), cls: h?.top10Pct != null && h.top10Pct > 60 ? "bad" : void 0 },
    { k: "Token age", v: age(a.identity.ageMinutes) },
    {
      k: "Transfer fee",
      v: mint?.transferFeeBps != null ? `${(mint.transferFeeBps / 100).toFixed(1)}%` : mint?.isToken2022 === false ? "0% (SPL)" : "unknown",
      cls: mint?.transferFeeBps != null && mint.transferFeeBps > 1e3 ? "bad" : void 0
    },
    { k: "LP status", v: lp.v, cls: lp.cls },
    ...authorityMetric("Mint authority", mint?.mintAuthorityActive ?? null),
    ...authorityMetric("Freeze authority", mint?.freezeAuthorityActive ?? null),
    {
      k: "Quality signals",
      v: quality.insufficientData ? "unknown" : `${quality.qualityScore}/100`,
      cls: !quality.insufficientData && quality.qualityScore >= 50 ? "good" : void 0
    },
    // The grade is already the headline — this slot answers the question the
    // grade can't: how much money can you actually get back OUT of this pool?
    (() => {
      const exit = assessExitReality(a.market, a.mint);
      return {
        k: "Max exit (low slip)",
        v: exit.maxGentleUsd === null ? "unknown" : eur(exit.maxGentleUsd),
        cls: exit.maxGentleUsd !== null && exit.maxGentleUsd < 100 ? "bad" : void 0
      };
    })()
  ];
  const grid = $("metrics");
  grid.innerHTML = "";
  for (const item of metrics) {
    const div = document.createElement("div");
    div.className = "metric";
    const k = document.createElement("div");
    k.className = "k";
    k.textContent = item.k;
    const v = document.createElement("div");
    v.className = `v ${item.v === "unknown" ? "unknown" : item.cls ?? ""}`;
    v.textContent = item.v;
    div.append(k, v);
    grid.appendChild(div);
  }
}
function authorityMetric(label, active) {
  if (active === null) return [{ k: label, v: "unknown" }];
  return [{ k: label, v: active ? "ACTIVE" : "Revoked", cls: active ? "bad" : "good" }];
}
async function showRecent() {
  $("state").hidden = true;
  $("no-token").hidden = false;
  chrome.runtime.sendMessage({ type: "GET_RECENT" }, (res) => {
    const list = $("recent-list");
    list.innerHTML = "";
    if (!res?.ok || res.recent.length === 0) {
      list.appendChild(li("gap-item", "Nothing analyzed yet."));
      return;
    }
    for (const row of res.recent.slice(0, 8)) {
      const gc = gradeColors(row.grade ?? null);
      const item = document.createElement("li");
      const sym = document.createElement("span");
      sym.className = "sym";
      sym.textContent = row.symbol ?? `${row.address.slice(0, 4)}\u2026${row.address.slice(-4)}`;
      const badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = row.grade == null ? "NO DATA" : `${row.grade}% ${row.label ?? gradeLabel(row.grade)}`;
      badge.style.background = gc.color;
      badge.style.color = gc.textColor;
      item.append(sym, badge);
      list.appendChild(item);
    }
  });
}
function li(cls, text) {
  const el = document.createElement("li");
  el.className = cls;
  el.textContent = text;
  return el;
}
function reasonLi(points, text, cls) {
  const el = document.createElement("li");
  const pts = document.createElement("span");
  pts.className = `pts ${cls}`;
  pts.textContent = points;
  const txt = document.createElement("span");
  txt.textContent = text;
  el.append(pts, txt);
  return el;
}
function eur(v) {
  if (v == null) return "unknown";
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(0)}k`;
  return `$${v.toFixed(v < 1 ? 6 : 2)}`;
}
function pct2(v) {
  return v == null ? "unknown" : `${v.toFixed(0)}%`;
}
function age(minutes) {
  if (minutes == null) return "unknown";
  if (minutes < 60) return `${Math.round(minutes)} min`;
  if (minutes < 1440) return `${(minutes / 60).toFixed(1)} h`;
  return `${(minutes / 1440).toFixed(1)} d`;
}
