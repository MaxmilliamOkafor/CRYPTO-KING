/**
 * dashboard/dashboard.ts — extension page with:
 *  - the recently-analyzed table (chrome.storage.local via the background
 *    worker) with signal/score/mcap/age filters,
 *  - a manual P&L journal (chrome.storage.local, 'ck:journal').
 *
 * Journal entries are MANUAL ONLY — the extension never connects to a wallet.
 * Open positions show unrealized P&L against the last price the scanner saw
 * for that mint address, when available.
 */

import { DISCLAIMER, MOCK_MODE } from '../config.ts';
import { gradeColors as gradeColorsDash, gradeLabel as gradeLabelDash } from '../lib/kingGrade.ts';
import { LONG_HOLD_TIER_META } from '../lib/longHold.ts';
import type { AccuracyResponse, GemsResponse, JournalEntry, LongHoldAccuracyResponse, RecentResponse, RecentToken } from '../lib/types.ts';

const JOURNAL_KEY = 'ck:journal';
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

let recent: RecentToken[] = [];
let journal: JournalEntry[] = [];

document.addEventListener('DOMContentLoaded', () => {
  $('disclaimer').textContent = `⚠ ${DISCLAIMER}`;
  $('footer-disclaimer').textContent = DISCLAIMER;
  $('mock-badge').hidden = !MOCK_MODE;

  for (const id of ['f-signal', 'f-min-score', 'f-max-mcap', 'f-max-age']) {
    $(id).addEventListener('input', renderRecent);
  }
  $('clear-recent').addEventListener('click', () => {
    if (!confirm('Clear the analyzed-tokens history?')) return;
    chrome.runtime.sendMessage({ type: 'CLEAR_RECENT' }, () => {
      recent = [];
      renderRecent();
    });
  });
  $('journal-form').addEventListener('submit', onJournalSubmit);

  void loadAll();
  loadAccuracy();
  loadLongHoldAccuracy();
  loadGemPortfolio();
});

/** "If you'd bought every gem at first sight" — equal weight, losers included. */
function loadGemPortfolio(): void {
  chrome.runtime.sendMessage({ type: 'GET_GEMS' }, (res: GemsResponse | undefined) => {
    const body = $('gem-body');
    const note = $('gem-note');
    if (!res || !res.ok) {
      note.textContent = 'Gem tracker unavailable.';
      return;
    }
    body.innerHTML = '';
    const x = (v: number | null) => (v === null ? '—' : `${v >= 10 ? v.toFixed(0) : v.toFixed(2)}×`);
    for (const r of res.portfolio) {
      const tr = document.createElement('tr');
      const pf = document.createElement('td');
      pf.textContent = x(r.portfolioMultiple);
      if (r.portfolioMultiple !== null) pf.className = r.portfolioMultiple >= 1 ? 'pnl-pos' : 'pnl-neg';
      tr.append(
        td(`${r.horizonDays} day${r.horizonDays > 1 ? 's' : ''}`),
        td(String(r.eligible)),
        td(String(r.measured)),
        td(r.measured ? `${r.alive}/${r.measured}` : '—'),
        pf,
        td(x(r.medianMultiple)),
        td(r.bestMultiple === null ? '—' : `${r.bestSymbol ?? '?'} ${x(r.bestMultiple)}`),
      );
      body.appendChild(tr);
    }
    const active = res.gems.filter((g) => g.status === 'ACTIVE').length;
    note.textContent =
      res.gems.length === 0
        ? 'No picks yet — coins that survive 12 hours and pass are added while the browser is open.'
        : `${res.gems.length} picks tracked (${active} active, ${res.gems.length - active} dropped). Results fill in as each pick reaches 1, 7 and 30 days.`;
  });
}

