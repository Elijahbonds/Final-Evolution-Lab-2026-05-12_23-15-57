// _perf-sweep — what does each mode cost a 3–4-year-old phone? (perf-guard, owner request 2026-10-06)
//
// Owner: "Make sure it's not gonna lag or overheat people's phone." This loads registered modes through the real
// ModeHarness (/dev/mode/<id>) as a phone — 390×844 portrait and/or 844×390 landscape, isMobile + hasTouch at DPR 3,
// so the harness picks the MOBILE tier the way a phone does — throttles the page's JS 4× over CDP (about a 2021
// mid-range Android against this box's cores), plays a few seconds with a fake pad, and records per mode:
//   JS per frame (p50/p95, REAL clock; split into harness+mode update, animation+layers, and render submission),
//   draw calls, active meshes, active vertices, skinned bodies, particles (live), texture MB, render-target passes
//   (shadow maps, post passes), the backing resolution and a fill proxy (backing pixels × full-screen passes).
// GPU time cannot be measured under SwiftShader (it rasterises on the CPU in another process): draw calls, vertices and
// fill are the GPU proxies, and the JS split is the CPU cost.
// VIRTUAL TIME: each animation frame is 1/60 s of GAME time however slow the software GL is, so every mode plays the same
// seconds on any box. The JS timings read the real clock (saved before the override).
//
//   PORT=3230 CHROMIUM_EXE=/opt/pw-browsers/chromium-1194/chrome-linux/chrome \
//   MODES=dunk,onevone PROFILES=portrait,landscape SECONDS=6 OUT=<dir> npx tsx scripts/probes/_perf-sweep.mts
//
// PHONE-PERF (2026-10-14) — what the phone pass learned running this, folded back in:
//   * ONE 1/60 s STEP PER DISPLAY FRAME. The clock stepped once per rAF CALLBACK, so with two rAF users registered (the
//     harness and anything else) game time ran 2x fast: a 6 s run played 3 s of frames. Every callback in a frame shares
//     the real timestamp; the step keys on it.
//   * INTERVALS ON GAME TIME. RenderWatchdog samples the frame every 1 s (a canvas readback + PNG encode). On the wall clock
//     of a software-GL box (~1 game frame per real second) that was nearly every frame — 30 % of a 3v3 profile — where a
//     phone pays it once per 30–150 frames. setInterval now fires on the virtual clock (VINTERVAL=0: the wall clock).
//   * SEED=<n>: Math.random is mulberry32(n) and Date.now a constant, so a before and an after draw the same venues,
//     questions and casts (who_scene_it's texture list moved 224 → 342 MB between unseeded runs on the draw alone).
//   * Per frame also: shadow-map draws (the draw counter around every shadow map's render) and other render-target draws;
//     the JS heap (peak in play, retained after a forced GC, and the allocation churn per game second); a fixed workload
//     timed outside the frame every 10th frame (calibMs: the box's speed now — a shared box's load moves frame times 3x).
//   * PAGE=<url>: a static page (the esbuild bundle of lib/babylon + registry) instead of /dev/mode/<id>; it must publish
//     window.__phase and window.__bus. RASTER=<k>: cut the backing k× after load (same viewport, tier, camera and culling,
//     so the same draws, meshes and CPU work); SwiftShader rasterises on this box's CPU and a 780×1688 frame takes seconds.
import { chromium, type Browser } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from './_chromium.mts';
import * as sbNs from '../../lib/babylon/core/skinnedBodies.ts';
// lane/skinned-count (owner 2026-12-03, "Fix the counter to count people"): `bodies` is PEOPLE — the visible skeletons that share a
// rig (one transform-node set) are one body, so a player's eyes, body, shoes, shorts and top (each on its own copy of the 22-bone rig)
// count once. `skeletonBodies` keeps the old reading (visible skeleton objects) beside it, and `bodyGroups` names each body's skeletons.
const { SKINNED_BODY_GROUPS_JS } = ((sbNs as unknown as { default?: typeof sbNs }).default ?? sbNs);
// lane/art-pipeline: a compressed (KTX2) map priced at its block format's rate, beside the RGBA8 count (lib/babylon/core/textureBytes.ts)
import * as tbNs from '../../lib/babylon/core/textureBytes.ts';
const { TEXTURE_BYTES_JS } = ((tbNs as unknown as { default?: typeof tbNs }).default ?? tbNs);

const PORT = process.env.PORT ?? '3230';
const OUT = process.env.OUT ?? '/tmp/perf-sweep';
const SECONDS = Number(process.env.SECONDS ?? 6);
const THROTTLE = Number(process.env.THROTTLE ?? 4);
const PROFILES = (process.env.PROFILES ?? 'portrait').split(',').filter(Boolean);
const MODES = (process.env.MODES ?? 'dunk').split(',').filter(Boolean);
const TAG = process.env.TAG ?? 'before';
const PAGE = process.env.PAGE ?? '';
const RASTER = Number(process.env.RASTER ?? 1);
/** `?perf=off` measures the harness as it was before the guard (the guard installs nothing); '' measures it on. */
const QUERY = process.env.QUERY ?? (TAG === 'before' ? '?perf=off' : '');
fs.mkdirSync(OUT, { recursive: true });

const VIEW: Record<string, { width: number; height: number }> = {
  portrait: { width: 390, height: 844 },
  landscape: { width: 844, height: 390 },
};

