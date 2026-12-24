/**
 * lib/health.ts — turn raw per-host counters into "is each thing working?".
 * Pure, unit-tested.
 *
 * Every verdict in this extension is only as good as the free APIs behind it,
 * and when one fails the symptom is indirect ("holders not verified",
 * "PARTIAL", an empty radar). The panel shows one dot per capability so the
 * cause is visible — and, for the one failure that matters most (holder
 * lookups, which the free public RPC refuses), what is covering for it.
 */

import type { SourceHealth } from './http.ts';
import type { HealthRow, HealthStatus } from './types.ts';

const RPC_HOST = /solana\.com$|helius-rpc\.com$/;

/** Judge by the LAST few calls — "recent" has to mean now, or a source that
 *  just started failing would keep showing green on its old successes. */
const WINDOW = 8;

function statusOf(all: boolean[]): HealthStatus {
  const recent = all.slice(-WINDOW);
  if (recent.length === 0) return 'idle';
  const ok = recent.filter(Boolean).length;
  if (ok === 0) return recent.length >= 3 ? 'down' : 'degraded';
  return ok / recent.length >= 0.7 ? 'ok' : 'degraded';
}

export function summarizeHealth(raw: SourceHealth[]): HealthRow[] {
  const rank: Record<HealthStatus, number> = { ok: 3, degraded: 2, down: 1, idle: 0 };
  const host = (h: string) => raw.find((r) => r.key === h);
  const recentOf = (keys: SourceHealth[]) => keys.flatMap((k) => k.recent);
  const row = (id: string, label: string, recent: boolean[], note: string | null = null): HealthRow => ({
    id,
    label,
    status: statusOf(recent),
    note,
  });

  const jup = raw.filter((r) => r.key === 'lite-api.jup.ag' || r.key === 'api.jup.ag');
  const jupStatus = jup.length ? jup.map((r) => statusOf(r.recent)).sort((a, b) => rank[b] - rank[a])[0] : 'idle';
  const rpcHosts = raw.filter((r) => {
    const [h, method] = r.key.split(' ');
    return method !== undefined && method !== 'getTokenLargestAccounts' && RPC_HOST.test(h);
  });
  const holderRpc = raw.filter((r) => r.key.endsWith(' getTokenLargestAccounts'));
  const rug = host('api.rugcheck.xyz');
  // Per endpoint, best one wins: holders are served if ANY RPC answers. An
  // endpoint currently being skipped for this method counts as down.
  const perEndpoint = holderRpc.map((k) => (k.blocked ? 'down' : statusOf(k.recent)) as HealthStatus);
  const holderRpcStatus: HealthStatus = perEndpoint.length
    ? perEndpoint.reduce((best, cur) => (rank[cur] > rank[best] ? cur : best), 'idle' as HealthStatus)
    : 'idle';
  const rugStatus = statusOf(rug?.recent ?? []);

  // Wallet-level holder checks: the RPC or RugCheck, whichever answers. The
  // free RPC refuses this lookup outright, so RugCheck covering it is NORMAL —
  // no warning for something working as designed.
  const holderStatus = rank[holderRpcStatus] >= rank[rugStatus] ? holderRpcStatus : rugStatus;
  const holderNote =
    holderStatus === 'down' || holderStatus === 'degraded'
      ? 'Wallet-level holder checks are failing, so full checks will read "not verified". A free Helius key (toolbar icon → Turbo) fixes this.'
      : null;
  const launchNote = jupStatus === 'down' ? 'The launch source (Jupiter) is not answering. New coins resume automatically when it does.' : null;

  return [
    { id: 'launches', label: 'Launches & prices', status: jupStatus, note: launchNote },
    { id: 'holders', label: 'Holders', status: holderStatus, note: holderNote },
    row('audit', 'Rug audit', rug?.recent ?? []),
    // Only shown when the user has added their own RPC / Helius key.
    ...(rpcHosts.length ? [row('chain', 'Helius RPC', recentOf(rpcHosts))] : []),
    row('pools', 'Pools', host('api.dexscreener.com')?.recent ?? []),
    row('history', 'History', host('api.geckoterminal.com')?.recent ?? []),
  ];
}
