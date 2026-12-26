/**
 * lib/merge.ts — many sources in, ONE TokenAnalysis out. Pure, unit-tested.
 *
 * Precedence, and why:
 *  - price / market cap / liquidity / flow: Jupiter, then DexScreener, then
 *    GMGN. One primary everywhere, so a coin's "×since spotted" never jumps
 *    because two sources disagree.
 *  - authorities and Token-2022 traps: the chain (RPC), then RugCheck, then
 *    Jupiter, then GMGN.
 *  - concentration: the chain when it answers, then RugCheck (wallet-level),
 *    then Jupiter (top-10 and dev only).
 *  - holder COUNT: Jupiter only, with the others as last resort. RugCheck
 *    counts emptied accounts too (7,024 vs 1,650 for the same coin), so mixing
 *    them would invent holder growth or an exodus that never happened.
 */

import { LAUNCH_SERVICE_MIN, LIVE_STATE } from '../config.ts';
import type { DexTokenMarket } from './dexscreenerClient.ts';
import type { GmgnData } from './gmgnClient.ts';
import type { SellQuote } from './jupiterClient.ts';
import { realBuyers, type JupToken } from './jupiterTokens.ts';
import { ownTelegram, ownWebsite, ownX } from './socials.ts';
import { onLaunchCurve, resolveLpStatus } from './lpStatus.ts';
import { matchNarratives } from './narratives.ts';
import type { AuditData } from './rugcheckClient.ts';
import type { SolanaData } from './solanaClient.ts';
import type { DeployerInfo, HolderInfo, MarketInfo, MintInfo, SocialInfo, TokenActivity, TokenAnalysis } from './types.ts';

/** SOL, USDC, USDT: a pool priced in these moves only with the coin itself. */
const PLAIN_QUOTES = new Set([
  'So11111111111111111111111111111111111111112',
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
]);

export interface MergeInput {
  address: string;
  gmgn: GmgnData;
  solana: SolanaData;
  jup: JupToken | null;
  audit: AuditData;
  dex: DexTokenMarket | null;
  sellQuote: SellQuote | null;
  now?: number;
}

