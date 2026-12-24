/**
 * lib/riskScorer.ts — pure, unit-testable risk scoring.
 *
 * scoreToken(analysis) → { riskScore 0–100, signal, reasons, mitigations, dataGaps }
 *
 * Principles:
 *  - Additive points from config.WEIGHTS, clamped to [0, 100].
 *  - `null` inputs NEVER score points. They become entries in `dataGaps`
 *    ("we could not check X") so the UI can say "data unavailable" instead of
 *    faking confidence in either direction.
 *  - Mitigations are negative points, capped at -config.MITIGATION_CAP total,
 *    applied AFTER the positive sum. A clean-looking token can reach 0, but the
 *    UI must always frame low scores as "lower observed risk ≠ safe".
 *  - No I/O, no chrome.* — this file must stay importable from plain Node tests.
 */

import { LIMITS, MITIGATION_CAP, SIGNAL_THRESHOLDS, WEIGHTS } from '../config.ts';
import { assessLiveState } from './liveState.ts';
import type { RiskReason, RiskResult, Signal, TokenAnalysis } from './types.ts';

type Weights = typeof WEIGHTS;
type Limits = typeof LIMITS;

export function signalForScore(score: number, thresholds = SIGNAL_THRESHOLDS): Signal {
  for (const t of thresholds) {
    if (score >= t.min) return t.signal;
  }
  return 'NEUTRAL';
}

