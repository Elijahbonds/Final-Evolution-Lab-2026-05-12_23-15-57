// hero-one's pictures: the REAL 1v1 (the static zone page of scripts/probes/models-q/build-site.mjs), loaded once with today's player and
// once with the finished one (art.heroOne 1), the same seed and clock. At game second SHOT_AT the clock stops; the first load's bones,
// ball and camera are put on the second, so both sides draw the same pose from the same camera. Then the same for a few clips, sampled
// off the player's own animator. It also reads the torn-skin measure (app/dev/model's M.stretch, RETIRED_ATHLETES') over STRETCH_CLIPS.
// A close-up is drawn without the game's depth of field on either side (it stays focused where the play camera looked); 'play' is as played.
// SIDES=hero with TODAY=<an earlier run's folder> pairs against that run's pictures, posed from its pose file.
//   PAGE=http://127.0.0.1:3989/zone.html PROFILE=desktop|portrait SIDES=today,hero OUT=<dir> npx tsx scripts/probes/hero-one/shots.mts
import { chromium, type Page } from 'playwright-core';
import fs from 'node:fs';
import sharp from 'sharp';
import { chromiumExe } from '../_chromium.mts';
const PAGE = process.env.PAGE ?? 'http://127.0.0.1:3989/zone.html', OUT = process.env.OUT ?? '/tmp/hero-one-shots', PROFILE = process.env.PROFILE ?? 'portrait';
const SIDES = (process.env.SIDES ?? 'today,hero').split(','), SHOT_AT = Number(process.env.SHOT_AT ?? 3), ONLY = (process.env.ONLY ?? '').split(',').filter(Boolean), IDLE = 3000;
const PLAY_RASTER = Number(process.env.PLAY_RASTER ?? (PROFILE === 'desktop' ? 3 : 4));
const VIEW: Record<string, { width: number; height: number; dpr: number; mobile: boolean }> = { desktop: { width: 1280, height: 800, dpr: 1, mobile: false }, portrait: { width: 390, height: 844, dpr: 3, mobile: true }, landscape: { width: 844, height: 390, dpr: 3, mobile: true } };
/** name, pose ('live' = as the game stood; else clip@share of its length), the bone looked at, its lift, distance, angle round the body (deg, 0 = from in front), camera lift */
type Shot = [string, string, string, number, number, number, number];
const SHOTS: Shot[] = [
  ['play', 'live', '', 0, 0, 0, 0],
  ['face', 'bball_idle_stand@0.2', 'Head', 0.085, 0.62, 28, 0.0],
  ['front', 'bball_idle_stand@0.2', 'Head', 0.085, 0.66, 0, 0.0],
  ['waist', 'bball_idle_stand@0.2', 'Spine2', 0.04, 1.75, 25, 0.05],
  ['full', 'bball_idle_stand@0.2', 'Hips', -0.02, 3.3, 25, 0.1],
  ['behind', 'bball_idle_stand@0.2', 'Spine1', 0.0, 2.6, 200, 0.15],
  ['shoes', 'bball_idle_stand@0.2', 'LeftFoot', 0.05, 1.1, 50, 0.3],
  ['arms', 'jumpshot@0.45', 'Spine2', 0.12, 2.1, 30, 0.0],
  ['dunk', 'dunk_finish_tomahawk@0.45', 'Hips', 0.15, 3.4, 40, -0.3],
  ['layup', 'bball_finger_roll@0.5', 'Hips', 0.15, 3.2, -35, -0.1],
  ['crouch', 'dunk_land_crouch@0.5', 'Hips', -0.1, 2.9, 30, 0.1],
  ['stance', 'bball_mc_defend_stance@0.5', 'Hips', -0.1, 2.9, -30, 0.1],
  ['run', 'run@0.3', 'Hips', 0.0, 3.2, 60, 0.05],
];
const STRETCH_CLIPS = (process.env.STRETCH_CLIPS ?? 'idle_stand,run,dunk_finish_tomahawk,jumpshot,bball_finger_roll,bball_crossover_left,bball_mc_defend_stance,dunk_land_crouch,bball_idle_stand').split(',');
fs.mkdirSync(OUT, { recursive: true });
const INIT = `(() => {
  const rn = performance.now.bind(performance); let vt = rn(), lastTs = -1, lr = rn(); const raf = window.requestAnimationFrame.bind(window);
  window.__freeze = false; window.__name = (f) => f;
  performance.now = () => { const r = rn(); if (!window.__freeze && window.__phase !== 'playing' && r - lr > ${IDLE}) { vt += r - lr; lr = r; } return vt; };
  window.requestAnimationFrame = (cb) => raf((ts) => { if (ts !== lastTs) { lastTs = ts; if (!window.__freeze) vt += 1000 / 60; lr = rn(); } cb(vt); });
  let t = 7 >>> 0; Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  const D = 1.7e12; Date.now = () => D; const st = window.setTimeout.bind(window); window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a);
})()`;
const PLAY = `(() => { const dev = window.__FEL_DEV__, e = dev.scene.getEngine(); window.__hw = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw * ${PLAY_RASTER}); window.__t0 = performance.now();
  e.onEndFrameObservable.add(() => { if ((performance.now() - window.__t0) / 1000 >= ${SHOT_AT}) window.__freeze = true; }); })()`;
