/**
 * lib/locks.ts — every way in which a coin's makers can take your money, and
 * whether that way is confirmed shut. Pure.
 *
 * "Unknown" is never counted as shut. All shut means nobody can block your
 * sale, print coins or take the pool. It does NOT mean the price holds: people
 * can always sell, and most dead coins died that way with every lock in place.
 */

import type { TokenAnalysis } from './types.ts';
import { LP_LOCKED_MIN_PCT } from './lpStatus.ts';
import { SETTLE_HOURS, settled } from './youth.ts';

export interface Lock {
  label: string;
  /** true = confirmed shut, false = open, null = could not be checked. */
  shut: boolean | null;
  note: string;
  /** What to say when it is open. */
  bad: string;
}

export interface LockSummary {
  shut: number;
  total: number;
  /** The first lock that is open or unchecked; null when every one is shut. */
  open: string | null;
  /** At least one could not be checked: worth asking again soon. */
  unsure?: boolean;
  /** That lock in plain words: "top 10 wallets hold 31%", or "not checked yet: …". */
  why?: string | null;
  /** The liquidity on its own: what the user asks about first. Absent on rows saved before 3.6. */
  pool?: { shut: boolean | null; pct: number | null; usd: number | null };
  /** The first way to take your money that is not confirmed shut, in plain words. */
  theft?: string | null;
}

/** Rows saved by an older version don't say; those are always worth asking again. */
export const isUnsure = (l: LockSummary | null | undefined): boolean => l != null && (l.pool === undefined || (l.unsure ?? l.open !== null));

export const LOCK_LIMITS = { devPct: 2, walletPct: 5, top10Pct: 25, insiderPct: 10, taxBps: 0 };

const not = (v: boolean | null | undefined): boolean | null => (v == null ? null : !v);
const atMost = (v: number | null | undefined, max: number): boolean | null => (v == null ? null : v <= max);
const pct = (v: number | null | undefined): string => (v == null ? 'not known' : `${v.toFixed(1)}%`);
/** Shut only if every part is; open as soon as one is. */
const all = (...v: Array<boolean | null>): boolean | null => (v.includes(false) ? false : v.includes(null) ? null : true);

