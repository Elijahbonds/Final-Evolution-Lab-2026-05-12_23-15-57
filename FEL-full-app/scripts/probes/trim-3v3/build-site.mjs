// TRIM-3V3 (lane/trim-3v3, 2026-12-01): the static zone page the 3v3 phone row is measured on — the same esbuild bundle of
// scripts/probes/coast-islands/zone-entry.ts that scripts/probes/owner-calls/cost-rig.mts builds (zone.html?mode=threevthree),
// without the rest of that rig. Serve it with scripts/probes/hoops-gap/serve.mjs <siteDir> <port>.
//   node scripts/probes/trim-3v3/build-site.mjs <siteDir>
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const SITE = path.resolve(process.argv[2] ?? '/tmp/trim-3v3-site');
fs.mkdirSync(SITE, { recursive: true });
const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
await esbuild.build({
  absWorkingDir: APP, entryPoints: [path.join(APP, 'scripts/probes/coast-islands/zone-entry.ts')], bundle: true, minify: true, format: 'iife',
  platform: 'browser', target: 'es2020', tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"' },
  banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' },
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 'zone.js'),
});
fs.writeFileSync(path.join(SITE, 'zone.html'), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}canvas{width:100%;height:100%;display:block}#card{display:none;position:fixed;left:16px;right:16px;top:16px;padding:12px;border-radius:16px;background:rgba(0,0,0,.75);color:#fff;font:600 16px system-ui}</style></head><body><canvas id="c"></canvas><div id="card"></div><script src="zone.js"></script></body></html>`);
console.log(`built ${SITE}/zone.html`);
