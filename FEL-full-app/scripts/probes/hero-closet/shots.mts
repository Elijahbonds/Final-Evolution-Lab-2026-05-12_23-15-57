// hero-closet's pictures: ../hero-one/shots.mts's method (the REAL 1v1 on a static page, one seed and clock, frozen at game second SHOT_AT; the
// first load's bones, ball and camera are put on every later one, so all draw the same moment), for players with looks of their own: the two
// answers the spawn reads (the closet, the body) are served from ./players.mts, and everything after them is the game's own code.
//   SIDES=red:0,red:2       a side is <player>:<art.heroOne>
//   FORM=0.6                the bodies' form light (look.bodyFormLight: the owner approved 0.6; the branch's own default is 0.3)
//   PRESS=1                 press a key first: the intro ends and 'play' is the match's own camera
//   STRIP=<file.json>       after the last side, on its frozen body: {"shot":"face","looks":[<Who>,...]} dressed one after another
//   PAGE=http://127.0.0.1:3985/zone.html PROFILE=desktop|portrait OUT=<dir> npx tsx scripts/probes/hero-closet/shots.mts
import { chromium, type Page } from 'playwright-core';
import fs from 'node:fs';
import sharp from 'sharp';
import { chromiumExe } from '../_chromium.mts';
import { answers, PLAYERS, type Who } from './players.mts';
const PAGE = process.env.PAGE ?? 'http://127.0.0.1:3985/zone.html', OUT = process.env.OUT ?? '/tmp/hero-closet-shots', PROFILE = process.env.PROFILE ?? 'portrait';
const SIDES = (process.env.SIDES ?? 'guest:0,guest:2').split(','), SHOT_AT = Number(process.env.SHOT_AT ?? (process.env.QUICK ? 0.05 : 3)), ONLY = (process.env.ONLY ?? 'play,face,full,behind').split(',').filter(Boolean), IDLE = 3000;
const PLAY_RASTER = Number(process.env.PLAY_RASTER ?? (PROFILE === 'desktop' || PROFILE === 'small' ? 3 : 4));
const VIEW: Record<string, { width: number; height: number; dpr: number; mobile: boolean }> = { desktop: { width: 1280, height: 800, dpr: 1, mobile: false }, portrait: { width: 390, height: 844, dpr: 3, mobile: true }, landscape: { width: 844, height: 390, dpr: 3, mobile: true },
  small: { width: 600, height: 600, dpr: 1, mobile: false } };   // the computer's body in a small picture: for strips of many looks
