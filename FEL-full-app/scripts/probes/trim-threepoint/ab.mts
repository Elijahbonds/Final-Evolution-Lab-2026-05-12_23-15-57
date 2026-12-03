// TRIM-THREEPOINT (lane/trim-threepoint, 2026-12-03; owner: "3-Point is well over its phone limits when sideways" -> "Trim it back under the
// limits", no visible change). trim-meshes' meshes.mts JOB=ab, for this lane's handle, plus a diagnosis.
// Same page, profile and clock as scripts/probes/_perf-sweep.mts (the probe the `threepoint` row of mobileBudget.json is measured with):
// zone.html?mode=threepoint from trim-3v3/build-site.mjs, 390x844 / 844x390 at DPR 3, isMobile + hasTouch (phone tier), the virtual clock
// (one 1/60 s step per display frame), SEED's Math.random and Date.now, the fake pad, the backing cut RASTER x after load.
//   JOB=ab (default)  at each game second SHOT_AT the clock stops and the backing goes back to full; the same frozen frame is rendered in ONE
//                     task with the render loop stopped and the scene's per-render hooks held (nothing moves between the renders): the
//                     trims on twice (the control: a second render of a still frame), off twice (scene.__felTrimThreePoint.set(false)),
//                     on again. Each render's pixels are read back and compared in the page; the on and off pictures are written as
//                     <OUT>/<TAG>-<mode>-<profile>-r<k>-<sec>s-trim-{on,off}.jpg. Printed: the active meshes and draws of each render, and
//                     the pixels that differ (count, largest channel step) for A/A, on/off, off/off and on/on-again.
//   JOB=diag          at each SHOT_AT, frozen: every active mesh with its bounding sphere / box against the frustum and whether hiding
//                     it from the camera changes any pixel (at the cut backing), written as <OUT>/diag-<TAG>-<mode>-<profile>-<sec>s.json.
//   PAGE=http://127.0.0.1:3995/zone.html MODES=threepoint PROFILES=portrait,landscape RUNS=1 SEED=7 RASTER=4 QUERY='?perf=off'
//   SHOT_AT=1.27,3.17,5.05,5.45 OUT=<dir> TAG=ab npx tsx scripts/probes/trim-threepoint/ab.mts
import { chromium, type Browser } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';

const PAGE = process.env.PAGE ?? 'http://127.0.0.1:3995/zone.html';
const OUT = process.env.OUT ?? '/tmp/trim-threepoint';
const JOB = process.env.JOB ?? 'ab';
const TAG = process.env.TAG ?? 'ab';
const MODES = (process.env.MODES ?? 'threepoint').split(',').filter(Boolean);
const PROFILES = (process.env.PROFILES ?? 'portrait,landscape').split(',').filter(Boolean);
const RUNS = Number(process.env.RUNS ?? 1);
const THROTTLE = Number(process.env.THROTTLE ?? 4);
const RASTER = Number(process.env.RASTER ?? 4);
const SEED = Number(process.env.SEED ?? 7);
const QUERY = (process.env.QUERY ?? '?perf=off').replace(/^\?/, '');
const SHOT_AT = (process.env.SHOT_AT ?? '1.27,3.17,5.05,5.45').split(',').map(Number);
fs.mkdirSync(OUT, { recursive: true });
const VIEW: Record<string, { width: number; height: number }> = { portrait: { width: 390, height: 844 }, landscape: { width: 844, height: 390 } };

