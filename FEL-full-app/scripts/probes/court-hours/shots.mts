// court-hours (owner 2026-12-25, "each court lit by its own hour"): the pictures and the readability numbers for a hoops court.
// Read-only: nothing here ships. On the grade rig's static page (ENTRY=../grade-rig/sweep-entry.mjs hoops-gap/build.mjs <dir> gb, served by
// hoops-gap/serve.mjs), seeded and on a virtual clock like one-look/shots.mts (whose clock, pad and frozen-frame method this copies).
//
// One page load per (location, profile): it plays to AT game seconds with the dusk held at 0 (the start of a game), stops the clock and
// measures; then puts the dusk at 1 (the end of a game) on the SAME frozen frame (hoopsCourt.force(1, snap)) and measures again. Per stop it writes
//   <OUT>/<TAG>-<mode>-<location>-<profile>-<start|dusk>.png   the frame at the tier's own resolution
// and one <OUT>/<TAG>-<mode>-<location>-<profile>.json with, per stop, the lights as they are and THE READABILITY NUMBERS:
//   ball / hero / rival   the thing against what is right behind it. The frame is drawn again with the thing hidden; over the thing's own
//                         pixels (its silhouette drawn alone, where hiding it changed the frame) `ratio` is the WCAG contrast of the two mean
//                         luminances (1 = none, 21 = black on white) and `dRgb` the mean colour distance (0–441).
//   ballFloor             the ball's mean colour against the court's floor (the median of the floor pixels on screen).
//   lines                 the court's painted lines against its paint: each floor pixel is traced to the floor's own texture, a line texel
//                         is one much brighter than the paint; ratio and dRgb of the two on screen.
//   lum                   the frame's mean luminance (0–1) and the share of pixels under 0.02 (crushed) and over 0.9 (blown).
// CONTROL=dark draws both stops with every light at a tenth: the numbers must fall (the probe can tell a readable frame from an unreadable one).
//   PAGE=http://127.0.0.1:3996/gb.html OUT=<dir> LOCATIONS=rooftop,orbit PROFILES=desktop,landscape MODE=onevone FEEL='{"court.ownLight":0}' TAG=before npx tsx scripts/probes/court-hours/shots.mts
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { answers, PLAYERS } from '../hero-closet/players.mts';
import { chromiumExe } from '../_chromium.mts';
const OUT = process.env.OUT ?? '/tmp/court-hours', TAG = process.env.TAG ?? 'now', CUT = Number(process.env.CUT ?? 6), MODE = process.env.MODE ?? 'onevone';
const AT1 = Number(process.env.AT ?? 3), DARK = process.env.CONTROL === 'dark';
// GOLDEN=1: after each stop, the same frozen frame under the golden-hour rig the courts had before (MOODS.goldenHour; at the dusk stop its
// dusk: sun x0.892 toward #ff8f4a by 0.65, sky x0.87 toward #c49ad0 by 0.325), written as <stop>Golden. The body's fill keeps the start's colour, as it did.
const GOLDEN = process.env.GOLDEN === '1';
const G0 = { sunDir: [-0.6, -1, -0.35], ground: '#4a4038', exposure: 1.12, contrast: 1.12, vignetteWeight: 1.4, vignetteColor: [0.25, 0.12, 0.05, 0], curves: [8, 38, 22, 6, 250, 18, 0], bodySky: '#ffd9a0', bodyHemi: 0.75 };
const GOLDEN_RIG = { start: { ...G0, sun: '#ffb36b', sunIntensity: 2.4, sky: '#ffd9a0', hemiIntensity: 0.75 }, dusk: { ...G0, sun: '#ff9c56', sunIntensity: 2.14, sky: '#ecc5b0', hemiIntensity: 0.6525 } };
/** The court's own kicker strength (courtHours.ts), to scale the live kicker back to the golden hour's 1.4. */
const KICKER_WAS: Record<string, number> = { blossom: 1.4, orbit: 1.5, canopy: 1.4, rooftop: 1.8 };
// VARIANTS=<json file>: { name: { sun, sunIntensity, sunDir, sky, ground, hemiIntensity, exposure, contrast, kicker: { color, intensity, was } } } tried on the start frame (tuning only)
// LOOK=1 (court-look, owner 2026-12-26 "each court its own floor"): per picture also `look`: the floor, the paint area and the lines as they are ON
// SCREEN (each a mean colour, by where the pixel falls on the court's own canvas), the lines against each, the player's ring and the shot meter
// against what is under them, and the draws of the frame. PALETTES=<json: { name: CourtPaint }> repaints the floor's canvas on the start frame
// (window.__courtPaint, ../court-look/entry.mjs) and measures and pictures each one: tuning, no rebuild.
const LOOK = process.env.LOOK === '1', PALETTES: Record<string, unknown> | null = process.env.PALETTES ? JSON.parse(fs.readFileSync(process.env.PALETTES, 'utf8')) : null;
// AIR=<seconds into the dunk's clip>, MODE=dunk: the grade rig's dunker (../grade-rig/bots.page.js) plays, and the frame stops there, in the air.
const AIR = process.env.AIR ? Number(process.env.AIR) : null, BOTS = AIR === null ? '' : fs.readFileSync(new URL('../grade-rig/bots.page.js', import.meta.url), 'utf8');
// WHO=<name in ../hero-closet/players.mts> plays as that player (a skin tone, a kit); FACE=1 also takes the player's face from 0.95 m on the frozen frame.
const WHO = process.env.WHO, FACE = process.env.FACE === '1';
const FACE_CAM = `(() => { const dev = window.__FEL_DEV__, sc = dev.scene, h = dev.hero(), at = (n) => { const top = (q) => { while (q && q.parent) q = q.parent; return q; }, sk = sc.meshes.find((m) => m.skeleton && top(m) === top(h)).skeleton, b = sk.bones.find((q) => q.name === n || q.name.endsWith(':' + n) || q.name.endsWith('_' + n)), t = b.getTransformNode(); t.computeWorldMatrix(true); return t.getAbsolutePosition().clone(); };
  const L = at('LeftUpLeg'), Q = at('RightUpLeg'), H = at('Head'), toe = at('LeftToeBase'), ank = at('LeftFoot'); let fx = Q.z - L.z, fz = L.x - Q.x; if (fx * (toe.x - ank.x) + fz * (toe.z - ank.z) < 0) { fx = -fx; fz = -fz; } const l = Math.hypot(fx, fz) || 1, a = 0.35; fx /= l; fz /= l;
  const c = sc.activeCamera, rx = fx * Math.cos(a) - fz * Math.sin(a), rz = fx * Math.sin(a) + fz * Math.cos(a); c.position.set(H.x + rx * 0.95, H.y + 0.1, H.z + rz * 0.95); H.y += 0.08; c.setTarget(H); c.fov = 0.55; return c.getClassName(); })()`;
