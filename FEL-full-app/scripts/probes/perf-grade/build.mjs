// perf-grade rig build (lane/perf-grade): node build.mjs <outDir> [tag=grade]
//   bundles ./entry.tsx (the real hoops mode + the grade's chip, the real EndScreen and the grade card) from THIS app tree with esbuild,
//   DEV (NODE_ENV development: the hoops seams and the rig's playTo seam), into <outDir>/<tag>.js, compiles the app's Tailwind
//   (app/globals.css with tailwind.config.ts, the app's own CLI) into <outDir>/<tag>.css, and writes <outDir>/<tag>.html.
//   Served by ../hoops-gap/serve.mjs and driven by ../hoops-gap/drive.mjs (PAGE=<tag>, scenario ext with EXT=./scen.mjs).
//   Never `next dev` / `next build`. Delete <outDir> when done.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const [outDir, tag = 'grade'] = process.argv.slice(2);
if (!outDir) { console.error('usage: node build.mjs <outDir> [tag]'); process.exit(2); }
const require = createRequire(path.join(APP, 'package.json'));
const esbuild = require('esbuild');
fs.mkdirSync(outDir, { recursive: true });
const env = '"development"';
await esbuild.build({
  absWorkingDir: APP, entryPoints: [path.join(HERE, 'entry.tsx')], bundle: true, minify: false, format: 'iife', platform: 'browser', target: 'es2020',
  tsconfig: path.join(APP, 'tsconfig.json'), jsx: 'automatic', define: { 'process.env.NODE_ENV': env },
  banner: { js: `window.process=window.process||{env:{NODE_ENV:${env}}};` },
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' },
  logLevel: 'error', outfile: path.join(outDir, `${tag}.js`),
});
execFileSync(path.join(APP, 'node_modules/.bin/tailwindcss'), ['-c', 'tailwind.config.ts', '-i', 'app/globals.css', '-o', path.join(path.resolve(outDir), `${tag}.css`)], { cwd: APP, stdio: 'inherit' });
fs.writeFileSync(path.join(outDir, `${tag}.html`), `<!doctype html><html class="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/${tag}.css"><style>html,body{margin:0;height:100%;background:#000;overflow:hidden;color:#f5f5f5;font-family:ui-sans-serif,system-ui,sans-serif}canvas{position:fixed;inset:0;width:100%;height:100%;touch-action:none;outline:none}</style></head><body><canvas id="c"></canvas><script src="/${tag}.js"></script></body></html>`);
console.log('built', tag, (fs.statSync(path.join(outDir, `${tag}.js`)).size / 1e6).toFixed(1), 'MB js,', (fs.statSync(path.join(outDir, `${tag}.css`)).size / 1e3).toFixed(0), 'kB css');
