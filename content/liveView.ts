/**
 * content/liveView.ts — the "My coins" live board.
 *
 * The worker pushes a fresh view every second over a port. Rows are kept and
 * only their changing parts rewritten, so a click or a half-typed number
 * survives the updates.
 */

import type { AlertScore } from '../lib/alertLog.ts';
import { fmtPrice, priceTitle } from '../lib/price.ts';
import { CALL_META, type CallKind } from '../lib/signals.ts';
import type { ClosedPosition, LiveCoin, LiveView, LiveViewResponse } from '../lib/types.ts';

export const LIVE_STYLES = `
  .lv-row { padding: 7px 6px 8px; border-radius: 8px; border: 1px solid transparent; }
  .lv-row + .lv-row { border-top-color: #232833; }
  .lv-row.LIMIT, .lv-row.EXIT { border-color: #8a1f1f; background: #221214; }
  .lv-row.PROFIT { border-color: #8a6a10; background: #211b0e; }
  .lv-top { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 7px; }
  .lv-sym { font-weight: 800; font-size: 12.5px; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 110px; flex: none; }
  .lv-sym:hover { text-decoration: underline; }
  .lv-cap { font-weight: 700; font-size: 12.5px; font-variant-numeric: tabular-nums; border-radius: 5px; padding: 0 4px; transition: background .6s; }
  .lv-price { font-weight: 800; font-size: 12.5px; color: #6fd08c; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .lv-cap.up { background: #1f5a37; transition: none; } .lv-cap.down { background: #6a2323; transition: none; }
  .lv-move { font-size: 11px; font-variant-numeric: tabular-nums; } .lv-good { color: #6fd08c; } .lv-bad { color: #ff8589; }
  .lv-spark { margin-left: auto; flex: none; }
  .lv-call { font-size: 9.5px; font-weight: 800; letter-spacing: .03em; padding: 2px 7px; border-radius: 5px; white-space: nowrap; }
  .lv-why { font-size: 11px; color: #cfd3dc; margin-top: 4px; line-height: 1.4; }
  .lv-facts { display: flex; flex-wrap: wrap; gap: 2px 10px; margin-top: 3px; font-size: 10.5px; color: #9aa1af; font-variant-numeric: tabular-nums; }
  .lv-pos { margin-top: 4px; font-size: 11.5px; }
  .lv-alarm { font-size: 11px; color: #9aa1af; margin: 2px 0 6px; } .lv-alarm button { color: #7aa2ff; font-size: 11px; padding: 1px 7px; border: 1px solid #2c303a; border-radius: 6px; margin-left: 5px; }
  .lv-bottom { display: flex; align-items: flex-end; gap: 8px; }
  .lv-btns { display: flex; gap: 5px; margin-left: auto; flex: none; }
  .lv-btns button, .lv-form button { color: #cfd3dc; font-size: 10.5px; border: 1px solid #333a48; border-radius: 6px; padding: 2px 8px; }
  .lv-form { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 6px; font-size: 11px; color: #9aa1af; }
  .lv-form input { width: 84px; background: #1c1f26; color: #e6e8ee; border: 1px solid #333a48; border-radius: 6px; padding: 4px 6px; font: inherit; }
  .lv-form .lv-err { color: #ff8589; flex-basis: 100%; }
  .lv-status { color: #9aa1af; font-size: 11px; margin: 4px 0 6px; }
  .lv-alerts div { font-size: 11px; color: #cfd3dc; padding: 2px 0; line-height: 1.4; }
  .lv-alerts .muted { color: #8a91a0; }
`;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cap = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e4 ? `$${(v / 1e3).toFixed(1)}k` : v >= 1e3 ? `$${(v / 1e3).toFixed(2)}k` : `$${v.toFixed(0)}`);
const signed = (v: number, unit = '%') => `${v >= 0 ? '+' : '−'}${Math.abs(v) >= 100 ? Math.round(Math.abs(v)).toLocaleString('en-US') : Math.abs(v).toFixed(1)}${unit}`;
const ago = (ms: number) => (ms < 60_000 ? `${Math.max(0, Math.round(ms / 1000))}s` : ms < 3_600_000 ? `${Math.round(ms / 60_000)}m` : ms < 86_400_000 ? `${Math.round(ms / 3_600_000)}h` : `${Math.round(ms / 86_400_000)}d`);