// REALTIME=1 keeps the page's own clock: the governor then sees this box's real frame times and steps (the "after"
// behaviour run); the default virtual clock makes every mode play the same game seconds (the content measurement).
const REALTIME = !!process.env.REALTIME;
const SEED = process.env.SEED;
const TRACE = process.env.TRACE_WORST === '1';
const START_WHEN_BAKED = process.env.START_WHEN_BAKED === '1';
const INIT = `(() => {
  const realNow = performance.now.bind(performance);
  window.__realNow = realNow;
  if (!${REALTIME}) {
    let vt = realNow(); const raf = window.requestAnimationFrame.bind(window);
    // lane/finish-p7: IDLE_REAL_MS=<ms> lets the virtual clock catch up with the real one when no frame has stepped it for that long
    // (a load that waits on a timer with no render loop, such as the shader pre-warm's 8 s cap in golf and derby, never ends on a
    // frozen clock). Off by default: the clock is the one every row was measured on.
    let lastReal = realNow(); const IDLE = ${Number(process.env.IDLE_REAL_MS ?? 0)};
    performance.now = () => { if (IDLE > 0) { const r = realNow(); if (r - lastReal > IDLE) { vt += r - lastReal; lastReal = r; } } return vt; };
    let lastTs = -1;   // one step per display frame: every callback in a frame shares the real timestamp
    window.requestAnimationFrame = (cb) => raf((ts) => { if (ts !== lastTs) { lastTs = ts; vt += 1000 / 60; lastReal = realNow(); } cb(vt); });
    if (${process.env.VINTERVAL !== '0'}) {
      const si = window.setInterval.bind(window);
      window.setInterval = (fn, ms, ...a) => { let last = performance.now(); const want = Math.max(1, Number(ms) || 0); return si(() => { const n = performance.now(); if (n - last >= want) { last = n; fn(...a); } }, Math.min(want, 50)); };
    }
  }
  if (${SEED !== undefined}) {
    let t = ${Number(SEED ?? 0)} >>> 0;
    Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
    const D = 1.7e12; Date.now = () => D;
  }
  window.__name = window.__name || function (f) { return f; };
  // the harness's 20 s load watchdog (LOAD_WATCHDOG_MS) is a phone-on-a-network guard; a dev build on software GL on a
  // shared box can take longer than that to parse a venue, so the probe gives a load 5 minutes instead
  const st = window.setTimeout.bind(window);
  window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a);
})()`;

