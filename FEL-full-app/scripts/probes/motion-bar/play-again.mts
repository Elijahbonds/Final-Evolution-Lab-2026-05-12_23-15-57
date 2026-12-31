// lane/motion-3v3-2: THE SAME GAME, THE LAYERS RUN AGAIN. Takes a game kept by play-ext.mjs and runs the real foot glide and the real polish pass over what they were
// given, frame by frame, with the switches you name: two runs differ by the switch and by nothing else.
//   env CUT=<out>,<body id>:<first frame>:<last> also writes that stretch as drawn, every joint, for film-again.mjs
//   FEEL='{"anim.x":1}' npx tsx scripts/probes/motion-bar/play-again.mts <play.json.gz> <out.json> [polish=1] [body id ...]
// Writes a dump that pops.py reads (qd: as drawn now; qr: as drawn in the game; miss: how far each frame's feet are off the glide's). Not in it: the head's look.
// Which hand was going to a free ball is not in the recording: it is read off the arm the game drew away from its pose, near the ball (lane/motion-3v3-3). `control` prints how far a run is from the recording: with no switch it must be next to nothing.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as BABYLON from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const imp = async (rel: string) => { const m = await import(pathToFileURL(path.join(APP, rel)).href) as Record<string, unknown>; return (m.default && typeof m.default === 'object' ? { ...(m.default as object), ...m } : m) as Record<string, any>; };
const { FreeCamera, MeshBuilder, NullEngine, Quaternion, Scene, SceneLoader, Vector3 } = ((BABYLON as unknown as { default?: typeof BABYLON }).default ?? BABYLON) as typeof BABYLON;
type Node = BABYLON.TransformNode;
const { plantLeg } = await imp('lib/babylon/anim/FootPlanting.ts'), { setFeelOverride, setFeelSession, setFeelUser } = await imp('lib/feel-panel/feel.ts'), { mountAnimPolish } = await imp('lib/babylon/anim/animPolish.ts'), { FootGlide } = await imp('lib/babylon/anim/footGlide.ts'), { gateContainerRig } = await imp('lib/babylon/anim/rigNormalize.ts'), { bareBoneName } = await imp('lib/babylon/anim/boneLookup.ts');
setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(JSON.parse(process.env.FEEL ?? '{}'))) setFeelOverride(k, Number(v));
const args = process.argv.slice(2), [IN, OUT] = args, ONLY = args.slice(2).filter((a) => !a.includes('=')), POLISH = !args.includes('polish=0');
const d = JSON.parse(zlib.gunzipSync(readFileSync(IN)).toString()), { n: F, W, NQ, ids } = d as { n: number; W: number; NQ: number; ids: string[] }, NB = ids.length;
const bytes = (s: string) => { const b = Buffer.from(s, 'base64'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const D = new Float32Array(bytes(d.D)), dts = new Float32Array(bytes(d.dt)), clip = new Int16Array(bytes(d.clip));
const WATCH = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'], NW = WATCH.length, K = 16;
const past = new Uint8Array(F * NB), qd = new Float32Array(F * NB * NW * 4), qr = new Float32Array(F * NB * NW * 4), qb = new Float32Array(F * NB * NW * 4), pos = new Float32Array(F * NB * K), raw = readFileSync(path.join(APP, 'public/models/fel-hero.glb')).toString('base64');
const CUT = process.env.CUT?.split(/[,:]/), cut: { root: number[]; hips: number[]; q: number[]; ball: number[] }[] = []; let cutStill: unknown = null;
const quiet = console.log; console.log = () => {}; const LEGS = ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
for (let b = 0; b < NB; b++) {
  if (ONLY.length && !ONLY.includes(ids[b])) continue; let step = 1 / 60, i = 0;
  const engine = new NullEngine(); (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => step * 1000;
  const scene = new Scene(engine); scene.metadata = { felModeId: d.mode }; new FreeCamera('c', new Vector3(0, 1.5, -4), scene);
  const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + raw, scene, undefined, '.glb'); gateContainerRig(c, 'fel-hero.glb'); c.addAllToScene(); for (const g of c.animationGroups) g.dispose(); for (const m of c.meshes) m.isVisible = false;
  const still = d.still[b] as { chain: { name: string; p: number[]; q: number[]; s: number[] }[]; bones: { name: string; p: number[]; q: number[]; s: number[] }[]; names: string[] }, sk = c.skeletons[0];
  const nodes = sk.bones.map((x) => x.getTransformNode()).filter(Boolean) as Node[], by = new Map(nodes.map((n) => [bareBoneName(n.name), n] as const)), hips = by.get('Hips')!;
  // the live body's own joints and the nodes over its hips
  const chain: Node[] = still.chain.map((s, k) => { const n = new BABYLON.TransformNode(k ? s.name : 'root', scene); n.position.fromArray(s.p); n.rotationQuaternion = Quaternion.FromArray(s.q); n.scaling.fromArray(s.s); return n; }); chain.forEach((n, k) => { if (k) n.parent = chain[k - 1]; }); hips.parent = chain[chain.length - 1]; const root = chain[0];
  for (const s of still.bones) { const n = by.get(s.name); if (n) { n.position.fromArray(s.p); n.scaling.fromArray(s.s); n.rotationQuaternion = Quaternion.FromArray(s.q); } }
  for (const n of nodes) n.name += '_c1';
  const all = [...chain, hips, ...hips.getDescendants(false)] as Node[], settle = () => { for (const n of all) n.computeWorldMatrix(true); }, order = still.names.map((n) => by.get(n) ?? null), legSet = new Set(LEGS.map((n) => by.get(n)!)), W20 = WATCH.map((n) => by.get(n)!), legs = LEGS.map((n) => by.get(n)!), lf = by.get('LeftFoot')!, rf = by.get('RightFoot')!, lh = by.get('LeftHand')!, rh = by.get('RightHand')!;
  const ball = MeshBuilder.CreateSphere('ball', { diameter: 0.24 }, scene), at = () => (i * NB + b) * W, put = (n: Node, o: number) => { n.rotationQuaternion = new Quaternion(D[o], D[o + 1], D[o + 2], D[o + 3]); };
  const fin = { stop: () => {}, dispose: () => {}, isPlaying: true, name: '', weight: 1, targetedAnimations: [{ target: hips }] }; Object.defineProperty(scene, 'animationGroups', { value: [fin], configurable: true });
  const given = () => { const o = at(); legs.forEach((n, k) => put(n, o + 14 + k * 4)); settle(); };   // (after footUndo's own pass, which runs before the clips)
  const glide = FootGlide.for(scene, sk, root) as unknown as { moved: number[]; modes: string[]; legs: { ankle: Node; s: { drawn?: { x: number; y: number; z: number } } }[] }; let off = 0, offN = 0, offBad = 0, worst = 0; const ang = (n: Node, o: number) => { const q = n.rotationQuaternion!; const k = Math.hypot(D[o], D[o + 1], D[o + 2], D[o + 3]) || 1; return 2 * Math.acos(Math.min(1, Math.abs(q.x * D[o] + q.y * D[o + 1] + q.z * D[o + 2] + q.w * D[o + 3]) / k)) * 180 / Math.PI; };
  // after the glide: everything but the legs, and the hips, as the polish pass found them
  scene.onAfterAnimationsObservable.add(() => {
    const o = at() + 38; hips.position.set(D[o], D[o + 1], D[o + 2]); put(hips, o + 3); order.forEach((n, k) => { if (n && !legSet.has(n)) put(n, o + 7 + k * 4); });
    if (process.env.SEE === `${ids[b]}:${i}` || (process.env.SEE ?? '').split(',').includes(`${ids[b]}:${i}`)) { settle(); quiet(i, glide.modes.join('/'), glide.moved.map((m) => m.toFixed(3)).join(' '), glide.legs.map((l) => { const a = l.ankle.getAbsolutePosition(); return a.asArray().map((v) => v.toFixed(3)).join(',') + ' drawn ' + JSON.stringify(l.s.drawn ?? null); }).join(' | ')); }
    // the control: the glide here against the glide in the game; then what the layers after it did to the leg in the game goes on here too
    const qa = (x: number) => new Quaternion(D[x], D[x + 1], D[x + 2], D[x + 3]).normalize(), G = (k: number) => at() + 49 + NQ * 8 + k * 4, L = (k: number) => at() + 45 + order.indexOf(legs[k]) * 4;
    legs.forEach((n, k) => { const a = ang(n, G(k)); if (i > 400) { off += a; offN++; if (a > 1) offBad++; worst = Math.max(worst, a); } });
    // the game's own replay of a play writes a past pose over the body, legs and hips and all (both legs change after the glide): drawn as it was, and marked
    const far2 = (k: number) => Math.abs(Quaternion.Dot(qa(G(k)), qa(L(k)))) < 0.999, over = (far2(0) || far2(1)) && (far2(3) || far2(4)); past[i * NB + b] = over ? 1 : 0;
    if (over) legs.forEach((n, k) => { n.rotationQuaternion = qa(L(k)); });
    else for (const s3 of [0, 3]) {
      const [h, kn, an] = [legs[s3], legs[s3 + 1], legs[s3 + 2]], far = Math.max(ang(h, G(s3)), ang(kn, G(s3 + 1))) > 5, later = [0, 1].some((k) => qa(G(s3 + k)).multiply(qa(L(s3 + k)).invert()).w ** 2 < 0.99995);
      if (far && later) {   // the leg stands otherwise here than in the game: the plant lock's own solve, to the spot it held there
        const mine = [0, 1, 2].map((k) => legs[s3 + k].rotationQuaternion!.clone()), pose = (o: (k: number) => Quaternion) => { [h, kn, an].forEach((n, k) => { n.rotationQuaternion = o(k); }); settle(); return an.getAbsolutePosition().clone(); };
        const to = pose((k) => qa(L(s3 + k))), m = pose((k) => mine[k]); to.y = m.y; plantLeg(h, kn, an, to, root.forward);   // (basketballTree's plant lock, as it is)
        an.rotationQuaternion = h.rotationQuaternion!.multiply(kn.rotationQuaternion!).invert().multiply(qa(L(s3)).multiply(qa(L(s3 + 1))).multiply(qa(L(s3 + 2)))).normalize();
      } else [h, kn, an].forEach((n, k) => { n.rotationQuaternion = n.rotationQuaternion!.multiply(qa(G(s3 + k)).invert().multiply(qa(L(s3 + k)))).normalize(); });
    }
    const hb = at() + 45 + NQ * 8, h = D[hb + 3] ? order[D[hb + 3] - 1] : null; settle(); ball.setParent(null); ball.position.set(D[hb], D[hb + 1], D[hb + 2]); ball.rotationQuaternion = Quaternion.Identity(); if (h) ball.setParent(h); ball.computeWorldMatrix(true); settle();
    W20.forEach((n, j) => { const p = ((i * NB + b) * NW + j) * 4, q = n.rotationQuaternion!; qb[p] = q.x; qb[p + 1] = q.y; qb[p + 2] = q.z; qb[p + 3] = q.w; });
  });
  scene.onAfterAnimationsObservable.add(given, undefined, true);
  const reaches = (side: string, f: number): boolean => { if (f < 0 || f >= F) return false; const o = (f * NB + b) * W + 45, i0 = order.indexOf(by.get(`${side}Arm`)!) * 4, i1 = order.indexOf(by.get(`${side}ForeArm`)!) * 4, d2 = (k: number) => { let x = 0, m = 0, n = 0; for (let j = 0; j < 4; j++) { const u = D[o + k + j], v = D[o + NQ * 4 + k + j]; x += u * v; m += u * u; n += v * v; } return 2 * Math.acos(Math.min(1, Math.abs(x) / Math.sqrt(m * n || 1))) * 180 / Math.PI; }; return !D[o + NQ * 8 + 3] && Math.max(d2(i0), d2(i1)) > 2 && Math.hypot(D[o + NQ * 8] - D[o - 45], D[o + NQ * 8 + 2] - D[o - 43]) < 1.6; };
  const to = () => { const l = reaches('Left', i), r = reaches('Right', i); return l && r ? 'both' : l ? 'LeftHand' : r ? 'RightHand' : null; };
  const pol = POLISH ? mountAnimPolish({ scene, skeleton: sk, root, ball, tag: 'r', ...(args.includes('free=0') ? {} : { onBall: () => to() !== null, dribbleHand: to }) }) : null; let drawnOff = 0, drawnN = 0;
  // the body's own size, off the player's skin: chest 15 cm to each side and 12 to the front, neck 6.5, head 10 round
  const bn = (n: string) => by.get(n)!.getAbsolutePosition(), inside = (side: string): number => {
    const e = bn(`${side}ForeArm`), w = bn(`${side}Hand`), lo = bn('Spine1'), nk = bn('Neck'), hd = bn('Head'), sd = bn('LeftArm').subtract(bn('RightArm')).normalize(), up = nk.subtract(lo).normalize(), fr = Vector3.Cross(sd, up).normalize(), top = Vector3.Dot(bn(`${side}Arm`).subtract(lo), up), hc = hd.add(up.scale(0.1)), L = Vector3.Distance(e, w); let deep = 0;
    for (const t of [-0.6, -1e-3, 0.25, 0.5, 0.75, 1, 1 + 0.08 / L, 1 + 0.14 / L]) { const p = t < 0 ? Vector3.Lerp(e, bn(`${side}Arm`), -t) : Vector3.Lerp(e, w, t), q = p.subtract(lo), h = Vector3.Dot(q, up), a = Vector3.Dot(q, sd), b = Vector3.Dot(q, fr); if (h > 0 && h < top) deep = Math.max(deep, 0.12 * (1 - Math.hypot(a / 0.15, b / 0.12))); else if (h >= top && h < top + 0.12) deep = Math.max(deep, 0.065 - Math.hypot(a, b)); deep = Math.max(deep, 0.1 - Vector3.Distance(p, hc)); }
    return deep;
  };
  scene.onAfterRenderObservable.add(() => {
    if (CUT && CUT[1] === ids[b] && i >= +CUT[2] && i <= +CUT[3]) { cutStill = still; cut.push({ root: [...root.position.asArray(), ...root.rotationQuaternion!.asArray()], hips: hips.position.asArray(), q: order.flatMap((n) => n ? n.rotationQuaternion!.asArray() : [0, 0, 0, 1]), ball: ball.getAbsolutePosition().asArray() }); }
    const o = (i * NB + b) * K, l = lf.getAbsolutePosition(), r = rf.getAbsolutePosition(), p = root.position, m = root.getWorldMatrix().m; pos.set([p.x, p.y, p.z, Math.atan2(m[8], m[10]), l.x, l.y, l.z, r.x, r.y, r.z, Vector3.Distance(lh.getAbsolutePosition(), ball.getAbsolutePosition()), Vector3.Distance(rh.getAbsolutePosition(), ball.getAbsolutePosition()), D[at() + 48 + NQ * 8], inside('Left'), inside('Right')], o);   // (last: each wrist to the ball as drawn, the bone the ball hangs from, how deep (m) each arm is in the chest, the neck or the head)
    W20.forEach((n, j) => { const x = ((i * NB + b) * NW + j) * 4, q = n.rotationQuaternion!; qd[x] = q.x; qd[x + 1] = q.y; qd[x + 2] = q.z; qd[x + 3] = q.w; const e = at() + 45 + NQ * 4 + order.indexOf(n) * 4; for (let k = 0; k < 4; k++) qr[x + k] = D[e + k]; if (i > 400 && j > 5) { const a = ang(n, e); drawnOff += a; drawnN++; } });
  }, undefined, true);
  for (i = 0; i < F; i++) {
    const o = at(); step = dts[i] || 1e-6; fin.name = clip[i * NB + b] >= 0 ? d.names[clip[i * NB + b]] : '';
    root.position.set(D[o], D[o + 1], D[o + 2]); put(root, o + 3); hips.position.set(D[o + 7], D[o + 8], D[o + 9]); put(hips, o + 10); scene.render();
  }
  quiet(`${ids[b]} control: legs after the glide ${(off / offN).toFixed(2)} deg off the recording on average, over 1 deg in ${(100 * offBad / offN).toFixed(1)}% , at most ${worst.toFixed(0)}; arms and legs as drawn ${(drawnOff / drawnN).toFixed(2)}`); pol?.dispose(); scene.dispose(); engine.dispose();
}
const b64 = (a: Float32Array) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
if (CUT) writeFileSync(CUT[0], JSON.stringify({ from: +CUT[2], still: cutStill, frames: cut }));
writeFileSync(OUT, JSON.stringify({ frames: F, NB, NW, K, watch: WATCH, ids, names: d.names, clipId: [...clip], past: [...past], pos: b64(pos), qd: b64(qd), qb: b64(qb), qr: b64(qr), dt: b64(dts) })); process.exit(0);
