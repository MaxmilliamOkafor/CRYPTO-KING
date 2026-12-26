/**
 * lib/earlyGem.ts — "Early Conviction": the strongest evidence available for a
 * coin in its first days, while the market cap is still low. Pure, unit-tested.
 *
 *  COMMUNITY (25)     website / X / Telegram, and how many people hold it.
 *  FAIR LAUNCH (30)   can anyone dump on you: top-10, biggest wallet, dev bag,
 *                     and whether the dev is a launch farm.
 *  REAL MOMENTUM (30) curve progress or graduation, REAL buyers (bots
 *                     excluded), holder pace, buy pressure.
 *  CONVICTION (15)    holder trend past day one, reaction to the first dip.
 *                     Unknown at first sight; fills in while it's watched.
 *
 * Every input comes from a source verified against live data. Unknowns score 0
 * and are listed. Any hard disqualifier → REJECT. Even STRONG mostly fails —
 * this narrows the field, it doesn't pick winners.
 */

import { crashed } from './pastRun.ts';
import { hasOwnXAccount } from './socials.ts';
import { EARLY_GEM } from '../config.ts';
import { crowdNote, madeUpCrowd, assessFlow, holderPace } from './activity.ts';
import { capCurve } from './capCurve.ts';
import { assessLiveState } from './liveState.ts';
import type { EarlyGemResult, EarlyVerdict, GemPortfolioRow, GemSnapshot, GemStage, LongHoldPillar, RiskResult, TokenAnalysis, TrackedGem } from './types.ts';
import { settled, TOO_NEW_META, youth } from './youth.ts';

export interface EarlyInputs {
  /** Our own snapshots (oldest first) — empty at first sight. */
  history: GemSnapshot[];
  /** For tests and replays; defaults to the clock. */
  now?: number;
}

type Acc = { score: number; max: number; good: string[]; bad: string[]; unknown: string[] };
const acc = (max: number): Acc => ({ score: 0, max, good: [], bad: [], unknown: [] });

export function stageForAge(ageHours: number | null): GemStage {
  if (ageHours === null || ageHours < 24) return 'SEED';
  return ageHours < 72 ? 'SPROUT' : 'ROOTED';
}

