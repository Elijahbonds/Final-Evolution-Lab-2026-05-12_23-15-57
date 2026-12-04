// PHASE1-FINISH (lane/phase1-finish, 2026-12-04; owner card v14: 3-Point sideways, "Do the two safe cuts, then raise to the measured number":
// both cuts 0 pixels changed). trim-threepoint's ab.mts (the same page, profile, clock, pad and frozen render), for this lane's two cuts.
//   JOB=set   at each SHOT_AT the clock stops and the SAME frozen frame is rendered in ONE task (render loop stopped, the scene's per-render
//             hooks held): the set batch on twice (A/A), off twice (scene.__felSetBatch3pt.set(false): every batched copy draws itself),
//             on again. Pixels read back and compared in the page.
//   JOB=sock  at each SHOT_AT, the same frozen frame in ONE task: the bodies as shipped (the sock in the eyes' mesh) against the same
//             mixed-width groups' parts drawing themselves (scene.__felBodyMerge.setPeeled(true): the sock, the eyes and the sole each in
//             its own mesh, as before the join), every other merged body and the shadow maps untouched, with A/A controls both sides and
//             the join again. Across frames the scene is not still even with the clock stopped (measured: 8,062 px apart 30 frames later
//             with nothing changed), so a rebuild with the join off cannot be compared; this same-task toggle can.
//   PAGE=http://127.0.0.1:3981/zone.html MODES=threepoint PROFILES=portrait,landscape SEED=7 RASTER=4 QUERY='?perf=off'
//   SHOT_AT=1.27,3.17,5.05,5.45 OUT=<dir> TAG=set JOB=set npx tsx scripts/probes/phase1-finish/ab.mts
import { chromium, type Browser } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';

const PAGE = process.env.PAGE ?? 'http://127.0.0.1:3981/zone.html';
const OUT = process.env.OUT ?? '/tmp/phase1-finish';
const JOB = process.env.JOB ?? 'set';
const TAG = process.env.TAG ?? JOB;
const MODES = (process.env.MODES ?? 'threepoint').split(',').filter(Boolean);
const PROFILES = (process.env.PROFILES ?? 'portrait,landscape').split(',').filter(Boolean);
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
const frames = (n: number) => `new Promise((res) => { let k = 0; const f = () => { if (++k >= ${n}) res(1); else requestAnimationFrame(f); }; requestAnimationFrame(f); })`;
const save = (name: string, url: string | null) => { if (url) fs.writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(url.split(',')[1], 'base64')); };

