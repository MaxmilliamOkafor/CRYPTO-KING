/**
 * lib/rugcheckClient.ts — RugCheck.xyz: the on-chain audit.
 *
 * Solana's free public RPC refuses browser extensions outright (HTTP 403), so
 * without a Helius key this report IS the chain check: authorities, Token-2022
 * traps, top wallets, liquidity lock, metadata mutability and RugCheck's own
 * "rugged" verdict. Verified field by field against live reports (Dec 2026).
 *
 * Two traps in the format, both of which once produced false "all clear"s:
 *  - top-level `mintAuthority` / `freezeAuthority` may be an account OBJECT,
 *    not an address. Only `token.*` is reliable.
 *  - top-level `transferFee` says 0% even when the token charges a fee; the
 *    truth is in `token_extensions.transferFeeConfig`.
 *
 * Anything missing or implausible becomes null ("unknown"), never a guess.
 */

import { MOCK_MODE, RUGCHECK, SOLANA } from '../config.ts';
import { isWalletAddress } from './ed25519.ts';
import { effectiveTransferFeeBps } from './holderMath.ts';
import { asNumber, asString, fetchJson, pick } from './http.ts';
import { lpStatusFromLockedPct } from './lpStatus.ts';
import type { HolderInfo, LpStatus, MintInfo, SourceStatus } from './types.ts';

export interface AuditData {
  status: SourceStatus;
  /** LP status as attested by the auditor. */
  lpStatus: LpStatus | null;
  /** Auditor's own risk annotations, verbatim. */
  externalFlags: string[];
  /** Holder concentration from the auditor's top-holder list (pools excluded). */
  holders: HolderInfo | null;
  /** Authorities and Token-2022 traps as read from the chain; null = not attested. */
  mint: MintInfo | null;
  /** The auditor has marked this token as rugged. */
  rugged: boolean | null;
}

export interface AuditAdapter {
  fetchAudit(address: string, creator?: string | null): Promise<AuditData>;
}

export const EMPTY_AUDIT: AuditData = {
  status: 'unavailable',
  lpStatus: null,
  externalFlags: [],
  holders: null,
  mint: null,
  rugged: null,
};

export const rugcheckAdapter: AuditAdapter = {
  async fetchAudit(address, creator = null): Promise<AuditData> {
    if (MOCK_MODE) return { ...EMPTY_AUDIT, status: 'mock' };
    if (!RUGCHECK.enabled) return { ...EMPTY_AUDIT, status: 'disabled' };
    const json = await fetchJson(RUGCHECK.endpoint.replace('{address}', address), undefined, { missOk: true });
    if (json === null) return { ...EMPTY_AUDIT };
    return parseRugcheckReport(json, creator);
  },
};

/** RugCheck token report → AuditData. Pure; exported for tests. */
export function parseRugcheckReport(json: unknown, creatorHint: string | null = null): AuditData {
  const externalFlags: string[] = [];
  const risks = pick(json, ['risks']);
  if (Array.isArray(risks)) {
    for (const r of risks) {
      const name = pick(r, ['name', 'description']);
      if (typeof name === 'string') externalFlags.push(`RugCheck: ${name}`);
    }
  }

  /* LP lock: the deepest market's figure; the summary's top-level one as fallback. */
  const markets = pick(json, ['markets']);
  let lockedPct: number | null = null;
  const vaults = new Set<string>();
  if (Array.isArray(markets)) {
    let bestLiq = -1;
    for (const m of markets) {
      for (const k of ['liquidityA', 'liquidityB', 'pubkey', 'liquidityAAccount.owner', 'liquidityBAccount.owner']) {
        const v = asString(pick(m, [k]));
        if (v) vaults.add(v);
      }
      const pct = asNumber(pick(m, ['lp.lpLockedPct']));
      const liq = asNumber(pick(m, ['lp.lpLockedUSD'])) ?? asNumber(pick(m, ['lp.quoteUSD'])) ?? 0;
      if (pct !== null && liq > bestLiq) {
        bestLiq = liq;
        lockedPct = pct;
      }
    }
  }
  lockedPct ??= asNumber(pick(json, ['lpLockedPct']));

  const rugged = pick(json, ['rugged']);

  return {
    status: 'ok',
    lpStatus: lpStatusFromLockedPct(lockedPct),
    externalFlags,
    holders: parseHolders(json, vaults, creatorHint),
    mint: parseMint(json),
    rugged: typeof rugged === 'boolean' ? rugged : null,
  };
}