/** The long-hold radar grading itself at 7 and 30 days. */
function loadLongHoldAccuracy(): void {
  chrome.runtime.sendMessage({ type: 'GET_LH_ACCURACY' }, (res: LongHoldAccuracyResponse | undefined) => {
    const body = $('lh-body');
    const note = $('lh-note');
    if (!res || !res.ok) {
      note.textContent = 'Long-hold report card unavailable.';
      return;
    }
    body.innerHTML = '';
    for (const r of res.rows) {
      const tr = document.createElement('tr');
      const rate = document.createElement('td');
      const pct = r.checked ? Math.round((r.survived / r.checked) * 100) : null;
      rate.className = pct === null ? '' : pct >= 50 ? 'pnl-pos' : 'pnl-neg';
      rate.textContent = pct === null ? '—' : `${pct}%`;
      const mult = document.createElement('td');
      mult.textContent = r.medianMultiple === null ? '—' : `${r.medianMultiple.toFixed(2)}×`;
      if (r.medianMultiple !== null) mult.className = r.medianMultiple >= 1 ? 'pnl-pos' : 'pnl-neg';
      tr.append(td(LONG_HOLD_TIER_META[r.tier].label), td(`${r.day}d`), td(String(r.checked)), td(String(r.survived)), td(String(r.winners)), rate, mult);
      body.appendChild(tr);
    }
    const checked = res.rows.reduce((s, r) => s + r.checked, 0);
    note.textContent =
      checked === 0
        ? `${res.tracked} verdicts recorded — the first 7-day results arrive a week after the radar starts. Leave the browser running with the extension on.`
        : `${res.tracked} verdicts tracked · ${checked} checks completed.`;
  });
}

/** The scanner grading itself: were its predictions right? */
function loadAccuracy(): void {
  chrome.runtime.sendMessage({ type: 'GET_ACCURACY' }, (res: AccuracyResponse | undefined) => {
    const body = $('accuracy-body');
    const note = $('accuracy-note');
    if (!res || !res.ok) {
      note.textContent = 'Report card unavailable.';
      return;
    }
    body.innerHTML = '';
    for (const b of res.accuracy.bands) {
      const tr = document.createElement('tr');
      const rate = document.createElement('td');
      rate.className = b.total === 0 ? '' : b.survivalPct >= 50 ? 'pnl-pos' : 'pnl-neg';
      rate.textContent = b.total === 0 ? '—' : `${b.survivalPct}%`;
      tr.append(
        td(b.band),
        td(String(b.total)),
        td(String(b.rugged)),
        td(String(b.faded)),
        td(String(b.survived)),
        td(String(b.winners)),
        rate,
      );
      body.appendChild(tr);
    }
    note.textContent =
      res.accuracy.totalChecked === 0
        ? `No predictions scored yet — ${res.accuracy.pending} waiting on their 24h re-check. Come back tomorrow.`
        : `${res.accuracy.totalChecked} predictions scored · ${res.accuracy.pending} still pending.`;
  });
}

async function loadAll(): Promise<void> {
  chrome.runtime.sendMessage({ type: 'GET_RECENT' }, (res: RecentResponse | undefined) => {
    recent = res?.ok ? res.recent : [];
    renderRecent();
    renderJournal(); // unrealized P&L depends on recent prices
  });
  const data = await chrome.storage.local.get(JOURNAL_KEY);
  journal = Array.isArray(data[JOURNAL_KEY]) ? (data[JOURNAL_KEY] as JournalEntry[]) : [];
  renderJournal();
}

/* ── Recently analyzed ─────────────────────────────────────────────────── */

function activeFilters(): (row: RecentToken) => boolean {
  const gradeBucket = ($('f-signal') as HTMLSelectElement).value; // now a grade label
  const minGrade = numOrNull(($('f-min-score') as HTMLInputElement).value);
  const maxMcap = numOrNull(($('f-max-mcap') as HTMLInputElement).value);
  const maxAge = numOrNull(($('f-max-age') as HTMLInputElement).value);

  return (row) => {
    if (gradeBucket && (row.label ?? gradeLabelDash(row.grade ?? null)) !== gradeBucket) return false;
    if (minGrade !== null && (row.grade ?? -1) < minGrade) return false;
    if (maxMcap !== null && (row.marketCapEur === null || row.marketCapEur > maxMcap)) return false;
    if (maxAge !== null && (row.ageMinutes === null || row.ageMinutes > maxAge)) return false;
    return true;
  };
}

function renderRecent(): void {
  const body = $('recent-body');
  body.innerHTML = '';
  const rows = recent.filter(activeFilters());
  $('recent-empty').hidden = rows.length > 0;

  for (const row of rows) {
    const tr = document.createElement('tr');

    const token = document.createElement('td');
    const sym = document.createElement('div');
    sym.className = 'sym';
    sym.textContent = row.symbol ?? '(unknown)';
    const addr = document.createElement('div');
    addr.className = 'addr';
    const link = document.createElement('a');
    link.href = `https://gmgn.ai/sol/token/${row.address}`;
    link.target = '_blank';
    link.rel = 'noreferrer';
    link.textContent = short(row.address);
    addr.appendChild(link);
    token.append(sym, addr);

    // King Grade — consistent direction (higher = better) everywhere.
    const score = document.createElement('td');
    score.className = 'score';
    score.textContent = row.insufficientData || row.grade == null ? '—' : `${row.grade}%`;

    const signal = document.createElement('td');
    if (row.insufficientData || row.grade == null) {
      signal.textContent = 'NO DATA';
    } else {
      const gc = gradeColorsDash(row.grade);
      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = row.label ?? gradeLabelDash(row.grade);
      badge.style.background = gc.color;
      badge.style.color = gc.textColor;
      signal.appendChild(badge);
    }

    tr.append(
      token,
      td(age(row.ageMinutes)),
      td(eur(row.marketCapEur)),
      td(eur(row.liquidityEur)),
      score,
      signal,
      td(new Date(row.updatedAt).toLocaleString()),
      td(''),
    );
    body.appendChild(tr);
  }
}

