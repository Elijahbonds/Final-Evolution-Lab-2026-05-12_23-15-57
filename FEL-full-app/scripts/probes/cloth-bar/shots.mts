// cloth-bar: today's clothes beside the tailor's (art.clothTailored) in the REAL 1v1, one frozen moment, the same pose, camera and light on
// both sides (the method is scripts/probes/hero-one/shots.mts's). Then clips off the player's own animator: standing from three sides,
// close on collar, arm hole and hem, a crouch, a dunk with the arm up, a sprint, a jump shot.
//   SITE_ENV=development node scripts/probes/models-q/build-site.mjs <site>; node scripts/probes/hoops-gap/serve.mjs <site> 4007 &
//   MODE=karate_vs STAND=idle_stand@0.2: another mode, and a standing clip it has
//   PAGE=http://127.0.0.1:4007/zone.html PROFILE=desktop|portrait QUERY='&body=female&tops=top_lab' OUT=<dir> [ONLY=front,collar] npx tsx scripts/probes/cloth-bar/shots.mts
import { chromium, type Page } from 'playwright-core';
import fs from 'node:fs';
import sharp from 'sharp';
import { chromiumExe } from '../_chromium.mts';
const PAGE = process.env.PAGE ?? 'http://127.0.0.1:3989/zone.html', OUT = process.env.OUT ?? '/tmp/hero-one-shots', PROFILE = process.env.PROFILE ?? 'portrait';
const SIDES = (process.env.SIDES ?? 'today,tailored').split(','), SHOT_AT = Number(process.env.SHOT_AT ?? 3), ONLY = (process.env.ONLY ?? '').split(',').filter(Boolean), IDLE = 3000;
const PLAY_RASTER = Number(process.env.PLAY_RASTER ?? (PROFILE === 'desktop' ? 3 : 4));
const VIEW: Record<string, { width: number; height: number; dpr: number; mobile: boolean }> = { desktop: { width: 1280, height: 800, dpr: 1, mobile: false }, portrait: { width: 390, height: 844, dpr: 3, mobile: true }, landscape: { width: 844, height: 390, dpr: 3, mobile: true } };
/** name, pose ('live' = as the game stood; else clip@share of its length), the bone looked at, its lift, distance, angle round the body (deg, 0 = from in front), camera lift */
type Shot = [string, string, string, number, number, number, number];
const SHOTS: Shot[] = [
  ['play', 'live', '', 0, 0, 0, 0],
  ['front', process.env.STAND ?? 'bball_idle_stand@0.2', 'Spine1', -0.02, 2.0, 0, 0.05],
  ['side', process.env.STAND ?? 'bball_idle_stand@0.2', 'Spine1', -0.02, 2.0, 80, 0.05],
  ['back', process.env.STAND ?? 'bball_idle_stand@0.2', 'Spine1', -0.02, 2.0, 190, 0.1],
  ['collar', process.env.STAND ?? 'bball_idle_stand@0.2', 'Spine2', 0.13, 0.7, 25, 0.12],
  ['armhole', process.env.STAND ?? 'bball_idle_stand@0.2', 'LeftArm', -0.06, 0.75, 75, 0.05],
  ['hem', process.env.STAND ?? 'bball_idle_stand@0.2', 'Hips', -0.02, 0.8, 30, 0.05],
  ['crouch', 'dunk_land_crouch@0.5', 'Hips', 0.05, 2.6, 30, 0.1],
  ['up', 'dunk_finish_tomahawk@0.45', 'Spine', 0.1, 2.6, 30, -0.1],
  ['run', 'run@0.3', 'Hips', 0.05, 2.6, 55, 0.05],
  ['shot', 'jumpshot@0.45', 'Spine', 0.05, 2.4, -30, 0.0],
  ['both', process.env.BOTH ?? 'block@0.5', 'Spine2', 0.05, 1.7, 0, 0.0],
  ['bothside', process.env.BOTH ?? 'block@0.5', 'Spine2', 0.05, 1.7, 100, 0.0],
  ['bothback', process.env.BOTH ?? 'block@0.5', 'Spine2', 0.05, 1.7, 200, 0.0],
];
// POSES='clip@share,…': instead of the list above, each of these from the front and the back at chest height, named p0f, p0b, p1f … (ONLY then says nothing)
if (process.env.POSES) SHOTS.splice(0, SHOTS.length, ...process.env.POSES.split(',').flatMap((k, i): Shot[] => [[`p${i}f`, k, 'Spine2', -0.05, 1.7, 0, 0.1], [`p${i}b`, k, 'Spine2', -0.05, 1.7, 180, 0.15]]));
/** ROLE=opponent RIVAL=colt: look at the opponent instead of the player, and make every rival that one (its own file and its own carried clothes). */
const ROLE = process.env.ROLE ?? 'player', RIVAL = process.env.RIVAL ?? '';
const FEEL = JSON.parse(process.env.FEEL ?? '{}') as Record<string, number>;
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
  e.onEndFrameObservable.add(() => { const L = window.__LODAB, bm = (r) => r.body.root.getChildMeshes(false).find((m) => /^Body(_|$)/.test(m.name)), done = L.recs.filter((r) => !r.body.root.isDisposed()).every((r) => { const m = bm(r); return !m || r.body.root.getChildMeshes(false).some((q) => /^Body_under/.test(q.name)) || (!L.bodyFitPending(m) && (!r.body.root.getChildMeshes(false).some((q) => /^Kit_/.test(q.name) && q.isVisible) || !!(m.metadata && m.metadata.felBodyMask))); }); window.__n = done ? (window.__n || 0) + 1 : 0; if ((performance.now() - window.__t0) / 1000 >= ${SHOT_AT} && window.__n > 3) window.__freeze = true; }); })()`;
const RIG = (P: string | null): string => `(() => {
  const scene = window.__FEL_DEV__.scene, cam = scene.activeCamera, V = cam.position.constructor, bodies = window.__LODAB.recs.filter((r) => !r.body.root.isDisposed());
  const role = (r) => r.body.__fel.role, actor = bodies.find((r) => role(r) === 'player'), me = bodies.find((r) => role(r) === '${ROLE}' && r.body.root.isEnabled()) ?? actor;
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
    const live = P.bodies.find((q) => q.role === 'player').bones, bm = bones(actor);
    for (const key of ${JSON.stringify([...new Set(SHOTS.map((s) => s[1]).filter((k) => k !== 'live'))])}) { const [clip, f] = key.split('@'); if (!actor.body.animator.clipNames.has(clip)) { P.clips[key] = null; continue; }
      actor.body.animator.play(clip, { loop: true }); const g = actor.body.animator.currentGroup; const at = g.from + (g.to - g.from) * Number(f); for (const [k, l] of live) put(bm.get(k), l);
      for (const ta of g.targetedAnimations) { const v = ta.animation.evaluate(at), p = ta.animation.targetProperty, n = ta.target; if (p === 'rotationQuaternion' && n.rotationQuaternion) n.rotationQuaternion.copyFrom(v); else if ((p === 'position') && n.position && v.asArray) n.position.copyFrom(v); }
      P.clips[key] = [...bm].map(([k, n]) => [k, arr(n)]); }
  }
  const left = bodies.slice(), match = P.bodies.map((q) => { const i = left.findIndex((r) => role(r) === q.role); return i < 0 ? null : left.splice(i, 1)[0]; });
  const R = window.__RIG = { P, scene, V, me, bones, cam: null, clip: null };
  const apply = () => {
    P.bodies.forEach((q, k) => { const r = match[k]; if (!r) return; if (r.body.root.isEnabled(false) !== q.on) r.body.root.setEnabled(q.on); const c = chain(r.body.root), b = bones(r); q.chain.forEach((l, i) => { if (c[i]) put(c[i], l); });
      for (const [n, l] of (match[k] === me && R.clip) || q.bones) { const t = b.get(n); if (t) put(t, l); } });
    for (const m of balls()) { const l = P.balls.find((x) => x[0] === m.name); if (l) put(m, l[1]); if (R.clip) m.position.y = -50; }
    const c = scene.activeCamera, q = R.cam, C = P.cam; c.position.copyFrom(q ? q.p : V.FromArray(C.p)); c.upVector.fromArray(C.up); c.setTarget(q ? q.t : V.FromArray(C.t)); c.fov = q ? 0.62 : C.fov; c.minZ = q ? 0.05 : C.minZ;
  };
  // a frozen frame can fall in a blink: the lids of every body are held open, both sides alike
  const lids = scene.meshes.flatMap((m) => { const g = m.morphTargetManager; return g ? Array.from({ length: g.numTargets }, (_, i) => g.getTarget(i)).filter((t) => /blink/i.test(t.name)) : []; });
  scene.onBeforeRenderObservable.add(() => { for (const t of lids) if (t.influence) t.influence = 0; });
  for (const m of me.body.root.getChildMeshes(false)) m.alwaysSelectAsActiveMesh = true;   // a frame this early the clothes still carry their file's box, today's too: close up they were culled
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
// STATE=1: after each shot, is each part of the player drawn, and if not, why
const STATE = `(() => { const R = window.__RIG, sc = R.scene, on = new Set(), act = sc.getActiveMeshes(); for (let i = 0; i < act.length; i++) on.add(act.data[i]); return R.me.body.root.getChildMeshes(false).filter((m) => m.isVisible && /Kit_|Body/.test(m.name)).map((m) => { const e = m.subMeshes[0] && m.subMeshes[0].effect, M = m.material, b = m.getBoundingInfo().boundingBox; return [m.name, 'active ' + on.has(m), 'ready ' + m.isReady(true), 'effect ' + (e ? e.isReady() + ' ' + String(e.getCompilationError() || '').slice(0, 300) : 'none'), 'mat ' + (M && M.isReady(m)), 'alpha ' + (M && M.alpha) + ' ' + m.visibility, 'mask ' + m.layerMask, b.minimumWorld.asArray().map((x) => +x.toFixed(2)).join(), b.maximumWorld.asArray().map((x) => +x.toFixed(2)).join()].join(' | '); }); })()`;
const v = VIEW[PROFILE], t0 = Date.now(), say = (m: string): void => console.log(`[${PROFILE} ${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let P: string | null = (() => { const f = process.env.TODAY ? `${process.env.TODAY}/pose-${PROFILE}.json` : ''; return f && fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; })(); const cams: Record<string, string> = {}, pics: Record<string, Record<string, Buffer>> = {}, info: Record<string, unknown> = {};
for (const sideFile of SIDES) {
  const [name, file] = sideFile.split('@'), side = name;
  const ctx = await b.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr, isMobile: v.mobile, hasTouch: v.mobile }); await ctx.addInitScript({ content: INIT }); const p = await ctx.newPage(); p.setDefaultTimeout(400000);
  p.on('pageerror', (e) => say(`${side} pageerror ${e.message.slice(0, 300)}`)); p.on('console', (m) => { if (/FEL-CHAR\]|FEL-KIT|FEL-ART|GATE|failed|Unable/i.test(m.text())) say(`${side} ${m.text().slice(0, 260)}`); });
  const got: string[] = [], all: string[] = []; p.on('request', (r) => { if (!r.url().startsWith('blob:') && !r.url().startsWith('data:')) all.push(new URL(r.url()).pathname); if (/hero-one|cast-one/.test(r.url())) got.push(r.url().split('/').pop()!); });
  try {
    
if (RIVAL) for (const dir of ['models/rivals', 'models/kits/sets/rivals']) await p.route(new RegExp(`/${dir}/[a-z]+\\.[a-z0-9.]*glb`), (r) => { const f = `public/${dir}/${new URL(r.request().url()).pathname.split('/').pop()!.replace(/^[a-z]+/, RIVAL)}`; return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'model/gltf-binary' }) : r.continue(); });
  if (file) await p.route(/\/models\/players\/(hero|cast)-one\/(hero|cast)-one(\.mobile)?\.glb/, (r) => r.fulfill({ path: file, contentType: 'model/gltf-binary' }));   // SIDES=hero@/abs/file.glb: the finished player from a file on this disk
    await p.goto(`${PAGE}?mode=${process.env.MODE ?? 'onevone'}&perf=off${process.env.QUERY ?? ''}&feel=${encodeURIComponent(JSON.stringify({ ...FEEL, ...(name === 'today' ? { 'art.clothTailored': 0 } : { 'art.clothTailored': 1 }), ...(/arms/.test(name) ? { 'art.clothArms': 1 } : {}), ...(/sway/.test(name) ? { 'art.clothMove': 1 } : {}), ...(/knit/.test(name) ? { 'art.clothKnit': 1 } : {}), ...(/^hero/.test(name) ? { 'art.heroOne': 1 } : /^cast/.test(name) ? { 'art.castOne': 1 } : {}) }))}`, { waitUntil: 'domcontentloaded' });
    for (let n = 0, held = 0; n < 500 && held < 3; n++) { const ph = await p.evaluate(() => (window as any).__phase) as string; if (ph === 'error') break; if (ph === 'playing') { held++; await p.waitForTimeout(400); continue; } held = 0; await p.waitForTimeout(500); }
    const ph = await p.evaluate(() => (window as any).__phase); if (ph !== 'playing') { say(`${side} phase ${ph} ${await p.evaluate(() => (window as any).__err)}`); continue; }
    await p.evaluate(PLAY); await p.waitForFunction(() => (window as any).__freeze === true, null, { polling: 300 });
    const r = await p.evaluate(RIG(P)) as { P: string | null; bodies: unknown[]; tris: number[]; noClip: string[]; parts: string[] }; if (r.P) { P = r.P; fs.writeFileSync(`${OUT}/pose-${PROFILE}.json`, P); }
    say(`${side} bodies ${JSON.stringify(r.bodies)} tris ${r.tris} noClip ${r.noClip} hero-one files ${got}`); info[side] = { ...r, P: undefined, files: got }; await settle(p, 14); pics[side] = {};
    if (ONLY.length) SHOTS.sort((a, c) => ONLY.indexOf(a[0]) - ONLY.indexOf(c[0]));   // in the order asked for, so what matters most is not lost to the clock
    // SIDEJS='{"plain":"js on M, the materials of the sewn clothes"}': one cause at a time, on the same frozen moment
    const js = (JSON.parse(process.env.SIDEJS ?? '{}') as Record<string, string>)[side]; if (js) await p.evaluate(`(() => { const s = window.__FEL_DEV__.scene, M = [...new Set(s.meshes.filter((m) => m.metadata && m.metadata.felTailored && m.material).map((m) => m.material))]; ${js} })()`);
    // a side called sway or swayrest: the clothes held at a run's largest lag (hips and both arms moving along +x), or at rest, since nobody moves on this stage
    if (/sway/.test(side) && !/rest/.test(side)) await p.evaluate(`(() => { const m = window.__FEL_DEV__.scene.metadata, fix = (o, k, v) => Object.defineProperty(o, k, { get: () => v, set() {} }); for (const l of m.felClothSway) { fix(l, 'x', ${process.env.LAG ?? 0.04}); fix(l, 'z', 0); } for (const a of m.felClothMove) for (const s of [a.L, a.R]) { fix(s.p, 0, ${process.env.LAG ?? 0.028}); fix(s.p, 1, 0); fix(s.p, 2, 0); } })()`);
    for (const s of SHOTS) { if ((ONLY.length && !ONLY.includes(s[0])) || (side.includes('~') && !['waist', 'face'].includes(s[0]))) continue; const ok = await p.evaluate(CAMERA(s)) as string; if (ok !== 'ok') { say(`${side} ${s[0]}: ${ok}`); continue; }
      if (cams[s[0]]) await p.evaluate(`(() => { const R = window.__RIG, c = ${cams[s[0]]}; R.cam = c ? { p: R.V.FromArray(c.p), t: R.V.FromArray(c.t) } : null; })()`); else cams[s[0]] = await p.evaluate(`(() => { const q = window.__RIG.cam; return JSON.stringify(q ? { p: q.p.asArray(), t: q.t.asArray() } : null); })()`) as string;
      pics[side][s[0]] = await grab(p); await sharp(pics[side][s[0]]).jpeg({ quality: 93 }).toFile(`${OUT}/${PROFILE}-${s[0]}-${side}.jpg`);
      if (process.env.REQ) fs.writeFileSync(`${OUT}/${PROFILE}-${s[0]}-${side}.png`, pics[side][s[0]]); say(`${side} ${s[0]}`);
      if (process.env.ASK) say(JSON.stringify(await p.evaluate(process.env.ASK)));
      if (process.env.STATE) say(JSON.stringify(await p.evaluate(STATE))); }
    if (process.env.REQ) fs.writeFileSync(`${OUT}/req-${side}.txt`, [...new Set(all)].sort().join('\n'));
  } catch (e) { say(`${side} FAILED ${(e as Error).message.slice(0, 500)}`); } finally { await ctx.close().catch(() => undefined); }
}
if (process.env.TODAY && !SIDES.includes('today')) { pics.today = {}; for (const s of SHOTS) { const f = `${process.env.TODAY}/${PROFILE}-${s[0]}-today.jpg`; if (fs.existsSync(f)) pics.today[s[0]] = fs.readFileSync(f); } }
SIDES.forEach((q, i) => { SIDES[i] = q.split('@')[0]; });
const PAIR = (process.env.TODAY ? [...new Set(['today', ...SIDES])] : SIDES).filter((q) => !q.includes('~'));
for (const s of SHOTS) { const have = PAIR.filter((q) => pics[q]?.[s[0]]); if (have.length < 2) continue; const tiles = await Promise.all(have.map((q) => sharp(pics[q][s[0]]).resize({ height: 900 }).toBuffer())); const m = await Promise.all(tiles.map((t) => sharp(t).metadata())); let x = 0; const at = m.map((q) => { const o = x; x += q.width! + 6; return o; });
  await sharp({ create: { width: x - 6, height: 900, channels: 3, background: '#fff' } }).composite(tiles.map((t, i) => ({ input: t, left: at[i], top: 0 }))).jpeg({ quality: 92 }).toFile(`${OUT}/${PROFILE}-${s[0]}-pair.jpg`); }
fs.writeFileSync(`${OUT}/${PROFILE}.json`, JSON.stringify(info, null, 1)); await b.close(); process.exit(0);
