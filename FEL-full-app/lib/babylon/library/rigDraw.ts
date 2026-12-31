// The machine, the cable, the sled or the band an exercise is joined to, drawn round the library's body (lane/workout-moves, 2026-12-31). lib/library/rigs.ts
// says what; this puts it there and carries the moving parts with the body, a frame at a time: a pad on the shoulders, a handle in the fist, a cable from its
// pulley to the hand. Plain shapes, one flat colour each. One exercise is shown at a time, so there is one rig at a time; `show(null)` takes it all away.
import { Color3, MeshBuilder, Quaternion, StandardMaterial, Vector3, type Mesh, type Scene, type Skeleton, type TransformNode } from '@babylonjs/core';
import { findBone } from '../anim/boneLookup';
import type { On, P3, Rig, RigBox, RigLine, Stuff } from '../../library/rigs';

const LOOK: Readonly<Record<Stuff, readonly [number, number, number, number]>> = {   // colour, shine
  frame: [0.24, 0.26, 0.31, 0.10], pad: [0.11, 0.11, 0.13, 0.05], steel: [0.58, 0.60, 0.64, 0.35], iron: [0.10, 0.11, 0.13, 0.10], cable: [0.42, 0.44, 0.48, 0.20], band: [0.86, 0.30, 0.16, 0.04],
  rope: [0.62, 0.56, 0.42, 0.02], stone: [0.45, 0.44, 0.42, 0.02], wood: [0.42, 0.29, 0.18, 0.05], person: [0.36, 0.40, 0.48, 0.05],
};
const THICK: Partial<Record<Stuff, number>> = { cable: 0.006, band: 0.013, rope: 0.012 };
const BONE = { LArm: 'LeftArm', RArm: 'RightArm', LFore: 'LeftForeArm', RFore: 'RightForeArm', LHand: 'LeftHand', RHand: 'RightHand', Hips: 'Hips', LLeg: 'LeftLeg', RLeg: 'RightLeg', LFoot: 'LeftFoot', RFoot: 'RightFoot', Chest: 'Spine2' } as const;
type B = keyof typeof BONE;
const mid = (a: Vector3, b: Vector3) => a.add(b).scaleInPlace(0.5);

export interface RigHandle { show(rig: Rig | null): void; /** where a part of the body is now, in the stage's own metres (the probes read it) */ at(on: On): Vector3; dispose(): void }