const RIG = (P: string | null): string => `(() => {
  const scene = window.__FEL_DEV__.scene, cam = scene.activeCamera, V = cam.position.constructor, bodies = window.__LODAB.recs.filter((r) => !r.body.root.isDisposed());
  const role = (r) => r.body.__fel.role, me = bodies.find((r) => role(r) === 'player');
  const arr = (n) => { const q = n.rotationQuaternion; return [n.position.asArray(), q ? [q.x, q.y, q.z, q.w] : null, n.rotation.asArray(), n.scaling.asArray()]; };
  const bones = (r) => { const m = new Map(); for (const x of r.body.skeleton.bones) { const t = x.getTransformNode(); if (t) m.set(x.name, t); } return m; };
  let Q = null; for (const r of bodies) for (const n of bones(r).values()) if (n.rotationQuaternion && !Q) Q = n.rotationQuaternion;
  const put = (n, l) => { n.position.fromArray(l[0]); if (l[1]) { if (!n.rotationQuaternion) n.rotationQuaternion = Q.clone(); n.rotationQuaternion.set(l[1][0], l[1][1], l[1][2], l[1][3]); } else { n.rotationQuaternion = null; n.rotation.fromArray(l[2]); } n.scaling.fromArray(l[3]); };
  const chain = (r) => { const o = []; for (let n = r; n; n = n.parent) o.push(n); return o; };
  const balls = () => scene.meshes.filter((m) => /ball/i.test(m.name) && !m.skeleton && !m.isDisposed());
  let P = ${P ?? 'null'};
  if (!P) {
    P = { bodies: bodies.map((r) => ({ role: role(r), on: r.body.root.isEnabled(), chain: chain(r.body.root).map(arr), bones: [...bones(r)].map(([k, n]) => [k, arr(n)]) })), balls: balls().map((m) => [m.name, arr(m)]), clips: {},
      cam: { p: cam.position.asArray(), t: cam.getTarget().asArray(), up: cam.upVector.asArray(), fov: cam.fov, minZ: cam.minZ } };
    // each clip's pose, read off the player's own groups (the animation's value at that frame, on top of the live pose)
    const live = P.bodies.find((q) => q.role === 'player').bones, bm = bones(me);
    for (const key of ${JSON.stringify([...new Set(SHOTS.map((s) => s[1]).filter((k) => k !== 'live'))])}) { const [clip, f] = key.split('@'); if (!me.body.animator.clipNames.has(clip)) { P.clips[key] = null; continue; }
      me.body.animator.play(clip, { loop: true }); const g = me.body.animator.currentGroup; const at = g.from + (g.to - g.from) * Number(f); for (const [k, l] of live) put(bm.get(k), l);
      for (const ta of g.targetedAnimations) { const v = ta.animation.evaluate(at), p = ta.animation.targetProperty, n = ta.target; if (p === 'rotationQuaternion' && n.rotationQuaternion) n.rotationQuaternion.copyFrom(v); else if ((p === 'position') && n.position && v.asArray) n.position.copyFrom(v); }
      P.clips[key] = [...bm].map(([k, n]) => [k, arr(n)]); }
  }
  const left = bodies.slice(), match = P.bodies.map((q) => { const i = left.findIndex((r) => role(r) === q.role); return i < 0 ? null : left.splice(i, 1)[0]; });
  const R = window.__RIG = { P, scene, V, me, bones, cam: null, clip: null };
  const apply = () => {
    P.bodies.forEach((q, k) => { const r = match[k]; if (!r) return; if (r.body.root.isEnabled(false) !== q.on) r.body.root.setEnabled(q.on); const c = chain(r.body.root), b = bones(r); q.chain.forEach((l, i) => { if (c[i]) put(c[i], l); });
      for (const [n, l] of (q.role === 'player' && R.clip) || q.bones) { const t = b.get(n); if (t) put(t, l); } });
    for (const m of balls()) { const l = P.balls.find((x) => x[0] === m.name); if (l) put(m, l[1]); if (R.clip) m.position.y = -50; }
    const c = scene.activeCamera, q = R.cam, C = P.cam; c.position.copyFrom(q ? q.p : V.FromArray(C.p)); c.upVector.fromArray(C.up); c.setTarget(q ? q.t : V.FromArray(C.t)); c.fov = q ? 0.62 : C.fov; c.minZ = q ? 0.05 : C.minZ;
  };
  // a frozen frame can fall in a blink: the lids of every body are held open, both sides alike
  const lids = scene.meshes.flatMap((m) => { const g = m.morphTargetManager; return g ? Array.from({ length: g.numTargets }, (_, i) => g.getTarget(i)).filter((t) => /blink/i.test(t.name)) : []; });
  scene.onBeforeRenderObservable.add(() => { for (const t of lids) if (t.influence) t.influence = 0; });
  R.apply = apply; scene.onBeforeRenderObservable.add(apply); scene.onBeforeActiveMeshesEvaluationObservable.add(apply, undefined, true);
  const st = (m) => m.isVisible && m.isEnabled(false) && !m.name.startsWith('__');
  return { P: ${P ? 'null' : 'JSON.stringify(P)'}, bodies: match.map((r) => r && r.body.__fel), noClip: Object.keys(P.clips).filter((k) => !P.clips[k]), tris: match.map((r) => r ? r.body.root.getChildMeshes(false).filter(st).reduce((a, m) => a + m.getTotalIndices() / 3, 0) : 0),
    parts: me.body.root.getChildMeshes(false).filter(st).map((m) => m.name + ':' + (m.material && m.material.name) + ':' + m.getTotalIndices() / 3) };
})()`;
const CAMERA = (s: Shot): string => `(() => { const R = window.__RIG, V = R.V; R.clip = ${JSON.stringify(s[1])} === 'live' ? null : R.P.clips[${JSON.stringify(s[1])}]; if (${JSON.stringify(s[1])} !== 'live' && !R.clip) return 'no clip';
  if (!${JSON.stringify(s[2])}) { R.cam = null; return 'ok'; } for (const q of R.scene.postProcessRenderPipelineManager.supportedPipelines) if (q.depthOfFieldEnabled) q.depthOfFieldEnabled = false; R.apply(); const b = R.bones(R.me), at = (n) => { const t = b.get(n); t.computeWorldMatrix(true); return t.getAbsolutePosition().clone(); };
  const L = at('LeftUpLeg'), Q = at('RightUpLeg'), h = at(${JSON.stringify(s[2])}); let fx = Q.z - L.z, fz = L.x - Q.x; const toe = at('LeftToeBase'), ank = at('LeftFoot'); if (fx * (toe.x - ank.x) + fz * (toe.z - ank.z) < 0) { fx = -fx; fz = -fz; } const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
  const a = ${s[5]} * Math.PI / 180, rx = fx * Math.cos(a) - fz * Math.sin(a), rz = fx * Math.sin(a) + fz * Math.cos(a), t = new V(h.x, h.y + ${s[3]}, h.z); R.cam = { t, p: new V(t.x + rx * ${s[4]}, Math.max(0.12, t.y + ${s[6]}), t.z + rz * ${s[4]}) }; return 'ok'; })()`;