export function assessEarlyGem(a: TokenAnalysis, risk: RiskResult, x: EarlyInputs, t = EARLY_GEM): EarlyGemResult {
  const dq: string[] = [];
  let softOnly = true; // every DQ so far is "temporary" (a dump in progress)
  const hard = (msg: string) => {
    dq.push(msg);
    softOnly = false;
  };
  const m = a.mint;
  const L = a.launch;
  const onCurve = L?.bondingCurveComplete === false;
  const mcap = a.market?.marketCapEur ?? null;
  const liq = a.market?.liquidityEur ?? null;

  /* ── Hard disqualifiers: one-transaction rugs and broken launches ────── */
  if (m?.mintAuthorityActive === true) hard('Mint authority active — supply can be inflated.');
  if (m?.freezeAuthorityActive === true) hard('Freeze authority active — wallets can be frozen.');
  if (m?.permanentDelegateActive || m?.nonTransferable || m?.defaultAccountFrozen || m?.transferHookActive) {
    hard('Token-2022 trap extension present.');
  }
  if (a.market?.sellSimulation?.ok === false) hard('Simulated sell fails — honeypot.');
  if (a.audit?.rugged === true) hard('Marked as RUGGED by RugCheck.');
  const bundled = a.holders?.bundledLaunchPct ?? null;
  if (bundled !== null && bundled > t.maxInsiderPct) hard(`Insider-linked wallets hold ${bundled.toFixed(0)}% — a bundled launch.`);
  const lp = a.market?.lpStatus ?? 'unknown';
  if (!onCurve && (lp === 'unlocked' || lp === 'deployer_held')) hard('Liquidity can be pulled (LP not burned/locked).');
  // Not hard: "unproven" can still turn out locked in the full check, and a
  // light re-measurement of a held coin must not read as a broken thesis.
  if (a.ownPool === true && lp === 'unknown' && (a.identity.ageMinutes ?? 0) < t.ownPoolRiskHours * 60) {
    dq.push('Not from a launchpad: the dev opened this pool and can pull the money out. Click for the full check to see if it is locked.');
  }
  if (L?.bannedOnPlatform === true) hard('Banned on its own launchpad.');
  // Not proof of a rug, but never a top pick: these coins gain traction about
  // half as often as the rest.
  const farmer = risk.reasons.some((r) => /^Serial launcher/.test(r.text));
  const dev = a.holders?.devHoldsPct ?? null;
  if (dev !== null && dev > t.maxDevPct) hard(`Dev holds ${dev.toFixed(1)}% — they'd be selling into your hold.`);
  const whale = a.holders?.largestNonLpWalletPct ?? null;
  if (whale !== null && whale > t.maxLargestWalletPct) hard(`One wallet already holds ${whale.toFixed(1)}%.`);
  const top10 = a.holders?.top10Pct ?? null;
  if (top10 !== null && top10 > t.maxTop10Pct) hard(`Top 10 wallets hold ${top10.toFixed(0)}% — snipers/insiders own it.`);
  if (a.suspicious === true) hard('Flagged as suspicious by Jupiter.');
  if (L?.mayhem === true) {
    hard("pump.fun's Mayhem bot holds half the supply and is moving the price — the market cap isn't real demand yet.");
  }
  const flow = assessFlow(a.market?.volume24hEur ?? null, liq, a.activity);
  if (flow.verdict === 'fake') hard(flow.note as string);
  // Soft: a reason not to list it, not an alarm for someone who holds it.
  const crowd = { h: a.holders?.holderCount ?? null, real: a.activity?.organicBuyers24h ?? null };
  if (madeUpCrowd(crowd.h, crowd.real, a.identity.ageMinutes === null ? null : a.identity.ageMinutes / 60)) dq.push(crowdNote(crowd.h!, crowd.real!));
  // How far below its best this coin sits, from our own measurements.
  const peak = Math.max(0, ...x.history.map((h) => h.mcap ?? 0));
  const span = x.history.length ? (x.now ?? Date.now()) - x.history[0].at : 0;
  const trend = span >= t.minTrendMinutes * 60_000;
  const best = Math.max(trend ? peak : 0, a.past?.highMcap ?? 0);
  const fromPeak = best > 0 && mcap !== null ? Math.min(1, mcap / best) : null;
  const fell = crashed(a.past, mcap);
  const live = assessLiveState(a.market);
  if (live.state === 'DEAD') hard(`Already rugged/dead — ${live.reasons[0] ?? 'market collapsed.'}`);
  if (live.state === 'DUMPING') dq.push(`Dumping right now — ${live.reasons[0] ?? 'falling hard.'}`); // soft

  const ageHours = a.identity.ageMinutes !== null ? a.identity.ageMinutes / 60 : null;
  const holders = a.holders?.holderCount ?? null;
  const act = a.activity ?? null;

  /* ── 1. Community (25): is there anyone here, and somewhere to gather? ── */
  const cm = acc(25);
  const so = a.socials;
  const has = { site: Boolean(so?.website), x: hasOwnXAccount(so?.twitter), tg: Boolean(so?.telegram) };
  if (has.site) cm.score += 6;
  if (has.x) cm.score += 5;
  if (has.tg) cm.score += 4;
  if (has.site && has.x && has.tg) cm.good.push('Website, X and Telegram — a team that intends to stay.');
  else if (has.site && has.x) cm.good.push('Has a website and X.');
  else if (!has.site && !has.x && !has.tg) cm.bad.push('No website, X or Telegram of its own — nowhere for a community to form.');
  else cm.bad.push(`Missing ${[!has.site && 'website', !has.x && 'X', !has.tg && 'Telegram'].filter(Boolean).join(', ')}.`);
  if (so?.twitter && !has.x) cm.bad.push("Its X link is just somebody's post, not an account run by this coin.");
  if (holders === null) cm.unknown.push('holder count');
  else {
    cm.score += holders >= 1000 ? 10 : holders >= 500 ? 8 : holders >= 250 ? 6 : holders >= 100 ? 4 : holders >= 40 ? 2 : 0;
    if (holders >= 250) cm.good.unshift(`${holders.toLocaleString('en-US')} holders.`);
    else if (holders < 40) cm.bad.push(`Only ${holders} holders so far.`);
  }

  /* ── 2. Fair launch (30): can someone dump on you? ───────────────────── */
  const fl = acc(30);
  // With a handful of holders the supply is still in the pool: "top 10 hold
  // 2%" and "dev holds nothing" are true and mean nothing.
  const tooFew = holders !== null && holders < t.minHoldersForSpread;
  if (top10 === null || tooFew) fl.unknown.push('top-10 concentration');
  else {
    fl.score += top10 <= 15 ? 11 : top10 <= 20 ? 9 : top10 <= 25 ? 6 : top10 <= 30 ? 3 : 0;
    (top10 <= 22 ? fl.good : fl.bad).push(`Top 10 wallets hold ${top10.toFixed(1)}% (pool excluded).`);
  }
  if (whale === null) fl.unknown.push('largest single wallet (full check)');
  else fl.score += whale <= 3 ? 7 : whale <= 4 ? 5 : whale <= 6 ? 2 : 0;
  if (dev === null || tooFew) fl.unknown.push('dev holdings');
  else {
    fl.score += dev <= 0.5 ? 6 : dev <= 2 ? 4 : dev <= t.maxDevPct ? 2 : 0;
    if (dev <= 0.5) fl.good.push('Dev holds almost nothing — no team bag over your head.');
  }
  const d = a.deployer;
  if (d?.viaService) fl.unknown.push("dev's launch history (made with a launch service, so the real dev is hidden)");
  else if (d?.priorLaunches == null) fl.unknown.push("dev's launch history");
  else if (d.priorLaunches === 0) {
    fl.score += 4;
    fl.good.push("Dev's first coin — not a launch farm.");
  } else if ((d.graduatedLaunches ?? 0) / d.priorLaunches >= 0.3) {
    fl.score += 6;
    fl.good.push(`Dev has a track record — ${d.graduatedLaunches} of ${d.priorLaunches} earlier coins graduated.`);
  } else fl.bad.push(`Dev launched ${d.priorLaunches.toLocaleString('en-US')} coins before; ${d.graduatedLaunches ?? 0} graduated.`);

  if (a.market?.pricedIn) fl.bad.push(`Its pool is priced in ${a.market.pricedIn}, not SOL: if ${a.market.pricedIn} falls, this coin falls with it.`);

  /* ── 3. Real momentum (30): people, not bots ─────────────────────────── */
  const mo = acc(30);
  const prog = L?.curveProgressPct ?? null;
  if (L?.bondingCurveComplete === true) {
    // Filled within minutes = the launcher's own wallets or bots, not a crowd:
    // 23 of 29 such launches lost 80%+ in the next 7 minutes.
    const took = L.graduatedAfterMinutes ?? null;
    if (took !== null && took < t.instantGraduationMinutes) {
      mo.bad.push(`Filled its whole bonding curve in ${took < 1 ? `${Math.max(1, Math.round(took * 60))} seconds` : `${took.toFixed(1)} minutes`}: that is bots or insiders, not a crowd.`);
    } else {
      mo.score += 8;
      mo.good.push('Graduated off its bonding curve.');
    }
  } else if (prog === null) mo.unknown.push('curve progress');
  else {
    mo.score += prog >= 60 ? 7 : prog >= 35 ? 5 : prog >= 15 ? 3 : prog >= 6 ? 1 : 0;
    if (prog >= 35) mo.good.push(`${prog.toFixed(0)}% of the way to graduating${ageHours !== null ? ` after ${fmtAge(ageHours)}` : ''}.`);
    else if (prog < 6 && ageHours !== null && ageHours > 0.25) mo.bad.push(`Stalling — ${prog.toFixed(0)}% of the curve after ${fmtAge(ageHours)}.`);
  }
  const people = act?.organicBuyers1h ?? null;
  const net = act?.netBuyers1h ?? null;
  if (people === null) {
    // Bots can't be told apart yet (first hour or so): count wallets that
    // bought and did NOT sell. Worth less than verified people.
    mo.unknown.push('real buyers (bots excluded)');
    if (net !== null) {
      mo.score += net >= 100 ? 8 : net >= 40 ? 6 : net >= 15 ? 4 : net >= 5 ? 1 : 0;
      if (net >= 40) mo.good.push(`${net.toLocaleString('en-US')} more wallets buying than selling this hour.`);
      else if (net < 5 && ageHours !== null && ageHours > 0.08) mo.bad.push('Almost nobody is buying and holding it.');
    }
  } else {
    mo.score += people >= 25 ? 10 : people >= 12 ? 8 : people >= 5 ? 5 : people >= 2 ? 2 : 0;
    if (people >= 12) mo.good.push(`${people} real people (not bots) bought in the last hour.`);
    else if (people === 0) mo.bad.push('No real buyers in the last hour.');
  }
  const pace = holderPace(holders, ageHours, act);
  if (pace === null) mo.unknown.push('holder growth');
  else {
    mo.score += pace >= t.strongHoldersPerHour * 4 ? 8 : pace >= t.strongHoldersPerHour ? 6 : pace >= t.okHoldersPerHour ? 3 : pace > 0 ? 1 : 0;
    // In the first minutes, say what was counted rather than an hourly guess.
    if (pace >= t.strongHoldersPerHour)
      mo.good.push(
        ageHours !== null && ageHours < 0.5 && holders !== null
          ? `${holders.toLocaleString('en-US')} holders in its first ${Math.max(1, Math.round(ageHours * 60))} min.`
          : `Gaining about ${Math.round(pace).toLocaleString('en-US')} holders an hour.`,
      );
    else if (pace < 0) mo.bad.push('Losing holders this hour.');
  }
  const buys = a.market?.buys1h ?? null;
  const sells = a.market?.sells1h ?? null;
  if (buys !== null && sells !== null && buys + sells >= 10) {
    if (buys >= sells) mo.score += 4;
    else if (sells > buys * 1.3) mo.bad.push(`More selling than buying this hour (${sells} vs ${buys}).`);
  }

  /* ── 4. Conviction (15): does it hold up over time? Fills in while watched ── */
  const cv = acc(15);
  const ch24 = act?.holderChange24h ?? null;
  if (ageHours !== null && ageHours >= 24 && ch24 !== null) {
    cv.score += ch24 >= 20 ? 6 : ch24 >= 5 ? 4 : ch24 >= 0 ? 2 : 0;
    if (ch24 >= 5) cv.good.push(`Holders up ${ch24.toFixed(0)}% in 24h.`);
    else if (ch24 < -3) cv.bad.push(`Holders down ${Math.abs(ch24).toFixed(0)}% in 24h — people are leaving.`);
  } else if (trend && holders !== null && x.history[0].holders) {
    // Day one: judged on our own measurements since we first saw it.
    const first = x.history[0].holders;
    const grew = (holders / first - 1) * 100;
    cv.score += grew >= 20 ? 6 : grew >= 5 ? 4 : grew >= 0 ? 2 : 0;
    const over = fmtAge(span / 3_600_000);
    if (grew >= 5) cv.good.push(`Still growing: ${first.toLocaleString('en-US')} → ${holders.toLocaleString('en-US')} holders over ${over}.`);
    else if (grew < -3) {
      const msg = `Holders leaving: ${first.toLocaleString('en-US')} → ${holders.toLocaleString('en-US')} over ${over}.`;
      cv.bad.push(msg);
      if (grew <= -t.maxHolderLossPct) dq.push(msg); // soft: a holder watches, a buyer waits
    }
  } else cv.unknown.push('holder trend');
  const held = heldThroughDip(x.history);
  if (fell) cv.bad.push(`Already crashed once: ${Math.round((1 - fromPeak!) * 100)}% below its high.`);
  else if (held === null) cv.unknown.push('reaction to its first dip');
  else if (held) {
    cv.score += 5;
    cv.good.push("Holders stayed through a 25%+ dip — they didn't panic.");
  } else cv.bad.push('Holders sold out on the first dip.');
  if (fromPeak === null) cv.unknown.push('trend since first sight');
  else if (fromPeak >= 0.6) cv.score += 4;
  else if (fromPeak >= 0.4) cv.score += 1;
  else if (!fell) cv.bad.push(`${Math.round((1 - fromPeak) * 100)}% below its high.`);

  /* ── Combine ─────────────────────────────────────────────────────────── */
  const parts: Array<[string, string, Acc]> = [
    ['community', 'Community', cm],
    ['fairLaunch', 'Fair launch', fl],
    ['momentum', 'Real momentum', mo],
    ['conviction', 'Holder conviction', cv],
  ];
  const pillars: LongHoldPillar[] = parts.map(([key, label, p]) => ({
    key,
    label,
    score: Math.min(p.max, Math.max(0, p.score)),
    max: p.max,
    good: p.good,
    bad: p.bad,
    unknown: p.unknown,
  }));
  const falling = (a.market?.priceChange24h ?? 0) <= -t.fallingPct;
  const tooNew = ageHours !== null && ageHours * 60 < t.minAgeToPassMinutes;
  const total = pillars.reduce((s, p) => s + p.score, 0);
  const raw = tooNew ? Math.min(total, t.promisingScore - 1) : total;
  const young = youth(a.identity.ageMinutes);
  // Unknown age is treated as young: it has not shown that it can last.
  // Rejected is rejected: no good-looking number next to it.
  const limit = Math.min(young?.ceiling ?? (ageHours === null ? 35 : 100), dq.length > 0 ? 30 : 100);
  const score = Math.round(capCurve(raw, limit));
  const coreVerified = m?.mintAuthorityActive === false && m?.freezeAuthorityActive === false && top10 !== null && whale !== null;

  let verdict: EarlyVerdict;
  if (risk.insufficientData) verdict = 'NO_DATA';
  else if (dq.length > 0) verdict = 'REJECT';
  else if (raw >= t.promisingScore && !settled(ageHours)) verdict = 'TOO_NEW';
  else if (score >= t.strongScore && coreVerified && !farmer && !falling) verdict = 'STRONG';
  else if (score >= t.promisingScore) verdict = 'PROMISING';
  else verdict = 'WEAK';

  return {
    stage: stageForAge(ageHours),
    verdict,
    score: verdict === 'NO_DATA' ? null : score,
    raw: verdict === 'NO_DATA' ? null : raw,
    pillars,
    disqualifiers: dq,
    hardBreak: dq.length > 0 && !softOnly,
    // Evidence of people first — it's what the one-line summary shows.
    strengths: [...mo.good, ...cv.good, ...cm.good, ...fl.good],
    concerns: [...(young ? [young.headline] : ageHours === null ? ['Its age is not known, so it cannot pass.'] : []), ...(tooNew ? ['Under 3 minutes old — the first buyers are mostly bots. Re-measured shortly.'] : []), ...(falling ? [`Down ${Math.abs(Math.round(a.market?.priceChange24h ?? 0))}% in 24h — wait for it to hold a level.`] : []), ...pillars.flatMap((p) => p.bad)],
    unverified: pillars.flatMap((p) => p.unknown),
    ageHours,
    curveProgressPct: prog,
  };
}

