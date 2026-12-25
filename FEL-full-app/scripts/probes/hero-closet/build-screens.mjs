// hero-closet: bundles ./screens.tsx as <siteDir>/screens.html (a development build: the previews' own dev hooks stay in).
//   node scripts/probes/hero-closet/build-screens.mjs <siteDir>
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '../../..'), SITE = path.resolve(process.argv[2]);
fs.mkdirSync(SITE, { recursive: true });
const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
await esbuild.build({ absWorkingDir: APP, entryPoints: [path.join(HERE, 'screens.tsx')], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020', jsx: 'automatic',
  tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"development"' }, banner: { js: 'window.process=window.process||{env:{NODE_ENV:"development"}};' },
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 'screens.js') });
fs.writeFileSync(path.join(SITE, 'screens.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden;background:#15151d}canvas{width:100%;height:100%;display:block}#root,#root div{height:100%}</style></head><body><div id="root"></div><script src="/screens.js"></script></body></html>');
console.log(`built ${SITE}/screens.html`);