const settle = async (p: Page, n: number): Promise<void> => { const f0 = await p.evaluate(() => (window as any).__RIG.scene.getFrameId()) as number; while ((await p.evaluate(() => (window as any).__RIG.scene.getFrameId()) as number) < f0 + n) await p.waitForTimeout(100); };
async function grab(p: Page): Promise<Buffer> {
  await settle(p, 5);
  const url = await p.evaluate(`(() => { const R = window.__RIG, e = R.scene.getEngine(), c = e.getRenderingCanvas(), hw = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw);
    for (let i = 0; i < 4; i++) { e.beginFrame(); R.scene.render(); e.endFrame(); } const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); const u = k.toDataURL('image/png'); e.setHardwareScalingLevel(hw); return u; })()`) as string;
  return Buffer.from(url.split(',')[1], 'base64');
}
// app/dev/model/loader.tsx's stretch(), on the player's own parts, over each clip at six moments
const STRETCH = `(() => { const R = window.__RIG, me = R.me, bm = R.bones(me), live = R.P.bodies.find((q) => q.role === 'player').bones; const out = {}; const put = (n, l) => { n.position.fromArray(l[0]); if (l[1] && n.rotationQuaternion) n.rotationQuaternion.set(l[1][0], l[1][1], l[1][2], l[1][3]); };
  const meshes = me.body.meshes.filter((m) => m.skeleton && m.getTotalVertices() > 0 && m.isVisible && m.isEnabled(false));
  const meas = (m) => { const rest = m.getVerticesData('position'), posed = m.getPositionData(true, true), idx = m.getIndices(); if (!rest || !posed || !idx) return null; const len = (a, i, j) => Math.hypot(a[i * 3] - a[j * 3], a[i * 3 + 1] - a[j * 3 + 1], a[i * 3 + 2] - a[j * 3 + 2]);
    const rs = []; for (let t = 0; t < idx.length; t += 9) { const r0 = len(rest, idx[t], idx[t + 1]); if (r0 > 1e-3) rs.push(len(posed, idx[t], idx[t + 1]) / r0); } rs.sort((x, y) => x - y); const k = rs[rs.length >> 1] || 1; let nan = 0, mg = 0, o8 = 0, o20 = 0; for (let v = 0; v < posed.length; v++) if (!Number.isFinite(posed[v])) nan++;
    for (let t = 0; t < idx.length; t += 3) for (const [a, b] of [[idx[t], idx[t + 1]], [idx[t + 1], idx[t + 2]], [idx[t + 2], idx[t]]]) { const g = len(posed, a, b) - k * len(rest, a, b); if (!Number.isFinite(g)) continue; if (g > mg) mg = g; if (g > .08) o8++; if (g > .2) o20++; } return { mg, o8, o20, nan }; };
  for (const clip of ${JSON.stringify(STRETCH_CLIPS)}) { if (!me.body.animator.clipNames.has(clip)) { out[clip] = 'no clip'; continue; } me.body.animator.play(clip, { loop: true }); const g = me.body.animator.currentGroup; let w = { cm: 0, over8: 0, over20: 0, nan: 0, part: '' };
    for (let i = 0; i < 6; i++) { const at = g.from + (g.to - g.from) * i / 5; for (const [k, l] of live) put(bm.get(k), l); for (const ta of g.targetedAnimations) { const v = ta.animation.evaluate(at); if (ta.animation.targetProperty === 'rotationQuaternion' && ta.target.rotationQuaternion) ta.target.rotationQuaternion.copyFrom(v); }
      for (const n of bm.values()) n.computeWorldMatrix(true); me.body.skeleton.prepare(true); for (const m of meshes) { const s = meas(m); if (!s) continue; if (s.mg * 100 > w.cm) { w.cm = +(s.mg * 100).toFixed(1); w.part = m.name; } w.over8 = Math.max(w.over8, s.o8); w.over20 = Math.max(w.over20, s.o20); w.nan += s.nan; } }
    out[clip] = w; } return out; })()`;