/** A lock that runs out within a month protects nobody who holds. */
export const LP_MIN_LOCK_DAYS = 30;
const usd = (v: number): string => (v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(0)}k` : `$${Math.round(v)}`);

export function checkLocks(a: TokenAnalysis, t = LOCK_LIMITS, now = Date.now()): Lock[] {
  const m = a.mint;
  const h = a.holders;
  const lp = a.market?.lpStatus ?? 'unknown';
  const onCurve = a.launch?.bondingCurveComplete === false;
  const age = a.identity.ageMinutes;
  const lpPct = a.market?.lpLockedPct ?? null;
  const ends = a.market?.lpUnlockAt ?? null;
  const daysLeft = ends === null ? null : (ends - now) / 86_400_000;
  const endsSoon = daysLeft !== null && daysLeft < LP_MIN_LOCK_DAYS;
  const safe = lp === 'burned' || lp === 'locked';
  const poolMoney = lpPct === null ? '' : ` ${Math.floor(lpPct)}%${a.market?.lpPoolsUsd ? ` of the ${usd(a.market.lpPoolsUsd)} in its pools` : ' of the money in its pools'} is burned or locked.`;
  return [
    { label: 'No new coins can be made', shut: not(m?.mintAuthorityActive), note: 'Mint authority given up.', bad: 'more coins can be made' },
    { label: 'Your wallet can’t be frozen', shut: not(m?.freezeAuthorityActive), note: 'Freeze authority given up.', bad: 'your wallet can be frozen' },
    {
      label: 'Its liquidity is locked',
      shut: onCurve ? null : safe && lpPct === null ? null : safe ? !endsSoon : lpPct !== null ? false : lp === 'unknown' ? null : false,
      bad: endsSoon ? `its liquidity lock ends in ${Math.max(0, Math.round(daysLeft!))} days` : lpPct !== null ? `only ${Math.floor(lpPct)}% of its liquidity is locked (needs ${LP_LOCKED_MIN_PCT}%)` : 'its liquidity can be pulled out',
      note: onCurve ? 'Still on its bonding curve: there is no pool to lock yet.' : safe && lpPct === null ? 'Its main pool should be burned, but nobody has counted all its pools yet.' : (lp === 'burned' ? 'Burned: nobody can take it out.' : lp === 'locked' ? (daysLeft === null ? 'Locked, no end date found.' : `Locked for ${Math.round(daysLeft)} more days.`) : lpPct !== null ? 'Part of it can be pulled out.' : lp === 'unknown' ? 'Could not be checked.' : 'It can be pulled out.') + poolMoney,
    },
    {
      label: 'No trap code or sales tax',
      shut: all(
        not(m?.permanentDelegateActive),
        not(m?.transferHookActive),
        not(m?.defaultAccountFrozen),
        not(m?.nonTransferable),
        m == null || m.permanentDelegateActive == null ? null : (m.transferFeeBps ?? 0) <= t.taxBps,
      ),
      note: 'Nothing in the token can seize, block or tax your coins.', bad: 'trap code or a sales tax',
    },
    { label: 'A test sale works', shut: a.market?.sellSimulation == null ? null : a.market.sellSimulation.ok, note: 'A real price quote for selling was found.', bad: 'a test sale failed' },
    { label: 'The dev holds almost nothing', shut: atMost(h?.devHoldsPct, t.devPct), note: `Dev: ${pct(h?.devHoldsPct)} (limit ${t.devPct}%).`, bad: `dev holds ${pct(h?.devHoldsPct)} (limit ${t.devPct}%)` },
    { label: 'No whale can sink it alone', shut: atMost(h?.largestNonLpWalletPct, t.walletPct), note: `Biggest wallet: ${pct(h?.largestNonLpWalletPct)} (limit ${t.walletPct}%).`, bad: `one wallet holds ${pct(h?.largestNonLpWalletPct)} (limit ${t.walletPct}%)` },
    { label: 'Supply is spread out', shut: atMost(h?.top10Pct, t.top10Pct), note: `Top 10 wallets: ${pct(h?.top10Pct)} (limit ${t.top10Pct}%).`, bad: `top 10 wallets hold ${pct(h?.top10Pct)} (limit ${t.top10Pct}%)` },
    { label: 'No linked insider wallets', shut: atMost(h?.bundledLaunchPct, t.insiderPct), note: `Insider wallets: ${pct(h?.bundledLaunchPct)} (limit ${t.insiderPct}%).`, bad: `linked wallets hold ${pct(h?.bundledLaunchPct)} (limit ${t.insiderPct}%)` },
    { label: `Has lived ${SETTLE_HOURS}+ hours`, shut: age === null ? null : settled(age / 60), note: 'Nearly all coins younger than this die.', bad: `under ${SETTLE_HOURS} hours old` },
  ];
}

/** The first five are the ways to take your money outright. */
const THEFT_LOCKS = 5;
const inWords = (l: Lock): string => (l.shut === false ? l.bad : `not checked yet: ${l.label.charAt(0).toLowerCase()}${l.label.slice(1)}`);

export function summarizeLocks(locks: Lock[], a?: TokenAnalysis): LockSummary {
  const theft = locks.slice(0, THEFT_LOCKS).find((l) => l.shut !== true);
  const first = locks.find((l) => l.shut === false) ?? locks.find((l) => l.shut === null) ?? null;
  return {
    shut: locks.filter((l) => l.shut === true).length,
    total: locks.length,
    open: first?.label ?? null,
    why: first === null ? null : inWords(first),
    unsure: locks.some((l) => l.shut === null),
    pool: { shut: locks[2].shut, pct: a?.market?.lpLockedPct ?? null, usd: a?.market?.lpPoolsUsd ?? a?.market?.liquidityEur ?? null },
    theft: theft ? inWords(theft) : null,
  };
}

/** The lock icon beside every coin. 'curve' = still on its bonding curve, so there is no pool yet. */
export interface PoolIcon {
  s: 'locked' | 'open' | 'curve' | 'unsure';
  pct: number | null;
}

export function poolIcon(a: TokenAnalysis): PoolIcon {
  const shut = checkLocks(a)[2].shut;
  const pct = a.market?.lpLockedPct ?? null;
  return { s: a.launch?.bondingCurveComplete === false ? 'curve' : shut === true ? 'locked' : shut === false ? 'open' : 'unsure', pct };
}

/** Icon, wording and colour, in one place so every tab says the same. */
export function poolIconText(i: PoolIcon | undefined): { text: string; title: string; color: string } {
  const pct = i?.pct == null ? '' : ` ${Math.floor(i.pct)}%`;
  if (i?.s === 'locked') return { text: `🔒${pct}`, title: 'Liquidity locked or burned: that money cannot be pulled out. Holders can still sell.', color: '#8fe0a6' };
  if (i?.s === 'open') return { text: `🔓${pct || ' open'}`, title: i.pct == null ? 'Liquidity is NOT locked: it can be pulled out at any moment.' : `Only${pct} of the liquidity is locked: the rest can be pulled out at any moment.`, color: '#ff8589' };
  if (i?.s === 'curve') return { text: '⛽ no pool yet', title: 'Still on its bonding curve: there is no pool to lock yet.', color: '#8a91a0' };
  return { text: '❔ lock', title: 'Liquidity lock not confirmed yet. Treat it as open.', color: '#c9b56a' };
}
