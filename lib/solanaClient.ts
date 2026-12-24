/**
 * lib/solanaClient.ts — on-chain facts straight from a Solana RPC.
 *
 * This is the source of truth for the HIGH-WEIGHT checks — never trust an
 * aggregator's cached audit tag when the chain can be asked directly:
 *  - mint authority / freeze authority (jsonParsed mint account)
 *  - Token-2022 transfer-fee extension (fee bps + whether fee authorities live)
 *  - holder concentration from getTokenLargestAccounts, counting only REAL
 *    wallets: pool vaults / curves / escrows are recognised structurally by
 *    the program that owns them (lib/holderMath.ts), burns excluded
 *  - metadata mutability via DAS getAsset (Helius-style RPCs only; plain RPC
 *    cannot answer this without heavy PDA/borsh work → reported as unknown)
 *
 * MOCK_MODE returns fixture slices; no network calls.
 */

import { MOCK_MODE, SMART_MONEY_WALLETS, SOLANA } from '../config.ts';
import { fixtureForAddress } from '../mock/fixtures.ts';
import { computeConcentration, effectiveTransferFeeBps, uiAmountOf, type TopAccount } from './holderMath.ts';
import { asNumber, rpcCall } from './http.ts';
import { activeSupportsDas, rpcUrlPool } from './settings.ts';
import type { HolderInfo, MintInfo, SourceStatus } from './types.ts';

const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

export interface SolanaData {
  mint: MintInfo | null;
  holders: HolderInfo | null;
  /** Token decimals from the mint account (sizes the Jupiter sell quote). */
  decimals: number | null;
  status: SourceStatus;
}

/**
 * Full on-chain read for one coin: mint account (authorities, Token-2022
 * traps) plus holder concentration when the RPC will serve it. The feed never
 * calls this per coin — it uses primeMintInfos() + peekMintInfo().
 */
export async function fetchSolanaData(address: string, creatorAddress: string | null = null, fresh = false): Promise<SolanaData> {
  if (MOCK_MODE) {
    const f = fixtureForAddress(address);
    return { mint: f.mint, holders: f.holders, decimals: null, status: 'mock' };
  }
  if (rpcUrlPool().length === 0) return { mint: null, holders: null, decimals: null, status: 'disabled' };
  // The mint account comes first: it carries the supply the holder math needs.
  const mi = await fetchMintInfo(address, fresh);
  const holders = await fetchHolderInfo(address, creatorAddress, mi?.supply ?? null);
  const mint = mi?.mint ?? null;
  const status = mint && holders ? 'ok' : mint || holders ? 'partial' : 'unavailable';
  return { mint, holders, decimals: mi?.decimals ?? null, status };
}

/** Mint facts already loaded by primeMintInfos(). Never touches the network. */
export function peekMintInfo(address: string): SolanaData {
  const v = mintCache.get(address)?.v;
  return v
    ? { mint: { ...v.mint, metadataMutable: null }, holders: null, decimals: v.decimals, status: 'partial' }
    : { mint: null, holders: null, decimals: null, status: 'unavailable' };
}

/* ── Mint account: authorities + Token-2022 extensions ─────────────────── */

type MintRead = { mint: MintInfo; decimals: number | null; supply: number | null };
type MintAccountValue = { owner?: string; data?: { parsed?: { type?: string; info?: Record<string, unknown> } } } | null | undefined;

/** Parsed mint accounts, cached briefly. `null` = "not a mint" (a real answer). */
const mintCache = new Map<string, { v: Omit<MintRead, 'mint'> & { mint: Omit<MintInfo, 'metadataMutable'> } | null; at: number }>();
const MINT_TTL_MS = 60_000;

/**
 * Batch-load mint accounts for a whole feed sweep: ONE getMultipleAccounts
 * call per 100 coins instead of one getAccountInfo per coin. On the public
 * RPC (about one request a second) this is the difference between a sweep
 * taking ~45s and ~15s.
 */
export async function primeMintInfos(mints: string[]): Promise<void> {
  if (MOCK_MODE || rpcUrlPool().length === 0) return;
  const now = Date.now();
  const need = [...new Set(mints)].filter((m) => {
    const hit = mintCache.get(m);
    return !hit || now - hit.at > MINT_TTL_MS;
  });
  for (let i = 0; i < need.length; i += 100) {
    const chunk = need.slice(i, i + 100);
    const result = (await rpcCall(rpcUrlPool(), 'getMultipleAccounts', [
      chunk,
      { encoding: 'jsonParsed', commitment: 'confirmed' },
    ])) as { value?: MintAccountValue[] } | null;
    const values = result?.value;
    if (!Array.isArray(values)) continue; // failed → leave uncached, per-coin lookups will retry
    if (mintCache.size > 1500) mintCache.clear();
    chunk.forEach((m, idx) => mintCache.set(m, { v: parseMintAccount(values[idx]), at: Date.now() }));
  }
}

