// courts-three (2026-12-27): the pictures and the numbers for the three courts of nexus/courtSets.ts (rec gym, car-park court, night court).
// Read-only: nothing here ships. On the grade rig's static page (ENTRY=../grade-rig/sweep-entry.mjs hoops-gap/build.mjs <dir> gb, served by
// hoops-gap/serve.mjs), seeded, on the virtual clock and fake pad of court-hours/shots.mts (its INIT block, copied).
//
// One page load per (mode, court, tier). Three stops on one game:
//   tip    the frame at TIP game seconds (the start)
//   mid    the frame at MID game seconds (play under way)
//   close  the same frozen frame as `mid` from a low camera at the top of the key looking at the rim: the hoop, what stands behind it, the people
// Per stop it writes <OUT>/<TAG>-<mode>-<court>-<profile>-<stop>.png (the canvas at the tier's own resolution) and into the .json:
//   lum         the frame's mean luminance (0–1), share of pixels under 0.02 (crushed) and over 0.9 (blown)
//   dog         the black-screen check's own number on this frame: Rec. 709 luma 0–255 of the frame drawn into 64x64 (RenderWatchdog.sampleLuma;
//               black is <= 8), and `seen`, what the game's own watchdog last recorded (scene.metadata.felWatchdog)
//   hud         the mean colour of the frame under where the HUD sits (the top 16% and the bottom 22% of the frame), and the brightest and
//               darkest 32-px cell in each: the "court" a HUD plate is composited on (components/games/tv-hud/kit.test.tsx does the sum)
//   draws       draw calls and active meshes of the frame, textures alive (the budget itself is scripts/probes/_perf-sweep.mts)
//   PAGE=http://127.0.0.1:3947/gb.html OUT=<dir> LOCATIONS=recgym,lot,nightrun PROFILES=phone,wide MODE=onevone TAG=c npx tsx scripts/probes/courts-three/shots.mts
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';
const OUT = process.env.OUT ?? '/tmp/courts-three', TAG = process.env.TAG ?? 'now', CUT = Number(process.env.CUT ?? 6), MODE = process.env.MODE ?? 'onevone';
const TIP = Number(process.env.TIP ?? 1.2), MID = Number(process.env.MID ?? 4.5), AT1 = TIP;
fs.mkdirSync(OUT, { recursive: true });
const VIEW: Record<string, { width: number; height: number; dpr: number; phone: boolean }> = {
  portrait: { width: 390, height: 844, dpr: 3, phone: true }, landscape: { width: 844, height: 390, dpr: 3, phone: true }, wide: { width: 1440, height: 900, dpr: 1, phone: false },
};
const INIT = `(() => {
  window.__hold = (sc) => { const pose = [...sc.transformNodes, ...sc.meshes].map((n) => [n, n.position.clone(), n.scaling.clone(), n.rotationQuaternion ? n.rotationQuaternion.clone() : null, n.rotation.clone()]);
    return sc.onBeforeActiveMeshesEvaluationObservable.add(() => { for (const [n, p, k, q, r] of pose) { if (n.isDisposed()) continue; n.position.copyFrom(p); n.scaling.copyFrom(k); if (q && n.rotationQuaternion) n.rotationQuaternion.copyFrom(q); else if (!q) n.rotation.copyFrom(r); } }); };
  let vt = 1000, lastTs = -1; const raf = window.requestAnimationFrame.bind(window), rn = performance.now.bind(performance); let lr = rn();
  window.__freeze = false; window.__name = (f) => f;
  performance.now = () => { const r = rn(); if (!window.__freeze && window.__phase !== 'playing' && r - lr > 1000) { vt += r - lr; lr = r; } return vt; };
  window.requestAnimationFrame = (cb) => raf((ts) => { if (window.__freeze) { window.requestAnimationFrame(cb); return; } if (ts !== lastTs) { lastTs = ts; if (window.__phase === 'playing') window.__go(); vt += 1000 / 60; lr = rn(); if (window.__t0 !== undefined) t = Math.imul(++pf, 2654435761) >>> 0; due(); } cb(vt); });
  let t = 7 >>> 0, pf = 0;
  window.__reseed = () => { t = 7 >>> 0; };
  Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  const D = 1.7e12; Date.now = () => D;
  const st = window.setTimeout.bind(window), ct = window.clearTimeout.bind(window), si = window.setInterval.bind(window), ci = window.clearInterval.bind(window);
  const q = new Map(); let qi = 1e9; const late = () => window.__phase === 'playing' && window.__t0 !== undefined;
  window.setTimeout = (fn, ms, ...a) => { if (late() && ms > 8 && typeof fn === 'function') { q.set(++qi, { at: vt + ms, fn: () => fn(...a) }); return qi; } return st(fn, ms === 20000 ? 300000 : ms, ...a); };
  window.setInterval = (fn, ms, ...a) => { if (late() && typeof fn === 'function') { q.set(++qi, { at: vt + ms, fn: () => fn(...a), ev: ms }); return qi; } return si(fn, ms, ...a); };
  window.clearTimeout = window.clearInterval = (i) => { if (q.delete(i)) return; ct(i); ci(i); };
  const due = () => { for (const [i, e] of [...q].sort((a, b) => a[1].at - b[1].at)) if (e.at <= vt && q.has(i)) { if (e.ev) e.at = vt + e.ev; else q.delete(i); e.fn(); } };
  window.__go = () => { if (window.__t0 !== undefined || !window.__FEL_DEV__) return;
      const dev = window.__FEL_DEV__, e = dev.scene.getEngine(); window.__hw = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw * ${CUT});
      const pad = { index: 0, id: 'fake-pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0, buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
      navigator.getGamepads = () => [pad]; const ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: pad }); window.dispatchEvent(ev);
      vt = Math.max(vt, 3e5);
      window.__t0 = performance.now(); window.__at = ${AT1}; window.__dusk = 0;
      e.onEndFrameObservable.add(() => { const g = (performance.now() - window.__t0) / 1000; window.__g = g;
        
        pad.axes[0] = Math.sin(g * 0.7) * 0.8; pad.axes[1] = -0.6 + Math.cos(g * 0.5) * 0.3; const a = (g % 1.5) < 0.12; pad.buttons[0].pressed = a; pad.buttons[0].value = a ? 1 : 0; pad.timestamp = performance.now();
        if (g >= window.__at && !window.__freeze) { window.__freeze = true; window.__holdObs = window.__hold(dev.scene); } });
  };
  let ph; Object.defineProperty(window, '__phase', { get: () => ph, set: (v) => { const first = v === 'playing' && ph !== 'playing'; ph = v; if (first) { window.__reseed(); window.__go(); } } });
})()`;


