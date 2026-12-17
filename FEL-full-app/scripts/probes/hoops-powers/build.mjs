// lane/hoops-powers RIG BUILD (a copy of the hoops-online rig's build): node build.mjs <outDir>
//   bundles ./stage-entry.tsx (the real hoops stages, React, no Next) with esbuild into <outDir>/stage.js, compiles the app's Tailwind
//   CSS into <outDir>/stage.css, and writes <outDir>/stage.html. A DEV bundle: the harness's probe seams (__FEL_DEV__) are on.
//   netdUrl (default ws://127.0.0.1:3950) is baked in as NEXT_PUBLIC_NETD_URL, as `next build` would. Never `next dev` / `next build`.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const [outDir, netd = 'ws://127.0.0.1:3950'] = process.argv.slice(2);
if (!outDir) { console.error('usage: node build.mjs <outDir> [netdUrl]'); process.exit(2); }
const require = createRequire(path.join(APP, 'package.json'));
const esbuild = require('esbuild');
fs.mkdirSync(outDir, { recursive: true });
const stubs = {
  name: 'rig-stubs',
  setup(b) {
    b.onResolve({ filter: /^next\/link$/ }, () => ({ path: path.join(HERE, 'stubs/next-link.tsx') }));
    b.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: path.join(HERE, 'stubs/next-navigation.ts') }));
  },
};
await esbuild.build({
  absWorkingDir: APP, entryPoints: [path.join(HERE, 'stage-entry.tsx')], bundle: true, minify: false, format: 'iife', platform: 'browser', target: 'es2020',
  jsx: 'automatic', tsconfig: path.join(APP, 'tsconfig.json'), plugins: [stubs],
  define: { 'process.env.NODE_ENV': '"development"', 'process.env.NEXT_PUBLIC_NETD_URL': JSON.stringify(netd) },
  banner: { js: 'window.process=window.process||{env:{NODE_ENV:"development"}};' },
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl', '.svg': 'dataurl', '.woff2': 'empty' },
  logLevel: 'error', outfile: path.join(outDir, 'stage.js'),
});
execFileSync(path.join(APP, 'node_modules/.bin/tailwindcss'), ['-c', path.join(APP, 'tailwind.config.ts'), '-i', path.join(APP, 'app/globals.css'), '-o', path.join(outDir, 'stage.css')], { cwd: APP, stdio: 'ignore' });
fs.writeFileSync(path.join(outDir, 'stage.html'), `<!doctype html><html class="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/stage.css"><style>html,body{margin:0;min-height:100%;background:#05060a;color:#fff}</style></head><body><div id="root"></div><script src="/stage.js"></script></body></html>`);
console.log('built stage', (fs.statSync(path.join(outDir, 'stage.js')).size / 1e6).toFixed(1), 'MB', 'netd', netd);
