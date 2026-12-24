/**
 * lib/signals.ts — what is happening to a followed coin RIGHT NOW. Pure.
 *
 * Reads the live series of one coin (price every second or so, holders and
 * buyers every few seconds) and names the situation: getting out, taking
 * profit, a dip that is holding, a sound entry zone, or nothing.
 *
 * These are rules, not predictions, and every call carries its reasons. The
 * same function runs in the extension and in the backtest, and each alert it
 * raises is logged and later compared with what the price did, so the user can
 * see whether a rule deserves attention.
 */

import { SIGNALS } from '../config.ts';

/** One measurement. null = not measured this time (never "zero"). */
export interface LiveTick {
  t: number;
  mcap: number | null;
  liquidity: number | null;
  holders: number | null;
  devPct: number | null;
  /** Last 5 minutes. */
  buys: number | null;
  sells: number | null;
  /** Wallets that bought minus wallets that sold, last 5 minutes. */
  netBuyers: number | null;
}

export type CallKind = 'EXIT' | 'WARN' | 'PROFIT' | 'DIP' | 'ENTRY' | 'CALM' | 'WAIT';

export interface LiveCall {
  kind: CallKind;
  /** Stable id of the rule that decided, for once-per-spell alerts and the log. */
  rule: string;
  title: string;
  reasons: string[];
}

export interface SignalContext {
  /** Does the coin currently pass its background check? null = not checked yet. */
  passes: boolean | null;
  /** Why it doesn't, when it doesn't. */
  blocker?: string | null;
  /** Market cap the user paid at; null = only watching. */
  entryMcap?: number | null;
  /** Highest market cap since the user got in (or started following). */
  peakMcap?: number | null;
}

export const CALL_META: Record<CallKind, { label: string; color: string; text: string }> = {
  EXIT: { label: '🔴 EXIT WARNING', color: '#8a1f1f', text: '#ffffff' },
  WARN: { label: '🟠 CAREFUL', color: '#8a4a10', text: '#ffffff' },
  PROFIT: { label: '💰 PROFIT ZONE', color: '#b8860b', text: '#1b1b18' },
  DIP: { label: '🔵 DIP HOLDING', color: '#1f4f8a', text: '#ffffff' },
  ENTRY: { label: '🟢 ENTRY ZONE', color: '#1f6d3f', text: '#ffffff' },
  CALM: { label: 'NOTHING TO DO', color: '#2c303a', text: '#cfd3dc' },
  WAIT: { label: 'WAIT', color: '#2c303a', text: '#9aa1af' },
};

type NumKey = Exclude<keyof LiveTick, 't'>;

/** The newest measured value of `k`, not older than `maxAge` before the last tick. */
function latest(s: LiveTick[], k: NumKey, maxAge = Infinity): number | null {
  const end = s[s.length - 1]?.t ?? 0;
  for (let i = s.length - 1; i >= 0 && end - s[i].t <= maxAge; i--) if (s[i][k] !== null) return s[i][k];
  return null;
}

/** The measurement of `k` closest to `ago` ms before the end, if one is near enough. */
function before(s: LiveTick[], k: NumKey, ago: number): number | null {
  const target = s[s.length - 1].t - ago;
  let best: LiveTick | null = null;
  for (const x of s) if (x[k] !== null && (best === null || Math.abs(x.t - target) < Math.abs(best.t - target))) best = x;
  return best && Math.abs(best.t - target) <= ago * 0.5 ? best[k] : null;
}

const pct = (now: number, then: number) => (now / then - 1) * 100;
const n0 = (v: number) => Math.round(v).toLocaleString('en-US');

/**
 * Judge the newest moment of `series` (oldest first). Danger is decided first:
 * a coin can look like a perfect dip while its dev is selling into it.
 */
