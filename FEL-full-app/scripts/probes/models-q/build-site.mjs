// models-q: the static zone page (scripts/probes/trim-3v3/build-site.mjs's shape) for ./lod-ab.mts. The bundle's copy of
// CharacterLibrary.ts is patched as it is read, in the PROBE'S bundle only: a spawn can be told its roster person, its look key and its
// file, and says which it took. The app's file is untouched; a patch whose text is no longer there stops the build.
//   node scripts/probes/models-q/build-site.mjs <siteDir>      (ENTRY=<file.ts>: another page entry, scripts/probes/hero-closet)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '../../..');
const SITE = path.resolve(process.argv[2] ?? '/tmp/models-q-site');
fs.mkdirSync(SITE, { recursive: true });
const PATCH = [
  ['let rosterUrl = role ===', 'let rosterUrl = (opts as any).__roster !== undefined ? (opts as any).__roster as string | null : role ==='],
  ['for (let step = 1; rosterUrl && dealt.has(rosterUrl)', 'for (let step = 1; !(opts as any).__probe && rosterUrl && dealt.has(rosterUrl)'],
  ["phoneLod = false): string {", "phoneLod = false): string {\n  { const f = (globalThis as any).__FEL_FILE?.(url, role); if (f) return f; }"],
  ['id: `char_${spawnCounter}`,', 'id: `char_${spawnCounter}`,\n      ...({ __fel: { roster: rosterPicked ? rosterUrl : null, url: effectiveUrl, role, key: (opts as any).__key ?? `char_${spawnCounter}` } } as object),'],
  ['?? `char_${spawnCounter}`', '?? (opts as any).__key ?? `char_${spawnCounter}`'],
];
// CAST=1: draw with the finished files of a branch that is not merged yet (copied into <site>/models), as if they were in the game; in this bundle only
const CAST = { name: 'cast', setup(b) { if (process.env.CAST) b.onLoad({ filter: /lib\/babylon\/core\/heroOneWho\.ts$/ }, (a) => { let s = fs.readFileSync(a.path, 'utf8'); for (const [x, y] of [['ready: false }', 'ready: true }'], ['faces: false,', 'faces: true,']]) { if (!s.includes(x)) throw new Error(`cast: "${x}" is not in heroOneWho.ts`); s = s.replace(x, y); } return { contents: s, loader: 'ts', resolveDir: path.dirname(a.path) }; }); } };
const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
await esbuild.build({
  absWorkingDir: APP, entryPoints: [path.resolve(process.env.ENTRY ?? path.join(HERE, 'entry.ts'))], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020',
  tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"' }, banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' },
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 'zone.js'),
  plugins: [CAST, { name: 'models-q', setup(b) { b.onLoad({ filter: /lib\/babylon\/core\/CharacterLibrary\.ts$/ }, (a) => {
    let s = fs.readFileSync(a.path, 'utf8');
    // the look keys first (the id's own patch below carries the same text)
    for (const [from, to] of [...PATCH].reverse()) { if (!s.includes(from)) throw new Error(`models-q: "${from}" is not in CharacterLibrary.ts any more`); s = s.split(from).join(to); }
    return { contents: s, loader: 'ts', resolveDir: path.dirname(a.path) };
  }); } }],
});
fs.writeFileSync(path.join(SITE, 'zone.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}canvas{width:100%;height:100%;display:block}#card{display:none}</style></head><body><canvas id="c"></canvas><div id="card"></div><script src="zone.js"></script></body></html>');
console.log(`built ${SITE}/zone.html`);