async function run(b: Browser, mode: string, profile: string): Promise<void> {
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
    if (state !== 'playing') { console.log(`${mode} ${profile}: never played (${state}) ${errs.join(' | ')}`); return; }
    if (RASTER !== 1) await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * ${RASTER}); })()`);
    await p.evaluate(INSTRUMENT);
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
    const game = () => p.evaluate(() => (performance.now() - (window as any).__REC.t0) / 1000) as Promise<number>;
    const tPlay = Date.now();
    for (const at of SHOT_AT) {
      while ((await game()) < at - 0.3 && Date.now() - tPlay < 600000) await p.waitForTimeout(200);
      await p.evaluate(`new Promise((res) => { const t0 = window.__REC.t0; const f = () => { if ((performance.now() - t0) / 1000 >= ${at}) { window.__freeze = true; res(1); } else requestAnimationFrame(f); }; requestAnimationFrame(f); })`);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() / ${RASTER}); })()`);
      await p.evaluate(frames(4));
      const name = `${TAG}-${mode}-${profile}-${at}s`;
      if (JOB === 'set') {
        const out = await p.evaluate(`(async () => {
          const hb = window.__FEL_DEV__.scene.__felSetBatch3pt;
          if (!hb) return { err: 'no scene.__felSetBatch3pt' };
          ${FROZEN}
          try {
            const r1 = shot(true), r2 = shot(false);
            hb.set(false); const r3 = shot(true), r4 = shot(false);
            hb.set(true); const r5 = shot(false);
            return { w, h, stats: hb.stats(), act: [r1.act, r2.act, r3.act, r4.act, r5.act], draws: [r1.draws, r2.draws, r3.draws, r4.draws, r5.draws],
              aa: cmp(r1.px, r2.px), ab: cmp(r2.px, r3.px), bb: cmp(r3.px, r4.px), back: cmp(r1.px, r5.px), on: r1.url, off: r3.url };
          } finally { release(); }
        })()`) as Record<string, unknown> & { err?: string; on: string; off: string };
        if (out.err) throw new Error(out.err);
        save(`${name}-on`, out.on); save(`${name}-off`, out.off);
        const row = { mode, profile, at, act: out.act, draws: out.draws, aa: out.aa, onOff: out.ab, offOff: out.bb, onAgain: out.back, stats: out.stats };
        results.push(row);
        console.log(`  ${mode} ${profile} ${at}s active ${(out.act as number[]).join('/')} draws ${(out.draws as number[]).join('/')} · A/A ${JSON.stringify(out.aa)} · on/off ${JSON.stringify(out.ab)} · off/off ${JSON.stringify(out.bb)} · on/on-again ${JSON.stringify(out.back)} · ${JSON.stringify(out.stats)}`);
      } else {
        // the sock: in ONE task, the bodies as merged (the sock in the eyes' mesh, drawn from its 32-bit buffer with the eyes and the
        // sole) against the same groups' parts drawing themselves (scene.__felBodyMerge.setPeeled: only the mixed-width groups, only the
        // camera's pass; every other merged body and the shadow maps as they are), with A/A controls both sides and the join again
        const out = await p.evaluate(`(async () => {
          const bm = window.__FEL_DEV__.scene.__felBodyMerge;
          if (!bm) return { err: 'no scene.__felBodyMerge' };
          const joined = bm.detail().reduce((n, b) => n + b.groups.filter((g) => / swapped/.test(g) && /Kit_shoes_shoes_evo_primitive1/.test(g) && /eyes/.test(g)).length, 0);
          const bodies = bm.detail().length;
          ${FROZEN}
          // particles step on every render (their own clock, not the held observers): off for every render of this frame, both sides
          const pe = sc.particlesEnabled; sc.particlesEnabled = false;
          try {
            const a = shot(true), a2 = shot(false);
            // the sock alone (its sub-mesh out of the merged mesh, drawing itself: as before the join but for the eyes' buffer width)
            const peeled = bm.setPeeled('wide'); const w = shot(true), w2 = shot(false);
            // every part of the group drawing itself (the eyes and the sole too: the whole group as if never merged)
            bm.setPeeled('all'); const o = shot(false), o2 = shot(false);
            bm.setPeeled(false); const c = shot(false);
            return { joined, bodies, peeled, act: [a.act, w.act, o.act, c.act], draws: [a.draws, w.draws, o.draws, c.draws], aa: cmp(a.px, a2.px), joinedVsSockAlone: cmp(a2.px, w.px), sockAloneAA: cmp(w.px, w2.px), joinedVsParts: cmp(a2.px, o.px), partsAA: cmp(o.px, o2.px), joinedAgain: cmp(a.px, c.px), on: a.url, off: w.url };
          } finally { bm.setPeeled(false); sc.particlesEnabled = pe; release(); }
        })()`) as { err?: string; joined: number; bodies: number; peeled: number; act: number[]; draws: number[]; aa: unknown; joinedVsSockAlone: unknown; sockAloneAA: unknown; joinedVsParts: unknown; partsAA: unknown; joinedAgain: unknown; on: string; off: string };
        if (out.err) throw new Error(out.err);
        save(`${name}-sock-joined`, out.on); save(`${name}-sock-alone`, out.off);
        const row = { mode, profile, at, bodies: out.bodies, sockJoined: out.joined, peeled: out.peeled, act: out.act, draws: out.draws, aa: out.aa, joinedVsSockAlone: out.joinedVsSockAlone, sockAloneAA: out.sockAloneAA, joinedVsParts: out.joinedVsParts, partsAA: out.partsAA, joinedAgain: out.joinedAgain };
        results.push(row);
        console.log(`  ${mode} ${profile} ${at}s · bodies ${out.bodies}, sock joined in ${out.joined}, groups peeled ${out.peeled} · active joined ${out.act[0]} / sock alone ${out.act[1]} / every part ${out.act[2]} / joined again ${out.act[3]} · draws ${out.draws.join('/')} · A/A ${JSON.stringify(out.aa)} · JOINED VS SOCK ALONE ${JSON.stringify(out.joinedVsSockAlone)} (its A/A ${JSON.stringify(out.sockAloneAA)}) · joined vs every part ${JSON.stringify(out.joinedVsParts)} (A/A ${JSON.stringify(out.partsAA)}) · joined again ${JSON.stringify(out.joinedAgain)}`);
      }
      await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * ${RASTER}); })()`);
      await p.evaluate('window.__freeze = false');
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
    }
  } catch (e) {
    console.log(`${mode} ${profile}: FAILED ${String((e as Error).message).slice(0, 300)} ${errs.join(' | ')}`);
  } finally {
    await Promise.race([ctx.close(), sleep(30000)]);
  }
}

const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const mode of MODES) for (const profile of PROFILES) await run(b, mode, profile);
await b.close();
fs.writeFileSync(`${OUT}/ab-${TAG}.json`, JSON.stringify(results, null, 1));
