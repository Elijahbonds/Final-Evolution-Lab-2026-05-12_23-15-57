// FX-PHONE (lane/fx-phone, 2026-12-05; owner card 21:00 UTC: "Hold 18: trim hot-hand and money-ball effects on phones", and "1v1 and 3v3:
// raise to fit the splash, after a longer count"). phase1-close/particles.mts's census on the same static zone page, clock and profiles,
// with what this lane needed on top:
//   · DRIVER=green (3-Point only): the pad holds the shot and lets go as the meter reaches its green, so the run builds a streak and the
//     rim catches fire; the money balls at the racks' ends then land ON FIRE — the worst case the budgets lane could only assume
//     (its runs never saw the flame at its second level). DRIVER=rig is the rows' own pad (a press every 1.5 s, the stick circling).
//   · every make is classified at its contact ('[3PT-JUICE] make …' and the rim's fire level then): plain / hot / money / money-fire;
//   · each frame also records the GL draws it issued and its active meshes, so a change of look can be checked for draws and meshes in
//     the very frames it acts (the hot hand's and the money ball's), not only in the rows' 6 s window;
//   · SHOTS=<kinds> (e.g. hot,money-fire): the clock stops FREEZE_AFTER frames after the first make of each kind and that frame is
//     rendered at full resolution to <OUT>/<TAG>-<mode>-<profile>-<kind>.jpg; the kinds hot-flight / money-flight stop FLIGHT_FRAMES
//     after the release of a hot hand's (or a money) ball, mid-air; each shot names where the rim and the balls in the air are on screen;
//   · SHOT_AT=<game s,…>: the clock stops at each and the frame's pixels are hashed (and saved as PNG): two runs of the same build and seed
//     are compared frame for frame (the desktop "knob on vs off" check, with an "on vs on" control).
//   · PROFILES may include `desktop` (1280×720, no touch, ?tier=desktop).
//   · STEP_MS: game ms per display frame (default 1000/60; 1000/30 plays a 30 fps phone's clock, twice the game time per wall second —
//     for pictures on a busy box; particle lives and counts run on the game clock either way).
//   PAGE=http://127.0.0.1:3971/zone.html MODES=threepoint PROFILES=landscape SEED=7 SECONDS=24 DRIVER=green QUERY='?perf=off'
//   OUT=<dir> TAG=<tag> npx tsx scripts/probes/fx-phone/fx.mts
import { chromium, type Browser } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';

const PAGE = process.env.PAGE ?? 'http://127.0.0.1:3971/zone.html';
const OUT = process.env.OUT ?? '/tmp/fx-phone';
const TAG = process.env.TAG ?? 'fx';
const MODES = (process.env.MODES ?? 'threepoint').split(',').filter(Boolean);
const PROFILES = (process.env.PROFILES ?? 'landscape').split(',').filter(Boolean);
const RUNS = Number(process.env.RUNS ?? 1);
const THROTTLE = Number(process.env.THROTTLE ?? 1);
const RASTER = Number(process.env.RASTER ?? 4);
const SEED = Number(process.env.SEED ?? 7);
const SECONDS = Number(process.env.SECONDS ?? 24);
const DRIVER = process.env.DRIVER ?? 'rig';
const QUERY = (process.env.QUERY ?? '?perf=off').replace(/^\?/, '');
const SHOTS = (process.env.SHOTS ?? '').split(',').filter(Boolean);
const SHOT_AT = (process.env.SHOT_AT ?? '').split(',').filter(Boolean).map(Number);
const FREEZE_AFTER = Number(process.env.FREEZE_AFTER ?? 6);
fs.mkdirSync(OUT, { recursive: true });
const T0 = Date.now();   // the whole run stops by WALL_S (default 780 s) of wall time, load included, so a gate hold (≤ 900 s) always writes its JSON
const VIEW: Record<string, { width: number; height: number; mobile: boolean }> = {
  portrait: { width: 390, height: 844, mobile: true }, landscape: { width: 844, height: 390, mobile: true }, desktop: { width: 1280, height: 720, mobile: false },
};

