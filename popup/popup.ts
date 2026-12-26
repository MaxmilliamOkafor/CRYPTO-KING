/**
 * popup/popup.ts — full risk breakdown for the token on the active tab.
 * Falls back to the recently-analyzed list when no token page is open.
 * All data comes from the background worker; the popup never fetches.
 */

import { DISCLAIMER } from '../config.ts';
import { assessExitReality } from '../lib/exitReality.ts';
import { TOO_NEW_META, youth } from '../lib/youth.ts';
import { computeKingGrade, gradeBlurb, gradeColors as gradeColorsPopup, gradeLabel } from '../lib/kingGrade.ts';
import { assessLiveState, LIVE_STATE_META } from '../lib/liveState.ts';
import { assessRugPotential, RUG_VERDICT_META } from '../lib/rugPotential.ts';
import type {
  AnalyzeResponse,
  HealthResponse,
  QualityResult,
  RecentResponse,
  RiskResult,
  SettingsResponse,
  TokenAnalysis,
} from '../lib/types.ts';

const BASE58 = '[1-9A-HJ-NP-Za-km-z]{32,44}';
const URL_PATTERNS = [
  new RegExp(`/sol/token/(${BASE58})(?:[/?#]|$)`),
  new RegExp(`/coin/(${BASE58})(?:[/?#]|$)`),
];

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

document.addEventListener('DOMContentLoaded', () => {
  $('disclaimer').textContent = DISCLAIMER;
  $('open-dashboard').addEventListener('click', () => {
    // Relative to this page, so it works from the project folder or dist/.
    chrome.tabs.create({ url: new URL('../dashboard/dashboard.html', location.href).href });
  });
  initSettings();
  void init();
});

/* ── ⚡ Turbo mode (Helius key) settings ────────────────────────────────── */
function initSettings(): void {
  const input = $('helius-key') as HTMLInputElement;
  const status = $('turbo-status');
  const msg = $('settings-msg');

  const xInput = $('x-token') as HTMLInputElement;
  const xStatus = $('x-status');
  const xMsg = $('x-msg');

  const bankroll = $('bankroll') as HTMLInputElement;
  const riskPct = $('risk-pct') as HTMLInputElement;
  const riskStatus = $('risk-status');
  const riskMsg = $('risk-msg');

  const paint = (res: SettingsResponse | undefined) => {
    if (!res || !res.ok) return;
    riskStatus.textContent = res.bankrollUsd ? `$${res.bankrollUsd.toLocaleString('en-US')} · ${res.riskPct ?? 2}% per pick` : 'not set';
    riskStatus.className = res.bankrollUsd ? 'turbo-on' : 'turbo-off';
    if (res.bankrollUsd && !bankroll.value) bankroll.value = String(res.bankrollUsd);
    if (res.riskPct && !riskPct.value) riskPct.value = String(res.riskPct);
    status.textContent = res.hasHelius ? 'ON' : 'off';
    status.className = res.hasHelius ? 'turbo-on' : 'turbo-off';
    if (res.hasHelius) input.placeholder = 'Helius key saved ✓ (paste a new one to change)';
    xStatus.textContent = res.hasX ? 'ON' : 'off';
    xStatus.className = res.hasX ? 'turbo-on' : 'turbo-off';
    if (res.hasX) xInput.placeholder = 'X token saved ✓ (paste a new one to change)';
  };

  chrome.runtime.sendMessage({ type: 'GET_SETTINGS' }, paint);

  $('save-risk').addEventListener('click', () => {
    const b = Number(bankroll.value);
    const r = Number(riskPct.value);
    riskMsg.textContent = 'Saving…';
    riskMsg.className = 'settings-msg';
    chrome.runtime.sendMessage(
      { type: 'SET_SETTINGS', bankrollUsd: b > 0 ? b : null, riskPct: r > 0 ? Math.min(5, Math.max(0.25, r)) : null },
      (res: SettingsResponse | undefined) => {
        if (chrome.runtime.lastError || !res || !res.ok) {
          riskMsg.textContent = 'Could not save.';
          riskMsg.className = 'settings-msg err';
          return;
        }
        paint(res);
        riskMsg.textContent = res.bankrollUsd
          ? `Saved — a normal pick is capped at $${Math.floor((res.bankrollUsd * (res.riskPct ?? 2)) / 100)}, a brand-new launch at half that.`
          : 'Risk plan cleared.';
        riskMsg.className = 'settings-msg ok';
      },
    );
  });

  // 📶 Which data sources are answering right now?
  chrome.runtime.sendMessage({ type: 'GET_HEALTH' }, (res: HealthResponse | undefined) => {
    if (chrome.runtime.lastError || !res?.ok) return;
    const color = { ok: '#46a758', degraded: '#ffb224', down: '#e5484d', idle: '#4a5060' } as const;
    const word = { ok: 'working', degraded: 'unreliable', down: 'not answering', idle: 'not used yet' } as const;
    const box = $('health');
    box.innerHTML = '';
    for (const r of res.sources) {
      const item = document.createElement('span');
      item.className = 'h-item';
      item.title = `${r.label}: ${word[r.status]}`;
      const dot = document.createElement('span');
      dot.className = 'h-dot';
      dot.style.background = color[r.status];
      item.append(dot, document.createTextNode(r.label));
      box.appendChild(item);
    }
    const note = res.sources.find((r) => r.note && r.status !== 'idle')?.note;
    $('health-note').textContent = note ?? 'Green = answering · grey = not used yet (open a coin or the panel to start scanning).';
  });

  $('save-key').addEventListener('click', () => {
    const key = input.value.trim();
    msg.textContent = 'Saving…';
    msg.className = 'settings-msg';
    chrome.runtime.sendMessage({ type: 'SET_SETTINGS', heliusKey: key || null }, (res: SettingsResponse | undefined) => {
      if (chrome.runtime.lastError || !res || !res.ok) {
        msg.textContent = 'Could not save.';
        msg.className = 'settings-msg err';
        return;
      }
      input.value = '';
      paint(res);
      msg.textContent = res.hasHelius
        ? '⚡ Helius ON — holders and authorities now also read straight from the blockchain.'
        : 'Key cleared — on-chain checks come from RugCheck.';
      msg.className = 'settings-msg ok';
    });
  });

  $('save-x').addEventListener('click', () => {
    const token = xInput.value.trim();
    xMsg.textContent = 'Saving…';
    xMsg.className = 'settings-msg';
    chrome.runtime.sendMessage({ type: 'SET_SETTINGS', xBearerToken: token || null }, (res: SettingsResponse | undefined) => {
      if (chrome.runtime.lastError || !res || !res.ok) {
        xMsg.textContent = 'Could not save.';
        xMsg.className = 'settings-msg err';
        return;
      }
      xInput.value = '';
      paint(res);
      xMsg.textContent = res.hasX ? '𝕏 automated buzz ON.' : 'X token cleared — live search still works.';
      xMsg.className = 'settings-msg ok';
    });
  });
}