// DUMP=1: the player's drawn parts, posed in world space for each clip of SHOTS, for scripts/avatar/hero-one/check.py (what the game draws, hidden skin left out)
const DUMP = `(async () => { const R = window.__RIG, sc = R.scene, b64 = (a) => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(t); };
  const ms = R.me.body.root.getChildMeshes(false).filter((m) => m.isVisible && m.isEnabled() && m.visibility > 0 && m.getTotalVertices() > 0 && m.getTotalIndices() > 0), out = { parts: [], poses: {} };
  for (const m of ms) { const all = m.getIndices(), idx = []; for (const q of m.subMeshes) for (let i = q.indexStart; i < q.indexStart + q.indexCount; i++) idx.push(all[i]); const uv = m.getVerticesData('uv'), mat = m.material, e = { name: m.name, mat: mat && mat.name, normalMap: !!(mat && mat.bumpTexture), cull: !!(mat && mat.backFaceCulling), idx: b64(Uint32Array.from(idx)), uv: uv ? b64(Float32Array.from(uv)) : null };
    if (/^eyes/.test(e.mat || '') && mat.albedoTexture) try { const t = mat.albedoTexture, z = t.getSize(), px = await t.readPixels(); if (px) { e.size = [z.width, z.height]; e.px = b64(new Uint8Array(px.buffer, px.byteOffset, z.width * z.height * 4)); } } catch (x) { e.pxErr = String(x); }
    out.parts.push(e); }
  for (const [k, c] of Object.entries(R.P.clips)) { if (!c) continue; R.clip = c; R.apply(); for (const n of R.bones(R.me).values()) n.computeWorldMatrix(true); for (const m of ms) { m.computeWorldMatrix(true); if (m.skeleton) m.skeleton.prepare(true); }
    out.poses[k] = ms.map((m) => { const p = Float32Array.from(m.getPositionData(true, true)), w = m.getWorldMatrix(), v = new R.V(0, 0, 0), o = new R.V(0, 0, 0); for (let i = 0; i < p.length; i += 3) { v.set(p[i], p[i + 1], p[i + 2]); R.V.TransformCoordinatesToRef(v, w, o); p[i] = o.x; p[i + 1] = o.y; p[i + 2] = o.z; } return b64(p); }); }
  return JSON.stringify(out); })()`;
