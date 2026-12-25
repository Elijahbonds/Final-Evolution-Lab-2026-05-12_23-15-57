// rig-bar's pictures: the REAL 1v1 (the static page of ../models-q/build-site.mjs), played by a script with the finished character on, once with
// anim.rigExtras 0 and once with 1, the same seed and clock. When a moment comes (the hand on a dribble, the gather, the jumper's release, the dunk at
// the iron) the clock stops, the frame is held, and it is drawn as played and close up. It also reads how far the hand's skin is inside the ball.
//   PAGE=http://127.0.0.1:3983/zone.html PROFILE=desktop|portrait WHO=heroOne|castOne SIDES=0,1 OUT=<dir> npx tsx scripts/probes/rig-bar/play.mts
import { chromium, type Page } from 'playwright-core';
import fs from 'node:fs';
import sharp from 'sharp';
import { chromiumExe } from '../_chromium.mts';
const PAGE = process.env.PAGE ?? 'http://127.0.0.1:3983/zone.html', OUT = process.env.OUT ?? '/tmp/rig-bar', PROFILE = process.env.PROFILE ?? 'desktop', WHO = process.env.WHO ?? 'heroOne', SIDES = (process.env.SIDES ?? '0,1').split(',');
const VIEW: Record<string, { width: number; height: number; dpr: number; mobile: boolean }> = { desktop: { width: 1280, height: 800, dpr: 1, mobile: false }, portrait: { width: 390, height: 844, dpr: 3, mobile: true } };
const RASTER = Number(process.env.RASTER ?? (PROFILE === 'desktop' ? 3 : 4));
fs.mkdirSync(OUT, { recursive: true });
const INIT = `(() => {
  const rn = performance.now.bind(performance); let vt = rn(), lastTs = -1, lr = rn(); const raf = window.requestAnimationFrame.bind(window);
  window.__freeze = false; window.__name = (f) => f;
  performance.now = () => { const r = rn(); if (!window.__freeze && window.__phase !== 'playing' && r - lr > 3000) { vt += r - lr; lr = r; } return vt; };
  window.requestAnimationFrame = (cb) => raf((ts) => { if (ts !== lastTs) { lastTs = ts; if (!window.__freeze) vt += 1000 / 60; lr = rn(); } cb(vt); });
  let t = 7 >>> 0; Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  const D = 1.7e12; Date.now = () => D; const st = window.setTimeout.bind(window); window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a);
  const pad = { index: 0, id: 'fake', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0, buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) }; window.__PAD = pad; navigator.getGamepads = () => [pad];
})()`;
// the script of play, a step a drawn frame; a moment stops the clock until node has its pictures
const PLAY = `(() => {
  const dev = window.__FEL_DEV__, scene = dev.scene, e = scene.getEngine(), pad = window.__PAD, V = scene.activeCamera.position.constructor, me = window.__LODAB.recs.find((r) => r.body.__fel.role === 'player' && !r.body.root.isDisposed());
  window.__hw = e.getHardwareScalingLevel(); const fast = (on) => { scene.activeCamera.layerMask = on ? 0 : S.mask; scene.shadowsEnabled = !on; const h = window.__hw * (on ? 12 : ${RASTER}); if (e.getHardwareScalingLevel() !== h) e.setHardwareScalingLevel(h); };
  window.__R = () => { try { const h = at(B.get('LeftHand')), q = at(B.get('RightHand')), m = at(B.get('Hips')), r = at(rim()); return [S.all, 'step', S.step, S.f, M().possession(), 'k', M().flightK(), 'hips', m.x.toFixed(2), m.y.toFixed(2), m.z.toFixed(2), 'rim', r.y.toFixed(2), r.z.toFixed(2), 'hands', h.y.toFixed(2), q.y.toFixed(2), handOf(), me.body.animator.currentGroup && me.body.animator.currentGroup.name].join(' '); } catch (e) { return 'x ' + e.message; } };
  const M = () => scene.metadata.onevone, B = new Map(); for (const x of me.body.skeleton.bones) { const t = x.getTransformNode(); if (t) B.set(x.name.replace(/_c\\d+$/, ''), t); }
  const ball = () => scene.meshes.find((m) => m.metadata && m.metadata.felPalmMirrorLeft && !m.isDisposed()), at = (n) => { n.computeWorldMatrix(true); return n.getAbsolutePosition(); };
  const press = (i, on) => { pad.buttons[i] = { pressed: on, touched: on, value: on ? 1 : 0 }; pad.timestamp = performance.now(); }, handOf = () => { const p = ball() && ball().parent; return p === B.get('LeftHand') ? 'Left' : p === B.get('RightHand') ? 'Right' : null; };
  const ringR = () => { const e = rim().getBoundingInfo().boundingBox.extendSizeWorld; return e.x - e.y; }, rim = () => scene.getMeshByName('rim'), near = () => { const b = at(ball()); return V.Distance(at(B.get('LeftHand')), b) < V.Distance(at(B.get('RightHand')), b) ? 'Left' : 'Right'; };
  const S = window.__S = { me, B, V, scene, done: [], hand: null, moment: null, step: ${Number(process.env.FROM ?? 0)}, f: 0, all: 0, log: [], cam: null, tries: 0, mask: scene.activeCamera.layerMask };
  const snap = () => scene.transformNodes.concat(scene.meshes).map((n) => [n, n.position.clone(), n.rotationQuaternion && n.rotationQuaternion.clone(), n.rotation.clone(), n.scaling.clone()]);
  // the pose that is DRAWN: some layers write a joint before the camera and take it back after the draw, so a read after the frame sees another pose
  const tq = (n) => { const t = B.get(n), w = t && t.rotationQuaternion; return w ? [w.x, w.y, w.z, w.w].map((x) => +x.toFixed(3)) : 0; };
  const seen = scene.onBeforeActiveMeshesEvaluationObservable.add(() => { if (S.moment || S.end) return; scene.onBeforeActiveMeshesEvaluationObservable.makeObserverBottomPriority(seen); if (S.step < 2 || M().flightK() >= 0) { S.drawn = snap(); const q = window.__deep(); if (q && S.curve) S.curve.push([S.all + 1, S.step, handOf(), q.Left.deepMm, q.Right.deepMm, V.TransformCoordinates(at(ball()), B.get('RightHand').getWorldMatrix().clone().invert()).asArray().map((x) => +x.toFixed(3)), tq('RightHandTurn')]); } else S.drawn = null; });
  const hold = (name, hand) => { S.moment = name; S.hand = hand; window.__freeze = true; S.log.push(name + '@' + S.all + ' ' + hand); fast(false);
    const mine = snap(); let list = S.drawn || mine; const c = scene.activeCamera, C = { p: c.position.clone(), t: c.getTarget().clone(), up: c.upVector.clone(), fov: c.fov, minZ: c.minZ };
    const put = () => { for (const [n, p, q, r, s] of list) { if (n.isDisposed()) continue; n.position.copyFrom(p); if (q) { if (n.rotationQuaternion) n.rotationQuaternion.copyFrom(q); } else { n.rotationQuaternion = null; n.rotation.copyFrom(r); } n.scaling.copyFrom(s); } const q = S.cam; c.position.copyFrom(q ? q.p : C.p); c.upVector.copyFrom(C.up); c.setTarget(q ? q.t : C.t); c.fov = q ? 0.6 : C.fov; c.minZ = q ? 0.05 : C.minZ; };
    const o1 = scene.onBeforeRenderObservable.add(put), o2 = scene.onBeforeActiveMeshesEvaluationObservable.add(put, undefined, true), dof = [], hid = [];
    S.close = (on) => { for (const q of scene.meshes) if (/shot_meter/.test(q.name) && q.isVisible) { q.isVisible = false; hid.push(q); } for (const q of scene.postProcessRenderPipelineManager.supportedPipelines) if (on && q.depthOfFieldEnabled) { q.depthOfFieldEnabled = false; dof.push(q); } }; S.put = put;
    S.go = () => { scene.onBeforeRenderObservable.remove(o1); scene.onBeforeActiveMeshesEvaluationObservable.remove(o2); for (const q of dof) q.depthOfFieldEnabled = true; for (const q of hid) q.isVisible = true; S.cam = null; list = mine; put(); S.done.push(name); S.moment = null; fast(true); window.__freeze = false; }; };
  S.punches = []; const info = console.info.bind(console); console.info = (...a) => { if (String(a[0]).includes('[JUICE-LOOK] punch')) S.punches.push(S.all); if (String(a[0]).includes('rim hang: ring held')) S.hang = S.all; info(...a); };
  const alive = (what) => { if (S.punches.length && !S.told) { if (S.all - S.punches[0] >= ${Number(process.env.ALIVE ?? 300)}) { S.told = 1; S.log.push(what + ': basket at frame ' + S.punches[0] + ', still drawing at ' + S.all + ' (' + ((S.all - S.punches[0]) / 60).toFixed(1) + ' s on)'); S.punches = []; return true; } } return false; };
  const next = () => { S.step++; S.f = 0; };
  const stick = (x, z) => { const c = scene.activeCamera, f = c.getForwardRay().direction.clone(); f.y = 0; f.normalize(); pad.axes[0] = x * f.z - z * f.x; pad.axes[1] = -(x * f.x + z * f.z); pad.timestamp = performance.now(); };
  const toRim = () => { const h = at(B.get('Hips')), r = at(rim()), d = r.subtract(h); d.y = 0; const l = d.length() || 1; stick(d.x / l, d.z / l); };
  let best = 9, was = 9, freeAt = -1; S.curve = [];
  // step after the frame is drawn; what is held is the pose that was drawn (seen, above)
  scene.onAfterRenderObservable.add(() => { if (S.moment || S.end) return; if (scene.activeCamera.layerMask) fast(true); S.f++; S.all++; if (S.all % 60 === 0) S.beat = S.all; const b = ball(); if (!b || !M()) return;
    if (S.all > ${process.env.MAX_FRAMES ?? 2600}) { S.end = 'time'; return; }
    if (S.step === 0) { if (S.f === 1 && M().possession() !== 'mine') M().offense(); if (S.f > 90 && M().possession() === 'mine') { const s = near(), d = V.Distance(at(B.get(s + 'Hand')), at(b)); if (was < d && was < 0.24 && was < best + 0.02) { hold('dribble', s); next(); } was = d; best = Math.min(best, d); } if (S.f > 500) { S.log.push('no dribble, best ' + best); next(); } return; }
    if (S.step === 1) { if (S.f < 10) return; const wait = [27, 26, 28, 25, 29][S.shot || 0]; if (S.f === 10) { S.held = 0; freeAt = -1; S.told = 0; S.punches = []; S.rel = 0; if (M().possession() !== 'mine') M().offense(); } if (S.f === 14) press(2, true); const s = handOf(); if (S.f > 15 && s && S.held < 99) { S.held++; S.last = s; } if (S.held === 14) { S.held = 99; if (!S.done.includes('gather')) { hold('gather', s); return; } } if (S.f >= 14 + wait && !S.rel) { S.rel = 1; press(2, false); }
      if (S.held >= 99 && !s && S.rel) { freeAt = freeAt < 0 ? S.f : freeAt; if (S.f === freeAt + 4 && !S.done.includes('release')) { hold('release', S.last); return; } }
      if (S.punches.length && S.all === S.punches[0] + 4 && !S.done.includes('basket')) { hold('basket', S.last); return; } if (alive('jump shot')) { next(); return; }
      if (!S.punches.length && S.f > 220) { S.log.push('shot ' + wait + ' frames: no basket'); S.shot = (S.shot || 0) + 1; if (S.shot > 4) next(); else S.f = 0; } return; }
    if (S.step === 2) { if (S.f < (S.first ? 200 : 120)) return; if (S.f === 200 || !S.first) { S.first = 1; S.f = 200; M().offense(); return; } if (S.f === 230) { S.log.push(S.tries % 2 ? 'standing ' + M().standing() : 'poster ' + M().poster()); } if (S.f > 230 && S.tries % 2 === 0) toRim(); if (S.f === 231) press(7, true); if (S.f === (S.tries % 2 ? 240 : 262)) press(2, true); if (S.f === (S.tries % 2 ? 246 : 268)) press(2, false); if (S.f === 330) press(7, false);
      if (S.f > 262) { const r = at(rim()); for (const s of ['Left', 'Right']) { const h = at(B.get(s + 'Hand')), out = Math.hypot(h.x - r.x, h.z - r.z), d = Math.hypot(out - ringR(), h.y - r.y); if (h.y > r.y - 0.2) { if (handOf() === s && !S.cock && S.f > 262 && !S.done.includes('dunk') && !S.cock) { S.cock = 1; hold('dunk', s); return; } if (handOf() === s && S.f > 262) S.cock = 1; if (S.hang && (!S.hangD || d < S.hangD)) { S.hangD = d; S.hangS = s; } } } }
      if (S.hangD && !S.rim && S.all >= S.hang + 10) { S.rim = 1; S.log.push('hang: hand ' + Math.round(S.hangD * 1000) + ' mm from the ring line'); hold('rim', S.hangS); return; } if (S.f === 262) { S.cock = 0; S.hangD = 0; S.hang = 0; S.told = 0; S.punches = []; } if (alive('dunk')) { if (S.rim || S.tries >= 7) S.end = S.rim ? 'ok' : 'no hang'; else { S.tries++; S.f = 150; } return; } if (S.f > 330) { pad.axes[0] = pad.axes[1] = 0; if (S.punches.length) return; if (S.f > 420) { S.log.push('no dunk: ' + window.__R()); if ((S.tries = (S.tries || 0) + 1) < 7) S.f = 150; else S.end = 'no dunk'; } } return; } });
})()`;
/** angle round the hand (0 = from outside, looking past the hand at the body), distance, height, which bone */
const CLOSE: Record<string, [string, number, number, number]> = { out: ['Hand', 0, 0.6, 0.14], hoop: ['rim', 0, 0, 0], left: ['Hand', 65, 0.6, 0.1], right: ['Hand', -65, 0.6, 0.1], arm: ['ForeArm', 25, 0.95, 0.1] };
const VIEWS: Record<string, string[]> = { dribble: ['left', 'right'], gather: ['out', 'right'], release: ['left'], basket: ['hoop'], dunk: ['right'], rim: ['out', 'right', 'hoop'] };
const CAM = (k: string): string => `(() => { const S = window.__S, V = S.V, q = ${JSON.stringify(CLOSE[k])}, n = S.B.get(S.hand + q[0]); S.cam = null; S.put(); if (q[0] === 'rim') { const r = S.scene.getMeshByName('rim'); r.computeWorldMatrix(true); const o = r.getAbsolutePosition().clone(); S.close(true); S.cam = { t: o, p: new V(o.x + 1.1, o.y + 0.35, o.z + 2.1) }; return 'hoop'; } n.computeWorldMatrix(true); const t = n.getAbsolutePosition().clone(), H = S.B.get('Hips'); H.computeWorldMatrix(true); const c = t.subtract(H.getAbsolutePosition()); c.y = 0; c.normalize(); { const m = S.scene.meshes.find((x) => x.metadata && x.metadata.felPalmMirrorLeft); if (m && q[0] === 'Hand') { m.computeWorldMatrix(true); const b = m.getAbsolutePosition(); if (V.Distance(b, t) < 0.35) V.LerpToRef(t, b, 0.5, t); } } const a = q[1] * Math.PI / 180; S.close(true);
  S.cam = { t, p: new V(t.x + (c.x * Math.cos(a) - c.z * Math.sin(a)) * q[2], Math.max(0.1, t.y + q[3]), t.z + (c.x * Math.sin(a) + c.z * Math.cos(a)) * q[2]) }; return JSON.stringify({ t: t.asArray(), p: S.cam.p.asArray() }); })()`;
