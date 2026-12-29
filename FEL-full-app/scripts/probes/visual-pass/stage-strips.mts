// VISUAL-PASS (2026-12-25, audit only): filmstrips and measures of the loops a person is SHOWN — on the REAL exercise stage
// (components/library/exercise-stage.tsx through scripts/probes/_library-anatomy-entry.tsx #stage, a development bundle, so the
// stage publishes window.__FEL_LIBRARY_STAGE__ { scene, hero, cam }). The same bundle call as scripts/probes/_library-anatomy.mts;
// served with public/ by scripts/probes/hoops-gap/serve.mjs. No Next, no database. The guest's body (the male kit).
//
// Why not ./clips-entry.ts: that plain unscoped page draws the floor loops with the legs under the floor (the squat's toes
// at -0.23 m), and the real stage does not (control: scripts/probes/_library-anatomy.mts sheet ex_squat ex_pushup). Its
// floor numbers are not the game's; only its key data (./clips-unscoped.mts sweep: loop seam, largest key step) is used.
//
//   npx tsx scripts/probes/visual-pass/stage-strips.mts <outDir> <tag> <clip…|@file>     (env PORT 3623, REBUILD=1, SHEETS=0)
// Per clip: a dense pass (up to 40 samples over the loop) for the lowest toe / hand / head against the standing heights,
// planted-foot slide, the largest joint speed (a pop), the drawn loop seam (last frame against first, hips' travel taken out),
// and WHICH BODY MESHES ARE NOT DRAWN (frustum-culled) at each sample; then 8 frames from the side and 8 from the front.
// Sheets of 4 clips: <outDir>/<tag>-NN.png. Controls first: idle_stand (standing heights) and ex_squat (must move: hips
// travel > 0.3 m; planted slide ~0; toes at standing height).
import { chromium, type Page } from 'playwright-core';
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';
import { sheet } from './lib.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const [outArg, tag = 'strips', ...rest] = process.argv.slice(2);
const OUT = path.resolve(outArg ?? '/tmp/visual-pass');
const PORT = Number(process.env.PORT ?? 3623);
// VISUAL-PASS-3: SCOPE=<modeId> builds the SAME stage with its scene stamped as that mode's instead of 'library', so the clips the
// library scope refuses (combat, dunk) are owned and drawn by the real stage: its floor, camera, body and animator, nothing else
// changed. The stamp is swapped in the BUNDLE only (an esbuild load hook on exercise-stage.tsx); the repo's file is not touched.
// 'carnival' owns hoops + dunk + board + combat + soccer. Control: a clip both scopes play (run, jumpshot, bball_spin) must read
// the same in both. BODY=female|scan|male answers the stage's hero-body read (the entry's own ?body= switch): rig only, no Profile.
const SCOPE = process.env.SCOPE ?? '';
const BODY = process.env.BODY ?? '';
const SITE = path.join(OUT, SCOPE ? `site-stage-${SCOPE}` : 'site-stage');
fs.mkdirSync(SITE, { recursive: true });
const clips = rest.flatMap((a) => (a.startsWith('@') ? fs.readFileSync(a.slice(1), 'utf8').split(/\s+/).filter(Boolean) : [a]));