// DIAG=<shot>: why is a part not in the picture? Each part's state in that shot as built, then the same shot after one change at a time.
const PARTS = `(() => { const R = window.__RIG, sc = R.scene, act = sc.getActiveMeshes(), on = new Set(); for (let i = 0; i < act.length; i++) on.add(act.data[i]); const pl = sc.frustumPlanes;
  return R.me.body.root.getChildMeshes(false).filter((m) => m.getTotalVertices() > 0).map((m) => { const B = m.getBoundingInfo(), b = B.boundingBox, s = B.boundingSphere, f = (q) => q.asArray().map((x) => +x.toFixed(3)); let ready = null; try { ready = m.isReady(true); } catch (e) { ready = String(e); }
    return { name: m.name, mat: m.material && m.material.name, vis: m.isVisible, alpha: m.visibility, enabled: m.isEnabled(), active: on.has(m), inFrustum: m.isInFrustum(pl), sphereIn: s.isInFrustum(pl), boxIn: b.isInFrustum(pl), strategy: m.cullingStrategy, always: m.alwaysSelectAsActiveMesh, ready, min: f(b.minimum), max: f(b.maximum), wmin: f(b.minimumWorld), wmax: f(b.maximumWorld) }; }); })()`;
const TRY: [string, string][] = [
  ['asbuilt', '0'],
  ['wait', '0'],   // the control: more frames and nothing else
  ['onebox', `(() => { const ms = window.__RIG.me.body.meshes.filter((m) => m.skeleton && m.getTotalVertices() > 0), V = window.__RIG.V, lo = new V(1e9, 1e9, 1e9), hi = new V(-1e9, -1e9, -1e9); window.__old = ms.map((m) => { const b = m.getBoundingInfo().boundingBox; lo.minimizeInPlace(b.minimum); hi.maximizeInPlace(b.maximum); return [m, b.minimum.clone(), b.maximum.clone()]; }); for (const m of ms) m.getBoundingInfo().reConstruct(lo, hi, m.getWorldMatrix()); })()`],
  ['undo', `(() => { for (const [m, a, b] of window.__old) m.getBoundingInfo().reConstruct(a, b, m.getWorldMatrix()); })()`],   // must lose the head again, or the box was not the cause
  ['always', `(() => { for (const m of window.__RIG.me.body.meshes) m.alwaysSelectAsActiveMesh = true; })()`],
];
// LOOK=<shot,shot>: what the venue's light does to this body's materials. The shot as built, then one change at a time, then all; each back before the next.
const mix = (env: number, dir: number, thr: number, liftSkin: number, liftCloth: number): string => `M.environmentIntensity = ${env}; M.directIntensity = ${dir}; if (skin) M.subSurface.translucencyIntensity = ${thr}; if (M.albedoTexture) { M.emissiveTexture = M.albedoTexture; const k = skin ? ${liftSkin} : ${liftCloth}; M.emissiveColor.set(k, k, k); } ink();`;
const LOOKS: Record<string, string> = { base: '', a: mix(0.75, 1.25, 0.12, 0.10, 0.10), b: mix(1.05, 1.15, 0.12, 0.08, 0.08), c: mix(0.6, 1.55, 0.12, 0.12, 0.10) };
const LOOK_ON = (js: string): string => `(() => { const R = window.__RIG, sc = R.scene, ms = R.me.body.meshes.filter((m) => m.material && m.getTotalVertices() > 0), pm = sc.postProcessRenderPipelineManager, undo = [], seen = new Set();
  const ssao = (on) => { for (const q of pm.supportedPipelines) if (/ssao/i.test(q._name || q.name || '') && 'totalStrength' in q) { const t = q.totalStrength; undo.push(() => { q.totalStrength = t; }); if (!on) q.totalStrength = 0; } };
  const ink = () => { for (const m of ms) { const o = m.renderOutline; undo.push(() => { m.renderOutline = o; }); m.renderOutline = false; } };
  for (const m of ms) { const M = m.material; if (seen.has(M)) continue; seen.add(M); const skin = /^skin/.test(M.name), k = { t: M.subSurface.isTranslucencyEnabled, i: M.subSurface.translucencyIntensity, a: M.ambientTextureStrength, e: M.environmentIntensity, d: M.directIntensity, l: M.albedoColor.clone(), x: M.emissiveTexture, c: M.emissiveColor.clone() };
    undo.push(() => { M.subSurface.isTranslucencyEnabled = k.t; M.subSurface.translucencyIntensity = k.i; M.ambientTextureStrength = k.a; M.environmentIntensity = k.e; M.directIntensity = k.d; M.albedoColor.copyFrom(k.l); M.emissiveTexture = k.x; M.emissiveColor.copyFrom(k.c); }); ${js} }
  window.__undo = () => { for (const f of undo.reverse()) f(); };
  return { lights: sc.lights.map((l) => [l.name, l.isEnabled(), +l.intensity.toFixed(3), l.diffuse && l.diffuse.toHexString()]), env: [sc.environmentIntensity, !!sc.environmentTexture], ip: [sc.imageProcessingConfiguration.exposure, sc.imageProcessingConfiguration.contrast], pipes: pm.supportedPipelines.map((q) => q._name || q.name),
    mats: [...seen].map((M) => ({ n: M.name, env: M.environmentIntensity, dir: M.directIntensity, ao: M.ambientTextureStrength, aoTex: !!M.ambientTexture, aoLights: M.ambientTextureImpactOnAnalyticalLights, through: M.subSurface.isTranslucencyEnabled && M.subSurface.translucencyIntensity, alb: M.albedoColor.toHexString(), em: M.emissiveColor.asArray().map((x) => +x.toFixed(3)), rough: M.roughness, bump: M.bumpTexture && M.bumpTexture.level, spec: M.metallicF0Factor })) }; })()`;