const settle = async (p: Page, n: number): Promise<void> => { const f = (): Promise<number> => p.evaluate(() => (window as any).__S.scene.getFrameId()); const f0 = await f(); while ((await f()) < f0 + n) await p.waitForTimeout(80); };
async function grab(p: Page): Promise<Buffer> {
  await settle(p, 4);
  const url = await p.evaluate(`(() => { const s = window.__S.scene, e = s.getEngine(), c = e.getRenderingCanvas(), hw = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw);
    for (let i = 0; i < 4; i++) { e.beginFrame(); s.render(); e.endFrame(); } const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); const u = k.toDataURL('image/png'); e.setHardwareScalingLevel(hw); return u; })()`) as string;
  return Buffer.from(url.split(',')[1], 'base64');
}
// the skin of each hand against the ball, as drawn: how deep the deepest point is, how many points touch (mm)
const DEEPF = `window.__deep = () => { const S = window.__S, V = S.V, b = S.scene.meshes.find((m) => m.metadata && m.metadata.felPalmMirrorLeft); if (!b) return null; for (const n of S.B.values()) n.computeWorldMatrix(true); S.me.body.skeleton.prepare(true); b.computeWorldMatrix(true); const c = b.getAbsolutePosition(), r = 0.12, o = {}; for (const s of ['Left', 'Right']) o[s] = { deepMm: -9000, touching: 0 };
  S.skins = S.skins || S.me.body.root.getChildMeshes().filter((m) => m.skeleton && m.isEnabled() && /body/i.test(m.name) && !/under/i.test(m.name) && m.getTotalVertices()).map((m) => { const J = m.getVerticesData('matricesIndices'), w = m.getVerticesData('matricesWeights'), nm = m.skeleton.bones.map((x) => x.name.replace(/_c\\d+$/, '')), own = { Left: [], Right: [] }; for (const s of ['Left', 'Right']) for (let i = 0; i < J.length / 4; i++) { let k = 0; for (let j = 0; j < 4; j++) if ((nm[J[i * 4 + j]] || '').startsWith(s + 'Hand')) k += w[i * 4 + j]; if (k > 0.5) own[s].push(i); } return { m, own }; });
  const v = new V(0, 0, 0); for (const { m, own } of S.skins) { const P = m.getPositionData(true, true), W = m.getWorldMatrix(); for (const s of ['Left', 'Right']) for (const i of own[s]) { v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); V.TransformCoordinatesToRef(v, W, v); const d = (r - V.Distance(v, c)) * 1000, q = o[s]; if (d > q.deepMm) q.deepMm = +d.toFixed(1); if (Math.abs(d) < 4) q.touching++; } } return o; }`;
