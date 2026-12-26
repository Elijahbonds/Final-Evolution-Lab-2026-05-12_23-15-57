// FIVE-ON-FIVE, slice 1: build the ten-bodies phone page (./ten-bodies-entry.ts) the way the 3v3 row's page is built
// (scripts/probes/trim-3v3/build-site.mjs). Serve it with scripts/probes/hoops-gap/serve.mjs <siteDir> <port>.
//   node scripts/probes/five/ten-bodies-build.mjs <siteDir>
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const SITE = path.resolve(process.argv[2] ?? '/tmp/five-ten-site');
fs.mkdirSync(SITE, { recursive: true });
const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
await esbuild.build({
  absWorkingDir: APP, entryPoints: [path.join(HERE, 'ten-bodies-entry.ts')], bundle: true, minify: true, format: 'iife',
  platform: 'browser', target: 'es2020', tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"' },
  banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' },
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 'ten.js'),
});
fs.writeFileSync(path.join(SITE, 'ten.html'), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}canvas{width:100%;height:100%;display:block}</style></head><body><canvas id="c"></canvas><script src="ten.js"></script></body></html>`);
console.log(`built ${SITE}/ten.html`);