// LIGHT=1: the same body and pose under (a) this venue's light, (b) the FEL Look the Dunk has (a side named 'hero~fel' lets 1v1 into that list,
// in this page only) and (c) a plain white light from the front. LIGHT=why: from (a) to (c) one change at a time. LIGHT_ON=<profile>: that one only.
// A side named 'hero~s0.6' loads the page with look.bodyFormLight 0.6 (the body fill rewrites its light every frame: it cannot be tried from outside).
const FEL = `(() => { const has = Set.prototype.has; Set.prototype.has = function (x) { return has.call(this, x) || (x === 'onevone' && this.size === 4 && has.call(this, 'karate-vs') && has.call(this, 'skateboard') && has.call(this, 'dunkduel')); }; })()`;
const SUN_ON = `(() => { const R = window.__RIG, b = R.bones(R.me), at = (n) => b.get(n).getAbsolutePosition(), L = at('LeftUpLeg'), Q = at('RightUpLeg'); let fx = Q.z - L.z, fz = L.x - Q.x; const toe = at('LeftToeBase'), ank = at('LeftFoot'); if (fx * (toe.x - ank.x) + fz * (toe.z - ank.z) < 0) { fx = -fx; fz = -fz; }
  const l = Math.hypot(fx, fz), d = R.scene.getLightByName('fel_sun').direction.clone().normalize(); return { sunOnChest: +(-(d.x * fx + d.z * fz) / l).toFixed(3), sunHeightDeg: +(Math.asin(-d.y) * 180 / Math.PI).toFixed(1) }; })()`;
const once = (js: string): string => `if (!window.__once) { window.__once = 1; undo.push(() => { window.__once = 0; }); const ip = sc.imageProcessingConfiguration, L = (n) => sc.getLightByName(n), keep = (o, k) => { const v = o[k] && o[k].clone ? o[k].clone() : o[k]; undo.push(() => { o[k] = v; }); }; const f = R.cam.t.subtract(R.cam.p).normalize(), rt = R.V.Cross(new R.V(0, 1, 0), f).normalize(); for (const l of sc.lights) for (const k of ['intensity', 'diffuse', 'groundColor', 'direction']) if (k in l) keep(l, k); for (const k of ['exposure', 'contrast', 'colorCurvesEnabled', 'vignetteEnabled']) keep(ip, k); ${js} }`;
const FRONT = `L('fel_sun').direction = f.scale(0.75).add(rt.scale(0.6)).add(new R.V(0, -0.75, 0)).normalize();`, WHITES = `for (const l of sc.lights) if (l.name !== 'fel_hemi') { l.diffuse = l.diffuse.clone().set(1, 1, 1); }`, FLAT = `ip.exposure = 1; ip.contrast = 1; ip.colorCurvesEnabled = false; ip.vignetteEnabled = false;`;
const MORE = `const bh = L('fel_body_hemi'); bh.intensity = 1.1; bh.groundColor = bh.groundColor.clone().set(0.45, 0.45, 0.45);`, NOBACK = `for (const l of sc.lights) if (!/^fel_(sun|hemi|body_hemi)$/.test(l.name)) l.intensity = 0;`;
// a fill from the camera's side on the bodies alone; the sun brought round to his chest at its own height (him turned to face it); the body's share of the sky
const FILL = (k: number): string => `{ const n = new (L('fel_sun').constructor)('t_fill', f.scale(1).add(new R.V(0, -0.35, 0)).normalize(), sc); n.intensity = ${k}; n.diffuse.set(1, 0.85, 0.72); n.specular.scaleToRef(0.3, n.specular); n.includedOnlyMeshes = R.me.body.meshes.slice(); undo.push(() => n.dispose()); }`;
const FACING = `{ const b = R.bones(R.me), at = (n) => b.get(n).getAbsolutePosition(), P = at('LeftUpLeg'), Q = at('RightUpLeg'); let fx = Q.z - P.z, fz = P.x - Q.x; const toe = at('LeftToeBase'), ank = at('LeftFoot'); if (fx * (toe.x - ank.x) + fz * (toe.z - ank.z) < 0) { fx = -fx; fz = -fz; } const l = Math.hypot(fx, fz), d = L('fel_sun').direction, h = Math.hypot(d.x, d.z); L('fel_sun').direction = new R.V(-fx / l * h, d.y, -fz / l * h); }`;
const CURVES = `ip.exposure = 1; ip.contrast = 1; ip.colorCurvesEnabled = false;`, CORNERS = `ip.vignetteEnabled = false;`;
const LIGHTS = (side: string): Record<string, string> => side.endsWith('~fel') ? { b: '' } : side.includes('~s') ? { [`share${side.split('~s')[1]}`]: '', [`share${side.split('~s')[1]}+fill0.6`]: once(FILL(0.6)) } : process.env.LIGHT === 'fill' ? { 'fill1.2': once(FILL(1.2)) } : process.env.LIGHT === 'why'
  ? { a: '', 'fill0.6': once(FILL(0.6)), 'fill1.2': once(FILL(1.2)), 'fill2': once(FILL(2)), white: once(WHITES), facing: once(FACING), grade: once(CURVES), corners: once(CORNERS),
    'fill1.2+facing': once(FILL(1.2) + FACING), 'fill1.2+white': once(FILL(1.2) + WHITES) }
  : { a: '', c: once(FRONT + WHITES + MORE + NOBACK + FLAT + "L('fel_sun').intensity = 3.2; ssao(false);") };
