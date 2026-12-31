// flip.sh's page: hoops-gap/build.mjs's bundle of swap-in/entry.mts, with flipPage.ts in it. node flipBuild.mjs <outDir> [<file under the app>#<mount function>]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '../../..'), [out, layer] = process.argv.slice(2), P = path.join(HERE, 'flipPage.ts');
const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild'); fs.mkdirSync(out, { recursive: true });
const real = (s) => JSON.stringify(s), bare = (p) => p.replace(/\.tsx?$/, '');
const layers = (layer ?? '').split(',').filter(Boolean).map((l) => { const [file, fn] = l.split('#'); return { l, fn, full: path.join(APP, file) }; });
for (const { l, fn, full } of layers) if (!(fn && fs.existsSync(full) && new RegExp(`export (async )?(function|const) ${fn}\\b`).test(fs.readFileSync(full, 'utf8')))) { console.error(`flip: ${l} is not <file>#<exported function>`); process.exit(2); }
const plugin = { name: 'flip', setup(b) {
  for (const { fn, full } of layers) {
    b.onResolve({ filter: new RegExp(`${path.basename(bare(full))}(\\.tsx?)?$`) }, (a) => { if (a.namespace === 'flip') return null;
      const p = a.path.startsWith('@/') ? path.join(APP, a.path.slice(2)) : path.resolve(path.dirname(a.importer), a.path); return bare(p) === bare(full) ? { path: full, namespace: 'flip' } : null; });
    b.onLoad({ filter: new RegExp(`${path.basename(full).replace('.', '\\.')}$`), namespace: 'flip' }, (a) => (a.path !== full ? null : { resolveDir: path.dirname(full), loader: 'ts', contents: `import { flipLayer } from ${real(P)};\nimport * as real from ${real(full)};\nexport * from ${real(full)};\nexport const ${fn} = flipLayer(real.${fn}, ${real(fn)});` }));
  }
  // the scene is met where the game writes it down
  b.onLoad({ filter: /lib\/babylon\/core\/lookStack\.ts$/ }, (a) => { const s = fs.readFileSync(a.path, 'utf8'), m = /\n([^\n]*?)(\w+(?:\.\w+)*)\.metadata\.felModeId = /.exec(s); if (!m) throw new Error('flip: lookStack no longer writes felModeId');
    return { loader: 'ts', contents: s.replace(m[0], `\n${m[1]}flipScene(${m[2]}); ${m[2]}.metadata.felModeId = `) + `\nimport { flipScene } from ${real(P)};` }; });
} };
await esbuild.build({ absWorkingDir: APP, entryPoints: [path.join(HERE, 'entry.mts')], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020', plugins: [plugin],
  tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"' }, banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' },
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(out, 'si.js') });
fs.writeFileSync(path.join(out, 'si.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}canvas{position:fixed;inset:0;width:100%;height:100%;touch-action:none;outline:none}</style></head><body><canvas id="c"></canvas><script src="/si.js"></script></body></html>');
console.log('built the flip page', layer ?? '');