/** name, pose ('live' = as the game stood; else clip@share of its length), the bone looked at, its lift, distance, angle round the body (deg, 0 = from in front), camera lift */
type Shot = [string, string, string, number, number, number, number];
const TALL = PROFILE === 'portrait' ? 1.9 : 1;   // lane/outfits: a phone held upright is narrow, so its shoe pictures are taken from further away
const SHOTS: Shot[] = [
  ['play', 'live', '', 0, 0, 0, 0],
  ['face', 'bball_idle_stand@0.2', 'Head', 0.085, 0.62, 28, 0.0],
  ['head', 'bball_idle_stand@0.2', 'Head', 0.1, 0.95, 38, 0.02],
  ['headback', 'bball_idle_stand@0.2', 'Head', 0.08, 0.95, 205, 0.1],
  ['arm', 'bball_idle_stand@0.2', 'Spine1', 0.05, 1.9, -35, 0.05],
  ['waist', 'bball_idle_stand@0.2', 'Spine2', 0.04, 1.75, 25, 0.05],
  ['full', 'bball_idle_stand@0.2', 'Hips', -0.02, 3.3, 25, 0.1],
  ['behind', 'bball_idle_stand@0.2', 'Spine1', 0.0, 2.6, 200, 0.15],
  ['shoes', 'bball_idle_stand@0.2', 'LeftFoot', 0.05, 1.1, 50, 0.3],
  ['shoeside', 'bball_idle_stand@0.2', TALL > 1 ? 'LeftFoot' : 'LeftToeBase', TALL > 1 ? -0.03 : 0.03, 0.95 * TALL, 85, 0.12 * TALL],
  ['shoetop', 'bball_idle_stand@0.2', 'LeftToeBase', 0.0, 0.62 * TALL, 35, 0.85 * TALL],
  ['shoeback', 'live', 'LeftFoot', 0.05, 1.0 * TALL, 205, 0.2 * TALL],
  ['shoerun', 'run@0.3', 'LeftFoot', 0.1, 1.5 * TALL, 70, 0.1],
  ['match', 'live', 'Hips', -0.35, 5.2, 30, 0.9],
  ['arms', 'jumpshot@0.45', 'Spine2', 0.12, 2.1, 30, 0.0],
  ['dunk', 'dunk_finish_tomahawk@0.45', 'Hips', 0.15, 3.4, 40, -0.3],
  ['layup', 'bball_finger_roll@0.5', 'Hips', 0.15, 3.2, -35, -0.1],
  ['crouch', 'dunk_land_crouch@0.5', 'Hips', -0.1, 2.9, 30, 0.1],
  ['stance', 'bball_mc_defend_stance@0.5', 'Hips', -0.1, 2.9, -30, 0.1],
  ['run', 'run@0.3', 'Hips', 0.0, 3.2, 60, 0.05],
  ['air', 'dunk_finish_tomahawk@0.45', 'Head', -0.02, 1.15, 40, 0.1],
  ['airback', 'dunk_finish_tomahawk@0.45', 'Head', -0.02, 1.15, 205, 0.2],
  ['headside', 'bball_idle_stand@0.2', 'Head', 0.02, 0.95, 100, 0.02],
];
// QUICK=1 (lane/builder-bar): one body, the 1v1's own light, sky and floor, everything else hidden, frozen as play begins: a page to look at many styles in one hold.
// A strip may turn the head ([yaw, nod], radians) and set things on the hair's material (`vary`: one line of code for each look, `hair` the material, `me` the body)
const QUICK = !!process.env.QUICK;
// PEOPLE=<file.json>: more players by name (lane/builder-bar: people made with the builder, ../builder-bar/people.ts)
if (process.env.PEOPLE) Object.assign(PLAYERS, JSON.parse(fs.readFileSync(process.env.PEOPLE, 'utf8')));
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
    if (R.turn) { const b = bones(me); for (const [k, y, x] of [['Neck', R.turn[0] * 0.35, R.turn[1] * 0.4], ['Head', R.turn[0] * 0.65, R.turn[1] * 0.6]]) { const n = b.get(k); for (const a of chain({ body: { root: n } }).reverse()) a.computeWorldMatrix?.(true); n.rotate(V.Up(), y, 1); n.computeWorldMatrix(true); const r = V.Cross(V.Up(), R.fwd); r.normalize(); n.rotate(r, x, 1); } }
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
  const L = at('LeftUpLeg'), Q = at('RightUpLeg'), h = at(${JSON.stringify(s[2])}); let fx = Q.z - L.z, fz = L.x - Q.x; const toe = at('LeftToeBase'), ank = at('LeftFoot'); if (fx * (toe.x - ank.x) + fz * (toe.z - ank.z) < 0) { fx = -fx; fz = -fz; } const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; R.fwd = new V(fx, 0, fz);
  const a = ${s[5]} * Math.PI / 180, rx = fx * Math.cos(a) - fz * Math.sin(a), rz = fx * Math.sin(a) + fz * Math.cos(a), t = new V(h.x, h.y + ${s[3]}, h.z); R.cam = { t, p: new V(t.x + rx * ${s[4]}, Math.max(0.12, t.y + ${s[6]}), t.z + rz * ${s[4]}) }; return 'ok'; })()`;
const settle = async (p: Page, n: number): Promise<void> => { const f0 = await p.evaluate(() => (window as any).__RIG.scene.getFrameId()) as number; while ((await p.evaluate(() => (window as any).__RIG.scene.getFrameId()) as number) < f0 + n) await p.waitForTimeout(100); };
async function grab(p: Page): Promise<Buffer> {
  await settle(p, QUICK ? 2 : 5);
  const url = await p.evaluate(`(() => { const R = window.__RIG, e = R.scene.getEngine(), c = e.getRenderingCanvas(), hw = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw);
    for (let i = 0; i < ${QUICK ? 2 : 4}; i++) { e.beginFrame(); R.scene.render(); e.endFrame(); } const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); const u = k.toDataURL('image/png'); e.setHardwareScalingLevel(hw); return u; })()`) as string;
  return Buffer.from(url.split(',')[1], 'base64');
}
const v = VIEW[PROFILE], t0 = Date.now(), say = (m: string): void => console.log(`[${PROFILE} ${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const poseFile = process.env.POSE ?? `${OUT}/pose-${PROFILE}.json`;
let P: string | null = fs.existsSync(poseFile) ? fs.readFileSync(poseFile, 'utf8') : null; const cams: Record<string, string> = {}, info: Record<string, unknown> = {};
const STRIP: { name?: string; far?: boolean; /** the hair material's own glow for each look in turn (what LightRig.liftBlackMaterials would have given it), to show what that one number changes */ glow?: number[]; shot: string; turn?: [number, number]; vary?: string[]; looks: Who[] }[] = process.env.STRIP ? JSON.parse(fs.readFileSync(process.env.STRIP, 'utf8')) : [];
const shoot = async (p: Page, s: Shot): Promise<Buffer | null> => {
  const ok = await p.evaluate(CAMERA(s)) as string; if (ok !== 'ok') { say(`${s[0]}: ${ok}`); return null; }
  if (cams[s[0]]) await p.evaluate(`(() => { const R = window.__RIG, c = ${cams[s[0]]}; R.cam = c ? { p: R.V.FromArray(c.p), t: R.V.FromArray(c.t) } : null; })()`); else cams[s[0]] = await p.evaluate(`(() => { const q = window.__RIG.cam; return JSON.stringify(q ? { p: q.p.asArray(), t: q.t.asArray() } : null); })()`) as string;
  return grab(p);
};
for (const side of SIDES) {
  const [who, knob] = side.split(':'), tag = side.replace(':', '-'), a = answers(PLAYERS[who]);
  const ctx = await b.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr, isMobile: v.mobile, hasTouch: v.mobile }); await ctx.addInitScript({ content: INIT });
  await ctx.route('**/api/v1/closet**', (r) => (a.closet ? r.fulfill({ json: a.closet }) : r.fulfill({ status: 401, json: { error: 'x' } }))); await ctx.route('**/api/v1/hero-body**', (r) => r.fulfill({ json: a.body as object }));
  const p = await ctx.newPage(); p.setDefaultTimeout(400000);
  p.on('pageerror', (e) => say(`${side} pageerror ${e.message.slice(0, 300)}`)); p.on('console', (m) => { if (QUICK && /SHADER ERROR/.test(m.text())) { say(`${side} ${m.text().slice(0, 700)}`); process.exit(3); } if (/FEL-CHAR\]|FEL-HERO|FEL-ART|GATE|failed|Unable|shader|compile/i.test(m.text())) say(`${side} ${m.text().slice(0, 700)}`); });
  try {
    await p.goto(`${PAGE}?mode=onevone&perf=off&guest=${PLAYERS[who].guest ? 1 : 0}&feel=${encodeURIComponent(JSON.stringify({ 'art.heroOne': Number(knob), 'look.bodyFormLight': Number(process.env.FORM ?? 0.6), ...JSON.parse(process.env.FEEL ?? '{}') }))}`, { waitUntil: 'domcontentloaded' });
    for (let n = 0, held = 0; n < 500 && held < 3; n++) { const ph = await p.evaluate(() => (window as any).__phase) as string; if (ph === 'error') break; if (ph === 'playing') { held++; await p.waitForTimeout(400); continue; } held = 0; await p.waitForTimeout(500); }
    const ph = await p.evaluate(() => (window as any).__phase); if (ph !== 'playing') { say(`${side} phase ${ph} ${await p.evaluate(() => (window as any).__err)}`); continue; }
    if (process.env.PRESS) { await p.keyboard.down('KeyD'); await p.waitForTimeout(2500); await p.keyboard.up('KeyD'); }   // the first press ends the intro: the play camera's own frame
    await p.evaluate(PLAY); await p.waitForFunction(() => (window as any).__freeze === true, null, { polling: 300 });
    const r = await p.evaluate(RIG(P)) as { P: string | null; bodies: unknown[]; tris: number[]; parts: string[] }; if (r.P) { P = r.P; fs.writeFileSync(poseFile, P); }
    await settle(p, 14); const draws = await p.evaluate(`(() => { const s = window.__RIG.scene, e = s.getEngine(), at = () => e._drawCalls.current; let n = 0; const a = s.onBeforeRenderObservable.addOnce(() => { n = at(); }); s.render(); return at() - n; })()`).catch(() => null);
    say(`${side} ${JSON.stringify(r.bodies.find((q: any) => q?.role === 'player'))} tris ${r.tris} draws ${draws} parts ${r.parts}`); info[side] = { ...r, P: undefined, draws };
    for (const name of ONLY) { const s = SHOTS.find((q) => q[0] === name); if (!s) continue; const pic = await shoot(p, s); if (!pic) continue; await sharp(pic).jpeg({ quality: 93 }).toFile(`${OUT}/${PROFILE}-${name}-${tag}.jpg`); say(`${side} ${name}`); }
    if (QUICK) say(await p.evaluate(`(() => { const R = window.__RIG, mine = new Set(R.me.body.root.getChildMeshes(false)); for (const q of R.P.bodies) if (q.role !== 'player') q.on = false; let n = 0; for (const m of R.scene.meshes) if (!mine.has(m) && !/sky|sand|sea|ocean|water|ground|floor|court/i.test(m.name)) { m.isVisible = false; n++; } R.apply(); return 'hidden ' + n; })()`) as string);
    if (side === SIDES[SIDES.length - 1]) for (const strip of STRIP) { const s = SHOTS.find((q) => q[0] === strip.shot)!;
      for (const [i, w] of strip.looks.entries()) { const x = answers(w); const how = await p.evaluate(`(() => { const R = window.__RIG, H = window.__HC, id = H.identityFrom(${JSON.stringify(x.closet)}, ${JSON.stringify(x.body)}, null); const t = performance.now(); try { const d = H.dressHeroOne(R.me.body, id, R.scene, ${JSON.stringify(v.mobile ? 'mobile' : 'desktop')}); return JSON.stringify([H.heroOneFor(id), d]); } catch (e) { return String(e); } })()`);
        if (strip.glow) await p.evaluate(`window.__RIG.scene.materials.filter((m) => m.name === 'felHairFine').forEach((m) => { const g = ${strip.glow[i] ?? 0}; m.emissiveColor.set(g, g, g); })`);
        if (strip.far) say(`far copy: ${await p.evaluate(`window.__HC.far(window.__RIG.scene, window.__RIG.me.body, window.__RIG.me.url ?? (window.__RIG.me.body.__fel || {}).url)`)}`);
        if (strip.vary?.[i]) say(await p.evaluate(`(() => { const R = window.__RIG, me = R.me.body, hair = R.scene.materials.find((m) => m.name === 'felHairFine'); try { ${strip.vary[i]}; return 'vary ok'; } catch (e) { return 'vary ' + e; } })()`) as string);
        await p.evaluate(CAMERA(s)); await p.evaluate(`window.__RIG.turn = ${JSON.stringify(strip.turn ?? null)}`); await settle(p, QUICK && !strip.vary ? 2 : 6);
        if (QUICK) { await p.evaluate(`window.__HC.swing(window.__RIG.me.body.root, 240)`); await settle(p, 1); }
        const pic = await shoot(p, s); if (pic) await sharp(pic).jpeg({ quality: 93 }).toFile(`${OUT}/strip-${PROFILE}-${strip.name ?? strip.shot}-${String(i).padStart(2, '0')}.jpg`); say(`strip ${strip.name ?? strip.shot} ${i} ${how}`); } }
  } catch (e) { say(`${side} FAILED ${(e as Error).message.slice(0, 500)}`); } finally { await ctx.close().catch(() => undefined); }
}
fs.writeFileSync(`${OUT}/${PROFILE}.json`, JSON.stringify(info, null, 1)); await b.close(); process.exit(0);