const v = VIEW[PROFILE], t0 = Date.now(), say = (m: string): void => console.log(`[${PROFILE} ${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let P: string | null = (() => { const f = process.env.TODAY ? `${process.env.TODAY}/pose-${PROFILE}.json` : ''; return f && fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; })(); const cams: Record<string, string> = {}, pics: Record<string, Record<string, Buffer>> = {}, info: Record<string, unknown> = {};
for (const side of SIDES) {
  const ctx = await b.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr, isMobile: v.mobile, hasTouch: v.mobile }); await ctx.addInitScript({ content: INIT + (side.endsWith('~fel') ? ';' + FEL : '') }); const p = await ctx.newPage(); p.setDefaultTimeout(400000);
  p.on('pageerror', (e) => say(`${side} pageerror ${e.message.slice(0, 300)}`)); p.on('console', (m) => { if (/FEL-CHAR\]|FEL-ART|GATE|failed|Unable/i.test(m.text())) say(`${side} ${m.text().slice(0, 260)}`); });
  const got: string[] = [], all: string[] = []; p.on('request', (r) => { if (!r.url().startsWith('blob:') && !r.url().startsWith('data:')) all.push(new URL(r.url()).pathname); if (/hero-one|cast-one/.test(r.url())) got.push(r.url().split('/').pop()!); });
  try {
    await p.goto(`${PAGE}?mode=onevone&perf=off&feel=${encodeURIComponent(JSON.stringify({ ...(side.startsWith('hero') ? { 'art.heroOne': 1 } : {}), ...(side.startsWith('cast') ? { 'art.castOne': 1 } : {}), ...(process.env.BODY_LIGHT ? { 'look.bodyFormLight': Number(process.env.BODY_LIGHT) } : {}), ...(side.includes('~s') ? { 'look.bodyFormLight': Number(side.split('~s')[1]) } : {}) }))}`, { waitUntil: 'domcontentloaded' });
    for (let n = 0, held = 0; n < 500 && held < 3; n++) { const ph = await p.evaluate(() => (window as any).__phase) as string; if (ph === 'error') break; if (ph === 'playing') { held++; await p.waitForTimeout(400); continue; } held = 0; await p.waitForTimeout(500); }
    const ph = await p.evaluate(() => (window as any).__phase); if (ph !== 'playing') { say(`${side} phase ${ph} ${await p.evaluate(() => (window as any).__err)}`); continue; }
    await p.evaluate(PLAY); await p.waitForFunction(() => (window as any).__freeze === true, null, { polling: 300 });
    const r = await p.evaluate(RIG(P)) as { P: string | null; bodies: unknown[]; tris: number[]; noClip: string[]; parts: string[] }; if (r.P) { P = r.P; fs.writeFileSync(`${OUT}/pose-${PROFILE}.json`, P); }
    say(`${side} bodies ${JSON.stringify(r.bodies)} tris ${r.tris} noClip ${r.noClip} hero-one files ${got}`); info[side] = { ...r, P: undefined, files: got }; await settle(p, 14); pics[side] = {};
    if (ONLY.length) SHOTS.sort((a, c) => ONLY.indexOf(a[0]) - ONLY.indexOf(c[0]));   // in the order asked for, so what matters most is not lost to the clock
    for (const s of SHOTS) { if ((ONLY.length && !ONLY.includes(s[0])) || (side.includes('~') && !['waist', 'face'].includes(s[0]))) continue; const ok = await p.evaluate(CAMERA(s)) as string; if (ok !== 'ok') { say(`${side} ${s[0]}: ${ok}`); continue; }
      if (cams[s[0]]) await p.evaluate(`(() => { const R = window.__RIG, c = ${cams[s[0]]}; R.cam = c ? { p: R.V.FromArray(c.p), t: R.V.FromArray(c.t) } : null; })()`); else cams[s[0]] = await p.evaluate(`(() => { const q = window.__RIG.cam; return JSON.stringify(q ? { p: q.p.asArray(), t: q.t.asArray() } : null); })()`) as string;
      pics[side][s[0]] = await grab(p); await sharp(pics[side][s[0]]).jpeg({ quality: 93 }).toFile(`${OUT}/${PROFILE}-${s[0]}-${side}.jpg`); if (process.env.DIAG === s[0]) for (const [k, js] of TRY) { await p.evaluate(js); if (k === 'wait') await settle(p, 40); const pic = await grab(p); await sharp(pic).jpeg({ quality: 93 }).toFile(`${OUT}/diag-${side}-${k}.jpg`); fs.writeFileSync(`${OUT}/diag-${side}-${k}.json`, JSON.stringify(await p.evaluate(PARTS), null, 1)); say(`${side} diag ${k}`); }
      if (process.env.LIGHT && (process.env.LIGHT_ON ?? PROFILE) === PROFILE && ['waist', 'face'].includes(s[0])) for (const [k, js] of Object.entries(LIGHTS(side))) { const st = await p.evaluate(LOOK_ON(js)); await settle(p, 6); const pic = await grab(p); await p.evaluate('window.__undo()'); await sharp(pic).png().toFile(`${OUT}/light-${PROFILE}-${side.split('~')[0]}-${s[0]}-${k}.png`); fs.writeFileSync(`${OUT}/light-${PROFILE}-${side.split('~')[0]}-${s[0]}-${k}.json`, JSON.stringify({ ...(await p.evaluate(SUN_ON) as object), ...(st as object) }, null, 1)); say(`${side} light ${s[0]} ${k}`); }
      if ((process.env.LOOK ?? '').split(',').includes(s[0])) for (const [k, js] of Object.entries(LOOKS)) { const st = await p.evaluate(LOOK_ON(js)); await settle(p, 6); const pic = await grab(p); await p.evaluate('window.__undo()'); await sharp(pic).png().toFile(`${OUT}/look-${PROFILE}-${side}-${s[0]}-${k}.png`); if (k === 'base') fs.writeFileSync(`${OUT}/look-${PROFILE}-${side}.json`, JSON.stringify(st, null, 1)); say(`${side} look ${s[0]} ${k}`); }
      if (process.env.REQ) fs.writeFileSync(`${OUT}/${PROFILE}-${s[0]}-${side}.png`, pics[side][s[0]]); say(`${side} ${s[0]}`); }
    if (process.env.REQ) fs.writeFileSync(`${OUT}/req-${side}.txt`, [...new Set(all)].sort().join('\n'));
    if (process.env.DUMP === '1' && !side.includes('~')) { fs.writeFileSync(`${OUT}/dump-${PROFILE}-${side}.json`, await p.evaluate(DUMP) as string); say(`${side} dump`); }
    if (process.env.STRETCH === '1') { const st = await p.evaluate(STRETCH); (info[side] as Record<string, unknown>).stretch = st; say(`${side} stretch ${JSON.stringify(st)}`); }
  } catch (e) { say(`${side} FAILED ${(e as Error).message.slice(0, 500)}`); } finally { await ctx.close().catch(() => undefined); }
}
if (process.env.TODAY && !SIDES.includes('today')) { pics.today = {}; for (const s of SHOTS) { const f = `${process.env.TODAY}/${PROFILE}-${s[0]}-today.jpg`; if (fs.existsSync(f)) pics.today[s[0]] = fs.readFileSync(f); } }
const PAIR = (process.env.TODAY ? [...new Set(['today', ...SIDES])] : SIDES).filter((q) => !q.includes('~'));
for (const s of SHOTS) { const have = PAIR.filter((q) => pics[q]?.[s[0]]); if (have.length < 2) continue; const tiles = await Promise.all(have.map((q) => sharp(pics[q][s[0]]).resize({ height: 900 }).toBuffer())); const m = await Promise.all(tiles.map((t) => sharp(t).metadata())); let x = 0; const at = m.map((q) => { const o = x; x += q.width! + 6; return o; });
  await sharp({ create: { width: x - 6, height: 900, channels: 3, background: '#fff' } }).composite(tiles.map((t, i) => ({ input: t, left: at[i], top: 0 }))).jpeg({ quality: 92 }).toFile(`${OUT}/${PROFILE}-${s[0]}-pair.jpg`); }
fs.writeFileSync(`${OUT}/${PROFILE}.json`, JSON.stringify(info, null, 1)); await b.close(); process.exit(0);
