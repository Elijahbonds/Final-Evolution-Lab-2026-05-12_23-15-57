// FINISH-P6 (lane/finish-p6, 2026-12-15; phase 6 of docs/PLAN-FINISH-10PHASE.md): the static garden page the `sanctuary` phone row is
// measured on — the esbuild bundle of scripts/probes/sanctuary/garden-entry.ts (the REAL garden through runMode → ModeHarness, as
// scripts/probes/sanctuary/garden-rig.mts builds it), as garden.html, without the rest of that rig. It publishes window.__phase and
// window.__bus, so scripts/probes/_perf-sweep.mts and scripts/probes/trim-3v3/draws.mts run on it with PAGE=<site>/garden.html
// (garden.html?mode=sanctuary&seed=1: a device save with a partner and two Coast visitors; without seed=1 the loaned partner).
//   node scripts/probes/finish-p6/build-site.mjs <siteDir>
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const SITE = path.resolve(process.argv[2] ?? '/tmp/finish-p6-site');
fs.mkdirSync(SITE, { recursive: true });
const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
await esbuild.build({
  absWorkingDir: APP, entryPoints: [path.join(APP, 'scripts/probes/sanctuary/garden-entry.ts')], bundle: true, minify: true, format: 'iife',
  platform: 'browser', target: 'es2020', tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"' },
  banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' },
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 'garden.js'),
});
fs.writeFileSync(path.join(SITE, 'garden.html'), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}canvas{width:100%;height:100%;display:block}#card{display:none;position:fixed;left:16px;right:16px;top:68px;padding:12px;border-radius:16px;background:rgba(0,0,0,.8);color:#fff;font:600 16px system-ui}#card .tag{background:rgba(255,255,255,.12);border-radius:999px;padding:0 8px;font-size:14px}#card .bar{height:8px;border-radius:99px;background:rgba(255,255,255,.15);margin-top:6px;overflow:hidden}#card .bar span{display:block;height:100%;background:#facc15}#card .row{display:flex;gap:8px;margin-top:8px}#card .btn{flex:1;padding:10px 0;border-radius:12px;text-align:center;font-weight:800;background:rgba(255,255,255,.12)}#card .pet{background:#ff4d6d}#card .play{background:#38bdf8;color:#000}</style></head><body><canvas id="c"></canvas><div id="card"></div><script src="garden.js"></script></body></html>`);
console.log(`built ${SITE}/garden.html`);