// In the page, on the frozen frame. `close` = the low camera at the top of the key. Returns { url, m }.
const SHOT = `((close) => {
  const dev = window.__FEL_DEV__, scene = dev.scene, e = scene.getEngine(), c = e.getRenderingCanvas(), obs = scene.onBeforeRenderObservable;
  const kept = obs._observers; obs._observers = []; const anim = scene.animationsEnabled; scene.animationsEnabled = false; e.setHardwareScalingLevel(window.__hw);
  const cam = scene.activeCamera, undo = [];
  if (close) {
    const hoop = scene.meshes.find((m) => /hoop/i.test(m.name) && m.isEnabled() && m.getTotalVertices() > 0), hz = hoop ? hoop.getBoundingInfo().boundingBox.centerWorld.z : -1.3;
    const P = cam.position.clone(), had = cam.getTarget ? cam.getTarget().clone() : null, fov = cam.fov, lt = cam.lockedTarget;
    undo.push(() => { cam.position.copyFrom(P); if (had && cam.setTarget) cam.setTarget(had); cam.fov = fov; cam.lockedTarget = lt; });
    cam.lockedTarget = null; cam.position.set(3.4, 1.75, hz + 8.6); if (cam.setTarget) cam.setTarget(new cam.position.constructor(-0.4, 2.35, hz + 0.6)); cam.fov = 0.95;
  }
  const W = c.width, H = c.height, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g2 = cv.getContext('2d', { willReadFrequently: true });
  e.beginFrame(); scene.render(); e.endFrame(); const dc0 = e._drawCalls ? e._drawCalls.current : 0; e.beginFrame(); scene.render(); e.endFrame(); const dc1 = e._drawCalls ? e._drawCalls.current : 0; g2.drawImage(c, 0, 0);
  const A = g2.getImageData(0, 0, W, H).data, url = cv.toDataURL('image/png');
  const draws = { draws: dc1 - dc0, active: scene.getActiveMeshes().length, meshes: scene.meshes.length, textures: scene.textures.length, materials: scene.materials.length };
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const LUT = new Float32Array(256); for (let i = 0; i < 256; i++) LUT[i] = lin(i);
  let sum = 0, lo = 0, hi = 0, n = 0; for (let o = 0; o < W * H * 4; o += 16) { const l = 0.2126 * LUT[A[o]] + 0.7152 * LUT[A[o + 1]] + 0.0722 * LUT[A[o + 2]]; sum += l; n++; if (l < 0.02) lo++; if (l > 0.9) hi++; }
  // the black-screen check's number: the frame drawn into 64x64, Rec. 709 luma 0-255 (RenderWatchdog.sampleLuma)
  const s64 = document.createElement('canvas'); s64.width = 64; s64.height = 64; const g64 = s64.getContext('2d', { willReadFrequently: true }); g64.drawImage(cv, 0, 0, 64, 64);
  const d = g64.getImageData(0, 0, 64, 64).data; let dl = 0; for (let i = 0; i < d.length; i += 4) dl += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
  const w = scene.metadata && scene.metadata.felWatchdog;
  const dog = { luma64: +(dl / 4096).toFixed(1), seen: w ? { samples: w.samples, luma: +(+w.luma).toFixed(1), black: w.black, strikes: w.strikes, rescued: w.rescued, failed: w.failed } : null };
  // under the HUD: the top and bottom bands, by 32-px cells
  const band = (y0, y1) => { const cell = Math.max(8, Math.round(32 * W / (c.clientWidth || W))); let all = [0, 0, 0], cells = 0, bright = null, dark = null;
    for (let y = y0; y + cell <= y1; y += cell) for (let x = 0; x + cell <= W; x += cell) { const m = [0, 0, 0]; let k = 0; for (let yy = y; yy < y + cell; yy += 3) for (let xx = x; xx < x + cell; xx += 3) { const o = (yy * W + xx) * 4; m[0] += A[o]; m[1] += A[o + 1]; m[2] += A[o + 2]; k++; }
      const rgb = m.map((v) => Math.round(v / k)), L = 0.2126 * LUT[rgb[0]] + 0.7152 * LUT[rgb[1]] + 0.0722 * LUT[rgb[2]]; for (let j = 0; j < 3; j++) all[j] += rgb[j]; cells++;
      if (!bright || L > bright.L) bright = { rgb, L: +L.toFixed(4) }; if (!dark || L < dark.L) dark = { rgb, L: +L.toFixed(4) }; }
    return { mean: all.map((v) => Math.round(v / Math.max(1, cells))), bright, dark }; };
  const hud = { top: band(0, Math.round(H * 0.16)), bottom: band(Math.round(H * 0.78), H) };
  for (const u of undo) u();
  obs._observers = kept; scene.animationsEnabled = anim;
  return { url, m: { g: +window.__g.toFixed(2), size: W + 'x' + H, tier: scene.metadata && scene.metadata.felTier, lum: { mean: +(sum / n).toFixed(4), crushed: +(lo / n).toFixed(4), blown: +(hi / n).toFixed(4) }, dog, hud, draws,
    set: scene.meshes.filter((x) => /^__court_/.test(x.name)).map((x) => x.name + (x.thinInstanceCount ? ' x' + x.thinInstanceCount : '')) } };
})`;
// let the game run on to the next stop
const RESUME = `((at) => { const dev = window.__FEL_DEV__, sc = dev.scene; if (window.__holdObs) { sc.onBeforeActiveMeshesEvaluationObservable.remove(window.__holdObs); window.__holdObs = null; }
  sc.getEngine().setHardwareScalingLevel(window.__hw * ${CUT}); window.__at = at; window.__freeze = false; })`;