/** Installed once the mode is playing: a fake pad that keeps the hero busy, and the per-frame recorder. */
const INSTRUMENT = `(() => {
  const dev = window.__FEL_DEV__; const scene = dev.scene; const engine = scene.getEngine(); const now = window.__realNow;
  const pad = { index: 0, id: 'fake-pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0,
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__PAD = pad; navigator.getGamepads = () => [pad];
  const ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: pad }); window.dispatchEvent(ev);
  const si = dev.instrument();
  const R = window.__REC = { frames: [], t0: performance.now(), gov: [], calib: [] };
  // every render target's draws, split: the shadow maps vs the rest (a mirror, a crowd snapshot, a depth pass)
  const hooked = new WeakSet(); let sd = 0, od = 0;
  const hook = (rt, isShadow) => {
    if (!rt || hooked.has(rt)) return; hooked.add(rt); let d0 = 0;
    rt.onBeforeRenderObservable.add(() => { d0 = engine._drawCalls.current; });
    rt.onAfterRenderObservable.add(() => { const d = engine._drawCalls.current - d0; if (isShadow) sd += d; else od += d; });
  };
  const scan = () => {
    for (const l of scene.lights) { const sg = l.getShadowGenerator && l.getShadowGenerator(); if (sg && sg.getShadowMap) hook(sg.getShadowMap(), true); }
    for (const rt of scene.customRenderTargets) hook(rt, false);
  };
  const heap = () => (performance.memory ? performance.memory.usedJSHeapSize : 0);
  let h0 = heap(); R.churn = 0; R.peak = h0;
  // the guard's own readout (window.__FEL_PERF__, published in dev): its level, cap and scale every 2 s
  setInterval(() => { const g = window.__FEL_PERF__; if (g) { const s = g.state(); R.gov.push({ t: Math.round((performance.now() - R.t0) / 100) / 10, cap: s.cap, level: s.level, scale: s.renderScale, fps: Math.round(s.fps), js: Math.round(s.workP50 * 10) / 10, thermal: s.thermal, reason: s.reason }); } }, 2000);
  let tb = 0, ta = 0, taa = 0;
  engine.onBeginFrameObservable.add(() => { tb = now(); sd = 0; od = 0; scan(); });
  scene.onBeforeAnimationsObservable.add(() => { ta = now(); });
  scene.onAfterAnimationsObservable.add(() => { taa = now(); });
  engine.onEndFrameObservable.add(() => {
    const te = now();
    let whole = 0; if (window.__flip && window.__flip.whole) { const gl = engine._gl, px = window.__flipPx || (window.__flipPx = new Uint8Array(4)); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); whole = now() - tb; }   // the picture done, not only asked for
    // the pad: a slow circle on the left stick, A tapped every ~1.5 s of game time
    const g = (performance.now() - R.t0) / 1000;
    pad.axes[0] = Math.sin(g * 0.7) * 0.8; pad.axes[1] = -0.6 + Math.cos(g * 0.5) * 0.3;
    const a = ${process.env.PAD === 'supers'} ? (g % 0.45) < 0.08 : (g % 1.5) < 0.12; pad.buttons[0].pressed = a; pad.buttons[0].value = a ? 1 : 0; pad.timestamp = performance.now();
    // lane/combat-hud (PAD=supers): A every 0.45 s fills the meter, Y every 1.6 s throws whatever super it buys (the stick's circle
    // pulls it back from the foe part of the time: the special), so the rows are measured with the supers' beats in them
    if (${process.env.PAD === 'supers'}) { const y = (g % 1.6) > 1.48; pad.buttons[3].pressed = y; pad.buttons[3].value = y ? 1 : 0; }
    // lane/fight-perf (STAGE_SUPERS=1): the rig's pad rarely fills a meter, so a super's beat is staged through the probes' seams every
    // 2.4 s from 3 s on, the three tiers in turn: the director's start (scene.metadata.felSupers: its pick with a full meter and the
    // stick back / a full meter / a reeling foe at 10%), and 0.3 s later its land with the heavy impact the mode draws for it (felCombatFx:
    // the hit, and the slam a finisher adds). The look of a super on the scene's counters; no damage, no meter, no round changes.
    // FREEZE_AT=<game s>: the loop stops there, so two runs with different knobs photograph the same moment (with SECONDS the same; SHOT=1)
    if (${Number(process.env.FREEZE_AT ?? 0)} > 0 && !window.__stFroze && g > ${Number(process.env.FREEZE_AT ?? 0)}) { window.__stFroze = 1; scene.getEngine().stopRenderLoop(); }
    if (${process.env.STAGE_SUPERS === '1'} && g > 3) { try {
      const md = scene.metadata || {}; const S = md.felSupers, F = md.felCombatFx, fi = md.fight;
      const k = Math.floor((g - 3) / 2.4), ph = (g - 3) - k * 2.4;
      const h = window.__FEL_DEV__.hero ? window.__FEL_DEV__.hero() : null; let root = h; while (root && root.parent) root = root.parent;
      // lane/fight-b: the adventure family has a director but neither the fight seam nor combatFx (its hits come off the bus): the same three
      // tiers are staged through the director alone, at a foe 1.5 m ahead
      if (S && !F && !fi && root && root.getAbsolutePosition) {
        const at = () => root.getAbsolutePosition();   // read live: the runner does not stop for a staged super
        if (window.__stK !== k) { window.__stK = k; window.__stDef = null;
          const asks = [{ stickAway: true, meter01: 1, foeHp01: 0.8, foeStaggered: false, inReach: true }, { stickAway: false, meter01: 1, foeHp01: 0.8, foeStaggered: false, inReach: true }, { stickAway: false, meter01: 0.2, foeHp01: 0.1, foeStaggered: true, inReach: true }];
          const d = S.pick(asks[k % 3], 'stage' + k);
          if (d) { window.__stDef = d; window.__stN = (window.__stN || 0) + 1; S.start(d, { mine: true, atk: () => ({ x: at().x, z: at().z }), def: () => ({ x: at().x, z: at().z + 1.5 }), windupSec: 0.28 }, undefined, 'stage' + k); } }
        if (window.__stDef && ph > 0.3) { const d = window.__stDef; window.__stDef = null; S.land(d, true); }
      }
      if (S && F && fi && fi.foe && root && root.getAbsolutePosition) {
        const me = root.getAbsolutePosition(); const o = fi.foe() || { dx: 0, dz: 1.5 };
        const foe = { x: me.x + o.dx, z: me.z + o.dz };
        if (window.__stK !== k) { window.__stK = k; window.__stDef = null;
          const asks = [{ stickAway: true, meter01: 1, foeHp01: 0.8, foeStaggered: false, inReach: true }, { stickAway: false, meter01: 1, foeHp01: 0.8, foeStaggered: false, inReach: true }, { stickAway: false, meter01: 0.2, foeHp01: 0.1, foeStaggered: true, inReach: true }];
          const d = S.pick(asks[k % 3], 'stage' + k);
          if (d) { window.__stDef = d; S.start(d, { mine: true, atk: () => ({ x: me.x, z: me.z }), def: () => foe, windupSec: 0.28 }, undefined, 'stage' + k); }
        }
        if (window.__stDef && ph > 0.3) { const d = window.__stDef; window.__stDef = null; S.land(d, true);
          const at = new (me.constructor)(foe.x, 1.2, foe.z); F.hit(at, { x: me.x, z: me.z }, 'heavy'); if (d.tier !== 'special') F.slam(new (me.constructor)(foe.x, 0, foe.z), 1.2, '#ffb070'); }
      }
      // FREEZE_SUPER=1: near the end the loop stops inside a staged super's beat, so SHOT=1 photographs it (a picture run, not a measured one)
      if (${process.env.FREEZE_SUPER === '1'} && !window.__stFroze && g > ${Number(process.env.SECONDS ?? 12)} - 4 && ph > 0.18 && ph < 0.9) { window.__stFroze = 1; scene.getEngine().stopRenderLoop(); }
    } catch (e) { window.__stErr = String(e).slice(0, 200); } }
    const h = heap(); if (h > h0) R.churn += h - h0; h0 = h; if (h > R.peak) R.peak = h;
    if (R.frames.length % 10 === 5) { const c0 = now(); let x = 0; for (let i = 0; i < 200000; i++) x += Math.sqrt(i) * 1.0001; R.calib.push(now() - c0 + (x < 0 ? 1 : 0)); }
    if (!ta) return;
    let parts = 0;
    for (const ps of scene.particleSystems) parts += ps.getActiveCount ? ps.getActiveCount() : 0;
    const act = scene.getActiveMeshes();
    let verts = 0; for (let i = 0; i < act.length; i++) verts += act.data[i].getTotalVertices();
    const fr0 = {
      work: te - tb, update: ta - tb, anim: taa - ta, render: te - taa,
      draws: si.drawCallsCounter.current, shadowDraws: sd, rtDraws: od, meshes: act.length, verts, parts, psys: scene.particleSystems.length,
    };
    // hoops-items (TRACE_WORST=1): the shadow cache's bakes so far and why the last one ran, and the body merge's counters, per frame
    if (${process.env.TRACE_WORST === '1'}) {
      const sc = scene.metadata && scene.metadata.felShadowCache; const st = sc ? sc.stats() : null;
      const bm = scene.__felBodyMerge; const ms = bm ? bm.stats() : null;
      Object.assign(fr0, { bakes: st ? st.bakes : -1, bakeWhy: st ? String(st.lastReason) : '', cacheState: st ? st.state : '', moving: st ? st.moving : -1, statics: st ? st.statics : -1,
        swapped: ms ? ms.swapped : -1, dissolves: ms ? ms.dissolves : -1, builds: ms ? ms.builds : -1, lastDissolve: ms ? String(ms.lastDissolve).slice(0, 80) : '', g: Math.round((performance.now() - R.t0) / 16.667) });
    }
    // lane/swap-in (FRAMES=1): what a slow frame may hold beside the work itself: memory handed out or collected, shaders built, textures added
    if (${process.env.FRAMES === '1'}) { const E = scene.getEngine(), fx = Object.keys(E._compiledEffects || {}).length, tx = (E._internalTexturesCache || []).length; Object.assign(fr0, { dh: h - (R.hf ?? h), fx: fx - (R.fx ?? fx), tx: tx - (R.tx ?? tx), g: Math.round((performance.now() - R.t0) / 16.667) }); R.hf = h; R.fx = fx; R.tx = tx;
      // which ones: every shader not seen before, whose mesh draws with it, and what differs from the one that mesh had (the run's list goes into the frames file)
      const seen = R.fxSeen || (R.fxSeen = new Set()), first = seen.size === 0, late = [];
      for (const k in E._compiledEffects) if (!seen.has(k)) { seen.add(k); if (!first) late.push(E._compiledEffects[k]); }
      if (late.length) { const had = R.fxHad || (R.fxHad = new Map()), out = R.fxLate || (R.fxLate = []);
        for (const ef of late) { const by = []; for (const m of scene.meshes) for (const sm of m.subMeshes || []) for (const dw of sm._drawWrappers || []) if (dw && dw.effect === ef && by.length < 6) by.push(m.name + (m.material ? ' (' + m.material.name + ')' : ''));
          const nm = ef.name && typeof ef.name === 'object' ? ef.name.vertex || ef.name.vertexElement || '?' : String(ef.name), d = String(ef.defines || '').split('\\n').map((x) => x.replace('#define ', '').trim()).filter(Boolean), was = had.get(nm + by[0]) || had.get(nm) || [];
          out.push({ g: Math.round((performance.now() - R.t0) / 16.667), nm, by, plus: d.filter((x) => !was.includes(x)).slice(0, 24), minus: was.filter((x) => !d.includes(x)).slice(0, 24) }); had.set(nm, d); had.set(nm + by[0], d); } } }
    if (window.__flip) { const F = window.__flip; fr0.flipOn = F.on ? 1 : 0; fr0.flipSince = F.since; fr0.flipMs = F.ms; fr0.flipN = F.n; }   // lane/art-on: swap-in/flip.sh's page
    if (whole) fr0.whole = whole;
    R.frames.push(fr0);
    // lane/fight-perf (WHY=1): what the worst frames hold. On each new maximum (after the first 30 frames, the ones the rows skip) of
    // active meshes, live particles or draws, the active meshes grouped by name (trailing numbers dropped), each live system by name,
    // and the shadow cache's last bake reason. Off by default: nothing changes for the rows' runs.
    if (${process.env.WHY === '1'} && R.frames.length > 30) {
      const W = R.why || (R.why = { m: -1, p: -1, d: -1, meshes: null, parts: null, draws: null });
      const gNow = Math.round((performance.now() - R.t0) / 100) / 10;
      const grp = () => { const c = {}; for (let i = 0; i < act.length; i++) { const k = String(act.data[i].name).replace(/[ _.#-]*\\d+$/, ''); c[k] = (c[k] || 0) + 1; } return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 90); };
      const sysl = () => scene.particleSystems.filter((ps) => ps.getActiveCount && ps.getActiveCount() > 0).map((ps) => ps.name + ':' + ps.getActiveCount());
      if (fr0.meshes > W.m) { W.m = fr0.meshes; W.meshes = { g: gNow, n: fr0.meshes, draws: fr0.draws, groups: grp() }; }
      if (fr0.parts > W.p) { W.p = fr0.parts; W.parts = { g: gNow, n: fr0.parts, sys: sysl() }; }
      if (fr0.draws > W.d) { const sc = scene.metadata && scene.metadata.felShadowCache; const st = sc ? sc.stats() : null;
        W.d = fr0.draws; W.draws = { g: gNow, n: fr0.draws, shadow: sd, rt: od, meshes: fr0.meshes, bake: st ? String(st.lastReason) + ':' + st.bakes + ':' + st.state + ':' + (st.lastWho || '') : 'none', groups: grp(),
          bm: scene.__felBodyMerge ? scene.__felBodyMerge.detail().map((b) => b.root + ' | ' + b.lastChange + ' | ' + String(b.lastBuild).slice(0, 160) + ' | stable ' + b.stable + ' built ' + b.built + ' | inel ' + b.ineligible.join(',') + ' | ' + b.groups.map((x) => x.slice(-60)).join(' ; ')) : null }; }   // + the body merge's bodies at that frame (what last unmerged each)
    }
    ta = 0;
  });
  return 'ok';
})()`;

