/**
 * test/riskScorer.test.ts — plain-assertion unit tests for the pure scorer.
 * Run with:  npm test   (bundles via esbuild, executes under Node)
 *
 * These pin the three fixtures to their documented walkthrough scores, plus
 * edge behavior: clamping, mitigation cap, null → data gap (never points),
 * and the insufficient-data guard.
 */

import assert from 'node:assert/strict';
import { gemBackgroundCheck } from '../lib/gemCriteria.ts';
import { GRADE_META, KING_GRADE, LIVE_FEED } from '../config.ts';
import { capCurve } from '../lib/capCurve.ts';
import { isNamesake, nameIndex, othersNamed } from '../lib/names.ts';
import { fmtPrice, priceTitle } from '../lib/price.ts';
import { nightDue, nightScore, noteListed } from '../lib/nightLog.ts';
import { overnightRow } from '../lib/overnight.ts';
import { poolIcon, poolIconText, checkLocks, isUnsure, summarizeLocks } from '../lib/locks.ts';
import { computeKingGrade, gradeBlurb, gradeLabel } from '../lib/kingGrade.ts';
import { matchFirst, MINT_HREF_RES, PAIR_HREF_RES, pairLinksAreSolana } from '../lib/linkTargets.ts';
import { computeConcentration, effectiveTransferFeeBps, SYSTEM_PROGRAM, uiAmountOf } from '../lib/holderMath.ts';
import { parseSellQuote, rawAmountFor } from '../lib/jupiterClient.ts';
import { assessLongHold, pricePath, type LongHoldInputs } from '../lib/longHold.ts';
import { parseCandles, type Candle } from '../lib/geckoClient.ts';
import { lpStatusFromLockedPct, resolveLpStatus } from '../lib/lpStatus.ts';
import { assessEarlyGem, computeGemPortfolio, heldThroughDip, stageForAge, type EarlyInputs } from '../lib/earlyGem.ts';
import { assessFlow, holderPace, priceMove } from '../lib/activity.ts';
import { isWalletAddress } from '../lib/ed25519.ts';
import { ownTelegram, ownWebsite, ownX } from '../lib/socials.ts';
import { judge, popsUp, type LiveTick, type SignalContext } from '../lib/signals.ts';
import { addTick, emptySeries, sparkline } from '../lib/liveSeries.ts';
import { dueCheck, scoreAlerts, upgradeLog, type AlertEntry } from '../lib/alertLog.ts';
import { parseMoney } from '../content/liveView.ts';
import { parseLivePrices, deepestByMint } from '../lib/dexscreenerClient.ts';
import { curveProgressFromLiquidity, parseJupToken, realBuyers, type JupStats, type JupToken, sameName } from '../lib/jupiterTokens.ts';
import { emptyGmgnData } from '../lib/gmgnClient.ts';
import { mergeSources } from '../lib/merge.ts';
import { due, plant, prune, whyDrop, type Nursery } from '../lib/nursery.ts';
import LIVE from './live-samples.json';
import { quickScreen } from '../lib/radarScreen.ts';
import { EMPTY_AUDIT, parseRugcheckReport } from '../lib/rugcheckClient.ts';
import { parseMintAccount } from '../lib/solanaClient.ts';
import { summarizeHealth } from '../lib/health.ts';
import { buildPicks, belowHigh, stillSmall, whyHidden, type PickRow, nextInLine, timesTo } from '../lib/picks.ts';
import { millionaireGems, payout, timesForPayout } from '../lib/millionaire.ts';
import { crashed, pastRun, toDaily } from '../lib/pastRun.ts';
import { planPosition } from '../lib/sizing.ts';
import type { SourceHealth } from '../lib/http.ts';
import type { FeedRow, RadarRow } from '../lib/types.ts';
import type { GemSnapshot, TrackedGem } from '../lib/types.ts';
import { assessExitReality } from '../lib/exitReality.ts';
import { assessLiveState } from '../lib/liveState.ts';
import { classifyOutcome, computeAccuracy, computeLongHoldAccuracy } from '../lib/outcomeLedger.ts';
import { matchNarratives } from '../lib/narratives.ts';
import { assessRugPotential } from '../lib/rugPotential.ts';
import { scoreQuality } from '../lib/qualityScorer.ts';
import { scoreToken, signalForScore } from '../lib/riskScorer.ts';
import { computeWatchAlerts } from '../lib/watchAlerts.ts';
import { FIXTURE_AVOID, FIXTURE_NEUTRAL, FIXTURE_WATCH } from '../mock/fixtures.ts';
import type { TokenActivity, TokenAnalysis } from '../lib/types.ts';

let passed = 0;
let failed = 0;
/** Percent math is floating point — compare to 1e-9. */
const near = (actual: number | null, expected: number, within = 1e-9) =>
  assert.ok(actual !== null && Math.abs(actual - expected) < within, `expected ≈${expected}, got ${actual}`);
/** Real-people activity for a healthy coin. */
const busy = (over: Partial<TokenActivity> = {}): TokenActivity => ({
  holderChange1h: 4, holderChange24h: 8, organicBuyers1h: 15, organicBuyers24h: 90, traders1h: 200, traders24h: 2500,
  netBuyers1h: 20, organicShare24h: 0.08, organicScore: 68, ...over,
});
function test(name: string, fn: () => void): void {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    console.error(`  ✗ ${name}\n      ${(err as Error).message.split('\n').slice(0, 4).join(' ')}\n      ${((err as Error).stack ?? '').split('\n').find((l) => l.includes('test.mjs')) ?? ''}`);
  }
}

console.log('riskScorer.test.ts');

/* ── Fixture walkthroughs (see mock/fixtures.ts for the arithmetic) ────── */

test('RUGKING scores 90 → AVOID (mint +25, freeze +20, LP +20, top10 +15, no socials +10)', () => {
  const r = scoreToken(FIXTURE_AVOID);
  assert.equal(r.riskScore, 90);
  assert.equal(r.signal, 'AVOID');
  assert.ok(r.riskScore >= 80);
  assert.equal(r.insufficientData, false);
  // Highest-weight reason must surface first for the overlay's one-liner.
  assert.match(r.reasons[0].text, /Mint authority active/);
  assert.ok(r.reasons.length >= 5);
  assert.ok(r.reasons.some((x) => /freeze holder wallets/i.test(x.text)));
  assert.ok(r.reasons.some((x) => /rug vector/i.test(x.text)));
});

test('WIFCAT scores 45 → WATCH (metadata +5, top10 +15, thin liq +10, young+volume +10, unverified socials +5)', () => {
  const r = scoreToken(FIXTURE_WATCH);
  assert.equal(r.riskScore, 45);
  assert.equal(r.signal, 'WATCH');
  assert.ok(r.riskScore >= 40 && r.riskScore < 60);
  assert.ok(r.reasons.some((x) => /Thin liquidity/.test(x.text)));
  assert.ok(r.reasons.some((x) => /22 min old/.test(x.text)));
});

test('QUOKKA scores 0 → NEUTRAL (no triggers; -15 mitigation floors at 0)', () => {
  const r = scoreToken(FIXTURE_NEUTRAL);
  assert.equal(r.riskScore, 0);
  assert.equal(r.signal, 'NEUTRAL');
  assert.ok(r.riskScore < 20);
  assert.equal(r.reasons.length, 0);
  assert.equal(r.mitigations.length, 2); // verified socials + smart money accumulating
});

/* ── Signal thresholds ─────────────────────────────────────────────────── */

test('signal thresholds map exactly per spec', () => {
  assert.equal(signalForScore(100), 'AVOID');
  assert.equal(signalForScore(80), 'AVOID');
  assert.equal(signalForScore(79), 'HIGH_RISK');
  assert.equal(signalForScore(60), 'HIGH_RISK');
  assert.equal(signalForScore(59), 'WATCH');
  assert.equal(signalForScore(40), 'WATCH');
  assert.equal(signalForScore(39), 'CONSIDER');
  assert.equal(signalForScore(20), 'CONSIDER');
  assert.equal(signalForScore(19), 'NEUTRAL');
  assert.equal(signalForScore(0), 'NEUTRAL');
});

/* ── Edge behavior ─────────────────────────────────────────────────────── */

test('score clamps at 100 when everything is on fire', () => {
  const worst: TokenAnalysis = structuredClone(FIXTURE_AVOID);
  worst.mint = {
    mintAuthorityActive: true,
    freezeAuthorityActive: true,
    metadataMutable: true,
    isToken2022: true,
    transferFeeBps: 2500,
    feeAuthorityActive: true,
    permanentDelegateActive: false,
    transferHookActive: false,
    defaultAccountFrozen: false,
    nonTransferable: false,
  };
  worst.market = {
    ...worst.market!,
    marketCapEur: 40_000,
    liquidityEur: 5_000,
    sellSimulation: { ok: false, slippagePct: 90 },
  };
  worst.behavior = {
    volumeSpikeFlatPrice: true,
    manySmallBuysOneHugeSell: true,
    mcapSpikeNoOrganicVolume: true,
    deployerLinkedSelling: true,
    abnormalEarlyVolume: true,
  };
  worst.identity = { ...worst.identity, ageMinutes: 5 };
  worst.deployer = { priorRugs: 3, fundingSource: 'known_rugger', priorLaunches: null, priorDeadLaunches: null, graduatedLaunches: null };
  worst.holders = { holderCount: 900, top5Pct: 91, top10Pct: 95, largestNonLpWalletPct: 55, bundledLaunchPct: 60, smartMoneyPct: null, devHoldsPct: null };
  const r = scoreToken(worst);
  assert.equal(r.riskScore, 100);
  assert.equal(r.signal, 'AVOID');
});

test('nulls award zero points and become data gaps (never fake a score)', () => {
  const sparse: TokenAnalysis = {
    ...structuredClone(FIXTURE_NEUTRAL),
    mint: null,
    behavior: null,
    deployer: null,
    socials: null,
    smartMoney: null,
  };
  const r = scoreToken(sparse);
  assert.equal(r.insufficientData, false); // market + holders still present
  assert.equal(r.riskScore, 0);
  assert.ok(r.dataGaps.some((g) => /mint data unavailable/i.test(g)));
  assert.ok(r.dataGaps.some((g) => /Deployer wallet history unavailable/i.test(g)));
});

test('insufficientData flags when mint, market AND holders are all missing', () => {
  const empty: TokenAnalysis = {
    ...structuredClone(FIXTURE_NEUTRAL),
    mint: null,
    market: null,
    holders: null,
  };
  const r = scoreToken(empty);
  assert.equal(r.insufficientData, true);
});

test('mitigations are capped at -15 and cannot drag a risky token below its floor', () => {
  const risky: TokenAnalysis = structuredClone(FIXTURE_AVOID);
  risky.socials = { website: 'https://x.example', twitter: 'https://x.com/x', telegram: null, verified: true }; // -5 (replaces +10 noSocials)
  risky.smartMoney = { accumulating: true, exiting: false, walletCount: 9 }; // -10
  const r = scoreToken(risky);
  // 90 - 10 (noSocials gone) = 80 positives, minus capped -15 = 65
  assert.equal(r.riskScore, 65);
  assert.equal(r.signal, 'HIGH_RISK');
  const totalMitigation = r.mitigations.reduce((s, m) => s + m.points, 0);
  assert.ok(totalMitigation >= -15 || r.riskScore === 80 + Math.max(totalMitigation, -15) - 15);
});

test('Token-2022 very-high fee outranks the high-fee tier (replaces, not additive)', () => {
  const feeToken: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  feeToken.mint = { ...feeToken.mint!, isToken2022: true, transferFeeBps: 2500 };
  feeToken.socials = null; // avoid mitigation noise
  feeToken.smartMoney = null;
  const r = scoreToken(feeToken);
  assert.equal(r.riskScore, 15);
  assert.ok(r.reasons.some((x) => /25\.0% — very high/.test(x.text)));
  assert.equal(r.reasons.length, 1);
});

test('launchpad factors: curve + brand-new + early top-wallet concentration → 30', () => {
  const fresh: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  fresh.identity = { ...fresh.identity, ageMinutes: 4 };
  fresh.launch = { platform: 'pump.fun', bondingCurveComplete: false, bannedOnPlatform: false, replyCount: null };
  fresh.socials = null; // mute mitigations for exact arithmetic
  fresh.smartMoney = null;
  fresh.holders = { ...fresh.holders!, top10Pct: 34 };
  const r = scoreToken(fresh);
  // +10 bonding curve, +10 brand-new, +10 early top-10 concentration (34% ≥ 32% while on curve)
  assert.equal(r.riskScore, 30);
  assert.equal(r.signal, 'CONSIDER');
  assert.ok(r.reasons.some((x) => /bonding curve/i.test(x.text)));
  assert.ok(r.reasons.some((x) => /Brand-new launch/.test(x.text)));
  assert.ok(r.reasons.some((x) => /already hold/.test(x.text)));
});

test('early whale wallet (≥5% on the curve) fires; same wallet is fine after graduation', () => {
  const early: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  early.identity = { ...early.identity, ageMinutes: 200 }; // not brand-new: isolate the whale factor
  early.socials = null;
  early.smartMoney = null;
  early.holders = { ...early.holders!, largestNonLpWalletPct: 8, top10Pct: 12 };
  early.launch = { platform: 'pump.fun', bondingCurveComplete: false, bannedOnPlatform: false, replyCount: null };
  const onCurve = scoreToken(early);
  assert.ok(onCurve.reasons.some((x) => /dev\/sniper dump risk/.test(x.text)));
  const graduated = structuredClone(early);
  graduated.launch = { platform: 'pump.fun', bondingCurveComplete: true, bannedOnPlatform: false, replyCount: null };
  assert.ok(!scoreToken(graduated).reasons.some((x) => /dev\/sniper dump risk/.test(x.text)));
});

test('platform-banned coins take +30 and cannot look clean', () => {
  const banned: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  banned.launch = { platform: 'pump.fun', bondingCurveComplete: true, bannedOnPlatform: true, replyCount: null };
  banned.socials = null;
  banned.smartMoney = null;
  const r = scoreToken(banned);
  assert.equal(r.riskScore, 30);
  assert.ok(r.reasons.some((x) => /Banned/.test(x.text)));
});

test('launch factors never fire when the launchpad is unknown (fixtures unchanged)', () => {
  assert.equal(scoreToken(FIXTURE_NEUTRAL).riskScore, 0); // launch: null → no launchpad points
});

test('Token-2022 trap extensions (permanent delegate / hook / frozen / soulbound) max out risk', () => {
  const trap: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  trap.socials = null;
  trap.smartMoney = null;
  trap.mint = {
    ...trap.mint!,
    isToken2022: true,
    permanentDelegateActive: true, // +30
    transferHookActive: true, // +20
    defaultAccountFrozen: true, // +25
    nonTransferable: true, // +30
  };
  const r = scoreToken(trap);
  assert.equal(r.riskScore, 100); // 105 clamped
  assert.equal(r.signal, 'AVOID');
  assert.ok(r.reasons.some((x) => /seize tokens/i.test(x.text)));
  assert.ok(r.reasons.some((x) => /NON-TRANSFERABLE/i.test(x.text)));
});

test('serial deployer: many prior dead launches triggers +15', () => {
  const serial: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  serial.socials = null;
  serial.smartMoney = null;
  serial.deployer = { priorRugs: null, fundingSource: 'unknown', priorLaunches: 40, priorDeadLaunches: 39, graduatedLaunches: 1 };
  const r = scoreToken(serial);
  assert.equal(r.riskScore, 15);
  assert.ok(r.reasons.some((x) => /Serial launcher/.test(x.text)));
  // A handful of failed coins is common — noted, not condemned.
  serial.deployer = { ...serial.deployer, priorLaunches: 4, priorDeadLaunches: 4, graduatedLaunches: 0 };
  assert.equal(scoreToken(serial).riskScore, 5);
});

/* ── Quality scorer (the positive axis) ────────────────────────────────── */

test('QUOKKA quality: clean + smart money + burned LP + healthy holders → 100', () => {
  const q = scoreQuality(FIXTURE_NEUTRAL);
  assert.equal(q.qualityScore, 100); // 20+10+5+15+10+10+10+10+5+5 = 100 exactly
  assert.equal(q.insufficientData, false);
  assert.ok(q.reasons.some((x) => /Smart-money/.test(x.text)));
  assert.ok(q.reasons.some((x) => /LP burned/.test(x.text)));
});

test('RUGKING quality stays low (20) — bad coins cannot fake quality', () => {
  const q = scoreQuality(FIXTURE_AVOID);
  assert.equal(q.qualityScore, 20); // holders 3100 (+5), liq depth 20% (+10), organic volume (+5)
});