/** "45k", "$1.2M", "45,000" → number. null when it isn't one. */
export function parseMoney(raw: string): number | null {
  const m = raw.trim().replace(/[$,\s]/g, '').match(/^(\d+(?:\.\d+)?)([kmb])?$/i);
  if (!m) return null;
  const v = Number(m[1]) * ({ k: 1e3, m: 1e6, b: 1e9 }[(m[2] ?? '').toLowerCase()] ?? 1);
  return v > 0 ? v : null;
}

/** "I bought this" — what they paid, typed by hand. Nothing is read from a wallet. */
export function positionForm(box: HTMLElement, address: string, symbol: string | null, mcapNow: number | null, now: { entryMcap: number; amountUsd: number | null } | null, done: (saved: boolean) => void): void {
  box.innerHTML = `<div class="lv-form">Market cap when you bought <input class="lv-cap-in" value="${now ? Math.round(now.entryMcap) : mcapNow ? Math.round(mcapNow) : ''}" placeholder="45k" />
    you put in $<input class="lv-amt-in" value="${now?.amountUsd ?? ''}" placeholder="optional" /><button class="lv-save">Save</button><button class="lv-cancel">Cancel</button><span class="lv-err"></span></div>`;
  const q = <T extends HTMLElement>(s: string) => box.querySelector<T>(s)!;
  // The sites listen for keys everywhere (search, shortcuts); keep ours to ourselves.
  box.querySelectorAll('input').forEach((i) => ['keydown', 'keyup', 'keypress'].forEach((k) => i.addEventListener(k, (e) => e.stopPropagation())));
  q('.lv-cancel').addEventListener('click', () => done(false));
  q('.lv-save').addEventListener('click', () => {
    const entryMcap = parseMoney(q<HTMLInputElement>('.lv-cap-in').value);
    const rawAmt = q<HTMLInputElement>('.lv-amt-in').value.trim();
    const amountUsd = rawAmt ? parseMoney(rawAmt) : null;
    if (entryMcap === null || (rawAmt && amountUsd === null)) {
      q('.lv-err').textContent = 'Type a number like 45000 or 45k.';
      return;
    }
    chrome.runtime.sendMessage({ type: 'SET_POSITION', address, symbol, entryMcap, amountUsd }, (r: LiveViewResponse | undefined) => {
      if (chrome.runtime.lastError || !r?.ok) q('.lv-err').textContent = r && !r.ok ? r.error : 'Could not save. Try again.';
      else done(true);
    });
  });
}

function sparkSvg(v: number[]): string {
  if (v.length < 2) return '';
  const lo = Math.min(...v);
  const span = Math.max(...v) - lo || 1;
  const pts = v.map((y, i) => `${((i / (v.length - 1)) * 70).toFixed(1)},${(17 - ((y - lo) / span) * 16).toFixed(1)}`).join(' ');
  return `<svg width="56" height="18" viewBox="0 0 70 18" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${v[v.length - 1] >= v[0] ? '#6fd08c' : '#ff8589'}" stroke-width="1.5"/></svg>`;
}