export function judge(series: LiveTick[], ctx: SignalContext, c = SIGNALS): LiveCall {
  const wait = (why: string): LiveCall => ({ kind: 'WAIT', rule: 'wait', title: why, reasons: [] });
  if (series.length === 0) return wait('Waiting for the first price.');
  const end = series[series.length - 1].t;
  const mcap = latest(series, 'mcap', c.staleMs);
  const liq = latest(series, 'liquidity', c.staleMs);
  const priced = series.filter((x): x is LiveTick & { mcap: number } => x.mcap !== null && x.mcap > 0);

  /* ── Out ──────────────────────────────────────────────────────────── */
  const exit: string[] = [];
  let rule = '';
  const out = (r: string, why: string) => {
    rule ||= r;
    exit.push(why);
  };
  // Drained: said twice in a row, so one bad answer from a source can't fire it.
  const drained = series.filter((x) => x.liquidity !== null).slice(-2);
  if (drained.length === 2 && drained.every((x) => x.liquidity! < c.deadLiquidityUsd && (x.mcap === null || x.mcap < c.deadLiquidityUsd))) {
    out('drained', 'The pool is empty. This coin has been rugged.');
  }
  if (mcap === null && exit.length === 0) return wait('No live price right now.');

  const recent = (ms: number) => priced.filter((x) => end - x.t <= ms);
  const devNow = latest(series, 'devPct', c.staleMs);
  const devMax = Math.max(...series.map((x) => x.devPct ?? 0));
  if (devNow !== null && devMax - devNow >= c.devSoldPoints && devNow <= devMax * (1 - c.devSoldShare)) {
    out('dev-sold', `The dev is selling: down from ${devMax.toFixed(1)}% to ${devNow.toFixed(1)}% of all coins.`);
  }
  // Liquidity falls with the price on its own (about its square root). Only a
  // bigger fall than that means money was taken out.
  if (liq !== null && mcap !== null) {
    const then = recent(c.liquidityWindowMs).find((x) => x.liquidity !== null && x.liquidity > c.minLiquidityUsd);
    if (then) {
      const expected = then.liquidity! * Math.min(1, Math.sqrt(mcap / then.mcap));
      if (liq < expected * (1 - c.liquidityPulledShare)) out('liquidity', `Money is leaving the pool: $${n0(then.liquidity!)} → $${n0(liq)}.`);
    }
  }
  const holders = latest(series, 'holders', c.staleMs);
  const holdersThen = before(series, 'holders', c.holderWindowMs);
  const holderMove = holders !== null && holdersThen !== null && holdersThen >= c.minHolders ? pct(holders, holdersThen) : null;
  if (holderMove !== null && holderMove <= -c.holdersLeavingPct) {
    out('holders', `Holders are leaving: ${n0(holdersThen!)} → ${n0(holders!)}.`);
  }
  const high = Math.max(...recent(c.highWindowMs).map((x) => x.mcap));
  const fromHigh = mcap !== null && high > 0 ? pct(mcap, high) : 0;
  if (fromHigh <= -c.collapsePct) out('collapse', `Down ${Math.round(-fromHigh)}% from its recent high.`);

  const entry = ctx.entryMcap ?? null;
  const x = entry && mcap !== null ? mcap / entry : null;
  const peak = Math.max(ctx.peakMcap ?? 0, high);
  if (x !== null && entry) {
    if (x <= 1 - c.stopLossPct / 100) out('stop', `Down ${Math.round((1 - x) * 100)}% on what you paid.`);
    else if (peak / entry >= c.trailFromMultiple && mcap! <= peak * (1 - c.trailPct / 100)) {
      out('trail', `Was ${(peak / entry).toFixed(1)}× your entry, now ${x.toFixed(1)}×: the profit is slipping away.`);
    }
  }
  if (exit.length) return { kind: 'EXIT', rule, title: exit[0], reasons: exit };

  /* ── Careful ──────────────────────────────────────────────────────── */
  const buys = latest(series, 'buys', c.staleMs);
  const sells = latest(series, 'sells', c.staleMs);
  const net = latest(series, 'netBuyers', c.staleMs);
  const m5 = before(series, 'mcap', 5 * 60_000);
  const move5 = m5 && mcap !== null ? pct(mcap, m5) : null;
  const warn: string[] = [];
  if (move5 !== null && move5 <= -c.fastDropPct) warn.push(`Down ${Math.round(-move5)}% in 5 minutes.`);
  if (buys !== null && sells !== null && buys + sells >= c.minTrades && sells > buys * c.sellHeavy) warn.push(`Mostly selling: ${sells} sells to ${buys} buys in 5 minutes.`);
  if (warn.length) return { kind: 'WARN', rule: 'pressure', title: warn[0], reasons: warn };

  /* ── Profit ───────────────────────────────────────────────────────── */
  if (x !== null && x >= c.profitMultiple) {
    const step = [...c.profitSteps].reverse().find((s) => x >= s) ?? c.profitMultiple;
    const back = Math.min(100, Math.round(100 / x));
    return {
      kind: 'PROFIT',
      rule: `profit-${step}x`,
      title: `${x.toFixed(1)}× what you paid.`,
      reasons: [`Selling ${back}% would return what you put in, before fees; the rest would ride for free.`],
    };
  }

  /* ── In: only for coins that pass their check ─────────────────────── */
  const span = priced.length > 1 ? end - priced[0].t : 0;
  if (ctx.passes === null) return wait('Background check still running.');
  if (!ctx.passes) return wait(ctx.blocker ? `Doesn't pass its check: ${ctx.blocker}` : "Doesn't pass its background check.");
  if (span < c.minWatchMs) return wait(`Watching it for ${Math.round(c.minWatchMs / 60_000)} minutes before judging.`);
  const buying = net !== null && net >= c.minNetBuyers;
  const holdersSteady = holderMove !== null && holderMove >= 0;

  const sinceHigh = recent(c.highWindowMs);
  const highAt = sinceHigh.findIndex((p) => p.mcap === high);
  const low = Math.min(...sinceHigh.slice(highAt).map((p) => p.mcap));
  const lowAt = sinceHigh.slice(highAt).find((p) => p.mcap === low)?.t ?? end;
  if (low <= high * (1 - c.dipMinPct / 100)) {
    const why = [`${Math.round((1 - low / high) * 100)}% dip from its recent high.`];
    if (end - lowAt >= c.dipHeldMs && mcap! >= low * (1 + c.dipBouncePct / 100) && fromHigh <= -c.dipMinPct / 2) {
      if (holdersSteady && buying) {
        why.push(`Holders stayed (${n0(holdersThen!)} → ${n0(holders!)}).`, `${n0(net!)} more wallets buying than selling.`, `Up ${Math.round(pct(mcap!, low))}% from the low.`);
        return { kind: 'DIP', rule: 'dip', title: why[0] + ' It is holding.', reasons: why };
      }
      return { kind: 'CALM', rule: 'dip-unsure', title: 'Off its low, but buyers are not back yet.', reasons: why };
    }
    if (fromHigh <= -c.dipMinPct) return wait('Dipping: no floor yet.');
  }

  const m10 = before(series, 'mcap', 10 * 60_000);
  if (m10 && pct(mcap!, m10) >= c.chasingPct) return wait(`Up ${Math.round(pct(mcap!, m10))}% in 10 minutes: buying now is chasing.`);
  if (holderMove !== null && holderMove >= c.holdersGrowingPct && buying && fromHigh > -c.dipMinPct) {
    return {
      kind: 'ENTRY',
      rule: 'entry',
      title: 'Passes its check and is still growing.',
      reasons: [`Holders ${n0(holdersThen!)} → ${n0(holders!)}.`, `${n0(net!)} more wallets buying than selling.`, 'Not in the middle of a spike.'],
    };
  }
  return { kind: 'CALM', rule: 'calm', title: 'Steady. Nothing to act on.', reasons: [] };
}