async function init(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const address = extractAddress(tab?.url ?? '');
  if (!address) {
    await showRecent();
    return;
  }

  $('state').textContent = 'Analyzing token…';
  chrome.runtime.sendMessage({ type: 'ANALYZE_TOKEN', address }, (res: AnalyzeResponse | undefined) => {
    if (chrome.runtime.lastError || !res) {
      $('state').textContent = 'Risk data unavailable.';
      return;
    }
    if (!res.ok) {
      $('state').textContent = res.error;
      return;
    }
    render(res.analysis, res.risk, res.quality, res.mock);
  });
}

function extractAddress(url: string): string | null {
  try {
    const path = new URL(url).pathname;
    for (const re of URL_PATTERNS) {
      const m = path.match(re);
      if (m) return m[1];
    }
  } catch {
    /* not a URL */
  }
  return null;
}

/* ── Rendering ─────────────────────────────────────────────────────────── */

function render(analysis: TokenAnalysis, risk: RiskResult, quality: QualityResult, mock: boolean): void {
  $('state').hidden = true;
  $('mock-badge').hidden = !mock;

  if (risk.insufficientData) {
    $('state').hidden = false;
    $('state').textContent = 'Not enough data to assess this token — no score shown.';
    return;
  }

  $('result').hidden = false;
  const addr = analysis.identity.address;

  $('token-symbol').textContent = analysis.identity.symbol ?? '(unknown symbol)';
  $('token-address').textContent = addr;

  // Lead with the King Grade so the popup reads the SAME direction as the rest
  // of the extension: higher = better. (No opposite-direction risk number.)
  const kg = computeKingGrade(analysis, risk, quality);
  const gc = gradeColorsPopup(kg.grade);
  const badge = $('signal-badge');
  badge.textContent = kg.label;
  badge.style.background = gc.color;
  badge.style.color = gc.textColor;

  const fill = $('score-fill');
  fill.style.width = `${kg.grade ?? 0}%`;
  fill.style.background = gc.color;
  $('score-num').textContent = kg.grade === null ? '— no grade' : `${kg.grade}% King Grade`;
  $('grade-blurb').textContent = kg.tooNew?.headline ?? gradeBlurb(kg.grade);

  renderStatusBanner(analysis, risk);

  const reasons = $('reasons');
  reasons.innerHTML = '';
  if (risk.reasons.length === 0) {
    reasons.appendChild(li('gap-item', 'No individual risk factors triggered — low observed risk ≠ safe.'));
  }
  for (const r of risk.reasons.slice(0, 6)) {
    reasons.appendChild(reasonLi(`+${r.points}`, r.text, 'bad'));
  }

  const mitigations = $('mitigations');
  mitigations.innerHTML = '';
  for (const m of risk.mitigations) {
    mitigations.appendChild(reasonLi(`${m.points}`, m.text, 'good'));
  }

  const gaps = $('gaps');
  gaps.innerHTML = '';
  for (const g of risk.dataGaps) gaps.appendChild(li('gap-item', g));
  $('gaps-details').hidden = risk.dataGaps.length === 0;

  renderMetrics(analysis, quality);

  ($('link-solscan') as HTMLAnchorElement).href = `https://solscan.io/token/${addr}`;
  ($('link-rugcheck') as HTMLAnchorElement).href = `https://rugcheck.xyz/tokens/${addr}`;
  ($('link-gmgn') as HTMLAnchorElement).href = `https://gmgn.ai/sol/token/${addr}`;
}

