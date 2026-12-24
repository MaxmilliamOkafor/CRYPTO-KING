/**
 * lib/settings.ts — runtime, user-editable settings (background only).
 *
 * The single biggest lever on scan quality/speed is the RPC endpoint. Editing
 * config.ts + rebuilding is friction the user shouldn't pay, so a free Helius
 * key can be pasted straight into the extension (popup) and is stored here.
 * When a key is present the scanner shifts into "firehose" mode: bigger
 * per-poll budget, DAS metadata checks enabled, faster effective cadence.
 */

import { SOLANA } from '../config.ts';

export interface Settings {
  heliusKey: string | null;
  /** Optional X (Twitter) API v2 bearer token for automated tweet-buzz. */
  xBearerToken: string | null;
  /** Risk plan: the user's meme-coin bankroll in USD (null = not set). */
  bankrollUsd: number | null;
  /** Risk plan: % of the bankroll risked per pick (null = config default). */
  riskPct: number | null;
}

const KEY = 'ck:settings';
let current: Settings = { heliusKey: null, xBearerToken: null, bankrollUsd: null, riskPct: null };

const clean = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const posNum = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);

export async function loadSettings(): Promise<void> {
  const d = await chrome.storage.local.get(KEY);
  const s = d[KEY] as Partial<Settings> | undefined;
  if (s) {
    current = {
      heliusKey: clean(s.heliusKey),
      xBearerToken: clean(s.xBearerToken),
      bankrollUsd: posNum(s.bankrollUsd),
      riskPct: posNum(s.riskPct),
    };
  }
}

export async function setSettings(patch: Partial<Settings>): Promise<Settings> {
  current = {
    heliusKey: 'heliusKey' in patch ? clean(patch.heliusKey) : current.heliusKey,
    xBearerToken: 'xBearerToken' in patch ? clean(patch.xBearerToken) : current.xBearerToken,
    bankrollUsd: 'bankrollUsd' in patch ? posNum(patch.bankrollUsd) : current.bankrollUsd,
    riskPct: 'riskPct' in patch ? posNum(patch.riskPct) : current.riskPct,
  };
  await chrome.storage.local.set({ [KEY]: current });
  return current;
}

export function getSettings(): Settings {
  return current;
}

export function hasHelius(): boolean {
  return Boolean(current.heliusKey);
}

export function xBearerToken(): string | null {
  return current.xBearerToken;
}

export function hasX(): boolean {
  return Boolean(current.xBearerToken);
}

/** RPC endpoints to use, best first. Empty = no usable RPC (see config.SOLANA). */
export function rpcUrlPool(): string[] {
  if (current.heliusKey) return [`https://mainnet.helius-rpc.com/?api-key=${current.heliusKey}`];
  return SOLANA.rpcUrl ? [SOLANA.rpcUrl] : [];
}

/** DAS getAsset (metadata mutability) works on Helius; auto-enabled with a key. */
export function activeSupportsDas(): boolean {
  return hasHelius() || SOLANA.supportsDas;
}
