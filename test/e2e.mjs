/**
 * test/e2e.mjs — END-TO-END test of the real extension in Chromium.
 *
 *   npm run build && npm run test:e2e
 *
 * Loads dist/ as an unpacked extension, replaces `fetch` INSIDE the background
 * worker with realistic fake responses for every API (Jupiter, DexScreener,
 * GeckoTerminal, RugCheck, Helius), opens a token page and runs the
 * long-hold radar — so every layer (data clients → merge → scoring → shadow-DOM
 * UI → storage → alarms) runs exactly as on a real machine, offline.
 *
 * The fake market: one 30-day survivor (pool holds 30% of supply, LP burned
 * by pump.fun graduation, survived a 67% crash), one 2-day-old gem, one coin
 * traded only by bots, one that already ran, one fair launch and eight duds. Fails (exit 1) on any page/worker error or a wrong verdict.
 * Needs Playwright + Chromium (preinstalled in Claude Code cloud sessions).
 */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require(require('child_process').execSync('npm root -g').toString().trim() + '/playwright');
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
const EXT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'ck-e2e-'));
const errors = [];
const ctx = await chromium.launchPersistentContext(PROFILE, { headless: true, channel: 'chromium',
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
await ctx.route('https://gmgn.ai/**', (r) => {
  const u = r.request().url();
  if (/\/api\/|\/defi\//.test(u)) return r.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
  return r.fulfill({ contentType: 'text/html', body: '<html><body><h1>fake gmgn token page</h1></body></html>' });
});
// List pages as each site builds them: links to mints on gmgn and pump.fun, links to POOLS on DEXTools.
const COINS = { SURV: ['DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', '8sLbNZoA1cfnvMJLPfp98ZLAnFSYCFApfJKMbiXNLwxj'], GEM2: ['YoungGem2111111111111111111111111111111111', 'YoungGemPoo11111111111111111111111111111'] };
const listPage = (href) => `<html><body>${Object.entries(COINS).map(([s, c]) => `<div><a href="${href(c)}">${s}</a></div>`).join('')}</body></html>`;
await ctx.route('https://gmgn.ai/list-test*', (r) => r.fulfill({ contentType: 'text/html', body: listPage((c) => `/sol/token/${c[0]}`) }));
await ctx.route('https://pump.fun/**', (r) => r.fulfill({ contentType: 'text/html', body: listPage((c) => `/coin/${c[0]}`) }));
await ctx.route('https://www.dextools.io/**', (r) => r.fulfill({ contentType: 'text/html', body: listPage((c) => `/app/en/solana/pair-explorer/${c[1]}`) }));
const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker');
sw.on('console', (m) => { if (m.type() === 'error') errors.push('SW: ' + m.text()); });

// Real ed25519 public keys: the scanner tells people from pools by whether an
// address is on the curve, so made-up strings would be read as programs.
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const b58 = (buf) => { let n = BigInt('0x' + buf.toString('hex')), o = ''; while (n > 0n) { o = B58[Number(n % 58n)] + o; n /= 58n; } for (const b of buf) { if (b) break; o = '1' + o; } return o; };
const { generateKeyPairSync } = require('crypto');
const WALLETS = Array.from({ length: 24 }, () => b58(generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'der' }).subarray(-32)));

// ── Install a fake network INSIDE the extension's background worker ──────────
// Response shapes are copied from live captures (test/live-samples.json).
await sw.evaluate((WALLETS) => {
  const now = Date.now();
  const DAY = 86_400_000;
  const SOL = 'So11111111111111111111111111111111111111112';
  const M = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
  const P = '8sLbNZoA1cfnvMJLPfp98ZLAnFSYCFApfJKMbiXNLwxj';
  const S = 'SeedCoin111111111111111111111111111111111';
  const SP = 'SeedPoo1111111111111111111111111111111111';
  const W = 'WashCoin1111111111111111111111111111111111';
  const Y = 'YoungCoin111111111111111111111111111111111';
  const BIG = 'BigPastCoin1111111111111111111111111111111';
  const LOW = 'LowCapGem11111111111111111111111111111111';
  const NEWB = 'TooNewGem11111111111111111111111111111111';
  const G2 = 'YoungGem2111111111111111111111111111111111';
  const G2P = 'YoungGemPoo11111111111111111111111111111';
  const LOWP = 'LowCapGemPoo11111111111111111111111111111';
  const PDA = '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1'; // a real off-curve pool authority
  const VAULT = `Vau${'z'.repeat(37)}A`;
  const sc = (globalThis.__sc = { graduated: false, devPct: 0.4, rpcRefusesHolders: false, jupDown: false });
  const wallet = (i) => WALLETS[i];
  const tokAcct = (i) => `Tacc${'z'.repeat(36)}${'ABCDEFGHJKLMNPQRSTUVWXYZ'[i]}`;
  const walletPcts = [1.8, 1.5, 1.2, 1.0, 0.9, 0.8, 0.8, 0.7, 0.6, 0.6, 0.5, 0.5, 0.4, 0.4, 0.4, 0.3, 0.3, 0.3, 0.3];
  // 18 days: pumped 5×, crashed 67%, recovering with higher lows.
  const closes = [1,1.5,2.2,3,4,5,4.8,4,3,2.2,1.8,1.9,2.1,2.3,2.6,3.0,3.4,3.8].map((c) => c * 0.001);
  const candles = closes.map((c, i) => [Math.floor((now - (closes.length - 1 - i) * DAY) / 1000), i ? closes[i - 1] : c, c * 1.05, c * 0.95, c, 120000]).reverse();

  /* ── Jupiter ── */
  const stats = (vol, people, o = {}) => ({ priceChange: 3, holderChange: 5, liquidityChange: 1, volumeChange: 2, buyVolume: vol * 0.55, sellVolume: vol * 0.45,
    buyOrganicVolume: vol * 0.04, sellOrganicVolume: vol * 0.03, numBuys: 240, numSells: 150, numTraders: 300, numOrganicBuyers: people, numNetBuyers: 40, ...o });
  const jup = (id, symbol, o) => ({ id, name: symbol, symbol, decimals: 6, dev: wallet(21), circSupply: 1e9, totalSupply: 1e9,
    tokenProgram: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb', launchpad: 'pump.fun', holderCount: o.holders, mcap: o.mcap, fdv: o.mcap, usdPrice: o.mcap / 1e9,
    liquidity: o.liq, organicScore: o.score ?? 65, firstPool: { id: P, createdAt: new Date(now - o.days * DAY).toISOString() }, createdAt: new Date(now - o.days * DAY).toISOString(),
    ...(o.curve ? {} : { graduatedPool: P, graduatedAt: new Date(now - o.days * DAY).toISOString() }),
    ...(o.socials === false ? {} : { twitter: `https://x.com/${symbol.toLowerCase()}`, telegram: `https://t.me/${symbol.toLowerCase()}`, website: `https://${symbol.toLowerCase()}.example` }),
    audit: { mintAuthorityDisabled: true, freezeAuthorityDisabled: true, topHoldersPercentage: o.top10 ?? 16, ...(o.dev ? { devBalancePercentage: o.dev } : {}), devMints: o.launches ?? 1, devMigrations: 1 },
    stats5m: stats(o.vol / 200, 3), stats1h: stats(o.vol / 20, Math.ceil(o.people / 5), o.h1), stats6h: stats(o.vol / 4, Math.ceil(o.people / 2)), stats24h: stats(o.vol, o.people, { holderChange: 9, priceChange: 14 }) });
  const token = (id) => {
    if (id === SOL) return { id, symbol: 'SOL', usdPrice: 220 };
    if (id === M) return jup(M, 'SURV', { days: 18, mcap: 4_400_000, liq: 600_000, vol: 4_000_000, people: 120, holders: 18_200, score: 72, top10: 9.9 });
    if (id === W) return jup(W, 'WASH', { days: 10, mcap: 900_000, liq: 50_000, vol: 1_500_000, people: 1, holders: 900 });
    if (id === Y && sc.drained) {
      // The shape Jupiter really sends once a pool is pulled: no price, dust left.
      const { mcap: _m, fdv: _f, usdPrice: _p, ...rest } = jup(Y, 'YNG', { days: 0.1, mcap: 700_000, liq: 80_000, vol: 60_000, people: 60, holders: 900 });
      const gone = { ...rest, liquidity: 0.0000387 };
      for (const k of ['stats5m', 'stats1h', 'stats6h', 'stats24h']) gone[k] = { ...rest[k], priceChange: -100, liquidityChange: -100 };
      return gone;
    }
    if (id === Y) return jup(Y, 'YNG', { days: 0.1, mcap: 700_000, liq: 80_000, vol: 60_000, people: 60, holders: 900 });
    if (id === BIG) return jup(BIG, 'STONK', { days: 54, mcap: 166_900_000, liq: 9_000_000, vol: 3_000_000, people: 900, holders: 50_000 });
    if (id === G2) return jup(G2, 'GEM2', { days: 2, mcap: sc.g2 ?? 600_000, liq: 90_000, vol: 700_000, people: 70, holders: 1_400, dev: sc.g2dev ?? 4 });
    if (id === S) return sc.graduated
      ? jup(S, 'SEED', { days: 13 / 24, mcap: 250_000, liq: 60_000, vol: 300_000, people: 90, holders: 900, dev: sc.devPct })
      : jup(S, 'SEED', { days: 13 / 24, mcap: 45_000, liq: 12_000, vol: 90_000, people: 80, holders: 460, dev: sc.devPct, curve: true, h1: { holderChange: 40 } });
    if (id === LOW) return jup(LOW, 'LOWCAP', { days: 0.6, mcap: 26_000, liq: 9_500, vol: 40_000, people: 45, holders: 344, top10: 14 }); // 14h old: launched before the browser opened
    if (id === NEWB) return jup(NEWB, 'TOONEW', { days: 0.13, mcap: 26_000, liq: 9_500, vol: 40_000, people: 45, holders: 344, top10: 14 }); // the same coin at 3h
    const dud = /^DudCoin([2-9])/.exec(id ?? '');
    if (dud) return jup(id, `DUD${dud[1]}`, { days: 1 / 1440, mcap: 2_400, liq: 900, vol: 60, people: 0, holders: 3, curve: true, socials: false, launches: 200 });
    return null;
  };
  const RECENT = [S, ...[2, 3, 4, 5, 6, 7, 8, 9].map((n) => `DudCoin${n}${'1'.repeat(33)}`)];

  /* ── DexScreener ── */
  const pair = (mint, pool, sym, liq, mcap, vol, dexId, ageDays) => ({ chainId: 'solana', dexId, pairAddress: pool,
    baseToken: { address: mint, symbol: sym, name: sym }, priceUsd: String(mcap / 1e9), marketCap: mcap, fdv: mcap,
    liquidity: { usd: liq }, volume: { h24: vol }, priceChange: { m5: 0.1, h1: 1.2, h6: 3, h24: 5 },
    txns: { h1: { buys: 120, sells: 90 } }, pairCreatedAt: now - ageDays * DAY });
  const pairs = () => ({ [M]: pair(M, P, 'SURV', 600000, 4400000, 4000000, 'pumpswap', 18), [G2]: pair(G2, G2P, 'GEM2', 90000, sc.g2 ?? 600000, 700000, 'pumpswap', 2), [LOW]: pair(LOW, LOWP, 'LOWCAP', 9500, 26000, 40000, 'pumpswap', 0.6),
    ...(sc.graduated ? { [S]: pair(S, SP, 'SEED', 60000, 250000, 300000, 'pumpswap', 0.55) } : {}) });

  /* ── RPC (only reached with a Helius key) ── */
  const MINT_ACCT = { owner: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', data: { parsed: { type: 'mint', info: { mintAuthority: null, freezeAuthority: null, decimals: 6, supply: '1000000000000000' } } } };
  const REFUSED = Symbol('refused');
  const rpc = (method, params) => {
    const a0 = Array.isArray(params) ? params[0] : null;
    if (method === 'getAccountInfo') return { value: MINT_ACCT };
    if (method === 'getTokenLargestAccounts') return sc.rpcRefusesHolders ? REFUSED
      : { value: [{ address: VAULT, uiAmountString: '300000000' }, ...walletPcts.map((p, i) => ({ address: tokAcct(i), uiAmountString: String(p * 1e7) }))] };
    if (method === 'getMultipleAccounts') {
      const ownerOf = (acc) => (acc === VAULT ? PDA : wallet('ABCDEFGHJKLMNPQRSTUVWXYZ'.indexOf(acc.slice(-1))));
      if (params[1]?.encoding === 'jsonParsed') return { value: a0.map((acc) => (/^(Tacc|Vau)/.test(acc) ? { data: { parsed: { type: 'account', info: { owner: ownerOf(acc) } } } } : MINT_ACCT)) };
      return { value: a0.map((o) => ({ owner: o === PDA ? 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA' : '11111111111111111111111111111111', lamports: 1 })) };
    }
    return null;
  };

  const route = (url, init) => {
    const u = new URL(url);
    if (u.host.endsWith('jup.ag')) {
      if (u.host === 'lite-api.jup.ag' && sc.jupDown) return [503, {}]; // retired host → the other one must take over
      if (u.pathname === '/tokens/v2/recent') return [200, RECENT.map(token)];
      if (u.pathname === '/tokens/v2/search') return [200, (u.searchParams.get('query') ?? '').split(',').map(token).filter(Boolean)];
      if (/^\/tokens\/v2\/(toptrending|toporganicscore|toptraded)\/(5m|1h|6h|24h)$/.test(u.pathname)) return [200, [M, W, Y, BIG, G2, LOW, NEWB].map(token)];
      if (u.pathname === '/swap/v1/quote' && u.searchParams.get('inputMint') === S) return [400, { error: 'No routes found', errorCode: 'NO_ROUTES_FOUND' }];
      if (u.pathname === '/swap/v1/quote') return [200, { outAmount: '999000', priceImpactPct: '0.0031', routePlan: [{ swapInfo: {} }] }];
      return [404, {}];
    }
    if (u.host === 'mainnet.helius-rpc.com') {
      const b = JSON.parse(init.body);
      const result = rpc(b.method, b.params);
      return result === REFUSED ? [429, { error: 'Too many requests for a specific RPC call' }] : [200, { jsonrpc: '2.0', id: b.id, result }];
    }
    if (u.host === 'api.dexscreener.com') {
      if (u.pathname.startsWith('/tokens/v1/solana/')) return [200, u.pathname.split('/').pop().split(',').map((m) => pairs()[m]).filter(Boolean)];
      if (u.pathname.startsWith('/latest/dex/tokens/')) {
        const ps = decodeURIComponent(u.pathname.split('/').pop()).split(',').map((m) => pairs()[m]).filter(Boolean);
        return [200, { schemaVersion: '1.0.0', pairs: ps.length ? ps : null }];
      }
      if (u.pathname.startsWith('/latest/dex/pairs/solana/')) {
        const pools = u.pathname.split('/').pop().split(',');
        return [200, { pairs: Object.values(pairs()).filter((p) => pools.includes(p.pairAddress)) }];
      }
      return [200, u.pathname.startsWith('/token-') ? [] : { pairs: null }];
    }
    // Hourly history: SURV its 18 days; the young ones a high 30% above today's price.
    if (u.host === 'api.geckoterminal.com' && u.pathname.endsWith('/ohlcv/hour')) {
      const p = u.pathname.includes(P) ? null : Object.values(pairs()).find((x) => u.pathname.includes(x.pairAddress));
      const px = p ? Number(p.priceUsd) : 0;
      return [200, { data: { attributes: { ohlcv_list: p ? [[Math.floor(now / 1000) - 3600, px * 1.3, px * 1.3, px, px, 900], [Math.floor(now / 1000) - 7200, px * 0.8, px * 1.3, px * 0.8, px * 1.3, 900]] : candles } } }];
    }
    if (u.host === 'api.geckoterminal.com') return u.pathname.includes(P) && u.pathname.endsWith('/ohlcv/day') ? [200, { data: { attributes: { ohlcv_list: candles } } }] : [404, {}];
    if (u.host === 'api.rugcheck.xyz') {
      const onSeed = u.pathname.includes(S);
      return [200, {
        tokenProgram: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb', token_extensions: { nonTransferable: false, transferFeeConfig: null, permanentDelegate: null, transferHook: null, pausableConfig: null },
        token: { mintAuthority: null, freezeAuthority: null, supply: 1e15, decimals: 6 },
        tokenMeta: { mutable: false }, rugged: false, totalHolders: 44_000, creator: wallet(21), risks: [],
        knownAccounts: { [PDA]: { name: 'Pump Fun AMM', type: 'AMM' } },
        // On the curve RugCheck reports 0% LP locked (there's no pool yet) — the scanner must ignore that.
        markets: [{ pubkey: P, liquidityA: VAULT, liquidityB: 'x', liquidityAAccount: { owner: PDA }, liquidityBAccount: { owner: PDA }, lp: { lpLockedPct: onSeed && !sc.graduated ? 0 : 100, lpLockedUSD: 600000 } }],
        topHolders: [{ address: VAULT, owner: PDA, pct: 30, insider: false },
          ...(onSeed && sc.devPct ? [{ address: tokAcct(21), owner: wallet(21), pct: sc.devPct, insider: false }] : []),
          ...walletPcts.map((pct, i) => ({ address: tokAcct(i), owner: wallet(i), pct, insider: i === 3 }))],
      }];
    }
    return [404, {}];
  };
  globalThis.__hits = [];
  globalThis.fetch = async (url, init = {}) => {
    const [status, body] = route(String(url), init);
    globalThis.__hits.push(`${status} ${new URL(String(url)).host}${new URL(String(url)).pathname.slice(0, String(url).includes("/tokens/v1/") ? 2000 : 50)}${init.body ? ' ' + JSON.parse(init.body).method : ''}`);
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  };
  return 'fake network installed';
}, WALLETS).then(console.log);

// ── 1. Open the token page: full scan → card → long-hold check ────────────────
const M = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push('PAGE: ' + e.message));
await page.goto(`https://gmgn.ai/sol/token/${M}`);
const cdp = await ctx.newCDPSession(page);
const shadowText = async () => {
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  const out = [];
  const walk = (n, sh) => { const inS = sh || !!n.shadowRootType; if (inS && n.nodeType === 3 && n.nodeValue.trim() && !/[{}]/.test(n.nodeValue)) out.push(n.nodeValue.trim()); (n.children ?? []).forEach((c) => walk(c, inS)); (n.shadowRoots ?? []).forEach((c) => walk(c, true)); };
  walk(root, false); return out.join(' | ');
};
let txt = '';
for (let i = 0; i < 60; i++) { await page.waitForTimeout(1000); txt = await shadowText(); if (/Staying Power ·/.test(txt)) break; }
console.log('\n=== TOKEN CARD (shadow DOM text) ===\n' + txt.slice(0, 1500));

// ── 2. Radar sweep, driven exactly like the ↻ button ─────────────────────────
const extId = sw.url().split('/')[2];
const pop = await ctx.newPage();
pop.on('pageerror', (e) => errors.push('POPUP: ' + e.message));
await pop.goto(`chrome-extension://${extId}/dashboard/dashboard.html`);
await pop.evaluate(() => chrome.runtime.sendMessage({ type: 'RUN_RADAR' }));
let radar;
for (let i = 0; i < 90; i++) {
  await pop.waitForTimeout(1000);
  radar = await pop.evaluate(() => chrome.runtime.sendMessage({ type: 'GET_RADAR' }));
  if (radar.ok && !radar.sweeping && radar.rows.length) break;
}
console.log(`\n=== RADAR (${radar.watching} watched) ===`);
for (const r of radar.rows) console.log(`  ${r.kind.padEnd(5)} ${String(r.score ?? 'Q' + r.rank).padStart(4)} ${String(r.verdict ?? '—').padEnd(10)} ${r.passed ? 'PASS' : 'fail'} ${r.symbol}  ${r.ageDays?.toFixed(1)}d  mcap ${r.marketCapUsd}  — ${r.headline}`);
const lh = await pop.evaluate((m) => chrome.runtime.sendMessage({ type: 'GET_LONGHOLD', address: m }), M);
if (lh.ok) { console.log(`\n=== LONG-HOLD DETAIL: ${lh.result.tier} ${lh.result.score}% coreVerified=${lh.result.coreVerified}`);
  for (const p of lh.result.pillars) console.log(`  ${p.label.padEnd(18)} ${p.score}/${p.max} ${p.unknown.length ? '(unverified: ' + p.unknown.join(', ') + ')' : ''}`); }
const an = await pop.evaluate((m) => chrome.runtime.sendMessage({ type: 'ANALYZE_TOKEN', address: m }), M);
console.log('\n=== FULL SCAN FACTS ===');
console.log('  lpStatus:', an.analysis.market.lpStatus, '| largest wallet %:', an.analysis.holders.largestNonLpWalletPct?.toFixed(2), '| top10 %:', an.analysis.holders.top10Pct?.toFixed(2), '| dev %:', an.analysis.holders.devHoldsPct);
console.log('  sellSimulation:', JSON.stringify(an.analysis.market.sellSimulation), '| liquidity:', an.analysis.market.liquidityEur, '| risk reasons:', an.risk.reasons.map((r) => r.text).join(' / ') || 'none');
// ── 3. 🌱 Seed lifecycle: spotted at launch → graduates 5× → dev dumps ────────
const S = 'SeedCoin111111111111111111111111111111111';
const gems = () => pop.evaluate(() => chrome.runtime.sendMessage({ type: 'GET_GEMS' }));
const seedOf = (r) => (r.ok ? r.gems.find((g) => g.address === S) : undefined);
const forceTick = () =>
  sw.evaluate(async () => {
    const d = await chrome.storage.local.get('ck:gems');
    for (const g of d['ck:gems'].gems) g.nextCheckAt = 0;
    await chrome.storage.local.set(d);
    chrome.alarms.create('ck-gems', { when: Date.now() + 50 });
  });
const feedRes = await pop.evaluate(() => chrome.runtime.sendMessage({ type: 'GET_LIVE_FEED' })); // the sweep feeds the spotter
const seedRow = feedRes.ok ? feedRes.feed.find((r) => r.symbol === 'SEED') : undefined;
console.log('\n=== LIVE FEED ROW ===', seedRow ? `SEED unverified=${seedRow.unverified} 🌱 ${seedRow.early?.score}% ${seedRow.early?.verdict} — ${seedRow.early?.headline}` : 'missing');
let seed;
for (let i = 0; i < 90 && !seed; i++) { await pop.waitForTimeout(1000); seed = seedOf(await gems()); }
console.log('\n=== 🌱 SEED SPOTTED ===', seed ? `${seed.symbol} stage=${seed.stage} verdict=${seed.verdict} conviction=${seed.score}% spotted at $${seed.spottedMcap}` : 'NOT SPOTTED');
const early = await pop.evaluate((m) => chrome.runtime.sendMessage({ type: 'GET_LONGHOLD', address: m }), S);
if (early.ok) for (const p of early.early.pillars) console.log(`  ${p.label.padEnd(18)} ${p.score}/${p.max}`);
const seedScan = await pop.evaluate((m) => chrome.runtime.sendMessage({ type: 'ANALYZE_TOKEN', address: m }), S);
console.log('  on-curve LP status:', seedScan.analysis.market.lpStatus, '| top10:', seedScan.analysis.holders.top10Pct?.toFixed(1), '| dev:', seedScan.analysis.holders.devHoldsPct);

await sw.evaluate(() => { globalThis.__sc.graduated = true; });
await forceTick();
let grown;
for (let i = 0; i < 90; i++) { await pop.waitForTimeout(1000); grown = seedOf(await gems()); if (grown?.lastMcap === 250000) break; }
console.log('\n=== 🎓 AFTER GRADUATION ===', grown ? `${(grown.lastMcap / grown.spottedMcap).toFixed(1)}× · fired: ${grown.fired.join(', ')}` : '—');

await sw.evaluate(() => { globalThis.__sc.devPct = 12; });
await forceTick();
let dropped;
for (let i = 0; i < 90; i++) { await pop.waitForTimeout(1000); dropped = seedOf(await gems()); if (dropped?.status === 'DROPPED') break; }
console.log('=== ✂ AFTER DEV BUYS/HOLDS 12% ===', dropped ? `${dropped.status} — ${dropped.dropReason}` : '—');
// Headless Chrome has no notification centre (getAll() is always empty), so the
// alert trail is verified through the events the tracker records instead.
console.log('=== TRACKER EVENTS ===\n' + (dropped?.events ?? []).map((e) => `  [${e.tone}] ${e.text}`).join('\n'));

// Panel shows the tracker section (re-open home on the gmgn page).
await page.goto('https://gmgn.ai/trend');
let homeTxt = '';
for (let i = 0; i < 20; i++) { await page.waitForTimeout(1000); homeTxt = await shadowText(); if (/SEED|DROPPED/.test(homeTxt) && /Gem tracker/.test(homeTxt)) break; }
console.log('panel gem tracker row:', (homeTxt.match(/Gem tracker[^|]*\|[\s\S]{0,400}/) ?? ['(missing)'])[0].replace(/\s*\|\s*/g, ' | ').slice(0, 400));

// ── 4. Second sources: Helius key added, then refused; main Jupiter host retired ──
const scan = () => pop.evaluate((m) => chrome.runtime.sendMessage({ type: 'ANALYZE_TOKEN', address: m, force: true }), M);
const holdersOf = (x) => `largest ${x.analysis.holders?.largestNonLpWalletPct?.toFixed(2)}% · top10 ${x.analysis.holders?.top10Pct?.toFixed(2)}% · ${x.analysis.holders?.holderCount} holders`;
const healthOf = async () => { const h = await pop.evaluate(() => chrome.runtime.sendMessage({ type: 'GET_HEALTH' })); return h.ok ? h.sources : []; };
const health0 = await healthOf();
const feedAgain = await pop.evaluate(() => chrome.runtime.sendMessage({ type: 'GET_LIVE_FEED' }));
await pop.evaluate(() => chrome.runtime.sendMessage({ type: 'SET_SETTINGS', heliusKey: 'test-key-not-real-0000' }));
const viaRpc = await scan();
await sw.evaluate(() => { globalThis.__sc.rpcRefusesHolders = true; });
const viaBackup = await scan();
await pop.evaluate(() => chrome.runtime.sendMessage({ type: 'SET_SETTINGS', heliusKey: '' }));
await sw.evaluate(() => { globalThis.__sc.jupDown = true; });
const viaOtherJup = await scan();
const health = await healthOf();
console.log('\n=== SECOND SOURCES ===');
console.log('  no key        :', holdersOf(an)); console.log('  Helius        :', holdersOf(viaRpc)); console.log('  Helius refuses:', holdersOf(viaBackup)); console.log('  Jupiter host 1 down:', holdersOf(viaOtherJup));
console.log('  health:', health.map((r) => `${r.label}=${r.status}`).join(' | '));
await sw.evaluate(() => { globalThis.__sc.jupDown = false; });

// ── 5. Top Picks + risk plan ─────────────────────────────────────────────────
const picks = await pop.evaluate(() => chrome.runtime.sendMessage({ type: 'GET_PICKS' }));
console.log('\n=== 🏆 TOP PICKS ===');
if (picks.ok) for (const p of picks.picks) console.log(`  T${p.tier} ${String(p.score).padStart(3)}% ${p.verdict.padEnd(10)} ${p.symbol} (${p.source}${p.deepChecked ? ', checked' : ''})`);
await pop.evaluate(() => chrome.runtime.sendMessage({ type: 'SET_SETTINGS', bankrollUsd: 1000, riskPct: 2 }));
await page.goto(`https://gmgn.ai/sol/token/${M}`);
let cardTxt = '';
for (let i = 0; i < 40; i++) { await page.waitForTimeout(1000); cardTxt = await shadowText(); if (/Max size: \$/.test(cardTxt)) break; }
console.log('card risk plan:', (cardTxt.match(/Max size:[^|]*(\|[^|]*){0,3}/) ?? ['(missing)'])[0].replace(/\s*\|\s*/g, ' | ').slice(0, 260));

// ── 6. Score chips next to coins on all three sites, cheaply ─────────────────
const chips = {};
for (const [site, url] of [['gmgn.ai', 'https://gmgn.ai/list-test'], ['pump.fun', 'https://pump.fun/board'], ['dextools.io', 'https://www.dextools.io/app/en/solana/live-new-pairs']]) {
  const t = await ctx.newPage();
  t.on('pageerror', (e) => errors.push(`${site}: ${e.message}`));
  const before = await sw.evaluate(() => globalThis.__hits.filter((h) => h.includes('rugcheck')).length);
  await t.goto(url);
  for (let i = 0; i < 24; i++) { await t.waitForTimeout(500); chips[site] = await t.evaluate(() => [...document.querySelectorAll('[data-ck-badge]')].map((b) => b.textContent.trim())); if (chips[site].filter((c) => /\d/.test(c)).length >= 2) break; }
  chips[site + ' full scans'] = (await sw.evaluate(() => globalThis.__hits.filter((h) => h.includes('rugcheck')).length)) - before;
  await t.close();
}
console.log('\n=== CHIPS ON EACH SITE ===', JSON.stringify(chips));
// Click a coin while its light scan is still loading → must get the FULL check.
const YNG = 'YoungCoin111111111111111111111111111111111';
const [, clicked] = await pop.evaluate((m) => Promise.all([
  chrome.runtime.sendMessage({ type: 'ANALYZE_TOKEN', address: m, lite: true }),
  chrome.runtime.sendMessage({ type: 'ANALYZE_TOKEN', address: m }),
]), YNG);

// A coin the user holds gets its liquidity pulled → the alert must fire.
await pop.evaluate((m) => chrome.runtime.sendMessage({ type: 'WATCH_TOKEN', address: m, symbol: 'YNG' }), YNG);
await sw.evaluate(() => { globalThis.__sc.drained = true; chrome.alarms.create('ck-watch', { when: Date.now() + 50 }); });
let held;
for (let i = 0; i < 30; i++) {
  await pop.waitForTimeout(1000);
  held = (await pop.evaluate(() => chrome.storage.local.get(null)).then((d) => JSON.stringify(Object.entries(d).find(([k]) => /watch/i.test(k))?.[1] ?? '')));
  if (/"dead"/.test(held)) break;
}
console.log('=== HELD COIN DRAINED ===', (held.match(/"alerted":\[[^\]]*\]/) ?? ['no alert'])[0]);
await sw.evaluate(() => { globalThis.__sc.drained = false; });

// ── 7. ⚡ Live board: price every second, own entry, dev sells → exit alert ─────
// The explanation of a tab stays folded until its ⓘ is clicked.
const infoState = async (press) => {
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  let box = null;
  let btn = null;
  const walk = (n, inPane) => {
    const a = n.attributes ?? [];
    const cls = a[a.indexOf('class') + 1] ?? '';
    const pane = inPane || (a.includes('data-pane') && a[a.indexOf('data-pane') + 1] === 'live');
    if (pane && a.includes('class') && /grade-legend/.test(cls)) box ??= n.nodeId;
    if (pane && a.includes('class') && cls === 'info-btn') btn ??= n.nodeId;
    [...(n.children ?? []), ...(n.shadowRoots ?? [])].forEach((c) => walk(c, pane));
  };
  walk(root, false);
  const rect = async (id) => (await cdp.send('DOM.getBoxModel', { nodeId: id }).catch(() => null))?.model.content ?? null;
  if (press) {
    const q = btn && (await rect(btn));
    if (!q) return 'no button';
    await page.mouse.click((q[0] + q[4]) / 2, (q[1] + q[5]) / 2);
    await page.waitForTimeout(300);
  }
  return box && (await rect(box)) ? 'open' : 'folded';
};
const clickTab = async (name) => {
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  let id = null;
  const walk = (n) => {
    const a = n.attributes ?? [];
    for (let i = 0; i < a.length; i += 2) if (a[i] === 'data-tab' && a[i + 1] === name) id = n.nodeId;
    (n.children ?? []).forEach(walk);
    (n.shadowRoots ?? []).forEach(walk);
  };
  walk(root);
  if (id === null) return false;
  const { model } = await cdp.send('DOM.getBoxModel', { nodeId: id });
  const q = model.content;
  await page.mouse.click((q[0] + q[4]) / 2, (q[1] + q[5]) / 2);
  await page.waitForTimeout(700);
  return true;
};
const G2 = 'YoungGem2111111111111111111111111111111111';
await page.bringToFront();
await page.goto('https://gmgn.ai/trend');
await page.waitForTimeout(2500);
await pop.evaluate((a) => chrome.runtime.sendMessage({ type: 'SET_POSITION', address: a, symbol: 'GEM2', entryMcap: 400_000, amountUsd: 100 }), G2);
await clickTab('live');
const info = [await infoState(false), await infoState(true), await infoState(true)];
await clickTab('holds');
const board = async (re, tries = 20) => { let t = ''; for (let i = 0; i < tries; i++) { t = await shadowText(); if (re.test(t)) break; await page.waitForTimeout(500); } return t; };
const live0 = await board(/600\.0k[\s\S]*Bought at/);
const dexBefore = await sw.evaluate(() => globalThis.__hits.filter((h) => h.includes('/tokens/v1/')).length);
await sw.evaluate(() => { globalThis.__sc.g2 = 713_000; });
const t0 = Date.now();
const live1 = await board(/713\.0k/);
const lag = Date.now() - t0;
await page.waitForTimeout(3000);
const priceAsks = await sw.evaluate((n) => globalThis.__hits.filter((h) => h.includes('/tokens/v1/')).slice(n), dexBefore);
const boardSecs = (Date.now() - t0) / 1000;
const isBoard = (h) => h.includes(G2); // the live board's request; the other is for coins the tracker dropped
const dexRate = priceAsks.filter(isBoard).length / boardSecs;
const droppedAsks = priceAsks.filter((h) => !isBoard(h)).length;
if (process.env.CK_SHOTS) { fs.mkdirSync(process.env.CK_SHOTS, { recursive: true }); await page.setViewportSize({ width: 1100, height: 900 }); await page.screenshot({ path: path.join(process.env.CK_SHOTS, '0-live.png') }); }
await sw.evaluate(() => { globalThis.__sc.g2 = 820_000; });
const live2 = await board(/PROFIT TARGET/);
await sw.evaluate(() => { globalThis.__sc.g2dev = 0.5; });
const live3 = await board(/ago \| 🟠 HEADS UP \| GEM2[^|]*\|[^|]*dev is selling/, 50);
if (process.env.CK_SHOTS) await page.screenshot({ path: path.join(process.env.CK_SHOTS, '0-live-exit.png') });
await clickTab('picks');
await page.waitForTimeout(1500);
const idle0 = await sw.evaluate(() => globalThis.__hits.filter((h) => h.includes('/tokens/v1/')).length);
await page.waitForTimeout(3000);
const idle1 = await sw.evaluate(() => globalThis.__hits.filter((h) => h.includes('/tokens/v1/')).length);
// Panel closed, coin held, price collapses: how long until the alert?
await sw.evaluate(() => { globalThis.__notes = []; const real = chrome.notifications.create.bind(chrome.notifications); chrome.notifications.create = (id, o, cb) => { globalThis.__notes.push(id); return real(id, o, cb); }; });
await page.goto('about:blank'); // no panel anywhere: only the worker is left
const tCrash = Date.now();
await sw.evaluate(() => { globalThis.__sc.g2 = 500_000; });
let crash = null;
for (let i = 0; i < 60 && !crash; i++) {
  await pop.waitForTimeout(250);
  crash = await pop.evaluate(() => chrome.storage.local.get('ck:alert-log').then((d) => (d['ck:alert-log'] ?? []).find((x) => x.rule === 'crash') ?? null));
}
const crashLag = Date.now() - tCrash;
await pop.waitForTimeout(400); // the log is written first, the pop-up right after
const crashNote = await sw.evaluate(() => globalThis.__notes);
const alarmOn = await sw.evaluate(() => chrome.offscreen.hasDocument());
await pop.evaluate(() => chrome.runtime.sendMessage({ type: 'ALARM', do: 'off' }));
const alarmOff = await sw.evaluate(() => chrome.offscreen.hasDocument());
const sold = await pop.evaluate((a) => chrome.runtime.sendMessage({ type: 'CLOSE_POSITION', address: a }), G2);
await pop.waitForTimeout(2500);
const after0 = await sw.evaluate(() => globalThis.__hits.filter((h) => h.includes('/tokens/v1/')).length);
await pop.waitForTimeout(5000);
const afterSold = (await sw.evaluate(() => globalThis.__hits.filter((h) => h.includes('/tokens/v1/')).length)) - after0;
console.log('\n=== 💥 CRASH, PANEL CLOSED ===', `alert after ${crashLag}ms: ${crash?.title}`, crashNote, `alarm ${alarmOn} → ${alarmOff}`, `· ${afterSold} checks in 5 s once sold`);
console.log('\n=== ⚡ LIVE BOARD ===', `price change shown after ${lag}ms · ${dexRate.toFixed(2)} price checks a second (+${droppedAsks} for dropped coins in ${boardSecs.toFixed(0)} s) · ${idle1 - idle0} while on another tab`);
console.log('  ' + (live3.match(/Your coins, live[\s\S]{0,900}/) ?? ['(missing)'])[0].replace(/\s*\|\s*/g, ' | '));

// ── 9. Every coin on every tab shows its current price ───────────────────────
await page.goto('https://gmgn.ai/trend');
await page.waitForTimeout(3000);
const priceTags = async () => {
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  const out = [];
  const text = (n) => (n.nodeValue ?? '') + (n.children ?? []).map(text).join('');
  const walk = (n) => { const at = n.attributes ?? []; for (let i = 0; i < at.length; i += 2) if (at[i] === 'data-price' || (at[i] === 'class' && at[i + 1] === 'lv-price')) out.push(text(n)); (n.children ?? []).forEach(walk); (n.shadowRoots ?? []).forEach(walk); };
  walk(root);
  return out;
};
const priceReport = {};
for (const t of ['picks', 'live', 'radar', 'holds']) { await clickTab(t); await page.waitForTimeout(2600); priceReport[t] = await priceTags(); }
// The copy button on a live row really puts the coin's address on the clipboard.
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://gmgn.ai' });
const copyHit = await (async () => {
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  let id = null;
  const walk = (n) => { const at = n.attributes ?? []; for (let i = 0; i < at.length; i += 2) if (id === null && at[i] === 'class' && at[i + 1] === 'lv-copy') id = n.nodeId; (n.children ?? []).forEach(walk); (n.shadowRoots ?? []).forEach(walk); };
  walk(root);
  if (id === null) return null;
  await cdp.send('DOM.scrollIntoViewIfNeeded', { nodeId: id });
  const q = (await cdp.send('DOM.getBoxModel', { nodeId: id })).model.content;
  await page.mouse.click((q[0] + q[4]) / 2, (q[1] + q[5]) / 2);
  await page.waitForTimeout(300);
  return page.evaluate(() => navigator.clipboard.readText());
})();
console.log('\n=== ⧉ COPY ===', copyHit);
await clickTab('picks');
await sw.evaluate(() => { globalThis.__sc.g2 = 630_000; });
const tMove = Date.now();
let moved = false;
while (!moved && Date.now() - tMove < 8000) { moved = (await priceTags()).includes('$0.0006300'); if (!moved) await page.waitForTimeout(150); }
const moveLag = Date.now() - tMove;
const shownPrices = Object.values(priceReport).at(-1);
console.log('\n=== 💲 PRICES ===', shownPrices.length, 'shown, e.g.', [...new Set(shownPrices)].slice(0, 6), `· a change in Picks shown after ${moveLag}ms`);
const pricesOk = shownPrices.length > 0 && shownPrices.every((x) => /^\$[\d.()]+$/.test(x));

// Optional screenshots of the real panel: CK_SHOTS=<dir> npm run test:e2e
if (process.env.CK_SHOTS) {
  const dir = process.env.CK_SHOTS;
  fs.mkdirSync(dir, { recursive: true });
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto(`https://gmgn.ai/sol/token/${M}`);
  await page.waitForTimeout(4000);
  await page.screenshot({ path: path.join(dir, '1-card.png') });
  await page.goto('https://gmgn.ai/trend');
  await page.waitForTimeout(5000);
  await page.screenshot({ path: path.join(dir, '2-picks.png') });
  for (const [i, t] of [['3', 'live'], ['4', 'radar'], ['5', 'holds'], ['6', 'scan']]) {
    if (await clickTab(t)) await page.screenshot({ path: path.join(dir, `${i}-${t}.png`) });
  }
  await pop.goto(`chrome-extension://${extId}/popup/popup.html`);
  await pop.setViewportSize({ width: 380, height: 900 });
  await pop.waitForTimeout(1200);
  await pop.screenshot({ path: path.join(dir, '7-popup.png'), fullPage: true });
  await pop.goto(`chrome-extension://${extId}/dashboard/dashboard.html`);
  await pop.setViewportSize({ width: 1100, height: 900 });
  await pop.waitForTimeout(1200);
  await pop.screenshot({ path: path.join(dir, '8-dashboard.png'), fullPage: true });
}

const hits = await sw.evaluate(() => globalThis.__hits);
const tally = {}; for (const h of hits) { const k = h.split(' ').slice(0, 2).join(' ').replace(/\/[1-9A-HJ-NP-Za-km-z]{32,44}.*/, '/…'); tally[k] = (tally[k] ?? 0) + 1; }
console.log('\n=== NETWORK CALLS (' + hits.length + ') ===');
for (const [k, v] of Object.entries(tally).sort()) console.log(`  ${String(v).padStart(3)}× ${k}`);
console.log('\nERRORS (' + errors.length + '):'); for (const e of errors) console.log(' -', e.slice(0, 300));
await ctx.close();
fs.rmSync(PROFILE, { recursive: true, force: true });

const fails = [];
const check = (ok, what) => { if (!ok) fails.push(what); };
check(errors.length === 0, 'no page/worker errors');
check(/LONG-HOLD CANDIDATE/.test(txt) && /Staying Power ·/.test(txt), 'card shows the long-hold verdict');
check(an.analysis.market.lpStatus === 'burned', 'graduated pump.fun coin → LP burned');
check(Math.abs(an.analysis.holders.largestNonLpWalletPct - 1.8) < 0.01, 'the pool vault (30%) is NOT counted as a whale');
check(an.analysis.market.sellSimulation?.ok === true, 'Jupiter sell quote fills the sell check');
check(/"dead"/.test(held), 'a held coin whose liquidity is pulled fires the rug alert');
check(clicked.ok && clicked.analysis.holders?.largestNonLpWalletPct != null, 'clicking a coin mid-scan still gives the full check');
for (const site of ['gmgn.ai', 'pump.fun', 'dextools.io']) {
  check(chips[site].every((c) => /👑 (9\d|100)%|🌱 [5-9]\d%/.test(c)), `${site}: unchecked coins show their launch score, not a capped grade`);
  check(chips[site].filter((c) => /\d/.test(c)).length === 2, `${site}: both listed coins get a score chip`);
  check(chips[site + ' full scans'] === 0, `${site}: chips are cheap (no full scan per coin)`);
}
check(/Bought at \| ?|Bought at/.test(live0) && /\+50\.0%/.test(live0) && /\$100 →/.test(live0), 'live board shows your own profit from the entry you typed');
check(/713\.0k/.test(live1) && lag > 5 && lag < 4000, 'a price change reaches the board within seconds');
check(dexRate > 0.7 && dexRate < 1.4, `prices are checked about once a second (${dexRate.toFixed(2)}/s)`);
check(droppedAsks <= Math.ceil(boardSecs / 10) + 1, `dropped coins are asked about at most every 10 seconds (${droppedAsks} in ${boardSecs.toFixed(0)} s)`);
check(/PROFIT TARGET/.test(live2) && /Selling 49% would return/.test(live2), 'doubling your money shows the profit target');
check(/HEADS UP/.test(live3) && /The dev is selling: down from 4\.0% to 0\.5%/.test(live3), 'the dev selling is reported, ahead of the profit target');
check(idle1 > idle0, 'a coin you hold stays watched with the board closed');
check(afterSold === 0, `…and the watching stops once it is sold (${afterSold})`);
check(crash && crashLag < 8000, `a crash is told within seconds with the board closed (${crashLag}ms)`);
check(crashNote.some((x) => x.includes(`${G2}-crash`)), 'the crash pops up as a desktop alert');
check(alarmOn && !alarmOff, `a crash in a coin you hold sounds the alarm, and turning it off stops it (${alarmOn}, ${alarmOff})`);
check(sold.ok && sold.view.closed[0]?.symbol === 'GEM2' && sold.view.closed[0].exitMcap === 500_000, 'a finished position is kept with its result');
const syms = radar.ok ? radar.rows.map((r) => r.symbol) : [];
check(!syms.includes('STONK'), 'radar EXCLUDES the 54-day, $167M coin that already ran (the screenshot complaint)');
check(!syms.includes('WASH'), 'radar screens out the bot-traded coin');
check(syms.includes('LOWCAP'), 'radar covers half-day-old low caps too');
check(!syms.includes('TOONEW'), 'and leaves younger ones to the Launches tab');
check(syms.includes('GEM2'), 'radar FINDS the 2-day-old $600k coin from the traction lists');
check(radar.ok && radar.rows.find((r) => r.symbol === 'GEM2')?.passed === true, 'the young socialised coin passes its deep check');
check(radar.ok && radar.watching >= 2, 'captured coins persist in the watch list (no lost writes)');
check(radar.ok && radar.rows.find((r) => r.symbol === 'SURV')?.passed === true, 'survivor passes the deep check');
check(radar.ok && radar.rows[0].kind === 'deep' && radar.rows[0].passed, 'best first: a deep-passed coin is at the top');
check(lh.ok && lh.result.tier === 'CANDIDATE', 'survivor is a long-hold CANDIDATE');
check(seed && seed.stage === 'SEED' && seed.spottedMcap === 45000, 'fresh $45k launch is auto-spotted as a SEED from the live feed');
check(seed && seed.verdict === 'STRONG', 'seed has STRONG early signals');
check(seedScan.analysis.market.lpStatus === 'unknown', "on-curve coin isn't branded 'liquidity can be pulled' by RugCheck's 0%");
check(grown && grown.fired.includes('graduated') && grown.fired.includes('x5'), 'graduation + 5× milestones fire');
check(dropped && dropped.status === 'DROPPED' && /Dev holds/.test(dropped.dropReason ?? ''), 'dev bag → thesis broken → dropped');
check(/Gem tracker/.test(homeTxt), 'panel shows the gem tracker');
check(/Early picks right now/.test(homeTxt) && /Picks/.test(homeTxt) && /Launches/.test(homeTxt), 'panel has the tabbed layout with Top Picks');
check(/Data/.test(homeTxt) && /Holders/.test(homeTxt), 'panel shows the data-health strip');
for (const [x, how] of [[viaRpc, 'with a Helius key'], [viaBackup, 'when Helius refuses holder lookups'], [viaOtherJup, 'when the main Jupiter host is down']]) {
  check(Math.abs((x.analysis.holders?.largestNonLpWalletPct ?? 0) - 1.8) < 0.01 && x.analysis.holders?.holderCount === 18200, `same holder facts ${how} (pool excluded, current holders)`);
}
check(an.analysis.mint?.mintAuthorityActive === false && an.analysis.mint?.transferFeeBps === 0 && an.analysis.mint?.metadataMutable === false, 'authorities and token traps are checked without any key');
check(health0.length > 0 && health0.every((r) => r.status === 'ok' || r.status === 'idle') && health0.every((r) => !r.note), 'health strip is all green, with no scare notes, when everything works');
check(hits.some((h) => h.startsWith('400 ') && h.includes('/quote')) && feedAgain.ok && feedAgain.feed.length > 0, '"no sell route" answers do not count as an outage');
check(health.find((r) => r.id === 'launches')?.status === 'ok', 'launch source stays green through the host failover');
const feedGood = (feedRes.feed ?? []).filter((r) => (r.early?.score ?? 0) >= 40 && r.early.verdict !== 'REJECT').map((r) => r.symbol).sort();
check(feedRes.ok && feedRes.launchesSeen === 9 && feedRes.feed.filter((r) => /^(SEED|DUD)/.test(r.symbol)).length === 9 && !feedGood.some((x) => x.startsWith('DUD')) && feedGood.includes('SEED'), `every launch is watched, and only good ones stand out (${feedGood})`);
const young = (feedRes.feed ?? []).find((r) => r.symbol === 'TOONEW');
check(picks.ok && picks.overnight.some((r) => r.symbol === 'SURV') && picks.overnight.every((r) => r.ageDays >= 7), `the overnight list holds only old, deep, fully locked coins (${(picks.overnight ?? []).map((r) => r.symbol)})`);
check(young?.early?.verdict === 'TOO_NEW' && young.early.score <= 35 && young.early.raw >= 45, `a good-looking 3-hour-old coin is caught up on, but held as too new (${young?.early?.score}%, ${young?.early?.raw}% before the age limit)`);
check(!(picks.picks ?? []).some((p) => (p.ageHours ?? 0) < 12), 'nothing under 12 hours old is ever a pick');
check((picks.picks ?? [])[0]?.locks?.open === null && picks.picks[0].locks.shut === 10, 'a coin with every lock confirmed leads the picks');
check(picks.ok && picks.picks[0]?.symbol === 'LOWCAP' && picks.picks[0].lowCap, 'the fully locked early low cap leads Top Picks');
check(picks.ok && picks.picks.find((p) => !p.early)?.symbol === 'SURV' && picks.picks.findIndex((p) => p.symbol === 'GEM2') < picks.picks.findIndex((p) => p.symbol === 'SURV') && picks.picks.some((p) => p.symbol === 'GEM2') && !picks.picks.some((p) => ['STONK', 'WASH', 'SEED'].includes(p.symbol)), 'Top Picks: best first, passing coins only (dropped seed excluded)');
check(picks.ok && picks.million.rows.map((r) => r.symbol).join() === 'LOWCAP' && picks.million.rows[0].locks.pool.pct === 100, `Millionaire Gems: the tiny, busy, fully locked coin and nothing else (${(picks.million?.rows ?? []).map((r) => r.symbol)})`);
check(/Millionaire Gems/.test(homeTxt) && /liquidity locked/.test(homeTxt) && /would pay out about/.test(homeTxt), 'the Millionaire Gems tab shows locked liquidity and the real payout');
check(info.join() === 'folded,open,folded', `explanations are folded away until ⓘ is clicked (${info})`);
check(/🔒 100%/.test(homeTxt) && /❔ lock|⛽ no pool yet|🔓/.test(homeTxt), 'every coin row carries its liquidity icon');
check(picks.ok && picks.picks.every((p) => p.locks?.pool?.shut === true) && picks.picks.some((p) => p.past), 'every pick has confirmed locked liquidity, and price history is loaded');
check(/Max size: \$30/.test(cardTxt), 'risk plan: $1,000 bankroll × 2% × 1.5 (long-hold candidate) = $30 max');
check(seedRow && seedRow.early && seedRow.early.score > 0 && seedRow.early.verdict !== 'REJECT', 'feed shows a real 🌱 launch score for an unverified launch (not a capped 50%)');
check(dropped && ['graduated', 'x2', 'x5', 'dropped'].every((k) => dropped.fired.includes(k)) && dropped.events.some((e) => /Spotted at \$45k/.test(e.text)), 'full alert trail: spotted → graduated → 2× → 5× → thesis broken');
check(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(copyHit ?? ''), `the copy button on a live row copies the coin's address (${copyHit})`);
check(moved && moveLag < 5000, `a price change reaches the Picks list within seconds (${moveLag}ms)`);
check(pricesOk && ['picks', 'live', 'radar', 'holds'].every((t) => priceReport[t].length > 0), `every coin on every tab shows its price (${shownPrices.length} shown)`);
console.log(fails.length ? `\n✗ E2E FAILED: ${fails.join('; ')}` : '\n✓ E2E passed — every layer ran end to end.');
process.exit(fails.length ? 1 : 0);