const DEEP = `(() => { const S = window.__S, V = S.V; S.put(); const o = window.__deep(), b = S.scene.meshes.find((m) => m.metadata && m.metadata.felPalmMirrorLeft); if (!o) return null; o.hand = S.hand; o.at = {}; for (const s of ['Left', 'Right']) o.at[s] = V.TransformCoordinates(b.getAbsolutePosition(), S.B.get(s + 'Hand').getWorldMatrix().clone().invert()).asArray().map((x) => +x.toFixed(4)); return o; })()`;
const v = VIEW[PROFILE], t0 = Date.now(), say = (m: string): void => console.log(`[${PROFILE} ${SIDES} ${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const info: Record<string, unknown> = {}, bad: string[] = [];
for (const side of SIDES) {
  const ctx = await b.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr, isMobile: v.mobile, hasTouch: v.mobile }); await ctx.addInitScript({ content: INIT }); const p = await ctx.newPage(); p.setDefaultTimeout(400000);
  p.on('pageerror', (e) => { bad.push(`${side} ${e.message.slice(0, 200)}`); say(`${side} PAGE ERROR ${e.message.slice(0, 300)}`); }); p.on('console', (m) => { if (/JUICE-LOOK|FEL-CHAR\]|FEL-RIG|1V1-CONTACT|Unable/i.test(m.text())) say(`${side} ${m.text().slice(0, 200)}`); });
  const got: string[] = []; p.on('request', (r) => { if (/hero-one|cast-one/.test(r.url())) got.push(r.url().split('/').pop()!); });
  try {
    await p.goto(`${PAGE}?mode=onevone&dummy=1&perf=off&feel=${encodeURIComponent(JSON.stringify({ [`art.${WHO}`]: 1, 'anim.rigExtras': Number(side), 'art.glassBackboard': 1 }))}`, { waitUntil: 'domcontentloaded' });
    for (let n = 0, held = 0; n < 500 && held < 3; n++) { const ph = await p.evaluate(() => (window as any).__phase) as string; if (ph === 'error') break; if (ph === 'playing') { held++; await p.waitForTimeout(300); continue; } held = 0; await p.waitForTimeout(500); }
    if (await p.evaluate(() => (window as any).__phase) !== 'playing') { say(`${side} never played`); continue; }
    await p.evaluate(DEEPF); await p.evaluate(PLAY); const out: Record<string, unknown> = {}; info[side] = out; say(`${side} files ${got} joints ${await p.evaluate('window.__S.me.body.skeleton.bones.length')}`);
    for (;;) {
      for (let n = 0, end = Date.now() + 500000; Date.now() < end; n++) { if (await p.evaluate(() => { const S = (window as any).__S; return !!(S.moment || S.end); })) break; if (n % 60 === 59) say(`${side} .. ${await p.evaluate('window.__R()')}`); await p.waitForTimeout(250); }
      say(`${side} frame ${await p.evaluate('window.__S.all')} ${await p.evaluate('window.__R()')}`); const m = await p.evaluate(() => (window as any).__S.moment) as string | null; if (!m) break;
      out[m] = await p.evaluate(DEEP); say(`${side} ${m} ${JSON.stringify(out[m])}`);
      await sharp(await grab(p)).jpeg({ quality: 93 }).toFile(`${OUT}/${PROFILE}-${m}-play-${side}.jpg`);
      for (const k of process.env.CLOSE ? process.env.CLOSE.split(',') : VIEWS[m] ?? ['out']) { await p.evaluate(CAM(k)); await sharp(await grab(p)).jpeg({ quality: 93 }).toFile(`${OUT}/${PROFILE}-${m}-${k}-${side}.jpg`); }
      await p.evaluate('window.__S.go()');
    }
    const bs = await p.evaluate(`[...new Set(window.__S.scene.meshes.flatMap((m) => (m.subMeshes || []).filter((x) => { try { return x.effect && x.effect.getCompilationError(); } catch { return false; } }).map((x) => m.name + ' / ' + (x.getMaterial() && x.getMaterial().name))))]`) as string[]; if (bs.length) say(`${side} note: shaders that did not compile: ${bs.slice(0, 6).join(', ')}`);
    out.curve = await p.evaluate('window.__S.curve'); out.log = await p.evaluate('window.__S.log'); out.end = await p.evaluate('window.__S.end'); say(`${side} ${JSON.stringify(out.log)} ${out.end}`); if (out.end !== 'ok') bad.push(`${side} ended: ${out.end}`);
  } catch (e) { bad.push(`${side} ${(e as Error).message.slice(0, 120)}`); say(`${side} FAILED ${(e as Error).message.slice(0, 400)}`); } finally { await ctx.close().catch(() => undefined); }
}
fs.writeFileSync(`${OUT}/${PROFILE}-${SIDES.join('')}.json`, JSON.stringify(info, null, 1)); await b.close(); say(bad.length ? `NOT CLEAN: ${bad.join(' | ')}` : 'clean: no page error, frames to the end'); process.exit(bad.length ? 1 : 0);
