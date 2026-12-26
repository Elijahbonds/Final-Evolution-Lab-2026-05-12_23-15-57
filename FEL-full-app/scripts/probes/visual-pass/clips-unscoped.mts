// CAVEAT (visual pass 1): this unscoped rig's POSES are not the game's (legs under the floor; the real stage disagrees).
// Trust only `list` and the key data (loop seam / key step). For pictures and measures use ./stage-strips.mts.
// VISUAL-PASS (2026-12-25, audit only): filmstrips and cheap measures of the authored clips (exercise loops and in-game moves),
// on ./clips-entry.ts (bundled by scripts/probes/hoops-gap/build.mjs, served with public/ by its serve.mjs). No Next, no database.
//   npx tsx scripts/probes/visual-pass/clips-unscoped.mts <outDir> list                      names.json (every registered clip) + demos.json (what the library shows)
//   npx tsx scripts/probes/visual-pass/clips-unscoped.mts <outDir> sweep <tag> <clip…|@file>  per clip: the keys' loop seam and worst step, and 8 drawn
//                                                                                   samples: lowest toe / ankle / hand / head / hips, knee direction
//   npx tsx scripts/probes/visual-pass/clips-unscoped.mts <outDir> strip <tag> <clip…|@file>  per clip: 8 frames from the side and from the front, a dense
//                                                                                   pass (every 2nd frame) for planted-foot slide and pops, and
//                                                                                   sheets of 4 clips: <outDir>/<tag>-NN.png
// Controls, always measured first: idle_stand (the standing heights everything is compared with) and ex_squat (feet planted,
// knees forward: fixes the knee-direction sign; its planted slide should read ~0); `run` is the slide measure's positive control.
// env: PORT (3617)  REBUILD=1
import { chromium, type Page } from 'playwright-core';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';
import { sheet } from './lib.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const [outArg, job = 'list', tag = 'clips', ...rest] = process.argv.slice(2);
const OUT = path.resolve(outArg ?? '/tmp/visual-pass');
const PORT = Number(process.env.PORT ?? 3617);
const SITE = path.join(OUT, 'site-clips');
fs.mkdirSync(OUT, { recursive: true });
const clipsArg = rest.flatMap((a) => (a.startsWith('@') ? fs.readFileSync(a.slice(1), 'utf8').split(/\s+/).filter(Boolean) : [a]));

