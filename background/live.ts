/**
 * background/live.ts — the coins you follow, live.
 *
 * While the panel's "My coins" tab is open: price every second (one DexScreener
 * request for all of them), holders / buyers / the dev's balance every few
 * seconds (one Jupiter request). While it is closed: the same every two seconds
 * if the user holds a coin (a rug can be over within a minute), otherwise a
 * short burst every minute. Read-only: it can only tell, never trade.
 */

import { EXIT_REALITY, LIVE, MOCK_MODE } from '../config.ts';
import { dueCheck, scoreAlerts, upgradeLog, type AlertEntry } from '../lib/alertLog.ts';
import { fetchLivePrices } from '../lib/dexscreenerClient.ts';
import { fetchSellQuote } from '../lib/jupiterClient.ts';
import { peekJupToken, primeJupTokens } from '../lib/jupiterTokens.ts';
import { addTick, fromHistory, sparkline, type LiveSeries } from '../lib/liveSeries.ts';
import { CALL_META, judge, popsUp, type CallKind, type LiveCall } from '../lib/signals.ts';
import type { ClosedPosition, GemSnapshot, LiveCoin, LiveView, Position } from '../lib/types.ts';

export interface Followed {
  address: string;
  symbol: string | null;
  source: LiveCoin['source'];
  /** Known verdict (tracked gems are re-checked by the tracker). undefined = ask `check`. */
  passes?: boolean;
  blocker?: string | null;
}

export interface LiveDeps {
  followed: () => Promise<Followed[]>;
  history: (address: string) => Promise<GemSnapshot[]>;
  /** Full background check for coins the tracker doesn't cover. */
  check: (address: string) => Promise<{ passes: boolean; blocker: string | null } | null>;
  measure: (mints: string[]) => Promise<Map<string, { mcap: number | null; dead: boolean }>>;
  /** `loud`: the user holds this coin and something is wrong. */
  notify: (id: string, title: string, message: string, loud: boolean) => void;
  /** Any extension call: Chrome stops a worker that makes none for 30 s. */
  stayAwake: () => void;
}

interface Coin extends Followed {
  s: LiveSeries;
  /** Latest answer of each price source and when it last CHANGED. */
  dex: { mcap: number; price: number | null; at: number } | null;
  jup: { mcap: number; price: number | null; at: number } | null;
  /** Detail record already added to the series. */
  detailAt: number;
  changedAt: number;
  checkedAt: number;
  checking: boolean;
  sell: { impactPct: number; at: number } | null;
  sellAskedAt: number;
  call: LiveCall;
  /** Rules in force now → since when. */
  since: Record<string, number>;
  /** rule → last moment it was in force. */
  seen: Record<string, number>;
}

const POSITIONS = 'ck:positions';
const CLOSED = 'ck:closed';
const LOG = 'ck:alert-log';
const SESSION = 'ck:live';
const ALARM = 'ck:alarm';
const CHECK_EVERY_MS = 10 * 60_000;
const ORDER: Record<CallKind, number> = { EXIT: 0, LIMIT: 1, WARN: 2, PROFIT: 3, CALM: 4, WAIT: 5 };