/** hoops-followups (TRACE_WORST=1): from the READY card on, every frame's draws, shadow-map draws, the cache's bakes and the phase —
 *  the frames between the START press and the main recorder (it starts ~1 s of real time later) are otherwise never seen. */
const EARLY = `(() => {
  if (window.__EARLY) return 'again';
  const scene = window.__FEL_DEV__.scene; const engine = scene.getEngine(); const si = window.__FEL_DEV__.instrument();
  const E = window.__EARLY = [];
  let sd = 0; const hooked = new WeakSet();
  const hook = (rt) => { if (!rt || hooked.has(rt)) return; hooked.add(rt); let d0 = 0;
    rt.onBeforeRenderObservable.add(() => { d0 = engine._drawCalls.current; }); rt.onAfterRenderObservable.add(() => { sd += engine._drawCalls.current - d0; }); };
  engine.onBeginFrameObservable.add(() => { sd = 0; for (const l of scene.lights) { const g = l.getShadowGenerator && l.getShadowGenerator(); if (g && g.getShadowMap) hook(g.getShadowMap()); } });
  engine.onEndFrameObservable.add(() => {
    if (E.length > 4000) return;
    const sc = scene.metadata && scene.metadata.felShadowCache; const st = sc ? sc.stats() : null;
    E.push({ phase: String(window.__phase || ''), draws: si.drawCallsCounter.current, shadowDraws: sd, bakes: st ? st.bakes : -1, why: st ? String(st.lastReason) : '', state: st ? st.state : '' });
  });
  return 'ok';
})()`;