async function fetchMintInfo(address: string, fresh = false): Promise<MintRead | null> {
  let hit = mintCache.get(address);
  if (fresh || !hit || Date.now() - hit.at > MINT_TTL_MS) {
    const result = (await rpcCall(rpcUrlPool(), 'getAccountInfo', [
      address,
      { encoding: 'jsonParsed', commitment: 'confirmed' },
    ])) as { value?: MintAccountValue } | null;
    if (result === null) return null; // request failed — unknown, not "not a mint"
    hit = { v: parseMintAccount(result.value), at: Date.now() };
    mintCache.set(address, hit);
  }
  if (!hit.v) return null;
  return { ...hit.v, mint: { ...hit.v.mint, metadataMutable: await fetchMetadataMutable(address) } };
}

/** jsonParsed mint account → authorities, Token-2022 extensions, decimals, supply. */
export function parseMintAccount(
  value: MintAccountValue,
): (Omit<MintRead, 'mint'> & { mint: Omit<MintInfo, 'metadataMutable'> }) | null {
  const parsed = value?.data?.parsed;
  if (!value || !parsed || parsed.type !== 'mint' || !parsed.info) return null;

  const info = parsed.info;
  const isToken2022 = value.owner === TOKEN_2022_PROGRAM;

  // jsonParsed encodes a revoked authority as absent/null.
  const mintAuthorityActive = info.mintAuthority != null;
  const freezeAuthorityActive = info.freezeAuthority != null;

  let transferFeeBps: number | null = null;
  let feeAuthorityActive: boolean | null = isToken2022 ? false : null; // legacy SPL: concept doesn't exist
  // Token-2022 trap extensions — the current generation of rug tricks. Legacy
  // SPL mints CANNOT carry these, so false is accurate there (not unknown).
  let permanentDelegateActive = false;
  let transferHookActive = false;
  let defaultAccountFrozen = false;
  let nonTransferable = false;
  const extensions = Array.isArray(info.extensions) ? (info.extensions as Array<Record<string, unknown>>) : [];
  for (const ext of extensions) {
    const state = (ext.state ?? {}) as Record<string, unknown>;
    switch (ext.extension) {
      case 'transferFeeConfig': {
        // Both sides count: a 0% fee today with 50% scheduled for a later epoch
        // is a classic trap, and reading only `newer` (or only `older`) misses it.
        const older = (state.olderTransferFee ?? {}) as Record<string, unknown>;
        const newer = (state.newerTransferFee ?? {}) as Record<string, unknown>;
        transferFeeBps =
          effectiveTransferFeeBps(asNumber(older.transferFeeBasisPoints), asNumber(newer.transferFeeBasisPoints)) ?? 0;
        feeAuthorityActive = state.transferFeeConfigAuthority != null || state.withdrawWithheldAuthority != null;
        break;
      }
      case 'permanentDelegate':
        permanentDelegateActive = state.delegate != null;
        break;
      case 'transferHook':
        transferHookActive = state.programId != null;
        break;
      case 'defaultAccountState':
        defaultAccountFrozen = state.accountState === 'frozen';
        break;
      case 'nonTransferable':
      case 'nonTransferableAccount':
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
      nonTransferable,
    },
    decimals,
    supply: rawSupply !== null && decimals !== null && rawSupply > 0 ? rawSupply / 10 ** decimals : null,
  };
}

/** Metadata mutability via DAS getAsset — Helius-style RPCs only. */
async function fetchMetadataMutable(address: string): Promise<boolean | null> {
  if (!activeSupportsDas()) return null; // honest "unknown" on plain RPC
  const asset = (await rpcCall(rpcUrlPool(), 'getAsset', { id: address })) as { mutable?: boolean } | null;
  return typeof asset?.mutable === 'boolean' ? asset.mutable : null;
}

/* ── Holder concentration (LP/burn excluded) ───────────────────────────── */

