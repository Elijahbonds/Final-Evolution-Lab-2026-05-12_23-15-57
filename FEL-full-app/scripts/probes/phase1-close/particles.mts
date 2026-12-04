// PHASE1-CLOSE (lane/phase1-close, 2026-12-04; Phase 1 "Basketball: smooth on phones", docs/PLAN-FINISH-10PHASE.md): WHO puts the live
// particles in a hoops mode's worst particle frame. The `particles` number of a mobileBudget.json row is `_perf-sweep.mts`'s partsMax: the
// most live particles summed over the scene's systems in any recorded frame. This reads the same thing on the same page, profile, clock and
// pad, and names the systems behind it.
//   JOB=census  every frame of SECONDS game seconds (from START; the sweep's recorded window drops the first 30): each live system's name,
//               live count, capacity, emit rate, whether it is a one-shot burst (manualEmitCount) and its emitter. Written per run as
//               <OUT>/census-<TAG>-<mode>-<profile>-r<k>.json: the worst frame (all of its systems), each system's peak and first frame, and
//               the frames whose total is over LIMIT (default: the mode's row's budget).
//   JOB=shot    at each game second SHOT_AT the clock stops and the SAME frozen frame is rendered in ONE task (render loop stopped, the
//               scene's per-render hooks held): particles drawn / not drawn (scene.particlesEnabled; particles step only inside a render,
//               so the "drawn" renders come first and the "not drawn" ones cannot age them) with A/A controls both sides. Pixels read back
//               and compared in the page; <OUT>/<TAG>-<mode>-<profile>-<s>s-{with,without}.jpg and the systems live then.
//               SEL=warm: only the shader-warm bursts (an emitter point under the court, y < -50: the Dunk's preload) are left out of
//               the "without" renders (their layerMask 0 for that render), every other particle drawn both ways.
//   PAGE=http://127.0.0.1:3975/zone.html MODES=threepoint,dunk PROFILES=portrait,landscape RUNS=3 SEED=7 RASTER=4 QUERY='?perf=off'
//   OUT=<dir> TAG=census JOB=census npx tsx scripts/probes/phase1-close/particles.mts
import { chromium, type Browser } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';

const PAGE = process.env.PAGE ?? 'http://127.0.0.1:3975/zone.html';
const OUT = process.env.OUT ?? '/tmp/phase1-close';
const JOB = process.env.JOB ?? 'census';
const TAG = process.env.TAG ?? JOB;
const MODES = (process.env.MODES ?? 'threepoint').split(',').filter(Boolean);
const PROFILES = (process.env.PROFILES ?? 'portrait,landscape').split(',').filter(Boolean);
const RUNS = Number(process.env.RUNS ?? 1);
const THROTTLE = Number(process.env.THROTTLE ?? 4);
const RASTER = Number(process.env.RASTER ?? 4);
const SEED = Number(process.env.SEED ?? 7);
const SECONDS = Number(process.env.SECONDS ?? 6);
const QUERY = (process.env.QUERY ?? '?perf=off').replace(/^\?/, '');
const SHOT_AT = (process.env.SHOT_AT ?? '3').split(',').map(Number);
const SEL = process.env.SEL ?? 'all';
/** SHOT_WHEN=<regex>: instead of SHOT_AT, freeze on the first frame (after SHOT_AFTER game s) where a system whose name matches has
 *  particles — a make's net splash lands at a different game second from one load to the next. Up to SHOT_N such moments, each at least
 *  1 game s apart; the wait is capped at SHOT_MAXG game seconds. */
const SHOT_WHEN = process.env.SHOT_WHEN ?? '';
const SHOT_N = Number(process.env.SHOT_N ?? 1);
const SHOT_MAXG = Number(process.env.SHOT_MAXG ?? 40);
fs.mkdirSync(OUT, { recursive: true });
const VIEW: Record<string, { width: number; height: number }> = { portrait: { width: 390, height: 844 }, landscape: { width: 844, height: 390 } };
const ROW_LIMIT: Record<string, number> = (() => {
  try { const t = JSON.parse(fs.readFileSync('lib/babylon/config/mobileBudget.json', 'utf8')); return Object.fromEntries(Object.entries(t.modes).map(([k, v]) => [k, (v as { budget: { particles: number } }).budget.particles])); } catch { return {}; }
})();

