// face-arms: the bench. Him and her in the REAL 1v1 (hero-closet's method: one frozen moment, the game's own light, dressed by the game's own code), the
// same pictures every time: three views of the face in four skin tones, the live face on and off, and the arms in the poses that break them.
//   SIDES=fresh,woman0 PROFILE=portrait|small PAGE=http://127.0.0.1:3989/zone.html OUT=<dir> npx tsx scripts/probes/face-arms/bench.mts      (./hold.sh does it all)
//   ONLY=<regex of shot names>   FILES={"hero-one.mobile.glb":"/abs/new.glb",...}: other files in place of the committed ones
import { chromium, type Page } from 'playwright-core';
import fs from 'node:fs';
import sharp from 'sharp';
import { chromiumExe } from '../_chromium.mts';
import { answers, PLAYERS } from '../hero-closet/players.mts';
import * as lifeNs from '../../../lib/babylon/core/faceLife.ts';
const FACES = ((lifeNs as unknown as { default?: typeof lifeNs }).default ?? lifeNs).FACE_EXPRESSIONS;
const PAGE = process.env.PAGE ?? 'http://127.0.0.1:3989/zone.html', OUT = process.env.OUT ?? '/tmp/face-arms', PROFILE = process.env.PROFILE ?? 'portrait', SIDES = (process.env.SIDES ?? 'fresh,woman0').split(','), IDLE = 3000, SHOT_AT = 3;
const VIEW: Record<string, { width: number; height: number; dpr: number; mobile: boolean }> = { small: { width: 720, height: 720, dpr: 1, mobile: false }, portrait: { width: 390, height: 520, dpr: 2, mobile: true } };
const PLAY_RASTER = PROFILE === 'small' ? 2 : 2.5, ONLY = new RegExp(process.env.ONLY ?? '.'), FILES: Record<string, string> = JSON.parse(process.env.FILES ?? '{}');
export const TONES = { pale: '#FBE7D3', tan: '#C68642', brown: '#8D5524', deep: '#33200F' } as const;
type Arms = { nod?: number; arm?: number[]; fore?: number[]; fore2?: number[]; wrist?: number; one?: boolean };   // one: the left arm only, the other stays as the clip has it
interface Shot { name: string; tone: keyof typeof TONES | 'made'; bone: string; lift: number; far: number; angle: number; up: number; face?: keyof typeof FACES; arms?: Arms }
const FRONT = { bone: 'Head', lift: 0.10, far: 0.72, up: 0 }, SHOTS: Shot[] = [];
for (const tone of ['tan', 'pale', 'brown', 'deep', 'made'] as const) for (const [v, angle] of [['front', 0], ['three', 35], ['side', 88]] as const) if (tone !== 'made' || v !== 'side') SHOTS.push({ name: `face-${tone}-${v}`, tone, ...FRONT, angle });
for (const face of ['effort', 'dunk', 'smile'] as const) SHOTS.push({ name: `live-${face}-three`, tone: 'tan', ...FRONT, angle: 35, face }, ...(face === 'effort' ? [{ name: 'live-effort-front', tone: 'tan' as const, ...FRONT, angle: 0, face }] : []));
const arm = (name: string, arms: Arms | undefined, bone: string, far: number, angle: number, lift = 0.05, up = 0.05): void => { SHOTS.push({ name: `arms-${name}`, tone: 'brown', bone, lift, far, angle, up, arms }); };
for (const [v, a] of [['three', 35], ['side', 88]] as const) SHOTS.push({ name: `nod-${v}`, tone: 'brown', bone: 'Head', lift: 0.02, far: 0.95, angle: a, up: 0, arms: { nod: 38 } });      // the chin on the neck when he looks at the floor
arm('down', undefined, 'Spine2', 1.75, 30); arm('folded', { arm: [0.30, -0.80, 0.50], fore: [-0.93, 0.10, 0.36], fore2: [-0.93, 0.32, 0.26] }, 'Spine2', 1.6, 25);
arm('elbow', { arm: [0.45, -0.10, 0.88], fore: [-0.12, 0.88, -0.46] }, 'Spine2', 1.75, 40); arm('elbowBack', { arm: [0.45, -0.10, 0.88], fore: [-0.12, 0.88, -0.46] }, 'Spine2', 1.75, 140);
arm('wristIn', { arm: [0.25, -0.55, 0.80], fore: [0.10, 0.10, 0.99], wrist: 60, one: true }, 'LeftHand', 0.8, 75, 0, 0.12); arm('wristOut', { arm: [0.25, -0.55, 0.80], fore: [0.10, 0.10, 0.99], wrist: -60, one: true }, 'LeftHand', 0.8, 75, 0, 0.12);
arm('over', { arm: [0.32, 0.94, 0.08], fore: [-0.05, 0.99, 0.12] }, 'Spine2', 1.9, 35, 0.2, -0.1); arm('hand', { arm: [0.45, -0.30, 0.84], fore: [-0.35, 0.90, 0.26], one: true }, 'LeftHand', 0.62, 20, 0.07, 0.05);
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
    for (const key of ${JSON.stringify(['bball_idle_stand@0.2'])}) { const [clip, f] = key.split('@'); if (!me.body.animator.clipNames.has(clip)) { P.clips[key] = null; continue; }
      me.body.animator.play(clip, { loop: true }); const g = me.body.animator.currentGroup; const at = g.from + (g.to - g.from) * Number(f); for (const [k, l] of live) put(bm.get(k), l);
      for (const ta of g.targetedAnimations) { const v = ta.animation.evaluate(at), p = ta.animation.targetProperty, n = ta.target; if (p === 'rotationQuaternion' && n.rotationQuaternion) n.rotationQuaternion.copyFrom(v); else if ((p === 'position') && n.position && v.asArray) n.position.copyFrom(v); }
      P.clips[key] = [...bm].map(([k, n]) => [k, arr(n)]); }
  }
  const left = bodies.slice(), match = P.bodies.map((q) => { const i = left.findIndex((r) => role(r) === q.role); return i < 0 ? null : left.splice(i, 1)[0]; });
  const R = window.__RIG = { P, scene, V, me, bones, cam: null, clip: null };
  R.front = () => { const b = bones(me), at = (n) => { const t = b.get(n); t.computeWorldMatrix(true); return t.getAbsolutePosition().clone(); }, L = at('LeftUpLeg'), Q = at('RightUpLeg'); let x = Q.z - L.z, z = L.x - Q.x; const toe = at('LeftToeBase'), ank = at('LeftFoot'); if (x * (toe.x - ank.x) + z * (toe.z - ank.z) < 0) { x = -x; z = -z; } return new V(x, 0, z).normalize(); };
  const apply = () => {
    P.bodies.forEach((q, k) => { const r = match[k]; if (!r) return; if (r.body.root.isEnabled(false) !== q.on) r.body.root.setEnabled(q.on); const c = chain(r.body.root), b = bones(r); q.chain.forEach((l, i) => { if (c[i]) put(c[i], l); });
      for (const [n, l] of (q.role === 'player' && R.clip) || q.bones) { const t = b.get(n); if (t) put(t, l); } });
    R.pose && R.pose(); for (const m of balls()) { const l = P.balls.find((x) => x[0] === m.name); if (l) put(m, l[1]); m.setEnabled(!R.clip);   /* (the clock is stopped: with anim.rigExtras the hands keep the grip of the frozen moment, so their turn in the arms shots is not the pose) */ }
    const c = scene.activeCamera, q = R.cam, C = P.cam; c.position.copyFrom(q ? q.p : V.FromArray(C.p)); c.upVector.fromArray(C.up); c.setTarget(q ? q.t : V.FromArray(C.t)); c.fov = q ? 0.62 : C.fov; c.minZ = q ? 0.05 : C.minZ;
  };
  // a frozen frame can fall in a blink: the lids of every body are held open, both sides alike
  const all = scene.meshes.flatMap((m) => { const g = m.morphTargetManager; return g ? Array.from({ length: g.numTargets }, (_, i) => g.getTarget(i)) : []; }), live = (n) => /blink|squint|sneer|press|stretch|smile|upperup|lowerdown|funnel|jawdrop|eyewide|browdown|browinner|browouter|cheekpuff/i.test(n);
  window.__wasLive = Object.fromEntries(me.body.meshes.flatMap((m) => { const g = m.morphTargetManager; return g ? Array.from({ length: g.numTargets }, (_, i) => g.getTarget(i)) : []; }).filter((t) => t.influence > 0.01).map((t) => [t.name, +t.influence.toFixed(2)]));
  R.face = {}; scene.onBeforeRenderObservable.add(() => { for (const t of all) if (live(t.name)) t.influence = R.face[t.name] || 0; });
  // arms put where a shot asks: each bone turned from its resting place until it points that way (body axes: out to its own side, up, forward)
  R.arms = null; const Vx = V.Cross, dirTo = (n, c) => c.getAbsolutePosition().subtract(n.getAbsolutePosition()).normalize();
  const turn = (n, get, want) => { for (let k = 0; k < 3; k++) { n.computeWorldMatrix(true); const cur = get(), d = Math.max(-1, Math.min(1, V.Dot(cur, want))); if (d > 0.99999) return; let ax = Vx(cur, want); if (ax.length() < 1e-6) return; ax.normalize(); const was = n.rotationQuaternion.clone(); n.rotate(ax, Math.acos(d), 1); if (V.Dot(get(), want) < d) { n.rotationQuaternion.copyFrom(was); n.rotate(ax, -Math.acos(d), 1); } } };
  R.pose = () => { if (!R.arms) return; const b = bones(me), f = R.front(), u = new V(0, 1, 0);
    if (R.arms.nod) { const s = Vx(u, f).normalize(); for (const j of ['Neck', 'Head']) { const n = b.get(j); n.computeWorldMatrix(true); n.rotate(s, R.arms.nod / 2 * Math.PI / 180, 1); n.computeWorldMatrix(true); } }
    if (!R.arms.arm) return; for (const S of R.arms.one ? ['Left'] : ['Left', 'Right']) { const A = b.get(S + 'Arm'), F = b.get(S + 'ForeArm'), H = b.get(S + 'Hand'), o = b.get(S + 'UpLeg').getAbsolutePosition().subtract(b.get((S === 'Left' ? 'Right' : 'Left') + 'UpLeg').getAbsolutePosition()); o.y = 0; o.normalize();
    const w = (d) => o.scale(d[0]).add(u.scale(d[1])).add(f.scale(d[2])).normalize(), sk = me.body.skeleton.bones; for (const n of [A, F, H]) { const bn = sk.find((x) => x.getTransformNode() === n), q = n.rotationQuaternion; bn.getRestMatrix().decompose(undefined, q, undefined); } for (const n of [A, F, H]) n.computeWorldMatrix(true);
    const M = H.getWorldMatrix().constructor, inv = M.Invert(H.getWorldMatrix()), side = V.TransformNormal(f, inv), spec = R.arms; const at = () => { F.computeWorldMatrix(true); H.computeWorldMatrix(true); };
    turn(A, () => { at(); return dirTo(A, F); }, w(spec.arm)); turn(F, () => { at(); return dirTo(F, H); }, w(S === 'Right' && spec.fore2 ? spec.fore2 : spec.fore)); at(); if (spec.wrist) { const ax = V.TransformNormal(side, H.getWorldMatrix()).normalize(); H.rotate(ax, spec.wrist * Math.PI / 180, 1); } at(); } };
  R.apply = apply; scene.onBeforeRenderObservable.add(apply); scene.onBeforeActiveMeshesEvaluationObservable.add(apply, undefined, true);
  const st = (m) => m.isVisible && m.isEnabled(false) && !m.name.startsWith('__');
  return { P: ${P ? 'null' : 'JSON.stringify(P)'}, bodies: match.map((r) => r && r.body.__fel), noClip: Object.keys(P.clips).filter((k) => !P.clips[k]), tris: match.map((r) => r ? r.body.root.getChildMeshes(false).filter(st).reduce((a, m) => a + m.getTotalIndices() / 3, 0) : 0),
    parts: me.body.root.getChildMeshes(false).filter(st).map((m) => m.name + ':' + (m.material && m.material.name) + ':' + m.getTotalIndices() / 3) };
})()`;
const CAMERA = (s: Shot): string => `(() => { const R = window.__RIG, V = R.V; R.clip = R.P.clips['bball_idle_stand@0.2']; if (!R.clip) return 'no clip'; R.arms = ${JSON.stringify(s.arms ?? null)}; R.face = ${JSON.stringify(s.face ? FACES[s.face] : {})}; if (R.face.jaw) R.face.jawDrop = R.face.jaw;
  for (const q of R.scene.postProcessRenderPipelineManager.supportedPipelines) if (q.depthOfFieldEnabled) q.depthOfFieldEnabled = false; R.apply(); const t = R.bones(R.me).get(${JSON.stringify(s.bone)}); t.computeWorldMatrix(true); const h = t.getAbsolutePosition().clone(), f = R.front(); h.y += ${s.lift};
  const a = ${s.angle} * Math.PI / 180, x = f.x * Math.cos(a) - f.z * Math.sin(a), z = f.x * Math.sin(a) + f.z * Math.cos(a); R.cam = { t: h, p: new V(h.x + x * ${s.far}, Math.max(0.12, h.y + ${s.up}), h.z + z * ${s.far}) }; return 'ok'; })()`;
const settle = async (p: Page, n: number): Promise<void> => { const f0 = await p.evaluate(() => (window as any).__RIG.scene.getFrameId()) as number; while ((await p.evaluate(() => (window as any).__RIG.scene.getFrameId()) as number) < f0 + n) await p.waitForTimeout(100); };
async function grab(p: Page): Promise<Buffer> {
  await settle(p, 5);
  const url = await p.evaluate(`(() => { const R = window.__RIG, e = R.scene.getEngine(), c = e.getRenderingCanvas(), hw = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__hw);
    for (let i = 0; i < 4; i++) { e.beginFrame(); R.scene.render(); e.endFrame(); } const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); const u = k.toDataURL('image/png'); e.setHardwareScalingLevel(hw); return u; })()`) as string;
  return Buffer.from(url.split(',')[1], 'base64');
}
const v = VIEW[PROFILE], t0 = Date.now(), say = (m: string): void => console.log(`[${PROFILE} ${Math.round((Date.now() - t0) / 1000)}s] ${m}`);
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const poseFile = `${process.env.POSES ?? OUT}/pose.json`; let P: string | null = fs.existsSync(poseFile) ? fs.readFileSync(poseFile, 'utf8') : null;
for (const who of SIDES) {
  const a = answers(PLAYERS[who]), ctx = await b.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.dpr, isMobile: v.mobile, hasTouch: v.mobile }); await ctx.addInitScript({ content: INIT });
  await ctx.route('**/api/v1/closet**', (r) => r.fulfill({ json: a.closet as object })); await ctx.route('**/api/v1/hero-body**', (r) => r.fulfill({ json: a.body as object }));
  for (const [f, to] of Object.entries(FILES)) await ctx.route(`**/${f}*`, (r) => r.fulfill({ body: fs.readFileSync(to), contentType: 'model/gltf-binary' }));
  const p = await ctx.newPage(); p.setDefaultTimeout(400000); p.on('pageerror', (e) => say(`${who} pageerror ${e.message.slice(0, 300)}`)); p.on('console', (m) => { if (/FEL-HERO|GATE|Unable|shader|compile/i.test(m.text())) say(`${who} ${m.text().slice(0, 400)}`); });
  try {
    await p.goto(`${PAGE}?mode=onevone&perf=off&guest=0&feel=${encodeURIComponent(JSON.stringify({ 'art.heroOne': 3, 'look.bodyFormLight': 0.6, ...JSON.parse(process.env.FEEL ?? '{}') }))}`, { waitUntil: 'domcontentloaded' });
    for (let n = 0, held = 0; n < 700 && held < 3; n++) { const ph = await p.evaluate(() => (window as any).__phase) as string; if (ph === 'error') break; if (ph === 'playing') { held++; await p.waitForTimeout(400); continue; } held = 0; await p.waitForTimeout(500); }
    const ph = await p.evaluate(() => (window as any).__phase); if (ph !== 'playing') { say(`${who} phase ${ph} ${await p.evaluate(() => (window as any).__err)}`); continue; }
    await p.evaluate(PLAY); await p.waitForFunction(() => (window as any).__freeze === true, null, { polling: 300 });
    const r = await p.evaluate(RIG(P)) as { P: string | null; bodies: unknown[]; tris: number[]; parts: string[] }; if (r.P) { P = r.P; fs.writeFileSync(poseFile, P); }
    say(`${who} ${JSON.stringify(r.bodies.find((q: any) => q?.role === 'player'))} parts ${r.parts}; live ${JSON.stringify(await p.evaluate(() => (window as any).__wasLive))}`); await settle(p, 10); let tone = '';
    for (const s of SHOTS.filter((q) => ONLY.test(q.name))) {
      if (s.tone !== tone) { tone = s.tone; const w = { ...PLAYERS[who], face: { ...PLAYERS[who].face, skinTone: TONES[s.tone === 'made' ? 'tan' : s.tone] } }, x = answers(w);
        say(`${who} ${tone} ` + await p.evaluate(`(() => { const R = window.__RIG, H = window.__HC; try { H.dressHeroOne(R.me.body, H.identityFrom(${JSON.stringify(x.closet)}, ${JSON.stringify(x.body)}, null), R.scene, ${JSON.stringify(v.mobile ? 'mobile' : 'desktop')}); let n = 0; for (const m of new Set(R.me.body.meshes.map((q) => q.material))) { const g = m && /^skin/.test(m.name) && m.pluginManager && m.pluginManager.getPlugin('FELHeroPaint'); if (g) { ${s.tone === 'made' ? 'g.contrast = 0;' : ''} n++; } } return n + ' skins'; } catch (e) { return String(e); } })()`)); }
      const ok = await p.evaluate(CAMERA(s)); if (ok !== 'ok') { say(`${s.name} ${ok}`); continue; } await sharp(await grab(p)).jpeg({ quality: 93 }).toFile(`${OUT}/${PROFILE}-${who}-${s.name}.jpg`); say(`${who} ${s.name}`);
    }
  } catch (e) { say(`${who} FAILED ${(e as Error).message.slice(0, 500)}`); } finally { await ctx.close().catch(() => undefined); }
}
await b.close(); process.exit(0);
