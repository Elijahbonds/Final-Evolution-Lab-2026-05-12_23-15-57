// TRIM-3V3 (lane/trim-3v3, 2026-12-01): where the hoops 3v3's phone draws go, and pictures to prove a trim changed nothing.
// Same page, profile and clock as scripts/probes/_perf-sweep.mts (the probe the `threevthree` row of mobileBudget.json is measured
// with): zone.html?mode=threevthree from build-site.mjs, 390x844 / 844x390 at DPR 3, isMobile + hasTouch (phone tier), the virtual
// clock (one 1/60 s step per display frame), SEED's Math.random and Date.now, the fake pad, the backing cut RASTER x after load.
//   JOB=draws (default)  every draw of every frame of play attributed to what drew it: <pass>|<mesh>|<material>, where <pass> is
//                        main or the render target's name (a shadow map, a mirror). A draw outside any mesh (a post pass, the GUI
//                        layer, an edges renderer) is <pass>|(no mesh). Writes <OUT>/draws-<TAG>-<profile>-<run>.json: the counts
//                        per frame (Babylon's counter, as the sweep reads it, and the real WebGL draws) and the full breakdown of
//                        the 3 worst frames (after the first 30, which the sweep drops too).
//   JOB=shots            at game seconds SHOT_AT (default 1.5,3.5,5.5 after START) the clock stops, the backing goes back to full,
//                        and a JPG is taken of the frozen frame: <OUT>/<TAG>-<profile>-<run>-<sec>.jpg. Same seed, same moment.
//   PAGE=http://127.0.0.1:3991/zone.html MODES=threevthree PROFILES=portrait,landscape RUNS=1 SEED=7 RASTER=4 SECONDS=6 QUERY='?perf=off'
//   OUT=<dir> TAG=before npx tsx scripts/probes/trim-3v3/draws.mts
import { chromium, type Browser } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';

const PAGE = process.env.PAGE ?? 'http://127.0.0.1:3991/zone.html';
const OUT = process.env.OUT ?? '/tmp/trim-3v3';
const JOB = process.env.JOB ?? 'draws';
const TAG = process.env.TAG ?? 'before';
const MODES = (process.env.MODES ?? 'threevthree').split(',').filter(Boolean);
const PROFILES = (process.env.PROFILES ?? 'portrait,landscape').split(',').filter(Boolean);
const RUNS = Number(process.env.RUNS ?? 1);
const SECONDS = Number(process.env.SECONDS ?? 6);
const THROTTLE = Number(process.env.THROTTLE ?? 4);
const RASTER = Number(process.env.RASTER ?? 4);
const SEED = Number(process.env.SEED ?? 7);
const QUERY = (process.env.QUERY ?? '?perf=off').replace(/^\?/, '');
const SHOT_AT = (process.env.SHOT_AT ?? '1.5,3.5,5.5').split(',').map(Number);
fs.mkdirSync(OUT, { recursive: true });
const VIEW: Record<string, { width: number; height: number }> = { portrait: { width: 390, height: 844 }, landscape: { width: 844, height: 390 } };

// _perf-sweep.mts's INIT (virtual clock, seeded random, game-time intervals, the long load watchdog), plus a freeze for pictures:
// window.__freeze = true stops the clock (every later frame draws the same game moment)
const INIT = `(() => {
  const realNow = performance.now.bind(performance);
  window.__realNow = realNow;
  let vt = realNow(); const raf = window.requestAnimationFrame.bind(window);
  performance.now = () => vt;
  let lastTs = -1;
  window.requestAnimationFrame = (cb) => raf((ts) => { if (ts !== lastTs) { lastTs = ts; if (!window.__freeze) vt += 1000 / 60; } cb(vt); });
  const si = window.setInterval.bind(window);
  window.setInterval = (fn, ms, ...a) => { let last = performance.now(); const want = Math.max(1, Number(ms) || 0); return si(() => { const n = performance.now(); if (n - last >= want) { last = n; fn(...a); } }, Math.min(want, 50)); };
  let t = ${SEED} >>> 0;
  Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  const D = 1.7e12; Date.now = () => D;
  window.__name = window.__name || function (f) { return f; };
  const st = window.setTimeout.bind(window);
  window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a);
  // real WebGL draws, attributed to the label the mesh hook below sets
  window.__lbl = null; window.__pass = 'main'; window.__gl = 0; window.__byLabel = null;
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) { if (!C) continue; const P = C.prototype;
    for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[f]; if (!o) continue;
      P[f] = function (...a) { window.__gl++; const m = window.__byLabel; if (m) { const k = window.__lbl || (window.__pass + '|(no mesh)'); m.set(k, (m.get(k) || 0) + 1); } return o.apply(this, a); }; } }
})()`;