/**
 * Did holders stay (or grow) through the first ≥25% pullback from a high?
 * null = no such dip yet, or no holder data across it. Research on early
 * winners: how a community reacts to its FIRST dip tends to repeat later.
 */
export function heldThroughDip(h: GemSnapshot[]): boolean | null {
  let peakMcap = 0;
  let peakHolders: number | null = null;
  for (const s of h) {
    if (s.mcap === null) continue;
    if (s.mcap > peakMcap) {
      peakMcap = s.mcap;
      peakHolders = s.holders;
      continue;
    }
    if (s.mcap <= peakMcap * 0.75 && peakHolders !== null && s.holders !== null) {
      return s.holders >= peakHolders * 0.97; // a few % churn is noise
    }
  }
  return null;
}

/**
 * "If you had put the same amount into every tracked coin at first sight":
 * multiple at each horizon (dead = 0×). Includes DROPPED coins — leaving them
 * out would turn this into survivorship bias. Pure.
 */
export function computeGemPortfolio(gems: TrackedGem[], horizonsDays: readonly number[], now = Date.now()): GemPortfolioRow[] {
  return horizonsDays.map((days) => {
    const ms = days * 86_400_000;
    const eligible = gems.filter((g) => now - g.spottedAt >= ms && g.spottedMcap > 0);
    const results: Array<{ mult: number; dead: boolean; sym: string | null }> = [];
    for (const g of eligible) {
      const target = g.spottedAt + ms;
      // The snapshot nearest the horizon, within a quarter of it (min 6h).
      const tol = Math.max(6 * 3_600_000, ms / 4);
      let best: GemSnapshot | null = null;
      for (const s of g.snapshots) {
        if (Math.abs(s.at - target) <= tol && (!best || Math.abs(s.at - target) < Math.abs(best.at - target))) best = s;
      }
      if (!best) continue;
      if (best.dead) results.push({ mult: 0, dead: true, sym: g.symbol });
      else if (best.mcap !== null) results.push({ mult: best.mcap / g.spottedMcap, dead: false, sym: g.symbol });
    }
    const mults = results.map((r) => r.mult).sort((a, b) => a - b);
    const top = results.reduce<{ mult: number; sym: string | null } | null>((b, r) => (!b || r.mult > b.mult ? r : b), null);
    return {
      horizonDays: days,
      eligible: eligible.length,
      measured: results.length,
      alive: results.filter((r) => !r.dead && r.mult >= 0.1).length,
      portfolioMultiple: mults.length ? mults.reduce((s, v) => s + v, 0) / mults.length : null,
      medianMultiple: mults.length ? median(mults) : null,
      bestMultiple: top ? top.mult : null,
      bestSymbol: top ? top.sym : null,
    };
  });
}