const SNAPSHOT = `(() => {
  const scene = window.__FEL_DEV__.scene; const engine = scene.getEngine();
  const cache = engine._internalTexturesCache || [];
  const RT = new Set([5, 6, 12, 14]);
  let texB = 0, rtB = 0, texGpuB = 0;   // texB: every map as RGBA8 (the rows' basis until 2026-12-14); texGpuB: a compressed map at its format's rate (textureBytes.ts; the rows' basis from 2026-12-14, lane/phone-ktx2)
  for (const t of cache) {
    const b = t.width * t.height * 4 * (t.generateMipMaps ? 1.33 : 1) * (t.isCube ? 6 : 1) * (t.is3D ? Math.max(1, t.depth) : 1);
    if (RT.has(t.source)) rtB += b; else { texB += b; texGpuB += (${TEXTURE_BYTES_JS})(t); }
  }
  const shadows = [];
  for (const l of scene.lights) {
    const sg = l.getShadowGenerator && l.getShadowGenerator();
    if (!sg) continue;
    const map = sg.getShadowMap && sg.getShadowMap();
    const size = map ? map.getSize().width : 0;
    shadows.push({ size, cascades: sg.numCascades || 1, casters: map && map.renderList ? map.renderList.length : 0, blur: !!sg.useBlurExponentialShadowMap, refresh: map ? map.refreshRate : 1 });
  }
  const cam = scene.activeCamera;
  const pps = cam && cam._postProcesses ? cam._postProcesses.filter(Boolean).length : 0;
  const skeletonBodies = scene.skeletons.filter((sk) => scene.meshes.some((m) => m.skeleton === sk && m.isEnabled() && m.isVisible)).length;
  const groups = (${SKINNED_BODY_GROUPS_JS})(scene);
  const bodies = groups.length;
  const bodyGroups = groups.map((g) => g.map((sk) => sk.name + '/' + sk.bones.length));
  const w = engine.getRenderWidth(), h = engine.getRenderHeight();
  return {
    tier: scene.metadata && scene.metadata.felTier, backing: w + 'x' + h, backingPx: w * h, hwScale: engine.getHardwareScalingLevel(),
    texMb: texB / 1048576, texGpuMb: texGpuB / 1048576, rtMb: rtB / 1048576, shadows, postPasses: pps, customRT: scene.customRenderTargets.length,
    bodies, skeletonBodies, bodyGroups, skeletons: scene.skeletons.length, meshesTotal: scene.meshes.length, materials: scene.materials.length,
    animGroups: scene.animationGroups.filter((g) => g.isPlaying).length,
    beforeRenderObs: scene.onBeforeRenderObservable.observers.length, afterAnimObs: scene.onAfterAnimationsObservable.observers.length,
    gov: window.__FEL_PERF__ ? window.__FEL_PERF__.state() : null,
  };
})()`;

function pct(a: number[], p: number): number {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))];
}

interface Row { mode: string; profile: string; ok: boolean; note?: string; [k: string]: unknown }

