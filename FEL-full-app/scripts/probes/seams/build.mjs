// lane/travel, world seams: the REAL pages of the city and the Coast in one page, with a stand-in for Next's router (world.tsx), for flight.mjs.
//   node scripts/probes/seams/build.mjs <site> [--prod]      then npx tailwindcss -i app/globals.css -o <site>/tw.css
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '../../..'), out = process.argv[2], prod = process.argv.includes('--prod');
const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
fs.mkdirSync(out, { recursive: true });
const env = prod ? '"production"' : '"development"', stub = path.join(HERE, 'nextStub.tsx');
await esbuild.build({
  absWorkingDir: APP, entryPoints: [path.join(HERE, 'world.tsx')], bundle: true, minifyWhitespace: prod, minifySyntax: prod, keepNames: false, format: 'iife', platform: 'browser', target: 'es2020', jsx: 'automatic', tsconfig: path.join(APP, 'tsconfig.json'),
  define: { 'process.env.NODE_ENV': env }, banner: { js: `window.process=window.process||{env:{NODE_ENV:${env}}};` },
  plugins: [{ name: 'next', setup(b) { b.onResolve({ filter: /^next\/(navigation|link|dynamic)$/ }, () => ({ path: stub })); } }],
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(out, 'world.js'),
});
fs.writeFileSync(path.join(out, 'world.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/tw.css"><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}</style></head><body><div id="app"></div><script src="/world.js"></script></body></html>');
console.log('built');
