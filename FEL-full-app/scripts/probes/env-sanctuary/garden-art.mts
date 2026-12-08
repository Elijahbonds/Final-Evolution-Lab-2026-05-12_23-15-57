// env-sanctuary — the Sanctuary's look pass rig (lane/env-sanctuary, 2026-12-05; docs/PLAN-ART-10PHASE.md "The Sanctuary").
// Read-only: no feel value is stored, nothing is written but JPGs and a JSON in OUT.
//
// It bundles the real garden (scripts/probes/sanctuary/garden-entry.ts: MODES.sanctuary through runMode → ModeHarness) with
// esbuild, serves it with the hoops-gap static server (+ the app's public/) on this lane's port (3951, docs/LANES.md), and runs it
// in SwiftShader Chromium:
//
//   JOB=shots    per profile (desktop 1280×720 DPR 1; phone 390×844 DPR 3, touch, the mobile tier), one load, the player walked to
//                the key spots (the gate, the plaza, the pond, the shelter); at each the game's own camera is FROZEN (the harness loop
//                stopped, Babylon's animations held) and the SAME frame is rendered three times through the lane's runtime switch
//                (window.__FEL_ART_SANCTUARY__.set): ON, OFF, ON. Writes <profile>-<spot>-{on,off,on2}.png and the evidence JPG
//                <profile>-<spot>.jpg (left = OFF = today's look, right = ON), and reports the pixel difference on→on2 (must be
//                ~0: the switch restores itself) and off→on (the change). Without the hook (a base build) it writes the one frame.
//   JOB=budget   the phone (upright and sideways), RUNS (3) runs per side and per setting, interleaved: every Art · Sanctuary knob
//                at its shipped value (after) and every one at 0 (before). Per run the worst frame's draw calls and active meshes
//                over a 20 s walk, the texture MB (every map as RGBA8, the rows' basis; and at its GPU format's rate), the live
//                particles, the skinned bodies (people), and the frame-time p50/p95.
//
//   PORT=3951 OUT=<dir> /home/user/wt/gate-run.sh 900 npx tsx scripts/probes/env-sanctuary/garden-art.mts
//   env: JOB=shots|budget, PROFILES=desktop,phone (shots) / up,side (budget), RUNS=3, OFF_FEEL=<json> (the "before" knobs)
//   --selftest: the pixel-difference maths on two known buffers (the control).
//
// SwiftShader rasterises on the CPU: the frame times are the rig's, not a phone's; the counts are the scene's own.
import { chromium, type Browser, type Page } from 'playwright-core';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromiumExe } from '../_chromium.mts';
import * as sbNs from '../../../lib/babylon/core/skinnedBodies.ts';
import * as tbNs from '../../../lib/babylon/core/textureBytes.ts';

const { SKINNED_BODY_GROUPS_JS } = ((sbNs as unknown as { default?: typeof sbNs }).default ?? sbNs);
const { TEXTURE_BYTES_JS } = ((tbNs as unknown as { default?: typeof tbNs }).default ?? tbNs);

/** Pure: mean absolute difference per channel (0–255) and the share of pixels whose largest channel moved more than `tol`. */
export function pixelDiff(a: Uint8Array, b: Uint8Array, channels = 3, tol = 8): { mean: number; changed: number } {
  if (a.length !== b.length) return { mean: 255, changed: 1 };
  let sum = 0, changed = 0;
  const n = a.length / channels;
  for (let i = 0; i < a.length; i += channels) {
    let worst = 0;
    for (let c = 0; c < Math.min(3, channels); c++) { const d = Math.abs(a[i + c] - b[i + c]); sum += d; if (d > worst) worst = d; }
    if (worst > tol) changed++;
  }
  return { mean: +(sum / (n * Math.min(3, channels))).toFixed(3), changed: +(changed / n).toFixed(4) };
}

