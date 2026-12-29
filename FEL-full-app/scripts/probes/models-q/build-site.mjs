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
const ENV = process.env.SITE_ENV ?? 'production';   // development: the modes' own probe seams are in the page (rig-bar/play.mts)
const PATCH = [
  ['let rosterUrl = role ===', 'let rosterUrl = (opts as any).__roster !== undefined ? (opts as any).__roster as string | null : role ==='],
  ['for (let step = 1; rosterUrl && dealt.has(rosterUrl)', 'for (let step = 1; !(opts as any).__probe && rosterUrl && dealt.has(rosterUrl)'],
  ["phoneLod = false): string {", "phoneLod = false): string {\n  { const f = (globalThis as any).__FEL_FILE?.(url, role); if (f) return f; }"],
  ['id: `char_${spawnCounter}`,', 'id: `char_${spawnCounter}`,\n      ...({ __fel: { roster: rosterPicked ? rosterUrl : null, url: effectiveUrl, role, key: (opts as any).__key ?? `char_${spawnCounter}` } } as object),'],
  ['?? `char_${spawnCounter}`', '?? (opts as any).__key ?? `char_${spawnCounter}`'],
];
const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
await esbuild.build({
  absWorkingDir: APP, entryPoints: [path.resolve(process.env.ENTRY ?? path.join(HERE, 'entry.ts'))], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020',
  tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': JSON.stringify(ENV) }, banner: { js: `window.process=window.process||{env:{NODE_ENV:"${ENV}"}};` },
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 'zone.js'),
  plugins: [{ name: 'models-q', setup(b) {
    // rig-bar: a dunk the page is told to make (window.__MAKE): the hang only comes on a make. The probe's bundle only
    b.onLoad({ filter: /lib\/babylon\/modes\/(OneVOne|ThreeVThree)Mode\.ts$/ }, (a) => { const s = fs.readFileSync(a.path, 'utf8'), from = 'let made = dunkV.made;'; if (!s.includes(from)) throw new Error(`models-q: "${from}" is not in ${a.path} any more`); 
      // the longest hang on any make (window.__HANG: what a perfect flush earns), and a clear lane to the ring (__ASIDE: the rival out of the way)
      let o = s.replace('hangLeft = hangWanted(', 'hangLeft = made && (globalThis as any).__HANG ? RIM_HANG.posterMs : hangWanted(').replace('perfGrade = { playTo:', 'perfGrade = { score: () => [myScore, foeScore], playTo:').replace("possession: () => possession, defPhase", "aside: () => { place('foe', foe.root, new Vector3(RIM_FLOOR.x - 5, 0, RIM_FLOOR.z + 2), 0); foeStunSec = 4; }, front: () => { const v = foeVelLast.clone(); v.y = 0; v.normalize(); place('me', me.root, foe.root.position.add(v.scale(1.7)), yawTo(foe.root.position.add(v.scale(1.7)), foe.root.position)); }, from: (deg, far) => { if (possession !== 'mine') resetPositions(); const r = deg * Math.PI / 180, q = new Vector3(RIM_FLOOR.x + Math.sin(r) * far, 0, RIM_FLOOR.z + Math.cos(r) * far); place('me', me.root, q, yawTo(q, RIM_FLOOR)); meDribble.vel.set(0, 0, 0); meDribble.setFacing(yawTo(q, RIM_FLOOR)); turbo.t01 = 1; place('foe', foe.root, new Vector3(RIM_FLOOR.x - 6, 0, RIM_FLOOR.z + 8), 0); foeStunSec = 4; }, ahead: () => { const v = meDribble.vel.clone(); v.y = 0; if (v.length() < 0.5) return; v.normalize(); foeStunSec = 0; place('foe', foe.root, me.root.position.add(v.scale(1.5)), yawTo(me.root.position.add(v.scale(1.5)), me.root.position)); }, possession: () => possession, defPhase");
      // rig-bar: his own dunk on demand, who wins the board race and from where
      if (/OneVOne/.test(a.path)) { const n = o.length; o = o.replace("    if (edge <= 0) startDefense(ctx, possession === 'mine'", "    (globalThis as any).__RACE?.({ edge: +edge.toFixed(3), meD: +meD.toFixed(2), foeD: +foeD.toFixed(2), foe: foe.root.position.asArray().map((x: number) => +x.toFixed(2)), me: me.root.position.asArray().map((x: number) => +x.toFixed(2)), ball: (loose ? ballSim.pos : ball.getAbsolutePosition()).asArray().map((x: number) => +x.toFixed(2)) });\n    if (edge <= 0) startDefense(ctx, possession === 'mine'").replace('foeRoot: foe.root, myJumpAge', 'foeDunk: () => foeDunk(ctx), foeRoot: foe.root, myJumpAge'); if (o.length < n + 350) throw new Error('models-q: the board race or the seams moved'); }
      if (/ThreeVThree/.test(a.path)) { const n = o.length; o = o.replace('    endBoxOut();\n    console.info(`[3V3-OFF] board', '    (globalThis as any).__RACE?.({ edge: winner === "me" ? 1 : 0, at: bodies.map((b) => [+b.pos.x.toFixed(2), +b.pos.z.toFixed(2)]), ball: ball.getAbsolutePosition().asArray().map((x: number) => +x.toFixed(2)) });\n    endBoxOut();\n    console.info(`[3V3-OFF] board').replace('          boardAt: (id: string) =>', '          foeDunk: (i: number) => foePutbackSlam(ctx, foes[i]),\n          mateOop: (i: number, deg: number, far: number) => { const r = deg * Math.PI / 180, q = RIM_FLOOR.add(new Vector3(Math.sin(r) * far, 0, Math.cos(r) * far)); everyBody().forEach((o, j) => { if (o !== mates[i]) o.char.root.position.set(RIM_FLOOR.x + (j - 2.5) * 1.6, 0, RIM_FLOOR.z + 7.5); }); mates[i].char.root.position.copyFrom(q); mates[i].char.root.rotation.y = Math.atan2(RIM_FLOOR.x - q.x, RIM_FLOOR.z - q.z); giveBallTo(i ? "mate1" : "mate0"); mateShooting = false; void teammateShoots(ctx, mates[i], i, "alleyoop"); return true; },\n          boardAt: (id: string) =>'); if (o.length < n + 250) throw new Error('models-q: the 3v3 board or its seams moved'); }
      { const n = o.length, xz = (w) => `[${w}.position.x, ${w}.position.z]`; o = o.replace('      foeFlightTick = null;   // IMPROVE (2026-10-06) #5', '      (globalThis as any).__LANDED = ' + xz('foe.root') + ';\n      foeFlightTick = null;   // IMPROVE (2026-10-06) #5').replace('        foeFlightTick = null;   // IMPROVE (2026-10-06) #4\n        foeReaches', '        (globalThis as any).__LANDED = ' + xz('shooter.char.root') + ';\n        foeFlightTick = null;   // IMPROVE (2026-10-06) #4\n        foeReaches').replaceAll('__RACE?.({', '__RACE?.({ land: (globalThis as any).__LANDED, vel: ballSim.vel.asArray(), pos: ball.getAbsolutePosition().asArray(),'); if (o.length < n + 180) throw new Error("models-q: the landing moved"); }
      if (/OneVOne/.test(a.path) && !(o.includes('__HANG') && o.includes('aside: '))) throw new Error('models-q: the hang or the seams moved'); return { contents: o.replace(from, 'let made = dunkV.made || !!(globalThis as any).__MAKE; (globalThis as any).__VERDICT?.(dunkV.made, from);'), loader: 'ts', resolveDir: path.dirname(a.path) }; });
    // rig-bar: the pose as the rim reach finds it, frame by frame (window.__REACH), to play the same flights again in node
    b.onLoad({ filter: /lib\/babylon\/anim\/rimReach\.ts$/ }, (a) => { const s = fs.readFileSync(a.path, 'utf8'), from = '  const apply = () => {\n'; if (!s.includes(from)) throw new Error('models-q: rimReach apply moved'); return { contents: s.replace(from, from + '    (globalThis as any).__REACH?.(o, w, hanging, side);\n'), loader: 'ts', resolveDir: path.dirname(a.path) }; });
    // ... and the flight that is told to hang knows it from the take-off, as a poster does
    b.onLoad({ filter: /lib\/babylon\/core\/DriveFlight\.ts$/ }, (a) => { const s = fs.readFileSync(a.path, 'utf8'), from = 'boolean { return showtime ||'; if (!s.includes(from)) throw new Error('models-q: hangMayCome moved'); return { contents: s.replace(from, 'boolean { return (made && !!(globalThis as any).__HANG) || showtime ||'), loader: 'ts', resolveDir: path.dirname(a.path) }; });
    // rig-bar: every dunk misses (window.__MISS), as the ring misses one
    b.onLoad({ filter: /lib\/babylon\/core\/RimForAll\.ts$/ }, (a) => { const s = fs.readFileSync(a.path, 'utf8'), from = 'return rimDecidesExact(rim, toShooter, pct, feel('; if (s.split(from).length !== 2) throw new Error('models-q: dunkVerdict moved'); return { contents: s.replace(from, 'return rimDecidesExact(rim, toShooter, (globalThis as any).__MISS ? 0 : pct, feel('), loader: 'ts', resolveDir: path.dirname(a.path) }; });
    b.onLoad({ filter: /lib\/babylon\/core\/CharacterLibrary\.ts$/ }, (a) => {
    let s = fs.readFileSync(a.path, 'utf8');
    // the look keys first (the id's own patch below carries the same text)
    for (const [from, to] of [...PATCH].reverse()) { if (!s.includes(from)) throw new Error(`models-q: "${from}" is not in CharacterLibrary.ts any more`); s = s.split(from).join(to); }
    return { contents: s, loader: 'ts', resolveDir: path.dirname(a.path) };
  }); } }],
});
fs.writeFileSync(path.join(SITE, 'zone.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}canvas{width:100%;height:100%;display:block}#card{display:none}</style></head><body><canvas id="c"></canvas><div id="card"></div><script src="zone.js"></script></body></html>');
console.log(`built ${SITE}/zone.html`);