export function mergeSources({ address, gmgn, solana, jup, audit, dex, sellQuote, now = Date.now() }: MergeInput): TokenAnalysis {
  const isToken2022 = solana.mint?.isToken2022 ?? audit.mint?.isToken2022 ?? jup?.isToken2022 ?? null;

  /* ── Mint ─────────────────────────────────────────────────────────── */
  let mint: MintInfo | null = solana.mint ?? audit.mint;
  if (mint) {
    mint = {
      ...mint,
      metadataMutable: mint.metadataMutable ?? audit.mint?.metadataMutable ?? null,
      transferFeeBps: mint.transferFeeBps ?? gmgn.taxBps,
      feeAuthorityActive: mint.feeAuthorityActive ?? gmgn.feeAuthorityActive,
    };
  } else {
    const mintAuth = jup?.mintAuthorityActive ?? (gmgn.mintRenounced === null ? null : !gmgn.mintRenounced);
    const freezeAuth =
      jup?.freezeAuthorityActive ??
      (gmgn.freezeRenounced !== null ? !gmgn.freezeRenounced : gmgn.isBlacklist === true ? true : null);
    if (mintAuth !== null || freezeAuth !== null || gmgn.taxBps !== null) {
      // A classic SPL token CANNOT carry the Token-2022 traps, so "false" is a
      // fact there; for Token-2022 they need the on-chain account → unknown.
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
        nonTransferable: trap,
      };
    }
  }

  /* ── Holders ──────────────────────────────────────────────────────── */
  const sh = solana.holders;
  const ah = audit.holders;
  // Mayhem coins: RugCheck reports % of the doubled supply; real people's
  // share is of the circulating half.
  const k = jup?.mayhem ? 2 : 1;
  const scaled = (v: number | null | undefined) => (v == null ? null : Math.min(100, v * k));
  // Jupiter sees the dev's exact balance; the other two only see the top 20.
  const devSeen = [sh?.devHoldsPct, scaled(ah?.devHoldsPct), jup?.devPct].filter((v): v is number => v != null);
  const holders: HolderInfo | null =
    sh || ah || jup?.holderCount != null || jup?.top10Pct != null || gmgn.top10Pct !== null || gmgn.holderCount !== null
      ? {
          holderCount: jup?.holderCount ?? gmgn.holderCount ?? ah?.holderCount ?? null,
          top5Pct: sh?.top5Pct ?? scaled(ah?.top5Pct),
          top10Pct: sh?.top10Pct ?? scaled(ah?.top10Pct) ?? jup?.top10Pct ?? gmgn.top10Pct,
          largestNonLpWalletPct: sh?.largestNonLpWalletPct ?? scaled(ah?.largestNonLpWalletPct),
          bundledLaunchPct: sh?.bundledLaunchPct ?? ah?.bundledLaunchPct ?? gmgn.sniperHoldPct,
          smartMoneyPct: sh?.smartMoneyPct ?? null,
          devHoldsPct: devSeen.length ? Math.max(...devSeen) : null,
        }
      : null;

  /* ── Launchpad & liquidity lock ───────────────────────────────────── */
  const onCurve = jup?.graduated === false || (jup?.graduated == null && onLaunchCurve(null, dex?.dexId ?? null));
  const pumpGraduated = jup?.launchpad === 'pump.fun' ? jup.graduated : jup?.graduated === false ? false : null;
  // RugCheck's figure counts only if it saw most of the money (it misses some
  // pool types), and not in the first hour, when its report is still the old one.
  const jupLiq = jup?.liquidityUsd ?? null;
  const sawMost = audit.lpPoolsUsd !== null && (jupLiq === null || audit.lpPoolsUsd >= jupLiq * 0.5);
  const madeAt = jup?.createdMs ?? null;
  const lockedPct = !onCurve && sawMost && (madeAt === null || now - madeAt > 3_600_000) ? audit.lpLockedPct : null;
  const lpStatus = resolveLpStatus({
    lockedPct,
    gmgn: gmgn.lpStatus,
    pumpGraduated,
    // No DexScreener answer (light scan, or not listed yet): a graduated
    // pump.fun coin trades in its migration pool, whose LP the protocol burns.
    // Checked on-chain: 46 of 46 recent graduations.
    deepestDexId: dex?.dexId ?? (pumpGraduated === true ? 'pumpswap' : null),
    // Of a drained pool only dust is left, and RugCheck calls that dust "locked".
    audit: audit.lpStatus === 'locked' && !onCurve && ((jup !== null && (jupLiq ?? 0) < LIVE_STATE.deadLiquidityUsd) || (audit.lpPoolsUsd !== null && !sawMost)) ? null : audit.lpStatus,
  });

  /* ── Can it be sold? GMGN simulates the sell; Jupiter only ever ADDS
   *    evidence that a route exists — "no route" stays unknown. ────────── */
  const sellSimulation: MarketInfo['sellSimulation'] =
    gmgn.isHoneypot === true
      ? { ok: false, slippagePct: gmgn.sellSlippagePct }
      : gmgn.sellSlippagePct !== null
        ? { ok: true, slippagePct: gmgn.sellSlippagePct }
        : sellQuote !== null
          ? { ok: true, slippagePct: sellQuote.priceImpactPct }
          : gmgn.isHoneypot === false
            ? { ok: true, slippagePct: null }
            : null;

  /* ── Market ───────────────────────────────────────────────────────── */
  // A drained pool has liquidity ≈ 0 and NO price. That is the most important
  // market fact there is, not "no data".
  const hasMarket =
    jup?.marketCapUsd != null || (!onCurve && jup?.liquidityUsd != null) || dex !== null || gmgn.marketCapEur !== null || gmgn.liquidityEur !== null || lpStatus !== 'unknown';
  const market: MarketInfo | null = hasMarket
    ? {
        priceEur: jup?.priceUsd ?? dex?.priceUsd ?? gmgn.priceEur ?? null,
        marketCapEur: jup?.marketCapUsd ?? dex?.marketCapUsd ?? gmgn.marketCapEur ?? null,
        // On a bonding curve there is no pool to pull, and the curve's small
        // balance must not read as "liquidity pulled — already rugged".
        liquidityEur: onCurve ? null : (jup?.liquidityUsd ?? dex?.liquidityUsd ?? gmgn.liquidityEur ?? null),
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
        pricedIn: dex?.quoteMint && !PLAIN_QUOTES.has(dex.quoteMint) ? (dex.quoteSymbol ?? 'another token') : null,
      }
    : null;

  /* ── Who is trading ───────────────────────────────────────────────── */
  const vol24 = jup?.h24.volumeUsd ?? null;
  const activity: TokenActivity | null = jup
    ? {
        holderChange1h: jup.h1.holderChange,
        holderChange24h: jup.h24.holderChange,
        organicBuyers1h: realBuyers(jup, jup.h1),
        organicBuyers24h: realBuyers(jup, jup.h24),
        traders1h: jup.h1.traders,
        traders24h: jup.h24.traders,
        netBuyers1h: jup.h1.netBuyers,
        organicShare24h: vol24 !== null && vol24 > 0 ? (jup.h24.organicVolumeUsd ?? 0) / vol24 : null,
        organicScore: jup.organicScore,
      }
    : null;

  /* ── Developer's record ───────────────────────────────────────────── */
  const deployer: DeployerInfo | null = (() => {
    if (!jup || jup.devLaunches === null) return null;
    if (jup.devLaunches >= LAUNCH_SERVICE_MIN) {
      return { priorRugs: null, fundingSource: 'unknown', priorLaunches: null, priorDeadLaunches: null, graduatedLaunches: null, viaService: true };
    }
    const prior = Math.max(0, jup.devLaunches - 1);
    const grads = Math.min(prior, Math.max(0, (jup.devGraduated ?? 0) - (jup.graduated === true ? 1 : 0)));
    return {
      priorRugs: null, // launch records alone never prove a rug
      fundingSource: 'unknown',
      priorLaunches: prior,
      priorDeadLaunches: prior - grads,
      graduatedLaunches: grads,
    };
  })();

  /* ── Identity ─────────────────────────────────────────────────────── */
  const symbol = jup?.symbol ?? gmgn.symbol ?? dex?.symbol ?? null;
  const name = jup?.name ?? gmgn.name ?? dex?.name ?? null;
  const from = [gmgn.socials, jup, dex];
  const firstOf = <T>(f: (s: (typeof from)[number]) => T | null): T | null => from.map(f).find((v) => v !== null) ?? null;
  const socials: SocialInfo | null =
    jup || gmgn.socials || dex
      ? {
          website: firstOf((s) => ownWebsite(s?.website)),
          twitter: firstOf((s) => ownX(s?.twitter, symbol, name)),
          telegram: firstOf((s) => ownTelegram(s?.telegram)),
          verified: gmgn.socials?.verified ?? null,
        }
      : null;
  // Oldest credible date wins: a new pool doesn't make an old coin young.
  const born = [jup?.createdMs, dex?.pairCreatedMs].filter((v): v is number => v != null && v > 0 && v <= now + 60_000);
  const ageMinutes = born.length ? Math.max(0, (now - Math.min(...born)) / 60_000) : gmgn.ageMinutes;

  return {
    identity: { address, symbol, name, chain: 'sol', ageMinutes, logoUri: null },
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
    audit: audit.status === 'ok' ? { rugged: audit.rugged, flags: audit.externalFlags.slice(0, 8) } : null,
    ownPool: jup !== null && !jup.launchpad && !onCurve,
    launch:
      jup?.launchpad || onCurve
        ? {
            platform: jup?.launchpad ?? dex?.dexId ?? null,
            bondingCurveComplete: jup?.graduated ?? !onCurve,
            graduatedAfterMinutes: jup?.graduatedMs && jup.createdMs ? Math.max(0, (jup.graduatedMs - jup.createdMs) / 60_000) : null,
            bannedOnPlatform: null,
            curveProgressPct: jup?.curveProgressPct ?? null,
            mayhem: jup?.mayhem ?? false,
          }
        : null,
    sources: {
      gmgn: gmgn.status,
      solana: solana.status,
      launches: jup ? 'ok' : 'unavailable',
      rugcheck: audit.status,
      deployer: deployer ? 'ok' : 'unavailable',
    },
    fetchedAt: now,
  };
}