const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const T00 = performance.now(), sec = (): string => ((performance.now() - T00) / 1000).toFixed(0) + 's';
// PROFILES: `phone` is ONE load on the phone tier that is shot at both phone shapes (the frame is turned between stops, and the game
// plays 0.4 s on in the new shape before the picture so the camera has reframed); `wide` is one load on the desktop tier.
for (const place of (process.env.LOCATIONS ?? 'recgym,lot,nightrun').split(',')) for (const prof of (process.env.PROFILES ?? 'phone,wide').split(',')) {
  const base = `${TAG}-${MODE}-${place}`, phone = prof === 'phone', first = phone ? 'portrait' : 'wide', name = `${base}-${prof}`;
  if (process.env.SKIP_DONE === '1' && fs.existsSync(`${OUT}/${base}-${first}.json`)) continue;
  const v = VIEW[first];
  const ctx = await b.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr, isMobile: v.phone, hasTouch: v.phone, reducedMotion: process.env.REDUCED === '1' ? 'reduce' : 'no-preference' });
  try {
    await ctx.addInitScript({ content: INIT });
    const p = await ctx.newPage(); p.setDefaultTimeout(600000);
    const said: string[] = [];
    p.on('console', (m) => { const t = m.text(); if (/FEL-COURT\]|COURT-BED|WATCHDOG|watchdog/i.test(t)) { said.push(t.slice(0, 240)); console.log(`  [${name}] ${t.slice(0, 240)}`); } });
    p.on('pageerror', (e) => { said.push('pageerror ' + e.message.slice(0, 200)); console.log(`  [${name}] pageerror ${e.message.slice(0, 200)}`); });
    await p.goto(`${process.env.PAGE}?mode=${MODE}&location=${place}&perf=off&seed=7&feel=${encodeURIComponent(process.env.FEEL ?? '{}')}`, { waitUntil: 'domcontentloaded' });
    let crashed = false; p.on('crash', () => { crashed = true; console.log(`  [${name}] the page crashed (a shared box out of memory?)`); });
    const ev = (js: string): Promise<unknown> => Promise.race([p.evaluate(js), new Promise((_, rej) => setTimeout(() => rej(new Error(crashed ? 'page crashed' : 'evaluate timed out')), 1200000))]);
    const until = async (js: string, ms: number, what: string): Promise<void> => { for (const end = Date.now() + ms; !(await ev(js));) { if (crashed) throw new Error('page crashed'); if (Date.now() > end) throw new Error(what + ' (phase ' + await p.evaluate('window.__phase + " g " + window.__g') + ')'); await new Promise((q) => setTimeout(q, 400)); } };
    const all: Record<string, Record<string, unknown>> = {};
    const take = async (shape: string, stop: string, close: boolean): Promise<void> => {
      const r = await p.evaluate(`${SHOT}(${close})`) as { url: string; m: Record<string, any> };
      fs.writeFileSync(`${OUT}/${base}-${shape}-${stop}.png`, Buffer.from(r.url.split(',')[1], 'base64'));
      (all[shape] ??= { place, mode: MODE, profile: shape, feel: process.env.FEEL ?? '{}' })[stop] = r.m;
      console.log(`${base}-${shape} ${stop} at ${sec()} (g ${r.m.g}, ${r.m.size}, ${r.m.tier}): lum ${JSON.stringify(r.m.lum)} dog ${JSON.stringify(r.m.dog)} draws ${JSON.stringify(r.m.draws)} hudTop ${JSON.stringify(r.m.hud.top.mean)}/${JSON.stringify(r.m.hud.top.bright.rgb)} hudBottom ${JSON.stringify(r.m.hud.bottom.mean)}/${JSON.stringify(r.m.hud.bottom.bright.rgb)}`);
    };
    const playTo = async (at: number, what: string): Promise<void> => { await p.evaluate(`${RESUME}(${at})`); await until('!!(window.__freeze === true || window.__err)', 3000000, what); };
    const turn = async (shape: string): Promise<void> => { await p.setViewportSize({ width: VIEW[shape].width, height: VIEW[shape].height }); await p.evaluate('window.__FEL_DEV__.scene.getEngine().resize()'); };
    await until('!!(window.__freeze === true || window.__err)', 3000000, 'never reached the tip');
    await take(first, 'tip', false);
    if (phone) { await turn('landscape'); await playTo(TIP + 0.4, 'never reached the tip turned'); await take('landscape', 'tip', false); }
    await playTo(MID, 'never reached mid-play');
    const second = phone ? 'landscape' : 'wide';
    await take(second, 'mid', false); await take(second, 'close', true);
    if (phone) { await turn('portrait'); await playTo(MID + 0.4, 'never reached mid-play turned'); await take('portrait', 'mid', false); await take('portrait', 'close', true); }
    const phase = await p.evaluate('window.__phase');
    for (const [shape, j] of Object.entries(all)) fs.writeFileSync(`${OUT}/${base}-${shape}.json`, JSON.stringify({ ...j, said, phase }, null, 1));
  } catch (e) { console.log(`${name} FAILED at ${sec()}: ${String((e as Error).message).slice(0, 300)}`); } finally { await Promise.race([ctx.close(), new Promise((q) => setTimeout(q, 15000))]); }
}
await b.close();
process.exit(0);