/* ── P&L journal ───────────────────────────────────────────────────────── */

function onJournalSubmit(ev: Event): void {
  ev.preventDefault();
  const entry: JournalEntry = {
    id: crypto.randomUUID(),
    symbol: ($('j-symbol') as HTMLInputElement).value.trim().toUpperCase(),
    address: ($('j-address') as HTMLInputElement).value.trim(),
    entryPriceEur: Number(($('j-entry') as HTMLInputElement).value),
    amountTokens: Number(($('j-amount') as HTMLInputElement).value),
    exitPriceEur: numOrNull(($('j-exit') as HTMLInputElement).value),
    note: ($('j-note') as HTMLInputElement).value.trim(),
    createdAt: Date.now(),
  };
  if (!entry.symbol || !(entry.entryPriceEur > 0) || !(entry.amountTokens > 0)) return;

  journal = [entry, ...journal];
  void chrome.storage.local.set({ [JOURNAL_KEY]: journal });
  ($('journal-form') as HTMLFormElement).reset();
  renderJournal();
}

function renderJournal(): void {
  const body = $('journal-body');
  body.innerHTML = '';
  $('journal-empty').hidden = journal.length > 0;

  for (const e of journal) {
    const tr = document.createElement('tr');

    const pnlCell = document.createElement('td');
    if (e.exitPriceEur !== null) {
      const pnl = (e.exitPriceEur - e.entryPriceEur) * e.amountTokens;
      pnlCell.className = pnl >= 0 ? 'pnl-pos' : 'pnl-neg';
      pnlCell.textContent = `${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}`;
    } else {
      const last = e.address ? recent.find((r) => r.address === e.address)?.priceEur : null;
      if (last != null) {
        const pnl = (last - e.entryPriceEur) * e.amountTokens;
        pnlCell.className = pnl >= 0 ? 'pnl-pos' : 'pnl-neg';
        pnlCell.textContent = `${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)} (unrealized)`;
      } else {
        pnlCell.className = 'pnl-open';
        pnlCell.textContent = 'open';
      }
    }

    const del = document.createElement('button');
    del.className = 'del';
    del.title = 'Delete entry';
    del.textContent = '✕';
    del.addEventListener('click', () => {
      journal = journal.filter((x) => x.id !== e.id);
      void chrome.storage.local.set({ [JOURNAL_KEY]: journal });
      renderJournal();
    });
    const delCell = document.createElement('td');
    delCell.appendChild(del);

    tr.append(
      td(e.symbol + (e.address ? ` (${short(e.address)})` : '')),
      td(fmtPrice(e.entryPriceEur)),
      td(String(e.amountTokens)),
      td(e.exitPriceEur !== null ? fmtPrice(e.exitPriceEur) : '—'),
      pnlCell,
      td(e.note || '—'),
      td(new Date(e.createdAt).toLocaleDateString()),
      delCell,
    );
    body.appendChild(tr);
  }
}

/* ── Helpers ───────────────────────────────────────────────────────────── */

function td(text: string): HTMLTableCellElement {
  const el = document.createElement('td');
  el.textContent = text;
  return el;
}

function numOrNull(v: string): number | null {
  if (v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function short(addr: string): string {
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}

function eur(v: number | null): string {
  if (v === null) return '—';
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(0)}k`;
  return `$${v.toFixed(2)}`;
}

function fmtPrice(v: number): string {
  return `$${v < 0.01 ? v.toFixed(8) : v.toFixed(4)}`;
}

function age(minutes: number | null): string {
  if (minutes === null) return '—';
  if (minutes < 60) return `${Math.round(minutes)} min`;
  if (minutes < 1440) return `${(minutes / 60).toFixed(1)} h`;
  return `${(minutes / 1440).toFixed(1)} d`;
}