/** The pad and the per-frame recorder (as the sweep's INSTRUMENT), plus the attribution: Mesh._draw sets the label. */
const INSTRUMENT = `(() => {
  const dev = window.__FEL_DEV__; const scene = dev.scene; const engine = scene.getEngine();
  const pad = { index: 0, id: 'fake-pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0,
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  navigator.getGamepads = () => [pad];
  const ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: pad }); window.dispatchEvent(ev);
  const si = dev.instrument();
  const R = window.__REC = { frames: [], t0: performance.now() };
  // the Mesh class (minified bundle: found through a live mesh's prototype chain)
  let P = null; for (const m of scene.meshes) { let p = Object.getPrototypeOf(m); while (p && !Object.prototype.hasOwnProperty.call(p, '_draw')) p = Object.getPrototypeOf(p); if (p) { P = p; break; } }
  if (P && !P.__trim) { P.__trim = true; const o = P._draw;
    P._draw = function (subMesh, fillMode, n) { const mat = subMesh && subMesh.getMaterial ? subMesh.getMaterial() : null;
      const prev = window.__lbl; window.__lbl = window.__pass + '|' + this.name + '|' + (mat ? mat.name : '-'); try { return o.call(this, subMesh, fillMode, n); } finally { window.__lbl = prev; } }; }
  const hooked = new WeakSet();
  const hook = (rt, kind) => { if (!rt || hooked.has(rt)) return; hooked.add(rt);
    rt.onBeforeRenderObservable.add(() => { window.__pass = kind + ':' + (rt.name || '?'); });
    rt.onAfterRenderObservable.add(() => { window.__pass = 'main'; }); };
  const scan = () => {
    for (const l of scene.lights) { const sg = l.getShadowGenerator && l.getShadowGenerator(); if (sg && sg.getShadowMap) hook(sg.getShadowMap(), 'shadow'); }
    for (const rt of scene.customRenderTargets) hook(rt, 'rt');
    if (scene.activeCamera) for (const rt of scene.activeCamera.customRenderTargets || []) hook(rt, 'rt');
  };
  let gl0 = 0;
  engine.onBeginFrameObservable.add(() => { scan(); window.__pass = 'main'; window.__byLabel = new Map(); gl0 = window.__gl; });
  engine.onEndFrameObservable.add(() => {
    const g = (performance.now() - R.t0) / 1000;
    pad.axes[0] = Math.sin(g * 0.7) * 0.8; pad.axes[1] = -0.6 + Math.cos(g * 0.5) * 0.3;
    const a = (g % 1.5) < 0.12; pad.buttons[0].pressed = a; pad.buttons[0].value = a ? 1 : 0; pad.timestamp = performance.now();
    const by = window.__byLabel; window.__byLabel = null;
    // what was shown or hidden this frame (the shadow cache re-bakes on a static caster's toggle), and the cache's state
    const vis = R.vis || (R.vis = new Map()); R.toggles = R.toggles || [];
    for (const m of scene.meshes) { const on = m.isEnabled() && m.isVisible && m.visibility > 0; const was = vis.get(m);
      if (was !== undefined && was !== on && R.toggles.length < 400) R.toggles.push({ g: Math.round(g * 100) / 100, name: m.name, on, layerMask: m.layerMask }); vis.set(m, on); }
    const sc = scene.metadata && scene.metadata.felShadowCache; const st = sc ? sc.stats() : null;
    if (st && R.lastBakes !== undefined && st.bakes > R.lastBakes) (R.bakes = R.bakes || []).push({ g: Math.round(g * 100) / 100, why: st.lastReason, statics: st.statics, moving: st.moving, movers: sc.movingByName() });
    if (st) R.lastBakes = st.bakes;
    const cam = scene.activeCamera; const p = cam ? cam.globalPosition : null;
    R.frames.push({ g: Math.round(g * 100) / 100, draws: si.drawCallsCounter.current, gl: window.__gl - gl0, active: scene.getActiveMeshes().length,
      cam: p ? [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)] : null, by: by ? Object.fromEntries(by) : {} });
  });
  return P ? 'ok' : 'no Mesh._draw';
})()`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function run(b: Browser, mode: string, profile: string, k: number): Promise<unknown> {
  const ctx = await b.newContext({ viewport: VIEW[profile], deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ content: INIT });
  const p = await ctx.newPage();
  const errs: string[] = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
  try {
    await p.goto(`${PAGE}?mode=${mode}${QUERY ? '&' + QUERY : ''}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
    let state = '';
    for (let i = 0; i < 300; i++) {
      state = await p.evaluate(() => String((window as any).__phase ?? ''));
      if (state === 'playing' || state === 'error') break;
      if (state && state !== 'loading' && i % 4 === 3) await p.evaluate(() => { const b = (window as any).__bus; if (b) { b.emit({ t: 'button', btn: 'START', pressed: true }); b.emit({ t: 'button', btn: 'START', pressed: false }); } });
      await p.waitForTimeout(1000);
    }
    if (state !== 'playing') return { mode, profile, run: k, ok: false, note: `never played (${state})`, errs };
    if (RASTER !== 1) await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * ${RASTER}); })()`);
    const inst = await p.evaluate(INSTRUMENT);
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
    const game = () => p.evaluate(() => (performance.now() - (window as any).__REC.t0) / 1000) as Promise<number>;
    const shots: string[] = [];
    const tPlay = Date.now();
    if (JOB === 'shots') {
      for (const at of SHOT_AT) {
        // run up to just short of the moment, then step frame by frame onto it and freeze
        while ((await game()) < at - 0.3 && Date.now() - tPlay < 600000) await p.waitForTimeout(200);
        await p.evaluate(`new Promise((res) => { const t0 = window.__REC.t0; const f = () => { if ((performance.now() - t0) / 1000 >= ${at}) { window.__freeze = true; res(1); } else requestAnimationFrame(f); }; requestAnimationFrame(f); })`);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() / ${RASTER}); })()`);
        // a few frozen frames at full backing (the resize settles; the shadow cache and the guard see a still scene)
        await p.evaluate('new Promise((res) => { let n = 0; const f = () => { if (++n >= 4) res(1); else requestAnimationFrame(f); }; requestAnimationFrame(f); })');
        const file = `${OUT}/${TAG}-${mode}-${profile}-r${k}-${at}s.jpg`;
        await p.screenshot({ path: file, type: 'jpeg', quality: 92 });
        shots.push(file);
        await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * ${RASTER}); window.__freeze = false; })()`);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
      }
    } else {
      while ((await game()) < SECONDS && Date.now() - tPlay < 480000) await p.waitForTimeout(500);
    }
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const fr = await p.evaluate(() => (window as any).__REC.frames) as Array<{ g: number; draws: number; gl: number; active: number; cam: number[]; by: Record<string, number> | null }>;
    const f = fr.slice(Math.min(30, Math.floor(fr.length / 4)));
    const worst = [...f].sort((x, y) => y.draws - x.draws).slice(0, 3);
    const res = { mode, profile, run: k, ok: true, inst, frames: f.length, drawsMax: Math.max(...f.map((x) => x.draws)), drawsMaxAll: Math.max(...fr.map((x) => x.draws)),
      glMax: Math.max(...f.map((x) => x.gl)), drawsMed: [...f.map((x) => x.draws)].sort((x, y) => x - y)[Math.floor(f.length / 2)],
      perFrame: fr.map((x) => [x.g, x.draws, x.gl, x.active]), worst, steady: fr.find((x) => x.g >= 3) ?? null, shots, errs: errs.slice(0, 5),
      toggles: await p.evaluate(() => (window as any).__REC.toggles ?? []), bakes: await p.evaluate(() => (window as any).__REC.bakes ?? []) };
    fs.writeFileSync(`${OUT}/${JOB}-${TAG}-${mode}-${profile}-r${k}.json`, JSON.stringify(res));
    return res;
  } catch (e) {
    return { mode, profile, run: k, ok: false, note: String((e as Error).message).slice(0, 200), errs };
  } finally {
    await Promise.race([ctx.close(), sleep(30000)]);
  }
}

const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const mode of MODES) for (const profile of PROFILES) for (let k = 1; k <= RUNS; k++) {
  const r = await run(b, mode, profile, k) as Record<string, unknown>;
  console.log(r.ok ? `${TAG} ${mode} ${profile} r${k}: draws worst ${r.drawsMax} (all ${r.drawsMaxAll}) median ${r.drawsMed} gl worst ${r.glMax} frames ${r.frames} ${(r.shots as string[]).join(' ')}` : `${TAG} ${mode} ${profile} r${k}: FAILED ${r.note}`);
}
await b.close();