export function scoreToken(a: TokenAnalysis, w: Weights = WEIGHTS, l: Limits = LIMITS): RiskResult {
  const reasons: RiskReason[] = [];
  const mitigations: RiskReason[] = [];
  const dataGaps: string[] = [];

  const hit = (points: number, text: string) => reasons.push({ points, text });
  const mitigate = (points: number, text: string) => mitigations.push({ points, text });
  const gap = (text: string) => dataGaps.push(text);

  /* ── Token structure (high weight) ─────────────────────────────────── */
  const mint = a.mint;
  if (!mint) {
    gap('On-chain mint data unavailable — mint/freeze authority and Token-2022 fees were NOT checked.');
  } else {
    if (mint.mintAuthorityActive === true) {
      hit(w.mintAuthorityActive, 'Mint authority active — supply can be inflated at any time.');
    } else if (mint.mintAuthorityActive === null) {
      gap('Mint authority status unknown.');
    }

    if (mint.freezeAuthorityActive === true) {
      hit(w.freezeAuthorityActive, 'Freeze authority active — dev can freeze holder wallets (honeypot-style trap).');
    } else if (mint.freezeAuthorityActive === null) {
      gap('Freeze authority status unknown.');
    }

    if (mint.transferFeeBps !== null) {
      if (mint.transferFeeBps > l.transferFeeVeryHighBps) {
        hit(
          w.transferFeeVeryHigh,
          `Token-2022 transfer fee is ${(mint.transferFeeBps / 100).toFixed(1)}% — very high transfer tax reduces exit value.`,
        );
      } else if (mint.transferFeeBps > l.transferFeeHighBps) {
        hit(
          w.transferFeeHigh,
          `Token-2022 transfer fee is ${(mint.transferFeeBps / 100).toFixed(1)}% — high transfer tax reduces exit value.`,
        );
      }
    } else if (mint.isToken2022 === true) {
      gap('Token-2022 mint but transfer-fee extension could not be read.');
    }

    if (mint.feeAuthorityActive === true) {
      hit(w.feeAuthorityActive, 'Fee/withdraw authority still active — fees can be changed after you buy.');
    }

    if (mint.metadataMutable === true) {
      hit(w.metadataMutable, 'Metadata mutable — token identity (name/symbol/socials) can be changed post-launch.');
    } else if (mint.metadataMutable === null) {
      gap('Metadata mutability unknown (needs a DAS-capable RPC such as Helius).');
    }

    /* Token-2022 trap extensions — the current generation of rug tricks. */
    if (mint.permanentDelegateActive === true) {
      hit(w.permanentDelegate, 'PERMANENT DELEGATE set — the dev can seize tokens out of your wallet.');
    }
    if (mint.nonTransferable === true) {
      hit(w.nonTransferable, 'Token is NON-TRANSFERABLE (soulbound) — you cannot sell at all.');
    }
    if (mint.defaultAccountFrozen === true) {
      hit(w.defaultAccountFrozen, 'New holder accounts start FROZEN — classic modern honeypot setup.');
    }
    if (mint.transferHookActive === true) {
      hit(w.transferHook, 'Transfer hook installed — transfers run dev code that can block sells.');
    }
    if (
      mint.isToken2022 === true &&
      (mint.permanentDelegateActive === null || mint.transferHookActive === null)
    ) {
      gap('Token-2022 extension traps (permanent delegate / transfer hook) could not be read.');
    }
  }

  /* ── Liquidity, LP status & sell simulation ────────────────────────── */
  const market = a.market;
  const lpSecured = market ? market.lpStatus === 'burned' || market.lpStatus === 'locked' : null;
  if (!market) {
    gap('Market data (liquidity, market cap, LP status) unavailable.');
  } else {
    if (market.lpStatus === 'unknown') {
      gap('LP burn/lock status could not be determined.');
    } else if (lpSecured === false) {
      const detail = market.lpStatus === 'deployer_held' ? 'held by the deployer' : 'unlocked';
      hit(w.lpNotSecured, `LP not burned/locked (${detail}) — liquidity can be pulled: classic rug vector.`);
    }

    const sim = market.sellSimulation;
    if (sim === null) {
      gap('Sell simulation unavailable — honeypot-like behavior was NOT checked.');
    } else if (!sim.ok || (sim.slippagePct !== null && sim.slippagePct > l.sellSlippageMaxPct)) {
      const why = !sim.ok ? 'a simulated sell fails' : `simulated sell slippage is ${sim.slippagePct}%`;
      hit(w.sellSimulationFailed, `Honeypot-like behavior detected — ${why}.`);
    }

    if (market.liquidityEur !== null && market.marketCapEur !== null) {
      if (market.liquidityEur < l.thinLiquidityEur && market.marketCapEur > l.thinLiqMcapEur) {
        hit(
          w.thinLiquidityVsMcap,
          `Thin liquidity ($${fmtK(market.liquidityEur)}) vs. cap ($${fmtK(market.marketCapEur)}) — easy to manipulate.`,
        );
      }
      if (market.marketCapEur < l.microMcapEur && lpSecured === false) {
        hit(w.microMcapUnlockedLp, `Micro cap ($${fmtK(market.marketCapEur)}) with unsecured LP — high rug exposure.`);
      }
    } else {
      gap('Liquidity/market-cap figures incomplete.');
    }
  }

  /* ── Live state: has the rug ALREADY happened? (highest-weight reality) ── */
  const live = assessLiveState(a.market);
  if (live.state === 'DEAD') {
    hit(w.alreadyDead, `ALREADY RUGGED/DEAD — ${live.reasons[0] ?? 'market collapsed.'}`);
  } else if (live.state === 'DUMPING') {
    hit(w.activelyDumping, `DUMPING NOW — ${live.reasons[0] ?? 'price falling hard.'}`);
  } else if (live.state === 'UNKNOWN' && a.market !== null) {
    gap('Live price momentum unavailable — cannot tell if it is already dumping.');
  }

  // An independent auditor's "rugged" verdict is treated like a collapse we
  // measured ourselves — two sources can disagree on scores, not on this.
  if (a.audit?.rugged === true && live.state !== 'DEAD') {
    hit(w.alreadyDead, 'Marked as RUGGED by RugCheck (independent auditor).');
  }

  /* ── Holder concentration ──────────────────────────────────────────── */
  const h = a.holders;
  if (!h) {
    gap('Holder distribution unavailable.');
  } else {
    if (h.top10Pct !== null && h.top10Pct > l.top10Pct) {
      hit(w.top10Concentrated, `Top 10 holders control ${h.top10Pct.toFixed(0)}% of supply (LP/burn excluded).`);
    }
    if (h.largestNonLpWalletPct !== null && h.largestNonLpWalletPct > l.singleWalletPct) {
      hit(w.singleWalletDominant, `A single non-LP wallet holds ${h.largestNonLpWalletPct.toFixed(0)}% of supply.`);
    }
    if (
      h.top5Pct !== null &&
      h.holderCount !== null &&
      h.top5Pct > l.top5Pct &&
      h.holderCount >= l.top5MinHolders
    ) {
      hit(
        w.top5EffectiveConcentration,
        `Top 5 wallets hold ${h.top5Pct.toFixed(0)}% despite ${h.holderCount} holders — looks distributed but is effectively concentrated.`,
      );
    }
    if (h.devHoldsPct !== null && h.devHoldsPct >= l.devHoldsPct) {
      hit(w.devHoldingsHigh, `Dev wallet holds ${h.devHoldsPct.toFixed(1)}% of supply — can dump on holders.`);
    }
    if (h.bundledLaunchPct !== null && h.bundledLaunchPct > l.bundledPct) {
      hit(
        w.bundledLaunch,
        `${h.bundledLaunchPct.toFixed(0)}% of supply was bundled/sniped at launch by wallets funded from one source.`,
      );
    }
  }

  if (a.suspicious === true) hit(w.flaggedSuspicious, 'Flagged as suspicious by Jupiter.');

  /* ── Launch-platform reality (pump.fun etc.) ───────────────────────── */
  const launch = a.launch;
  if (launch) {
    if (launch.bannedOnPlatform === true) {
      hit(w.platformBanned, 'Banned/flagged on its own launch platform.');
    }
    if (launch.mayhem === true) {
      hit(w.mayhemActive, "Mayhem mode — the platform's bot holds half the supply and moves the price; the market cap isn't real demand.");
    }
    if (launch.bondingCurveComplete === false) {
      hit(w.bondingCurveActive, 'Still on the launch bonding curve — ultra-early, most such coins fail.');
    }
    if (a.identity.ageMinutes !== null && a.identity.ageMinutes < l.youngAgeMinutes) {
      hit(
        w.brandNewLaunch,
        `Brand-new launch (${Math.round(a.identity.ageMinutes)} min) — the peak rug/failure window.`,
      );
    }
    // Early-stage concentration: while the coin is STILL ON THE CURVE, whale
    // thresholds are much lower — supply grabbed this early is dev/snipers who
    // can dump at any second (curve accounts are already excluded upstream).
    if (launch.bondingCurveComplete === false && a.holders) {
      const lw = a.holders.largestNonLpWalletPct;
      if (lw !== null && lw >= l.earlyWhalePct) {
        hit(w.earlyWhaleWallet, `One wallet already grabbed ${lw.toFixed(1)}% of total supply this early — dev/sniper dump risk.`);
      }
      const t10 = a.holders.top10Pct;
      if (t10 !== null && t10 >= l.earlyTop10Pct) {
        hit(w.earlyTopConcentration, `Top wallets already hold ${t10.toFixed(1)}% of supply this early.`);
      }
    }
  }

  /* ── Age & behavior ────────────────────────────────────────────────── */
  const b = a.behavior;
  if (b) {
    if (b.mcapSpikeNoOrganicVolume === true) {
      hit(w.mcapSpikeNoOrganicVolume, 'Market cap spiked with no matching organic volume.');
    }
    if (a.identity.ageMinutes !== null && a.identity.ageMinutes < l.youngAgeMinutes && b.abnormalEarlyVolume === true) {
      hit(
        w.youngTokenAbnormalVolume,
        `Token is only ${Math.round(a.identity.ageMinutes)} min old with abnormal volume.`,
      );
    }
    if (b.deployerLinkedSelling === true) {
      hit(w.deployerLinkedSelling, 'Deployer-linked wallets are selling shortly after launch.');
    }
    if (b.volumeSpikeFlatPrice === true) {
      hit(w.volumeSpikeFlatPrice, 'Volume spike with flat price — wash-trading pattern.');
    }
    if (b.manySmallBuysOneHugeSell === true) {
      hit(w.manySmallBuysOneHugeSell, 'Many small buys followed by one huge sell — exit-scam pattern.');
    }
  } else {
    gap('Trade-behavior heuristics unavailable.');
  }

  /* ── Deployer history ──────────────────────────────────────────────── */
  const d = a.deployer;
  if (!d) {
    gap('Deployer wallet history unavailable.');
  } else {
    if (d.priorRugs !== null && d.priorRugs > 0) {
      hit(w.deployerPriorRugs, `Deployer wallet linked to ${d.priorRugs} prior rug${d.priorRugs > 1 ? 's' : ''}.`);
    }
    if (d.fundingSource === 'known_rugger') {
      hit(w.deployerFundedByRugger, 'Deployer was funded from a wallet linked to known rugs.');
    }
    if (
      d.priorLaunches !== null &&
      d.priorDeadLaunches !== null &&
      d.priorLaunches >= l.serialMinLaunches &&
      d.priorDeadLaunches / d.priorLaunches >= l.serialDeadRatio
    ) {
      hit(
        w.serialDeployer,
        `Serial launcher — this dev made ${d.priorLaunches.toLocaleString('en-US')} coins before; ${(d.priorLaunches - d.priorDeadLaunches).toLocaleString('en-US')} ever graduated.`,
      );
    } else if (d.priorLaunches !== null && d.priorLaunches >= 3 && (d.graduatedLaunches ?? 0) === 0) {
      hit(w.repeatLauncher, `Dev launched ${d.priorLaunches} coins before and none graduated.`);
    }
  }

  /* ── Socials ───────────────────────────────────────────────────────── */
  const s = a.socials;
  if (!s) {
    gap('Social links unavailable.');
  } else {
    const hasAny = Boolean(s.website || s.twitter || s.telegram);
    if (!hasAny) {
      hit(w.noSocials, 'No website, Twitter or Telegram found.');
    } else if (s.verified === false) {
      hit(w.unverifiedSocials, 'Socials present but unverified.');
    } else if (s.verified === true) {
      mitigate(w.verifiedSocials, 'Verified website/Twitter/Telegram.');
    }
  }

  /* ── Smart money (GMGN data) ───────────────────────────────────────── */
  const sm = a.smartMoney;
  if (sm) {
    if (sm.exiting === true) {
      hit(w.smartMoneyExiting, 'Smart-money wallets are exiting this token.');
    } else if (sm.accumulating === true) {
      const strong = sm.walletCount !== null && sm.walletCount >= l.smartMoneyStrongWallets;
      mitigate(
        strong ? w.smartMoneyAccumulatingStrong : w.smartMoneyAccumulatingLight,
        `Known smart-money wallets accumulating${sm.walletCount ? ` (${sm.walletCount} wallets)` : ''}.`,
      );
    }
  } else {
    gap('Smart-money flow data unavailable.');
  }

  /* ── Total: positives, capped mitigations, clamp ───────────────────── */
  const positive = reasons.reduce((sum, r) => sum + r.points, 0);
  const rawMitigation = mitigations.reduce((sum, r) => sum + r.points, 0); // negative
  // Good socials or smart-money interest don't soften a coin that has ALREADY
  // collapsed or been marked rugged — there is nothing left to mitigate.
  const terminal = live.state === 'DEAD' || a.audit?.rugged === true;
  const cappedMitigation = terminal ? 0 : Math.max(rawMitigation, -MITIGATION_CAP);
  const riskScore = clamp(Math.round(positive + cappedMitigation), 0, 100);

  reasons.sort((x, y) => y.points - x.points);

  // If none of the three core sources produced anything, refuse to pretend.
  const insufficientData = a.mint === null && a.market === null && a.holders === null;

  return {
    riskScore,
    signal: signalForScore(riskScore),
    reasons,
    mitigations,
    dataGaps,
    insufficientData,
  };
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

function fmtK(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}k`;
  return n.toFixed(0);
}