/**
 * The two questions that actually cost money, answered above the fold:
 *  1. Has the rug ALREADY happened? (live state — outranks everything)
 *  2. Can it still rug me? (open rug vectors)
 * The content panel has had this since the "you recommended a coin that already
 * rugged" report; the popup was still showing only a grade.
 */
function renderStatusBanner(a: TokenAnalysis, risk: RiskResult): void {
  const el = $('status-banner');
  el.innerHTML = '';
  el.hidden = false;

  const live = assessLiveState(a.market);
  if (live.state === 'DEAD' || live.state === 'DUMPING') {
    const lm = LIVE_STATE_META[live.state];
    el.style.background = lm.color;
    el.style.color = lm.textColor;
    el.append(strong(lm.label));
    for (const r of live.reasons.slice(0, 2)) el.append(span(r));
    el.append(span('Do not enter — this is not an early opportunity.'));
    return;
  }

  const rug = assessRugPotential(a, risk);
  const young = youth(a.identity.ageMinutes);
  if (young && rug.verdict !== 'HIGH') {
    el.style.background = TOO_NEW_META.color;
    el.style.color = TOO_NEW_META.textColor;
    el.append(strong('⏳ TOO NEW TO TRUST: do not read this as safe'));
    return;
  }
  const rm = RUG_VERDICT_META[rug.verdict];
  el.style.background = rm.color;
  el.style.color = rm.textColor;
  el.append(strong(rm.label));
  if (rug.vectors.length > 0) el.append(span(rug.vectors[0]));
  else if (rug.unverified.length > 0) el.append(span(`Unverified: ${rug.unverified.join(', ')}.`));
  if (rug.vectors.length > 1) el.append(span(`+${rug.vectors.length - 1} more open vector${rug.vectors.length > 2 ? 's' : ''}.`));
}

function strong(text: string): HTMLElement {
  const el = document.createElement('b');
  el.textContent = text;
  return el;
}

function span(text: string): HTMLElement {
  const el = document.createElement('span');
  el.textContent = text;
  return el;
}