test('quality reports insufficientData when nothing was fetchable', () => {
  const empty: TokenAnalysis = {
    ...structuredClone(FIXTURE_NEUTRAL),
    mint: null,
    market: null,
    holders: null,
  };
  const q = scoreQuality(empty);
  assert.equal(q.insufficientData, true);
  assert.equal(q.qualityScore, 0);
});

test('tracked smart-money wallets add quality (no double count with GMGN flow)', () => {
  const t: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  t.smartMoney = { accumulating: false, exiting: false, walletCount: 0 }; // GMGN axis silent
  t.holders = { ...t.holders!, smartMoneyPct: 18 };
  const q = scoreQuality(t);
  assert.ok(q.reasons.some((x) => /Your tracked wallets hold 18\.0%/.test(x.text)));
  // With GMGN accumulating, tracked-wallet points must NOT stack:
  const both: TokenAnalysis = structuredClone(t);
  both.smartMoney = { accumulating: true, exiting: false, walletCount: 6 };
  const q2 = scoreQuality(both);
  assert.ok(!q2.reasons.some((x) => /tracked wallets/.test(x.text)));
});

test('proven deployer track record adds quality; poor record does not', () => {
  const proven: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  proven.deployer = { ...proven.deployer!, priorLaunches: 4, priorDeadLaunches: 1, graduatedLaunches: 3 };
  assert.ok(scoreQuality(proven).reasons.some((x) => /3\/4 prior launches graduated/.test(x.text)));
  const poor: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  poor.deployer = { ...poor.deployer!, priorLaunches: 4, priorDeadLaunches: 3, graduatedLaunches: 1 };
  assert.ok(!scoreQuality(poor).reasons.some((x) => /prior launches graduated/.test(x.text)));
});

test('narrative matcher tags name/symbol hits; informational only', () => {
  assert.deepEqual(matchNarratives('Grok Agent Coin', 'GAI'), ['AI']);
  assert.deepEqual(matchNarratives('quokka', 'QUOKKA'), []);
  assert.ok(matchNarratives('TrumpWifHat', 'TWH').includes('Political'));
});

/* ── 💎 gem background check ───────────────────────────────────────────── */

test('gem check: QUOKKA passes every gate', () => {
  const v = gemBackgroundCheck(FIXTURE_NEUTRAL, scoreToken(FIXTURE_NEUTRAL), scoreQuality(FIXTURE_NEUTRAL));
  assert.equal(v.gem, true);
  assert.equal(v.blockers.length, 0);
});

test('gem check: a coin still on the bonding curve is NEVER a gem (dev can dump)', () => {
  const onCurve: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  onCurve.launch = { platform: 'pump.fun', bondingCurveComplete: false, bannedOnPlatform: false, replyCount: 50 };
  onCurve.deployer = { ...onCurve.deployer!, priorLaunches: 0, priorDeadLaunches: 0 };
  const v = gemBackgroundCheck(onCurve, scoreToken(onCurve), scoreQuality(onCurve));
  assert.equal(v.gem, false);
  assert.ok(v.blockers.some((b) => /bonding curve/.test(b)));
});

test('gem check: a whale wallet (>10%) blocks gem grade even when everything else is clean', () => {
  const whale: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  whale.holders = { ...whale.holders!, largestNonLpWalletPct: 22 };
  const v = gemBackgroundCheck(whale, scoreToken(whale), scoreQuality(whale));
  assert.equal(v.gem, false);
  assert.ok(v.blockers.some((b) => /22\.0%/.test(b)));
});

test('gem check: RUGKING is blocked on multiple gates', () => {
  const v = gemBackgroundCheck(FIXTURE_AVOID, scoreToken(FIXTURE_AVOID), scoreQuality(FIXTURE_AVOID));
  assert.equal(v.gem, false);
  assert.ok(v.blockers.length >= 3); // risk gate, LP not secured, whale wallet
});

/* ── King Grade (the 0–100% display) ───────────────────────────────────── */

test('King Grade: QUOKKA grades 98% GEM GRADE (only deployer history unchecked)', () => {
  const kg = computeKingGrade(FIXTURE_NEUTRAL, scoreToken(FIXTURE_NEUTRAL), scoreQuality(FIXTURE_NEUTRAL));
  // safety 100·0.5 + quality 100·0.3 + coverage 90%·0.2 = 98; gem passed → uncapped
  assert.equal(kg.grade, 98);
  assert.equal(kg.label, 'GEM GRADE');
  assert.equal(kg.caps.length, 0);
});

test('King Grade: RUGKING sits at/below the 10% trap ceiling (band-ranked, AVOID)', () => {
  const kg = computeKingGrade(FIXTURE_AVOID, scoreToken(FIXTURE_AVOID), scoreQuality(FIXTURE_AVOID));
  assert.ok(kg.grade !== null && kg.grade <= 10, `expected ≤10, got ${kg.grade}`);
  assert.equal(kg.label, 'AVOID');
  assert.ok(kg.caps.some((c) => /confirmed trap/.test(c)));
});

test('King Grade: band-ranking spreads two same-ceiling fresh coins apart', () => {
  // Both still on the bonding curve (ceiling 40) but different market-cap
  // traction → they must NOT collapse to the same grade.
  const mk = (mcapEur: number, curveProgressPct: number): TokenAnalysis => {
    const t = structuredClone(FIXTURE_NEUTRAL);
    t.identity = { ...t.identity, ageMinutes: 14 * 60 };
    t.launch = { platform: 'pump.fun', bondingCurveComplete: false, bannedOnPlatform: false, curveProgressPct };
    t.activity = null; // otherwise quality is already at its maximum
    t.market = { ...t.market!, marketCapEur: mcapEur, lpStatus: 'unknown' };
    t.socials = null;
    t.smartMoney = null;
    t.holders = null; // low enough that the ceiling's easing can't round them together
    return t;
  };
  const low = mk(2_000, 1);
  const high = mk(22_000, 90);
  const gLow = computeKingGrade(low, scoreToken(low), scoreQuality(low)).grade ?? 0;
  const gHigh = computeKingGrade(high, scoreToken(high), scoreQuality(high)).grade ?? 0;
  assert.ok(gHigh > gLow, `traction should rank higher: ${gHigh} vs ${gLow}`);
  assert.ok(gHigh <= 40 && gLow <= 40, 'both stay under the bonding-curve ceiling');
});

test('King Grade: WIFCAT lands mid-field (59% MIXED) — real differentiation', () => {
  const old: TokenAnalysis = structuredClone(FIXTURE_WATCH);
  old.identity.ageMinutes = 4 * 1440; // past the hours when no grade is given
  const kg = computeKingGrade(old, scoreToken(old), scoreQuality(old));
  // safety 65·0.5=32.5 + quality 35·0.3=10.5 + coverage 90%·0.2=18 → 61, eased to 59 under the 79 ceiling
  assert.equal(kg.grade, 59);
  assert.equal(kg.label, 'MIXED');
});

test('King Grade: partial data caps at 50% — a coin cannot look good unscanned', () => {
  const partial: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  partial.holders = null; // holders unverified
  const kg = computeKingGrade(partial, scoreToken(partial), scoreQuality(partial));
  assert.ok(kg.grade !== null && kg.grade <= 50);
  assert.ok(kg.caps.some((c) => /not verified yet/.test(c)));
});

test('King Grade: on the bonding curve caps at 40% no matter how clean', () => {
  const curve: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  curve.launch = { platform: 'pump.fun', bondingCurveComplete: false, bannedOnPlatform: false, replyCount: 100 };
  curve.deployer = { ...curve.deployer!, priorLaunches: 3, priorDeadLaunches: 0, graduatedLaunches: 3 };
  const kg = computeKingGrade(curve, scoreToken(curve), scoreQuality(curve));
  assert.ok(kg.grade !== null && kg.grade <= 40);
  assert.ok(kg.caps.some((c) => /bonding curve/.test(c)));
});

test('King Grade: 80%+ unreachable without a passed background check', () => {
  const noGem: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  noGem.market = { ...noGem.market!, lpStatus: 'locked' }; // still fine…
  noGem.holders = { ...noGem.holders!, largestNonLpWalletPct: 12 }; // …but whale gate fails the gem check
  const kg = computeKingGrade(noGem, scoreToken(noGem), scoreQuality(noGem));
  assert.ok(kg.grade !== null && kg.grade <= 79);
  assert.ok(kg.caps.some((c) => /background check/.test(c)));
});

/* ── Dev holdings & 👁 watch alerts ────────────────────────────────────── */

test('dev wallet holding ≥5% adds risk and blocks gem grade above 10%', () => {
  const devCoin: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  devCoin.holders = { ...devCoin.holders!, devHoldsPct: 12 };
  const r = scoreToken(devCoin);
  assert.ok(r.reasons.some((x) => /Dev wallet holds 12\.0%/.test(x.text)));
  const v = gemBackgroundCheck(devCoin, r, scoreQuality(devCoin));
  assert.equal(v.gem, false);
  assert.ok(v.blockers.some((b) => /Dev wallet holds/.test(b)));
});

test('watch alerts: dev selling, liquidity collapse and grade collapse all fire', () => {
  const baseline = {
    at: 0,
    grade: 85,
    liquidityEur: 100_000,
    marketCapEur: 500_000,
    lpStatus: 'burned' as const,
    devHoldsPct: 6,
    largestNonLpWalletPct: 5,
  };
  const rugged = {
    at: 1,
    grade: 30, // −55 ≥ 20 → grade-collapse
    liquidityEur: 20_000, // −80% ≥ 50% → liquidity-drop
    marketCapEur: 100_000, // −80% ≥ 60% → mcap-drop
    lpStatus: 'unlocked' as const, // burned → unlocked → lp-unsecured
    devHoldsPct: 0.5, // −5.5pts ≥ 2 → dev-selling
    largestNonLpWalletPct: 5,
  };
  const kinds = computeWatchAlerts(baseline, rugged).map((a) => a.kind).sort();
  assert.deepEqual(kinds, ['dev-selling', 'grade-collapse', 'liquidity-drop', 'lp-unsecured', 'mcap-drop']);
});

test('watch alerts: healthy coin fires nothing; unknown data never alerts', () => {
  const baseline = {
    at: 0,
    grade: 85,
    liquidityEur: 100_000,
    marketCapEur: 500_000,
    lpStatus: 'burned' as const,
    devHoldsPct: 6,
    largestNonLpWalletPct: 5,
  };
  const healthy = { ...baseline, at: 1, grade: 80, liquidityEur: 90_000, marketCapEur: 600_000 };
  assert.equal(computeWatchAlerts(baseline, healthy).length, 0);
  const unknown = { at: 1, grade: null, liquidityEur: null, marketCapEur: null, lpStatus: 'unknown' as const, devHoldsPct: null, largestNonLpWalletPct: null };
  assert.equal(computeWatchAlerts(baseline, unknown).length, 0);
});

/* ── 🚩 Rug potential (the pre-buy verdict) ────────────────────────────── */

test('rug potential: RUGKING is HIGH (freeze + mint + deployer-held LP)', () => {
  const r = assessRugPotential(FIXTURE_AVOID, scoreToken(FIXTURE_AVOID));
  assert.equal(r.verdict, 'HIGH');
  assert.ok(r.vectors.some((v) => /liquidity can be pulled in one transaction/i.test(v)));
  assert.ok(r.vectors.some((v) => /Supply can be inflated/.test(v)));
});

test('rug potential: QUOKKA is LOW... but never claims safe wording', () => {
  const r = assessRugPotential(FIXTURE_NEUTRAL, scoreToken(FIXTURE_NEUTRAL));
  assert.equal(r.verdict, 'LOW');
  assert.equal(r.vectors.length, 0);
});

test('rug potential: one open vector → POSSIBLE; two → HIGH', () => {
  const one: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  one.market = { ...one.market!, lpStatus: 'unlocked' };
  assert.equal(assessRugPotential(one, scoreToken(one)).verdict, 'POSSIBLE');

  const two: TokenAnalysis = structuredClone(one);
  two.holders = { ...two.holders!, devHoldsPct: 9 }; // unlocked LP + positioned dev
  assert.equal(assessRugPotential(two, scoreToken(two)).verdict, 'HIGH');
});

test('rug potential: missing checks → UNVERIFIED, never LOW', () => {
  const partial: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  partial.market = { ...partial.market!, lpStatus: 'unknown' };
  const r = assessRugPotential(partial, scoreToken(partial));
  assert.equal(r.verdict, 'UNVERIFIED');
  assert.ok(r.unverified.includes('LP burn/lock status'));
});

/* ── 💀 Already-rugged / dumping detection (the losses this prevents) ──── */

const withMarket = (patch: Partial<NonNullable<TokenAnalysis['market']>>): TokenAnalysis => {
  const t = structuredClone(FIXTURE_NEUTRAL);
  t.market = { ...t.market!, ...patch };
  return t;
};

test('live state: price collapsed 24h → DEAD (already rugged)', () => {
  const r = assessLiveState(withMarket({ priceChange24h: -88 }).market);
  assert.equal(r.state, 'DEAD');
  assert.ok(r.reasons.some((x) => /already collapsed/.test(x)));
});

test('live state: liquidity pulled → DEAD even with clean structure', () => {
  const dead = withMarket({ liquidityEur: 300, marketCapEur: 250_000 });
  assert.equal(assessLiveState(dead.market).state, 'DEAD');
  // …and it must be scored/graded as such despite QUOKKA's perfect structure:
  const kg = computeKingGrade(dead, scoreToken(dead), scoreQuality(dead));
  assert.ok(kg.grade !== null && kg.grade <= 10, `corpse must not grade well, got ${kg.grade}`);
  assert.equal(gemBackgroundCheck(dead, scoreToken(dead), scoreQuality(dead)).gem, false);
});

test('live state: -45% in 1h → DUMPING; sells dominating → DUMPING', () => {
  assert.equal(assessLiveState(withMarket({ priceChange1h: -45 }).market).state, 'DUMPING');
  assert.equal(assessLiveState(withMarket({ buys1h: 5, sells1h: 40 }).market).state, 'DUMPING');
});

test('live state: healthy momentum → HEALTHY; missing momentum → UNKNOWN (never healthy)', () => {
  assert.equal(assessLiveState(withMarket({ priceChange1h: 12, priceChange24h: 40 }).market).state, 'HEALTHY');
  assert.equal(assessLiveState(withMarket({}).market).state, 'UNKNOWN'); // fixtures have null momentum
  assert.equal(assessLiveState(null).state, 'UNKNOWN');
});

test('gem check: unverified DEV HOLDINGS on a launchpad coin blocks gem grade', () => {
  const t = structuredClone(FIXTURE_NEUTRAL);
  t.launch = { platform: 'pump.fun', bondingCurveComplete: true, bannedOnPlatform: false, replyCount: 30 };
  t.deployer = { ...t.deployer!, priorLaunches: 2, priorDeadLaunches: 0, graduatedLaunches: 2 };
  t.holders = { ...t.holders!, devHoldsPct: null }; // NOT checked
  const v = gemBackgroundCheck(t, scoreToken(t), scoreQuality(t));
  assert.equal(v.gem, false);
  assert.ok(v.blockers.some((b) => /Dev wallet holdings not verified/.test(b)));
});

test('a dumping coin can never be a gem, however clean its structure', () => {
  const t = withMarket({ priceChange1h: -55 });
  const v = gemBackgroundCheck(t, scoreToken(t), scoreQuality(t));
  assert.equal(v.gem, false);
  assert.ok(v.blockers.some((b) => /Dumping right now/.test(b)));
});

/* ── ↩ Exit reality (position sizing) ──────────────────────────────────── */

test('exit reality: thin pool caps position size; deep pool allows more', () => {
  const thin = assessExitReality({ ...FIXTURE_NEUTRAL.market!, liquidityEur: 8_000 }, FIXTURE_NEUTRAL.mint);
  const deep = assessExitReality({ ...FIXTURE_NEUTRAL.market!, liquidityEur: 500_000 }, FIXTURE_NEUTRAL.mint);
  assert.ok(thin.maxToleratedUsd !== null && deep.maxToleratedUsd !== null);
  assert.ok(deep.maxToleratedUsd! > thin.maxToleratedUsd! * 10, 'deeper pool must allow much larger exits');
  // $8k pool: ~2% of a $4k reserve ≈ low hundreds max at 5% impact
  assert.ok(thin.maxToleratedUsd! < 500, `thin pool ceiling too high: ${thin.maxToleratedUsd}`);
});

