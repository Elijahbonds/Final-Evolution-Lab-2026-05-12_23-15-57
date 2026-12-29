// OPEN-FIRE film (lane/open-fire): the moves for show in Venice, the city and on the coast (world.showMoves 1), in the REAL modes, on the
// frame clock (_vclock-page.js), so a picture is a frame number and not luck.
//   npx tsx scripts/probes/open-fire/film.mts <out> [--places=venice,city,coast] [--size=phone|side] [--takes=string,heavy,guard,bolt] [--show=1] [--app=<checkout>]
// --app: bundle another checkout (a local merge with lane/fight-moves, whose strike clips are the body). Port 4003 + the place's number.
import { chromium } from 'playwright-core';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.resolve(process.argv[2]);
const arg = (n: string, d: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1] ?? d;
const APP = path.resolve(arg('app', path.resolve(HERE, '../../..'))), SITE = path.join(OUT, 'site');
const SIZE = { phone: { width: 390, height: 844 }, side: { width: 844, height: 390 } }[arg('size', 'side')]!;
fs.mkdirSync(SITE, { recursive: true });
if (!fs.existsSync(path.join(SITE, 'film.js')) || process.argv.includes('--bundle')) {
  await createRequire(path.join(APP, 'package.json'))('esbuild').build({
    absWorkingDir: APP, entryPoints: [path.join(APP, 'scripts/probes/open-fire/film-entry.ts')], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020',
    tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"' }, banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' },
    loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 'film.js'),
  });
  fs.writeFileSync(path.join(SITE, 'film.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:#000}canvas{width:100%;height:100%;display:block}#card{display:none}</style></head><body><canvas id="c"></canvas><div id="card"></div><script src="film.js"></script></body></html>');
  if (process.argv.includes('--bundle')) process.exit(0);
}
const MODE: Record<string, [mode: string, port: number]> = { venice: ['venice_hub', 4003], city: ['city', 4013], coast: ['coast_zone', 4023] };
type Press = [frame: number, event: object];
const tap = (btn: string, f: number, hold = 3): Press[] => [[f, { t: 'button', btn, pressed: true }], [f + hold, { t: 'button', btn, pressed: false }]];
const trig = (f: number, hold = 4): Press[] => [[f, { t: 'trigger', side: 'R', value: 1 }], [f + hold, { t: 'trigger', side: 'R', value: 0 }]];
/** Each take: how far from the bag, the presses, and the frames to keep. */
/** `cam`: a camera of its own for a still of the gear: [from the bag x, y, z, looking at x, y, z]. */
const TAKES: Record<string, { away: number; script: Press[]; keep: number[]; cam?: number[] }> = {
  gear: { away: 9, script: [], keep: [2], cam: [-3.2, 1.9, 4.6, 2.2, 0.8, -1.5] },
  corner: { away: 9, script: [], keep: [2], cam: [-1.4, 1.9, 1.6, -0.6, 0.9, -5.4] },
  arrive: { away: 7, script: [], keep: [1] },
  string: { away: 1.35, script: [...tap('X', 4), ...tap('X', 18), ...tap('X', 32)], keep: [10, 24, 40, 48] },
  heavy: { away: 1.5, script: tap('Y', 4), keep: [6, 12, 18, 30] },
  guard: { away: 1.5, script: tap('L1', 4, 40), keep: [30] },
  bolt: { away: 6, script: trig(4), keep: [16, 26, 32, 40] },
};
const takes = arg('takes', Object.keys(TAKES).join(',')).split(',');
const vclock = fs.readFileSync(path.join(HERE, '../_vclock-page.js'), 'utf8');