// phase1-finish/ab.mts's INIT: _perf-sweep.mts's virtual clock (one 1/60 s step per display frame), seeded random, game-time intervals,
// the long load watchdog, plus window.__freeze (the clock stops) and a GL draw counter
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

/** The sweep's fake pad, and the per-frame particle census (the sweep's own sum, plus each live system). */
const INSTRUMENT = `(() => {
  const dev = window.__FEL_DEV__; const scene = dev.scene; const engine = scene.getEngine();
  const pad = { index: 0, id: 'fake-pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0,
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  navigator.getGamepads = () => [pad];
  const ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: pad }); window.dispatchEvent(ev);
  dev.instrument();
  const R = window.__REC = { t0: performance.now(), frames: [], peaks: {}, md: { tier: scene.metadata && scene.metadata.felTier, modeId: scene.metadata && scene.metadata.felModeId } };
  const em = (ps) => { const e = ps.emitter; if (!e) return null; if (typeof e.x === 'number' && !e.getAbsolutePosition) return [+e.x.toFixed(2), +e.y.toFixed(2), +e.z.toFixed(2)]; return e.name || 'mesh'; };
  engine.onEndFrameObservable.add(() => {
    const g = (performance.now() - R.t0) / 1000;
    pad.axes[0] = Math.sin(g * 0.7) * 0.8; pad.axes[1] = -0.6 + Math.cos(g * 0.5) * 0.3;
    const a = (g % 1.5) < 0.12; pad.buttons[0].pressed = a; pad.buttons[0].value = a ? 1 : 0; pad.timestamp = performance.now();
    let total = 0; const live = [];
    for (const ps of scene.particleSystems) {
      const n = ps.getActiveCount ? ps.getActiveCount() : 0; total += n;
      if (n > 0) {
        live.push({ name: ps.name, n, cap: ps.getCapacity ? ps.getCapacity() : -1, rate: ps.emitRate, manual: ps.manualEmitCount, started: ps.isStarted ? ps.isStarted() : null, emitter: em(ps) });
        const p = R.peaks[ps.name]; if (!p || n > p.n) R.peaks[ps.name] = { n, at: +g.toFixed(3), i: R.frames.length, first: p ? p.first : +g.toFixed(3) };
      }
    }
    R.frames.push({ i: R.frames.length, g: +g.toFixed(3), total, live, nsys: scene.particleSystems.length });
  });
  return 'ok';
})()`;