// _perf-sweep.mts's INIT (virtual clock, seeded random, game-time intervals, the long load watchdog), plus window.__freeze (the clock stops)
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
  window.__gl = 0;
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) { if (!C) continue; const P = C.prototype;
    for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[f]; if (!o) continue;
      P[f] = function (...a) { window.__gl++; return o.apply(this, a); }; } }
})()`;

/** The fake pad (as the sweep's INSTRUMENT) and the game clock's zero. */
const INSTRUMENT = `(() => {
  const dev = window.__FEL_DEV__; const scene = dev.scene; const engine = scene.getEngine();
  const pad = { index: 0, id: 'fake-pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0,
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  navigator.getGamepads = () => [pad];
  const ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: pad }); window.dispatchEvent(ev);
  dev.instrument();
  const R = window.__REC = { t0: performance.now() };
  engine.onEndFrameObservable.add(() => {
    const g = (performance.now() - R.t0) / 1000;
    pad.axes[0] = Math.sin(g * 0.7) * 0.8; pad.axes[1] = -0.6 + Math.cos(g * 0.5) * 0.3;
    const a = (g % 1.5) < 0.12; pad.buttons[0].pressed = a; pad.buttons[0].value = a ? 1 : 0; pad.timestamp = performance.now();
  });
  return 'ok';
})()`;

/** In the page, the render loop stopped and the per-render hooks held: render(), read the pixels back, compare. */
const FROZEN = `
  const sc = window.__FEL_DEV__.scene, e = sc.getEngine(), cv = e.getRenderingCanvas();
  const loops = e._activeRenderLoops.slice(); e.stopRenderLoop();
  const held = [sc.onBeforeRenderObservable, sc.onAfterRenderObservable, sc.onBeforeAnimationsObservable, sc.onAfterAnimationsObservable, sc.onBeforeCameraRenderObservable, sc.onAfterCameraRenderObservable];
  const saved = held.map((o) => o.notifyObservers); for (const o of held) o.notifyObservers = () => true;
  const release = () => { held.forEach((o, i) => { o.notifyObservers = saved[i]; }); for (const f of loops) e.runRenderLoop(f); };
  const w = e.getRenderWidth(), h = e.getRenderHeight();
  const shot = (keep) => { const g0 = window.__gl; sc.render(false, true); const draws = window.__gl - g0; const a = new Uint8Array(w * h * 4); e._gl.readPixels(0, 0, w, h, e._gl.RGBA, e._gl.UNSIGNED_BYTE, a); return { draws, px: a, act: sc.getActiveMeshes().length, url: keep ? cv.toDataURL('image/jpeg', 0.92) : null }; };
  const cmp = (a, b) => { let n = 0, mx = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d) { n++; if (d > mx) mx = d; } } return { px: n, max: mx }; };