test('exit reality: unusably thin pool is called out; unknown liquidity never guesses', () => {
  const dust = assessExitReality({ ...FIXTURE_NEUTRAL.market!, liquidityEur: 400 }, FIXTURE_NEUTRAL.mint);
  assert.match(dust.note, /Dangerously thin/);
  const unknown = assessExitReality({ ...FIXTURE_NEUTRAL.market!, liquidityEur: null }, FIXTURE_NEUTRAL.mint);
  assert.equal(unknown.maxToleratedUsd, null);
  assert.match(unknown.note, /cannot be estimated/);
});

test('exit reality: Token-2022 transfer fee is added to the exit cost', () => {
  const taxed = assessExitReality(
    { ...FIXTURE_NEUTRAL.market!, liquidityEur: 500_000 },
    { ...FIXTURE_NEUTRAL.mint!, isToken2022: true, transferFeeBps: 500 },
  );
  assert.equal(taxed.transferFeePct, 5);
  assert.ok(taxed.refPositionImpactPct !== null && taxed.refPositionImpactPct >= 5, 'fee must be included');
});

/* ── 📊 Outcome ledger (does the scanner work?) ────────────────────────── */

test('outcome ledger: classifies rugged / faded / survived / winner', () => {
  assert.equal(classifyOutcome(100_000, 5_000, false), 'RUGGED'); // -95%
  assert.equal(classifyOutcome(100_000, 50_000, false), 'FADED'); // -50%
  assert.equal(classifyOutcome(100_000, 95_000, false), 'SURVIVED');
  assert.equal(classifyOutcome(100_000, 300_000, false), 'WINNER'); // 3x
  assert.equal(classifyOutcome(100_000, 999_999, true), 'RUGGED'); // dead overrides
  assert.equal(classifyOutcome(null, 100, false), 'PENDING'); // no baseline → no claim
});

test('outcome ledger: accuracy report groups by grade band and computes survival', () => {
  const acc = computeAccuracy([
    { address: 'a', symbol: 'A', gradedAt: 1, grade: 85, rugVerdict: 'LOW', baselineMcap: 1, outcome: 'WINNER' },
    { address: 'b', symbol: 'B', gradedAt: 1, grade: 82, rugVerdict: 'LOW', baselineMcap: 1, outcome: 'RUGGED' },
    { address: 'c', symbol: 'C', gradedAt: 1, grade: 20, rugVerdict: 'HIGH', baselineMcap: 1, outcome: 'RUGGED' },
    { address: 'd', symbol: 'D', gradedAt: 1, grade: 50, rugVerdict: 'POSSIBLE', baselineMcap: 1 }, // pending
  ]);
  const gem = acc.bands.find((b) => b.band.startsWith('80'))!;
  assert.equal(gem.total, 2);
  assert.equal(gem.survivalPct, 50); // 1 of 2 rugged
  const weak = acc.bands.find((b) => b.band.startsWith('0'))!;
  assert.equal(weak.survivalPct, 0);
  assert.equal(acc.pending, 1);
  assert.equal(acc.totalChecked, 3);
});

/* ── 🧭 One scale, one direction (the "55 is risky but 80 is good?" bug) ── */

test('grade bands are ordered high→low and every band carries a blurb', () => {
  for (let i = 1; i < GRADE_META.length; i++) {
    assert.ok(GRADE_META[i].min < GRADE_META[i - 1].min, 'GRADE_META must descend');
  }
  for (const b of GRADE_META) {
    assert.ok(b.blurb.length > 10, `band ${b.label} needs a blurb`);
    // No band may describe itself with the OLD inverted vocabulary.
    assert.ok(!/^low risk|^mild risk/i.test(b.blurb), `band ${b.label} uses inverted wording`);
  }
});

test('gradeBlurb / gradeLabel read the same direction as the number', () => {
  assert.equal(gradeLabel(95), 'GEM GRADE');
  assert.equal(gradeLabel(5), 'AVOID');
  assert.equal(gradeLabel(null), 'NO DATA');
  assert.notEqual(gradeBlurb(95), gradeBlurb(5)); // the two extremes must not read alike
  assert.match(gradeBlurb(5), /red flag|scam|rug/i); // low grade = danger
  assert.match(gradeBlurb(95), /still speculative|never/i); // high grade never claims "safe"
  assert.match(gradeBlurb(null), /not enough/i);
});

test('the "hide risky" cut-off is expressed as a grade, not an inverted score', () => {
  // A coin at the cut-off must label into the MIXED band or better — if this
  // ever flips, the toggle and the % on the row would disagree again.
  assert.equal(gradeLabel(LIVE_FEED.safeMinGrade), 'MIXED');
  assert.equal(gradeLabel(LIVE_FEED.safeMinGrade - 1), 'WEAK');
});

/* ── 🔗 Link shapes (the "dextools does nothing" bug) ───────────────────── */

test('mint links are recognised on every supported site', () => {
  assert.equal(matchFirst(MINT_HREF_RES, '/sol/token/So11111111111111111111111111111111111111112'), 'So11111111111111111111111111111111111111112');
  assert.equal(matchFirst(MINT_HREF_RES, 'https://pump.fun/coin/So11111111111111111111111111111111111111112'), 'So11111111111111111111111111111111111111112');
  assert.equal(matchFirst(MINT_HREF_RES, 'https://solscan.io/token/So11111111111111111111111111111111111111112'), 'So11111111111111111111111111111111111111112');
  assert.equal(matchFirst(MINT_HREF_RES, '/about/faq'), null);
});

test('DEXTools pair-explorer links are recognised as POOLS, never as mints', () => {
  const pair = 'So11111111111111111111111111111111111111112';
  const href = `/app/en/solana/pair-explorer/${pair}?t=1`;
  // The bug: this shape matched nothing, so DEXTools pages scanned zero coins.
  assert.equal(matchFirst(PAIR_HREF_RES, href), pair);
  // And it must NOT be mistaken for a mint — scanning a pool address as a token
  // returns garbage.
  assert.equal(matchFirst(MINT_HREF_RES, href), null);
  assert.equal(matchFirst(PAIR_HREF_RES, `https://dexscreener.com/solana/${pair}`), pair);
});

test('pair links are only followed on Solana routes', () => {
  assert.equal(pairLinksAreSolana('www.dextools.io', '/app/en/solana/live-new-pairs'), true);
  assert.equal(pairLinksAreSolana('www.dextools.io', '/app/solana/live-new-pairs'), true);
  assert.equal(pairLinksAreSolana('www.dextools.io', '/app/en/ether/live-new-pairs'), false);
  assert.equal(pairLinksAreSolana('gmgn.ai', '/sol/token/abc'), true); // non-dextools carries its own chain
});

/* ── 🔍 Full-audit regressions: each test pins a bug that cost real money ── */

test('AUDIT: a live MINT AUTHORITY can never pass as a gem, however low the risk score', () => {
  // The bug: +25 for the authority, minus mitigations, landed at risk 10 —
  // under the gate — and the coin pulsed gold as a 💎 with a desktop alert.
  const t: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  t.mint = { ...t.mint!, mintAuthorityActive: true };
  const r = scoreToken(t);
  assert.ok(r.riskScore <= LIVE_FEED.notifyMaxScore, 'precondition: score alone would have let it through');
  const v = gemBackgroundCheck(t, r, scoreQuality(t));
  assert.equal(v.gem, false);
  assert.ok(v.blockers.some((b) => /Mint authority is ACTIVE/.test(b)));
});

test('AUDIT: unverified authorities, freeze authority and honeypots also block the gem', () => {
  const unknown: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  unknown.mint = { ...unknown.mint!, mintAuthorityActive: null };
  assert.equal(gemBackgroundCheck(unknown, scoreToken(unknown), scoreQuality(unknown)).gem, false);

  const freeze: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  freeze.mint = { ...freeze.mint!, freezeAuthorityActive: true };
  assert.equal(gemBackgroundCheck(freeze, scoreToken(freeze), scoreQuality(freeze)).gem, false);

  const honeypot: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  honeypot.market = { ...honeypot.market!, sellSimulation: { ok: false, slippagePct: null } };
  assert.equal(gemBackgroundCheck(honeypot, scoreToken(honeypot), scoreQuality(honeypot)).gem, false);

  // …and the clean fixture still passes, so the gates aren't just "block everything".
  assert.equal(gemBackgroundCheck(FIXTURE_NEUTRAL, scoreToken(FIXTURE_NEUTRAL), scoreQuality(FIXTURE_NEUTRAL)).gem, true);
});

