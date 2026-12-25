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
  window.__hw = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw * ${RASTER});
  const M = () => scene.metadata.onevone, B = new Map(); for (const x of me.body.skeleton.bones) { const t = x.getTransformNode(); if (t) B.set(x.name.replace(/_c\\d+$/, ''), t); }
  const ball = () => scene.meshes.find((m) => m.metadata && m.metadata.felPalmMirrorLeft && !m.isDisposed()), at = (n) => { n.computeWorldMatrix(true); return n.getAbsolutePosition(); };
  const press = (i, on) => { pad.buttons[i] = { pressed: on, touched: on, value: on ? 1 : 0 }; pad.timestamp = performance.now(); }, handOf = () => { const p = ball() && ball().parent; return p === B.get('LeftHand') ? 'Left' : p === B.get('RightHand') ? 'Right' : null; };
  const rim = () => scene.getMeshByName('rim'), near = () => { const b = at(ball()); return V.Distance(at(B.get('LeftHand')), b) < V.Distance(at(B.get('RightHand')), b) ? 'Left' : 'Right'; };
  const S = window.__S = { me, B, V, scene, done: [], hand: null, moment: null, step: 0, f: 0, all: 0, log: [], cam: null, mask: scene.activeCamera.layerMask };
  const hold = (name, hand) => { S.moment = name; S.hand = hand; window.__freeze = true; S.log.push(name + '@' + S.all + ' ' + hand); scene.activeCamera.layerMask = S.mask;
    const arr = (n) => [n, n.position.clone(), n.rotationQuaternion && n.rotationQuaternion.clone(), n.rotation.clone(), n.scaling.clone()], list = scene.transformNodes.concat(scene.meshes).map(arr), c = scene.activeCamera, C = { p: c.position.clone(), t: c.getTarget().clone(), up: c.upVector.clone(), fov: c.fov, minZ: c.minZ };
    const put = () => { for (const [n, p, q, r, s] of list) { if (n.isDisposed()) continue; n.position.copyFrom(p); if (q) { if (n.rotationQuaternion) n.rotationQuaternion.copyFrom(q); } else { n.rotationQuaternion = null; n.rotation.copyFrom(r); } n.scaling.copyFrom(s); } const q = S.cam; c.position.copyFrom(q ? q.p : C.p); c.upVector.copyFrom(C.up); c.setTarget(q ? q.t : C.t); c.fov = q ? 0.6 : C.fov; c.minZ = q ? 0.05 : C.minZ; };
    const o1 = scene.onBeforeRenderObservable.add(put), o2 = scene.onBeforeActiveMeshesEvaluationObservable.add(put, undefined, true), dof = [];
    S.close = (on) => { for (const q of scene.postProcessRenderPipelineManager.supportedPipelines) if (on && q.depthOfFieldEnabled) { q.depthOfFieldEnabled = false; dof.push(q); } }; S.put = put;
    S.go = () => { scene.onBeforeRenderObservable.remove(o1); scene.onBeforeActiveMeshesEvaluationObservable.remove(o2); for (const q of dof) q.depthOfFieldEnabled = true; S.cam = null; put(); S.done.push(name); S.moment = null; scene.activeCamera.layerMask = 0; window.__freeze = false; }; };
  const next = () => { S.step++; S.f = 0; };
  const stick = (x, z) => { const c = scene.activeCamera, f = c.getForwardRay().direction.clone(); f.y = 0; f.normalize(); pad.axes[0] = x * -f.z + z * f.x; pad.axes[1] = -(x * f.x + z * f.z); pad.timestamp = performance.now(); };
  const toRim = () => { const h = at(B.get('Hips')), r = at(rim()), d = r.subtract(h); d.y = 0; const l = d.length() || 1; stick(d.x / l, d.z / l); };
  let best = 9, was = 9, freeAt = -1;
  // read after the frame is drawn, so what is held is what was seen
  scene.onAfterRenderObservable.add(() => { if (S.moment || S.end) return; scene.activeCamera.layerMask = 0; S.f++; S.all++; if (S.all % 60 === 0) S.beat = S.all; const b = ball(); if (!b || !M()) return;
    if (S.all > ${process.env.MAX_FRAMES ?? 2600}) { S.end = 'time'; return; }
    if (S.step === 0) { if (S.f === 1 && M().possession() !== 'mine') M().offense(); if (S.f > 90 && M().possession() === 'mine') { const s = near(), d = V.Distance(at(B.get(s + 'Hand')), at(b)); if (was < d && was < 0.24 && was < best + 0.02) { hold('dribble', s); next(); } was = d; best = Math.min(best, d); } if (S.f > 500) { S.log.push('no dribble, best ' + best); next(); } return; }
    if (S.step === 1) { if (S.f < 10) return; if (S.f === 10) { if (M().possession() !== 'mine') M().offense(); press(2, true); } const s = handOf(); if (S.f > 12 && s) S.held = (S.held || 0) + 1; if (S.held === 9) { S.held = 99; hold('gather', s); return; } if (S.f >= 40 && !S.rel) { S.rel = 1; press(2, false); }
      if (S.held >= 99 && !s) { freeAt = freeAt < 0 ? S.f : freeAt; if (S.f === freeAt + 3) { hold('release', S.hand); next(); return; } } if (S.f > 260) { press(2, false); S.log.push('no release'); next(); } return; }
    if (S.step === 2) { if (S.f < 200) return; if (S.f === 200) { M().offense(); return; } if (S.f === 230) { S.log.push('poster ' + M().poster()); } if (S.f > 230) toRim(); if (S.f === 231) press(7, true); if (S.f === 262) press(2, true); if (S.f === 268) press(2, false); if (S.f === 330) press(7, false);
      if (S.f > 262) { const r = at(rim()); for (const s of ['Left', 'Right']) { const h = at(B.get(s + 'Hand')), out = Math.hypot(h.x - r.x, h.z - r.z), d = Math.hypot(out - 0.23, h.y - r.y); if (h.y > r.y - 0.12) { if (handOf() === s && !S.cock && h.y > r.y + 0.05) { S.cock = 1; hold('dunk', s); return; } if (d < 0.18 && !handOf() && !S.rim && (S.close8 = (S.close8 || 0) + 1) >= 8) { S.rim = 1; hold('rim', s); return; } } } }
      if (S.f > 420 || (S.rim && S.cock)) { pad.axes[0] = pad.axes[1] = 0; if (!S.rim && (S.tries = (S.tries || 0) + 1) < 3) { S.f = 150; } else S.end = 'ok'; } return; } });
})()`;
/** angle round the hand (0 = from where the played camera is), distance, height, which bone */
const CLOSE: Record<string, [string, number, number, number]> = { hand: ['Hand', 25, 0.62, 0.12], back: ['Hand', 155, 0.62, 0.1], arm: ['ForeArm', 60, 0.95, 0.1], body: ['Shoulder', 30, 1.7, 0.1] };
const CAM = (k: string): string => `(() => { const S = window.__S, V = S.V, q = ${JSON.stringify(CLOSE[k])}, n = S.B.get(S.hand + q[0]); S.cam = null; S.put(); n.computeWorldMatrix(true); const t = n.getAbsolutePosition().clone(), c = S.scene.activeCamera.position.subtract(t); c.y = 0; c.normalize(); const a = q[1] * Math.PI / 180; S.close(true);
  S.cam = { t, p: new V(t.x + (c.x * Math.cos(a) - c.z * Math.sin(a)) * q[2], Math.max(0.1, t.y + q[3]), t.z + (c.x * Math.sin(a) + c.z * Math.cos(a)) * q[2]) }; return JSON.stringify({ t: t.asArray(), p: S.cam.p.asArray() }); })()`;
const settle = async (p: Page, n: number): Promise<void> => { const f = (): Promise<number> => p.evaluate(() => (window as any).__S.scene.getFrameId()); const f0 = await f(); while ((await f()) < f0 + n) await p.waitForTimeout(80); };
async function grab(p: Page): Promise<Buffer> {
  await settle(p, 4);
  const url = await p.evaluate(`(() => { const s = window.__S.scene, e = s.getEngine(), c = e.getRenderingCanvas(), hw = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw);
    for (let i = 0; i < 4; i++) { e.beginFrame(); s.render(); e.endFrame(); } const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); const u = k.toDataURL('image/png'); e.setHardwareScalingLevel(hw); return u; })()`) as string;
  return Buffer.from(url.split(',')[1], 'base64');
}
// the skin of each hand against the ball, as drawn: how deep the deepest point is, how many points touch (mm)
const DEEP = `(() => { const S = window.__S, b = S.scene.meshes.find((m) => m.metadata && m.metadata.felPalmMirrorLeft), V = S.V; if (!b) return null; S.put(); for (const n of S.B.values()) n.computeWorldMatrix(true); S.me.body.skeleton.prepare(true); b.computeWorldMatrix(true); const c = b.getAbsolutePosition(), r = 0.12, o = { hand: S.hand, clip: '' , meshes: [] }; for (const s of ['Left', 'Right']) o[s] = { deepMm: -9000, touching: 0, points: 0 };
  for (const m of S.me.body.root.getChildMeshes()) { if (!m.skeleton || !m.isEnabled() || /under/i.test(m.name) || !m.getTotalVertices()) continue; const J = m.getVerticesData('matricesIndices'), w = m.getVerticesData('matricesWeights'); if (!J || !w) continue; const P = m.getPositionData(true, true), W = m.getWorldMatrix(), nm = m.skeleton.bones.map((x) => x.name.replace(/_c\\d+$/, '')), v = new V(0, 0, 0); let hit = 0;
    for (const s of ['Left', 'Right']) { const q = o[s]; for (let i = 0; i < P.length / 3; i++) { let k = 0, all = 0; for (let j = 0; j < 4; j++) { const a = w[i * 4 + j]; all += a; if ((nm[J[i * 4 + j]] || '').startsWith(s + 'Hand')) k += a; } if (k < all * 0.5 || !all) continue; hit++; q.points++; v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); V.TransformCoordinatesToRef(v, W, v); const d = (r - V.Distance(v, c)) * 1000; if (d > q.deepMm) q.deepMm = +d.toFixed(1); if (Math.abs(d) < 4) q.touching++; } } if (hit) o.meshes.push(m.name + ':' + hit); }
  return o; })()`;
const v = VIEW[PROFILE], t0 = Date.now(), say = (m: string): void => console.log(`[${PROFILE} ${SIDES} ${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const info: Record<string, unknown> = {};
for (const side of SIDES) {
  const ctx = await b.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr, isMobile: v.mobile, hasTouch: v.mobile }); await ctx.addInitScript({ content: INIT }); const p = await ctx.newPage(); p.setDefaultTimeout(400000);
  p.on('pageerror', (e) => say(`${side} pageerror ${e.message.slice(0, 300)}`)); p.on('console', (m) => { if (/FEL-CHAR\]|FEL-RIG|1V1-CONTACT|Unable/i.test(m.text())) say(`${side} ${m.text().slice(0, 200)}`); });
  const got: string[] = []; p.on('request', (r) => { if (/hero-one|cast-one/.test(r.url())) got.push(r.url().split('/').pop()!); });
  try {
    await p.goto(`${PAGE}?mode=onevone&dummy=1&perf=off&feel=${encodeURIComponent(JSON.stringify({ [`art.${WHO}`]: 1, 'anim.rigExtras': Number(side) }))}`, { waitUntil: 'domcontentloaded' });
    for (let n = 0, held = 0; n < 500 && held < 3; n++) { const ph = await p.evaluate(() => (window as any).__phase) as string; if (ph === 'error') break; if (ph === 'playing') { held++; await p.waitForTimeout(300); continue; } held = 0; await p.waitForTimeout(500); }
    if (await p.evaluate(() => (window as any).__phase) !== 'playing') { say(`${side} never played`); continue; }
    await p.evaluate(PLAY); const out: Record<string, unknown> = {}; info[side] = out; say(`${side} files ${got} joints ${await p.evaluate('window.__S.me.body.skeleton.bones.length')}`);
    for (;;) {
      await p.waitForFunction(() => { const S = (window as any).__S; return S.moment || S.end; }, null, { polling: 100 }); say(`${side} frame ${await p.evaluate('window.__S.all')} step ${await p.evaluate('window.__S.step + " " + window.__S.f + " " + window.__S.scene.metadata.onevone.possession()')}`); const m = await p.evaluate(() => (window as any).__S.moment) as string | null; if (!m) break;
      out[m] = await p.evaluate(DEEP); say(`${side} ${m} ${JSON.stringify(out[m])}`);
      await sharp(await grab(p)).jpeg({ quality: 93 }).toFile(`${OUT}/${PROFILE}-${m}-play-${side}.jpg`);
      for (const k of (process.env.CLOSE ?? 'hand,back,arm').split(',')) { await p.evaluate(CAM(k)); await sharp(await grab(p)).jpeg({ quality: 93 }).toFile(`${OUT}/${PROFILE}-${m}-${k}-${side}.jpg`); }
      await p.evaluate('window.__S.go()');
    }
    out.log = await p.evaluate('window.__S.log'); out.end = await p.evaluate('window.__S.end'); say(`${side} ${JSON.stringify(out.log)} ${out.end}`);
  } catch (e) { say(`${side} FAILED ${(e as Error).message.slice(0, 400)}`); } finally { await ctx.close().catch(() => undefined); }
}
fs.writeFileSync(`${OUT}/${PROFILE}-${SIDES.join('')}.json`, JSON.stringify(info, null, 1)); await b.close(); process.exit(0);