if (!fs.existsSync(path.join(SITE, 'clips.js')) || process.env.REBUILD === '1')
  execFileSync(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/build.mjs'), SITE, 'clips', '--dev'], { env: { ...process.env, ENTRY: '../visual-pass/clips-entry.ts' }, stdio: 'inherit' });
const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
const stop = () => { try { server.kill(); } catch { /* gone */ } };
process.on('exit', stop);
const base = `http://127.0.0.1:${PORT}/clips.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function open(w: number, h: number): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 200)));
  await page.goto(base);
  await page.waitForFunction(() => !!(window as unknown as { __VP?: unknown }).__VP || !!(window as unknown as { __err?: string }).__err, null, { timeout: 600000 });
  const err = await page.evaluate(() => (window as unknown as { __err?: string }).__err ?? null);
  if (err) throw new Error(err);
  return page;
}
const vp = <T,>(page: Page, js: string) => page.evaluate(`(async () => { const V = window.__VP; return ${js}; })()`) as Promise<T>;

type P3 = [number, number, number];
type Pose = Record<string, P3 | null>;
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: P3) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: P3): P3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** knee: its bend (degrees, 180 = straight) and how far it sits in FRONT of the hip-ankle line, body-relative (m; sign fixed by the squat) */
function knee(p: Pose, side: 'Left' | 'Right', sign: number): { bend: number; fwd: number } | null {
  const hip = p[`${side}UpLeg`], kn = p[`${side}Leg`], an = p[`${side}Foot`], hl = p.LeftUpLeg, hr = p.RightUpLeg, hips = p.Hips, sp = p.Spine;
  if (!hip || !kn || !an || !hl || !hr || !hips || !sp) return null;
  const u = sub(hip, kn), v = sub(an, kn);
  const bend = (Math.acos(Math.max(-1, Math.min(1, dot(u, v) / ((len(u) * len(v)) || 1)))) * 180) / Math.PI;
  const fwdAxis = norm(cross(sub(hr, hl), sub(sp, hips)));
  const line = norm(sub(an, hip)); const rel = sub(kn, hip); const along = dot(rel, line);
  const off = sub(rel, [line[0] * along, line[1] * along, line[2] * along]);
  return { bend, fwd: dot(off, fwdAxis) * sign };
}

let standing: { toe: number; foot: number } = { toe: 0, foot: 0 };
let kneeSign = 1;
async function controls(page: Page): Promise<Record<string, unknown>> {
  await vp(page, `V.clip('idle_stand')`);
  const idle = (await vp<Pose>(page, `V.at(0.3)`))!;
  standing = { toe: Math.min(idle.LeftToeBase![1], idle.RightToeBase![1]), foot: Math.min(idle.LeftFoot![1], idle.RightFoot![1]) };
  const sq = await vp<{ ok: boolean; from: number; to: number }>(page, `V.clip('ex_squat')`);
  let deepest: Pose | null = null;
  for (let i = 0; i < 8; i++) { const p = (await vp<Pose>(page, `V.at(${i / 8})`))!; if (!deepest || p.Hips![1] < deepest.Hips![1]) deepest = p; }
  const k = knee(deepest!, 'Left', 1)!;
  kneeSign = k.fwd >= 0 ? 1 : -1;
  const c = { standingToeY: standing.toe, standingAnkleY: standing.foot, idleHead: idle.Head![1], squat: sq, squatDeepHips: deepest!.Hips![1], squatKneeBend: Math.round(k.bend), squatKneeFwdRaw: r3(k.fwd), kneeSign };
  console.log('controls', JSON.stringify(c));
  return c;
}

function reading(samples: Pose[]): Record<string, unknown> {
  const minY = (n: string) => Math.min(...samples.map((s) => s[n]?.[1] ?? 9));
  const toe = Math.min(minY('LeftToeBase'), minY('RightToeBase')), foot = Math.min(minY('LeftFoot'), minY('RightFoot'));
  let kneeBack = 0, kneeBackAt = -1;
  samples.forEach((s, i) => { for (const side of ['Left', 'Right'] as const) { const k = knee(s, side, kneeSign); if (k && k.bend < 150 && k.fwd < kneeBack) { kneeBack = k.fwd; kneeBackAt = i; } } });
  const hipsXZ = samples.map((s) => s.Hips!);
  const travel = Math.max(...hipsXZ.map((h) => Math.hypot(h[0] - hipsXZ[0][0], h[2] - hipsXZ[0][2])));
  return { toeMin: r3(toe), ankleMin: r3(foot), toeSink: r3(Math.max(0, standing.toe - toe)), ankleSink: r3(Math.max(0, standing.foot - foot)), handMin: r3(Math.min(minY('LeftHand'), minY('RightHand'))), headMin: r3(minY('Head')), hipsMin: r3(minY('Hips')), hipsMax: r3(Math.max(...samples.map((s) => s.Hips![1]))), kneeBack: r3(kneeBack), kneeBackAt, travel: r3(travel) };
}

if (job === 'list') {
  const page = await open(320, 360);
  const names = await vp<string[]>(page, `V.names()`); const demos = await vp<unknown[]>(page, `V.demos()`); const bones = await vp<string[]>(page, `V.bones()`);
  fs.writeFileSync(path.join(OUT, 'names.json'), JSON.stringify({ bones, names }, null, 1)); fs.writeFileSync(path.join(OUT, 'demos.json'), JSON.stringify(demos, null, 1));
  console.log('bones', bones.length, bones.join(' ')); console.log('clips', names.length, 'demo loops', demos.length);
}

if (job === 'sweep') {
  const page = await open(200, 220);
  const ctl = await controls(page);
  const rows: Record<string, unknown>[] = [];
  const file = path.join(OUT, `sweep-${tag}.json`);
  for (const [i, clip] of clipsArg.entries()) {
    try {
      const c = await vp<{ ok: boolean; from: number; to: number; prop: string | null }>(page, `V.clip(${JSON.stringify(clip)})`);
      if (!c.ok) { rows.push({ clip, ok: false }); continue; }
      const keys = await vp<Record<string, unknown>>(page, `V.keys(${JSON.stringify(clip)})`);
      const samples: Pose[] = [];
      for (let k = 0; k < 8; k++) samples.push((await vp<Pose>(page, `V.at(${k / 8}, 2)`))!);
      rows.push({ clip, ok: true, sec: r3((c.to - c.from) / 30), prop: c.prop, ...keys, ...reading(samples) });
    } catch (e) { rows.push({ clip, ok: false, error: String(e).slice(0, 160) }); }
    if (i % 25 === 0) { console.log(i, '/', clipsArg.length, clip); fs.writeFileSync(file, JSON.stringify({ controls: ctl, rows }, null, 1)); }
  }
  fs.writeFileSync(file, JSON.stringify({ controls: ctl, rows }, null, 1));
  console.log('wrote', file, rows.length);
}

if (job === 'strip') {
  const TW = 400, TH = 450, N = 8;
  const page = await open(TW, TH);
  const ctl = await controls(page);
  const shots = path.join(OUT, `strip-${tag}`); fs.mkdirSync(shots, { recursive: true });
  const rows: Record<string, unknown>[] = [];
  const tiles: [string, string][] = [];
  for (const clip of clipsArg) {
    try {
      const c = await vp<{ ok: boolean; from: number; to: number; prop: string | null }>(page, `V.clip(${JSON.stringify(clip)})`);
      if (!c.ok) { rows.push({ clip, ok: false }); console.log(clip, 'NOT BUILT'); continue; }
      const frames = Math.max(1, Math.round(c.to - c.from));
      // the dense pass: every 2nd frame, the whole loop and its wrap
      const dense: Pose[] = [];
      const steps = Math.min(90, Math.ceil(frames / 2));
      for (let k = 0; k <= steps; k++) dense.push((await vp<Pose>(page, `V.at(${k / steps}, 1)`))!);
      const dt = frames / steps / 30;
      let slide = 0, slideMax = 0, pop = 0, popJoint = '', popAt = 0;
      for (let k = 1; k < dense.length; k++) {
        for (const side of ['Left', 'Right'] as const) {
          const a = dense[k - 1][`${side}ToeBase`]!, b = dense[k][`${side}ToeBase`]!;
          if (a[1] < standing.toe + 0.02 && b[1] < standing.toe + 0.02) { const d = Math.hypot(b[0] - a[0], b[2] - a[2]); slide += d; slideMax = Math.max(slideMax, d / dt); }
        }
        for (const j of Object.keys(dense[k])) { const a = dense[k - 1][j], b = dense[k][j]; if (!a || !b) continue; const v = len(sub(b, a)) / dt; if (v > pop) { pop = v; popJoint = j; popAt = k / steps; } }
      }
      // the loop seam as drawn: the last frame against the first, with the hips' travel taken out
      const f0 = dense[0], f1 = dense[dense.length - 1]; let seam = 0, seamJoint = '';
      for (const j of Object.keys(f0)) { const a = f0[j], b = f1[j]; if (!a || !b || !f0.Hips || !f1.Hips) continue; const d = len(sub(sub(b, f1.Hips), sub(a, f0.Hips))); if (d > seam) { seam = d; seamJoint = j; } }
      const all = dense.flatMap((p) => Object.values(p).filter(Boolean) as P3[]);
      const mn: P3 = [Math.min(...all.map((p) => p[0])), Math.min(0, ...all.map((p) => p[1])), Math.min(...all.map((p) => p[2]))];
      const mx: P3 = [Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1])) + 0.2, Math.max(...all.map((p) => p[2]))];
      const cy = (mn[1] + mx[1]) / 2, cx = (mn[0] + mx[0]) / 2, cz = (mn[2] + mx[2]) / 2;
      const t = Math.tan(0.35), aspect = TW / TH;
      const fit = (wide: number) => Math.max(((mx[1] - mn[1]) / 2 / t) / 0.82, ((wide + 0.7) / 2 / (t * aspect)) / 0.9, 2.2);
      const keys = await vp<Record<string, unknown>>(page, `V.keys(${JSON.stringify(clip)})`);
      const row = { clip, ok: true, sec: r3(frames / 30), prop: c.prop, ...keys, ...reading(dense), plantedSlideM: r3(slide), plantedSlideMaxMps: r3(slideMax), popMps: r3(pop), popJoint, popAt: r3(popAt), drawnSeamM: r3(seam), drawnSeamJoint: seamJoint };
      rows.push(row);
      for (const [vname, yaw, wide] of [['side', 90, mx[2] - mn[2]], ['front', 0, mx[0] - mn[0]]] as const) {
        await vp(page, `V.view(${yaw}, ${fit(wide)}, ${cy}, false, ${cx}, ${cz})`);
        for (let k = 0; k < N; k++) {
          await vp(page, `V.at(${k / N}, 3)`);
          const f = path.join(shots, `${clip}-${vname}-${k}.png`);
          await page.screenshot({ path: f });
          tiles.push([`${clip} · ${vname} · ${Math.round((k / N) * 100)}%`, f]);
        }
      }
      console.log(clip, JSON.stringify(row));
    } catch (e) { rows.push({ clip, ok: false, error: String(e).slice(0, 200) }); console.log(clip, 'ERROR', String(e).slice(0, 200)); }
    fs.writeFileSync(path.join(OUT, `strip-${tag}.json`), JSON.stringify({ controls: ctl, rows }, null, 1));
  }
  const per = 4 * 2 * N;   // 4 clips a sheet: 8 rows of 8
  for (let i = 0, n = 1; i < tiles.length; i += per, n++) sheet(path.join(OUT, `${tag}-${String(n).padStart(2, '0')}.png`), tiles.slice(i, i + per), N, `${TW}x${TH}`);
}
await browser.close();
stop();