// particles.mts's INIT (the sweep's virtual clock, seeded random, game-time intervals, window.__freeze, the GL draw counter), plus the
// mode's juice lines caught as they are logged
const INIT = `(() => {
  const realNow = performance.now.bind(performance);
  let vt = realNow(); const raf = window.requestAnimationFrame.bind(window);
  performance.now = () => vt;
  let lastTs = -1;
  window.requestAnimationFrame = (cb) => raf((ts) => { if (ts !== lastTs) { lastTs = ts; if (!window.__freeze) vt += ${Number(process.env.STEP_MS ?? 1000 / 60)}; } cb(vt); });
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
  window.__juice = [];
  const info = console.info.bind(console);
  window.__rel = 0;
  console.info = (...a) => { const s = String(a[0] ?? ''); if (s.startsWith('[3PT-JUICE] make')) window.__juice.push(s); else if (s.startsWith('[3PT-SHOT] release')) window.__rel++; return info(...a); };
})()`;

const INSTRUMENT = `(() => {
  const dev = window.__FEL_DEV__; const scene = dev.scene; const engine = scene.getEngine();
  const pad = { index: 0, id: 'fake-pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0,
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  navigator.getGamepads = () => [pad];
  const ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: pad }); window.dispatchEvent(ev);
  dev.instrument();
  const R = window.__REC = { t0: performance.now(), frames: [], peaks: {}, makes: [], want: ${JSON.stringify(SHOTS)}, hit: null, shotAt: ${JSON.stringify(SHOT_AT)},
    md: { tier: scene.metadata && scene.metadata.felTier, modeId: scene.metadata && scene.metadata.felModeId } };
  const hoops = () => { const f = scene.metadata && scene.metadata.felHoops; return f && typeof f.probe === 'function' ? f.probe() : null; };   // 3-Point's probe (1v1 and 3v3 keep another shape there)
  let gl0 = window.__gl, juiceSeen = 0, relSeen = 0, holding = false; const pend = [];   // shots waiting for their frame: { at, kind } (several can be due: a make and the next release)
  const press = (on) => { pad.buttons[0].pressed = on; pad.buttons[0].value = on ? 1 : 0; pad.timestamp = performance.now(); };
  engine.onEndFrameObservable.add(() => {
    const draws = window.__gl - gl0; gl0 = window.__gl;
    if (window.__freeze) return;   // a stopped clock: no frame of the run
    const g = (performance.now() - R.t0) / 1000;
    const h = hoops();
    if (${JSON.stringify(DRIVER)} === 'green' && h) {
      // hold the shot from the moment the ball is up, let go as the meter reaches its green (one frame early: the pad is read next frame)
      if (h.phase === 'shoot' && !holding && !h.active) { holding = true; press(true); }
      else if (holding && (h.phase !== 'shoot' || (h.active && h.t >= h.green - Math.max(0.01, h.half * 0.35)))) { holding = false; press(false); }
    } else {
      pad.axes[0] = Math.sin(g * 0.7) * 0.8; pad.axes[1] = -0.6 + Math.cos(g * 0.5) * 0.3;
      const a = (g % 1.5) < 0.12; press(a);
    }
    let total = 0; const live = [];
    for (const ps of scene.particleSystems) {
      const n = ps.getActiveCount ? ps.getActiveCount() : 0; total += n;
      if (n > 0) {
        live.push({ name: ps.name, n });
        const p = R.peaks[ps.name]; if (!p || n > p.n) R.peaks[ps.name] = { n, at: +g.toFixed(3), first: p ? p.first : +g.toFixed(3) };
      }
    }
    const act = scene.getActiveMeshes().length;
    R.frames.push({ i: R.frames.length, g: +g.toFixed(3), total, draws, act, live });
    while (juiceSeen < window.__juice.length) {
      const s = window.__juice[juiceSeen++];
      const money = / money/.test(s), perfect = / perfect/.test(s), fire = h ? h.fire : -1;
      const kind = money ? (fire === 2 ? 'money-fire' : 'money') : fire === 2 ? 'hot' : 'plain';
      R.makes.push({ g: +g.toFixed(3), i: R.frames.length - 1, kind, perfect, money, fire, streak: h ? h.streak : -1 });
      if (R.want.includes(kind)) { pend.push({ at: R.frames.length - 1 + (/^money/.test(kind) ? ${Number(process.env.MONEY_FREEZE_AFTER ?? FREEZE_AFTER)} : ${FREEZE_AFTER}), kind }); R.want = R.want.filter((k) => k !== kind); }
    }
    // a release on a hot hand (the streak at FIRE_AT after it) or of a money ball: '<kind>-flight', frozen FLIGHT_FRAMES later, mid-air
    while (relSeen < window.__rel) {
      relSeen++;
      const kind = h && h.money ? 'money-flight' : h && h.streak >= ${Number(process.env.FIRE_AT ?? 4)} ? (h.fire === 2 ? 'fire-flight' : 'hot-flight') : '';
      if (kind && R.want.includes(kind)) { pend.push({ at: R.frames.length - 1 + ${Number(process.env.FLIGHT_FRAMES ?? 30)}, kind }); R.want = R.want.filter((k) => k !== kind); }
    }
    R.pend = pend.length > 0;
    const due = pend.findIndex((p) => R.frames.length - 1 >= p.at);
    if (due >= 0) { const p = pend.splice(due, 1)[0]; R.pend = pend.length > 0; window.__freeze = true; R.hit = { kind: p.kind, g: +g.toFixed(3) }; }
    else if (R.shotAt.length && g >= R.shotAt[0]) { window.__freeze = true; R.hit = { kind: 'at' + R.shotAt.shift(), g: +g.toFixed(3) }; }
  });
  return 'ok';
})()`;