/** Null: a body whose bones this does not know. */
export function mountRig(scene: Scene, sk: Skeleton): RigHandle | null {
  const node = {} as Record<B, TransformNode>;
  for (const k of Object.keys(BONE) as B[]) { const n = findBone(sk, BONE[k])?.getTransformNode(); if (!n) return null; node[k] = n; }
  const fresh = () => { const seen = new Set<TransformNode>(); for (const n of Object.values(node)) { const up: TransformNode[] = []; for (let x: TransformNode | null = n; x && !seen.has(x); x = x.parent as TransformNode | null) { up.unshift(x); seen.add(x); } for (const x of up) x.computeWorldMatrix(true); } };
  const p = (k: B) => node[k].getAbsolutePosition().clone();
  /** the middle of the closed hand: on from the wrist along the forearm */
  const fist = (h: B, f: B) => { const w = p(h); return w.addInPlace(w.subtract(p(f)).normalize().scaleInPlace(0.085)); };
  const shin = (k: B, f: B) => { const a = p(k), b = p(f); return a.addInPlace(b.subtractInPlace(a).scaleInPlace(0.86)); };
  const at = (on: On): Vector3 => {
    switch (on) {
      case 'left': return fist('LHand', 'LFore'); case 'right': return fist('RHand', 'RFore'); case 'hands': return mid(fist('LHand', 'LFore'), fist('RHand', 'RFore'));
      case 'footL': return p('LFoot'); case 'footR': return p('RFoot'); case 'feet': return mid(p('LFoot'), p('RFoot'));
      case 'kneeL': return p('LLeg'); case 'kneeR': return p('RLeg'); case 'knees': return mid(p('LLeg'), p('RLeg'));
      case 'shinL': return shin('LLeg', 'LFoot'); case 'shinR': return shin('RLeg', 'RFoot'); case 'shins': return mid(shin('LLeg', 'LFoot'), shin('RLeg', 'RFoot'));
      case 'shoulders': return mid(p('LArm'), p('RArm')); case 'elbows': return mid(p('LFore'), p('RFore')); case 'upperBack': return p('Chest'); case 'hips': return p('Hips');
    }
  };
  let mirror = 1;   // the body's right is +x in the data; the spawned root carries the importer's mirror on the stage and not on the bench rig
  const mats = new Map<Stuff, StandardMaterial>();
  const paint = (s: Stuff) => { let m = mats.get(s); if (!m) { const [r, g, b, k] = LOOK[s]; m = new StandardMaterial(`rig_${s}`, scene); m.diffuseColor = new Color3(r, g, b); m.specularColor = new Color3(k, k, k); mats.set(s, m); } return m; };
  let n = 0; const made: Mesh[] = [];
  const keep = (m: Mesh, of: Stuff) => { m.material = paint(of); m.isPickable = false; made.push(m); return m; };
  const shape = (b: RigBox): Mesh => {
    const name = `rig_${n++}`, m = b.ball ? MeshBuilder.CreateSphere(name, { diameter: b.h, segments: 16 }, scene) : b.hoop ? MeshBuilder.CreateTorus(name, { diameter: b.w, thickness: b.h, tessellation: 28 }, scene)
      : b.up ? MeshBuilder.CreateCylinder(name, { height: b.h, diameter: b.w, tessellation: 32 }, scene) : b.cyl ? MeshBuilder.CreateCylinder(name, { height: b.w, diameter: b.h, tessellation: 24 }, scene) : MeshBuilder.CreateBox(name, { width: b.w, height: b.h, depth: b.d }, scene);
    if (b.hoop) m.scaling.z = b.d / b.w; if (b.cyl) m.rotation.z = Math.PI / 2; else m.rotation.x = b.rx ?? 0;
    m.position.set((b.x ?? 0) * mirror, b.y, b.z); return keep(m, b.of ?? 'frame');
  };
  let rides: { on: On; root: Mesh; lock?: { x?: number; y?: number; z?: number }; aim?: On | P3 }[] = [], lines: { l: RigLine; m: Mesh }[] = [], showing: string | null = null;
  const end = (e: RigLine['to']): Vector3 => (typeof e === 'string' ? at(e) : 'by' in e ? new Vector3(0, e.y, at(e.by).z + e.z) : new Vector3(e[0] * mirror, e[1], e[2]));
  const UP = Vector3.Up();
  const place = () => {
    if (!rides.length && !lines.length) return; fresh();
    for (const r of rides) {
      const q = at(r.on); if (r.lock) { if (r.lock.x !== undefined) q.x = r.lock.x * mirror; if (r.lock.y !== undefined) q.y = r.lock.y; if (r.lock.z !== undefined) q.z = r.lock.z; }
      r.root.position.copyFrom(q); if (r.aim) { const v = end(r.aim).subtractInPlace(q); r.root.rotation.x = Math.atan2(-v.y, v.z); }
    }
    for (const { l, m } of lines) { const a = end(l.from), v = end(l.to).subtractInPlace(a), len = v.length(); m.setEnabled(len > 0.02); if (len <= 0.02) continue; m.position.copyFrom(a).addInPlace(v.scale(0.5)); m.scaling.y = len; Quaternion.FromUnitVectorsToRef(UP, v.scaleInPlace(1 / len), m.rotationQuaternion!); }
  };
  const clear = () => { for (const m of made) m.dispose(); made.length = 0; rides = []; lines = []; };
  const obs = scene.onBeforeRenderObservable.add(place);
  return {
    at: (on) => { fresh(); return at(on); },
    show(rig) {
      const key = rig?.key ?? null; if (key === showing) return; showing = key; clear(); if (!rig) return;
      fresh(); mirror = p('RArm').x < p('LArm').x ? -1 : 1;
      for (const b of rig.still) shape(b);
      rides = rig.ride.map((r) => { const root = MeshBuilder.CreateBox(`rigRoot_${n++}`, { size: 0.001 }, scene); keep(root, 'iron'); for (const b of r.boxes) shape(b).parent = root; return { on: r.on, root, lock: r.lock, aim: r.aim }; });
      lines = rig.lines.map((l) => { const m = keep(MeshBuilder.CreateCylinder(`rig_line_${n++}`, { height: 1, diameter: 2 * (l.r ?? THICK[l.of] ?? 0.02), tessellation: 10 }, scene), l.of); m.rotationQuaternion = new Quaternion(); return { l, m }; });
      place();
    },
    dispose() { scene.onBeforeRenderObservable.remove(obs); clear(); for (const m of mats.values()) m.dispose(); mats.clear(); },
  };
}