/** Mint account + Token-2022 extensions → MintInfo. null = not in the report. */
function parseMint(json: unknown): MintInfo | null {
  const token = pick(json, ['token']);
  if (!token || typeof token !== 'object') return null;
  const live = (v: unknown) => typeof v === 'string' && v.length > 0;
  const program = asString(pick(json, ['tokenProgram']));
  const is2022 = program === null ? null : program === TOKEN_2022_PROGRAM;
  const ext = pick(json, ['token_extensions']);
  // Classic SPL tokens can't carry extensions: absent = definitely none. For
  // Token-2022 a missing block means RugCheck didn't read it = unknown.
  const known = is2022 === false || (ext !== undefined && typeof ext === 'object');
  const has = (paths: string[]): boolean | null => (known ? pick(ext, paths) !== undefined : null);
  const fees = [
    asNumber(pick(ext, ['transferFeeConfig.olderTransferFee.transferFeeBasisPoints'])),
    asNumber(pick(ext, ['transferFeeConfig.newerTransferFee.transferFeeBasisPoints'])),
  ];
  const mutable = pick(json, ['tokenMeta.mutable']);
  return {
    mintAuthorityActive: live(pick(token, ['mintAuthority'])),
    // "Pausable" lets the issuer stop ALL transfers — a freeze by another name.
    freezeAuthorityActive: live(pick(token, ['freezeAuthority'])) || has(['pausableConfig.authority']) === true,
    metadataMutable: typeof mutable === 'boolean' ? mutable : null,
    isToken2022: is2022,
    transferFeeBps: known ? (effectiveTransferFeeBps(fees[0], fees[1]) ?? 0) : null,
    feeAuthorityActive: has(['transferFeeConfig.transferFeeConfigAuthority', 'transferFeeConfig.withdrawWithheldAuthority']),
    permanentDelegateActive: has(['permanentDelegate.delegate']),
    transferHookActive: has(['transferHook.programId']),
    defaultAccountFrozen: known ? asNumber(pick(ext, ['defaultAccountState.state'])) === 2 : null,
    nonTransferable: known ? pick(ext, ['nonTransferable']) === true : null,
  };
}

const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

function parseHolders(json: unknown, vaults: Set<string>, creatorHint: string | null): HolderInfo | null {
  const top = pick(json, ['topHolders']);
  const totalHolders = asNumber(pick(json, ['totalHolders']));
  if (!Array.isArray(top) || top.length === 0) {
    return totalHolders !== null ? { ...NO_CONCENTRATION, holderCount: totalHolders } : null;
  }

  // Accounts the auditor itself labels as pools / lockers.
  const pools = new Set<string>([...vaults, ...SOLANA.knownPoolAuthorities]);
  const known = pick(json, ['knownAccounts']);
  if (known && typeof known === 'object') {
    for (const [addr, v] of Object.entries(known as Record<string, unknown>)) {
      const type = (asString(pick(v, ['type'])) ?? '').toUpperCase();
      if (type.includes('AMM') || type.includes('LOCK') || type.includes('POOL')) pools.add(addr);
    }
  }
  const burns = new Set<string>(SOLANA.burnAddresses);
  const creator = asString(pick(json, ['creator'])) ?? creatorHint;

  const byOwner = new Map<string, number>();
  let insiderPct = 0;
  let devPct = 0;
  let sawPct = false;
  for (const h of top) {
    const pct = asNumber(pick(h, ['pct']));
    if (pct === null || pct < 0 || pct > 100) continue; // implausible → skip, never guess
    sawPct = true;
    const address = asString(pick(h, ['address'])) ?? '';
    const owner = asString(pick(h, ['owner'])) ?? `acct:${address}`;
    // Off-curve owner = no private key can exist = a pool, locker or escrow,
    // even when RugCheck hasn't labelled it (one such pool read as a "20.9%
    // whale"). See lib/ed25519.ts.
    if (pools.has(address) || pools.has(owner) || burns.has(owner) || isWalletAddress(owner) === false) continue;
    byOwner.set(owner, (byOwner.get(owner) ?? 0) + pct);
    if (pick(h, ['insider']) === true) insiderPct += pct;
    if (creator && owner === creator) devPct += pct;
  }
  if (!sawPct) return totalHolders !== null ? { ...NO_CONCENTRATION, holderCount: totalHolders } : null;

  const ranked = [...byOwner.values()].sort((a, b) => b - a);
  const sum = (xs: number[]) => Math.min(100, xs.reduce((s, v) => s + v, 0));
  return {
    holderCount: totalHolders,
    top5Pct: sum(ranked.slice(0, 5)),
    top10Pct: sum(ranked.slice(0, 10)),
    largestNonLpWalletPct: ranked.length > 0 ? Math.min(100, ranked[0]) : 0,
    // Supply held by wallets the auditor's funding-graph analysis flags as
    // insiders — the "bundled launch" signal the plain RPC can't compute.
    bundledLaunchPct: Math.min(100, insiderPct),
    smartMoneyPct: null,
    devHoldsPct: creator ? Math.min(100, devPct) : null,
  };
}

const NO_CONCENTRATION: HolderInfo = {
  holderCount: null,
  top5Pct: null,
  top10Pct: null,
  largestNonLpWalletPct: null,
  bundledLaunchPct: null,
  smartMoneyPct: null,
  devHoldsPct: null,
};