test('AUDIT: a liquidity POOL is not a whale — program-owned vaults are excluded', () => {
  const W = SYSTEM_PROGRAM;
  const conc = computeConcentration(
    [
      // PumpSwap / Meteora / Orca vault: owned by a per-pool PDA that no static
      // list contains. It used to be reported as "a single wallet holds 70%".
      { address: 'vault', amount: 700, owner: 'poolPda', ownerProgram: 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA' },
      { address: 'a1', amount: 40, owner: 'alice', ownerProgram: W },
      { address: 'b1', amount: 30, owner: 'bob', ownerProgram: W },
    ],
    1000,
    new Set(),
  )!;
  near(conc.largestWalletPct, 4); // alice, not the pool
  near(conc.programHeldPct, 70);
  near(conc.top10Pct, 7);
});

test('AUDIT: a whale splitting across token accounts is summed, burns excluded, unknowns kept', () => {
  const W = SYSTEM_PROGRAM;
  const conc = computeConcentration(
    [
      { address: 'burn', amount: 500, owner: '1nc1nerator11111111111111111111111111111111', ownerProgram: W },
      { address: 'w1', amount: 80, owner: 'whale', ownerProgram: W },
      { address: 'w2', amount: 80, owner: 'whale', ownerProgram: W },
      { address: 'x', amount: 100, owner: null, ownerProgram: null }, // unresolved → still counted
    ],
    1000,
    new Set(['1nc1nerator11111111111111111111111111111111']),
  )!;
  near(conc.largestWalletPct, 16); // 80+80 → one person
  near(conc.burnedPct, 50);
  near(conc.top5Pct, 26); // whale 16 + unresolved 10: when unsure, never hide concentration
});

test('AUDIT: Token-2022 fee = the WORSE of current and scheduled; exact amounts preferred', () => {
  assert.equal(effectiveTransferFeeBps(0, 5000), 5000); // 0% now, 50% scheduled → it's a 50% trap
  assert.equal(effectiveTransferFeeBps(300, 0), 300);
  assert.equal(effectiveTransferFeeBps(null, null), null);
  assert.equal(uiAmountOf({ uiAmountString: '1000000000.123456', uiAmount: null }), 1000000000.123456);
  assert.equal(uiAmountOf({ uiAmount: 42 }), 42);
  assert.equal(uiAmountOf({}), null);
});

test('AUDIT: a live fee authority / heavy transfer tax is a RUG vector, not just a cost', () => {
  const feeAuth: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  feeAuth.mint = { ...feeAuth.mint!, isToken2022: true, transferFeeBps: 0, feeAuthorityActive: true };
  const r1 = assessRugPotential(feeAuth, scoreToken(feeAuth));
  assert.notEqual(r1.verdict, 'LOW');
  assert.ok(r1.vectors.some((v) => /tax can be raised/.test(v)));

  const taxed: TokenAnalysis = structuredClone(FIXTURE_NEUTRAL);
  taxed.mint = { ...taxed.mint!, isToken2022: true, transferFeeBps: 3000, feeAuthorityActive: false };
  assert.equal(assessRugPotential(taxed, scoreToken(taxed)).verdict, 'HIGH');
});

test('AUDIT: watch alerts fire on the transition INTO dumping / dead — early, and only once', () => {
  const base = { at: 0, grade: 60, liquidityEur: 100_000, marketCapEur: 500_000, lpStatus: 'burned' as const, devHoldsPct: 0, largestNonLpWalletPct: 3 };
  const dumping = computeWatchAlerts({ ...base, liveState: 'HEALTHY' }, { ...base, at: 1, liveState: 'DUMPING' });
  assert.ok(dumping.some((a) => a.kind === 'dumping'));
  const dead = computeWatchAlerts({ ...base, liveState: 'DUMPING' }, { ...base, at: 1, liveState: 'DEAD' });
  assert.ok(dead.some((a) => a.kind === 'dead'));
  // Already dumping when you started watching → you knew; no alert spam.
  assert.equal(computeWatchAlerts({ ...base, liveState: 'DUMPING' }, { ...base, at: 1, liveState: 'DUMPING' }).length, 0);
  // Snapshots stored before liveState existed must not crash or alert.
  assert.equal(computeWatchAlerts(base, { ...base, at: 1 }).length, 0);
});

test('AUDIT: Jupiter sell quote — fraction → percent, no route → unknown (never "honeypot")', () => {
  assert.deepEqual(parseSellQuote({ outAmount: '12345', priceImpactPct: '0.0123', routePlan: [{}] }, 100), {
    priceImpactPct: 1.2,
    sizeUsd: 100,
  });
  assert.equal(parseSellQuote({ error: 'Could not find any route', errorCode: 'COULD_NOT_FIND_ANY_ROUTE' }, 100), null);
  assert.equal(parseSellQuote(null, 100), null);
  assert.equal(parseSellQuote({ outAmount: '0', priceImpactPct: '0', routePlan: [{}] }, 100), null);
  // $100 at $0.0001 = 1,000,000 tokens; 6 decimals → 1e12 base units, exact.
  assert.equal(rawAmountFor(100, 0.0001, 6), '1000000000000');
  assert.equal(rawAmountFor(100, 0, 6), null);
  // 18 decimals must not overflow into exponent notation.
  assert.match(rawAmountFor(1, 1, 18)!, /^1000000000000000000$/);
});

/* ── 🏔 Long-hold radar ("staying power") ─────────────────────────────── */

const DAY = 86_400;
function mkCandles(closes: number[], vol = 120_000): Candle[] {
  return closes.map((c, i) => ({ t: 1_700_000_000 + i * DAY, o: i ? closes[i - 1] : c, h: c * 1.05, l: c * 0.95, c, v: vol }));
}
// Pumped 5×, crashed 67%, then recovered with steady higher lows — the shape
// every long-term survivor has (BONK fell 96% and came back).
const SURVIVOR = mkCandles([
  1, 1.5, 2.2, 3, 4, 5, 4.8, 4, 3, 2.2, 1.8, 1.9, 2.1, 2.3, 2.4,
  2.6, 2.8, 3.0, 3.1, 3.3, 3.4, 3.5, 3.7, 3.8, 3.9, 4.0, 4.1, 4.2, 4.3, 4.4,
]);
const goodInputs = (over: Partial<LongHoldInputs> = {}): LongHoldInputs => ({
  ageDays: 30,
  candles: SURVIVOR,
  ...over,
});
const lh = (a: TokenAnalysis, x: LongHoldInputs) => assessLongHold(a, scoreToken(a), x);
const survivorCoin = (): TokenAnalysis => {
  const t = structuredClone(FIXTURE_NEUTRAL);
  t.holders = { ...t.holders!, devHoldsPct: 0.4, largestNonLpWalletPct: 1.8, top10Pct: 18 };
  t.holders.holderCount = 18_200;
  t.activity = busy();
  t.market = { ...t.market!, volume24hEur: t.market!.liquidityEur! * 12 }; // normal for a live young coin
  return t;
};

test('LONG-HOLD: a battle-tested survivor with fair distribution is a CANDIDATE', () => {
  const r = lh(survivorCoin(), goodInputs());
  assert.equal(r.tier, 'CANDIDATE', `score ${r.score}, dq ${r.disqualifiers.join(' | ')}`);
  assert.ok(r.score! >= 70);
  assert.equal(r.coreVerified, true);
  assert.ok(r.strengths.some((x) => /shakeout/.test(x)), 'credits surviving the crash');
  assert.ok(r.strengths.some((x) => /higher lows/.test(x)));
  assert.ok(r.strengths.some((x) => /X and Telegram/.test(x)), 'credits full social presence');
  const total = r.pillars.reduce((s, p) => s + p.max, 0);
  assert.equal(total, 100, 'pillars must sum to 100');
});

test('LONG-HOLD: under 3 days old is TOO EARLY — ~80% of launches die in 48h', () => {
  const r = lh(survivorCoin(), goodInputs({ ageDays: 1.5 }));
  assert.equal(r.tier, 'TOO_EARLY');
});

test('LONG-HOLD: heavy volume is fine when real people are there; bots trading with themselves is not', () => {
  const t = survivorCoin();
  t.market = { ...t.market!, volume24hEur: t.market!.liquidityEur! * 30 };
  assert.equal(lh(t, goodInputs()).tier, 'CANDIDATE', '30× volume with 90 real buyers is a busy coin, not wash trading');
  t.activity = busy({ organicBuyers24h: 1 });
  const r = lh(t, goodInputs());
  assert.equal(r.tier, 'NOT_A_HOLD');
  assert.ok(r.disqualifiers.some((d) => /bots trading with themselves/.test(d)));
});

test('LONG-HOLD: a death spiral (90%+ down, still lower lows) is not a hold', () => {
  const closes = Array.from({ length: 30 }, (_, i) => 10 * 0.9 ** i); // steady bleed to ~4% of ATH
  const r = lh(survivorCoin(), goodInputs({ candles: mkCandles(closes) }));
  assert.equal(r.tier, 'NOT_A_HOLD');
  assert.ok(r.disqualifiers.some((d) => /Death spiral/.test(d)));
});

test('LONG-HOLD: a whale, a dev bag or live mint authority each disqualify', () => {
  const whale = survivorCoin();
  whale.holders = { ...whale.holders!, largestNonLpWalletPct: 9 };
  assert.equal(lh(whale, goodInputs()).tier, 'NOT_A_HOLD');
  const dev = survivorCoin();
  dev.holders = { ...dev.holders!, devHoldsPct: 9 };
  assert.equal(lh(dev, goodInputs()).tier, 'NOT_A_HOLD');
  const mint = survivorCoin();
  mint.mint = { ...mint.mint!, mintAuthorityActive: true };
  assert.equal(lh(mint, goodInputs()).tier, 'NOT_A_HOLD');
});

test('LONG-HOLD: a pump with almost no real buyers is called out and scored down', () => {
  const pumped = survivorCoin();
  pumped.market = { ...pumped.market!, priceChange24h: 300 };
  pumped.activity = busy({ organicBuyers24h: 5 });
  const r = lh(pumped, goodInputs());
  assert.ok(r.concerns.some((c) => /artificial pump/.test(c)));
  const clean = lh(survivorCoin(), goodInputs());
  const dm = (x: typeof r) => x.pillars.find((p) => p.key === 'demand')!.score;
  assert.ok(dm(r) < dm(clean));
});

test('LONG-HOLD: missing data can never produce a CANDIDATE', () => {
  const t = survivorCoin();
  t.holders = null;
  t.activity = null;
  const r = lh(t, goodInputs({ candles: null }));
  assert.notEqual(r.tier, 'CANDIDATE');
  assert.equal(r.coreVerified, false);
  assert.ok(r.unverified.length >= 5);
});

test('LONG-HOLD: a $500M coin is ALREADY BIG, not early', () => {
  const big = survivorCoin();
  big.market = { ...big.market!, marketCapEur: 500_000_000, liquidityEur: 20_000_000, volume24hEur: 10_000_000 };
  assert.equal(lh(big, goodInputs()).tier, 'LATE');
});

test('LONG-HOLD maths: drawdown and recovery', () => {
  const p = pricePath(SURVIVOR);
  near(Math.round(p.maxDrawdown * 100) / 100, 0.67);
  assert.ok(p.recoveryFromLow > 2.5 && p.recoveryFromLow < 2.6);
});

test('GeckoTerminal candles: sorted oldest-first, bad rows dropped', () => {
  const k = parseCandles({
    data: { attributes: { ohlcv_list: [[300, 1, 2, 1, 2, 10], [100, 1, 1, 1, 1, 5], [200, 0, 0, 0, 0, 0], ['x']] } },
  })!;
  assert.deepEqual(k.map((c) => c.t), [100, 300]);
  assert.equal(parseCandles({ data: {} }), null);
});

test('LONG-HOLD report card: survival, winners and median multiple per verdict and horizon', () => {
  const e = (tier: 'CANDIDATE' | 'WEAK', mcap7: number | null, o7: 'WINNER' | 'SURVIVED' | 'RUGGED' | 'FADED') => ({
    address: Math.random().toString(),
    symbol: null,
    at: 0,
    tier,
    score: 70,
    baselineMcap: 1_000_000,
    outcomes: { '7': { outcome: o7, mcap: mcap7, checkedAt: 1 } },
  });
  const rows = computeLongHoldAccuracy(
    [e('CANDIDATE', 3_000_000, 'WINNER'), e('CANDIDATE', 1_000_000, 'SURVIVED'), e('CANDIDATE', null, 'RUGGED'), e('WEAK', 100_000, 'RUGGED')],
    [7, 30],
  );
  const c7 = rows.find((r) => r.tier === 'CANDIDATE' && r.day === 7)!;
  assert.equal(c7.checked, 3);
  assert.equal(c7.survived, 2);
  assert.equal(c7.winners, 1);
  assert.equal(c7.medianMultiple, 1); // [0 (rugged), 1, 3] → 1
  assert.equal(rows.find((r) => r.tier === 'CANDIDATE' && r.day === 30)!.checked, 0); // not due yet
  assert.equal(rows.find((r) => r.tier === 'WEAK' && r.day === 7)!.survived, 0);
});

test('LP status off gmgn.ai: graduated pump.fun coins are protocol-burned; RugCheck fills the rest', () => {
  const base = { gmgn: null, pumpGraduated: null, deepestDexId: null, audit: null };
  // The gap: everywhere but gmgn.ai this was ALWAYS unknown (grade capped at 50%, no long-hold candidates).
  assert.equal(resolveLpStatus(base), 'unknown');
  assert.equal(resolveLpStatus({ ...base, pumpGraduated: true, deepestDexId: 'pumpswap' }), 'burned');
  assert.equal(resolveLpStatus({ ...base, pumpGraduated: true, deepestDexId: 'raydium' }), 'burned');
  // Graduated, but the deepest pool is a separate dev pool elsewhere → no assumption.
  assert.equal(resolveLpStatus({ ...base, pumpGraduated: true, deepestDexId: 'meteora' }), 'unknown');
  assert.equal(resolveLpStatus({ ...base, pumpGraduated: false, deepestDexId: 'pumpswap' }), 'unknown');
  // On the curve there's no LP pool yet — an auditor's "0% locked" must not
  // brand a fresh launch "liquidity can be pulled".
  assert.equal(resolveLpStatus({ ...base, pumpGraduated: false, audit: 'unlocked' }), 'unknown');
  // Found by the e2e test: minutes after graduation the pool isn't listed yet and
  // the auditor still sees the curve ("0% locked") — that must NOT drop the coin.
  assert.equal(resolveLpStatus({ ...base, pumpGraduated: true, deepestDexId: null, audit: 'unlocked' }), 'unknown');
  // …but a graduated coin whose deepest pool is a separate dev pool IS judged by the auditor.
  assert.equal(resolveLpStatus({ ...base, pumpGraduated: true, deepestDexId: 'meteora', audit: 'unlocked' }), 'unlocked');
  assert.equal(resolveLpStatus({ ...base, audit: 'locked' }), 'locked');
  // GMGN, when present, is the most specific source and wins…
  assert.equal(resolveLpStatus({ ...base, gmgn: 'deployer_held', pumpGraduated: true, deepestDexId: 'meteora' }), 'deployer_held');
  // …EXCEPT on a bonding curve, where no LP exists (screenshot: 2-min-old FEEBITS/REPUBLIC
  // were flagged "LP not burned/locked — liquidity can be pulled" from GMGN's data).
  assert.equal(resolveLpStatus({ ...base, gmgn: 'unlocked', pumpGraduated: false }), 'unknown');
  // pump.fun lookup failed, but DexScreener shows it trading on the curve → still no LP.
  assert.equal(resolveLpStatus({ ...base, gmgn: 'unlocked', deepestDexId: 'pumpfun' }), 'unknown');
  assert.equal(lpStatusFromLockedPct(99.5), 'locked');
  assert.equal(lpStatusFromLockedPct(10), 'unlocked');
  assert.equal(lpStatusFromLockedPct(70), null, 'ambiguous readings never become a hard "unlocked" verdict');
  assert.equal(lpStatusFromLockedPct(null), null);
});

/* ── 🌱 Early gems: spot at launch, follow while you hold ──────────────── */

/** A 2-hour-old pump.fun launch, 60% up its bonding curve, fair distribution. */
const freshLaunch = (): TokenAnalysis => {
  const t = structuredClone(FIXTURE_NEUTRAL);
  t.identity = { ...t.identity, ageMinutes: 13 * 60 };
  t.launch = { platform: 'pump.fun', bondingCurveComplete: false, bannedOnPlatform: false, curveProgressPct: 60 };
  t.holders = { ...t.holders!, holderCount: 420, top10Pct: 14, largestNonLpWalletPct: 2.6, devHoldsPct: 0.3 };
  t.activity = busy({ holderChange24h: null });
  t.socials = { website: 'https://a.example', twitter: 'https://x.com/a', telegram: 'https://t.me/a', verified: null };
  t.market = { ...t.market!, marketCapEur: 45_000, liquidityEur: null, volume24hEur: null, lpStatus: 'unknown', sellSimulation: null };
  t.deployer = { ...t.deployer!, priorLaunches: 4, priorDeadLaunches: 1, graduatedLaunches: 3 };
  return t;
};
const earlyIn = (history: GemSnapshot[] = []): EarlyInputs => ({ history });
const eg = (a: TokenAnalysis, x: EarlyInputs) => assessEarlyGem(a, scoreToken(a), x);

test('EARLY: a fair, busy, well-socialised launch at $45k is a STRONG seed', () => {
  const r = eg(freshLaunch(), earlyIn());
  assert.equal(r.stage, 'SEED');
  assert.equal(r.verdict, 'STRONG', `score ${r.score} dq ${r.disqualifiers.join(' | ')}`);
  assert.ok(r.strengths.some((s) => /real people/.test(s)));
  assert.equal(r.pillars.reduce((n, p) => n + p.max, 0), 100);
  // Conviction is unknown at first sight — it must be listed, not assumed.
  assert.ok(r.unverified.some((u) => /first dip/.test(u)));
});

test('EARLY: snipers, a dev bag or an already-dumped chart REJECT the launch', () => {
  const sniped = freshLaunch();
  sniped.holders = { ...sniped.holders!, top10Pct: 42 };
  assert.equal(eg(sniped, earlyIn()).verdict, 'REJECT');
  const devBag = freshLaunch();
  devBag.holders = { ...devBag.holders!, devHoldsPct: 12 };
  const r = eg(devBag, earlyIn());
  assert.equal(r.verdict, 'REJECT');
  assert.equal(r.hardBreak, true);
  assert.ok(r.score! <= 30, `a rejected coin never shows a good number (${r.score})`);
  const mayhem = freshLaunch();
  mayhem.launch = { ...mayhem.launch!, mayhem: true };
  assert.ok(eg(mayhem, earlyIn()).disqualifiers.some((d) => /Mayhem/.test(d)));
  const bots = freshLaunch();
  bots.market = { ...bots.market!, liquidityEur: 10_000, volume24hEur: 400_000 };
  bots.activity = busy({ organicBuyers24h: 0, organicBuyers1h: 0 });
  assert.equal(eg(bots, earlyIn()).verdict, 'REJECT');
});

test('DEV RECORD: a coin farmer is never a top pick; a shared launch service is unknown, not guilty', () => {
  const farm = freshLaunch();
  farm.deployer = { ...farm.deployer!, priorLaunches: 412, priorDeadLaunches: 411, graduatedLaunches: 1 };
  assert.equal(eg(farm, earlyIn()).verdict, 'PROMISING', 'good otherwise, but capped below STRONG');
  const survivor = survivorCoin();
  survivor.deployer = farm.deployer;
  assert.equal(lh(survivor, goodInputs()).tier, 'WATCH');
  assert.equal(gemBackgroundCheck(survivor, scoreToken(survivor), scoreQuality(survivor)).gem, false);

  const merged = (devMints: number) =>
    mergeSources({
      address: LIVE.established.id, gmgn: emptyGmgnData(), solana: { mint: null, holders: null, decimals: null, status: 'disabled' },
      jup: parseJupToken({ ...LIVE.established, audit: { ...LIVE.established.audit, devMints, devMigrations: 5 } }),
      audit: parseRugcheckReport(LIVE.rugTWO), dex: null, sellQuote: null,
    }).deployer!;
  assert.equal(merged(40).priorLaunches, 39);
  assert.equal(merged(197_523).viaService, true);
  assert.equal(merged(197_523).priorLaunches, null);
  const svc = freshLaunch();
  svc.deployer = merged(197_523);
  assert.notEqual(eg(svc, earlyIn()).verdict, 'REJECT');
  assert.ok(gemBackgroundCheck(svc, scoreToken(svc), scoreQuality(svc)).blockers.some((b) => /launch service/.test(b)));
});

test('GEM: a clean audit without real demand is not a gem', () => {
  const gem = (f: (t: TokenAnalysis) => void) => {
    const t = structuredClone(FIXTURE_NEUTRAL);
    f(t);
    return gemBackgroundCheck(t, scoreToken(t), scoreQuality(t));
  };
  assert.equal(gem(() => {}).gem, true);
  assert.equal(gem((t) => { t.market!.lpLockedPct = null; }).gem, false, 'a lock nobody measured is not a lock');
  assert.match(gem((t) => { t.activity = busy({ organicBuyers24h: 4 }); }).blockers.join(), /Only 4 real buyers/);
  assert.match(gem((t) => { t.activity = null; }).blockers.join(), /not known yet/);
  assert.match(gem((t) => { t.holders!.holderCount = 90; }).blockers.join(), /Only 90 holders/);
});

test('WORDING: a day-one coin is measured since launch, not "in 24h"', () => {
  assert.equal(priceMove(4624, 23), '47× since launch');
  assert.equal(priceMove(4624, 40), '47× in 24h');
  assert.equal(priceMove(12.4, 40), '+12% in 24h');
  assert.equal(priceMove(-31, 5), '-31% since launch');
  assert.equal(priceMove(null, 5), null);
});

test('EARLY: a coin down 30%+ in a day is never STRONG', () => {
  const t = freshLaunch();
  t.identity.ageMinutes = 33 * 60;
  const up = eg(t, earlyIn());
  t.market!.priceChange24h = -44;
  const down = eg(t, earlyIn());
  assert.equal(up.verdict, 'STRONG');
  assert.equal(down.verdict, 'PROMISING');
  assert.match(down.concerns[0], /Down 44% in 24h/);
});

test('EARLY: our own measurements separate growing coins from a one-off burst', () => {
  const now = Date.now();
  const M = 60_000;
  const snap = (minAgo: number, holders: number, mcap: number): GemSnapshot => ({ at: now - minAgo * M, mcap, holders, liquidity: null, score: null, dead: false });
  const run = (h: GemSnapshot[]) => assessEarlyGem(freshLaunch(), scoreToken(freshLaunch()), { history: h, now }); // 420 holders at $45k now
  const growing = run([snap(20, 200, 20_000), snap(10, 320, 35_000)]);
  const leaving = run([snap(20, 600, 90_000), snap(10, 500, 70_000)]);
  const unknown = run([]);
  assert.ok(growing.score! > unknown.score!, `${growing.score} > ${unknown.score}`);
  assert.equal(leaving.verdict, 'REJECT');
  assert.equal(leaving.hardBreak, false, 'someone already holding it keeps being warned, not dropped');
  assert.ok(growing.strengths.some((s) => /Still growing: 200 → 420 holders over 20 min/.test(s)), growing.strengths.join(' | '));
  assert.ok(leaving.concerns.some((s) => /Holders leaving/.test(s)));
  assert.equal(run([snap(2, 200, 20_000)]).score, unknown.score, 'two minutes is not a trend');
});

test('EARLY: nothing passes in its first minutes, however busy', () => {
  const at = (ageMinutes: number) => {
    const t = freshLaunch();
    t.identity.ageMinutes = ageMinutes;
    return eg(t, earlyIn());
  };
  assert.equal(at(0.3).verdict, 'WEAK');
  assert.ok((at(0.3).score ?? 100) < 45);
  assert.ok(at(0.3).concerns.some((c) => /mostly bots/.test(c)));
  // Looks good, so it is followed, but it cannot pass and cannot score.
  for (const m of [3, 39, 179]) {
    assert.equal(at(m).verdict, 'TOO_NEW');
    assert.ok(at(m).score! <= 15 && at(m).raw! >= 45, `${m} min: ${at(m).score}% (raw ${at(m).raw})`);
  }
  assert.ok(at(5 * 60).score! <= 35 && at(5 * 60).score! > at(39).score!);
  assert.ok(['PROMISING', 'STRONG'].includes(at(12 * 60).verdict));
});

test('LOCKS: only what is confirmed counts, and a locked coin leads the picks', () => {
  const t = freshLaunch();
  t.launch = { platform: 'pump.fun', bondingCurveComplete: true, bannedOnPlatform: false, curveProgressPct: null };
  t.mint = { ...t.mint!, mintAuthorityActive: false, freezeAuthorityActive: false, permanentDelegateActive: false, transferHookActive: false, defaultAccountFrozen: false, nonTransferable: false, transferFeeBps: null };
  t.holders = { ...t.holders!, bundledLaunchPct: 1 };
  t.market = { ...t.market!, liquidityEur: 14_000, lpStatus: 'burned', lpLockedPct: 100, lpPoolsUsd: 28_000, sellSimulation: { ok: true } as never };
  assert.deepEqual(summarizeLocks(checkLocks(t), t), { shut: 10, total: 10, open: null, unsure: false, why: null, pool: { shut: true, pct: 100, usd: 28_000 }, theft: null });
  assert.equal(summarizeLocks(checkLocks({ ...t, holders: { ...t.holders!, top10Pct: 31 } })).why, 'top 10 wallets hold 31.0% (limit 25%)', 'says what is wrong');
  assert.match(summarizeLocks(checkLocks({ ...t, market: { ...t.market!, sellSimulation: null } })).why!, /^not checked yet: a test sale works/);
  assert.deepEqual([isUnsure({ shut: 9, total: 10, open: 'x' }), isUnsure({ shut: 9, total: 10, open: 'x', unsure: false }), isUnsure({ shut: 9, total: 10, open: 'x', unsure: false, pool: { shut: true, pct: 99, usd: 1 } }), isUnsure(null)], [true, true, false, false], 'rows from before the liquidity check are asked again');
  assert.equal(summarizeLocks(checkLocks({ ...t, market: { ...t.market!, sellSimulation: null } })).unsure, true, 'a check that got no answer is asked again soon');
  const open = (f: (x: TokenAnalysis) => void) => {
    const x = structuredClone(t);
    f(x);
    return summarizeLocks(checkLocks(x)).open;
  };
  assert.match(open((x) => Object.assign(x.market!, { lpStatus: 'unknown', lpLockedPct: null }))!, /liquidity/, 'an unchecked pool is not a locked one');
  assert.match(open((x) => (x.market!.lpLockedPct = null))!, /liquidity/, 'burned by rule, but its pools were never counted: not shown as locked');
  const icon = (m: object, l: object = {}) => poolIconText(poolIcon({ ...t, launch: { ...t.launch!, ...l }, market: { ...t.market!, ...m } })).text;
  assert.deepEqual([icon({ lpLockedPct: 96.4 }), icon({ lpStatus: 'unlocked', lpLockedPct: 35.9 }), icon({ lpLockedPct: null }), icon({}, { bondingCurveComplete: false }), poolIconText(undefined).text], ['🔒 96%', '🔓 35%', '❔ lock', '⛽ no pool yet', '❔ lock']);
  assert.match(open((x) => (x.market!.lpStatus = 'deployer_held'))!, /liquidity/);
  assert.match(open((x) => (x.launch!.bondingCurveComplete = false))!, /liquidity/);
  assert.match(open((x) => (x.mint = null))!, /new coins/);
  assert.match(open((x) => (x.mint!.transferFeeBps = 300))!, /tax/);
  assert.match(open((x) => (x.market!.sellSimulation = null))!, /sale/);
  assert.match(open((x) => (x.holders!.bundledLaunchPct = null))!, /insider/);
  assert.match(open((x) => (x.identity.ageMinutes = 39))!, /12\+ hours/, 'KEKIUS had nearly every other lock');

  const row = (address: string, score: number, locks: RadarRow['locks']): RadarRow => ({
    address, symbol: address, name: null, kind: 'deep', stage: 'SPROUT', verdict: 'STRONG', score, rank: 50, passed: true, ageDays: 2,
    marketCapUsd: 5e5, liquidityUsd: 5e4, headline: 'h', locks, checkedAt: 0, deepAt: 0,
  });
  const picks = buildPicks([], [row('HALF', 90, { shut: 9, total: 10, open: 'x' }), row('LOCKED', 66, { shut: 10, total: 10, open: null }), row('OLDROW', 95, undefined)], []);
  assert.deepEqual(picks.map((p) => p.address), ['LOCKED', 'OLDROW', 'HALF']);
});

test('SAME NAME: exact symbol only, whatever the case, biggest first', () => {
  const c = (mint: string, symbol: string, marketCapUsd: number | null) => ({ mint, symbol, marketCapUsd }) as unknown as JupToken;
  const all = sameName([c('A', 'KEKIUS', 25_000), c('B', 'Kekius', 60_000), c('C', 'BABYKEK', 9e6), c('D', 'KEKIUS ', null)], 'kekius');
  assert.deepEqual(all.map((x) => x.mint), ['B', 'A', 'D']);
});

test('ONE NUMBER: under 3 days old, the King Grade never beats the early score shown elsewhere', () => {
  for (const [h, holders] of [[13, 420], [30, 90], [60, 1500]]) {
    const t = freshLaunch();
    t.identity.ageMinutes = h * 60;
    t.holders!.holderCount = holders;
    t.launch!.bondingCurveComplete = true;
    t.market = { ...t.market!, liquidityEur: 14_000, lpStatus: 'burned' };
    const kg = computeKingGrade(t, scoreToken(t), scoreQuality(t));
    assert.ok(kg.grade! <= eg(t, earlyIn()).score!, `${h}h: ${kg.grade} vs ${eg(t, earlyIn()).score}`);
  }
});

test('KEKIUS: a clean, busy coin 39 minutes old is never shown as a strong investment', () => {
  // Shown as STRONG 73% on 25 Dec 2026 while it was collapsing: $84k → $26k in minutes.
  const t = freshLaunch();
  t.identity.ageMinutes = 39;
  t.launch = { platform: 'pump.fun', bondingCurveComplete: true, bannedOnPlatform: false, curveProgressPct: null, graduatedAfterMinutes: 46 / 60 };
  t.market = { ...t.market!, marketCapEur: 84_000, liquidityEur: 14_000, lpStatus: 'burned' };
  t.socials = { ...t.socials!, twitter: 'https://x.com/someone/status/2136169899705655548' };
  const kg = computeKingGrade(t, scoreToken(t), scoreQuality(t));
  assert.ok(kg.grade! <= 15, `grade ${kg.grade}`);
  assert.match(kg.label, /TOO NEW/);
  const e = eg(t, earlyIn());
  assert.equal(e.verdict, 'TOO_NEW');
  assert.ok(e.score! <= 15);
  assert.match(e.concerns[0], /39 min old/);
  assert.ok(e.concerns.some((c) => /curve in 46 seconds/.test(c)), 'an instant graduation is a warning, not praise');
  assert.ok(e.concerns.some((c) => /somebody's post/.test(c)));
  assert.equal(gemBackgroundCheck(t, scoreToken(t), scoreQuality(t)).gem, false);
  // The hour can still be up while it is collapsing: the last 5 minutes show it.
  const falling = structuredClone(t);
  falling.market = { ...falling.market!, priceChange5m: -31, priceChange1h: 60 };
  assert.equal(assessLiveState(falling.market).state, 'DUMPING');
  assert.equal(computeKingGrade(falling, scoreToken(falling), scoreQuality(falling)).label, 'AVOID');
  // Real danger still says so, rather than "too new".
  t.mint!.freezeAuthorityActive = true;
  assert.equal(computeKingGrade(t, scoreToken(t), scoreQuality(t)).label, 'AVOID');
  // The same coin with no known age gets no benefit of the doubt either.
  t.mint!.freezeAuthorityActive = false;
  t.identity.ageMinutes = null;
  assert.ok(computeKingGrade(t, scoreToken(t), scoreQuality(t)).grade! <= 50);
  assert.ok(!['STRONG', 'PROMISING'].includes(eg(t, earlyIn()).verdict));
  assert.ok(eg(t, earlyIn()).score! <= 35);
});

test('EARLY: a dev-opened pool cannot pass until its liquidity is proven locked', () => {
  const own = (lp: 'unknown' | 'locked' | 'burned', ageMinutes = 10) => {
    const t = freshLaunch();
    t.launch = null;
    t.ownPool = true;
    t.identity.ageMinutes = ageMinutes;
    t.market!.lpStatus = lp;
    return eg(t, earlyIn());
  };
  assert.equal(own('unknown').verdict, 'REJECT');
  assert.match(own('unknown').disqualifiers.join(), /can pull the money/);
  assert.notEqual(own('locked').verdict, 'REJECT', own('locked').disqualifiers.join());
  assert.notEqual(own('burned').verdict, 'REJECT');
  assert.equal(own('unknown', 30 * 60).disqualifiers.some((d) => /can pull the money/.test(d)), false);
});

test('MERGE: no launchpad = own pool; a drained pool reads as dead, not as missing data', () => {
  const at = Date.now();
  const raw = { ...LIVE.onCurve, createdAt: new Date(at - 10 * 60_000).toISOString() } as Record<string, unknown>;
  const merged = (x: Record<string, unknown>) =>
    mergeSources({ address: String(x.id), gmgn: emptyGmgnData(), solana: { mint: null, holders: null, decimals: null, status: 'disabled' }, jup: parseJupToken(x, at), audit: { ...EMPTY_AUDIT }, dex: null, sellQuote: null, now: at });
  assert.equal(merged(raw).ownPool, false);
  const { launchpad: _l, graduatedPool: _g, graduatedAt: _a, ...own } = raw;
  assert.equal(merged(own).ownPool, true);
  // Recorded live: liquidity $6,014 → $0.00004 while holders went 633 → 1,123.
  const { mcap: _m, fdv: _f, usdPrice: _p, ...rest } = own;
  const drained = merged({ ...rest, liquidity: 0.0000387, stats1h: { priceChange: -100 }, stats6h: { priceChange: -100 }, stats24h: { priceChange: -100 } });
  assert.equal(assessLiveState(drained.market).state, 'DEAD');
});

test('EARLY: with a handful of holders, "top 10 hold 2%" earns nothing', () => {
  const t = freshLaunch();
  t.holders = { ...t.holders!, holderCount: 3, top10Pct: 2.1, devHoldsPct: 0 };
  const r = eg(t, earlyIn());
  assert.ok(!r.strengths.some((x) => /Top 10|almost nothing/.test(x)));
  assert.ok(r.unverified.includes('top-10 concentration'));
});

test('EARLY: a temporary dump is not a hard break (a holder keeps watching, a buyer waits)', () => {
  const t = freshLaunch();
  t.market = { ...t.market!, liquidityEur: 40_000, priceChange1h: -45, priceChange6h: -10, priceChange24h: 5 };
  const r = eg(t, earlyIn());
  assert.equal(r.verdict, 'REJECT'); // don't enter mid-dump…
  assert.equal(r.hardBreak, false); // …but it doesn't end the thesis by itself
});

test('EARLY: no socials, no real buyers and a stalled curve make a WEAK launch', () => {
  const t = freshLaunch();
  t.identity = { ...t.identity, ageMinutes: 360 };
  t.launch = { ...t.launch!, curveProgressPct: 4 };
  t.socials = { website: null, twitter: null, telegram: null, verified: null };
  t.activity = busy({ organicBuyers1h: 0, holderChange1h: 0 });
  t.holders = { ...t.holders!, holderCount: 45 };
  const r = eg(t, earlyIn());
  assert.equal(r.verdict, 'WEAK', `score ${r.score}`);
  assert.ok(r.concerns.some((c) => /Stalling/.test(c)));
});

test('EARLY: conviction builds from tracked history — holding through a dip', () => {
  const H = 3_600_000;
  const now = Date.now();
  const hist: GemSnapshot[] = [
    { at: now - 6 * H, mcap: 40_000, holders: 100, liquidity: null, score: 70, dead: false },
    { at: now - 4 * H, mcap: 120_000, holders: 300, liquidity: null, score: 72, dead: false },
    { at: now - 2 * H, mcap: 80_000, holders: 330, liquidity: null, score: 70, dead: false }, // -33% dip, holders UP
    { at: now - 1 * H, mcap: 150_000, holders: 420, liquidity: null, score: 74, dead: false },
  ];
  assert.equal(heldThroughDip(hist), true);
  const sold: GemSnapshot[] = [hist[0], hist[1], { ...hist[2], holders: 200 }];
  assert.equal(heldThroughDip(sold), false);
  assert.equal(heldThroughDip([hist[0]]), null);
  const old = freshLaunch();
  old.identity = { ...old.identity, ageMinutes: 30 * 60 };
  old.activity = busy({ holderChange24h: 25 });
  old.market = { ...old.market!, marketCapEur: 150_000 };
  const conv = (h: GemSnapshot[]) => eg(old, earlyIn(h)).pillars.find((p) => p.key === 'conviction')!.score;
  assert.equal(conv(hist), 15);
  assert.ok(conv(sold) < conv(hist));
});

test('EARLY: stages by age; holder pace from the source\'s own growth figures', () => {
  assert.equal(stageForAge(3), 'SEED');
  assert.equal(stageForAge(30), 'SPROUT');
  assert.equal(stageForAge(80), 'ROOTED');
  near(holderPace(110, 5, busy({ holderChange1h: 10 }))!, 10); // 100 → 110 in the last hour
  near(holderPace(60, 0.5, null)!, 120); // under an hour old: all of them since launch
  assert.equal(holderPace(110, 5, null), null);
});

test('EARLY report: "bought every gem at first sight" counts the losers too', () => {
  const D = 86_400_000;
  const now = 100 * D;
  const g = (sym: string, at7: GemSnapshot | null, status: 'ACTIVE' | 'DROPPED' = 'ACTIVE'): TrackedGem => ({
    address: sym, symbol: sym, source: 'auto', spottedAt: now - 8 * D, spottedMcap: 50_000, status, dropReason: null,
    stage: 'ROOTED', verdict: 'CANDIDATE', score: 70, lastMcap: null, peakMcap: null, lastCheckedAt: 0, nextCheckAt: 0,
    fired: [], events: [], snapshots: at7 ? [at7] : [],
  });
  const snap = (mcap: number | null, dead = false): GemSnapshot => ({ at: now - 1 * D, mcap, holders: null, liquidity: null, score: null, dead });
  const rows = computeGemPortfolio(
    [g('MOON', snap(1_000_000)), g('FLAT', snap(50_000)), g('RUG', snap(null, true), 'DROPPED'), g('NOSNAP', null)],
    [7, 30],
    now,
  );
  const d7 = rows.find((r) => r.horizonDays === 7)!;
  assert.equal(d7.eligible, 4);
  assert.equal(d7.measured, 3); // NOSNAP has no measurement near day 7
  near(d7.portfolioMultiple!, (20 + 1 + 0) / 3); // the dropped rug counts as 0×
  assert.equal(d7.bestSymbol, 'MOON');
  assert.equal(d7.alive, 2);
  assert.equal(rows.find((r) => r.horizonDays === 30)!.eligible, 0);
});

/* ── 🏔 Radar quick screen: young + low cap, ranked best-first ──────────── */

const st = (over: Partial<JupStats> = {}): JupStats => ({
  priceChange: 3, holderChange: 5, volumeUsd: 60_000, organicVolumeUsd: 4_000, buys: 240, sells: 140, traders: 300, organicBuyers: 20, netBuyers: 30, ...over,
});
const jt = (over: Partial<JupToken> = {}): JupToken => ({
  ...parseJupToken(LIVE.established)!,
  marketCapUsd: 300_000, liquidityUsd: 35_000, holderCount: 1200, top10Pct: 22, devPct: 0, launchpad: 'pump.fun', graduated: true,
  h1: st(), h6: st(), h24: st({ priceChange: 25, holderChange: 12, volumeUsd: 350_000, organicBuyers: 45 }), ...over,
});

test('RADAR: old or big coins that already ran are filtered out', () => {
  assert.equal(quickScreen(jt({ marketCapUsd: 166_900_000, liquidityUsd: 9_000_000 }), 54).pass, false);
  assert.match(quickScreen(jt({ marketCapUsd: 27_500_000, liquidityUsd: 2_000_000 }), 14).reason!, /Already big/);
  assert.match(quickScreen(jt(), 38).reason!, /past the early window/);
});

test('RADAR: a young, active, low-cap coin passes; dumping / fake / thin / dead do not', () => {
  const ok = quickScreen(jt(), 4);
  assert.equal(ok.pass, true, ok.reason ?? '');
  assert.match(ok.headline, /4d old · \$300k cap/);
  assert.equal(quickScreen(jt({ h1: st({ priceChange: -45 }) }), 4).pass, false); // dumping
  assert.match(quickScreen(jt({ h24: st({ volumeUsd: 1_500_000, organicBuyers: 1 }) }), 4).reason!, /bots trading/);
  assert.equal(quickScreen(jt({ h24: st({ volumeUsd: 1_500_000, organicBuyers: 60 }) }), 4).pass, true, 'busy with real people is not wash trading');
  assert.match(quickScreen(jt({ liquidityUsd: 4_000 }), 4).reason!, /thin/);
  assert.match(quickScreen(jt({ top10Pct: 55 }), 4).reason!, /Top 10/);
  assert.match(quickScreen(jt({ devPct: 9 }), 4).reason!, /Dev/);
  assert.equal(quickScreen(jt({ suspicious: true }), 4).pass, false);
  assert.equal(quickScreen(jt({ liquidityUsd: 900 }), 4).dead, true, 'dead coins are dropped from the watch list entirely');
  assert.equal(quickScreen(jt(), 0.02).pass, false, 'the first hours belong to the Launches tab');
});

test('RADAR: ranking puts the best first — real buyers, holder growth, spread, depth, earliness', () => {
  const best = quickScreen(jt(), 2).rank;
  const worse = [
    quickScreen(jt(), 18),
    quickScreen(jt({ h24: st({ organicBuyers: 5, holderChange: 12, priceChange: 25 }) }), 2),
    quickScreen(jt({ h24: st({ organicBuyers: 45, holderChange: -8, priceChange: 25 }) }), 2),
    quickScreen(jt({ top10Pct: 34 }), 2),
    quickScreen(jt({ liquidityUsd: 9_000 }), 2),
    quickScreen(jt({ holderCount: 260 }), 2),
  ];
  for (const w of worse) assert.ok(w.pass && best > w.rank, `${best} > ${w.rank} ${w.reason ?? ''}`);
  assert.ok(best <= 100);
});

/* ── Live data shapes: real responses captured from the APIs (Dec 2026) ─── */

test('LIVE Jupiter: an established coin parses completely', () => {
  const j = parseJupToken(LIVE.established)!;
  assert.equal(j.symbol, 'TWO');
  assert.equal(j.graduated, true);
  assert.equal(j.curveProgressPct, 100);
  assert.equal(j.mayhem, false);
  assert.equal(j.holderCount, 11981);
  assert.equal(j.isToken2022, true);
  for (const k of ['priceUsd', 'marketCapUsd', 'liquidityUsd', 'top10Pct', 'devPct', 'devLaunches', 'createdMs'] as const) {
    assert.ok(j[k] !== null, `${k} should be known`);
  }
  assert.equal(j.mintAuthorityActive, false);
  assert.equal(j.freezeAuthorityActive, false);
  assert.ok(j.h24.volumeUsd! > 0 && j.h24.traders! > 0);
});

test('LIVE Jupiter: Mayhem, suspicious, live-authority and on-curve coins are recognised', () => {
  const m = parseJupToken(LIVE.mayhem)!;
  assert.equal(m.mayhem, true);
  assert.equal(m.curveProgressPct, null, 'the standard curve formula does not apply');
  assert.equal(parseJupToken(LIVE.suspicious)!.suspicious, true);
  const a = parseJupToken(LIVE.liveAuthority)!;
  assert.equal(a.mintAuthorityActive, true);
  assert.equal(a.freezeAuthorityActive, true);
  const c = parseJupToken(LIVE.onCurve)!;
  assert.equal(c.graduated, false);
  assert.ok(c.curveProgressPct! > 50 && c.curveProgressPct! < 100, `${c.curveProgressPct}`);
  assert.equal(parseJupToken({}), null);
  assert.equal(parseJupToken({ id: 'nope' }), null);
});

test('LIVE RugCheck: pools are not whales, authorities come from the right field, hidden fee is found', () => {
  const two = parseRugcheckReport(LIVE.rugTWO);
  const jup = parseJupToken(LIVE.established)!;
  assert.ok(Math.abs(two.holders!.top10Pct! - jup.top10Pct!) < 1, `RugCheck ${two.holders!.top10Pct} vs Jupiter ${jup.top10Pct}`);
  assert.equal(two.mint!.mintAuthorityActive, false);
  assert.equal(two.mint!.transferFeeBps, 0);
  const bingus = parseRugcheckReport(LIVE.rugBingus);
  assert.ok(bingus.holders!.largestNonLpWalletPct! < 10, 'its unlabelled 20.9% pool must not read as a whale');
  const fee = parseRugcheckReport(LIVE.rugFee);
  assert.equal(fee.mint!.transferFeeBps, 300, 'RugCheck\'s own top-level figure says 0%');
  assert.equal(fee.mint!.feeAuthorityActive, true);
  const gld = parseRugcheckReport(LIVE.rugLiveAuthority);
  assert.equal(gld.mint!.mintAuthorityActive, true, 'the top-level field is an account object, not an address');
  assert.equal(gld.mint!.freezeAuthorityActive, true);
  assert.equal(gld.mint!.permanentDelegateActive, true);
});

test('LIVE merge: a coin gets a full, consistent picture without any API key', () => {
  const a = mergeSources({
    address: LIVE.established.id,
    gmgn: emptyGmgnData(),
    solana: { mint: null, holders: null, decimals: null, status: 'disabled' },
    jup: parseJupToken(LIVE.established),
    audit: parseRugcheckReport(LIVE.rugTWO),
    dex: null,
    sellQuote: null,
  });
  assert.equal(a.holders!.holderCount, 11981, 'Jupiter counts current holders; RugCheck counts emptied accounts too');
  assert.equal(a.mint!.mintAuthorityActive, false);
  assert.equal(a.launch!.bondingCurveComplete, true);
  assert.ok(a.market!.marketCapEur! > 1_000_000);
  assert.ok(a.activity!.organicBuyers24h! > 0);
  assert.equal(a.socials!.telegram, 'https://t.me/TwoStrangers_Updates');
  assert.equal(scoreToken(a).insufficientData, false);
});

test('wallet or program? pools and lockers sit off the curve, people sit on it', () => {
  assert.equal(isWalletAddress(LIVE.established.dev), true);
  assert.equal(isWalletAddress('5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1'), false, 'Raydium authority');
  assert.equal(isWalletAddress('not-an-address'), null);
});

test('real people vs bots: the ratio alone convicts only when it is extreme', () => {
  assert.equal(assessFlow(100_000, 10_000, busy()).verdict, 'real');
  assert.equal(assessFlow(700_000, 10_000, busy({ organicBuyers24h: 40 })).verdict, 'real');
  assert.equal(assessFlow(300_000, 10_000, busy({ organicBuyers24h: 1 })).verdict, 'fake');
  assert.equal(assessFlow(300_000, 10_000, null).verdict, 'unknown');
  assert.equal(assessFlow(2_000_000, 10_000, null).verdict, 'fake');
  assert.equal(assessFlow(20_000, 10_000, busy({ organicBuyers24h: 6 })).verdict, 'thin');
});

test('SOCIALS: only links the project controls count — not a tweet or a news story', () => {
  assert.equal(ownX('https://x.com/elonmusk/status/123', 'DOGE', 'Doge'), null);
  assert.equal(ownX('https://x.com/randomguy/status/123', 'WIF', 'dogwifhat'), null);
  assert.equal(ownX('https://x.com/etchzfun/status/2136159578085626317', 'Etchz', 'EtchZ'), 'https://x.com/etchzfun');
  assert.equal(ownX('https://twitter.com/imadvay?s=21', 'TWO', null), 'https://x.com/imadvay');
  assert.equal(ownX('https://x.com/i/communities/1234567', 'A', null), 'https://x.com/i/communities/1234567');
  assert.equal(ownX('https://x.com/search?q=cat', 'CAT', null), null);
  assert.equal(ownWebsite('https://www.gov.uk/government/news/x'), null);
  assert.equal(ownWebsite('https://www.technologyreview.com/2026/12/24/1/story'), null);
  assert.equal(ownWebsite('https://youtube.com/watch?v=1'), null);
  assert.equal(ownWebsite('https://twostrangers.pages.dev'), 'https://twostrangers.pages.dev/');
  assert.equal(ownWebsite('javascript:alert(1)'), null);
  assert.equal(ownTelegram('https://t.me/TwoStrangers_Updates'), 'https://t.me/TwoStrangers_Updates');
  assert.equal(ownTelegram('https://example.com/t.me'), null);
});

test('REAL BUYERS: a coin Jupiter has not judged yet is unknown, never "0 — only bots"', () => {
  const young = parseJupToken({ ...LIVE.onCurve, organicScore: 0, createdAt: new Date(Date.now() - 600_000).toISOString() }, 60)!;
  const w = { ...young.h1, organicBuyers: null, traders: 150 };
  assert.equal(realBuyers(young, w), null);
  assert.equal(realBuyers({ ...young, createdMs: young.at - 30 * 3_600_000 }, w), 0);
  assert.equal(realBuyers({ ...young, organicScore: 40 }, w), 0);
  const t = freshLaunch();
  t.activity = busy({ organicBuyers1h: null, organicBuyers24h: null, netBuyers1h: 60 });
  t.market = { ...t.market!, liquidityEur: 10_000, volume24hEur: 400_000 }; // 40× — normal for a hot launch
  const r = eg(t, earlyIn());
  assert.notEqual(r.verdict, 'REJECT', r.disqualifiers.join(' | '));
  assert.ok(!r.concerns.some((c) => /bots/.test(c)));
});

test('NURSERY: remembers how a coin grew, keeps the first reading, and re-checks busy coins sooner', () => {
  const M = 60_000;
  const t0 = 1_800_000_000_000;
  const n: Nursery = new Map();
  for (let m = 2; m <= 300; m += 2) plant(n, jt({ createdMs: t0, at: t0 + m * M, holderCount: m * 5, marketCapUsd: 20_000 }), t0 + m * M);
  const h = [...n.values()][0].h!;
  assert.ok(h.length <= 24 && h.length >= 12, `${h.length} kept`);
  assert.equal(h[0].holders, 10, 'the baseline survives thinning');
  assert.ok(h.every((x, i) => i === 0 || x.at > h[i - 1].at));
  const lateAt = (holders: number) => {
    const one: Nursery = new Map();
    plant(one, jt({ createdMs: t0, at: t0 + 60 * M, holderCount: holders, marketCapUsd: 20_000 }), t0 + 60 * M);
    return due(one, t0 + 64 * M, 5).length;
  };
  assert.equal(lateAt(400), 1);
  assert.equal(lateAt(41), 0);
});

test('NURSERY: launches are re-measured, the dead leave, survivors stay', () => {
  const M = 60_000;
  const t0 = 1_800_000_000_000;
  const n: Nursery = new Map();
  const at = (min: number, holders: number, cap: number, mint = LIVE.established.id) =>
    plant(n, jt({ mint, createdMs: t0, at: t0 + min * M, holderCount: holders, marketCapUsd: cap }), t0 + min * M);
  at(0, 1, 2_000);
  assert.equal(prune(n, t0 + M), 0, 'a brand-new coin is never judged');
  assert.equal(due(n, t0 + 30 * M, 10).length, 1);
  at(130, 300, 60_000);
  assert.equal(whyDrop([...n.values()][0], t0 + 130 * M), null);
  at(140, 300, 5_000); // -92% from its peak
  assert.match(whyDrop([...n.values()][0], t0 + 140 * M)!, /collapsed/);
  assert.equal(prune(n, t0 + 140 * M), 1);
  at(130, 3, 60_000);
  assert.match(whyDrop([...n.values()][0], t0 + 130 * M)!, /only 3 holders/);
  n.clear();
  plant(n, jt({ createdMs: t0, at: t0 + 25 * 60 * M }), t0 + 25 * 60 * M);
  assert.equal(n.size, 0, 'too old for the nursery');
});

test('NAMES: a recycled name is counted by coin, and sinks a pick within its section', () => {
  const ix = nameIndex([{ mint: 'A', symbol: 'KEKIUS' }, { mint: 'B', symbol: '$kekius ' }, { mint: 'B', symbol: 'Kekius' }, { mint: 'C', symbol: null }, { mint: 'D', symbol: 'Pilly' }]);
  assert.equal(othersNamed(ix, 'A', 'KEKIUS'), 1);
  assert.equal(othersNamed(ix, 'Z', 'kekius'), 2, 'a coin not in the index still sees both');
  assert.equal(othersNamed(ix, 'D', 'PILLY'), 0);
  assert.equal(othersNamed(ix, 'C', null), 0);
  const now = Date.now();
  assert.equal(isNamesake({ createdMs: now - 86_400_000, holderCount: 476 }, now), true);
  assert.equal(isNamesake({ createdMs: now - 60_000, holderCount: 2 }, now), false, 'an empty copy must not count against the real coin');
  assert.equal(isNamesake({ createdMs: now - 30 * 86_400_000, holderCount: 9_000 }, now), false);
  const row = (address: string, symbol: string, score: number): RadarRow => ({ address, symbol, name: null, kind: 'deep', stage: 'SPROUT', verdict: 'PROMISING', score, rank: 50, passed: true, ageDays: 2, marketCapUsd: 50_000, headline: null, locks: { shut: 10, total: 10, open: null } }) as unknown as RadarRow;
  assert.deepEqual(buildPicks([], [row('A', 'KEKIUS', 90), row('D', 'Pilly', 50)], [], 20, Date.now(), ix).map((p) => [p.address, p.sameName]), [['D', 0], ['A', 1]]);
});

const poolLock = (over: object = {}) => ({ shut: 10, total: 10, open: null, unsure: false, why: null, theft: null, pool: { shut: true, pct: 100, usd: 20_000 }, ...over });
const pick = (over: Partial<PickRow> = {}): PickRow => ({ address: 'A', symbol: 'A', source: 'radar', tier: 2, score: 60, verdict: 'PROMISING', stage: 'SPROUT', marketCapUsd: 40_000, ageHours: 30, headline: null, multiple: null, lowCap: true, early: true, locks: poolLock(), deepChecked: true, sameName: 0, past: { highMcap: 60_000, worstLeft: 0.6 }, liquidityUsd: 16_000, volume24hUsd: 80_000, ...over });

test('LIQUIDITY: every pool counts, so a big open pool can not hide behind a small locked one (KEKIUS)', () => {
  const lp = (usd: number, pct: number, marketType = 'raydium_cpmm') => ({ marketType, lp: { lpLockedPct: pct, quoteUSD: usd / 2, baseUSD: usd / 2, lpLockedUSD: (usd * pct) / 100 } });
  const kek = parseRugcheckReport({ markets: [lp(38_900, 0), lp(21_805, 100)] });
  near(kek.lpLockedPct, 35.9, 0.1);
  assert.equal(kek.lpStatus, 'unlocked', 'it used to read "locked"');
  const zect = parseRugcheckReport({ markets: [lp(43_786, 100), lp(8_344, 0)] });
  near(zect.lpLockedPct, 84, 0.1);
  assert.equal(zect.lpStatus, 'locked');
  assert.equal(parseRugcheckReport({ markets: [lp(5_000, 0, 'pump_fun'), lp(9_000, 100)] }).lpLockedPct, 100, 'a bonding curve is not a pool');
  assert.equal(parseRugcheckReport({ markets: [lp(9_000, 100)], lockers: { a: { unlockDate: 0 }, b: { unlockDate: 1_800_000_000 } } }).lpUnlockAt, 1_800_000_000_000);
  const base = { gmgn: null, pumpGraduated: true, deepestDexId: 'pumpswap', audit: null };
  assert.deepEqual([100, 84, 66, 36, null].map((lockedPct) => resolveLpStatus({ ...base, lockedPct })), ['burned', 'burned', 'unknown', 'unlocked', 'burned'], 'the launchpad burn does not vouch for a second, open pool');

  const t = freshLaunch();
  t.launch = { platform: 'pump.fun', bondingCurveComplete: true, bannedOnPlatform: false, curveProgressPct: null };
  const lock = (over: object) => checkLocks({ ...t, market: { ...t.market!, lpStatus: 'locked', lpLockedPct: 100, ...over } })[2];
  assert.equal(lock({ lpStatus: 'unknown', lpLockedPct: 66 }).bad, 'only 66% of its liquidity is locked (needs 80%)');
  assert.equal(lock({ lpStatus: 'unknown', lpLockedPct: 66 }).shut, false);
  assert.deepEqual([lock({ lpUnlockAt: Date.now() + 5 * 86_400_000 }).shut, lock({ lpUnlockAt: Date.now() + 90 * 86_400_000 }).shut], [false, true], 'a lock about to run out is no lock');
  assert.match(lock({ lpLockedPct: 84.9, lpPoolsUsd: 52_000 }).note, /84% of the \$52k/);
});

test('PAST: a crash before we started looking is seen (STACK)', () => {
  const k = (t: number, o: number, c: number, h = Math.max(o, c)) => ({ t: t * 3600, o, h, l: Math.min(o, c), c, v: 1 });
  const stack = pastRun([k(1, 2e-5, 6e-5), k(2, 6e-5, 1.0e-4, 5e-4), k(3, 1e-4, 1.7e-5), k(4, 1.7e-5, 2.5e-5)], 2.5e-5, 25_000)!;
  near(stack.highMcap, 100_000, 1);
  near(stack.worstLeft, 0.17, 0.001);
  assert.equal(crashed(stack, 25_000), true);
  assert.equal(crashed(stack, 60_000), false, 'it can earn its way back');
  assert.equal(pastRun(null, 1, 1), null, 'no history is not a clean history');
  const days = toDaily([k(1, 1, 2), k(5, 2, 3), k(30, 3, 1)]);
  assert.deepEqual(days.map((d) => [d.o, d.h, d.c, d.v]), [[1, 3, 3, 2], [3, 3, 1, 1]]);
});

test('PICKS: what is wrong right now keeps a coin off the list, whatever it scored', () => {
  assert.equal(whyHidden(pick(), { pass: true }), null);
  assert.equal(whyHidden(pick({ score: 77 }), { pass: false }), 'falling', 'ZECT: top of the list while dumping');
  assert.equal(whyHidden(pick({ holdersKept: 0.23 }), null), 'leaving', 'HIVE: holders down 77%');
  assert.equal(whyHidden(pick({ locks: poolLock({ pool: { shut: null, pct: null, usd: null } }) }), null), 'pool');
  assert.equal(whyHidden(pick({ locks: { shut: 10, total: 10, open: null } }), null), 'pool', 'saved by an older version: not confirmed');
  assert.equal(whyHidden(pick({ past: null }), null), null);
  assert.match(belowHigh(pick({ past: null })), /not known yet/, 'never silently passed off as a clean history');
  assert.equal(whyHidden(pick({ marketCapUsd: 14_000 }), null), 'crashed');
  assert.equal(whyHidden(pick(), null, { holders: 11_825, realBuyers24h: 6 }), 'bots', 'SANT');
  assert.deepEqual([{ holders: 4_787, realBuyers24h: 217 }, { holders: 8_059, realBuyers24h: 100 }, { holders: 177, realBuyers24h: 9 }, { holders: 9_000, realBuyers24h: 0 }].map((x) => whyHidden(pick(), null, x)), [null, null, null, null]);
  assert.deepEqual([belowHigh(pick()), belowHigh(pick({ marketCapUsd: 59_000 }))], ['33% below its high', 'at its high']);
  assert.deepEqual([stillSmall(pick({ early: false, ageHours: 100 })), stillSmall(pick({ early: false, ageHours: 200 })), stillSmall(pick({ early: false, ageHours: 100, marketCapUsd: 3e5 }))], [true, false, false]);
});

test('MILLIONAIRE GEMS: every rule must hold, and the payout is what the pool can really pay', () => {
  const l = millionaireGems([
    pick({ address: 'OK', score: 55 }), pick({ address: 'BEST', score: 70, marketCapUsd: 90_000, past: { highMcap: 90_000, worstLeft: 0.8 } }),
    pick({ address: 'PART', locks: poolLock({ pool: { shut: true, pct: 84, usd: 1 } }) }), pick({ address: 'QUIET', volume24hUsd: 4_000 }),
    pick({ address: 'BIG', marketCapUsd: 4e5, volume24hUsd: 9e5 }), pick({ address: 'TWO', marketCapUsd: 4e5, volume24hUsd: 1 }), pick({ address: 'NAME', sameName: 2 }),
    pick({ address: 'SALE', locks: poolLock({ theft: 'not checked yet: a test sale works' }) }),
  ]);
  assert.deepEqual(l.rows.map((r) => [r.address, r.hot]), [['OK', true], ['BEST', false]], 'the wildest kind first, then by score');
  assert.deepEqual(l.near.map((n) => n.address), ['PART', 'QUIET', 'BIG', 'NAME', 'SALE'], 'two things missing is not a near miss');
  assert.match(l.near[0].lacks, /84%/);
  near(payout(100, 20_000, 1), 98, 1);
  assert.ok(payout(100, 20_000, 100) < 9_100 && payout(100, 20_000, 100) > 8_800);
  const m = timesForPayout(100, 20_000, 1e6)!;
  near(payout(100, 20_000, m), 1e6, 10);
  assert.ok(m > 15_000, '$100 to $1M takes far more than 10,000x once the pool is counted');
});

test('PRICE: a dead launch pool left on DexScreener is not a price (CTRL)', () => {
  const pair = (address: string, dexId: string, usd: number | null, buys: number) => ({ chainId: 'solana', dexId, baseToken: { address }, priceUsd: '0.00002304', marketCap: 23_046, ...(usd === null ? {} : { liquidity: { usd } }), txns: { h1: { buys, sells: 0 } } });
  const got = parseLivePrices([pair('LEFT', 'meteoradbc', null, 0), pair('CURVE', 'pumpfun', null, 4), pair('QUIET', 'raydium', 180_000, 0)]);
  assert.deepEqual([...got.keys()], ['CURVE', 'QUIET'], 'a real pool with no trades this hour still counts');
  assert.deepEqual([got.get('CURVE')!.launchPool, got.get('QUIET')!.launchPool], [true, false]);
});

test('PRICE: tiny prices count their zeros', () => {
  assert.equal(fmtPrice(0.000001337), '$0.0(5)1337');
  assert.equal(fmtPrice(0.00004521), '$0.0(4)4521');
  assert.equal(fmtPrice(0.000512), '$0.0005120');
  assert.equal(fmtPrice(0.42), '$0.4200');
  assert.equal(fmtPrice(12.5), '$12.5000');
  assert.equal(fmtPrice(0), '');
  assert.equal(priceTitle(0.000001337), '$0.000001337');
});

test('NIGHT LOG: the list is marked on what it really listed, dead coins included', () => {
  const H = 3_600_000;
  const rows = [{ address: 'A', symbol: 'A', marketCapUsd: 100 }, { address: 'B', symbol: 'B', marketCapUsd: 200 }];
  let log = noteListed([], rows, 'overnight', 0);
  assert.equal(log.length, 2);
  assert.equal(noteListed(log, rows, 'overnight', 5 * H), log, 'once a day per coin');
  assert.equal(noteListed(log, rows, 'overnight', 25 * H).length, 4);
  assert.equal(nightDue(log[0], 7 * H), null);
  assert.deepEqual(nightDue(log[0], 8.5 * H), { hours: 8, missed: false });
  assert.deepEqual(nightDue(log[0], 12 * H), { hours: 8, missed: true }, 'a price hours late is not an answer');
  assert.equal(nightScore(log, 'overnight', 8), null);
  log = [{ ...log[0], after: { 8: 1.2 } }, { ...log[1], after: { 8: 0 } }, { ...log[0], after: { 8: null } }];
  assert.deepEqual(nightScore(log, 'overnight', 8), { hours: 8, checked: 2, up: 1, halved: 1, average: 0.6 });
});

test('OVERNIGHT: old, deep, spread out and not already falling; unknown never passes', () => {
  const now = 1_800_000_000_000;
  const base = jt({ createdMs: now - 30 * 86_400_000, at: now, holderCount: 5_000, marketCapUsd: 900_000 });
  const j = (o: Partial<JupToken> = {}): JupToken => ({ ...base, liquidityUsd: 60_000, top10Pct: 15, mintAuthorityActive: false, freezeAuthorityActive: false, suspicious: false, mayhem: false, h24: { ...base.h24, priceChange: 4 }, h1: { ...base.h1, priceChange: 0 }, ...o });
  assert.equal(overnightRow(j(), now)?.ageDays, 30);
  const day = (priceChange: number, volumeUsd: number | null) => overnightRow(j({ h24: { ...base.h24, priceChange, volumeUsd } }), now)?.calm;
  assert.deepEqual([day(4, 50_000), day(9, 50_000), day(4, 200_000), day(4, null)], [true, false, false, false], 'calm = small rise and little traded; unknown is not calm');
  const bad: Array<Partial<JupToken>> = [
    { createdMs: now - 6 * 86_400_000 }, { createdMs: null }, { liquidityUsd: 39_000 }, { liquidityUsd: null }, { holderCount: 900 }, { marketCapUsd: 6e6 },
    { top10Pct: 30 }, { top10Pct: null }, { mintAuthorityActive: null }, { freezeAuthorityActive: true }, { suspicious: true },
    { h24: { ...base.h24, priceChange: -25 } }, { h24: { ...base.h24, priceChange: null } }, { h1: { ...base.h1, priceChange: -12 } },
  ];
  for (const o of bad) assert.equal(overnightRow(j(o), now), null, JSON.stringify(o).slice(0, 60));
});

/* ── The "50% MIXED vs 30% WEAK" screenshot bug ────────────────────────── */

test('ACCURACY: the grade is monotonic — a better raw score can never show a lower grade', () => {
  for (const ceiling of [...Object.values(KING_GRADE.caps), 100]) {
    let prev = -1;
    for (let raw = 0; raw <= 100; raw += 0.5) {
      const g = capCurve(raw, ceiling);
      assert.ok(g >= prev, `ceiling ${ceiling}: raw ${raw} → ${g} < previous ${prev}`);
      assert.ok(g <= ceiling + 1e-9, `ceiling ${ceiling}: ${g} exceeds the cap`);
      prev = g;
    }
  }
});

test('ACCURACY: replay of the screenshot — the launch with MORE quality signals must not grade lower', () => {
  // Two unverified 2-minute-old launches; one has extra positive signals (the
  // "Q10" coins that were shown 30% WEAK next to plainer coins at 50% MIXED).
  const base = (): TokenAnalysis => {
    const t = structuredClone(FIXTURE_NEUTRAL);
    t.identity = { ...t.identity, ageMinutes: 2 };
    t.holders = null; t.behavior = null; t.deployer = null; t.smartMoney = null;
    t.socials = { website: null, twitter: null, telegram: null, verified: null };
    t.market = { ...t.market!, marketCapEur: 3000, liquidityEur: null, volume24hEur: null, lpStatus: 'unknown', sellSimulation: null };
    return t;
  };
  const plain = base();
  const better = base();
  better.socials = { website: 'https://x.example', twitter: 'https://x.com/x', telegram: 'https://t.me/x', verified: null };
  const g = (a: TokenAnalysis) => computeKingGrade(a, scoreToken(a), scoreQuality(a)).grade!;
  assert.ok(scoreQuality(better).qualityScore > scoreQuality(plain).qualityScore, 'precondition: more quality signals');
  assert.ok(g(better) >= g(plain), `better ${g(better)} vs plain ${g(plain)}`);
});

/* ── v2: second data source, speed, health, picks, sizing ──────────────── */

test('V2 RugCheck fallback: holders from the report, with pools / lockers / burns excluded', () => {
  const r = parseRugcheckReport({
    token: { mintAuthority: null, freezeAuthority: null, supply: 1e15, decimals: 6 },
    tokenMeta: { name: 'X', symbol: 'X', mutable: false },
    creator: 'DEV',
    totalHolders: 2400,
    rugged: false,
    knownAccounts: { POOLOWNER: { name: 'Pump Fun AMM', type: 'AMM' }, LOCKER: { name: 'Streamflow', type: 'LOCKER' } },
    markets: [{ pubkey: 'MKT', liquidityA: 'VAULT_A', liquidityB: 'VAULT_B', liquidityAAccount: { owner: 'POOLPDA' }, lp: { lpLockedPct: 100, lpLockedUSD: 50000 } }],
    topHolders: [
      { address: 'VAULT_A', owner: 'SOMEPDA', pct: 22, insider: false }, // pool vault by address
      { address: 't1', owner: 'POOLOWNER', pct: 8, insider: false }, // pool by known owner
      { address: 't2', owner: 'LOCKER', pct: 5, insider: false },
      { address: 't3', owner: 'alice', pct: 3, insider: true },
      { address: 't4', owner: 'alice', pct: 1, insider: true }, // same person, 2 accounts → 4%
      { address: 't5', owner: 'DEV', pct: 2, insider: false },
      { address: 't6', owner: 'bob', pct: 1.5, insider: false },
      { address: 't7', owner: 'weird', pct: 250 }, // implausible → skipped, never guessed
    ],
    risks: [{ name: 'Low Liquidity', level: 'warn' }],
  });
  assert.equal(r.status, 'ok');
  near(r.holders!.largestNonLpWalletPct, 4); // alice — NOT the 22% pool
  near(r.holders!.top10Pct, 7.5);
  near(r.holders!.bundledLaunchPct, 4); // insider-flagged supply
  near(r.holders!.devHoldsPct, 2);
  assert.equal(r.holders!.holderCount, null, 'its total counts empty accounts: 3 to 5 times too many');
  assert.equal(r.mint!.mintAuthorityActive, false);
  assert.equal(r.mint!.freezeAuthorityActive, false);
  assert.equal(r.mint!.metadataMutable, false);
  assert.equal(r.mint!.transferFeeBps, null, 'extensions not in the report → unknown, not 0%');
  assert.equal(r.lpStatus, 'locked');
  assert.equal(r.rugged, false);
  assert.deepEqual(r.externalFlags, ['RugCheck: Low Liquidity']);
});

test('V2 RugCheck fallback: unknown shapes become unknown, never a fabricated verdict', () => {
  const empty = parseRugcheckReport({});
  assert.equal(empty.holders, null);
  assert.equal(empty.mint, null, 'no token object → authorities NOT attested');
  assert.equal(empty.lpStatus, null);
  assert.equal(empty.rugged, null);
  const live = parseRugcheckReport({ token: { mintAuthority: 'SomeAuthority111', freezeAuthority: null } });
  assert.equal(live.mint!.mintAuthorityActive, true);
  // A rugged verdict is a hard stop everywhere.
  const t = structuredClone(FIXTURE_NEUTRAL);
  t.audit = { rugged: true, flags: [] };
  const risk = scoreToken(t);
  assert.ok(risk.riskScore >= 60);
  assert.ok(computeKingGrade(t, risk, scoreQuality(t)).grade! <= 10);
  assert.equal(assessRugPotential(t, risk).verdict, 'HIGH');
});

test('V2 speed: the mint account carries the supply (no separate supply call) and all trap flags', () => {
  const m = parseMintAccount({
    owner: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
    data: { parsed: { type: 'mint', info: { mintAuthority: null, freezeAuthority: 'F', decimals: 6, supply: '1000000000000000',
      extensions: [{ extension: 'transferFeeConfig', state: { olderTransferFee: { transferFeeBasisPoints: 0 }, newerTransferFee: { transferFeeBasisPoints: 500 } } }] } } },
  })!;
  assert.equal(m.supply, 1_000_000_000);
  assert.equal(m.decimals, 6);
  assert.equal(m.mint.freezeAuthorityActive, true);
  assert.equal(m.mint.mintAuthorityActive, false);
  assert.equal(m.mint.transferFeeBps, 500);
  assert.equal(parseMintAccount(null), null);
  assert.equal(parseMintAccount({ data: { parsed: { type: 'account', info: {} } } }), null, 'a token ACCOUNT is not a mint');
});

test('V2 health: Jupiter failover stays green; a removed source is never green; no warnings without a problem', () => {
  const h = (key: string, recent: boolean[], blocked = false): SourceHealth => ({ key, ok: 0, fail: 0, lastOkAt: null, lastFailAt: null, lastStatus: null, recent, blocked });
  const by = (raw: SourceHealth[], id: string) => summarizeHealth(raw).find((r) => r.id === id);
  const normal = [h('lite-api.jup.ag', [true, true]), h('api.rugcheck.xyz', [true, true, true]), h('api.dexscreener.com', [true, true])];
  assert.equal(by(normal, 'launches')!.status, 'ok');
  assert.equal(by(normal, 'holders')!.status, 'ok');
  assert.ok(summarizeHealth(normal).every((r) => r.note === null), 'nothing to worry about → no notes');
  assert.equal(by(normal, 'chain'), undefined, 'no RPC row unless the user added a key');
  assert.equal(by(normal, 'history')!.status, 'idle');
  assert.equal(by([h('lite-api.jup.ag', [false, false, false]), h('api.jup.ag', [true, true])], 'launches')!.status, 'ok');
  const down = by([h('lite-api.jup.ag', [false, false, false]), h('api.jup.ag', [false, false, false])], 'launches')!;
  assert.equal(down.status, 'down');
  assert.match(down.note!, /not answering/);
  // A long history of successes must not hide a source that JUST started failing.
  assert.equal(by([h('lite-api.jup.ag', [...Array(12).fill(true), ...Array(8).fill(false)])], 'launches')!.status, 'down');
  const broken = by([h('api.rugcheck.xyz', [false, false, false])], 'holders')!;
  assert.equal(broken.status, 'down');
  assert.match(broken.note!, /Helius/);
});

test('V2 Top Picks: one merged list, best first, only coins that currently pass', () => {
  const radar = (address: string, verdict: RadarRow['verdict'], score: number, passed = true, kind: 'deep' | 'quick' = 'deep'): RadarRow => ({
    address, symbol: address, name: null, kind, stage: 'ROOTED', verdict, score, rank: 50, passed, ageDays: 5,
    marketCapUsd: 1e6, liquidityUsd: 1e5, headline: 'h', checkedAt: 0, deepAt: 0,
  });
  const feedRow = (address: string, verdict: 'STRONG' | 'PROMISING', score: number, over: Partial<FeedRow> = {}): FeedRow => ({
    address, symbol: address, name: null, ageMinutes: 14 * 60, marketCapEur: 9000, priceUsd: null, riskScore: 10, signal: 'NEUTRAL',
    topReason: null, qualityScore: null, grade: 38, gem: false, rugVerdict: 'UNVERIFIED', liveState: 'UNKNOWN', graduated: false, holderCount: 40, curveProgressPct: 12,
    narratives: [], twitter: null, tracked: false, early: { score, raw: score, verdict, headline: 'x' }, insufficientData: false, unverified: true, scannedAt: 0, ...over,
  });
  const gem = (address: string, status: 'ACTIVE' | 'DROPPED'): TrackedGem => ({
    address, symbol: address, source: 'auto', spottedAt: 0, bornAt: Date.now() - 30 * 3_600_000, spottedMcap: 50_000, status, dropReason: null, stage: 'SPROUT',
    verdict: 'STRONG', score: 80, lastMcap: 150_000, peakMcap: 150_000, lastCheckedAt: 0, nextCheckAt: 0, fired: [],
    events: [{ at: 0, text: '2× since spotted', tone: 'good' }], snapshots: [],
  });
  const picks = buildPicks(
    [gem('HELD', 'ACTIVE'), gem('GONE', 'DROPPED')],
    [radar('CAND', 'CANDIDATE', 90), radar('WATCHY', 'WATCH', 60), radar('FAILED', 'NOT_A_HOLD', 30, false), radar('QUEUED', null, 0, true, 'quick'), radar('HELD', 'WATCH', 55)],
    [feedRow('SEEDY', 'STRONG', 70), feedRow('MEH', 'PROMISING', 50), feedRow('DUMPER', 'STRONG', 75, { liveState: 'DUMPING' }), feedRow('CAND', 'STRONG', 99)],
  );
  assert.deepEqual(picks.map((p) => p.address), ['SEEDY', 'MEH', 'HELD', 'CAND', 'WATCHY'], 'early low caps, then other early coins, then older ones however high they score');
  assert.deepEqual(picks.map((p) => p.early), [true, true, true, false, false]);
  assert.deepEqual(picks.map((p) => p.lowCap), [true, true, false, false, false]);
  const wait = (address: string, hours: number, raw: number, over: Partial<FeedRow> = {}) => feedRow(address, 'PROMISING', 30, { ageMinutes: hours * 60, early: { score: 30, raw, verdict: 'TOO_NEW', headline: 'x' }, ...over });
  assert.deepEqual(nextInLine([wait('LATER', 5, 50), wait('SOON', 11, 60), wait('BABY', 0.5, 90), wait('GROWN', 13, 90), wait('DUMP', 6, 90, { liveState: 'DUMPING' }), feedRow('PICK', 'STRONG', 70)]).map((r) => r.address), ['SOON', 'LATER'], 'next in line: 1 to 12 hours, alive, strongest first');
  assert.deepEqual([timesTo(50_000), timesTo(900_000), timesTo(null)], [20, null, null]);
  for (const ageMinutes of [1, 39, 11 * 60, null]) {
    assert.equal(buildPicks([], [], [feedRow('KEK', 'STRONG', 89, { ageMinutes })]).length, 0, `never a pick at ${ageMinutes} min`);
  }
  const many = buildPicks([], Array.from({ length: 30 }, (_, i) => radar(`R${i}`, 'CANDIDATE', 90)), [feedRow('TINY', 'STRONG', 66)]);
  assert.equal(many[0].address, 'TINY', 'bigger coins can never push an early low cap off the list');
  const held = picks.find((p) => p.address === 'HELD')!;
  assert.equal(held.source, 'tracked', 'the tracked entry (with its multiple) wins over the radar row');
  near(held.multiple, 3);
  assert.equal(picks.find((p) => p.address === 'CAND')!.source, 'radar', 'deep-checked evidence beats a launch score for the same coin');
  assert.equal(picks.find((p) => p.address === 'SEEDY')!.deepChecked, false);
});

test('V2 sizing: a ceiling from YOUR bankroll, smaller for newer coins, capped by the pool, $0 for rejects', () => {
  assert.equal(planPosition(null, null, 'young', 5000).maxUsd, null); // no bankroll → no number
  assert.equal(planPosition(1000, 2, 'young', null).maxUsd, 20); // 2% of $1,000
  assert.equal(planPosition(1000, 2, 'launch', null).maxUsd, 10); // half size at launch
  assert.equal(planPosition(1000, 2, 'rooted', null).maxUsd, 30); // 1.5× once it passed the long-hold screen
  assert.equal(planPosition(1000, 2, 'reject', 99999).maxUsd, 0);
  const capped = planPosition(100_000, 2, 'young', 180);
  assert.equal(capped.maxUsd, 180); // pool can't absorb more
  assert.ok(capped.notes.some((n) => /Capped by the pool/.test(n)));
  assert.equal(planPosition(1000, 50, 'young', null).maxUsd, 50, 'risk per pick is clamped to 5%');
  assert.equal(planPosition(1000, 2, 'young', null).notes.some((n) => /50 such losses in a row/.test(n)), true);
  assert.ok(planPosition(10_000, 2, 'young', null).maxUsd! <= 200, 'a ceiling never rounds up');
});

/* ── pump.fun curves and PumpSwap, checked against on-chain accounts ────── */

test('curve progress is right whatever the curve is priced in', () => {
  // Real coins, Dec 2026: Jupiter's price and liquidity vs the curve account.
  const near = (liq: number, mcap: number, chain: number, name: string) => {
    const p = curveProgressFromLiquidity(liq, mcap / 1e9)!;
    assert.ok(Math.abs(p - chain) < 1.5, `${name}: ${p.toFixed(1)} vs ${chain} on-chain`);
  };
  near(6444, 21583, 91.3, 'XMASEVE (SOL)');
  near(8557, 21459, 59.7, 'Etchz (ZEC)');
  near(7151, 14973, 43.5, 'VTC (WBTC)');
  near(6532, 12268, 35.8, 'ZPAY (ZEC)');
  near(3710, 7086, 37.4, 'JINGLEBALL (SOL)');
  assert.equal(curveProgressFromLiquidity(null, 1e-5), null);
  assert.equal(curveProgressFromLiquidity(500, 1e-5), null, '50M coins left is no pump.fun curve');
});

test('"9 buys and no sells" is zero sells, not unknown; an empty window stays unknown', () => {
  const j = parseJupToken({ ...LIVE.onCurve, stats5m: { numBuys: 9, numTraders: 4 }, stats1h: {} })!;
  assert.deepEqual([j.m5.buys, j.m5.sells, j.m5.netBuyers], [9, 0, 0]);
  assert.deepEqual([j.h1.buys, j.h1.sells, j.h1.netBuyers], [null, null, null]);
});

test("a stranger's dust pool never stands in for the coin's real market", () => {
  const pair = (dexId: string, usd: number | null) => ({ chainId: 'solana', dexId, baseToken: { address: 'M' }, ...(usd === null ? {} : { liquidity: { usd } }) });
  const best = (...p: unknown[]) => (deepestByMint(p).get('M') as { dexId: string }).dexId;
  assert.equal(best(pair('meteora', 0), pair('pumpswap', null), pair('pumpfun', null)), 'pumpswap', 'just graduated');
  assert.equal(best(pair('meteora', 1.02), pair('pumpfun', null)), 'pumpfun', 'still on the curve');
  assert.equal(best(pair('pumpfun', null), pair('pumpswap', 8192)), 'pumpswap');
  assert.equal(best(pair('pumpswap', 9000), pair('raydium', 20000)), 'raydium', 'real depth still wins');
});

/* ── ⚡ Live signals ─────────────────────────────────────────────────────── */

const MIN = 60_000;
/** A steady, growing coin measured every 15s for `mins`; `f` bends it. */
const track = (mins: number, f: (t: number, x: LiveTick) => Partial<LiveTick> = () => ({})): LiveTick[] =>
  Array.from({ length: mins * 4 + 1 }, (_, i) => {
    const t = i / 4;
    const x: LiveTick = { t: t * MIN, mcap: 50_000, liquidity: 15_000, holders: 300, devPct: 3, buys: 40, sells: 30, netBuyers: 12 };
    return { ...x, ...f(t, x) };
  });

test('signals: danger is named, with its reason', () => {
  const ok = { passes: true };
  const rule = (s: LiveTick[], c: SignalContext = ok) => { const r = judge(s, c); return `${r.kind}:${r.rule}`; };
  assert.equal(rule(track(20)), 'CALM:calm');
  assert.equal(rule(track(20, (t) => (t > 18 ? { devPct: 0.5 } : {}))), 'WARN:dev-sold');
  assert.equal(rule(track(20, (t) => (t > 18 ? { liquidity: 6_000 } : {}))), 'WARN:liquidity', 'money out, price unchanged');
  assert.equal(rule(track(20, (t) => (t > 18 ? { mcap: 32_000, liquidity: 12_000 } : {}))).startsWith('WARN'), false, 'liquidity falling WITH the price is not a pull');
  assert.equal(rule(track(20, (t) => ({ holders: Math.round(300 - t * 2) }))), 'WARN:holders');
  assert.equal(rule(track(20, (t) => (t > 19 ? { mcap: 20_000, liquidity: 9_000 } : {}))), 'WARN:crash');
  assert.equal(rule(track(20, (t) => ({ mcap: t < 16 ? 50_000 : 50_000 - (t - 16) * 4_500 }))), 'CALM:falling', 'a slower slide is said, not shouted');
  assert.match(judge(track(20, (t) => (t > 19.5 ? { mcap: 34_000 } : {})), ok).title, /^Crashing: down 32% in \d+ seconds\.$/);
  assert.equal(rule(track(20, (t) => (t > 19 ? { mcap: null, liquidity: 0 } : {}))), 'EXIT:drained');
  assert.notEqual(rule(track(20, (t) => (t === 20 ? { mcap: null, liquidity: 0 } : {}))), 'EXIT:drained', 'one bad reading is not a rug');
  assert.equal(rule(track(20, () => ({ sells: 80, buys: 30, netBuyers: -9 }))), 'CALM:selling');
  assert.equal(judge([], ok).kind, 'WAIT');
});

test('signals: your own entry decides stop, trailing exit and profit', () => {
  const at = (entryMcap: number, peakMcap = 50_000) => { const r = judge(track(20), { passes: true, entryMcap, peakMcap }); return `${r.kind}:${r.rule}`; };
  assert.equal(at(100_000), 'LIMIT:stop');
  assert.equal(at(24_000), 'PROFIT:profit-2x');
  assert.equal(at(9_000), 'PROFIT:profit-5x');
  assert.equal(at(40_000, 120_000), 'LIMIT:trail', 'was 3x, now 1.25x');
  assert.equal(at(45_000), 'CALM:calm');
  assert.match(judge(track(20), { passes: true, entryMcap: 25_000 }).reasons[0], /Selling 50%/);
  // Bought after a fall from 100k to 50k: that high was never their profit.
  const fell = track(20, (t) => ({ mcap: t < 5 ? 100_000 : 50_000, liquidity: t < 5 ? 21_000 : 15_000 }));
  assert.notEqual(judge(fell, { passes: true, entryMcap: 50_000, peakMcap: 50_000 }).rule, 'trail');
  // Two things at once: both are reported, neither hides the other's alert.
  const both = judge(track(20, (t) => (t > 18 ? { devPct: 0.5 } : {})), { passes: true, entryMcap: 100_000 });
  assert.deepEqual(both.events.map((e) => e.rule), ['stop', 'dev-sold']);
});

test('signals: only facts and your own lines may pop up', () => {
  for (const r of ['drained', 'crash', 'dev-sold', 'liquidity', 'stop', 'trail', 'profit-2x']) assert.ok(popsUp(r), r);
  for (const r of ['holders', 'chasing', 'falling', 'selling', 'calm']) assert.ok(!popsUp(r), r);
  const old = (kind: 'EXIT' | 'WARN', rule: string): AlertEntry => ({ id: rule, address: 'A', symbol: 'A', kind, rule, title: '', at: 0, mcap: 10, after: {} });
  assert.deepEqual(upgradeLog([old('EXIT', 'stop'), old('EXIT', 'dev-sold'), old('EXIT', 'collapse'), old('WARN', 'pressure'), old('WARN', 'entry'), old('EXIT', 'drained')]).map((e) => `${e.kind}:${e.rule}`), ['LIMIT:stop', 'WARN:dev-sold', 'EXIT:drained']);
});

test('signals: no "buy" or "dip" label, only plain facts; a spike says do not chase', () => {
  const growing = track(20, (t) => ({ holders: Math.round(300 + t * 4) }));
  const say = (s: LiveTick[], c: SignalContext = { passes: true }) => { const r = judge(s, c); assert.deepEqual(r.events, []); return `${r.kind}:${r.rule} ${r.title}`; };
  assert.match(say(growing), /^CALM:moving Holders growing: \d+ → 380\.$/);
  assert.match(say(growing, { passes: false, blocker: 'Dev holds 9%' }), /^WAIT:wait .*Dev holds 9%/);
  assert.match(say(growing, { passes: null }), /still running/);
  assert.match(say(track(20, (t) => ({ mcap: t < 8 ? 50_000 : 37_500, liquidity: 13_000 }))), /^CALM:moving 25% below its recent high\.$/);
  assert.match(say(track(20, (t) => ({ mcap: t > 12 ? 90_000 : 50_000 }))), /^WAIT:chasing Up 80% in 10 minutes: don't chase/);
});

test('live series: an hour stays small, one absurd price is not believed', () => {
  const s = emptySeries();
  const tick = (t: number, mcap: number | null): LiveTick => ({ t, mcap, liquidity: null, holders: null, devPct: null, buys: null, sells: null, netBuyers: null });
  for (let i = 0; i < 5400; i++) addTick(s, tick(i * 1000, 50_000 + i));
  assert.ok(s.ticks.length < 420, `${s.ticks.length} points for 90 minutes at one a second`);
  assert.ok(s.ticks[s.ticks.length - 1].t - s.ticks[0].t > 60 * MIN, 'still covers an hour');
  addTick(s, tick(5400_000, 900_000));
  assert.equal(s.ticks[s.ticks.length - 1].mcap, null, 'an 16x jump in a second waits for a second reading');
  addTick(s, tick(5401_000, 55_500));
  assert.equal(s.ticks[s.ticks.length - 1].mcap, 55_500);
  addTick(s, tick(5402_000, 9_000));
  addTick(s, tick(5403_000, 8_800));
  assert.equal(s.ticks[s.ticks.length - 1].mcap, 8_800, 'a real crash is believed on the second reading');
  assert.equal(sparkline(s).length, 40);
});

test('alert log: a warning was right when the price fell', () => {
  const e = (kind: 'EXIT' | 'WARN', at60: number | null): AlertEntry => ({ id: `${Math.random()}`, address: 'A', symbol: 'A', kind, rule: 'x', title: '', at: 0, mcap: 10, after: { '15': 1, '60': at60 } });
  const s = scoreAlerts([e('EXIT', 0), e('EXIT', 0.5), e('EXIT', 1.4), e('WARN', 2), e('WARN', 0.9), e('WARN', null)]);
  assert.deepEqual(s.map((x) => [x.kind, x.measured, x.right]), [['EXIT', 3, 2], ['WARN', 2, 1]]);
  const fresh: AlertEntry = { ...e('EXIT', null), after: {} };
  assert.equal(dueCheck(fresh, 10 * MIN), null);
  assert.deepEqual(dueCheck(fresh, 16 * MIN), { min: 15, missed: false });
  assert.deepEqual(dueCheck(fresh, 300 * MIN), { min: 15, missed: true }, 'the browser was closed: not counted');
  assert.equal(parseMoney('45k'), 45_000);
  assert.equal(parseMoney('$1.2M'), 1_200_000);
  assert.equal(parseMoney('abc'), null);
});


console.log(`\n${passed} tests passed${failed ? `, ${failed} FAILED` : ''}.`);
if (failed > 0) process.exitCode = 1;