if (!fs.existsSync(path.join(SITE, 'rig.js')) || process.env.REBUILD === '1') {
  await build({
    entryPoints: [path.join(APP, 'scripts/probes/_library-anatomy-entry.tsx')], bundle: true, outdir: SITE, entryNames: 'rig', format: 'esm', splitting: true, platform: 'browser',
    jsx: 'automatic', define: { 'process.env.NODE_ENV': '"development"' }, tsconfig: path.join(APP, 'tsconfig.json'), logLevel: 'error', absWorkingDir: APP,
    banner: { js: 'var process = globalThis.process || { env: { NODE_ENV: "development" } };' },
    loader: { '.png': 'empty', '.jpg': 'empty', '.svg': 'empty', '.woff2': 'empty', '.glb': 'empty', '.wasm': 'empty' },
    plugins: process.env.PLANT_NONE === '1' ? [{ name: 'plant-none', setup(b) { b.onLoad({ filter: /lib\/babylon\/anim\/FootPlanting\.ts$/ }, (a) => {
      // PLANT_NONE=1: the stage with no foot planting at all (the layer's own dev switch, forced), the clip as authored
      const src = fs.readFileSync(a.path, 'utf8'); const off = 'export const PLANT_OFF = ';
      if (!src.includes(off)) throw new Error('stage-strips: PLANT_OFF moved in FootPlanting.ts');
      return { contents: src.replace(off, 'export const PLANT_OFF = true || '), loader: 'ts' };
    }); } }] : process.env.PLANT_DOWN === '1' ? [{ name: 'plant-down', setup(b) { b.onLoad({ filter: /lib\/babylon\/anim\/FootPlanting\.ts$/ }, (a) => {
      // LIBRARY (2026-12-27): PLANT_DOWN=1 builds the stage with `anim.plantDownOff` on, in the BUNDLE only (use its own outDir)
      const src = fs.readFileSync(a.path, 'utf8'); const off = 'export const PLANT_DOWN_OFF_ON = 0;';
      if (!src.includes(off)) throw new Error('stage-strips: PLANT_DOWN_OFF_ON moved in FootPlanting.ts');
      return { contents: src.replace(off, 'export const PLANT_DOWN_OFF_ON = 1;'), loader: 'ts' };
    }); } }] : SCOPE ? [{ name: 'vp-scope', setup(b) { b.onLoad({ filter: /components\/library\/exercise-stage\.tsx$/ }, (a) => {
      const src = fs.readFileSync(a.path, 'utf8'); const stamp = ".felModeId = 'library';";
      if (!src.includes(stamp)) throw new Error('stage-strips: the library stamp moved in exercise-stage.tsx');
      return { contents: src.replace(stamp, `.felModeId = ${JSON.stringify(SCOPE)};`), loader: 'tsx' };
    }); } }] : [],
  });
  fs.writeFileSync(path.join(SITE, 'index.html'), '<!doctype html><html class="dark"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;height:100%;background:#07070d}#root,#root div{width:100%;height:100%}canvas{width:100%;height:100%;display:block}</style></head><body><div id="root"></div><script type="module" src="/rig.js"></script></body></html>');
}
const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
const stop = () => { try { server.kill(); } catch { /* gone */ } };
process.on('exit', stop);
const base = `http://127.0.0.1:${PORT}/index.html${BODY ? `?body=${BODY}` : ''}`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

const TW = 400, TH = 450, N = 8;
// FRACS=0.05,0.1,…: the eight pictures at these fractions of the loop instead of every eighth (a long loop's short move falls between eighths)
const FRACS = process.env.FRACS?.split(',').map(Number);
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page: Page = await browser.newPage({ viewport: { width: TW, height: TH }, deviceScaleFactor: 1 });
await page.addInitScript('window.__name = window.__name || function (f) { return f; }');
page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 200)));
const refused: string[] = [];
page.on('console', (m) => { const t = m.text(); if (/FEL-LIBRARY|refus|not in scope|outside/i.test(t)) refused.push(t.slice(0, 160)); });
await page.goto(`${base}#stage:idle_stand`);
await page.waitForFunction(() => document.querySelector('[data-testid="exercise-stage"]')?.getAttribute('data-state') === 'ready', undefined, { timeout: 600000 });
await page.waitForTimeout(600);