`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const results: unknown[] = [];

async function run(b: Browser, mode: string, profile: string, k: number): Promise<void> {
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
      if (state && state !== 'loading' && i % 4 === 3) await p.evaluate(() => { const bus = (window as any).__bus; if (bus) { bus.emit({ t: 'button', btn: 'START', pressed: true }); bus.emit({ t: 'button', btn: 'START', pressed: false }); } });
      await p.waitForTimeout(1000);
    }
    if (state !== 'playing') { console.log(`${mode} ${profile} r${k}: never played (${state}) ${errs.join(' | ')}`); return; }
    if (RASTER !== 1) await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * ${RASTER}); })()`);
    await p.evaluate(INSTRUMENT);
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
    const game = () => p.evaluate(() => (performance.now() - (window as any).__REC.t0) / 1000) as Promise<number>;
    const tPlay = Date.now();
    if (JOB === 'eval') {
      // a diagnostic: EXPR (a page expression; `sc` is the scene) read at game second SHOT_AT[0]
      while ((await game()) < SHOT_AT[0] && Date.now() - tPlay < 600000) await p.waitForTimeout(300);
      const v = await p.evaluate(`(() => { const sc = window.__FEL_DEV__.scene; return JSON.stringify(${process.env.EXPR ?? 'null'}); })()`);
      fs.writeFileSync(`${OUT}/eval-${TAG}-${mode}-${profile}.json`, String(v));
      console.log(`  ${mode} ${profile} eval: ${String(v).slice(0, 6000)}`);
      return;
    }
    if (JOB === 'trace') {
      // who re-bakes the phone shadow map: every assignment of the map's render list is caught (ShadowCache.bake sets every caster, then
      // [keep, ...statics], then [keep, ...movers]); each frame, every static's shown state and world matrix are compared with the last
      // frame's, so a bake's culprit is the static that flipped or moved in its frame
      await p.evaluate(`(() => {
        const sc = window.__FEL_DEV__.scene; const T = window.__TR = { bakes: [], frames: 0 };
        const gen = sc.lights.map((l) => l.getShadowGenerator && l.getShadowGenerator()).find(Boolean); if (!gen) { T.err = 'no generator'; return; }
        const map = gen.getShadowMap(); let P = Object.getPrototypeOf(map), d = null; while (P && !(d = Object.getOwnPropertyDescriptor(P, 'renderList'))) P = Object.getPrototypeOf(P);
        let sets = []; Object.defineProperty(map, 'renderList', { configurable: true, get() { return d.get.call(this); }, set(v) { sets.push(v ? v.slice() : null); d.set.call(this, v); } });
        let statics = null; const last = new Map();
        const look = (m) => ({ on: m.isEnabled() && m.isVisible, w: Array.from(m.getWorldMatrix().m).map((x) => Math.round(x * 1e4)) });
        const same = (a, b) => a.on === b.on && a.w.every((x, i) => x === b.w[i]);
        sc.onAfterRenderObservable.add(() => {
          T.frames++; const g = Math.round((performance.now() - window.__REC.t0) / 10) / 100;
          const st = sc.metadata && sc.metadata.felShadowCache ? sc.metadata.felShadowCache.stats() : null;
          const baked = sets.find((a) => a && a.length && a[0].name === '__fel_shadow_keep' && sets.indexOf(a) < sets.length - 1);
          const changed = [];
          if (statics) for (const m of statics) { const now = look(m), was = last.get(m); if (was && !same(now, was)) changed.push(m.name + (now.on !== was.on ? (now.on ? ' shown' : ' hidden') : ' moved') + ' [' + (m.parent ? m.parent.name : '-') + ']'); last.set(m, now); }
          if (baked) {
            const nowStatics = baked.slice(1); const prev = statics ? new Set(statics) : null; const nowSet = new Set(nowStatics);
            T.bakes.push({ g, why: st ? st.lastReason : '?', statics: nowStatics.length, changed, left: prev ? statics.filter((m) => !nowSet.has(m)).map((m) => m.name + ' [' + (m.parent ? m.parent.name : '-') + ']') : null, joined: prev ? nowStatics.filter((m) => !prev.has(m)).map((m) => m.name + ' [' + (m.parent ? m.parent.name : '-') + ']') : null });
            statics = nowStatics; last.clear(); for (const m of statics) last.set(m, look(m));
          }
          sets = [];
        });
      })()`);
      while ((await game()) < Number(process.env.SECONDS ?? 6) && Date.now() - tPlay < 600000) await p.waitForTimeout(500);
      const tr = await p.evaluate(() => (window as any).__TR);
      fs.writeFileSync(`${OUT}/trace-${TAG}-${mode}-${profile}-r${k}.json`, JSON.stringify(tr, null, 1));
      for (const x of tr.bakes) console.log(`  ${mode} ${profile} bake g ${x.g} ${x.why} statics ${x.statics} changed ${JSON.stringify(x.changed).slice(0, 400)} left ${JSON.stringify(x.left).slice(0, 300)} joined ${JSON.stringify(x.joined).slice(0, 300)}`);
      return;
    }
    for (const at of SHOT_AT) {
      while ((await game()) < at - 0.3 && Date.now() - tPlay < 600000) await p.waitForTimeout(200);
      await p.evaluate(`new Promise((res) => { const t0 = window.__REC.t0; const f = () => { if ((performance.now() - t0) / 1000 >= ${at}) { window.__freeze = true; res(1); } else requestAnimationFrame(f); }; requestAnimationFrame(f); })`);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      if (JOB === 'shots') {
        // the frozen frame at full backing, lossless (PNG): two loads of the page (the trims on / off through ?feel=) compared outside
        await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() / ${RASTER}); })()`);
        await p.evaluate('new Promise((res) => { let n = 0; const f = () => { if (++n >= 4) res(1); else requestAnimationFrame(f); }; requestAnimationFrame(f); })');
        const url = await p.evaluate(`(() => { const sc = window.__FEL_DEV__.scene, e = sc.getEngine(); const loops = e._activeRenderLoops.slice(); e.stopRenderLoop(); sc.render(false, true); const u = e.getRenderingCanvas().toDataURL('image/png'); for (const f of loops) e.runRenderLoop(f); return u; })()`) as string;
        fs.writeFileSync(`${OUT}/${TAG}-${mode}-${profile}-r${k}-${at}s.png`, Buffer.from(url.split(',')[1], 'base64'));
        console.log(`  ${mode} ${profile} r${k} ${at}s shot`);
        await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * ${RASTER}); })()`);
      } else if (JOB === 'ab') {
        await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() / ${RASTER}); })()`);
        await p.evaluate('new Promise((res) => { let n = 0; const f = () => { if (++n >= 4) res(1); else requestAnimationFrame(f); }; requestAnimationFrame(f); })');
        const out = await p.evaluate(`(async () => {
          const tm = window.__FEL_DEV__.scene.__felTrimThreePoint;
          if (!tm) return { err: 'no scene.__felTrimThreePoint' };
          ${FROZEN}
          try {
            const r1 = shot(true), r2 = shot(false);
            tm.set(false); const r3 = shot(true), r4 = shot(false);
            tm.set(true); const r5 = shot(false);
            // the shadow map: the movers drawn over the bake as they are now (r1) against the map re-baked from scratch on this very frame
            // (r6: every static drawn again and the light's frustum fitted to every caster now — what the old code showed on a frame where
            // a ball's show or move had just re-baked it); r7 the next render of the re-baked map (the control)
            const cache = sc.metadata && sc.metadata.felShadowCache; let r6 = null, r7 = null, bakes = null;
            if (cache) { const b0 = cache.stats().bakes; cache.invalidate('probe'); r6 = shot(true); r7 = shot(false); bakes = cache.stats().bakes - b0; }
            return { w, h, stats: tm.stats(), act: [r1.act, r2.act, r3.act, r4.act, r5.act], draws: [r1.draws, r2.draws, r3.draws, r4.draws, r5.draws],
              aa: cmp(r1.px, r2.px), ab: cmp(r2.px, r3.px), bb: cmp(r3.px, r4.px), back: cmp(r1.px, r5.px), on: r1.url, off: r3.url,
              rebake: r6 ? { bakes, draws: [r6.draws, r7.draws], vsOn: cmp(r1.px, r6.px), control: cmp(r6.px, r7.px) } : null, rebaked: r6 ? r6.url : null };
          } finally { release(); }
        })()`) as { err?: string; w: number; h: number; stats: unknown; act: number[]; draws: number[]; aa: unknown; ab: unknown; bb: unknown; back: unknown; on: string; off: string; rebake: unknown; rebaked: string | null };
        if (out.err) throw new Error(out.err);
        for (const [side, url] of [['on', out.on], ['off', out.off], ['rebaked', out.rebaked]] as const) {
          if (!url) continue;
          fs.writeFileSync(`${OUT}/${TAG}-${mode}-${profile}-r${k}-${at}s-trim-${side}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
        }
        const row = { mode, profile, run: k, at, size: `${out.w}x${out.h}`, act: out.act, draws: out.draws, aa: out.aa, ab: out.ab, bb: out.bb, back: out.back, rebake: out.rebake, stats: out.stats };
        results.push(row);
        console.log(`  ${mode} ${profile} r${k} ${at}s ${out.w}x${out.h} active ${out.act.join('/')} draws ${out.draws.join('/')} · A/A ${JSON.stringify(out.aa)} · on/off ${JSON.stringify(out.ab)} · off/off ${JSON.stringify(out.bb)} · on/on-again ${JSON.stringify(out.back)} · shadow map re-baked now ${JSON.stringify(out.rebake)}`);
        await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * ${RASTER}); })()`);
      } else {
        await p.evaluate('new Promise((res) => { let n = 0; const f = () => { if (++n >= 3) res(1); else requestAnimationFrame(f); }; requestAnimationFrame(f); })');
        const out = await p.evaluate(`(async () => {
          ${FROZEN}
          try {
            const r0 = shot(false);
            const planes = sc.frustumPlanes;
            const act = []; const A = sc.getActiveMeshes(); for (let i = 0; i < A.length; i++) act.push(A.data[i]);
            const rows = [];
            for (const m of act) {
              let r = m; while (r.parent) r = r.parent;
              const bi = m.getBoundingInfo();
              const lm = m.layerMask; m.layerMask = 0x20000000; const s = shot(false); m.layerMask = lm;
              rows.push({ n: m.name, c: m.getClassName(), root: r === m ? null : r.name, sk: !!m.skeleton, mat: m.material ? m.material.name : null,
                sphere: bi.boundingSphere.isInFrustum(planes), box: bi.boundingBox.isInFrustum(planes), strat: m.cullingStrategy, always: !!m.alwaysSelectAsActiveMesh,
                r: +bi.boundingSphere.radiusWorld.toFixed(2), px: cmp(r0.px, s.px), drawsWithout: s.draws });
            }
            return { w, h, draws: r0.draws, n: act.length, rows };
          } finally { release(); }
        })()`) as { w: number; h: number; draws: number; n: number; rows: Array<{ n: string; sk: boolean; sphere: boolean; box: boolean; always: boolean; px: { px: number } }> };
        fs.writeFileSync(`${OUT}/diag-${TAG}-${mode}-${profile}-${at}s.json`, JSON.stringify(out));
        const boxOut = out.rows.filter((x) => !x.always && !x.box), noPx = out.rows.filter((x) => x.px.px === 0);
        console.log(`  ${mode} ${profile} ${at}s ${out.w}x${out.h} active ${out.n} draws ${out.draws} · box-culled ${boxOut.length} (${boxOut.filter((x) => x.sk).length} skinned) · no pixel ${noPx.length}: ${noPx.map((x) => x.n).join(', ').slice(0, 900)}`);
      }
      await p.evaluate('window.__freeze = false');
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
    }
  } catch (e) {
    console.log(`${mode} ${profile} r${k}: FAILED ${String((e as Error).message).slice(0, 300)} ${errs.join(' | ')}`);
  } finally {
    await Promise.race([ctx.close(), sleep(30000)]);
  }
}

const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const mode of MODES) for (const profile of PROFILES) for (let k = 1; k <= RUNS; k++) await run(b, mode, profile, k);
await b.close();
if (JOB === 'ab') fs.writeFileSync(`${OUT}/ab-${TAG}.json`, JSON.stringify(results, null, 1));