async function run(b: Browser, mode: string, profile: string): Promise<Row> {
  const ctx = await b.newContext({ viewport: VIEW[profile], deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ content: INIT });
  const p = await Promise.race([ctx.newPage(), new Promise<never>((_, rej) => setTimeout(() => rej(new Error('newPage timed out')), 120000))]);
  const errs: string[] = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 120)));
  const cons: string[] = [];
  const supers: string[] = [];   // lane/combat-hud: the supers thrown ('[SUPER] <id> me|foe <CALL>')
  p.on('response', (r) => { if (r.status() === 404 && !r.url().includes('/api/') && cons.length < 6) cons.push(`404 ${r.url().slice(-90)}`); });   // lane/combat-hud: name a missing file (not the API, which a static page has none of)
  if (process.env.VERBOSE) p.on('console', (m) => { if (/^\[(FEL-PERF|FEL-MODE|ARENA|SUPER)\]/.test(m.text())) console.log(`  [${mode}/${profile}] ${m.text().slice(0, 150)}`); });   // lane/combat-hud: the load's own steps, live
  p.on('console', (m) => { if (m.text().startsWith('[SUPER]')) supers.push(m.text().slice(8, 60)); if (m.type() === 'error' || /FEL-MODE|load failed|WATCHDOG/.test(m.text())) cons.push(m.text().slice(0, 160)); });
  // a renderer the OOM killer took (a shared box) must not hang the sweep: every evaluate races the crash and a timeout
  let crashed = false;
  const crash = new Promise<never>((_, rej) => p.on('crash', () => { crashed = true; rej(new Error('page crashed')); }));
  crash.catch(() => {});
  const ev = <T,>(fn: string | (() => T)): Promise<T> => Promise.race([
    p.evaluate(fn as never) as Promise<T>, crash,
    new Promise<never>((_, rej) => setTimeout(() => rej(new Error('evaluate timed out')), 120000)),
  ]);
  const t0 = Date.now();
  try {
    const url = PAGE ? `${PAGE}?mode=${mode}${QUERY ? '&' + QUERY.replace(/^\?/, '') : ''}` : `http://127.0.0.1:${PORT}/dev/mode/${mode}${QUERY}`;
    await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 240000 });
    let state = '';
    let rasterCut = false, cacheAtStart = '';
    for (let i = 0; i < (START_WHEN_BAKED ? 600 : Number(process.env.LOAD_TRIES ?? 180)); i++) {   // lane/finish-p7: LOAD_TRIES=<n> waits longer for a mode whose phone load is slow on this box (derby, golf)
      state = await ev(() => (window as any).__phase ?? (/DEV · \S+ · (\w+)/.exec(document.body.innerText) ?? [])[1] ?? '');
      if (process.env.VERBOSE && i % 10 === 0) console.log(`  [${mode}/${profile}] t+${((Date.now() - t0) / 1000).toFixed(0)}s phase "${state}"`);
      if (state === 'playing') break;
      if (state === 'error') break;
      if (state === 'ready' || (PAGE && state && state !== 'loading' && i % 4 === 3)) {
        // hoops-followups (START_WHEN_BAKED=1): a player who reads the READY card first — the probe presses START only once the
        // shadow cache has made its first bake (or has none / is off), at the cut backing so the READY frames come quickly
        if (START_WHEN_BAKED && state === 'ready') {
          if (RASTER !== 1 && !rasterCut) { rasterCut = true; await ev(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * ${RASTER}); })()`); }
          const cs = await ev(() => { const sc = (window as any).__FEL_DEV__?.scene?.metadata?.felShadowCache; const st = sc ? sc.stats() : null; return st ? `${st.state}:${st.bakes}` : 'none'; });
          if (/^(warming|idle):/.test(cs) || cs === 'cached:0') { await p.waitForTimeout(1000); continue; }
        }
        if (TRACE && state === 'ready') await ev(EARLY).catch(() => '');
        if (TRACE && !cacheAtStart) cacheAtStart = await ev(() => { const sc = (window as any).__FEL_DEV__?.scene?.metadata?.felShadowCache; const st = sc ? sc.stats() : null; return st ? `${st.state}:${st.bakes}` : 'none'; }).catch(() => '?');
        const bus = await ev(() => { const b = (window as any).__bus; if (!b) return false; b.emit({ t: 'button', btn: 'START', pressed: true }); b.emit({ t: 'button', btn: 'START', pressed: false }); return true; });
        const s = p.locator('text=/^START$/').first();
        if (!bus && await s.count()) await s.click({ timeout: 5000 }).catch(() => {});
      }
      await p.waitForTimeout(1000);
    }
    if (state !== 'playing') {
      const why = await ev(() => (/DEV · \S+ · \w+ · ([^\n]*)/.exec(document.body.innerText) ?? [])[1] ?? '').catch(() => '');
      return { mode, profile, ok: false, note: `never played (${state || 'no phase'}) ${why} ${errs[0] ?? ''} ${cons.slice(0, 2).join(' | ')}` };
    }
    const loadS = (Date.now() - t0) / 1000;
    if (RASTER !== 1 && !rasterCut) await ev(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * ${RASTER}); })()`);
    await ev(INSTRUMENT);
    const cdp = await Promise.race([ctx.newCDPSession(p), crash]);
    const send = (rate: number) => Promise.race([cdp.send('Emulation.setCPUThrottlingRate', { rate }), crash,
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('cdp timed out')), 60000))]);
    await send(THROTTLE);
    // play SECONDS of game time (virtual clock), never more than 6 real minutes
    const tPlay = Date.now();
    for (let k = 0; ; k++) {
      const g = await ev(() => (performance.now() - (window as any).__REC.t0) / 1000);
      if (process.env.VERBOSE && k % 20 === 0) console.log(`  [${mode}/${profile}] game ${g.toFixed(1)}s after ${((Date.now() - tPlay) / 1000).toFixed(0)}s`);
      if (g >= SECONDS || Date.now() - tPlay > Number(process.env.PLAY_CAP_S ?? 360) * 1000) break;
      await p.waitForTimeout(500);
    }
    // lane/combat-hud (SHOT=1): the frame the run ends on, as a JPG beside the JSONL (evidence of what was measured)
    if (process.env.SHOT === '1') await p.screenshot({ path: `${OUT}/${TAG}-${mode}-${profile}.jpg`, type: 'jpeg', quality: 80, timeout: 120000 }).catch(() => {});
    const snap = await ev(SNAPSHOT) as Record<string, unknown>;
    // hoops-followups: the frames of play the main recorder missed (from the START press until it started), from the READY recorder
    const early = TRACE ? (await ev(() => (window as any).__EARLY ?? []) as Array<{ phase: string; draws: number; shadowDraws: number; bakes: number; why: string; state: string }>) : [];
    const earlyPlay = early.filter((x) => x.phase === 'playing');
    await send(1);
    const fr = (await ev(() => (window as any).__REC.frames)) as Array<Record<string, number>>;
    const govLog = (await ev(() => (window as any).__REC.gov)) as unknown[];
    const why = process.env.WHY === '1' ? await ev(() => (window as any).__REC.why ?? null) : undefined;   // lane/fight-perf (WHY=1)
    // lane/fight-perf (WHY=1): a fighting mode's Performance Grade tally after the played run (scene.metadata.perfTally, the mode's own
    // live source), graded below with the app's own gradeRun on the chip's run facts (perfScore, perfOpp, perfSec)
    const tally = process.env.WHY === '1' ? await ev(() => { try { return (window as any).__FEL_DEV__.scene.metadata.perfTally?.() ?? null; } catch { return null; } }).catch(() => null) as Record<string, number> | null : undefined;
    const heapRec = (await ev(() => { const R = (window as any).__REC; return { churn: R.churn, peak: R.peak, calib: R.calib, t0: R.t0, now: performance.now() }; })) as { churn: number; peak: number; calib: number[]; t0: number; now: number };
    await cdp.send('HeapProfiler.collectGarbage');
    const heapUse = await cdp.send('Runtime.getHeapUsage') as { usedSize: number };
    const f = fr.slice(Math.min(30, Math.floor(fr.length / 4)));   // the first frames carry the throttle switch
    const col = (k: string) => f.map((x) => x[k]);
    if (process.env.FRAMES === '1') fs.writeFileSync(`${OUT}/frames-${TAG}-${mode}-${profile}.json`, JSON.stringify(f)), fs.writeFileSync(`${OUT}/late-${TAG}-${mode}-${profile}.json`, JSON.stringify(await ev(() => (window as any).__REC.fxLate ?? []), null, 1));   // lane/swap-in: every frame, for the slowest ones
    const shadows = (snap.shadows as Array<{ size: number; cascades: number; casters: number; blur: boolean }>) ?? [];
    const shadowPx = shadows.reduce((s, x) => s + x.size * x.size * x.cascades * (x.blur ? 3 : 1), 0);
    const postPasses = Number(snap.postPasses ?? 0);
    const finalPhase = await ev(() => (/DEV · \S+ · (\w+)/.exec(document.body.innerText) ?? [])[1] ?? '');
    let grade: unknown;
    if (tally) {
      try {
        const pg = await import('../../lib/performance-grade/index.ts');
        const key = ({ karate_vs: 'karateVersus', mixedcombat: 'mixedcombat', duel: 'duel', showdown: 'showdown', karate: 'karateEndless' } as Record<string, string>)[mode];
        const n = (k: string) => Number(tally[k] ?? 0);
        const run = { score: n('perfScore'), opponentScore: n('perfOpp'), won: n('perfScore') > n('perfOpp'), duration: n('perfSec') };
        const g = key ? pg.gradeRun(key, tally, run) : null;
        grade = { key, letter: g?.letter ?? null, score: g?.score ?? null, parts: g?.components.map((c) => [c.id, c.value === null ? null : Math.round(c.value * 100)]) ?? null, tally };
      } catch (e) { grade = { tally, err: String(e) }; }
    }
    return {
      mode, profile, ok: true, loadS, frames: f.length, realS: (Date.now() - tPlay) / 1000, finalPhase,
      workP50: pct(col('work'), 0.5), workP95: pct(col('work'), 0.95),
      updP50: pct(col('update'), 0.5), animP50: pct(col('anim'), 0.5), renP50: pct(col('render'), 0.5),
      draws: pct(col('draws'), 0.5), drawsMax: Math.max(...col('draws')),
      meshes: pct(col('meshes'), 0.5), meshesMax: Math.max(...col('meshes')),
      vertsK: pct(col('verts'), 0.5) / 1000, vertsMaxK: Math.max(...col('verts')) / 1000,
      parts: pct(col('parts'), 0.5), partsMax: Math.max(...col('parts')), psysMax: Math.max(...col('psys')),
      shadowDraws: pct(col('shadowDraws'), 0.5), shadowDrawsMax: Math.max(...col('shadowDraws')), rtDraws: pct(col('rtDraws'), 0.5),
      heapPeakMb: heapRec.peak / 1048576, heapAfterGcMb: heapUse.usedSize / 1048576,
      churnMbPerS: heapRec.churn / 1048576 / Math.max(0.1, (heapRec.now - heapRec.t0) / 1000), calibMs: pct(heapRec.calib, 0.5),
      fillMpx: (Number(snap.backingPx) * (1 + postPasses) + shadowPx) / 1e6,
      ...snap, govLog, ...(why !== undefined ? { why } : {}), ...(grade !== undefined ? { grade } : {}),   /* lane/fight-perf */ errors: errs.length, err0: errs[0], ...(supers.length ? { supers } : {}),
      // hoops-items (TRACE_WORST=1): the 6 frames with the most draws, each with what the shadow cache and the body merge did on it
      ...(process.env.TRACE_WORST === '1' ? { worstFrames: f.map((x, i) => ({ i, ...x, bakedHere: i > 0 && x.bakes > f[i - 1].bakes })).sort((a, b) => b.draws - a.draws).slice(0, 6),
        // hoops-followups: the cache when START was pressed, and the whole run INCLUDING the first 30 frames (draw counts do not
        // depend on the throttle switch those frames carry): its worst draws, and every bake in it
        earlyPlayFrames: earlyPlay.length, earlyPlayDrawsMax: earlyPlay.length ? Math.max(...earlyPlay.map((x) => x.draws)) : null,
        earlyBakes: early.filter((x, i) => i > 0 && x.bakes > early[i - 1].bakes).map((x) => ({ phase: x.phase, draws: x.draws, shadowDraws: x.shadowDraws, why: x.why })),
        cacheAtStart, drawsMaxAll: Math.max(...fr.map((x) => x.draws)), shadowDrawsAll: pct(fr.map((x) => x.shadowDraws), 0.5),
        bakeFramesAll: fr.filter((x, i) => i > 0 && x.bakes > fr[i - 1].bakes).map((x) => ({ g: x.g, draws: x.draws, shadowDraws: x.shadowDraws, why: x.bakeWhy })),
        firstFrame: fr.length ? { cacheState: fr[0].cacheState, bakes: fr[0].bakes, draws: fr[0].draws } : null,
        bakesInPlay: f.length ? f[f.length - 1].bakes - f[0].bakes : 0, bakeFrames: f.filter((x, i) => i > 0 && x.bakes > f[i - 1].bakes).map((x) => ({ g: x.g, draws: x.draws, shadowDraws: x.shadowDraws, why: x.bakeWhy, swapped: x.swapped, dissolves: x.dissolves })) } : {}),
    };
  } catch (e) {
    return { mode, profile, ok: false, crashed, note: String((e as Error).message).slice(0, 140) };
  } finally {
    await Promise.race([ctx.close(), new Promise((r) => setTimeout(r, 30000))]);
  }
}