function factsHtml(c: LiveCoin, lockTag: (address: string) => string): string {
  const f: string[] = [];
  if (c.curvePct === null) f.push(lockTag(c.address));
  if (c.holders !== null) {
    const m = c.holdersMove;
    f.push(`👥 ${c.holders.toLocaleString('en-US')}${m ? ` <span class="${m > 0 ? 'lv-good' : 'lv-bad'}">${m > 0 ? '+' : '−'}${Math.abs(m).toLocaleString('en-US')} in ${c.overMin}m</span>` : ''}`);
  }
  if (c.buys !== null && c.sells !== null && c.buys + c.sells > 0) f.push(`5m: <span class="lv-good">${c.buys} buys</span> / <span class="lv-bad">${c.sells} sells</span>`);
  if (c.devPct !== null) f.push(`dev ${c.devPct < 0.05 ? 'holds none' : `holds ${c.devPct.toFixed(1)}%`}`);
  if (c.curvePct !== null) f.push(`⛽ curve ${Math.round(c.curvePct)}%`);
  else if (c.liquidity !== null) f.push(`pool ${cap(c.liquidity)}`);
  return f.map((x) => `<span>${x}</span>`).join('');
}

function posHtml(c: LiveCoin): string {
  const p = c.position;
  if (!p) return '';
  const x = p.x;
  const money = p.valueUsd !== null && p.amountUsd !== null ? ` · $${p.amountUsd.toLocaleString('en-US')} → <b>$${p.valueUsd.toLocaleString('en-US', { maximumFractionDigits: p.valueUsd < 100 ? 2 : 0 })}</b>` : '';
  const sell = c.sellImpactPct !== null ? ` · selling ${p.amountUsd !== null ? 'it all' : '$100'} now loses ${c.sellImpactPct.toFixed(1)}% to the pool` : '';
  const then = c.priceUsd !== null && c.mcap ? ` (${fmtPrice((c.priceUsd * p.entryMcap) / c.mcap)})` : '';
  return `💼 Bought at ${cap(p.entryMcap)}${then}${x === null ? '' : ` · <b class="${x >= 1 ? 'lv-good' : 'lv-bad'}">${x >= 2 ? `${x.toFixed(1)}×` : signed((x - 1) * 100)}</b>`}${money}${sell}`;
}

function scoreLine(s: AlertScore): string {
  const what: Partial<Record<CallKind, string>> = { EXIT: 'empty-pool alerts', WARN: 'heads-ups' };
  return `<div>${s.measured} ${what[s.kind]}: price was lower an hour later in <b>${s.right}</b> (typical move ${signed(s.medianPct)})</div>`;
}

function closedLine(closed: ClosedPosition[]): string {
  const known = closed.filter((c) => c.exitMcap !== null);
  if (!known.length) return '';
  const money = known.filter((c) => c.amountUsd !== null);
  const pnl = money.reduce((t, c) => t + c.amountUsd! * (c.exitMcap! / c.entryMcap - 1), 0);
  return `<div class="muted">Finished: ${known.length} · ${known.filter((c) => c.exitMcap! > c.entryMcap).length} in profit${money.length ? ` · about ${pnl >= 0 ? '+' : '−'}$${Math.abs(pnl).toFixed(0)} before fees` : ''}</div>`;
}

export interface LivePane {
  /** Call whenever visibility may have changed: opens or closes the feed. */
  sync(visible: boolean): void;
}