function renderMetrics(a: TokenAnalysis, quality: QualityResult): void {
  const m = a.market;
  const h = a.holders;
  const mint = a.mint;

  const lpText: Record<string, { v: string; cls: string }> = {
    burned: { v: 'Burned', cls: 'good' },
    locked: { v: 'Locked', cls: 'good' },
    deployer_held: { v: 'Deployer-held', cls: 'bad' },
    unlocked: { v: 'Unlocked', cls: 'bad' },
    unknown: { v: 'unknown', cls: 'unknown' },
  };
  const lp = lpText[m?.lpStatus ?? 'unknown'];

  const metrics: Array<{ k: string; v: string; cls?: string }> = [
    { k: 'Liquidity', v: eur(m?.lpPoolsUsd ?? m?.liquidityEur) },
    { k: 'Market cap', v: eur(m?.marketCapEur) },
    { k: 'Top-10 holders', v: pct(h?.top10Pct), cls: h?.top10Pct != null && h.top10Pct > 60 ? 'bad' : undefined },
    { k: 'Token age', v: age(a.identity.ageMinutes) },
    {
      k: 'Transfer fee',
      v: mint?.transferFeeBps != null ? `${(mint.transferFeeBps / 100).toFixed(1)}%` : mint?.isToken2022 === false ? '0% (SPL)' : 'unknown',
      cls: mint?.transferFeeBps != null && mint.transferFeeBps > 1000 ? 'bad' : undefined,
    },
    { k: 'LP status', v: lp.v, cls: lp.cls },
    ...authorityMetric('Mint authority', mint?.mintAuthorityActive ?? null),
    ...authorityMetric('Freeze authority', mint?.freezeAuthorityActive ?? null),
    {
      k: 'Quality signals',
      v: quality.insufficientData ? 'unknown' : `${quality.qualityScore}/100`,
      cls: !quality.insufficientData && quality.qualityScore >= 50 ? 'good' : undefined,
    },
    // The grade is already the headline — this slot answers the question the
    // grade can't: how much money can you actually get back OUT of this pool?
    (() => {
      const exit = assessExitReality(a.market, a.mint);
      return {
        k: 'Max exit (low slip)',
        v: exit.maxGentleUsd === null ? 'unknown' : eur(exit.maxGentleUsd),
        cls: exit.maxGentleUsd !== null && exit.maxGentleUsd < 100 ? 'bad' : undefined,
      };
    })(),
  ];

  const grid = $('metrics');
  grid.innerHTML = '';
  for (const item of metrics) {
    const div = document.createElement('div');
    div.className = 'metric';
    const k = document.createElement('div');
    k.className = 'k';
    k.textContent = item.k;
    const v = document.createElement('div');
    v.className = `v ${item.v === 'unknown' ? 'unknown' : (item.cls ?? '')}`;
    v.textContent = item.v;
    div.append(k, v);
    grid.appendChild(div);
  }
}

function authorityMetric(label: string, active: boolean | null): Array<{ k: string; v: string; cls?: string }> {
  if (active === null) return [{ k: label, v: 'unknown' }];
  return [{ k: label, v: active ? 'ACTIVE' : 'Revoked', cls: active ? 'bad' : 'good' }];
}

/* ── Recent list fallback ──────────────────────────────────────────────── */

async function showRecent(): Promise<void> {
  $('state').hidden = true;
  $('no-token').hidden = false;
  chrome.runtime.sendMessage({ type: 'GET_RECENT' }, (res: RecentResponse | undefined) => {
    const list = $('recent-list');
    list.innerHTML = '';
    if (!res?.ok || res.recent.length === 0) {
      list.appendChild(li('gap-item', 'Nothing analyzed yet.'));
      return;
    }
    for (const row of res.recent.slice(0, 8)) {
      const gc = gradeColorsPopup(row.grade ?? null);
      const item = document.createElement('li');
      const sym = document.createElement('span');
      sym.className = 'sym';
      sym.textContent = row.symbol ?? `${row.address.slice(0, 4)}…${row.address.slice(-4)}`;
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = row.grade == null ? 'NO DATA' : `${row.grade}% ${row.label ?? gradeLabel(row.grade)}`;
      badge.style.background = gc.color;
      badge.style.color = gc.textColor;
      item.append(sym, badge);
      list.appendChild(item);
    }
  });
}

/* ── Small helpers ─────────────────────────────────────────────────────── */

function li(cls: string, text: string): HTMLLIElement {
  const el = document.createElement('li');
  el.className = cls;
  el.textContent = text;
  return el;
}

function reasonLi(points: string, text: string, cls: 'bad' | 'good'): HTMLLIElement {
  const el = document.createElement('li');
  const pts = document.createElement('span');
  pts.className = `pts ${cls}`;
  pts.textContent = points;
  const txt = document.createElement('span');
  txt.textContent = text;
  el.append(pts, txt);
  return el;
}

function eur(v: number | null | undefined): string {
  if (v == null) return 'unknown';
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(0)}k`;
  return `$${v.toFixed(v < 1 ? 6 : 2)}`;
}

function pct(v: number | null | undefined): string {
  return v == null ? 'unknown' : `${v.toFixed(0)}%`;
}

function age(minutes: number | null | undefined): string {
  if (minutes == null) return 'unknown';
  if (minutes < 60) return `${Math.round(minutes)} min`;
  if (minutes < 1440) return `${(minutes / 60).toFixed(1)} h`;
  return `${(minutes / 1440).toFixed(1)} d`;
}