/** The frozen frame rendered once, at full resolution, with the render loop stopped and the per-render hooks held (particles.mts). */
const SHOT = `(() => {
  const sc = window.__FEL_DEV__.scene, e = sc.getEngine(), cv = e.getRenderingCanvas();
  const loops = e._activeRenderLoops.slice(); e.stopRenderLoop();
  const held = [sc.onBeforeRenderObservable, sc.onAfterRenderObservable, sc.onBeforeAnimationsObservable, sc.onAfterAnimationsObservable, sc.onBeforeCameraRenderObservable, sc.onAfterCameraRenderObservable];
  const saved = held.map((o) => o.notifyObservers); for (const o of held) o.notifyObservers = () => true;
  try {
    const live = sc.particleSystems.filter((ps) => ps.getActiveCount() > 0).map((ps) => ps.name + ':' + ps.getActiveCount());
    const stepped = sc.particleSystems.map((ps) => ps.animate); for (const ps of sc.particleSystems) ps.animate = () => {};
    const g0 = window.__gl; sc.render(false, true); const draws = window.__gl - g0;
    sc.particleSystems.forEach((ps, i) => { ps.animate = stepped[i]; });
    const w = e.getRenderWidth(), h = e.getRenderHeight();
    // where the rim and each ball in the air are on screen (the evidence crops), and which glow discs are drawn
    const M = sc.getTransformMatrix().m;
    const proj = (x, y, z) => { const cx = x * M[0] + y * M[4] + z * M[8] + M[12], cy = x * M[1] + y * M[5] + z * M[9] + M[13], cw = x * M[3] + y * M[7] + z * M[11] + M[15];
      return cw > 0 ? [Math.round((cx / cw * 0.5 + 0.5) * w), Math.round((1 - (cy / cw * 0.5 + 0.5)) * h)] : null; };
    const rim = proj(0, 3.05, -0.6);
    const balls = sc.meshes.filter((m) => /^tp_ball_flight_/.test(m.name) && m.isEnabled()).map((m) => { const p = m.getAbsolutePosition(); return { name: m.name, at: proj(p.x, p.y, p.z) }; });
    const act = new Set(sc.getActiveMeshes().data.slice(0, sc.getActiveMeshes().length));
    const halos = sc.meshes.filter((m) => m.name === 'hoops_halo' && act.has(m)).map((m) => (m.material && m.material.emissiveColor ? m.material.emissiveColor.toHexString() : '?') + '@' + (m.parent ? m.parent.name : '-'));
    const a = new Uint8Array(w * h * 4); e._gl.readPixels(0, 0, w, h, e._gl.RGBA, e._gl.UNSIGNED_BYTE, a);
    let hash = 2166136261; for (let i = 0; i < a.length; i++) { hash ^= a[i]; hash = Math.imul(hash, 16777619); }
    return { w, h, rim, balls, halos, live, draws, act: sc.getActiveMeshes().length, hash: (hash >>> 0).toString(16), jpg: cv.toDataURL('image/jpeg', 0.92), png: cv.toDataURL('image/png') };
  } finally { held.forEach((o, i) => { o.notifyObservers = saved[i]; }); for (const f of loops) e.runRenderLoop(f); }
})()`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const frames = (n: number) => `new Promise((res) => { let k = 0; const f = () => { if (++k >= ${n}) res(1); else requestAnimationFrame(f); }; requestAnimationFrame(f); })`;
type Frame = { i: number; g: number; total: number; draws: number; act: number; live: Array<{ name: string; n: number }> };

