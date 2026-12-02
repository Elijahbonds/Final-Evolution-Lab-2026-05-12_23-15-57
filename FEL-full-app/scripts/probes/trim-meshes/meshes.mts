// TRIM-MESHES (lane/trim-meshes, 2026-12-02): trim-3v3's draws.mts plus where the 3v3's ACTIVE MESHES go. Every frame also keeps
// the full list of the worst-active frame (each active mesh: its name, class, material, whether it drew anything in the main pass
// that frame, its root, its flags), written as `activeWorst` in the JSON; `activeTop` is the 3 frames with the most active meshes.
// JOB=ab compares the frame with the trims on and off (scene.__felTrimMeshes.set(false) undoes them; set(true) redoes them).
// Was: TRIM-3V3 (lane/trim-3v3, 2026-12-01): where the hoops 3v3's phone draws go, and pictures to prove a trim changed nothing.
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
//   PAGE=http://127.0.0.1:3992/zone.html MODES=threevthree PROFILES=portrait,landscape RUNS=1 SEED=7 RASTER=4 SECONDS=6 QUERY='?perf=off'
//   OUT=<dir> TAG=before npx tsx scripts/probes/trim-meshes/meshes.mts
import { chromium, type Browser } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';

const PAGE = process.env.PAGE ?? 'http://127.0.0.1:3992/zone.html';
const OUT = process.env.OUT ?? '/tmp/trim-meshes';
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
  window.__rafN = 0; window.requestAnimationFrame = (cb) => raf((ts) => { if (ts !== lastTs) { lastTs = ts; window.__rafN++; if (!window.__freeze) vt += 1000 / 60; } cb(vt); });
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
  const R = window.__REC = { frames: [], t0: performance.now(), rafAtT0: window.__rafN };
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
    const act = scene.getActiveMeshes(); const nAct = act.length;
    if (nAct >= (R.maxAct || 0) && g > 0.5) { R.maxAct = nAct; const list = [];
      for (let i = 0; i < nAct; i++) { const m = act.data[i]; let r = m; while (r.parent) r = r.parent;
        const mat = m.material; const src = m.sourceMesh || null; const key = 'main|' + (src ? src.name : m.name) + '|';
        let drew = 0; if (by) for (const [k, v] of by) if (k.startsWith(key)) drew += v;
        list.push({ n: m.name, c: m.getClassName(), mat: mat ? mat.name : null, src: src ? src.name : null, root: r === m ? null : r.name,
          drew, vis: m.isVisible, v: +m.visibility.toFixed(2), a: mat && mat.alpha !== undefined ? +mat.alpha.toFixed(2) : null, verts: m.getTotalVertices(),
          sub: m.subMeshes ? m.subMeshes.length : 0, thin: m.thinInstanceCount || 0, always: !!m.alwaysSelectAsActiveMesh, pick: !!m.isPickable,
          lm: m.layerMask, sk: !!m.skeleton, rg: m.renderingGroupId, frozen: !!m._isWorldMatrixFrozen, inst: m.instances ? m.instances.length : 0 }); }
      R.activeWorst = { g: Math.round(g * 100) / 100, n: nAct, list }; }
    (R.actTop = R.actTop || []).push([Math.round(g * 100) / 100, nAct]);
    const cam = scene.activeCamera; const p = cam ? cam.globalPosition : null;
    R.frames.push({ g: Math.round(g * 100) / 100, draws: si.drawCallsCounter.current, gl: window.__gl - gl0, active: scene.getActiveMeshes().length,
      cam: p ? [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)] : null, by: by ? Object.fromEntries(by) : {} });
  });
  return P ? 'ok' : 'no Mesh._draw';
})()`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function run(b: Browser, mode: string, profile: string, k: number): Promise<unknown> {
  (globalThis as any).__ab = [];
  const ctx = await b.newContext({ viewport: VIEW[profile], deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ content: INIT });
  const p = await ctx.newPage();
  const errs: string[] = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
  try {
    await p.goto(`${PAGE}?mode=${mode}${QUERY ? '&' + QUERY : ''}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
    let state = '';
    const phases: Array<[string, number]> = [];
    for (let i = 0; i < 300; i++) {
      // LM_TRACE=1 (a diagnostic): who sets a palm's layerMask (a stack per change, the first 30)
      if (process.env.LM_TRACE === '1') await p.evaluate(() => { const sc = (window as any).__FEL_DEV__?.scene; if (!sc || (window as any).__lmHook || !sc.meshes.length) return;
        let P = Object.getPrototypeOf(sc.meshes[0]); while (P && !Object.getOwnPropertyDescriptor(P, 'layerMask')) P = Object.getPrototypeOf(P); if (!P) return;
        const d = Object.getOwnPropertyDescriptor(P, 'layerMask')!; (window as any).__lmHook = true; const log: any[] = (window as any).__lmLog = [];
        Object.defineProperty(P, 'layerMask', { configurable: true, get: d.get, set(v: number) { if (/palm_hero|vb_palm/.test(this.name) && v !== 0 && log.length < 30 && v !== d.get!.call(this)) log.push({ name: this.name, v, f: (window as any).__rafN, stack: String(new Error().stack).split('\n').slice(2, 9).join(' | ') }); d.set!.call(this, v); } }); });
      // PRE_OFF=1 (a diagnostic): the batches are mounted but held off (the copies draw themselves) from load on
      if (process.env.PRE_OFF === '1') await p.evaluate(() => { const t = (window as any).__FEL_DEV__?.scene?.__felTrimMeshes; if (t) t.set(false); });
      state = await p.evaluate(() => String((window as any).__phase ?? ''));
      // the phases by display frame (the rig's timing: how many frames the page drew before each phase was seen)
      const fN = await p.evaluate(() => Number((window as any).__rafN ?? -1));
      if (!phases.length || phases[phases.length - 1][0] !== state) phases.push([state, fN]);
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
        // SHOT_AB=1: the same frozen frame again with the body shadow join forced off (bodyMerge's probe handle), then back on — a
        // same-frame A/B of perf.bodyShadowJoin; the frame's draws are kept for each side
        if (process.env.SHOT_AB === '1') {
          const frameDraws = () => p.evaluate('new Promise((res) => { const e = window.__FEL_DEV__.scene.getEngine(); let n = 0; const f = () => { if (++n >= 4) res(window.__REC.frames.at(-1)); else requestAnimationFrame(f); }; requestAnimationFrame(f); })') as Promise<{ draws: number; by: Record<string, number> }>;
          const shadowOf = (x: { by: Record<string, number> }) => Object.entries(x.by).filter(([key]) => key.startsWith('shadow')).reduce((n, [, v]) => n + v, 0);
          const on = await frameDraws();
          // the control: the same frozen frame again, nothing changed (A/A) — what a second picture of a still frame differs by
          const fa = `${OUT}/${TAG}-${mode}-${profile}-r${k}-${at}s-again.jpg`;
          await p.screenshot({ path: fa, type: 'jpeg', quality: 92 });
          shots.push(fa);
          await p.evaluate('window.__FEL_DEV__.scene.__felBodyMerge && window.__FEL_DEV__.scene.__felBodyMerge.setShadowJoin(0)');
          const off = await frameDraws();
          const f0 = `${OUT}/${TAG}-${mode}-${profile}-r${k}-${at}s-join0.jpg`;
          await p.screenshot({ path: f0, type: 'jpeg', quality: 92 });
          await p.evaluate('window.__FEL_DEV__.scene.__felBodyMerge && window.__FEL_DEV__.scene.__felBodyMerge.setShadowJoin(null)');
          shots.push(f0);
          (globalThis as any).__ab = [...((globalThis as any).__ab ?? []), { at, profile, run: k, drawsOn: on.draws, shadowOn: shadowOf(on), drawsOff: off.draws, shadowOff: shadowOf(off) }];
        }
        await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * ${RASTER}); window.__freeze = false; })()`);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
      }
    } else if (JOB === 'ab') {
      // the same frame rendered several times in ONE task, the render loop stopped (nothing updates between): join on twice (the
      // control: a second render of a still frame), off twice, on again; each render's pixels read back and compared in the page
      for (const at of SHOT_AT) {
        while ((await game()) < at - 0.3 && Date.now() - tPlay < 600000) await p.waitForTimeout(200);
        await p.evaluate(`new Promise((res) => { const t0 = window.__REC.t0; const f = () => { if ((performance.now() - t0) / 1000 >= ${at}) { window.__freeze = true; res(1); } else requestAnimationFrame(f); }; requestAnimationFrame(f); })`);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() / ${RASTER}); })()`);
        await p.evaluate('new Promise((res) => { let n = 0; const f = () => { if (++n >= 4) res(1); else requestAnimationFrame(f); }; requestAnimationFrame(f); })');
        const out = await p.evaluate(`(async () => {
          const sc = window.__FEL_DEV__.scene, e = sc.getEngine(), tm = sc.__felTrimMeshes, cv = e.getRenderingCanvas();
          if (!tm) return { err: 'no scene.__felTrimMeshes' };
          const loops = e._activeRenderLoops.slice(); e.stopRenderLoop();
          // nothing may move between the renders: the scene's per-render hooks (the modes' poses, layers, followers) are held, the
          // animations are not stepped and the cameras not updated. The body merge's tick (before the active meshes) and the
          // shadow cache (before the render targets) still run: they are what is being compared.
          const held = [sc.onBeforeRenderObservable, sc.onAfterRenderObservable, sc.onBeforeAnimationsObservable, sc.onAfterAnimationsObservable, sc.onBeforeCameraRenderObservable, sc.onAfterCameraRenderObservable];
          const saved = held.map((o) => o.notifyObservers); for (const o of held) o.notifyObservers = () => true;
          const w = e.getRenderWidth(), h = e.getRenderHeight();
          const shot = (keep) => { const g0 = window.__gl; sc.render(false, true); const draws = window.__gl - g0; const px = e._gl ? (() => { const a = new Uint8Array(w * h * 4); e._gl.readPixels(0, 0, w, h, e._gl.RGBA, e._gl.UNSIGNED_BYTE, a); return a; })() : null; return { draws, px, url: keep ? cv.toDataURL('image/jpeg', 0.92) : null }; };
          const cmp = (a, b) => { let n = 0, mx = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d) { n++; if (d > mx) mx = d; } } return { px: n, max: mx }; };
          const r1 = shot(true), r2 = shot(false);
          const actOn = sc.getActiveMeshes().length; tm.set(false); const r3 = shot(true), r4 = shot(false); const actOff = sc.getActiveMeshes().length;
          tm.set(true); const r5 = shot(false);
          held.forEach((o, i) => { o.notifyObservers = saved[i]; });
          for (const f of loops) e.runRenderLoop(f);
          return { w, h, actOn, actOff, draws: [r1.draws, r2.draws, r3.draws, r4.draws, r5.draws], aa: cmp(r1.px, r2.px), ab: cmp(r2.px, r3.px), bb: cmp(r3.px, r4.px), back: cmp(r1.px, r5.px), on: r1.url, off: r3.url };
        })()`) as { err?: string; w: number; h: number; actOn: number; actOff: number; draws: number[]; aa: unknown; ab: unknown; bb: unknown; back: unknown; on: string; off: string };
        if (out.err) throw new Error(out.err);
        for (const [side, url] of [['on', out.on], ['off', out.off]] as const) {
          const file = `${OUT}/${TAG}-${mode}-${profile}-r${k}-${at}s-trim-${side}.jpg`;
          fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64')); shots.push(file);
        }
        (globalThis as any).__ab = [...((globalThis as any).__ab ?? []), { at, profile, run: k, size: `${out.w}x${out.h}`, active: [out.actOn, out.actOff], draws: out.draws, aa: out.aa, ab: out.ab, bb: out.bb, back: out.back }];
        console.log(`  ${profile} ${at}s ${out.w}x${out.h} active on/off ${out.actOn}/${out.actOff} draws ${out.draws.join('/')} · A/A ${JSON.stringify(out.aa)} · on/off ${JSON.stringify(out.ab)} · off/off ${JSON.stringify(out.bb)} · on/on-again ${JSON.stringify(out.back)}`);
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
      ab: (globalThis as any).__ab ?? [],
      perFrame: fr.map((x) => [x.g, x.draws, x.gl, x.active, x.cam]), worst, steady: fr.find((x) => x.g >= 3) ?? null, shots, errs: errs.slice(0, 5),
      nonMesh: await p.evaluate(() => { const sc = (window as any).__FEL_DEV__.scene; const cam = sc.activeCamera;
        const pps = (cam && cam._postProcesses ? cam._postProcesses.filter(Boolean) : []).map((x: any) => x.name);
        const sg = sc.lights.map((l: any) => l.getShadowGenerator && l.getShadowGenerator()).filter(Boolean).map((g: any) => ({ blur: !!g.useBlurExponentialShadowMap || !!g.useBlurCloseExponentialShadowMap, kernel: g.blurKernel, boxOffset: g.blurBoxOffset, scale: g.blurScale, pcf: !!g.usePercentageCloserFiltering }));
        return { pps, layers: (sc.layers || []).map((l: any) => l.name), effectLayers: (sc.effectLayers || []).map((l: any) => l.name), sprites: (sc.spriteManagers || []).length,
          particles: sc.particleSystems.map((x: any) => x.name + ':' + (x.getActiveCount ? x.getActiveCount() : '?')), edges: sc.meshes.filter((m: any) => m._edgesRenderer).map((m: any) => m.name), shadowGens: sg,
          postProcessesAll: sc.postProcesses.map((x: any) => x.name) }; }),
      merge: await p.evaluate(() => { const bm = (window as any).__FEL_DEV__.scene.__felBodyMerge; return bm ? { stats: bm.stats(), detail: bm.detail().map((d: any) => ({ root: d.root, groups: d.groups, lastBuild: d.lastBuild, ineligible: d.ineligible, otherSkeleton: d.otherSkeleton })) } : null; }),
      lmLog: await p.evaluate(() => (window as any).__lmLog ?? null),
      palmSets: await p.evaluate(() => (window as any).__FEL_DEV__.scene.meshes.filter((m: any) => /^(palm_hero_lod0_primitive[01]|vb_palm_2_palm_hero_lod0_primitive0)$/.test(m.name)).map((m: any) => { let r = m; while (r.parent) r = r.parent; return { id: m.uniqueId, name: m.name, lm: m.layerMask, en: m.isEnabled(), vis: m.isVisible, root: r.name, inst: m.instances ? m.instances.length : null }; })),
      phases, framesAtT0: await p.evaluate(() => (window as any).__REC.rafAtT0 ?? null),
      trim: await p.evaluate(() => { const t = (window as any).__FEL_DEV__.scene.__felTrimMeshes; return t ? t.stats() : null; }),
      // the palms' compiled shaders (a hash of each draw wrapper's final vertex and fragment source, per pass): an original palm's must be
      // the same text with or without the batches' material plugin
      palmShaders: await p.evaluate(() => { const sc = (window as any).__FEL_DEV__.scene; const h = (s: string) => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return (x >>> 0).toString(16) + ':' + s.length; };
        const out: Record<string, string[]> = {};
        for (const m of sc.meshes) { if (!/palm_hero|__felThin/.test(m.name) || !m.subMeshes) continue;
          for (const sm of m.subMeshes) { const ws = sm._drawWrappers || []; for (const w of ws) { const e = w && w.effect; if (!e || !e.isReady()) continue;
            (out[m.name] = out[m.name] || []).push(h(e.vertexSourceCode || '') + '|' + h(e.fragmentSourceCode || '') + '|' + String(w.defines || '').split('\n').filter((l: string) => /INSTANCES|NONUNIFORM|FEL_/.test(l)).join(',')); } } }
        return out; }),
      activeMax: Math.max(...f.map((x) => x.active)), activeWorst: await p.evaluate(() => (window as any).__REC.activeWorst ?? null),
      activeTop: [...f].sort((x, y) => y.active - x.active).slice(0, 3).map((x) => [x.g, x.active, x.draws]),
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
  console.log(r.ok ? `${TAG} ${mode} ${profile} r${k}: trim ${JSON.stringify((r.trim as any)?.detail?.map((d: any) => [d.on, d.why, d.members, d.dets, d.counts]) ?? null)} active worst ${r.activeMax} draws worst ${r.drawsMax} (all ${r.drawsMaxAll}) median ${r.drawsMed} gl worst ${r.glMax} frames ${r.frames} ${(r.shots as string[]).join(' ')}` : `${TAG} ${mode} ${profile} r${k}: FAILED ${r.note}`);
}
await b.close();