const b = await chromium.launch({
  executablePath: chromiumExe(),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'],
});
const rows: Row[] = [];
const jsonl = `${OUT}/sweep-${TAG}.jsonl`;
for (const mode of MODES) {
  for (const profile of PROFILES) {
    let r = await run(b, mode, profile);
    for (let k = 0; k < Number(process.env.RETRIES ?? 3) && !r.ok && /crash/i.test(String(r.note)); k++) {
      console.log(`${mode} ${profile}: renderer crashed (OOM on a shared box?) — retry ${k + 1}`);
      r = await run(b, mode, profile);
    }
    rows.push(r);
    fs.appendFileSync(jsonl, JSON.stringify(r) + '\n');
    const n = (k: string, d = 1) => (typeof r[k] === 'number' ? (r[k] as number).toFixed(d) : '-');
    console.log(r.ok
      ? `${mode.padEnd(17)} ${profile.padEnd(9)} work p50 ${n('workP50')} p95 ${n('workP95')} ms · draws ${n('draws', 0)} (shadow ${n('shadowDraws', 0)}) · meshes ${n('meshes', 0)} · verts ${n('vertsK', 0)}k · bodies ${r.bodies} (skeletons ${r.skeletonBodies}) · parts ${n('partsMax', 0)} · tex ${n('texMb', 0)} MB (gpu ${n('texGpuMb', 0)}) · heap ${n('heapAfterGcMb', 0)} MB · calib ${n('calibMs')} ms · ${r.backing}`
      : `${mode.padEnd(17)} ${profile.padEnd(9)} FAILED ${r.note}`);
  }
}
await b.close();
console.log(`wrote ${jsonl}`);