async function run(b: Browser, mode: string, profile: string, k: number): Promise<void> {
  const v = VIEW[profile];
  const ctx = await b.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.mobile ? 3 : 1, isMobile: v.mobile, hasTouch: v.mobile });
  await ctx.addInitScript({ content: INIT });
  const p = await ctx.newPage();
  const errs: string[] = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
  const tierQ = v.mobile ? '' : '&tier=desktop';
  try {
    await p.goto(`${PAGE}?mode=${mode}${QUERY ? '&' + QUERY : ''}${tierQ}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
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
    if (THROTTLE !== 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
    const shots: unknown[] = [];
    const tPlay = Date.now();
    for (;;) {
      const st = await p.evaluate(() => { const r = (window as any).__REC; return { g: (performance.now() - r.t0) / 1000, hit: r.hit as { kind: string; g: number } | null, left: r.want.length + r.shotAt.length + (r.pend ? 1 : 0) }; });
      if (st.hit) {
        await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() / ${RASTER}); })()`);
        await p.evaluate(frames(2));
        const s = await p.evaluate(SHOT) as { w: number; h: number; rim: unknown; balls: unknown; halos: string[]; live: string[]; draws: number; act: number; hash: string; jpg: string; png: string };
        const name = `${TAG}-${mode}-${profile}-r${k}-${st.hit.kind}`;
        fs.writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(s.jpg.split(',')[1], 'base64'));
        if (st.hit.kind.startsWith('at')) fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(s.png.split(',')[1], 'base64'));
        const row = { kind: st.hit.kind, g: st.hit.g, rim: s.rim, balls: s.balls, halos: s.halos, live: s.live, draws: s.draws, act: s.act, hash: s.hash, w: s.w, h: s.h };
        shots.push(row);
        console.log(`  shot ${name} @${st.hit.g}s live ${s.live.join(' ') || '-'} halos ${s.halos.join(' ') || '-'} rim ${JSON.stringify(s.rim)} balls ${JSON.stringify(s.balls)} draws ${s.draws} act ${s.act} hash ${s.hash}`);
        await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * ${RASTER}); window.__REC.hit = null; window.__freeze = false; })()`);
        continue;
      }
      if (st.g >= SECONDS || Date.now() - tPlay > 800000 || Date.now() - T0 > Number(process.env.WALL_S ?? 780) * 1000) break;
      if (process.env.STOP_AFTER_SHOTS === '1' && st.left === 0) break;   // the pictures were all that was wanted
      await p.waitForTimeout(300);
    }
    const R = await p.evaluate(() => { const r = (window as any).__REC; return { frames: r.frames, peaks: r.peaks, md: r.md, makes: r.makes }; }) as { frames: Frame[]; peaks: Record<string, unknown>; md: unknown; makes: Array<{ g: number; kind: string }> };
    const rec = R.frames.slice(Math.min(30, Math.floor(R.frames.length / 4)));   // the sweep's window
    const worstBy = (key: 'total' | 'draws' | 'act') => rec.reduce((a, f) => (f[key] > a[key] ? f : a), rec[0]);
    const worst = worstBy('total');
    const out = { mode, profile, run: k, seed: SEED, driver: DRIVER, query: QUERY, md: R.md, frames: R.frames.length, recorded: rec.length, gameS: R.frames.at(-1)?.g,
      partsMax: worst.total, worst, drawsMax: worstBy('draws').draws, actMax: worstBy('act').act, peaks: R.peaks, makes: R.makes, shots,
      series: R.frames.map((f) => [f.g, f.total, f.draws, f.act]) };
    fs.writeFileSync(`${OUT}/fx-${TAG}-${mode}-${profile}-s${SEED}-r${k}.json`, JSON.stringify(out));
    const kinds = R.makes.map((m) => `${m.kind}@${m.g}`).join(' ');
    console.log(`  ${mode} ${profile} s${SEED} r${k}: ${out.gameS}s · partsMax ${worst.total} at ${worst.g}s (${worst.live.map((s) => `${s.name} ${s.n}`).join(', ') || '-'}) · draws max ${out.drawsMax} · active max ${out.actMax} · makes ${kinds || '-'} · peaks ${JSON.stringify(R.peaks)} ${errs.length ? 'ERR ' + errs.join(' | ') : ''}`);
  } catch (e) {
    console.log(`${mode} ${profile} r${k}: FAILED ${String((e as Error).message).slice(0, 300)} ${errs.join(' | ')}`);
  } finally {
    await Promise.race([ctx.close(), sleep(30000)]);
  }
}

const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const mode of MODES) for (const profile of PROFILES) for (let k = 1; k <= RUNS; k++) await run(b, mode, profile, k);
await b.close();
