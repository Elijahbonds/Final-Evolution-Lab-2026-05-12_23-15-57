// lane/motion-dunks: A RECORDED MINUTE, DRAWN AGAIN. Takes a motion dump (../hoops-anim/anim-ext.mjs with AE_DUMP=1), puts every body's pose from BEFORE the
// polish pass back on the rig frame by frame, runs anim/animPolish over it with the knobs you give, and writes the dump as it would have been drawn. A
// change to the polish pass is measured in half a minute with no browser, on the same frames every time. The ball is not in it (no hand passes).
//   FEEL='{"anim.polishCarryOn":1}' npx tsx scripts/probes/motion-bar/replay.mts <dump.json> <out.json> [body id ...]
// Then pops.py on the result. A body drawn on another build is scaled to it; `fit` is how far its feet are from the recording with the recorded pose (cm).
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as BABYLON from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const imp = async (rel: string) => { const m = await import(pathToFileURL(path.join(APP, rel)).href) as Record<string, unknown>; return (m.default && typeof m.default === 'object' ? { ...(m.default as object), ...m } : m) as Record<string, any>; };
const { FreeCamera, Matrix, NullEngine, Quaternion, Scene, SceneLoader, Vector3 } = ((BABYLON as unknown as { default?: typeof BABYLON }).default ?? BABYLON) as typeof BABYLON;
const { setFeelOverride, setFeelSession, setFeelUser } = await imp('lib/feel-panel/feel.ts'), { mountAnimPolish } = await imp('lib/babylon/anim/animPolish.ts'), { gateContainerRig } = await imp('lib/babylon/anim/rigNormalize.ts'), { boneNode } = await imp('lib/babylon/anim/boneLookup.ts');
setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(JSON.parse(process.env.FEEL ?? '{}'))) setFeelOverride(k, Number(v));
const [IN, OUT, ...ONLY] = process.argv.slice(2), d = JSON.parse(readFileSync(IN, 'utf8')), { frames: F, NB, NW, K, watch, ids } = d;
const f32 = (s: string) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
let step = 1 / 60; const dts = d.dt ? f32(d.dt) : null, qb = f32(d.qb), qd = f32(d.qd), pos = f32(d.pos), raw = readFileSync(path.join(APP, 'public/models/fel-hero.glb')).toString('base64');
for (let b = 0; b < NB; b++) {
  if (ONLY.length && !ONLY.includes(ids[b])) continue;
  const engine = new NullEngine(); (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => step * 1000;
  const scene = new Scene(engine); new FreeCamera('c', new Vector3(0, 1.5, -4), scene);
  const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + raw, scene, undefined, '.glb'); gateContainerRig(c, 'fel-hero.glb'); c.addAllToScene(); for (const g of c.animationGroups) g.stop(); for (const m of c.meshes) m.isVisible = false;
  for (const n of [...c.transformNodes]) n.name += '_c1';   // as on a spawned body in a match: a rule that knows a bone by the end of its name must fail here too
  const sk = c.skeletons[0], root = c.rootNodes[0] as BABYLON.TransformNode, top = root, own = (root.rotationQuaternion ?? Quaternion.Identity()).clone(), own1 = root.scaling.clone(), nodes = watch.map((w: string) => boneNode(sk, w)) as BABYLON.TransformNode[], hips = nodes[0], lf = boneNode(sk, 'LeftFoot'), rf = boneNode(sk, 'RightFoot'), hipRest = hips.position.clone();
  // the model's own root stays the topmost node: the leg solve takes its frame from there (a node over it, and every held foot missed by a centimetre)
  const all = [hips, ...hips.getDescendants(false)] as BABYLON.TransformNode[], settle = () => { top.computeWorldMatrix(true); for (let p = hips.parent as BABYLON.TransformNode | null, ch: BABYLON.TransformNode[] = []; ; p = p.parent as BABYLON.TransformNode | null) { if (!p) { for (const n of ch.reverse()) n.computeWorldMatrix(true); break; } ch.push(p); } for (const n of all) n.computeWorldMatrix(true); };
  const pose = (q: Float32Array, i: number) => { for (let j = 0; j < NW; j++) { const o = ((i * NB + b) * NW + j) * 4; if (Number.isFinite(q[o])) nodes[j].rotationQuaternion = new Quaternion(q[o], q[o + 1], q[o + 2], q[o + 3]); } };
  const place = (i: number, yaw: number) => { const o = (i * NB + b) * K; top.position.set(pos[o], pos[o + 1], pos[o + 2]); top.rotationQuaternion = Quaternion.RotationAxis(Vector3.Up(), pos[o + 3] + yaw).multiply(own); };
  const at = (i: number, k: number) => { const o = (i * NB + b) * K + k; return new Vector3(pos[o], pos[o + 1], pos[o + 2]); };
  const miss = (i: number) => lf.getAbsolutePosition().subtract(rf.getAbsolutePosition()).subtract(at(i, 4).subtract(at(i, 7))).length();
  // which way round this body is drawn, and how big
  let best = { e: Infinity, yaw: 0, mx: 1, s: 1 }; const PROBE = [0.1, 0.25, 0.4, 0.55, 0.7, 0.85].map((x) => Math.floor(x * F));
  for (const yaw of [0, Math.PI]) for (const mx of [1, -1]) for (let s = 0.9; s <= 1.12; s += 0.01) { top.scaling.set(own1.x * mx * s, own1.y * s, own1.z * s); let e = 0; for (const i of PROBE) { place(i, yaw); pose(qd, i); settle(); e += miss(i); } if (e < best.e) best = { e, yaw, mx, s }; }
  top.scaling.set(own1.x * best.mx * best.s, own1.y * best.s, own1.z * best.s);
  const pol = mountAnimPolish({ scene, skeleton: sk, root: top, ball: null, tag: 'r' }); let fit = 0;
  scene.onAfterRenderObservable.add(() => {
    const i = frame, o = (i * NB + b) * K, l = lf.getAbsolutePosition(), r = rf.getAbsolutePosition(); pos[o + 4] = l.x; pos[o + 5] = l.y; pos[o + 6] = l.z; pos[o + 7] = r.x; pos[o + 8] = r.y; pos[o + 9] = r.z;
    pos[o + 14] = pol.debug.feet.map((m: string) => (m === 'locked' ? 1 : m === 'catch' ? 2 : 0)).reduce((a: number, x: number, k: number) => a + x * (k ? 3 : 1), 0);
    nodes.forEach((n, j) => { const p = ((i * NB + b) * NW + j) * 4, q = n.rotationQuaternion!; qd[p] = q.x; qd[p + 1] = q.y; qd[p + 2] = q.z; qd[p + 3] = q.w; });
  }, undefined, true);
  let frame = 0; const inv = new Matrix();
  for (frame = 0; frame < F; frame++) {
    // the hips where they were drawn: the recorded pose on the rig, moved until its feet are on the recorded feet
    place(frame, best.yaw); hips.position.copyFrom(hipRest); pose(qd, frame); settle();
    const off = at(frame, 4).subtract(lf.getAbsolutePosition()).add(at(frame, 7).subtract(rf.getAbsolutePosition())).scale(0.5); (hips.parent as BABYLON.TransformNode).getWorldMatrix().invertToRef(inv);
    hips.position.addInPlace(Vector3.TransformNormal(off, inv)); settle(); fit = Math.max(fit, frame % 60 ? 0 : miss(frame) * 100);
    pose(qb, frame); settle(); step = dts ? dts[frame] : 1 / 60; scene.render();
  }
  console.log(ids[b], 'scale', best.s.toFixed(2), best.mx < 0 ? 'mirrored' : 'as built', 'fit', fit.toFixed(1), 'cm'); scene.dispose(); engine.dispose();
}
const b64 = (a: Float32Array) => Buffer.from(a.buffer).toString('base64');
writeFileSync(OUT, JSON.stringify({ ...d, pos: b64(pos), qd: b64(qd) })); process.exit(0);