// in the page: freeze the started group named `clip` at `frac`, wait two drawn frames, read the joints and the undrawn meshes
const AT = `async (clip, frac) => {
  const st = window.__FEL_LIBRARY_STAGE__; const sc = st.scene;
  // VISUAL-PASS-2: a court clip may be REPLACED by the player's capture (another group, another name) and the idle may still be
  // easing out: freezing only the group named for the clip left the one that drives the body running (pass 1's out-of-order hoops
  // strips). Every started group but the idle is put on the same fraction and paused; the first of them is the one reported.
  const named = sc.animationGroups.find((x) => x.name === clip && x.isStarted) ?? sc.animationGroups.find((x) => x.name === clip);
  if (!named) return null;
  const live = sc.animationGroups.filter((x) => x.isStarted && (clip === 'idle_stand' || x.name !== 'idle_stand'));
  if (!live.includes(named)) live.unshift(named);
  for (const x of live) { x.goToFrame(x.from + (x.to - x.from) * frac); x.pause(); }
  const g = named;
  await new Promise((r) => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(r)), 220));   // the animator settles on the frame (the library rig waits 250 ms)
  const out = { joints: {}, culled: [], from: g.from, to: g.to, live: live.map((x) => x.name) };
  for (const b of st.hero.skeleton.bones) { const p = b.getTransformNode() ? b.getTransformNode().getAbsolutePosition() : b.getAbsolutePosition(st.hero.meshes[0]); out.joints[b.name] = [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)]; }
  // Babylon's own cull test (a skinned mesh's box is its bind pose's unless it is refreshed)
  for (const m of st.hero.meshes) if (m.isEnabled() && m.isVisible && m.getTotalVertices() > 0 && !m.alwaysSelectAsActiveMesh && !m.isInFrustum(sc.frustumPlanes)) out.culled.push(m.name);
  return out;
}`;
const at = (clip: string, frac: number) => page.evaluate(`(${AT})(${JSON.stringify(clip)}, ${frac})`) as Promise<{ joints: Record<string, [number, number, number]>; culled: string[]; from: number; to: number } | null>;
const setClip = async (clip: string) => { await page.evaluate((c) => (window as unknown as { __rigSetClip(c: string): void }).__rigSetClip(c), clip); await page.waitForTimeout(1300); };
const view = (yaw: number, r: number, x: number, y: number, z: number) => page.evaluate(([yw, rr, tx, ty, tz]) => {
  const st = (window as unknown as { __FEL_LIBRARY_STAGE__: { cam: { alpha: number; beta: number; radius: number; lowerRadiusLimit: number; upperRadiusLimit: number; target: { set(x: number, y: number, z: number): void } }; scene: { getEngine(): { getRenderingCanvas(): HTMLCanvasElement } } } }).__FEL_LIBRARY_STAGE__;
  st.scene.getEngine().getRenderingCanvas().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));   // "the player turned it": the stage stops easing to its own framing
  st.cam.lowerRadiusLimit = 1; st.cam.upperRadiusLimit = 14;
  st.cam.alpha = Math.PI / 2 - (yw * Math.PI) / 180; st.cam.beta = 1.42; st.cam.radius = rr; st.cam.target.set(tx, ty, tz);
}, [yaw, r, x, y, z]);

type P3 = [number, number, number];
const len = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const r3 = (x: number) => Math.round(x * 1000) / 1000;

await setClip('idle_stand');
const idle = (await at('idle_stand', 0.3))!;
const stand = { toe: Math.min(idle.joints.LeftToeBase[1], idle.joints.RightToeBase[1]), hand: Math.min(idle.joints.LeftHand[1], idle.joints.RightHand[1]), head: idle.joints.Head[1] };
console.log('control idle_stand', JSON.stringify(stand), 'culled', idle.culled.join(',') || 'none');

