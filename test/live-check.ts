/**
 * test/live-check.ts — are the REAL data sources still telling the truth?
 *
 *   npm run test:live      (needs internet; ~45 s; no keys)
 *
 * Unit and browser tests use captured responses, so they stay green even if an
 * API changes tomorrow — which is exactly how pump.fun's shutdown went
 * unnoticed. This runs the extension's own clients against the live services
 * and cross-checks independent sources against each other.
 */
import { peekDexscreenerToken, primeDexscreenerTokens } from '../lib/dexscreenerClient.ts';
import { fetchDailyCandles } from '../lib/geckoClient.ts';
import { fetchSellQuote } from '../lib/jupiterClient.ts';
import { fetchJupList, fetchJupRecent, peekJupToken, primeJupTokens } from '../lib/jupiterTokens.ts';
import { rugcheckAdapter } from '../lib/rugcheckClient.ts';

let failed = 0;
const check = (ok: boolean, what: string, detail = '') => {
  if (!ok) failed++;
  console.log(`  ${ok ? '✓' : '✗'} ${what}${detail ? ` — ${detail}` : ''}`);
};
const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? NaN;
const now = Date.now();

console.log('New launches (Jupiter)');
const recent = (await fetchJupRecent()) ?? [];
check(recent.length >= 10, 'newest launches arrive', `${recent.length} coins`);
const ages = recent.filter((j) => j.createdMs !== null).map((j) => (now - (j.createdMs as number)) / 60_000);
check(median(ages) < 10, 'they really are new', `median age ${median(ages).toFixed(1)} min`);
// They are seconds old and some figures are still being filled in. What counts
// is what is there when the extension measures them again, before scoring.
await new Promise((r) => setTimeout(r, 30_000));
await primeJupTokens(recent.map((j) => j.mint), true);
const again = recent.map((j) => peekJupToken(j.mint));
const filled = again.filter((j) => j && j.marketCapUsd !== null && j.holderCount !== null).length;
check(filled >= recent.length * 0.7, 'with market cap and holders half a minute later', `${filled} of ${recent.length}`);
const curve = recent.filter((j) => j.curveProgressPct !== null && j.graduated === false);
check(curve.length > 0, 'curve progress is readable', `${curve.length} coins`);

console.log('Young coins with traction');
const list = await fetchJupList('toptrending/6h');
const young = list
  .filter((j) => j.createdMs !== null && now - j.createdMs < 21 * 86_400_000 && now - j.createdMs > 86_400_000 && (j.liquidityUsd ?? 0) > 10_000 && !j.mayhem)
  .slice(0, 6);
check(list.length >= 50, 'traction list arrives', `${list.length} coins`);
check(young.length >= 3, 'it contains young coins', `${young.length} used below`);
check(young.every((j) => j.top10Pct !== null && j.mintAuthorityActive !== null), 'top-10 % and authorities are filled in');
check(list.some((j) => (j.h24.organicBuyers ?? 0) > 0), 'real-buyer counts are filled in');

console.log('Do independent sources agree?');
await primeDexscreenerTokens(young.map((j) => j.mint));
const priceGaps = young.flatMap((j) => {
  const d = peekDexscreenerToken(j.mint)?.priceUsd;
  return d && j.priceUsd ? [Math.abs(j.priceUsd / d - 1) * 100] : [];
});
check(priceGaps.length >= 3 && median(priceGaps) < 5, 'price: Jupiter = DexScreener', `median gap ${median(priceGaps).toFixed(1)}% on ${priceGaps.length} coins`);
const audits = await Promise.all(young.slice(0, 5).map(async (j) => ({ j, a: await rugcheckAdapter.fetchAudit(j.mint, j.dev) })));
const topGaps = audits.flatMap(({ j, a }) => (a.holders?.top10Pct != null && j.top10Pct !== null ? [Math.abs(a.holders.top10Pct - j.top10Pct)] : []));
check(topGaps.length >= 3 && median(topGaps) < 3, 'top-10 holders: RugCheck = Jupiter', `median gap ${median(topGaps).toFixed(1)} points on ${topGaps.length} coins`);
check(audits.filter(({ a }) => a.mint !== null && a.holders?.largestNonLpWalletPct != null).length >= 3, 'authorities, token traps and largest wallet are readable');
check(audits.some(({ a }) => a.lpStatus !== null), 'liquidity lock is readable');

console.log('Exit and history');
const q = young[0] ? await fetchSellQuote(young[0].mint, young[0].priceUsd, young[0].decimals, 100) : null;
check(q !== null, 'a sell route is quoted', q ? `$100 of ${young[0].symbol} costs ${q.priceImpactPct ?? '?'}% to sell` : '');
const pool = young.map((j) => peekDexscreenerToken(j.mint)?.pairAddress).find(Boolean);
const candles = pool ? await fetchDailyCandles(pool) : null;
check((candles?.length ?? 0) >= 1, 'daily price history arrives', `${candles?.length ?? 0} days`);

console.log(failed ? `\n✗ ${failed} live check(s) failed — a data source is down or has changed.` : '\n✓ Every live source works and they agree with each other.');
process.exit(failed ? 1 : 0);
