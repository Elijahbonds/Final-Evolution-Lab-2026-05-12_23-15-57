// The form rig (lane/workout-moves, 2026-12-28): a whole exercise loop as plain numbers, every joint's place and turn and the skin's outermost
// points, on the real kit bodies in a NullEngine. rig.ts reads fifteen joints through the scene's own render; a form check needs the soles,
// the palms and the back against the floor, on 942 loops, so this one walks the bones itself (about 40 times quicker, the same place to 0.1 mm:
// form-read.ts --control). The measures are lib/babylon/anim/authored/clipForm.ts.
import { Quaternion, Vector3, VertexBuffer } from '@babylonjs/core';
import type { AnimationGroup, TransformNode } from '@babylonjs/core';
import { bindFrame } from '../../../lib/babylon/anim/bindFrame';
import { FORM_BONES, type FormBody, type FormLoop } from '../../../lib/babylon/anim/authored/clipForm';
import { loadRig, type Body, type Rig } from './rig';

const DIRS: Vector3[] = [];
for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) DIRS.push(new Vector3(x, y, z).normalize());

export interface FormRig { rig: Rig; body: FormBody; loop(g: AnimationGroup): FormLoop }

export async function loadFormRig(body: Body): Promise<FormRig> {
  const rig = await loadRig(body), sk = rig.sk, bf = bindFrame(sk);
  const node = new Map<string, TransformNode>();
  for (const b of sk.bones) { const n = b.getTransformNode(); if (n) node.set(b.name, n); }
  const nodes = FORM_BONES.map((b) => node.get(b)!), hips = node.get('Hips')!, ix = new Map(nodes.map((n, i) => [n, i]));
  const parent = nodes.map((n) => ix.get(n.parent as TransformNode) ?? -1);
  if (parent.slice(1).some((p, i) => p < 0 || p > i)) throw new Error('FORM_BONES must be parent first');
  const top = hips.parent as TransformNode; top.computeWorldMatrix(true);
  const topM = top.getWorldMatrix().clone();
  const bind = nodes.map((n) => bf.bind.get(n)!);
  // forward kinematics on plain numbers: world place and turn of every bone (the frame above the hips carries the importer's mirror and scale)
  const P = nodes.map(() => new Vector3()), Q = nodes.map(() => new Quaternion());
  const fk = (lp: (i: number) => Vector3, lq: (i: number) => Quaternion) => {
    for (let i = 0; i < nodes.length; i++) {
      const p = parent[i];
      if (p < 0) { P[i].copyFrom(lp(i)); Q[i].copyFrom(lq(i)); } else { lp(i).applyRotationQuaternionToRef(Q[p], P[i]); P[i].addInPlace(P[p]); Q[p].multiplyToRef(lq(i), Q[i]); }
    }
  };
  fk((i) => bind[i].p, (i) => bind[i].q);
  const world = (v: Vector3) => Vector3.TransformCoordinates(v, topM);
  // the skin: each vertex belongs to the bone that holds most of it; a bone keeps the outermost ones in 26 directions, in its own frame
  const skin: { bone: number; at: Vector3 }[] = [];
  const show = /^(Body|Kit_shoes_shoes_evo)/;
  const best = new Map<number, Map<number, [number, Vector3]>>();
  const invTop = topM.clone().invert();
  for (const m of rig.scene.meshes) {
    if (!m.skeleton || !m.getTotalVertices() || !(show.test(m.name) || show.test(m.parent?.name ?? ''))) continue;
    const pos = m.getVerticesData(VertexBuffer.PositionKind)!, w = m.getVerticesData(VertexBuffer.MatricesWeightsKind)!, j = m.getVerticesData(VertexBuffer.MatricesIndicesKind)!;
    const mats = m.skeleton.getTransformMatrices(m), wm = m.getWorldMatrix();
    rig.scene.render(); m.skeleton.prepare(true);
    for (let v = 0; v < pos.length / 3; v++) {
      let bi = 0; for (let e = 1; e < 4; e++) if (w[v * 4 + e] > w[v * 4 + bi]) bi = e;
      if (w[v * 4 + bi] < 0.7) continue;   // (skin two bones share follows neither)
      const bone = sk.bones.find((b) => b.getIndex() === j[v * 4 + bi]); const i = bone ? ix.get(bone.getTransformNode()!) : undefined; if (i === undefined) continue;
      const a = new Vector3(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]), out = new Vector3();
      for (let e = 0; e < 4; e++) { const k = w[v * 4 + e]; if (!k) continue; const o = j[v * 4 + e] * 16; out.x += k * (a.x * mats[o] + a.y * mats[o + 4] + a.z * mats[o + 8] + mats[o + 12]); out.y += k * (a.x * mats[o + 1] + a.y * mats[o + 5] + a.z * mats[o + 9] + mats[o + 13]); out.z += k * (a.x * mats[o + 2] + a.y * mats[o + 6] + a.z * mats[o + 10] + mats[o + 14]); }
      const inTop = Vector3.TransformCoordinates(Vector3.TransformCoordinates(out, wm), invTop);
      if (/shoes/.test(m.name) && Math.sign(Vector3.TransformCoordinates(out, wm).x) !== (FORM_BONES[i].startsWith('Left') ? -1 : 1)) continue;   // (about one shoe point in ten is tied to the other foot: the shoe file's own fault, reported)
      const mine = best.get(i) ?? best.set(i, new Map()).get(i)!;
      const local = inTop.subtract(P[i]).applyRotationQuaternion(Quaternion.Inverse(Q[i]));
      DIRS.forEach((d, k) => { const s = Vector3.Dot(d, inTop); const h = mine.get(k); if (!h || s > h[0]) mine.set(k, [s, local]); });
    }
  }
  for (const [i, m] of best) { const seen = new Set<string>(); for (const [, at] of m.values()) { const k = at.asArray().map((x) => x.toFixed(4)).join(); if (!seen.has(k)) { seen.add(k); skin.push({ bone: i, at }); } } }
  skin.sort((a, b) => a.bone - b.bone);
  // the importer's mirror stands on the frame above the hips: a turn is read as where it takes the world's three axes, so the mirror needs no care
  const back = Q.map((q) => Quaternion.Inverse(q)), AX = [Vector3.Right(), Vector3.Up(), new Vector3(0, 0, 1)].map((a) => Vector3.TransformNormal(a, invTop));
  const write = (o: FormLoop, f: number) => {
    nodes.forEach((_, i) => {
      world(P[i]).toArray(o.p, (f * nodes.length + i) * 3);
      const d = Q[i].multiply(back[i]), at = (f * nodes.length + i) * 9;
      AX.forEach((a, c) => { const v = Vector3.TransformNormal(a.applyRotationQuaternion(d), topM); v.normalize(); o.r[at + c] = v.x; o.r[at + 3 + c] = v.y; o.r[at + 6 + c] = v.z; });
    });
    skin.forEach((s, k) => { const w = world(s.at.applyRotationQuaternion(Q[s.bone]).add(P[s.bone])); w.toArray(o.s, (f * skin.length + k) * 3); });
  };
  const blank = (n: number): FormLoop => ({ n, p: new Float32Array(n * nodes.length * 3), r: new Float32Array(n * nodes.length * 9), s: new Float32Array(n * skin.length * 3) });
  const stand = blank(1); write(stand, 0);
  return {
    rig, body: { name: body, stand, skin: skin.map((s) => s.bone) },
    loop(g) {
      const rot = nodes.map((n) => g.targetedAnimations.find((t) => t.target === n && t.animation.targetProperty === 'rotationQuaternion')?.animation);
      const pos = nodes.map((n) => g.targetedAnimations.find((t) => t.target === n && t.animation.targetProperty === 'position')?.animation);
      const N = Math.round(g.to - g.from) + 1, o = blank(N);
      for (let f = 0; f < N; f++) {
        const lp = nodes.map((_, i) => (pos[i] ? (pos[i]!.evaluate(g.from + f) as Vector3).clone() : bind[i].p)), lq = nodes.map((_, i) => (rot[i] ? (rot[i]!.evaluate(g.from + f) as Quaternion).clone() : bind[i].q));
        fk((i) => lp[i], (i) => lq[i]); write(o, f);
      }
      return o;
    },
  };
}
