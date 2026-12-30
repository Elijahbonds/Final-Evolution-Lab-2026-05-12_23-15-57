// lane/one-look: one frozen frame of a mode, at the tier's own resolution, with what is on screen in it (docs/ONE-LOOK.md).
// On the grade rig's static page (ENTRY=../grade-rig/sweep-entry.mjs hoops-gap/build.mjs <dir> gb), seeded and on a virtual clock: it plays to
// AT game seconds with a fake pad at a cut backing, stops the clock, restores the backing, draws the frame and writes
// LAYERS=1 (with FEET=1): from 4 s on, which after-animation step of the player moved his hips or his lowest foot joint, and to where (cm over the root)
//   <OUT>/<TAG>-<mode>-<profile>.jpg   the canvas
//   <OUT>/<TAG>-<mode>-<profile>.json  the audit: a GRID of picks (which mesh and what material each part of the picture is), the sky, the
//                                      shadow map, the counts a phone row is made of
// The random stream is started again at START, so a before and an after play the same seconds. A FEEL json sets knobs.
// OLDKIT=1 lights the added jerseys inside out, as they were until 2026-12-24 (kitGarmentSet.ts), for a true before.
//   PAGE=http://127.0.0.1:3991/gb.html OUT=<dir> MODES=tennis,golf PROFILES=portrait,landscape,desktop AT=5 FEEL='{"look.oneLook":1}' TAG=after npx tsx scripts/probes/one-look/shots.mts
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { chromiumExe } from '../_chromium.mts';
import * as tbNs from '../../../lib/babylon/core/textureBytes.ts';
import { AUDIT_JS } from './auditPage.mts';
import { CLOSE_JS } from './closePage.mts';
const { TEXTURE_BYTES_JS } = ((tbNs as unknown as { default?: typeof tbNs }).default ?? tbNs);
const OUT = process.env.OUT ?? '/tmp/one-look', TAG = process.env.TAG ?? 'now', CUT = Number(process.env.CUT ?? 6), Q = process.env.QUERY ?? '';
const LIMIT = Date.now() + Number(process.env.BUDGET_S ?? 860) * 1000;
fs.mkdirSync(OUT, { recursive: true });
const VIEW: Record<string, { width: number; height: number; dpr: number; phone: boolean }> = {
  portrait: { width: 390, height: 844, dpr: 3, phone: true }, landscape: { width: 844, height: 390, dpr: 3, phone: true }, desktop: { width: 1280, height: 720, dpr: 1, phone: false },
};
// DPR=1 draws a phone's picture at one pixel a point (its quality stays the phone's), for rounds over every mode (../clothes-check)
const CLOSE = (process.env.CLOSE ?? '').split(',').filter(Boolean), SHARES = (process.env.SHARES ?? '0.3,0.6').split(','), COST = Number(process.env.COST ?? 0);   // closePage.mts
const INIT = `(() => {
  // the pose play left: every node's place, taken when the clock stops and put back in every frame drawn after it. Without it the frame's own code
  // bends the joints again on top of the last pose, and two extra draws sank the player's feet through the floor
  window.__hold = (sc) => { const pose = [...sc.transformNodes, ...sc.meshes].map((n) => [n, n.position.clone(), n.scaling.clone(), n.rotationQuaternion ? n.rotationQuaternion.clone() : null, n.rotation.clone()]);
    sc.onBeforeActiveMeshesEvaluationObservable.add(() => { for (const [n, p, k, q, r] of pose) { if (n.isDisposed()) continue; n.position.copyFrom(p); n.scaling.copyFrom(k); if (q && n.rotationQuaternion) n.rotationQuaternion.copyFrom(q); else if (!q) n.rotation.copyFrom(r); } }); };
  // TRACE=1: every body's hips and lowest foot bone against the floor in each fifth played frame, and frames exactly as play drew them
  window.__tr = {}; window.__trPics = {}; let trN = 0;
  // MASK=1: the picture waits, 8 s of play at most, until the skin under the player's clothes has been cut away (core/bodyMask.ts does it frame by frame after a
  // spawn, one body after another); the log says at which second of play it was seen done. A body without clothes to cut under never waits longer than that
  window.__masked = (dev, g) => { const h = dev.hero && dev.hero(); if (!h) return true; const b = dev.scene.meshes.filter((m) => /^Body/.test(m.name) && m.skeleton && m.isDescendantOf(h)); const ok = !b.length || b.some((m) => m.metadata && m.metadata.felBodyMask); if (ok && window.__maskAt === undefined) window.__maskAt = b.length ? +g.toFixed(2) : 'no body'; return ok; };
  // EYES=1: the picture waits, 0.6 s at most, until the player is not blinking (the log says when it was taken)
  window.__eyesOpen = (dev) => { const h = dev.hero && dev.hero(); if (!h) return true; for (const m of dev.scene.meshes) { const t = m.morphTargetManager; if (!t || !m.isDescendantOf(h)) continue; for (let i = 0; i < t.numTargets; i++) { const q = t.getTarget(i); if (/blink/i.test(q.name) && q.influence > 0.12) return false; } } return true; };
  // FEET=1: every played frame, how far each of the player's ankles is turned from its rest (degrees) and its height over the root; W: his wrists, left then right, each
  // [the whole turn, the bend alone]; O: the most turned ankle of every other body near the court, by its name; and the clips on the player (* = the clip turns the feet itself)
  window.__feet = (g, dev) => { if (window.__freeze) return; const h = dev.hero && dev.hero(); if (!h) return; const L = (window.__feetLog ||= []), sc = dev.scene, top = (n) => { while (n.parent) n = n.parent; return n; }; let F = window.__feetOf;
    const jointsOf = (sk, re) => sk.bones.flatMap((b) => { const m = re.exec(b.name), n = m && b.getTransformNode(); if (!n || !n.rotationQuaternion) return []; const q = n.rotationQuaternion.clone(); b.getRestMatrix().decompose(n.scaling.clone(), q, n.position.clone()); return [[m[1][0], n, q.normalize()]]; });
    const turn = (n, q) => { const c = n.rotationQuaternion; return Math.round(2 * Math.acos(Math.min(1, Math.abs(c.x * q.x + c.y * q.y + c.z * q.z + c.w * q.w) / Math.hypot(c.x, c.y, c.z, c.w))) * 57.2958); };
    const along = (q) => { const l = Math.hypot(q.x, q.y, q.z, q.w), x = q.x / l, y = q.y / l, z = q.z / l, w = q.w / l; return [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)]; }, bend = (n, q) => { const a = along(n.rotationQuaternion), b = along(q); return Math.round(Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 57.2958); };
    if (!F || F.h !== h || (L.length % 60) === 0) { const sk = sc.meshes.find((m) => m.skeleton && m.isDescendantOf(h)); if (!sk) return; F = window.__feetOf = { h, feet: jointsOf(sk.skeleton, /(Left|Right)Foot$/), hands: jointsOf(sk.skeleton, /(Left|Right)Hand$/), others: new Map() };
      for (const m of sc.meshes) if (m.skeleton && m.isEnabled() && !m.isDescendantOf(h) && !F.others.has(m.skeleton)) { const j = jointsOf(m.skeleton, /(Left|Right)Foot$/); if (j.length === 2) F.others.set(m.skeleton, [top(m).name + '#' + top(m).uniqueId, j, top(m)]); } }
    const row = [+g.toFixed(3)]; for (const [s, n, q] of F.feet) row.push(s, turn(n, q), +(n.getAbsolutePosition().y - h.getAbsolutePosition().y).toFixed(2));
    row.push('W', F.hands.map(([, n, q]) => [turn(n, q), bend(n, q)]), 'O', Object.fromEntries([...F.others.values()].filter(([, , r]) => r.isEnabled()).map(([k, j]) => [k, Math.max(...j.map(([, n, q]) => turn(n, q)))])));
    // G: the lowest foot or toe joint over the ground he stands on (m); B: the nearer hand joint to the ball's middle, and the ball's height (m)
    const toes = F.toes ||= [...F.feet.map((x) => x[1]), ...F.feet.flatMap(([, n]) => n.getChildTransformNodes(true).filter((x) => /Toe/.test(x.name)))], ry = h.getAbsolutePosition().y; 
    if (${process.env.LAYERS ? 1 : 0} && g > 4 && !window.__layers) { const out = window.__layers = [], sk = sc.meshes.find((m) => m.skeleton && m.isDescendantOf(h)).skeleton, ns = sk.bones.map((b) => b.getTransformNode()).filter(Boolean), hip = sk.bones.filter((b) => /Hips$/.test(b.name)).map((b) => b.getTransformNode())[0], low = () => { for (const n of ns) n.computeWorldMatrix(true); const y = h.getAbsolutePosition().y; return [(Math.min(...toes.map((n) => n.getAbsolutePosition().y)) - y) * 100, (hip.getAbsolutePosition().y - y) * 100].map((v) => +v.toFixed(1)); };
      const O = sc.onAfterAnimationsObservable._observers; let last = ''; O.slice().forEach((o, i) => { const cb = o.callback; o.callback = function (...a) { if (out.length < 400 && i === 0) { last = JSON.stringify(low()); out.push(['clip', last]); } const r = cb.apply(this, a); if (out.length < 400) { const now = JSON.stringify(low()); if (now !== last) out.push([i, String(cb).slice(0, 110), last = now]); } return r; }; }); }
    row.push('G', +(Math.min(...toes.map((n) => n.getAbsolutePosition().y)) - ry).toFixed(3));
    // S: the lowest corner of his shoes and feet over the ground he stands on, and over the world's 0 (m), as the picture draws it (every corner under the shin at rest is followed; every third frame)
    if (L.length % 3 === 0) { const P = F.soles ||= sc.meshes.filter((m) => m.skeleton && m.isEnabled() && m.isVisible && m.isDescendantOf(h) && m.getTotalVertices() > 0).flatMap((m) => { const p = m.getVerticesData('position'), j = m.getVerticesData('matricesIndices'), w = m.getVerticesData('matricesWeights'); if (!p || !j || !w) return [];
        const low = new Set(m.skeleton.bones.flatMap((b, i) => (/(Foot|ToeBase|Toe_End)$/.test(b.name) ? [i] : []))), pick = []; for (let i = 0; i < p.length / 3; i++) { let t = 0; for (let k = 0; k < 4; k++) if (low.has(j[i * 4 + k])) t += w[i * 4 + k]; if (t > 0.5) pick.push(i); } return pick.length ? [{ m, p, j, w, pick }] : []; });
      let y = 9; for (const q of P) { q.m.skeleton.prepare(); const M = q.m.skeleton.getTransformMatrices(q.m), W = q.m.getWorldMatrix().m; for (const i of q.pick) { let X = 0, Y = 0, Z = 0; const a = q.p[i * 3], b = q.p[i * 3 + 1], c = q.p[i * 3 + 2]; for (let k = 0; k < 4; k++) { const v = q.w[i * 4 + k], o = q.j[i * 4 + k] * 16; if (!v) continue; X += v * (a * M[o] + b * M[o + 4] + c * M[o + 8] + M[o + 12]); Y += v * (a * M[o + 1] + b * M[o + 5] + c * M[o + 9] + M[o + 13]); Z += v * (a * M[o + 2] + b * M[o + 6] + c * M[o + 10] + M[o + 14]); } y = Math.min(y, X * W[1] + Y * W[5] + Z * W[9] + W[13]); } }
      row.push('S', +(y - ry).toFixed(3), +y.toFixed(3)); }
    let near = null; for (const m of sc.meshes) if (/ball/i.test(m.name) && m.isEnabled() && m.getTotalVertices() > 50) { const b = m.getBoundingInfo().boundingSphere; if (b.radiusWorld < 0.08 || b.radiusWorld > 0.3) continue; for (const [, n] of F.hands) { const p = n.getAbsolutePosition(), c = b.centerWorld, d = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); if (!near || d < near[0]) near = [+d.toFixed(3), +(c.y - ry).toFixed(3)]; } } row.push('B', near);
    row.push(sc.animationGroups.filter((a) => a.isPlaying && a.targetedAnimations.some((t) => t.target && t.target.isDescendantOf && t.target.isDescendantOf(h))).map((a) => { const w = a.animatables && a.animatables[0] ? a.animatables[0].weight : a.weight; return a.name.split(/[|:]/).pop() + (a.targetedAnimations.some((t) => F.feet.some((x) => x[1] === t.target) && /rotation/i.test(t.animation.targetProperty)) ? '*' : '') + '@' + (+w).toFixed(2); }).join(' ')); L.push(row); };
  window.__trace = (g, dev, e) => { if (trN++ % 5 || window.__freeze) return; const sc = dev.scene, seen = new Set(), hero = dev.hero && dev.hero();
    for (const m of sc.meshes) if (m.skeleton && m.isEnabled()) { const y = {}; let up = null; for (const b of m.skeleton.bones) { const t = b.getTransformNode(), k = b.name.replace(/^.*:/, ''); if (t && /^(Hips|LeftFoot|RightFoot|LeftToeBase|RightToeBase)$/.test(k)) { const at = t.getAbsolutePosition(); y[k] = at.y; if (k === 'Hips') up = t; } }
      if (!up || y.LeftFoot === undefined || seen.has(up.uniqueId)) continue; seen.add(up.uniqueId); let r = up, mine = false; for (; r; r = r.parent) if (r === hero) mine = true;
      const low = Math.min(...['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'].filter((k) => y[k] !== undefined).map((k) => y[k]));
      (window.__tr[(mine ? 'hero ' : 'body ') + up.uniqueId] ||= []).push([+g.toFixed(2), +y.Hips.toFixed(3), +low.toFixed(3)]); }
    if (g > 1.5 && Object.keys(window.__trPics).length < Math.floor((g - 1) * 2)) window.__trPics['real' + g.toFixed(1)] = e.getRenderingCanvas().toDataURL('image/jpeg', 0.92); };
  let vt = 1000, lastTs = -1; const raf = window.requestAnimationFrame.bind(window), rn = performance.now.bind(performance); let lr = rn();
  window.__freeze = false; window.__name = (f) => f; window.__rn = rn; window.__st = window.setTimeout.bind(window);
  performance.now = () => { const r = rn(); if (!window.__freeze && window.__phase !== 'playing' && r - lr > 1000) { vt += r - lr; lr = r; } return vt; };
  window.requestAnimationFrame = (cb) => raf((ts) => { if (window.__freeze) { window.requestAnimationFrame(cb); return; } if (ts !== lastTs) { lastTs = ts; if (window.__phase === 'playing') window.__go(); vt += 1000 / 60; lr = rn(); if (window.__t0 !== undefined) t = Math.imul(++pf, 2654435761) >>> 0; due(); } cb(vt); });
  let t = 7 >>> 0, pf = 0;   // each played frame starts its own random stream, so a thing that lands a frame late does not change the rest of the game
  window.__reseed = () => { t = 7 >>> 0; };
  Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  const D = 1.7e12; Date.now = () => D;
  // in play a timer waits on the virtual clock too, so a before and an after reach the same moment however long a frame took to draw
  const st = window.setTimeout.bind(window), ct = window.clearTimeout.bind(window), si = window.setInterval.bind(window), ci = window.clearInterval.bind(window);
  const q = new Map(); let qi = 1e9; const late = () => window.__phase === 'playing' && window.__t0 !== undefined;
  window.setTimeout = (fn, ms, ...a) => { if (late() && ms > 8 && typeof fn === 'function') { q.set(++qi, { at: vt + ms, fn: () => fn(...a) }); return qi; } return st(fn, ms === 20000 ? 300000 : ms, ...a); };
  window.setInterval = (fn, ms, ...a) => { if (late() && typeof fn === 'function') { q.set(++qi, { at: vt + ms, fn: () => fn(...a), ev: ms }); return qi; } return si(fn, ms, ...a); };
  window.clearTimeout = window.clearInterval = (i) => { if (q.delete(i)) return; ct(i); ci(i); };
  const due = () => { for (const [i, e] of [...q].sort((a, b) => a[1].at - b[1].at)) if (e.at <= vt && q.has(i)) { if (e.ev) e.at = vt + e.ev; else q.delete(i); e.fn(); } };
  // the pad, the cut backing and the clock start on the very frame play starts, not when the probe hears of it
  window.__go = () => { if (window.__t0 !== undefined || !window.__FEL_DEV__) return;
      const dev = window.__FEL_DEV__, e = dev.scene.getEngine(); window.__hw = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw * ${CUT}); window.__si = dev.instrument();
      const pad = { index: 0, id: 'fake-pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0, buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
      navigator.getGamepads = () => [pad]; const ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: pad }); window.dispatchEvent(ev);
      if (!${process.env.NO_JUMP ? 1 : 0} && !/slalom/.test(location.search)) vt = Math.max(vt, 3e5);   // (the Slalom moves its rider by the whole jump: 11 km downhill, where skin and hair fight over the last millimetre) the same time of day in every run: a load takes a different while each time, and a sway reads the clock
      window.__t0 = performance.now(); window.__at = ${Number(process.env.AT ?? 5)};
      e.onEndFrameObservable.add(() => { const g = (performance.now() - window.__t0) / 1000; pad.axes[0] = Math.sin(g * 0.7) * 0.8; pad.axes[1] = -0.6 + Math.cos(g * 0.5) * 0.3; const a = (g % 1.5) < 0.12; pad.buttons[0].pressed = a; pad.buttons[0].value = a ? 1 : 0; pad.timestamp = performance.now(); if (${process.env.TRACE ? 1 : 0}) window.__trace(g, dev, e); if (${process.env.FEET ? 1 : 0}) window.__feet(g, dev); const cut = !${process.env.MASK ? 1 : 0} || window.__masked(dev, g) || g > window.__at + 8; if (g >= window.__at && cut && !window.__freeze && (!${process.env.EYES ? 1 : 0} || g > window.__at + 0.6 || window.__eyesOpen(dev))) { window.__froze = +g.toFixed(2); window.__freeze = true; window.__hold(dev.scene); } });
  };
  let ph; Object.defineProperty(window, '__phase', { get: () => ph, set: (v) => { const first = v === 'playing' && ph !== 'playing'; ph = v; if (first) { window.__reseed(); window.__go(); } } });
})()`;
// SITE=<dir> answers the page's requests from the disk (the built page, then public/), so one frame needs no server and no port
const SITE = process.env.SITE, PUB = path.resolve('public'), TYPE: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary' };
const fileFor = (url: string): string | null => { const rel = path.normalize(decodeURIComponent(new URL(url).pathname)).replace(/^\/+/, ''); for (const root of [SITE!, PUB]) { const f = path.join(root, rel); if (f.startsWith(root + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile()) return f; } return null; };
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const T00 = performance.now(), sec = (): string => ((performance.now() - T00) / 1000).toFixed(0) + 's';
for (const spec of (process.env.MODES ?? 'tennis').split(',')) for (const prof of (process.env.PROFILES ?? 'portrait,desktop').split(',')) {
  const [mode, place] = spec.split('@');
  const name = `${TAG}-${mode}${place ? '-' + place : ''}-${prof}`;
  if (process.env.SKIP_DONE === '1' && fs.existsSync(`${OUT}/${name}.jpg`)) continue;
  if (Date.now() > LIMIT - 60000) { console.log(`SKIP ${name} (the hold is ending)`); continue; }
  const v = prof === 'desktop' && process.env.DESK ? { ...VIEW.desktop, width: Number(process.env.DESK.split('x')[0]), height: Number(process.env.DESK.split('x')[1]) } : VIEW[prof];   // DESK=420x640: a computer's quality in a small window
  const ctx = await b.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: Number(process.env.DPR ?? v.dpr), isMobile: v.phone, hasTouch: v.phone });
  try {
    if (SITE) await ctx.route('**/*', async (r) => { if (!r.request().url().startsWith(new URL(process.env.PAGE!).origin)) return r.abort(); const f = fileFor(r.request().url()); return f ? r.fulfill({ path: f, contentType: TYPE[path.extname(f).toLowerCase()] ?? 'application/octet-stream' }) : r.fulfill({ status: 404, body: 'not found' }); });
    await ctx.addInitScript({ content: INIT });
    const p = await ctx.newPage(); p.setDefaultTimeout(Math.max(20000, Math.min(240000, LIMIT - Date.now())));
    let loud = 0; p.on('console', (m) => { if (/FEL-ONE|FEL-SET|\[FEL-SKY\]/.test(m.text()) || (/error|warning/.test(m.type()) && !/GL Driver|GPU stall|404/.test(m.text()) && ++loud <= 15)) console.log(`  [${name}] ${m.text().slice(0, 400)}`); });
    const got = new Set<string>(); p.on('response', (r) => { const m = /models\/(.*\.glb)/.exec(r.url()); if (m) got.add(`${m[1]}${r.status() === 200 ? '' : ' HTTP ' + r.status()}`); });   // the body files the run asked for
    p.on('pageerror', (e) => console.log(`  [${name}] pageerror ${e.message.slice(0, 200)}`));
    const feel = encodeURIComponent(process.env.FEEL ?? '{}');
    await p.goto(`${process.env.PAGE}?mode=${mode}&perf=off&seed=7${place ? `&place=${place}&arena=${place}&location=${place}` : ''}&feel=${feel}${/[?&]tier=/.test(Q) || v.phone ? '' : '&tier=desktop'}${Q}`, { waitUntil: 'domcontentloaded' });   // (a DESK window of 420x640 is a phone to the game: until 2026-12-30 the clothes check's computer round was drawn at phone quality)
    const until = async (js: string, ms: number, what: string): Promise<void> => { for (const end = Date.now() + ms; !(await p.evaluate(js));) { if (Date.now() > end) throw new Error(what); await new Promise((q) => setTimeout(q, 300)); } };
    // asked from here, not by a timer in the page: the page's own timers stand still with its clock
    await until('!!(window.__freeze === true || window.__err)', Math.max(20000, Math.min(800000, LIMIT - Date.now() - 5000)), 'never reached AT');
    const err = await p.evaluate(() => (window as any).__err); if (err) { console.log(`${name} FAILED ${err}`); continue; }
    const tier = await p.evaluate('(window.__FEL_DEV__.scene.metadata || {}).felTier') as string | undefined; if (!/[?&]tier=/.test(Q) && tier && (tier === 'mobile') !== v.phone) { console.log(`${name} FAILED, nothing saved: asked for ${v.phone ? 'a phone' : 'a computer'}, the page is at ${tier}`); continue; }
    const who = await p.evaluate('window.__inPicture ? window.__inPicture() : null') as { file: string; wrong: string | null } | null;   // (../swap-in/entry.mts: a fall-back body is never saved as the new one)
    if (who?.wrong) { console.log(`${name} FAILED, nothing saved: ${who.wrong}`); continue; } if (who) console.log(`${name} shows ${who.file}`);
    if (process.env.LAYERS) console.log(`${name} layers ${JSON.stringify(await p.evaluate('window.__layers || []'))}`);
    if (process.env.FEET) { const L = await p.evaluate('window.__feetLog || []'); fs.writeFileSync(`${OUT}/${name}-feet.json`, JSON.stringify(L)); console.log(`${name} feet: ${(L as unknown[]).length} frames`); }
    const r = await p.evaluate(`(() => {
      const scene = window.__FEL_DEV__.scene, e = scene.getEngine(), c = e.getRenderingCanvas(), obs = scene.onBeforeRenderObservable, kept = obs._observers;
      ${process.env.OLDKIT === '1' ? "for (const m of scene.meshes) if (/^Kit_tops_top_(basketball|football)/.test(m.name)) m.sideOrientation = 1 - m.sideOrientation;" : ''} obs._observers = []; scene.animationsEnabled = false; e.setHardwareScalingLevel(window.__hw);
      for (let i = 0; i < 2; i++) { e.beginFrame(); scene.render(); e.endFrame(); }
      const url = c.toDataURL('image/jpeg', 0.92);
      const draws = window.__si.drawCallsCounter.current, meshes = scene.getActiveMeshes().length;
      const audit = (${AUDIT_JS})(scene, ${prof === 'portrait' ? '[26, 52]' : '[52, 26]'});
      const RT = new Set([5, 6, 12, 14]); let tex = 0; for (const t of e._internalTexturesCache || []) if (!RT.has(t.source)) tex += (${TEXTURE_BYTES_JS})(t);
      const cam = scene.activeCamera, hero = window.__FEL_DEV__.hero && window.__FEL_DEV__.hero(), hp = hero && hero.getAbsolutePosition && hero.getAbsolutePosition();
      window.__kept = kept;
      for (const at of ${JSON.stringify((process.env.PICK ?? '').split(';').filter(Boolean))}) { const [x, y] = at.split(',').map(Number), k = window.__hw, h = scene.pick(x * k, y * k, (m) => m.isVisible && m.isEnabled(), false, cam); (audit.picked ||= []).push(at + ' ' + (h && h.hit ? h.pickedMesh.name + ' | ' + (h.pickedMesh.material || {}).name + ' at ' + h.pickedPoint.asArray().map((n) => n.toFixed(1)) : 'nothing')); }
      return { url, audit: { ...audit, at: window.__froze, place: ${JSON.stringify(place ?? null)}, draws, meshes, texMb: Math.round(tex / 1048576), size: c.width + 'x' + c.height, camera: cam.globalPosition.asArray().map((n) => +n.toFixed(2)), hero: hp ? hp.asArray().map((n) => +n.toFixed(2)) : null } };
    })()`) as { url: string; audit: Record<string, unknown> & { sky?: unknown; plainShare?: number; shadow?: unknown } };
    fs.writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(r.url.split(',')[1], 'base64'));
    fs.writeFileSync(`${OUT}/${name}.json`, JSON.stringify(r.audit, null, 1));
    console.log(`${name} files ${[...got].join(' ')}`);
    if (r.audit.picked) console.log(`  [${name}] picked ${JSON.stringify(r.audit.picked)}`);
    console.log(`${name} ${r.audit.size} at ${sec()}: draws ${r.audit.draws} meshes ${r.audit.meshes} tex ${r.audit.texMb} MB; plain ${r.audit.plainShare}; sky ${JSON.stringify(r.audit.sky)}; cam ${JSON.stringify(r.audit.camera)}`);
    if (process.env.TRACE) { const q = await p.evaluate('({ tr: window.__tr, pics: window.__trPics })') as { tr: Record<string, [number, number, number][]>; pics: Record<string, string> }; for (const [k, u] of Object.entries(q.pics)) fs.writeFileSync(`${OUT}/${name}-${k}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
      for (const [who, t] of Object.entries(q.tr)) { const low = t.reduce((a, b) => (b[2] < a[2] ? b : a)); console.log(`${name} feet ${who}: ${t.length} frames, lowest foot bone ${low[2]} m at ${low[0]} s (hips ${low[1]}), under -0.06 in ${t.filter((x) => x[2] < -0.06).length}`); } }
    if (CLOSE.length || COST) {   // the frame's own observers back on (they aim the players' lights), its clock still stopped
      const q = await p.evaluate(`(() => { window.__FEL_DEV__.scene.onBeforeRenderObservable._observers = window.__kept; return (${CLOSE_JS})(${JSON.stringify({ close: CLOSE, shares: SHARES, cost: COST })}); })()`) as { pics: Record<string, string>; info: unknown; cost?: unknown };
      for (const [k, u] of Object.entries(q.pics)) fs.writeFileSync(`${OUT}/${name}-${k}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
      console.log(`${name} close-ups at ${sec()}: ${Object.keys(q.pics).length} pictures ${JSON.stringify(q.info)}${q.cost ? ` COST ms ${JSON.stringify(q.cost)}` : ''}`);
      // SAY='js that sets said': asked once of the frozen frame, printed, no pictures
      if (process.env.SAY) console.log(`${name} said ${await p.evaluate(`(() => { const scene = window.__FEL_DEV__.scene; let said; { ${process.env.SAY} } return String(said); })()`)}`);
      // TRY='[["label","js"],...]': each one run in the page in turn (they add up), the close-ups taken again after it
      for (const [label, js] of JSON.parse(process.env.TRY ?? '[]') as [string, string][]) {
        // (the page's timers stand still, so the wait for new shaders is asked from here: a picture taken before they are ready shows the step before)
        const said = await p.evaluate(`(() => { const scene = window.__FEL_DEV__.scene; let said; { ${js} } return String(said); })()`) as string; let waits = 0;
        while (waits < 60 && !(await p.evaluate(`(() => { const s = window.__FEL_DEV__.scene, e = s.getEngine(); e.beginFrame(); s.render(); e.endFrame(); return s.meshes.every((m) => !m.isEnabled() || !m.isVisible || !m.material || m.isReady(true)); })()`))) { waits++; await new Promise((q) => setTimeout(q, 500)); }
        const t = await p.evaluate(`(() => { const said = ${JSON.stringify(`${said} (waited ${waits})`)}; return Promise.resolve((${CLOSE_JS})(${JSON.stringify({ close: CLOSE.filter((k) => !k.startsWith('match')), shares: SHARES, cost: 0 })})).then((q) => ({ ...q, said: String(said) })); })()`) as { pics: Record<string, string>; said: string };
        for (const [k, u] of Object.entries(t.pics)) fs.writeFileSync(`${OUT}/${name}-${label}-${k}.jpg`, Buffer.from(u.split(',')[1], 'base64')); console.log(`${name} ${label} at ${sec()}: ${t.said}`);
      }
    }
  } catch (e) { console.log(`${name} FAILED at ${sec()}: ${String((e as Error).message).slice(0, 200)}`); } finally { await Promise.race([ctx.close(), new Promise((q) => setTimeout(q, 15000))]); }
}
await b.close();
process.exit(0);
