/**
 * lib/locks.ts — every way in which a coin's makers can take your money, and
 * whether that way is confirmed shut. Pure.
 *
 * "Unknown" is never counted as shut. All shut means nobody can block your
 * sale, print coins or take the pool. It does NOT mean the price holds: people
 * can always sell, and most dead coins died that way with every lock in place.
 */

import type { TokenAnalysis } from './types.ts';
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
}

/** Rows saved by an older version don't say; treat an open lock there as worth asking again. */
export const isUnsure = (l: LockSummary | null | undefined): boolean => l != null && (l.unsure ?? l.open !== null);

export const LOCK_LIMITS = { devPct: 2, walletPct: 5, top10Pct: 25, insiderPct: 10, taxBps: 0 };

const not = (v: boolean | null | undefined): boolean | null => (v == null ? null : !v);
const atMost = (v: number | null | undefined, max: number): boolean | null => (v == null ? null : v <= max);
const pct = (v: number | null | undefined): string => (v == null ? 'not known' : `${v.toFixed(1)}%`);
/** Shut only if every part is; open as soon as one is. */
const all = (...v: Array<boolean | null>): boolean | null => (v.includes(false) ? false : v.includes(null) ? null : true);

export function checkLocks(a: TokenAnalysis, t = LOCK_LIMITS): Lock[] {
  const m = a.mint;
  const h = a.holders;
  const lp = a.market?.lpStatus ?? 'unknown';
  const onCurve = a.launch?.bondingCurveComplete === false;
  const age = a.identity.ageMinutes;
  return [
    { label: 'No new coins can be made', shut: not(m?.mintAuthorityActive), note: 'Mint authority given up.', bad: 'more coins can be made' },
    { label: 'Your wallet can’t be frozen', shut: not(m?.freezeAuthorityActive), note: 'Freeze authority given up.', bad: 'your wallet can be frozen' },
    {
      label: 'The pool’s money is locked',
      shut: onCurve ? null : lp === 'burned' || lp === 'locked' ? true : lp === 'unknown' ? null : false,
      bad: 'the pool can be emptied',
      note: onCurve ? 'Still on its bonding curve: there is no pool to lock yet.' : lp === 'burned' ? 'Burned: gone for good.' : lp === 'locked' ? 'Held by a locker. Some locks run out.' : lp === 'unknown' ? 'Could not be checked.' : 'The pool can be emptied.',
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

export function summarizeLocks(locks: Lock[]): LockSummary {
  const first = locks.find((l) => l.shut === false) ?? locks.find((l) => l.shut === null) ?? null;
  return {
    shut: locks.filter((l) => l.shut === true).length,
    total: locks.length,
    open: first?.label ?? null,
    why: first === null ? null : first.shut === false ? first.bad : `not checked yet: ${first.label.charAt(0).toLowerCase()}${first.label.slice(1)}`,
    unsure: locks.some((l) => l.shut === null),
  };
}