export function createLive(deps: LiveDeps) {
  const coins = new Map<string, Coin>();
  const ports = new Set<chrome.runtime.Port>();
  let positions: Record<string, Position> = {};
  let closed: ClosedPosition[] = [];
  let log: AlertEntry[] = [];
  let alarm = true;
  let loaded: Promise<void> | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let timerMs = 0;
  let lastAwake = 0;
  let pricing = false;
  let detailing = false;
  let lastDetail = 0;
  let lastFollow = 0;
  let lastSell = 0;
  let lastSave = 0;
  let lastPriceOk = 0;
  /** Times of recent "worth a look" notifications — they are rationed. */

  function load(): Promise<void> {
    loaded ??= (async () => {
      const d = await chrome.storage.local.get([POSITIONS, CLOSED, LOG, ALARM]);
      alarm = d[ALARM] !== false;
      positions = (d[POSITIONS] as Record<string, Position> | undefined) ?? {};
      closed = (d[CLOSED] as ClosedPosition[] | undefined) ?? [];
      log = upgradeLog((d[LOG] as AlertEntry[] | undefined) ?? []);
      const s = (await chrome.storage.session.get(SESSION))[SESSION] as Array<{ a: string; s: LiveSeries; seen: Record<string, number> }> | undefined;
      for (const x of s ?? []) coins.set(x.a, { ...blank({ address: x.a, symbol: null, source: 'gem' }), s: x.s, seen: x.seen });
    })();
    return loaded;
  }

  function blank(f: Followed): Coin {
    return {
      ...f, s: { ticks: [], odd: null }, dex: null, jup: null, detailAt: 0, changedAt: 0, checkedAt: 0, checking: false, sell: null, sellAskedAt: 0,
      call: { kind: 'WAIT', rule: 'wait', title: 'Waiting for the first price.', reasons: [], events: [] }, since: {}, seen: {},
    };
  }

  /** Held coins first, then watched, then tracked gems, up to one request's worth. */
  async function refreshFollowed(): Promise<void> {
    lastFollow = Date.now();
    const list = await deps.followed();
    const known = new Map(list.map((f) => [f.address, f]));
    const held = Object.entries(positions).map(([address, p]): Followed => ({ ...(known.get(address) ?? { address, symbol: p.symbol }), source: 'held' }));
    const want = [...held, ...list.filter((f) => !(f.address in positions))].slice(0, LIVE.maxCoins);
    const keep = new Set(want.map((f) => f.address));
    for (const a of coins.keys()) if (!keep.has(a)) coins.delete(a);
    for (const f of want) {
      const c = coins.get(f.address);
      if (c) Object.assign(c, { symbol: f.symbol ?? c.symbol, source: f.source, ...(f.passes === undefined ? {} : { passes: f.passes, blocker: f.blocker }) });
      else coins.set(f.address, { ...blank(f), s: fromHistory(await deps.history(f.address), Date.now()) });
    }
  }

  /** The figure that moved last is the fresher one, whichever source it came from. */
  function freshest(c: Coin): Coin['dex'] {
    if (c.dex && c.jup) return c.dex.at >= c.jup.at ? c.dex : c.jup;
    return c.dex ?? c.jup;
  }
  const mcapOf = (c: Coin): number | null => freshest(c)?.mcap ?? null;

  async function pollPrices(): Promise<void> {
    if (pricing || coins.size === 0) return;
    pricing = true;
    try {
      const got = await fetchLivePrices([...coins.keys()]);
      const now = Date.now();
      if (got) lastPriceOk = now;
      for (const c of coins.values()) {
        const m = got?.get(c.address);
        const left = m?.launchPool === true && peekJupToken(c.address)?.graduated === true;
        if (left) c.dex = null;
        else if (m?.mcap && (!c.dex || c.dex.mcap !== m.mcap)) c.dex = { mcap: m.mcap, price: m.priceUsd, at: now };
        const j = peekJupToken(c.address);
        const fresh = j && j.at > c.detailAt ? j : null;
        if (fresh) {
          c.detailAt = fresh.at;
          c.symbol ??= fresh.symbol;
          if (fresh.marketCapUsd === null) c.jup = null;
          else if (!c.jup || c.jup.mcap !== fresh.marketCapUsd) c.jup = { mcap: fresh.marketCapUsd, price: fresh.priceUsd, at: fresh.at };
          // Jupiter saying "no price, empty pool" outranks a stale DexScreener price.
          if (fresh.marketCapUsd === null && fresh.graduated !== false && (fresh.liquidityUsd ?? 1e9) < 100) c.dex = null;
        }
        const mcap = mcapOf(c);
        const before = c.s.ticks[c.s.ticks.length - 1]?.mcap ?? null;
        if (mcap !== null && mcap !== before) c.changedAt = now;
        if (mcap === null && !fresh) continue;
        addTick(c.s, {
          t: now,
          mcap,
          // On a bonding curve there is no pool that could be pulled.
          liquidity: fresh && fresh.graduated !== false ? fresh.liquidityUsd : null,
          holders: fresh?.holderCount ?? null,
          devPct: fresh?.devPct ?? null,
          buys: fresh?.m5.buys ?? null,
          sells: fresh?.m5.sells ?? null,
          netBuyers: fresh?.m5.netBuyers ?? null,
        });
        const pos = positions[c.address];
        if (pos && mcap !== null && mcap > pos.peakMcap && c.s.odd === null) pos.peakMcap = mcap;
        const h = c.s.ticks;
        c.call = judge(h, { passes: c.passes ?? null, blocker: c.blocker, entryMcap: pos?.entryMcap ?? null, peakMcap: pos?.peakMcap ?? null });
        await maybeAlert(c, now, mcap);
      }
      if (now - lastSave > 30_000) await save(now);
    } finally {
      pricing = false;
    }
  }

  async function pollDetails(): Promise<void> {
    if (detailing || coins.size === 0) return;
    detailing = true;
    lastDetail = Date.now();
    try {
      await primeJupTokens([...coins.keys()], true);
    } finally {
      detailing = false;
    }
  }

  /** Slow, one at a time: background check, and what a sale would really bring. */
  function errands(now: number): void {
    if (![...coins.values()].some((c) => c.checking)) {
      const c = [...coins.values()].filter((x) => x.source !== 'gem' && now - x.checkedAt > CHECK_EVERY_MS).sort((a, b) => a.checkedAt - b.checkedAt)[0];
      if (c) {
        c.checking = true;
        c.checkedAt = now;
        void deps
          .check(c.address)
          .then((r) => {
            if (r) Object.assign(c, r);
            else c.checkedAt = now - CHECK_EVERY_MS + 60_000; // failed: again in a minute
          })
          .catch(() => undefined)
          .finally(() => (c.checking = false));
      }
    }
    if (now - lastSell < LIVE.sellSpacingMs) return;
    for (const c of coins.values()) {
      const pos = positions[c.address];
      if (!pos || now - c.sellAskedAt < LIVE.sellCheckEveryMs) continue;
      const j = peekJupToken(c.address);
      const mcap = mcapOf(c);
      if (!j?.priceUsd || mcap === null) continue;
      c.sellAskedAt = now;
      lastSell = now;
      const size = pos.amountUsd ? Math.max(1, pos.amountUsd * (mcap / pos.entryMcap)) : EXIT_REALITY.referencePositionUsd;
      void fetchSellQuote(c.address, j.priceUsd, j.decimals, size).then((q) => {
        if (q) c.sell = { impactPct: q.priceImpactPct, at: Date.now() };
      });
      break; // one per tick
    }
  }

  async function maybeAlert(c: Coin, now: number, mcap: number | null): Promise<void> {
    const events = c.call.events;
    c.since = Object.fromEntries(events.map((e) => [e.rule, c.since[e.rule] ?? now]));
    const fired = events.filter(({ rule }) => {
      const last = c.seen[rule];
      const quiet = last !== undefined && now - last < LIVE.alertQuietMs;
      if (!quiet && now - c.since[rule] < (rule === 'crash' ? LIVE.crashConfirmMs : LIVE.alertConfirmMs)) return false; // not confirmed yet
      c.seen[rule] = now;
      return !quiet;
    });
    if (!fired.length) return;
    for (const e of fired) log.unshift({ id: `${c.address}-${e.rule}-${now}`, address: c.address, symbol: c.symbol, kind: e.kind, rule: e.rule, title: e.why, at: now, mcap: mcap ?? 0, after: {} });
    log = log.slice(0, LIVE.logMax);
    await chrome.storage.local.set({ [LOG]: log });
    if (c.source === 'gem') return; // the tracker has its own alerts for gems it follows
    const loud = fired.filter((e) => popsUp(e.rule));
    if (loud.length) deps.notify(`${c.address}-${loud[0].rule}`, `${CALL_META[loud[0].kind].label}: ${c.symbol ?? `${c.address.slice(0, 4)}…`}`, `${loud.map((e) => e.why).join(' ')} Click to open.`, alarm && c.address in positions && loud.some((e) => e.kind !== 'PROFIT'));
  }

  async function save(now: number): Promise<void> {
    lastSave = now;
    await chrome.storage.session.set({ [SESSION]: [...coins.values()].map((c) => ({ a: c.address, s: c.s, seen: c.seen })) });
    if (Object.keys(positions).length) await chrome.storage.local.set({ [POSITIONS]: positions });
  }

  function view(): LiveView {
    const now = Date.now();
    const rows = [...coins.values()].map((c): LiveCoin => {
      const last = (k: 'holders' | 'devPct' | 'buys' | 'sells' | 'liquidity') => {
        for (let i = c.s.ticks.length - 1; i >= 0; i--) if (c.s.ticks[i][k] !== null) return c.s.ticks[i][k];
        return null;
      };
      const at = (k: 'holders' | 'mcap', ago: number) => c.s.ticks.find((x) => x[k] !== null && x.t >= now - ago)?.[k] ?? null;
      const mcap = mcapOf(c);
      const h = last('holders');
      const h0 = at('holders', 10 * 60_000);
      const m0 = at('mcap', 10 * 60_000);
      const overMin = Math.min(10, Math.round((now - (c.s.ticks[0]?.t ?? now)) / 60_000));
      const pos = positions[c.address];
      const x = pos && mcap !== null ? mcap / pos.entryMcap : null;
      const j = peekJupToken(c.address);
      return {
        address: c.address,
        symbol: c.symbol,
        source: c.source,
        priceUsd: mcap === null ? null : (freshest(c)?.price ?? null),
        mcap,
        move: mcap !== null && m0 && overMin >= 1 ? (mcap / m0 - 1) * 100 : null,
        overMin,
        holders: h,
        holdersMove: h !== null && h0 !== null ? h - h0 : null,
        buys: last('buys'),
        sells: last('sells'),
        devPct: last('devPct'),
        liquidity: last('liquidity'),
        curvePct: j?.graduated === false ? j.curveProgressPct : null,
        changedAt: c.changedAt || null,
        spark: sparkline(c.s),
        call: c.call,
        position: pos ? { ...pos, x, valueUsd: pos.amountUsd !== null && x !== null ? pos.amountUsd * x : null } : null,
        sellImpactPct: c.sell && now - c.sell.at < 5 * 60_000 ? c.sell.impactPct : null,
      };
    });
    rows.sort((a, b) => Number(b.position !== null) - Number(a.position !== null) || ORDER[a.call.kind] - ORDER[b.call.kind] || (b.mcap ?? 0) - (a.mcap ?? 0));
    return { at: now, live: now - lastPriceOk < 10_000, coins: rows, alerts: log.slice(0, 12), score: scoreAlerts(log), closed: closed.slice(0, 50), alarm };
  }

  function broadcast(): void {
    const v = view();
    for (const p of ports) {
      try {
        p.postMessage(v);
      } catch {
        ports.delete(p);
      }
    }
  }

  /** One clock: every second for an open panel, every two for coins the user
   *  holds, none otherwise. */
  function setClock(): void {
    const ms = ports.size > 0 ? LIVE.priceEveryMs : Object.keys(positions).length > 0 ? LIVE.guardEveryMs : 0;
    if (ms === timerMs) return;
    if (timer) clearInterval(timer);
    timerMs = ms;
    timer = ms ? setInterval(() => void beat().catch(warn), ms) : null;
  }

  async function beat(): Promise<void> {
    const now = Date.now();
    if (now - lastAwake > 20_000) {
      lastAwake = now;
      deps.stayAwake();
    }
    if (now - lastFollow > 10_000) await refreshFollowed();
    if (now - lastDetail > LIVE.detailEveryMs) void pollDetails();
    errands(now);
    await pollPrices();
    broadcast();
  }

  function attach(port: chrome.runtime.Port): void {
    ports.add(port);
    port.onDisconnect.addListener(() => {
      ports.delete(port);
      if (ports.size === 0) {
        setClock();
        void save(Date.now());
      }
    });
    void load().then(() => {
      lastFollow = 0; // show changes made elsewhere at once
      setClock();
      return beat();
    }).catch(warn);
  }

  const warn = (e: unknown) => console.warn('[CRYPTO-KING] live view', e);
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  /** The once-a-minute round while no panel is watching. */
  async function minute(): Promise<void> {
    if (MOCK_MODE) return;
    await load();
    await scoreDue();
    setClock(); // after a worker restart this puts the guard back
    if (timer) return;
    await refreshFollowed();
    if (coins.size === 0) return;
    for (let i = 0; i < 2 && ports.size === 0; i++) {
      if (i) await sleep(LIVE.alertConfirmMs + 1500); // long enough apart to confirm an alert
      await pollDetails();
      errands(Date.now());
      await pollPrices();
    }
    await save(Date.now());
  }

  /** Compare past alerts with what the price did. */
  async function scoreDue(): Promise<void> {
    const now = Date.now();
    const due = log.map((e) => ({ e, d: dueCheck(e, now) })).filter((x) => x.d !== null);
    if (!due.length) return;
    const ask = [...new Set(due.filter((x) => !x.d!.missed).map((x) => x.e.address))].slice(0, 100);
    const got = ask.length ? await deps.measure(ask) : new Map<string, { mcap: number | null; dead: boolean }>();
    for (const { e, d } of due) {
      const m = got.get(e.address);
      if (d!.missed || e.mcap <= 0) e.after[String(d!.min)] = null;
      else if (m?.dead) e.after[String(d!.min)] = 0;
      else if (m?.mcap) e.after[String(d!.min)] = m.mcap / e.mcap;
    }
    await chrome.storage.local.set({ [LOG]: log });
  }

  return {
    attach,
    minute,
    async setAlarm(on: boolean): Promise<void> {
      await load();
      alarm = on;
      await chrome.storage.local.set({ [ALARM]: on });
    },
    async setPosition(address: string, symbol: string | null, entryMcap: number, amountUsd: number | null): Promise<void> {
      await load();
      const old = positions[address];
      positions[address] = { symbol: symbol ?? old?.symbol ?? null, entryMcap, amountUsd, at: old?.at ?? Date.now(), peakMcap: Math.max(entryMcap, old?.entryMcap === entryMcap ? old.peakMcap : 0) }; // a corrected entry starts its peak afresh
      await chrome.storage.local.set({ [POSITIONS]: positions });
      setClock();
      await refreshFollowed();
    },
    async closePosition(address: string): Promise<void> {
      await load();
      const p = positions[address];
      if (!p) return;
      const c = coins.get(address);
      const mcap = c ? mcapOf(c) : null;
      closed.unshift({ address, symbol: p.symbol, entryMcap: p.entryMcap, exitMcap: mcap, amountUsd: p.amountUsd, openedAt: p.at, closedAt: Date.now() });
      closed = closed.slice(0, 200);
      delete positions[address];
      await chrome.storage.local.set({ [POSITIONS]: positions, [CLOSED]: closed });
      setClock();
      await refreshFollowed();
    },
    async snapshot(): Promise<LiveView> {
      await load();
      if (!coins.size) await refreshFollowed();
      return view();
    },
  };
}
