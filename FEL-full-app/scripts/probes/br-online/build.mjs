// lane/br-online RIG BUILD: node build.mjs <outDir> [netdUrl] [knob 0|1]
//   the hoops-online rig's build with this lane's entry. NET_BR_ONLINE is flipped IN THE BUNDLE ONLY (the feel panel's overrides are off in online
//   runs, so there is no other way to see it before the owner turns it on); knob 0 builds the page exactly as it ships.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '../../..'), STUBS = path.join(HERE, '../hoops-online/stubs');
const [outDir, netd = 'ws://127.0.0.1:3984', knob = '1'] = process.argv.slice(2);
if (!outDir) { console.error('usage: node build.mjs <outDir> [netdUrl] [knob 0|1]'); process.exit(2); }
const require = createRequire(path.join(APP, 'package.json'));
const esbuild = require('esbuild');
fs.mkdirSync(outDir, { recursive: true });
let flipped = 0;
const rig = {
  name: 'rig',
  setup(b) {
    b.onResolve({ filter: /^next\/link$/ }, () => ({ path: path.join(STUBS, 'next-link.tsx') }));
    b.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: path.join(STUBS, 'next-navigation.ts') }));
    b.onLoad({ filter: /lib\/net\/br\/knobs\.ts$/ }, (a) => {
      const src = fs.readFileSync(a.path, 'utf8'), out = src.replace('export const NET_BR_ONLINE = 0;', `export const NET_BR_ONLINE = ${knob === '1' ? 1 : 0};`);
      flipped++;
      return { contents: out, loader: 'ts' };
    });
  },
};
await esbuild.build({
  absWorkingDir: APP, entryPoints: [path.join(HERE, 'stage-entry.tsx')], bundle: true, minify: false, format: 'iife', platform: 'browser', target: 'es2020',
  jsx: 'automatic', tsconfig: path.join(APP, 'tsconfig.json'), plugins: [rig],
  define: { 'process.env.NODE_ENV': '"development"', 'process.env.NEXT_PUBLIC_NETD_URL': netd === 'none' ? '""' : JSON.stringify(netd) },
  banner: { js: 'window.process=window.process||{env:{NODE_ENV:"development"}};' },
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl', '.svg': 'dataurl', '.woff2': 'empty' },
  logLevel: 'error', outfile: path.join(outDir, 'stage.js'),
});
if (!flipped) throw new Error('the switch was not in the bundle');
execFileSync(path.join(APP, 'node_modules/.bin/tailwindcss'), ['-c', path.join(APP, 'tailwind.config.ts'), '-i', path.join(APP, 'app/globals.css'), '-o', path.join(outDir, 'stage.css')], { cwd: APP, stdio: 'ignore' });
fs.writeFileSync(path.join(outDir, 'stage.html'), `<!doctype html><html class="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/stage.css"><style>/* the dev frame-time box covers the HUD */ body > div[style*="z-index: 99999"]{display:none!important}html,body{margin:0;min-height:100%;background:#05060a;color:#fff}</style></head><body><div id="root"></div><script src="/stage.js"></script></body></html>`);
console.log('built', (fs.statSync(path.join(outDir, 'stage.js')).size / 1e6).toFixed(1), 'MB netd', netd, 'knob', knob);
