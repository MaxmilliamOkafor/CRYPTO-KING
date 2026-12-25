/**
 * build.mjs — esbuild-based build for the MV3 extension.
 *
 *   node build.mjs           one-shot build into dist/  (load the project folder OR dist/ unpacked)
 *   node build.mjs --watch   rebuild on change
 *   node build.mjs --test    bundle + run the riskScorer unit tests
 *   node build.mjs --live    bundle + run the live data-source check
 *
 * dist/ layout mirrors manifest.json paths exactly:
 *   background/service-worker.js, content/content.js,
 *   popup/{popup.html,popup.css,popup.js}, dashboard/{…}, icons/, manifest.json
 */

import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');
const live = process.argv.includes('--live');
const test = live || process.argv.includes('--test');

/* ── Unit tests ─────────────────────────────────────────────────────────── */
async function runTests() {
  const name = live ? 'live-check' : 'riskScorer.test';
  rmSync('.test-build', { recursive: true, force: true });
  await esbuild.build({
    entryPoints: [`test/${name}.ts`],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: `.test-build/${name}.mjs`,
    logLevel: 'error',
  });
  const run = spawnSync('node', [`.test-build/${name}.mjs`], { stdio: 'inherit', env: live ? { ...process.env, NODE_USE_ENV_PROXY: '1' } : process.env });
  process.exit(run.status ?? 1);
}

/* ── Extension build ────────────────────────────────────────────────────── */
const options = {
  entryPoints: {
    'background/service-worker': 'background/service-worker.ts',
    'content/content': 'content/content.ts',
    'popup/popup': 'popup/popup.ts',
    'dashboard/dashboard': 'dashboard/dashboard.ts',
    'offscreen/alarm': 'offscreen/alarm.ts',
  },
  bundle: true,
  format: 'esm', // fine for the module service worker; content/popup bundles have no imports left after bundling
  target: 'chrome110',
  outdir: 'dist',
  sourcemap: false,
  logLevel: 'info',
};

/**
 * ONE manifest, two ways to load. The root manifest.json points into dist/
 * (dist/background/…, dist/content/…), so "Load unpacked" works on the
 * project folder itself — the folder people naturally pick, and which used
 * to fail with "Could not load javascript 'content/content.js'". The copy in
 * dist/ has the prefix stripped, so loading dist/ directly keeps working too.
 */
function writeDistManifest() {
  const strip = (v) => (typeof v === 'string' ? v.replace(/^dist\//, '') : v);
  const walk = (x) =>
    Array.isArray(x) ? x.map(walk) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, walk(v)])) : strip(x);
  const root = JSON.parse(readFileSync('manifest.json', 'utf8'));
  writeFileSync('dist/manifest.json', JSON.stringify(walk(root), null, 2) + '\n');
}

function copyStatic() {
  writeDistManifest();
  cpSync('popup/popup.html', 'dist/popup/popup.html');
  cpSync('popup/popup.css', 'dist/popup/popup.css');
  cpSync('offscreen/alarm.html', 'dist/offscreen/alarm.html');
  cpSync('dashboard/dashboard.html', 'dist/dashboard/dashboard.html');
  cpSync('dashboard/dashboard.css', 'dist/dashboard/dashboard.css');
  writeIcons();
}

async function main() {
  if (test) {
    await runTests();
    return;
  }
  rmSync('dist', { recursive: true, force: true });
  mkdirSync('dist', { recursive: true });
  if (watch) {
    const ctx = await esbuild.context(options);
    copyStatic();
    await ctx.watch();
    console.log('watching… (statics are only copied on start; rerun on html/css changes)');
  } else {
    await esbuild.build(options);
    copyStatic();
    console.log('built → dist/  (chrome://extensions → Load unpacked → select this project folder, or dist/)');
  }
}

/* ── Icons: generate simple crown-yellow PNGs so the repo stays binary-free ── */

function writeIcons() {
  mkdirSync('dist/icons', { recursive: true });
  for (const size of [16, 48, 128]) {
    writeFileSync(`dist/icons/icon${size}.png`, makePng(size, [255, 178, 36])); // #ffb224
  }
}

/** Minimal solid-color RGB PNG encoder (IHDR + IDAT + IEND). */
function makePng(size, [r, g, b]) {
  const raw = Buffer.alloc(size * (1 + size * 3));
  for (let y = 0; y < size; y++) {
    const row = y * (1 + size * 3);
    raw[row] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const p = row + 1 + x * 3;
      raw[p] = r;
      raw[p + 1] = g;
      raw[p + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}


await main();