const VARIANTS: Record<string, unknown> | null = process.env.VARIANTS ? JSON.parse(fs.readFileSync(process.env.VARIANTS, 'utf8')) : null;
fs.mkdirSync(OUT, { recursive: true });
const VIEW: Record<string, { width: number; height: number; dpr: number; phone: boolean }> = {
  portrait: { width: 390, height: 844, dpr: 3, phone: true }, landscape: { width: 844, height: 390, dpr: 3, phone: true }, desktop: { width: 1280, height: 720, dpr: 1, phone: false },
  wide: { width: 1440, height: 900, dpr: 1, phone: false },   // 2026-12-27 (the three courts' pictures)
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
      const AIR = ${AIR}, bot = AIR === null ? null : window.__mkBot('dunk', 'good', 7); let fr = 0; if (!bot) navigator.getGamepads = () => [pad]; const ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: pad }); if (!bot) window.dispatchEvent(ev);
      vt = Math.max(vt, 3e5);
      window.__t0 = performance.now(); window.__at = ${AT1}; window.__dusk = 0;
      e.onEndFrameObservable.add(() => { const g = (performance.now() - window.__t0) / 1000; window.__g = g;
        const hoops = dev.scene.metadata && dev.scene.metadata.felHoops; if (hoops && hoops.force) hoops.force(window.__dusk);
        if (bot) { bot.tick(fr++); const pr = hoops && hoops.probe ? hoops.probe() : null; if (pr && pr.turn === 'player' && pr.phase === 'cinematic' && pr.clipTime >= AIR && !window.__freeze) { window.__freeze = true; window.__holdObs = window.__hold(dev.scene); } return; }
        pad.axes[0] = Math.sin(g * 0.7) * 0.8; pad.axes[1] = -0.6 + Math.cos(g * 0.5) * 0.3; const a = (g % 1.5) < 0.12; pad.buttons[0].pressed = a; pad.buttons[0].value = a ? 1 : 0; pad.timestamp = performance.now();
        if (g >= window.__at && !window.__freeze) { window.__freeze = true; window.__holdObs = window.__hold(dev.scene); } });
  };
  let ph; Object.defineProperty(window, '__phase', { get: () => ph, set: (v) => { const first = v === 'playing' && ph !== 'playing'; ph = v; if (first) { window.__reseed(); window.__go(); } } });
})()`;

// In the page, on the frozen frame: the pictures and the numbers. Returns { url, m }.
const MEASURE = `((dark, V, LOOK) => {
  const dev = window.__FEL_DEV__, scene = dev.scene, e = scene.getEngine(), c = e.getRenderingCanvas(), obs = scene.onBeforeRenderObservable;
  const kept = obs._observers; obs._observers = []; const anim = scene.animationsEnabled; scene.animationsEnabled = false; e.setHardwareScalingLevel(window.__hw);
  const lights = scene.lights.map((l) => ({ name: l.name, on: l.isEnabled(), intensity: +l.intensity.toFixed(3), diffuse: l.diffuse.toHexString(), ground: l.groundColor ? l.groundColor.toHexString() : undefined, dir: l.direction ? l.direction.asArray().map((n) => +n.toFixed(2)) : undefined }));
  const ip = scene.imageProcessingConfiguration, air = { fogMode: scene.fogMode, fogDensity: scene.fogDensity, fog: scene.fogColor.toHexString(), exposure: +ip.exposure.toFixed(3), contrast: +ip.contrast.toFixed(3), clear: scene.clearColor.toHexString() };
  // A LIGHT TRIED ON THE FROZEN FRAME, and put back after the measure. VARIANTS: tuning without a rebuild. GOLDEN=1: the golden-hour rig
  // every court had before (court.ownLight 0), on the very frame the court's own hour was just measured on, so the two differ by the light
  // alone. Not moved by it: the static scenery's baked shadows on a phone (they keep the direction they were drawn from) and the sky dome.
  const undoV = []; if (V) { const C = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }, by = (n) => scene.getLightByName(n);
    const sun = by('fel_sun'), hemi = by('fel_hemi'), body = by('fel_body_hemi'), kick = by('fel_kicker'), share = body && hemi ? body.intensity / hemi.intensity : 0;
    const keep = (l) => { if (!l) return; const d = l.diffuse.clone(), sp = l.specular.clone(), i = l.intensity, g = l.groundColor ? l.groundColor.clone() : null, dir = l.direction ? l.direction.clone() : null, pos = l.position ? l.position.clone() : null; undoV.push(() => { l.diffuse.copyFrom(d); l.specular.copyFrom(sp); l.intensity = i; if (g) l.groundColor.copyFrom(g); if (dir) l.direction.copyFrom(dir); if (pos) l.position.copyFrom(pos); }); };
    for (const l of [sun, hemi, body, kick]) keep(l);
    const was = { e: ip.exposure, c: ip.contrast, vw: ip.vignetteWeight, vc: ip.vignetteColor.clone(), cc: ip.colorCurves && ['globalSaturation', 'highlightsHue', 'highlightsDensity', 'highlightsSaturation', 'shadowsHue', 'shadowsDensity', 'shadowsSaturation'].map((k) => ip.colorCurves[k]) };
    undoV.push(() => { ip.exposure = was.e; ip.contrast = was.c; ip.vignetteWeight = was.vw; ip.vignetteColor.copyFrom(was.vc); if (was.cc) ['globalSaturation', 'highlightsHue', 'highlightsDensity', 'highlightsSaturation', 'shadowsHue', 'shadowsDensity', 'shadowsSaturation'].forEach((k, i) => { ip.colorCurves[k] = was.cc[i]; }); });
    if (V.sun) sun.diffuse.set(...C(V.sun)); if (V.sunIntensity) sun.intensity = V.sunIntensity; if (V.sunDir) { const l = Math.hypot(...V.sunDir); sun.direction.set(V.sunDir[0] / l, V.sunDir[1] / l, V.sunDir[2] / l); sun.position.set(-V.sunDir[0] * 30, -V.sunDir[1] * 30, -V.sunDir[2] * 30); }
    if (V.sky) hemi.diffuse.set(...C(V.sky)); if (V.ground) hemi.groundColor.set(...C(V.ground)); if (V.hemiIntensity) hemi.intensity = V.hemiIntensity;
    if (body) { body.diffuse.copyFrom(V.bodySky ? { r: C(V.bodySky)[0], g: C(V.bodySky)[1], b: C(V.bodySky)[2] } : hemi.diffuse); body.groundColor.copyFrom(hemi.groundColor); body.intensity = (V.bodyHemi || hemi.intensity) * share; }
    if (kick && V.kicker) { kick.diffuse.set(...C(V.kicker.color)); kick.specular.set(...C(V.kicker.color)); kick.intensity *= V.kicker.intensity / (V.kicker.was || V.kicker.intensity); }
    if (V.exposure) ip.exposure = V.exposure; if (V.contrast) ip.contrast = V.contrast;
    { const pl = (scene.postProcessRenderPipelineManager.supportedPipelines || []).find((x) => x.bloomThreshold !== undefined); if (pl && (V.bloomThreshold || V.bloomWeight)) { const bt = pl.bloomThreshold, bw = pl.bloomWeight; undoV.push(() => { pl.bloomThreshold = bt; pl.bloomWeight = bw; }); if (V.bloomThreshold) pl.bloomThreshold = V.bloomThreshold; if (V.bloomWeight) pl.bloomWeight = V.bloomWeight; } }
    if (V.vignetteWeight) { ip.vignetteWeight = V.vignetteWeight; ip.vignetteColor.set(...V.vignetteColor); }
    if (V.curves && ip.colorCurves) { const k = V.curves, cc = ip.colorCurves; cc.globalSaturation = k[0]; cc.highlightsHue = k[1]; cc.highlightsDensity = k[2]; cc.highlightsSaturation = k[3]; cc.shadowsHue = k[4]; cc.shadowsDensity = k[5]; cc.shadowsSaturation = k[6]; } }
  const undoDark = []; if (dark) for (const l of scene.lights) { const was = l.intensity; l.intensity = was * 0.1; undoDark.push(() => { l.intensity = was; }); }
  const W = c.width, H = c.height, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g2 = cv.getContext('2d', { willReadFrequently: true });
  const shot = () => { for (let i = 0; i < 2; i++) { e.beginFrame(); scene.render(); e.endFrame(); } g2.drawImage(c, 0, 0); return g2.getImageData(0, 0, W, H).data; };
  const A = shot(); const url = cv.toDataURL('image/png');
  // who is who
  const hero = dev.hero && dev.hero(), ball = scene.getMeshByName('ball');
  const under = (n, root) => { for (let p = n; p; p = p.parent) if (p === root) return true; return false; };
  const hipsOf = (m) => { if (!m.skeleton) return null; for (const b of m.skeleton.bones) { const t = b.getTransformNode(); if (t && /(^|:)Hips$/.test(b.name)) return t; } return null; };
  const groups = new Map(); for (const m of scene.meshes) if (m.skeleton && m.isEnabled() && m.isVisible) { const h = hipsOf(m); if (!h) continue; (groups.get(h) || groups.set(h, []).get(h)).push(m); }
  let rivalHips = null, best = 1e9; const hp = hero ? hero.getAbsolutePosition() : null;
  for (const h of groups.keys()) { if (hero && under(h, hero)) continue; const d = hp ? h.getAbsolutePosition().subtract(hp).length() : 0; if (d < best) { best = d; rivalHips = h; } }
  const topOf = (h) => { let r = h; const mine = (n) => n.getChildMeshes(false).filter((m) => m.skeleton).every((m) => hipsOf(m) === h || !hipsOf(m)); while (r.parent && mine(r.parent)) r = r.parent; return r; };
  const rivalRoot = rivalHips ? topOf(rivalHips) : null;
  const meshesOf = (root) => root ? [...(root.getChildMeshes ? root.getChildMeshes(false) : []), ...(root.getTotalVertices ? [root] : [])].filter((m) => m !== ball && !(ball && under(m, ball))) : [];
  const ground = scene.getMeshByName('venue_ground');
  const floorSet = ground && ground.isVisible && ground.isEnabled() ? [ground] : scene.meshes.filter((m) => /court/i.test(m.name) && !/line|hoop|net|fence|light|lamp/i.test(m.name) && m.isVisible && m.isEnabled() && m.getTotalVertices() > 0);
  const sets = { ball: ball ? [ball, ...ball.getChildMeshes(false)] : [], hero: meshesOf(hero), rival: meshesOf(rivalRoot), floor: floorSet };
  // draw again without a set (what is behind it), and a set alone on a flat colour (its silhouette)
  const all = scene.meshes.slice(), vis = all.map((m) => m.isVisible);
  const without = (set) => { const was = set.map((m) => m.isVisible); for (const m of set) m.isVisible = false; const px = shot(); set.forEach((m, i) => { m.isVisible = was[i]; }); return px; };
  const clear = scene.clearColor.clone(), auto = scene.autoClear, autoD = scene.autoClearDepthAndStencil;
  const alone = (set) => { for (const m of all) m.isVisible = false; for (const m of set) m.isVisible = true; scene.clearColor.set(1, 0, 1, 1); scene.autoClear = true; scene.autoClearDepthAndStencil = true; const px = shot(); all.forEach((m, i) => { m.isVisible = vis[i]; }); scene.clearColor.copyFrom(clear); scene.autoClear = auto; scene.autoClearDepthAndStencil = autoD; return px; };
  const C0 = alone([]);
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const LUT = new Float32Array(256); for (let i = 0; i < 256; i++) LUT[i] = lin(i);
  const lumAt = (P, o) => 0.2126 * LUT[P[o]] + 0.7152 * LUT[P[o + 1]] + 0.0722 * LUT[P[o + 2]];
  const differs = (P, Q, o, k) => Math.abs(P[o] - Q[o]) > k || Math.abs(P[o + 1] - Q[o + 1]) > k || Math.abs(P[o + 2] - Q[o + 2]) > k;
  const ratio = (a, b) => +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(3);
  const N = W * H, masks = {}, behind = {}, m = {};
  for (const k of ['ball', 'hero', 'rival', 'floor']) {
    const set = sets[k]; if (!set.length) { m[k] = { px: 0 }; continue; }
    const B = without(set), C = alone(set), mask = new Uint8Array(N); let n = 0, la = 0, lb = 0, d = 0; const ca = [0, 0, 0], cb = [0, 0, 0];
    for (let i = 0, o = 0; i < N; i++, o += 4) if (differs(C, C0, o, 16) && differs(A, B, o, 4)) { mask[i] = 1; n++; la += lumAt(A, o); lb += lumAt(B, o); d += Math.hypot(A[o] - B[o], A[o + 1] - B[o + 1], A[o + 2] - B[o + 2]); for (let j = 0; j < 3; j++) { ca[j] += A[o + j]; cb[j] += B[o + j]; } }
    masks[k] = mask; behind[k] = B;
    m[k] = n ? { px: n, lum: +(la / n).toFixed(4), behindLum: +(lb / n).toFixed(4), ratio: ratio(la / n, lb / n), dRgb: +(d / n).toFixed(1), rgb: ca.map((v) => Math.round(v / n)), behindRgb: cb.map((v) => Math.round(v / n)) } : { px: 0 };
  }
  // the floor on screen with nothing of ours over it
  const F = masks.floor; if (F) {
    const ls = [], col = [0, 0, 0]; let n = 0;
    for (let i = 0, o = 0; i < N; i++, o += 4) if (F[i] && !(masks.ball && masks.ball[i]) && !(masks.hero && masks.hero[i]) && !(masks.rival && masks.rival[i])) { if (i % 3 === 0) ls.push(lumAt(A, o)); for (let j = 0; j < 3; j++) col[j] += A[o + j]; n++; }
    ls.sort((a, b) => a - b); const med = ls.length ? ls[ls.length >> 1] : 0, rgb = col.map((v) => Math.round(v / Math.max(1, n)));
    m.floorSeen = { px: n, medianLum: +med.toFixed(4), rgb };
    if (m.ball.px) m.ballFloor = { ratio: ratio(m.ball.lum, med), dRgb: +Math.hypot(m.ball.rgb[0] - rgb[0], m.ball.rgb[1] - rgb[1], m.ball.rgb[2] - rgb[2]).toFixed(1) };
    // the lines: each sampled floor pixel traced to the floor's own texture
    try {
      const mat = ground && ground.material, tex = mat && (mat.albedoTexture || mat.diffuseTexture), tctx = tex && tex.getContext && tex.getContext();
      if (tctx && ground && floorSet[0] === ground) {
        const ts = tex.getSize(), T = tctx.getImageData(0, 0, ts.width, ts.height).data, tl = []; for (let i = 0; i < ts.width * ts.height; i += 7) tl.push(lumAt(T, i * 4)); tl.sort((a, b) => a - b); const paint = tl[tl.length >> 1];
        const k = e.getHardwareScalingLevel(), step = Math.max(3, Math.round(W / 320)); let nl = 0, np = 0, ll = 0, lp = 0; const cl = [0, 0, 0], cp = [0, 0, 0]; let flips = [0, 0];
        for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) { const i = y * W + x; if (!F[i] || (masks.ball && masks.ball[i]) || (masks.hero && masks.hero[i]) || (masks.rival && masks.rival[i])) continue;
          const h = scene.pick(x * k, y * k, (q) => q === ground, false, scene.activeCamera); if (!h || !h.hit) continue; const uv = h.getTextureCoordinates(); if (!uv) continue;
          const u = ((uv.x % 1) + 1) % 1, tx = Math.min(ts.width - 1, Math.floor(u * ts.width)), o = i * 4;
          // the texture's rows may be stored either way up: both are read, and the one that separates lines from paint better on screen is kept (below)
          for (const f of [0, 1]) { const v = f ? uv.y : 1 - uv.y, ty = Math.min(ts.height - 1, Math.floor((((v % 1) + 1) % 1) * ts.height)), tlum = lumAt(T, (ty * ts.width + tx) * 4); (flips[f] ||= { nl: 0, np: 0, ll: 0, lp: 0, cl: [0, 0, 0], cp: [0, 0, 0] }); const S = flips[f];
            if (tlum > paint * 2 + 0.2) { S.nl++; S.ll += lumAt(A, o); for (let j = 0; j < 3; j++) S.cl[j] += A[o + j]; } else if (Math.abs(tlum - paint) < 0.05) { S.np++; S.lp += lumAt(A, o); for (let j = 0; j < 3; j++) S.cp[j] += A[o + j]; } } }
        const score = (S) => (S && S.nl > 20 && S.np > 20 ? (S.ll / S.nl + 0.05) / (S.lp / S.np + 0.05) : 0), S = score(flips[0]) >= score(flips[1]) ? flips[0] : flips[1];
        if (S && S.nl > 20 && S.np > 20) { const a = S.cl.map((v) => v / S.nl), b = S.cp.map((v) => v / S.np); m.lines = { linePx: S.nl, paintPx: S.np, lineLum: +(S.ll / S.nl).toFixed(4), paintLum: +(S.lp / S.np).toFixed(4), ratio: ratio(S.ll / S.nl, S.lp / S.np), dRgb: +Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]).toFixed(1), other: +score(S === flips[0] ? flips[1] : flips[0]).toFixed(3) }; }
        else m.lines = { note: 'too few line or paint samples on screen', a: flips[0] && [flips[0].nl, flips[0].np], b: flips[1] && [flips[1].nl, flips[1].np] };
      } else m.lines = { note: 'the floor has no readable texture here (a scanned court)' };
    } catch (err) { m.lines = { note: 'lines failed: ' + String(err && err.message || err).slice(0, 120) }; }
  }
  if (LOOK) { try {
    const L = {}; m.look = L; const pre = shot(), mat = ground && ground.material, tex = mat && mat.albedoTexture, tctx = tex && tex.getContext && tex.getContext();
    const ringM = scene.meshes.filter((q) => q.name === 'player_ring' && q.isEnabled());
    const against = (set) => { const B = without(set); let n = 0, la = 0, lb = 0, d = 0; const ca = [0, 0, 0]; for (let i = 0, o = 0; i < N; i++, o += 4) if (differs(A, B, o, 40)) { n++; la += lumAt(A, o); lb += lumAt(B, o); d += Math.hypot(A[o] - B[o], A[o + 1] - B[o + 1], A[o + 2] - B[o + 2]); for (let j = 0; j < 3; j++) ca[j] += A[o + j]; } return n ? { px: n, ratio: ratio(la / n, lb / n), dRgb: +(d / n).toFixed(1), rgb: ca.map((v) => Math.round(v / n)) } : { px: 0 }; };
    L.ring = against(ringM);
    // the ring in two parts: its bright arc and its dark edge (courtPaint.ts ringEdge), each against the other and against the floor under it
    { const B = without(ringM), t = { arc: [0, 0], edge: [0, 0], under: [0, 0] }, add = (z, v) => { t[z][0]++; t[z][1] += v; }; for (let i = 0, o = 0; i < N; i++, o += 4) if (differs(A, B, o, 40)) { const a = lumAt(A, o), b = lumAt(B, o); add('under', b); if (a > b * 1.15) add('arc', a); else if (a < b * 0.6) add('edge', a); }
      const m2 = (z) => t[z][1] / Math.max(1, t[z][0]); L.ringParts = { arcPx: t.arc[0], edgePx: t.edge[0], arcFloor: ratio(m2('arc'), m2('under')), arcEdge: t.edge[0] ? ratio(m2('arc'), m2('edge')) : null, edgeFloor: t.edge[0] ? ratio(m2('under'), m2('edge')) : null }; }
    if (F && tctx && floorSet[0] === ground) {
      const S = tex.getSize().width, T = tctx.getImageData(0, 0, S, S).data, k = e.getHardwareScalingLevel(), step = Math.max(2, Math.round(W / 420)), q = S / 1024;
      const med = (pts) => [0, 1, 2].map((j) => pts.map((o) => T[o + j]).sort((a, b) => a - b)[pts.length >> 1]);
      const row = []; for (let x = 100; x < 300; x += 2) row.push((Math.round(40 * q) * S + Math.round(x * q)) * 4); const lineC = med(row), isLine = (o) => Math.hypot(T[o] - lineC[0], T[o + 1] - lineC[1], T[o + 2] - lineC[2]) < 26;
      const best = []; const picks = [];
      for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) { const i = y * W + x; if (!F[i] || (masks.ball && masks.ball[i]) || (masks.hero && masks.hero[i]) || (masks.rival && masks.rival[i])) continue; const h = scene.pick(x * k, y * k, (z) => z === ground, false, scene.activeCamera); const uv = h && h.hit && h.getTextureCoordinates(); if (uv) picks.push([i * 4, uv.x, uv.y]); }
      for (const f of [0, 1]) { const Z = { floor: [0, 0, 0, 0, 0], key: [0, 0, 0, 0, 0], line: [0, 0, 0, 0, 0], apron: [0, 0, 0, 0, 0] };
        for (const [o, u, v0] of picks) { const v = f ? v0 : 1 - v0, tx = Math.min(S - 1, Math.max(0, Math.floor(u * S))), ty = Math.min(S - 1, Math.max(0, Math.floor(v * S))), x = tx / q, y = ty / q, to = (ty * S + tx) * 4;
          const near = [[4, 0], [-4, 0], [0, 4], [0, -4]].some(([a, b]) => { const X = Math.min(S - 1, Math.max(0, tx + a)), Y = Math.min(S - 1, Math.max(0, ty + b)); return isLine((Y * S + X) * 4); });
          const inKey = x > 226 && x < 798 && ((y > 44 && y < 226 && x > 366 && x < 658) || (y >= 234 && Math.hypot(x - 512, y - 230) < 144)); const z = isLine(to) ? 'line' : near ? null : x < 34 || x > 990 || y < 34 || y > 990 ? 'apron' : inKey ? 'key' : x > 46 && x < 978 && y > 46 && y < 978 && !(x > 356 && x < 668 && y < 390) ? 'floor' : null; if (!z) continue;
          const R = Z[z]; R[0]++; R[1] += lumAt(A, o); R[2] += A[o]; R[3] += A[o + 1]; R[4] += A[o + 2]; }
        best.push(Z); }
      const lm = (R) => R[1] / Math.max(1, R[0]), sc = (Z) => (Z.line[0] > 15 && Z.floor[0] > 15 ? lm(Z.line) / (lm(Z.floor) + 0.01) : 0), Z = sc(best[0]) >= sc(best[1]) ? best[0] : best[1];
      for (const z of ['floor', 'key', 'line', 'apron']) L[z] = Z[z][0] ? { n: Z[z][0], lum: +lm(Z[z]).toFixed(4), rgb: [2, 3, 4].map((j) => Math.round(Z[z][j] / Z[z][0])) } : { n: 0 };
      if (L.line.n && L.floor.n) L.lineFloor = ratio(L.line.lum, L.floor.lum); if (L.line.n && L.key.n) L.lineKey = ratio(L.line.lum, L.key.lum);
    }
    // the shot meter, stood where the game stands it (beside the head), over whatever is there
    const meter = scene.getMeshByName('shot_meter'); if (meter && hero) { let r = meter; while (r.parent) r = r.parent; const was = r.isEnabled(), wp = r.position.clone(), h = hero.getAbsolutePosition(), cr = scene.activeCamera.getDirection(new (h.constructor)(1, 0, 0)); r.position.set(h.x + cr.x * 0.56, h.y + 1.9, h.z + cr.z * 0.56); r.setEnabled(true); meter.setEnabled(true); const M1 = shot(); r.setEnabled(false); const M0 = shot(); let n = 0, la = 0, lb = 0, d = 0; for (let i = 0, o = 0; i < N; i++, o += 4) if (differs(M1, M0, o, 24)) { n++; la += lumAt(M1, o); lb += lumAt(M0, o); d += Math.hypot(M1[o] - M0[o], M1[o + 1] - M0[o + 1], M1[o + 2] - M0[o + 2]); } r.setEnabled(was); r.position.copyFrom(wp); L.meter = n ? { px: n, ratio: ratio(la / n, lb / n), dRgb: +(d / n).toFixed(1) } : { px: 0 }; }
    { const gl = e._gl; let dc = 0; const names = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'], own = names.map((n) => gl[n]); names.forEach((n, i) => { gl[n] = function (...a) { dc++; return own[i].apply(gl, a); }; }); e.beginFrame(); scene.render(); e.endFrame(); names.forEach((n, i) => { gl[n] = own[i]; }); L.draws = dc; L.meshes = scene.getActiveMeshes().length; L.textures = scene.textures.length; }
    void pre;
  } catch (err) { m.look = { note: String(err && err.message || err).slice(0, 200) }; } }
  let sum = 0, lo = 0, hi = 0; for (let o = 0; o < N * 4; o += 16) { const l = lumAt(A, o); sum += l; if (l < 0.02) lo++; if (l > 0.9) hi++; } const n4 = N / 4;
  m.lum = { mean: +(sum / n4).toFixed(4), crushed: +(lo / n4).toFixed(4), blown: +(hi / n4).toFixed(4) };
  for (const u of undoDark) u();
  for (const u of undoV) u();
  obs._observers = kept; scene.animationsEnabled = anim;
  const cam = scene.activeCamera.globalPosition.asArray().map((n) => +n.toFixed(3));
  return { url, m: { ...m, cam, size: W + 'x' + H, lights, air, tier: scene.metadata && scene.metadata.felTier, dusk: scene.metadata && scene.metadata.felHoops ? window.__dusk : null, g: +window.__g.toFixed(2), sets: { ball: sets.ball.length, hero: sets.hero.length, rival: sets.rival.length, floor: sets.floor.map((x) => x.name).slice(0, 4) } } };
})`;

const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const T00 = performance.now(), sec = (): string => ((performance.now() - T00) / 1000).toFixed(0) + 's';
for (const place of (process.env.LOCATIONS ?? 'rooftop').split(',')) for (const prof of (process.env.PROFILES ?? 'desktop').split(',')) {
  const name = `${TAG}-${MODE}-${place}-${prof}`;
  if (process.env.SKIP_DONE === '1' && fs.existsSync(`${OUT}/${name}.json`)) continue;
  const v = VIEW[prof];
  const ctx = await b.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr, isMobile: v.phone, hasTouch: v.phone });
  try {
    if (BOTS) await ctx.addInitScript({ content: BOTS }); await ctx.addInitScript({ content: INIT });
    const p = await ctx.newPage(); p.setDefaultTimeout(600000);
    p.on('console', (m) => { if (process.env.VERBOSE === '2' || /FEL-MOOD|FEL-COURT|COURT-BED|WATCHDOG/.test(m.text())) console.log(`  [${name}] ${m.text().slice(0, 300)}`); });
    p.on('pageerror', (e) => console.log(`  [${name}] pageerror ${e.message.slice(0, 200)}`));
    if (WHO) { const a = answers(PLAYERS[WHO]); await p.route(/\/api\/v1\/closet/, (q) => q.fulfill({ json: a.closet })); await p.route(/\/api\/v1\/hero-body/, (q) => q.fulfill({ json: a.body })); }
    await p.goto(`${process.env.PAGE}?${WHO ? `who=${WHO}&` : ''}mode=${MODE}&location=${place}&perf=off&seed=7&feel=${encodeURIComponent(process.env.FEEL ?? '{}')}`, { waitUntil: 'domcontentloaded' });
    const until = async (js: string, ms: number, what: string): Promise<void> => { for (const end = Date.now() + ms; !(await p.evaluate(js));) { if (Date.now() > end) throw new Error(what + ' (phase ' + await p.evaluate('window.__phase + " g " + window.__g') + ')'); if (process.env.VERBOSE && Date.now() - said > 15000) { said = Date.now(); console.log(`  [${name}] ${sec()} ` + await p.evaluate('window.__phase + " g " + window.__g + " err " + window.__err')); } await new Promise((q) => setTimeout(q, 400)); } };
    let said = Date.now();
    // SNAP=1: a picture of the page every 1.5 s of wall time while it loads and plays (what did the black-screen watchdog see?)
    let snapN = 0; const snap = process.env.SNAP === '1' ? setInterval(() => { void p.screenshot({ path: `${OUT}/${name}-snap-${String(snapN++).padStart(2, '0')}.png` }).catch(() => {}); }, 1500) : null;
    const all: Record<string, unknown> = { place, mode: MODE, profile: prof, feel: process.env.FEEL ?? '{}', control: DARK ? 'dark' : null };
    for (const stop of (process.env.STOPS === 'start' ? ['start'] : ['start', 'dusk']) as ('start' | 'dusk')[]) {   // STOPS=start: the first picture only
      await until('!!(window.__freeze === true || window.__err)', 900000, 'never reached the stop');
      const err = await p.evaluate(() => (window as any).__err); if (err) throw new Error(String(err));
      const r = await p.evaluate(`${MEASURE}(${DARK}, null, ${LOOK})`) as { url: string; m: Record<string, any> };
      fs.writeFileSync(`${OUT}/${name}-${stop}.png`, Buffer.from(r.url.split(',')[1], 'base64'));
      all[stop] = r.m;
      const q = (k: string): string => (r.m[k]?.px ? `${r.m[k].ratio}/${r.m[k].dRgb}` : 'none');
      console.log(`${name} ${stop} at ${sec()} (g ${r.m.g}, ${r.m.size}, ${r.m.tier}): ball ${q('ball')} hero ${q('hero')} rival ${q('rival')} ballFloor ${r.m.ballFloor ? r.m.ballFloor.ratio + '/' + r.m.ballFloor.dRgb : 'none'} lines ${r.m.lines?.ratio ?? r.m.lines?.note}/${r.m.lines?.dRgb} lum ${JSON.stringify(r.m.lum)}`);
      const lk = (l: any): string => `floor ${l?.floor?.rgb} key ${l?.key?.rgb} line ${l?.line?.rgb} apron ${l?.apron?.rgb} | line/floor ${l?.lineFloor} line/key ${l?.lineKey} ring ${l?.ring?.ratio}/${l?.ring?.dRgb} meter ${l?.meter?.ratio}/${l?.meter?.dRgb} draws ${l?.draws} meshes ${l?.meshes} tex ${l?.textures} ${l?.note ?? ''}`;
      if (LOOK) console.log(`${name} ${stop} LOOK: ${lk(r.m.look)}`);
      if (stop === 'start' && PALETTES) { for (const [pn, P] of Object.entries(PALETTES)) { if (!pn.startsWith(place)) continue; await p.evaluate((x) => (window as any).__courtPaint(x), P as any); const q4 = await p.evaluate(`${MEASURE}(false, null, true)`) as { url: string; m: Record<string, any> }; fs.writeFileSync(`${OUT}/${name}-p-${pn}.png`, Buffer.from(q4.url.split(',')[1], 'base64')); all[`p-${pn}`] = q4.m; const z = (k: string): string => (q4.m[k]?.px ? `${q4.m[k].ratio}/${q4.m[k].dRgb}` : 'none');
        console.log(`${name} PALETTE ${pn}: ball ${z('ball')} hero ${z('hero')} rival ${z('rival')} ballFloor ${q4.m.ballFloor?.ratio}/${q4.m.ballFloor?.dRgb} ${lk(q4.m.look)}`); } await p.evaluate(() => (window as any).__courtPaint(null)); fs.writeFileSync(`${OUT}/${name}.json`, JSON.stringify(all, null, 1)); break; }
      // the same frozen frame at the end of a game: the dusk put at 1 at once, and one frame drawn with the frame's own observers on so the lights take it
      if (stop === 'start' && VARIANTS) { for (const [vn, V] of Object.entries(VARIANTS)) { const q2 = await p.evaluate(`${MEASURE}(false, ${JSON.stringify(V)})`) as { url: string; m: Record<string, any> }; fs.writeFileSync(`${OUT}/${name}-v-${vn}.png`, Buffer.from(q2.url.split(',')[1], 'base64')); const z = (k: string): string => (q2.m[k]?.px ? `${q2.m[k].ratio}/${q2.m[k].dRgb}` : 'none');
        console.log(`${name} VARIANT ${vn}: ball ${z('ball')} hero ${z('hero')} rival ${z('rival')} ballFloor ${q2.m.ballFloor?.ratio}/${q2.m.ballFloor?.dRgb} lines ${q2.m.lines?.ratio}/${q2.m.lines?.dRgb} lum ${q2.m.lum.mean} ballPx ${q2.m.ball?.px} ballRgb ${q2.m.ball?.rgb}`); } break; }
      if (FACE && stop === 'start') { console.log(`${name} face camera ${await p.evaluate(FACE_CAM)}`); const f = await p.evaluate(`${MEASURE}(false, null, false)`) as { url: string }; fs.writeFileSync(`${OUT}/${name}-face.png`, Buffer.from(f.url.split(',')[1], 'base64')); fs.writeFileSync(`${OUT}/${name}.json`, JSON.stringify(all, null, 1)); break; }
      if (MODE === 'dunk') { fs.writeFileSync(`${OUT}/${name}.json`, JSON.stringify(all, null, 1)); break; }   // (the contest has no dusk)
      if (stop === 'start') await p.evaluate(`(() => { const sc = window.__FEL_DEV__.scene, e = sc.getEngine(), h = sc.metadata && sc.metadata.felHoops; window.__dusk = 1; if (h && h.force) h.force(1, true); e.beginFrame(); sc.render(); e.endFrame(); })()`);
    }
    // GOLDEN: after both stops are measured and pictured (a moved sun leaves the phone's baked shadows where they were, so it goes last)
    if (GOLDEN) for (const stop of ['start', 'dusk'] as const) { const V = { ...GOLDEN_RIG[stop], kicker: { color: '#ffd0a0', intensity: 1.4, was: KICKER_WAS[place] ?? 1.4 } };
        const q3 = await p.evaluate(`${MEASURE}(false, ${JSON.stringify(V)})`) as { url: string; m: Record<string, any> }; all[`${stop}Golden`] = q3.m;
        const z = (k: string): string => (q3.m[k]?.px ? `${q3.m[k].ratio}/${q3.m[k].dRgb}` : 'none');
        console.log(`${name} ${stop} SAME FRAME, the golden-hour rig: ball ${z('ball')} hero ${z('hero')} rival ${z('rival')} ballFloor ${q3.m.ballFloor?.ratio}/${q3.m.ballFloor?.dRgb} lines ${q3.m.lines?.ratio}/${q3.m.lines?.dRgb} lum ${JSON.stringify(q3.m.lum)}`); }
    fs.writeFileSync(`${OUT}/${name}.json`, JSON.stringify(all, null, 1));
  } catch (e) { console.log(`${name} FAILED at ${sec()}: ${String((e as Error).message).slice(0, 300)}`); } finally { await Promise.race([ctx.close(), new Promise((q) => setTimeout(q, 15000))]); }
}
await b.close();
process.exit(0);