if (process.argv[2] === '--selftest') {
  const a = new Uint8Array(4 * 3).fill(100), b = new Uint8Array(4 * 3).fill(100);
  b[0] = 160; b[1] = 160; b[2] = 160;   // one pixel of four moved by 60 on every channel
  const same = pixelDiff(a, a), one = pixelDiff(a, b);
  const ok = same.mean === 0 && same.changed === 0 && one.changed === 0.25 && Math.abs(one.mean - 15) < 1e-9 && pixelDiff(a, new Uint8Array(3)).mean === 255;
  console.log(ok ? 'SELFTEST PASS (3 checks)' : `SELFTEST FAIL ${JSON.stringify({ same, one })}`);
  process.exit(ok ? 0 : 1);
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = process.env.OUT ?? '/tmp/env-sanctuary';
const PORT = Number(process.env.PORT ?? 3951);
const JOB = process.env.JOB ?? 'shots';
const RUNS = Number(process.env.RUNS ?? 3);
const OFF_FEEL = process.env.OFF_FEEL ?? '{"art.sanctuaryLight":0,"art.sanctuaryGround":0,"art.sanctuaryDressing":0,"art.sanctuaryLife":0,"art.sanctuarySound":0}';
const SITE = path.join(OUT, 'site');
fs.mkdirSync(SITE, { recursive: true });

const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
await esbuild.build({
  absWorkingDir: APP, entryPoints: [path.join(APP, 'scripts/probes/sanctuary/garden-entry.ts')], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020',
  tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"' },
  banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' },
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 'garden.js'),
});
fs.writeFileSync(path.join(SITE, 'garden.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}canvas{width:100%;height:100%;display:block}#card{display:none}</style></head><body><canvas id="c"></canvas><div id="card"></div><script src="garden.js"></script></body></html>');
console.log('bundle', (fs.statSync(path.join(SITE, 'garden.js')).size / 1e6).toFixed(1), 'MB');

const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
console.log('server pid', server.pid);
const stop = () => { try { server.kill(); } catch { /* gone */ } };
process.on('exit', stop);
const base = `http://127.0.0.1:${PORT}/garden.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

const INIT = `(() => { const st = window.setTimeout.bind(window); window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a); })()`;
const STATS = `(async () => { const d = window.__FEL_DEV__; const s = d.scene; const e = s.getEngine(); window.__SI = window.__SI || d.instrument();
  const draws = await new Promise((r) => requestAnimationFrame(() => r(e._drawCalls.current)));
  let parts = 0; for (const p of s.particleSystems) parts += p.getActiveCount ? p.getActiveCount() : 0;
  return { draws, active: s.getActiveMeshes().length, parts }; })()`;
const SNAP = `(() => { const scene = window.__FEL_DEV__.scene; const engine = scene.getEngine(); const cache = engine._internalTexturesCache || [];
  const RT = new Set([5, 6, 12, 14]); let texB = 0, gpuB = 0;
  for (const t of cache) { if (RT.has(t.source)) continue; texB += t.width * t.height * 4 * (t.generateMipMaps ? 1.33 : 1) * (t.isCube ? 6 : 1); gpuB += (${TEXTURE_BYTES_JS})(t); }
  const bodies = (${SKINNED_BODY_GROUPS_JS})(scene).length;
  return { texMb: +(texB / 1048576).toFixed(1), texGpuMb: +(gpuB / 1048576).toFixed(1), bodies, meshesTotal: scene.meshes.length, materials: scene.materials.length,
    tier: scene.metadata && scene.metadata.felTier, art: window.__FEL_ART_SANCTUARY__ ? window.__FEL_ART_SANCTUARY__.stats() : null }; })()`;

type Profile = { name: string; viewport: { width: number; height: number }; dpr: number; phone: boolean };
const PROFILES: Record<string, Profile> = {
  desktop: { name: 'desktop', viewport: { width: 1280, height: 720 }, dpr: 1, phone: false },
  phone: { name: 'phone', viewport: { width: 390, height: 844 }, dpr: 3, phone: true },
  up: { name: 'up', viewport: { width: 390, height: 844 }, dpr: 3, phone: true },
  side: { name: 'side', viewport: { width: 844, height: 390 }, dpr: 3, phone: true },
};

async function open(browser: Browser, query: string, p: Profile, cpu: number): Promise<{ page: Page; close: () => Promise<void>; errors: string[]; moveSec: number | null }> {
  const ctx = await browser.newContext({ viewport: p.viewport, deviceScaleFactor: p.dpr, isMobile: p.phone, hasTouch: p.phone });
  const page = await ctx.newPage();
  await page.addInitScript(INIT);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await page.goto(`${base}?${query}`, { timeout: 180000 });
  let moveSec: number | null = null;
  try {
    await page.waitForFunction(() => { const w = window as unknown as { __ttfp?: number; __err?: string }; return !!w.__ttfp || !!w.__err; }, null, { timeout: 300000 });
    moveSec = await page.evaluate('window.__ttfp ? window.__ttfp / 1000 : null') as number | null;
    const err = await page.evaluate('window.__err ?? null');
    if (err) errors.push(String(err));
  } catch { errors.push('timeout waiting for the first playing frame'); }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  return { page, close: () => ctx.close(), errors, moveSec };
}

async function walkTo(page: Page, x: number, z: number, maxSec: number, sample?: () => Promise<void>, near = 1.5): Promise<boolean> {
  const t0 = Date.now();
  await page.evaluate(`window.__drive({ x: ${x}, z: ${z} })`);
  try {
    while ((Date.now() - t0) / 1000 < maxSec) {
      const d = await page.evaluate(`(() => { const c = window.__sanct(); return Math.hypot(${x} - c.x, ${z} - c.z); })()`) as number;
      if (d < near) return true;
      await page.waitForTimeout(250);
      await sample?.();
    }
    return false;
  } finally { await page.evaluate('window.__drive(null)'); }
}

/** Stop the harness's loop and Babylon's own animations, so each render below is the same instant. Returns the loops to restore. */
const FREEZE = `(() => { const s = window.__FEL_DEV__.scene; const e = s.getEngine(); window.__loops = e._activeRenderLoops.slice(); e.stopRenderLoop(); s.animationsEnabled = false; s.render(); s.render(); return window.__loops.length; })()`;
const THAW = `(() => { const s = window.__FEL_DEV__.scene; const e = s.getEngine(); s.animationsEnabled = true; for (const f of window.__loops || []) e.runRenderLoop(f); return true; })()`;
const RENDER = (on: boolean | null) => `(async () => { const s = window.__FEL_DEV__.scene; const h = window.__FEL_ART_SANCTUARY__; if (h && ${on !== null}) h.set(${!!on}); try { await Promise.race([s.whenReadyAsync(), new Promise((r) => setTimeout(r, 20000))]); } catch (e) { /* render what is ready */ } s.render(); s.render(); return !!h; })()`;

async function png(page: Page): Promise<Buffer> { return page.screenshot({ type: 'png', timeout: 180000 }); }
async function raw(buf: Buffer): Promise<Uint8Array> { return new Uint8Array(await sharp(buf).removeAlpha().raw().toBuffer()); }

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const result: Record<string, unknown> = {};
try {
  if (JOB === 'shots') {
    const profs = (process.env.PROFILES ?? 'desktop,phone').split(',').map((n) => PROFILES[n]).filter(Boolean);
    const spots: Array<{ id: string; legs: Array<[number, number]>; settle: number }> = [
      { id: 'gate', legs: [], settle: 2500 },
      { id: 'plaza', legs: [[-3.5, -9.5]], settle: 1600 },
      { id: 'pond', legs: [[-4, 4], [7.5, 7.5]], settle: 1600 },
      { id: 'shelter', legs: [[5, -10], [0, -16.5]], settle: 1600 },
    ];
    const only = (process.env.SPOTS ?? '').split(',').filter(Boolean);
    if (only.length) spots.splice(0, spots.length, ...spots.filter((x) => only.includes(x.id)));
    for (const p of profs) {
      const o = await open(browser, `seed=1&perf=off${process.env.QS ? `&${process.env.QS}` : ''}`, p, 1);
      const rec: Record<string, unknown> = { moveSec: o.moveSec };
      try {
        await o.page.waitForTimeout(3000);
        for (const s of spots) {
          for (const [x, z] of s.legs) await walkTo(o.page, x, z, Number(process.env.LEG_SEC ?? 70));
          await o.page.waitForTimeout(s.settle);
          await o.page.evaluate(FREEZE);
          const hook = await o.page.evaluate(RENDER(null)) as boolean;
          if (!hook) {
            fs.writeFileSync(path.join(OUT, `${p.name}-${s.id}-base.png`), await png(o.page));
            rec[s.id] = { hook: false };
          } else {
            await o.page.evaluate(RENDER(true)); const on = await png(o.page);
            await o.page.evaluate(RENDER(false)); const off = await png(o.page);
            await o.page.evaluate(RENDER(true)); const on2 = await png(o.page);
            const [ron, roff, ron2] = await Promise.all([raw(on), raw(off), raw(on2)]);
            rec[s.id] = { hook: true, onVsOn2: pixelDiff(ron, ron2), offVsOn: pixelDiff(roff, ron) };
            for (const [k, b] of [['on', on], ['off', off], ['on2', on2]] as const) fs.writeFileSync(path.join(OUT, `${p.name}-${s.id}-${k}.png`), b);
            // the evidence: left = before (OFF), right = after (ON), a 6 px gap
            const m = await sharp(on).metadata();
            const w = m.width!, h = m.height!, gap = 6;
            await sharp({ create: { width: w * 2 + gap, height: h, channels: 3, background: '#111' } })
              .composite([{ input: off, left: 0, top: 0 }, { input: on, left: w + gap, top: 0 }]).jpeg({ quality: 84 })
              .toFile(path.join(OUT, `${p.name}-${s.id}.jpg`));
          }
          // what the camera sees over the plaza's middle (a diagnostic: the nearest mesh along the ray to (0, 1.5, 0))
          rec[`${s.id}Centre`] = await o.page.evaluate(`(() => { const s = window.__FEL_DEV__.scene; const c = s.activeCamera; const e = c.position;
            const B = window.__FEL_DEV__.scene.getEngine(); const d = { x: 0 - e.x, y: 1.5 - e.y, z: 0 - e.z }; const L = Math.hypot(d.x, d.y, d.z);
            const R = new (s.pick(0, 0).ray ? s.pick(0, 0).ray.constructor : Object)(e.clone(), new e.constructor(d.x / L, d.y / L, d.z / L), 200);
            const hits = s.multiPickWithRay(R, () => true) || []; return hits.slice(0, 6).map((h) => h.pickedMesh.name + '@' + h.distance.toFixed(1)); })()`).catch((e) => String(e).slice(0, 120));
          rec[`${s.id}At`] = await o.page.evaluate('(() => { const c = window.__sanct(); return [+c.x.toFixed(1), +c.z.toFixed(1)]; })()');
          await o.page.evaluate(THAW);
        }
        rec.snap = await o.page.evaluate(SNAP);
      } catch (e) { rec.failed = String(e).slice(0, 300); }
      rec.errors = o.errors.slice(0, 6);
      result[p.name] = rec;
      console.log(p.name, JSON.stringify(rec));
      await o.close();
    }
  } else {
    const sides = (process.env.PROFILES ?? 'up,side').split(',').map((n) => PROFILES[n]).filter(Boolean);
    for (const p of sides) {
      for (let i = 0; i < RUNS; i++) {
        for (const [tag, q] of [['after', 'seed=1'], ['before', `seed=1&feel=${encodeURIComponent(OFF_FEEL)}`]] as const) {
          const name = `${p.name}-${tag}-${i + 1}`;
          const o = await open(browser, q, p, Number(process.env.THROTTLE ?? 4));
          try {
            await o.page.evaluate('void (window.__SI = window.__SI || window.__FEL_DEV__.instrument())');
            await o.page.evaluate('(() => { window.__gaps = []; let last = performance.now(); function tick() { const n = performance.now(); window.__gaps.push(n - last); last = n; requestAnimationFrame(tick); } requestAnimationFrame(tick); })()');
            await o.page.waitForTimeout(3000);
            let worst = { draws: 0, active: 0, parts: 0 };
            const sample = async () => { const s = await o.page.evaluate(STATS) as typeof worst; worst = { draws: Math.max(worst.draws, s.draws), active: Math.max(worst.active, s.active), parts: Math.max(worst.parts, s.parts) }; };
            const t0 = Date.now();
            const L = Number(process.env.BUDGET_LEG_SEC ?? 12);
            const legs = { plaza: await walkTo(o.page, -6, -4, L, sample), north: await walkTo(o.page, -4, 6, L, sample), pond: await walkTo(o.page, 8, 10, L, sample), court: await walkTo(o.page, -14, 14, L, sample) };
            while (Date.now() - t0 < 20000) { await o.page.waitForTimeout(400); await sample(); }
            const gaps = (await o.page.evaluate('window.__gaps.slice(5)') as number[]).sort((a, b) => a - b);
            const frameMs = { p50: Math.round(gaps[Math.floor(gaps.length * 0.5)] ?? 0), p95: Math.round(gaps[Math.floor(gaps.length * 0.95)] ?? 0) };
            const snap = await o.page.evaluate(SNAP);
            result[name] = { moveSec: o.moveSec, frameMs, worst, snap, legs, errors: o.errors.slice(0, 4) };
          } catch (e) { result[name] = { failed: String(e).slice(0, 300), errors: o.errors }; }
          console.log(name, JSON.stringify(result[name]));
          fs.writeFileSync(path.join(OUT, `garden-art-${JOB}.json`), JSON.stringify(result, null, 1));   // each run kept, should the hold end early
          await o.close();
        }
      }
    }
  }
} finally {
  await browser.close();
  stop();
}
fs.writeFileSync(path.join(OUT, `garden-art-${JOB}.json`), JSON.stringify(result, null, 1));
fs.rmSync(SITE, { recursive: true, force: true });
console.log('wrote', path.join(OUT, `garden-art-${JOB}.json`));