async function place(id: string): Promise<void> {
  const [mode, port] = MODE[id];
  const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(port)], { stdio: 'ignore' });
  const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (let i = 0; i < 40; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/film.html`)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 200)); }
    const page = await (await browser.newContext({ viewport: SIZE, deviceScaleFactor: 1 })).newPage(), errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
    // the spells a story save would have (the page reads them from the device)
    const feel = encodeURIComponent(JSON.stringify({ 'world.showMoves': Number(arg('show', '1')) }));
    await page.goto(`http://127.0.0.1:${port}/film.html?mode=${mode}&feel=${feel}`, { waitUntil: 'load' });
    await page.waitForFunction('window.__phase === "playing" || window.__err', null, { timeout: 240000 });
    await page.waitForTimeout(6000);   // the dressing lands
    await page.evaluate('window.__VC_CFG = { startPaused: false, seed: 7 }'); await page.evaluate(vclock);
    const info = await page.evaluate(`(() => { const h = window.__host; const lo = h.loadout; if (!lo.known.includes('bolt.fire')) lo.known.push('bolt.fire'); lo.equipped[0] = 'bolt.fire';
      return { targets: [...h.world.actors.keys()].filter((k) => k.startsWith('target.')), err: window.__err ?? null }; })()`);
    console.log(id, JSON.stringify(info));
    if (process.argv.includes('--cost')) {   // the picture's cost beside the bag, frame by frame: run once with --show=1 and once with --show=0
      const spots = ({ venice: [[17, -24], null], city: [[627, 56], [618, 50]], coast: [[87, 14], null] } as Record<string, (number[] | null)[]>)[id];   // null: where you arrive
      console.log(id, SIZE.width, 'COST show', arg('show', '1'), await page.evaluate(`new Promise((done) => { const h = window.__host, p = h.player, s = window.__FEL_DEV__.scene, P = WebGL2RenderingContext.prototype, home = { x: p.pos.x, z: p.pos.z }, spots = ${JSON.stringify(spots)}; let n = 0, f = -240;
        for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[k]; P[k] = function (...a) { n++; return o.apply(this, a); }; }
        const at = (i) => { const q = spots[i] ? { x: spots[i][0], z: spots[i][1] } : home; p.pos.x = q.x; p.pos.z = q.z; p.pos.y = h.world.groundY(q.x, q.z) ?? p.pos.y; p.vel.x = p.vel.y = p.vel.z = 0; h.movement.reset(p.id); };
        const cam = s.activeCamera, out = spots.map(() => ({ draws: 0, meshes: 0, dir: 0 })); at(0);
        const look = s.onBeforeRenderObservable.add(() => { const a = Math.floor((f + 240) / 6) * Math.PI / 6, v = cam.position.clone(); cam.position.set(p.pos.x + Math.sin(a) * 6.5, p.pos.y + 3.4, p.pos.z + Math.cos(a) * 6.5); cam.setTarget(v.set(p.pos.x, p.pos.y + 1.2, p.pos.z)); cam.computeWorldMatrix(true); });
        const o = s.onAfterRenderObservable.add(() => { f++; if (f === 0) at(0); if (f === 72) at(1); const i = f >= 72 ? 1 : 0; if (f > 0 && f % 6 >= 3 && f % 72 > 6) { const w = out[i]; if (n > w.draws) { w.draws = n; w.dir = Math.floor(f / 6) % 12; } w.meshes = Math.max(w.meshes, s.getActiveMeshes().length); } n = 0; if (f < 144) return; s.onAfterRenderObservable.remove(o); s.onBeforeRenderObservable.remove(look); done(JSON.stringify(out)); }); })`));
      return;
    }
    for (const name of takes) {
      const t = TAKES[name];
      const shots = await page.evaluate(`new Promise((done) => {
        const h = window.__host, p = h.player, bag = h.world.actors.get('target.0') ?? { pos: { ...p.pos, z: p.pos.z - ${t.away} } }, script = ${JSON.stringify(t.script)}, keep = ${JSON.stringify(t.keep)}, out = [], ev = [];
        const s = window.__FEL_DEV__.scene, c = s.getEngine().getRenderingCanvas(), z = bag.pos.z + ${t.away};
        p.pos.x = bag.pos.x; p.pos.z = z; p.pos.y = h.world.groundY(p.pos.x, z) ?? p.pos.y; p.vel.x = p.vel.y = p.vel.z = 0; p.facingYaw = Math.PI; p.lock = null; h.movement.reset(p.id);
        for (const k of ['stamina', 'energy']) p.stats[k].cur = p.stats[k].max;
        const off = h.bus.on('damage', (e) => ev.push([f, e.targetId, e.outcome, Math.round(e.amount), e.via]));
        const cam = ${JSON.stringify(t.cam ?? null)}, camera = s.activeCamera, look = cam && s.onBeforeRenderObservable.add(() => { camera.position.set(bag.pos.x + cam[0], bag.pos.y + cam[1], bag.pos.z + cam[2]); camera.setTarget(camera.position.clone().set(bag.pos.x + cam[3], bag.pos.y + cam[4], bag.pos.z + cam[5])); camera.computeWorldMatrix(true); });
        let f = -45;   // the camera comes round first
        const o = s.onAfterRenderObservable.add(() => {
          if (++f === 0) { /* go */ }
          for (const [at, e] of script) if (at === f) window.__bus.emit(e);
          if (keep.includes(f)) out.push([f, c.toDataURL('image/jpeg', 0.9)]);
          if (f >= Math.max(...keep) + 25) { s.onAfterRenderObservable.remove(o); if (look) s.onBeforeRenderObservable.remove(look); off(); done({ out, ev }); }
        });
      })`) as { out: [number, string][]; ev: unknown[] };
      for (const [f, url] of shots.out) fs.writeFileSync(path.join(OUT, `${id}-${name}-${String(f).padStart(2, '0')}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
      console.log(id, name, JSON.stringify(shots.ev));
    }
    if (errors.length) console.log(id, 'ERRORS', errors.slice(0, 5));
  } finally { await browser.close(); server.kill(); }
}
await Promise.all(arg('places', 'venice,city,coast').split(',').map(place));
process.exit(0);