async function fetchHolderInfo(
  address: string,
  creatorAddress: string | null = null,
  knownSupply: number | null = null,
): Promise<HolderInfo | null> {
  const largestRes = await rpcCall(rpcUrlPool(), 'getTokenLargestAccounts', [address, { commitment: 'confirmed' }]);
  const raw = parseLargest(largestRes);
  if (raw.length === 0) return null; // refused/empty — don't spend a supply call on it
  const supply = knownSupply ?? (await fetchSupply(address));
  if (supply === null || supply <= 0 || raw.length === 0) return null;

  // Who owns each top token account, and which PROGRAM owns that owner?
  // System Program → a person's wallet. Anything else → pool vault, bonding
  // curve, escrow or lock (see lib/holderMath.ts for why a static list failed).
  const owners = await fetchOwners(raw.map((a) => a.address));
  const ownerPrograms = await fetchOwnerPrograms(owners);
  const accounts: TopAccount[] = raw.map((a, i) => ({
    address: a.address,
    amount: a.amount,
    owner: owners[i],
    ownerProgram: owners[i] ? (ownerPrograms.get(owners[i] as string) ?? null) : null,
  }));

  const conc = computeConcentration(
    accounts,
    supply,
    new Set(SOLANA.burnAddresses),
    new Set(SOLANA.knownPoolAuthorities),
  );
  if (!conc) return null;

  const pctOf = (pred: (a: TopAccount) => boolean) =>
    Math.min(100, (accounts.reduce((s, a) => (pred(a) ? s + a.amount : s), 0) / supply) * 100);

  // The user's tracked smart-money wallets among the top-20 — an honest floor.
  const smartSet = new Set(SMART_MONEY_WALLETS);
  const smartMoneyPct = smartSet.size === 0 ? null : pctOf((a) => a.owner !== null && smartSet.has(a.owner));

  // Creator (dev) holdings among the top accounts. 0 = nothing visible in the
  // top 20 — an honest floor, not a full-supply audit.
  const devHoldsPct = creatorAddress === null ? null : pctOf((a) => a.owner === creatorAddress);

  return {
    holderCount: null, // plain RPC has no cheap holder count; GMGN fills this in when live
    top5Pct: conc.top5Pct,
    top10Pct: conc.top10Pct,
    largestNonLpWalletPct: conc.largestWalletPct,
    bundledLaunchPct: null, // needs block-0..2 funding-graph analysis; honest "unknown" for now
    smartMoneyPct,
    devHoldsPct,
  };
}

function parseLargest(largestRes: unknown): Array<{ address: string; amount: number }> {
  const value = (largestRes as { value?: Array<{ address?: string; uiAmountString?: unknown; uiAmount?: unknown }> } | null)
    ?.value;
  return (value ?? [])
    .map((a) => ({ address: a.address ?? '', amount: uiAmountOf(a) ?? 0 }))
    .filter((a) => a.address && a.amount > 0);
}

/** Fallback only — the mint account normally provides the supply. */
async function fetchSupply(address: string): Promise<number | null> {
  const res = await rpcCall(rpcUrlPool(), 'getTokenSupply', [address, { commitment: 'confirmed' }]);
  return uiAmountOf((res as { value?: { uiAmountString?: unknown; uiAmount?: unknown } } | null)?.value);
}

async function fetchOwners(tokenAccounts: string[]): Promise<Array<string | null>> {
  const result = (await rpcCall(rpcUrlPool(), 'getMultipleAccounts', [
    tokenAccounts,
    { encoding: 'jsonParsed', commitment: 'confirmed' },
  ])) as { value?: Array<{ data?: { parsed?: { info?: { owner?: string } } } } | null> } | null;

  const values = result?.value ?? [];
  return tokenAccounts.map((_, i) => values[i]?.data?.parsed?.info?.owner ?? null);
}

/**
 * For each distinct owner, the program that owns ITS account. One batched call
 * with a zero-length data slice (we only need the `owner` field). Missing
 * accounts map to nothing → treated as wallets (never hide concentration).
 */
async function fetchOwnerPrograms(owners: Array<string | null>): Promise<Map<string, string>> {
  const unique = [...new Set(owners.filter((o): o is string => o !== null))];
  const out = new Map<string, string>();
  if (unique.length === 0) return out;
  const result = (await rpcCall(rpcUrlPool(), 'getMultipleAccounts', [
    unique,
    { encoding: 'base64', dataSlice: { offset: 0, length: 0 }, commitment: 'confirmed' },
  ])) as { value?: Array<{ owner?: string } | null> } | null;
  const values = result?.value ?? [];
  unique.forEach((o, i) => {
    const prog = values[i]?.owner;
    if (typeof prog === 'string') out.set(o, prog);
  });
  return out;
}
