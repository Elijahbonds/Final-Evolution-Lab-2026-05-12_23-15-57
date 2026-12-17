// SANCTUARY-FINISH (lane/sanctuary-finish, 2026-12-17; docs/SANCTUARY-PLAN.md slices 5 and 7): the static pages this lane measures and
// pictures, built BEFORE a gate hold (`/home/user/wt/cpu-run.sh 600 node scripts/probes/sanctuary-finish/build.mjs <site>`):
//   garden.html          the real garden through runMode (scripts/probes/sanctuary/garden-entry.ts: ?seed=1&met=all&race=1&feel=...),
//                        the page the `sanctuary` phone row is measured on (finish-p6's build, unchanged)
//   zone.html            the real Coast (scripts/probes/coast-islands/zone-entry.ts: ?drive=<x>,<z>&feel=...), the `coast_zone` row's page
//   zonegate.html        the same Coast with the gate's sign and card over it (zone-gate-entry.tsx), for the gate's pictures
//   play/sanctuary/      the REAL /play/sanctuary stage in React (scripts/probes/sanctuary/page-entry.tsx: ?grown=1&feel=...), with the
//                        app's Tailwind, for the race's banner and finish order on a phone
//   cards.html           the story's chapter end card and the Coast's gate card, rendered from the real components (cards-entry.tsx)
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const SITE = path.resolve(process.argv[2] ?? '/tmp/sanctuary-finish-site');
fs.mkdirSync(path.join(SITE, 'play/sanctuary'), { recursive: true });
const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
const common = {
  absWorkingDir: APP, bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020', tsconfig: path.join(APP, 'tsconfig.json'),
  jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' },
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error',
};
execFileSync(process.execPath, [path.join(APP, 'scripts/probes/finish-p6/build-site.mjs'), SITE], { cwd: APP, stdio: 'inherit' });
await esbuild.build({ ...common, entryPoints: [path.join(APP, 'scripts/probes/coast-islands/zone-entry.ts')], outfile: path.join(SITE, 'zone.js') });
fs.writeFileSync(path.join(SITE, 'zone.html'), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}canvas{width:100%;height:100%;display:block}#card{display:none;position:fixed;left:16px;right:16px;top:16px;padding:12px;border-radius:16px;background:rgba(0,0,0,.75);color:#fff;font:600 16px system-ui}#card .btn{margin-top:8px;padding:12px;border-radius:12px;background:#facc15;color:#000;text-align:center;font-weight:800}</style></head><body><canvas id="c"></canvas><div id="card"></div><script src="zone.js"></script></body></html>`);
// the same Coast with the gate's sign and card over it (the real component), for the gate's pictures
await esbuild.build({ ...common, entryPoints: [path.join(HERE, 'zone-gate-entry.tsx')], outfile: path.join(SITE, 'zonegate.js') });
fs.writeFileSync(path.join(SITE, 'zonegate.html'), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}canvas{width:100%;height:100%;display:block}#card{display:none}#root{position:fixed;inset:0;pointer-events:none;color:#fff}</style></head><body><canvas id="c"></canvas><div id="card"></div><div id="root"></div><script src="/zonegate.js"></script></body></html>`);
await esbuild.build({ ...common, entryPoints: [path.join(APP, 'scripts/probes/sanctuary/page-entry.tsx')], outfile: path.join(SITE, 'sanctuary.js') });
await esbuild.build({ ...common, entryPoints: [path.join(HERE, 'cards-entry.tsx')], outfile: path.join(SITE, 'cards.js') });
execFileSync(path.join(APP, 'node_modules/.bin/tailwindcss'), ['-c', path.join(APP, 'tailwind.config.ts'), '-i', path.join(APP, 'app/globals.css'), '-o', path.join(SITE, 'app.css')], { cwd: APP, stdio: 'ignore' });
fs.writeFileSync(path.join(SITE, 'play/sanctuary/index.html'), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><style>html,body,#root{margin:0;height:100%;overflow:hidden;background:#000}</style></head><body><div id="root"></div><script src="/sanctuary.js"></script></body></html>`);
fs.writeFileSync(path.join(SITE, 'cards.html'), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><style>html,body,#root{margin:0;height:100%;background:#1f2937}</style></head><body><div id="root"></div><script src="/cards.js"></script></body></html>`);
for (const f of ['garden.js', 'zone.js', 'sanctuary.js', 'cards.js', 'app.css']) console.log(f, (fs.statSync(path.join(SITE, f)).size / 1e6).toFixed(1), 'MB');
console.log(`built ${SITE}`);