export const GEM_STAGE_META: Record<GemStage | 'DROPPED', { label: string; color: string; textColor: string }> = {
  SEED: { label: '🌱 SEED', color: '#2f6f3e', textColor: '#dff5e3' },
  SPROUT: { label: '🌿 SPROUT', color: '#3f8f4f', textColor: '#ffffff' },
  ROOTED: { label: '🌳 ROOTED', color: '#d4a017', textColor: '#1b1b18' },
  DROPPED: { label: '✂ DROPPED', color: '#5a2a2a', textColor: '#ffd9d9' },
};

export const EARLY_VERDICT_META: Record<EarlyVerdict, { label: string; color: string; textColor: string }> = {
  STRONG: { label: '🌱 STRONG EARLY SIGNALS', color: '#d4a017', textColor: '#1b1b18' },
  PROMISING: { label: '🌿 PROMISING', color: '#46a758', textColor: '#ffffff' },
  TOO_NEW: TOO_NEW_META,
  WEAK: { label: 'WEAK', color: '#f76b15', textColor: '#ffffff' },
  REJECT: { label: '⛔ REJECT', color: '#e5484d', textColor: '#ffffff' },
  NO_DATA: { label: 'NO DATA', color: '#3a3f4c', textColor: '#e6e8ee' },
};

function median(sorted: number[]): number {
  const k = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[k] : (sorted[k - 1] + sorted[k]) / 2;
}

function fmtAge(h: number): string {
  return h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${h.toFixed(1)}h` : `${Math.floor(h / 24)} days`;
}