export function createLivePane(getRoot: () => HTMLElement | null, open: (address: string) => void, copy: (address: string, btn: HTMLButtonElement) => void, lockTag: (address: string) => string, seen: (v: LiveView) => void): LivePane {
  let port: chrome.runtime.Port | null = null;
  const lastCap = new Map<string, number>();

  function paint(v: LiveView): void {
    const root = getRoot();
    if (!root) return;
    const list = root.querySelector<HTMLElement>('.lv-list')!;
    const held = v.coins.filter((c) => c.position?.valueUsd != null);
    const total = held.reduce((t, c) => t + c.position!.valueUsd!, 0);
    const paid = held.reduce((t, c) => t + (c.position!.amountUsd ?? 0), 0);
    root.querySelector<HTMLElement>('.lv-status')!.innerHTML = v.coins.length
      ? `<span class="${v.live ? 'lv-good' : 'lv-bad'}">●</span> ${v.live ? 'Live' : 'Waiting for prices'}: ${v.coins.length} coin${v.coins.length === 1 ? '' : 's'}, checked every second${paid ? ` · yours: $${paid.toFixed(0)} → <b>$${total.toFixed(0)}</b>` : ''}`
      : '';
    if (!v.coins.length) {
      list.innerHTML = `<div class="scan-empty">No coins followed yet. Open any coin and press "👁 Watch" or "💼 I bought this", or wait: coins that survive 12 hours and pass are added by themselves.</div>`;
    } else list.querySelector('.scan-empty')?.remove();

    const al = root.querySelector<HTMLElement>('.lv-alarm')!;
    if (al.dataset.on !== String(v.alarm)) {
      al.dataset.on = String(v.alarm);
      al.innerHTML = `${v.alarm ? '🔔 Loud alarm is <b>on</b> for coins you marked "I bought"' : '🔕 Loud alarm is <b>off</b>: pop-ups only'} <button data-do="${v.alarm ? 'off' : 'on'}">${v.alarm ? 'Turn off' : 'Turn on'}</button><button data-do="test">Test sound</button>`;
      al.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'ALARM', do: b.dataset.do as 'on' | 'off' | 'test' }, () => void chrome.runtime.lastError)));
    }

    const rows = new Map([...list.querySelectorAll<HTMLElement>('.lv-row')].map((r) => [r.dataset.a!, r]));
    const busy = list.querySelector('.lv-form') !== null; // don't move rows under someone's typing
    v.coins.forEach((c, i) => {
      let r = rows.get(c.address);
      rows.delete(c.address);
      if (!r) {
        r = document.createElement('div');
        r.dataset.a = c.address;
        r.innerHTML = `<div class="lv-top"><span class="lv-sym" title="Open the full check"></span><span class="lv-price"></span><span class="lv-cap"></span><span class="lv-call"></span><span class="lv-spark"></span></div>
          <div class="lv-pos"></div><div class="lv-why"></div><div class="lv-bottom"><div><div class="lv-move"></div><div class="lv-facts"></div></div><div class="lv-btns"><button class="lv-copy" title="Copy token address">⧉</button><button class="lv-buy"></button><button class="lv-sold">I sold</button></div></div><div class="lv-slot"></div>`;
        const row = r;
        r.querySelector('.lv-sym')!.addEventListener('click', () => open(c.address));
        const copyBtn = r.querySelector<HTMLButtonElement>('.lv-copy')!;
        copyBtn.addEventListener('click', () => copy(c.address, copyBtn));
        r.querySelector('.lv-buy')!.addEventListener('click', () => {
          const slot = row.querySelector<HTMLElement>('.lv-slot')!;
          const cur = latest.get(c.address);
          positionForm(slot, c.address, cur?.symbol ?? null, cur?.mcap ?? null, cur?.position ?? null, () => (slot.innerHTML = ''));
        });
        r.querySelector('.lv-sold')!.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'CLOSE_POSITION', address: c.address }, () => void chrome.runtime.lastError));
      }
      const set = (sel: string, html: string) => {
        const el = r!.querySelector<HTMLElement>(sel)!;
        if (el.dataset.h !== html) {
          el.dataset.h = html;
          el.innerHTML = html;
        }
        return el;
      };
      const cls = `lv-row ${c.call.kind}`;
      if (r.className !== cls) r.className = cls;
      set('.lv-sym', esc(c.symbol ?? `${c.address.slice(0, 4)}…`));
      set('.lv-price', c.priceUsd === null ? '' : fmtPrice(c.priceUsd)).title = c.priceUsd === null ? '' : `Price now: ${priceTitle(c.priceUsd)}`;
      const capEl = set('.lv-cap', c.mcap === null ? '—' : cap(c.mcap));
      capEl.title = c.changedAt ? `Price last moved ${ago(v.at - c.changedAt)} ago` : '';
      const prev = lastCap.get(c.address);
      if (c.mcap !== null) {
        if (prev !== undefined && prev !== c.mcap) {
          capEl.classList.add(c.mcap > prev ? 'up' : 'down');
          setTimeout(() => capEl.classList.remove('up', 'down'), 500);
        }
        lastCap.set(c.address, c.mcap);
      }
      set('.lv-move', c.move === null ? '' : `<span class="${c.move >= 0 ? 'lv-good' : 'lv-bad'}">${signed(c.move)} in ${c.overMin}m</span>`);
      const m = CALL_META[c.call.kind];
      const call = set('.lv-call', esc(m.label));
      call.style.background = m.color;
      call.style.color = m.text;
      set('.lv-spark', sparkSvg(c.spark));
      set('.lv-pos', posHtml(c));
      set('.lv-why', esc(c.call.reasons.length ? c.call.reasons.join(' ') : c.call.title));
      set('.lv-facts', factsHtml(c, lockTag));
      set('.lv-buy', c.position ? '✎' : '💼 I bought');
      r.querySelector<HTMLElement>('.lv-sold')!.style.display = c.position ? '' : 'none';
      latest.set(c.address, c);
      if (!r.isConnected) list.appendChild(r);
      if (!busy && list.children[i] !== r) list.insertBefore(r, list.children[i] ?? null);
    });
    for (const gone of rows.values()) gone.remove();

    const alerts = root.querySelector<HTMLElement>('.lv-alerts')!;
    const html =
      (v.alerts.length
        ? v.alerts
            .map((a) => {
              const h1 = a.after['60'] ?? a.after['15'];
              const res = typeof h1 === 'number' ? ` <span class="${h1 >= 1 ? 'lv-good' : 'lv-bad'}">→ ${h1 === 0 ? 'dead' : signed((h1 - 1) * 100)} after ${typeof a.after['60'] === 'number' ? '1h' : '15m'}</span>` : '';
              return `<div><span class="muted">${ago(v.at - a.at)} ago</span> ${esc(CALL_META[a.kind].label)} <b>${esc(a.symbol ?? a.address.slice(0, 4))}</b> at ${cap(a.mcap)}: ${esc(a.title)}${res}</div>`;
            })
            .join('')
        : `<div class="muted">No alerts yet.</div>`) +
      (v.score.length ? `<div class="divider">Were they right so far?</div>${v.score.map(scoreLine).join('')}` : '') +
      closedLine(v.closed);
    if (alerts.dataset.h !== html) {
      alerts.dataset.h = html;
      alerts.innerHTML = html;
    }
  }
  const latest = new Map<string, LiveCoin>();

  return {
    sync(visible) {
      if (visible && !port) {
        try {
          port = chrome.runtime.connect({ name: 'ck-live' });
        } catch {
          return; // extension was reloaded; this page needs a refresh
        }
        port.onMessage.addListener((v: LiveView) => {
          paint(v);
          seen(v);
        });
        port.onDisconnect.addListener(() => {
          void chrome.runtime.lastError;
          port = null; // the next sync() reconnects
        });
      } else if (!visible && port) {
        port.disconnect();
        port = null;
      }
    },
  };
}

export const LIVE_PANE_HTML = `
  <div class="scan-section">
    <div class="scan-head"><span class="live-dot"></span><span class="t">⚡ Your coins, live</span></div>
    <div class="grade-legend">Price is checked <b>every second</b> (every two with this closed, for coins you hold), holders, buyers and the dev's coins about every 5 seconds. Labels say <b>what happened</b>, not what comes next. There are no "buy now" labels: we tested them and they were no better than chance.</div>
    <div class="lv-status">Connecting…</div>
    <div class="lv-alarm"></div>
    <div class="lv-list"></div>
  </div>
  <div class="scan-section">
    <div class="scan-head"><span class="t">🔔 Alerts, and how they turned out</span></div>
    <div class="lv-alerts"></div>
  </div>`;