// ── the phone budget table (scripts/mobile-budget-tests.ts gates it) ────────────────────────────────────────────────
// WRITE_TABLE=1: fold this run (every profile; the worse of the two per metric) into lib/babylon/config/mobileBudget.json,
// budget = measured × headroom. CHECK=1: compare this run against the table's budgets and exit 1 on any mode over.
const TABLE = 'lib/babylon/config/mobileBudget.json';
const METRICS = ['drawCalls', 'activeMeshes', 'skinnedBodies', 'textureMb', 'particles'] as const;
type Nums = Record<(typeof METRICS)[number], number>;
const worst: Record<string, Nums> = {};
for (const r of rows) {
  if (!r.ok) continue;
  const m: Nums = {
    drawCalls: Math.round(Number(r.drawsMax)), activeMeshes: Math.round(Number(r.meshesMax)),
    // lane/phone-ktx2 (owner card v32, p-ktx2count: "count KTX2 at its real size"): the rows' texture MB is the GPU's real memory —
    // a compressed (KTX2) map at its block format's rate (texGpuMb, lib/babylon/core/textureBytes.ts, as PerfMonitor counts it); every
    // other texture at 4 B/px as before, so a frame with no compressed map reads exactly what the RGBA count (texMb) read
    skinnedBodies: Number(r.bodies), textureMb: Math.round(Number(r.texGpuMb ?? r.texMb)), particles: Math.round(Number(r.partsMax)),
  };
  const w = worst[r.mode];
  worst[r.mode] = w ? (Object.fromEntries(METRICS.map((k) => [k, Math.max(w[k], m[k])])) as Nums) : m;
}
if (process.env.WRITE_TABLE || process.env.CHECK) {
  const HEADROOM = 1.2;   // TUNED: 20% over what the mode measured before it fails
  const t = fs.existsSync(TABLE) ? JSON.parse(fs.readFileSync(TABLE, 'utf8')) : {
    measuredAt: null, probe: 'scripts/probes/_perf-sweep.mts',
    profile: '390x844 portrait + 844x390 landscape, DPR 3, isMobile/hasTouch (mobile tier), SwiftShader, 4x CPU throttle, virtual time, a fake pad playing; worst of the two profiles',
    headroom: HEADROOM,
    // PerfMonitor's MOBILE_BUDGET for draws / meshes / texture; bodies and particles are perf-guard's (TUNED)
    ceiling: { drawCalls: 600, activeMeshes: 400, skinnedBodies: 10, textureMb: 256, particles: 1500 },
    modes: {}, knownOver: {},
  };
  if (process.env.CHECK) {
    const over: string[] = [];
    for (const [mode, m] of Object.entries(worst)) {
      const row = t.modes[mode === 'tiebreak_v' ? 'tiebreak' : mode];   // play-fixes-b: the static page's name for the tiebreak /play/tiebreak really mounts
      if (!row) { console.log(`CHECK ${mode}: no budget row`); continue; }
      for (const k of METRICS) if (m[k] > row.budget[k]) over.push(`${mode}.${k} ${m[k]} > budget ${row.budget[k]}`);
    }
    for (const o of over) console.error(`CHECK ✗ ${o}`);
    console.log(over.length ? `CHECK: ${over.length} over budget` : `CHECK: ${Object.keys(worst).length} modes inside their budgets`);
    if (over.length) process.exitCode = 1;
  } else {
    for (const [mode, m] of Object.entries(worst)) {
      // the same rule scripts/mobile-budget-tests.ts holds the table to (budgetFor there)
      const budget = Object.fromEntries(METRICS.map((k) => [k, m[k] > t.ceiling[k] ? m[k] : Math.min(t.ceiling[k], Math.ceil(m[k] * t.headroom))])) as Nums;
      t.modes[mode] = { measured: m, budget };
      const over = METRICS.filter((k) => m[k] > t.ceiling[k]);
      if (over.length) t.knownOver[mode] = over; else delete t.knownOver[mode];
    }
    t.measuredAt = new Date().toISOString().slice(0, 10);
    t.modes = Object.fromEntries(Object.entries(t.modes).sort(([a], [b]) => a.localeCompare(b)));
    fs.writeFileSync(TABLE, JSON.stringify(t, null, 2) + '\n');
    console.log(`wrote ${TABLE} (${Object.keys(worst).length} modes this run)`);
  }
}
// lane/fight-perf (2026-12-22, the coordinator's finding): the Promise.race timeouts above (newPage / evaluate 120 s, cdp 60 s) are never
// cleared, so node idled up to 2 min after the results were written, holding the gate. Exit here, keeping CHECK's code.
process.exit(process.exitCode ?? 0);