/** In the page, the render loop stopped and the per-render hooks held: render(), read the pixels back, compare (phase1-finish/ab.mts). */
const FROZEN = `
  const sc = window.__FEL_DEV__.scene, e = sc.getEngine(), cv = e.getRenderingCanvas();
  const loops = e._activeRenderLoops.slice(); e.stopRenderLoop();
  const held = [sc.onBeforeRenderObservable, sc.onAfterRenderObservable, sc.onBeforeAnimationsObservable, sc.onAfterAnimationsObservable, sc.onBeforeCameraRenderObservable, sc.onAfterCameraRenderObservable];
  const saved = held.map((o) => o.notifyObservers); for (const o of held) o.notifyObservers = () => true;
  const release = () => { held.forEach((o, i) => { o.notifyObservers = saved[i]; }); for (const f of loops) e.runRenderLoop(f); };
  const w = e.getRenderWidth(), h = e.getRenderHeight();
  const shot = (keep) => { const g0 = window.__gl; sc.render(false, true); const draws = window.__gl - g0; const a = new Uint8Array(w * h * 4); e._gl.readPixels(0, 0, w, h, e._gl.RGBA, e._gl.UNSIGNED_BYTE, a); return { draws, px: a, act: sc.getActiveMeshes().length, url: keep ? cv.toDataURL('image/jpeg', 0.92) : null }; };
  const cmp = (a, b) => { let n = 0, mx = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d) { n++; if (d > mx) mx = d; } } return { px: n, max: mx }; };
  const liveNow = () => sc.particleSystems.filter((ps) => ps.getActiveCount() > 0).map((ps) => ({ name: ps.name, n: ps.getActiveCount() }));
`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const frames = (n: number) => `new Promise((res) => { let k = 0; const f = () => { if (++k >= ${n}) res(1); else requestAnimationFrame(f); }; requestAnimationFrame(f); })`;
const save = (name: string, url: string | null) => { if (url) fs.writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(url.split(',')[1], 'base64')); };
type Frame = { i: number; g: number; total: number; nsys: number; live: Array<{ name: string; n: number }> };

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
    if (JOB === 'census') {
      while ((await game()) < SECONDS && Date.now() - tPlay < 600000) await p.waitForTimeout(400);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      const R = await p.evaluate(() => { const r = (window as any).__REC; return { frames: r.frames, peaks: r.peaks, md: r.md }; }) as { frames: Frame[]; peaks: Record<string, unknown>; md: unknown };
      const rec = R.frames.slice(Math.min(30, Math.floor(R.frames.length / 4)));   // the sweep's window: its first frames carry the throttle switch
      const worstOf = (fs0: Frame[]) => fs0.reduce((a, f) => (f.total > a.total ? f : a), { total: -1 } as Frame);
      const worst = worstOf(rec), worstAll = worstOf(R.frames);
      const limit = Number(process.env.LIMIT ?? ROW_LIMIT[mode] ?? 0);
      const over = rec.filter((f) => f.total > limit).map((f) => ({ i: f.i, g: f.g, total: f.total, live: f.live.map((s) => `${s.name}:${s.n}`).join(' ') }));
      const out = { mode, profile, run: k, md: R.md, frames: R.frames.length, recorded: rec.length, limit, partsMax: worst.total, worst, worstAllFrames: worstAll, peaks: R.peaks, overLimit: over };
      fs.writeFileSync(`${OUT}/census-${TAG}-${mode}-${profile}-r${k}.json`, JSON.stringify(out, null, 1));
      console.log(`  ${mode} ${profile} r${k}: partsMax ${worst.total} (limit ${limit}) at g ${worst.g}s frame ${worst.i} · ${worst.live?.map((s) => `${s.name} ${s.n}`).join(', ') || '-'} · ${over.length} frames over · first 30 frames' max ${worstAll.total} · md ${JSON.stringify(R.md)} · peaks ${JSON.stringify(R.peaks)}`);
      return;
    }
    const moments: number[] = SHOT_WHEN ? Array.from({ length: SHOT_N }, () => NaN) : SHOT_AT;
    let after = Number(process.env.SHOT_AFTER ?? 0);
    for (let mi = 0; mi < moments.length; mi++) {
      let at = moments[mi];
      if (SHOT_WHEN) {
        // freeze at the end of the first frame where a matching system is live (the clock stops before the next frame's step)
        await p.evaluate(`(() => { const sc = window.__FEL_DEV__.scene, t0 = window.__REC.t0, re = new RegExp(${JSON.stringify(SHOT_WHEN)});
          window.__hit = null; const o = sc.getEngine().onEndFrameObservable.add(() => { const g = (performance.now() - t0) / 1000;
            if (g < ${after} || window.__freeze) return; if (sc.particleSystems.some((ps) => re.test(ps.name) && ps.getActiveCount() > 0)) { window.__freeze = true; window.__hit = g; sc.getEngine().onEndFrameObservable.remove(o); } }); })()`);
        while (Date.now() - tPlay < 900000) { const st = await p.evaluate(() => ({ hit: (window as any).__hit as number | null, g: (performance.now() - (window as any).__REC.t0) / 1000 })); if (st.hit !== null || st.g > SHOT_MAXG) { at = st.hit ?? NaN; break; } await p.waitForTimeout(300); }
        if (!Number.isFinite(at)) { console.log(`  ${mode} ${profile} r${k}: no ${SHOT_WHEN} by game ${SHOT_MAXG}s`); break; }
        at = Math.round(at * 1000) / 1000; after = at + 1;
      } else {
        while ((await game()) < at - 0.3 && Date.now() - tPlay < 600000) await p.waitForTimeout(200);
        await p.evaluate(`new Promise((res) => { const t0 = window.__REC.t0; const f = () => { if ((performance.now() - t0) / 1000 >= ${at}) { window.__freeze = true; res(1); } else requestAnimationFrame(f); }; requestAnimationFrame(f); })`);
      }
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() / ${RASTER}); })()`);
      await p.evaluate(frames(2));
      const name = `${TAG}-${mode}-${profile}-r${k}-${at}s`;
      const out = await p.evaluate(`(async () => {
        ${FROZEN}
        const pe = sc.particlesEnabled;
        const warm = (ps) => { const em = ps.emitter; return !!em && typeof em.y === 'number' && !em.getAbsolutePosition && em.y < -50; };
        const sel = ${JSON.stringify(SEL)} === 'warm' ? sc.particleSystems.filter(warm) : null;
        const masks = sel ? sel.map((ps) => ps.layerMask) : null;
        const hide = (on) => { if (sel) sel.forEach((ps, i) => { ps.layerMask = on ? 0 : masks[i]; }); else sc.particlesEnabled = !on; };
        const hidden = sel ? sel.filter((ps) => ps.getActiveCount() > 0).map((ps) => ps.name + ':' + ps.getActiveCount()) : ['all'];
        try {
          const live = liveNow();
          // particles drawn: the first render steps them (their own clock), the second is the A/A of a still frame only if they did not
          // move — so the "with" pair is A/A'd after holding their update: animate() is the step, held for the second render
          const a = shot(true);
          const stepped = sc.particleSystems.map((ps) => ps.animate); for (const ps of sc.particleSystems) ps.animate = () => {};
          const a2 = shot(false);
          hide(true); const b = shot(true), b2 = shot(false);
          hide(false); const c = shot(false);
          sc.particleSystems.forEach((ps, i) => { ps.animate = stepped[i]; });
          return { w, h, live, hidden, draws: [a.draws, a2.draws, b.draws, b2.draws, c.draws], aa: cmp(a.px, a2.px), withWithout: cmp(a2.px, b.px), bb: cmp(b.px, b2.px), back: cmp(a2.px, c.px), on: a.url, off: b.url };
        } finally { sc.particlesEnabled = pe; if (sel) sel.forEach((ps, i) => { ps.layerMask = masks[i]; }); release(); }
      })()`) as { w: number; h: number; live: unknown; hidden: string[]; draws: number[]; aa: unknown; withWithout: unknown; bb: unknown; back: unknown; on: string; off: string };
      save(`${name}-with`, out.on); save(`${name}-without`, out.off);
      const row = { mode, profile, run: k, at, sel: SEL, live: out.live, hidden: out.hidden, draws: out.draws, aa: out.aa, withWithout: out.withWithout, withoutAA: out.bb, withAgain: out.back };
      fs.appendFileSync(`${OUT}/shot-${TAG}.jsonl`, JSON.stringify(row) + '\n');
      console.log(`  ${mode} ${profile} r${k} ${at}s live ${JSON.stringify(out.live)} · left out ${out.hidden.join(' ') || 'nothing live'} · draws ${out.draws.join('/')} · A/A ${JSON.stringify(out.aa)} · WITH VS WITHOUT ${JSON.stringify(out.withWithout)} · without A/A ${JSON.stringify(out.bb)} · with again ${JSON.stringify(out.back)}`);
      await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * ${RASTER}); })()`);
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