const rows: Record<string, unknown>[] = [];
const tiles: [string, string][] = [];
const shots = path.join(OUT, `strip-${tag}`); fs.mkdirSync(shots, { recursive: true });
for (const clip of ['ex_squat', ...clips.filter((c) => c !== 'ex_squat')]) {
  try {
    const before = refused.length;
    await setClip(clip);
    await at(clip, 0);   // the first freeze lands while the stage is still easing in from the last loop: read it twice, keep the second
    const first = await at(clip, 0);
    if (!first) { rows.push({ clip, ok: false, why: refused.slice(before).join(' | ') || 'no such group on the stage (outside the library scope)' }); console.log(clip, 'NOT PLAYED'); continue; }
    const frames = Math.max(1, first.to - first.from);
    const steps = Math.min(40, Math.max(8, Math.ceil(frames / 2)));
    const dense = [first];
    for (let k = 1; k <= steps; k++) dense.push((await at(clip, k / steps))!);
    // DUMP=1: every sample's joints, to compare builds (the planter off, as shipped, with a knob on) pose for pose
    if (process.env.DUMP === '1') fs.writeFileSync(path.join(OUT, `dump-${clip}.json`), JSON.stringify(dense.map((d) => d.joints)));
    const dt = frames / steps / 30;
    let slide = 0, pop = 0, popJoint = '', popAt = 0;
    const culled = new Map<string, number>();
    for (const [k, s] of dense.entries()) {
      for (const m of s.culled) culled.set(m, (culled.get(m) ?? 0) + 1);
      if (!k) continue;
      for (const side of ['Left', 'Right']) { const a = dense[k - 1].joints[`${side}ToeBase`], b = s.joints[`${side}ToeBase`]; if (a[1] < stand.toe + 0.02 && b[1] < stand.toe + 0.02) slide += Math.hypot(b[0] - a[0], b[2] - a[2]); }
      for (const j of Object.keys(s.joints)) { const v = len(s.joints[j], dense[k - 1].joints[j]) / dt; if (v > pop) { pop = v; popJoint = j; popAt = k / steps; } }
    }
    const f0 = dense[0].joints, f1 = dense[dense.length - 1].joints;
    let seam = 0, seamJoint = '';
    for (const j of Object.keys(f0)) { const d = Math.hypot((f1[j][0] - f1.Hips[0]) - (f0[j][0] - f0.Hips[0]), (f1[j][1] - f1.Hips[1]) - (f0[j][1] - f0.Hips[1]), (f1[j][2] - f1.Hips[2]) - (f0[j][2] - f0.Hips[2])); if (d > seam) { seam = d; seamJoint = j; } }
    const all = dense.flatMap((s) => Object.values(s.joints));
    const mn = [0, 1, 2].map((i) => Math.min(...all.map((p) => p[i]))), mx = [0, 1, 2].map((i) => Math.max(...all.map((p) => p[i])));
    mn[1] = Math.min(0, mn[1]); mx[1] += 0.2;
    const minOf = (...names: string[]) => Math.min(...dense.flatMap((s) => names.map((n) => s.joints[n][1])));
    const hipsY = dense.map((s) => s.joints.Hips[1]);
    const row = {
      clip, ok: true, sec: r3(frames / 30), samples: dense.length,
      toeMin: r3(minOf('LeftToeBase', 'RightToeBase')), toeBelowStanding: r3(Math.max(0, stand.toe - minOf('LeftToeBase', 'RightToeBase'))), handMin: r3(minOf('LeftHand', 'RightHand')), headMin: r3(minOf('Head')),
      hipsRange: r3(Math.max(...hipsY) - Math.min(...hipsY)), travel: r3(Math.max(...dense.map((s) => Math.hypot(s.joints.Hips[0] - f0.Hips[0], s.joints.Hips[2] - f0.Hips[2])))),
      plantedSlideM: r3(slide), popMps: r3(pop), popJoint, popAt: r3(popAt), drawnSeamM: r3(seam), drawnSeamJoint: seamJoint,
      popTrack: dense.map((d) => d.joints[popJoint].map(r3)).filter((_, k) => k < 4 || k > dense.length - 4),
      culled: [...culled.entries()].map(([m, n]) => `${m.replace(/_c\d+$/, '')}:${n}/${dense.length}`),
    };
    rows.push(row);
    console.log(clip, JSON.stringify(row));
    if (process.env.SHEETS !== '0') {
      const t = Math.tan(0.4), aspect = TW / TH;   // the stage camera's fov is Babylon's default 0.8
      const fit = (wide: number) => Math.max(((mx[1] - mn[1]) / 2 / t) / 0.8, ((wide + 0.7) / 2 / (t * aspect)) / 0.9, 2.0);
      for (const [vname, yaw, wide] of [['side', 90, mx[2] - mn[2]], ['front', 0, mx[0] - mn[0]]] as const) {
        await view(yaw, fit(wide), (mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2);
        for (let k = 0; k < N; k++) { await at(clip, FRACS?.[k] ?? k / N); const f = path.join(shots, `${clip}-${vname}-${k}.png`); await page.screenshot({ path: f }); tiles.push([`${clip} · ${vname} · ${Math.round((k / N) * 100)}%`, f]); }
      }
    }
  } catch (e) { rows.push({ clip, ok: false, error: String(e).slice(0, 200) }); console.log(clip, 'ERROR', String(e).slice(0, 200)); }
  fs.writeFileSync(path.join(OUT, `strip-${tag}.json`), JSON.stringify({ standing: stand, rows }, null, 1));
}
const per = 4 * 2 * N;
for (let i = 0, n = 1; i < tiles.length; i += per, n++) sheet(path.join(OUT, `${tag}-${String(n).padStart(2, '0')}.png`), tiles.slice(i, i + per), N, `${TW}x${TH}`);
await browser.close();
stop();
