// workout-moves lane: WHAT THE HANDS HOLD, MEASURED. Every loop that draws gear, with that gear, on both kit bodies, at 24 moments: how far the gear is
// inside the body (its own hands and forearms left out), the bench or the floor (cm), how far a bar tips (degrees), and how far a hand is turned off
// the bar it holds (degrees).   npx tsx scripts/probes/workout-moves/gear.ts <out.json> [part/parts] [clip@gear …]
import fs from 'node:fs';
import { AbstractMesh, Quaternion, Vector3 } from '@babylonjs/core';
import { DEMO_PROPS, PROP_SHAPES, demoFor } from '../../../lib/library/demo';
import { handGear } from '../../../lib/library/heldGearKnob';
import { loadLibraryFiles } from '../../../lib/library/files';
import { bindFrame } from '../../../lib/babylon/anim/bindFrame';
import { boneNode } from '../../../lib/babylon/anim/boneLookup';
import { gearFor, holdOf, mountHeld, type Gear } from '../../../lib/babylon/library/heldGear';
import { loadRig, type Body } from '../library-audit/rig';

type Cap = [string, string, number, number];   // from bone, to bone, radius at each end, m
const CAPS: Cap[] = [['Hips', 'Spine1', 0.12, 0.115], ['Spine1', 'Neck', 0.115, 0.07], ['Neck', 'Head', 0.055, 0.075], ['LeftUpLeg', 'LeftLeg', 0.08, 0.055], ['RightUpLeg', 'RightLeg', 0.08, 0.055],
  ['LeftLeg', 'LeftFoot', 0.052, 0.035], ['RightLeg', 'RightFoot', 0.052, 0.035], ['LeftArm', 'LeftForeArm', 0.05, 0.04], ['RightArm', 'RightForeArm', 0.05, 0.04]];
(async () => {
  const args = process.argv.slice(2), out = args[0], part = args.find((a) => /^\d+\/\d+$/.test(a)) ?? '1/1', only = args.filter((a) => a.includes('@')), [i, n] = part.split('/').map(Number);
  const pairs = only.length ? only : [...new Set(loadLibraryFiles().flatMap((e) => { const d = demoFor(e), g = d && gearFor(d.clip, handGear(e)); return g ? [`${d!.clip}@${g}`] : []; }))].sort().filter((_, k) => k % n === i - 1);
  const res: Record<string, Record<string, [number, string]>> = {};
  for (const body of ['male', 'female'] as Body[]) {
    const { scene, sk, build } = await loadRig(body), bf = bindFrame(sk), held = mountHeld(scene, { root: scene.rootNodes[0] as never, meshes: scene.meshes, skeleton: sk })!;
    const node = new Map([...new Set(CAPS.flatMap(([a, b]) => [a, b])), 'LeftHand', 'RightHand'].map((b) => [b, boneNode(sk, b)!])), P = (b: string) => { const x = node.get(b)!; x.computeWorldMatrix(true); return x.getAbsolutePosition(); };
    for (const pair of pairs) {
      const [clip, gear] = pair.split('@') as [string, Exclude<Gear, null>], g = build(clip); if (!g) continue; held.show(clip, gear);
      const r = (res[pair] ??= {}), worst = (k: string, v: number, at: string) => { if (v > (r[k]?.[0] ?? 0)) r[k] = [+v.toFixed(1), at]; };
      const roots = scene.meshes.filter((m) => /^held_/.test(m.name)), parts = roots.flatMap((m) => m.getChildMeshes()), box = DEMO_PROPS[clip] ? PROP_SHAPES[DEMO_PROPS[clip]] : [];
      for (let k = 0; k < 24; k++) {
        const f = g.from + ((g.to - g.from) * k) / 24, T = `${body} ${((f - g.from) / 30).toFixed(2)}`;
        for (const [nd, b] of bf.bind) { nd.position.copyFrom(b.p); nd.rotationQuaternion = b.q.clone(); }
        for (const ta of g.targetedAnimations) { const v = ta.animation.evaluate(f) as Quaternion | Vector3; if (ta.animation.targetProperty === 'rotationQuaternion') ta.target.rotationQuaternion = (v as Quaternion).clone(); else ta.target.position = (v as Vector3).clone(); }
        scene.onBeforeRenderObservable.notifyObservers(scene);
        const caps = CAPS.map(([a, b, ra, rb]) => ({ n: a, a: P(a).clone(), b: P(b).clone(), ra, rb })), head = P('Head').add(P('Head').subtract(P('Neck')).normalize().scale(0.09));
        const hands = ['LeftHand', 'RightHand'].map((h) => P(h).clone());
        for (const m of parts as AbstractMesh[]) {
          const w = m.computeWorldMatrix(true), pos = m.getVerticesData('position')!, ends = new Set<number>(); for (let v = 0; v < pos.length / 3; v += Math.max(1, Math.floor(pos.length / 3 / 60))) ends.add(v);
          const pts = [...ends].map((v) => Vector3.TransformCoordinates(Vector3.FromArray(pos, v * 3), w));
          if (m.name === 'heldBar' || m.name === 'heldLong') { const a = Vector3.TransformCoordinates(new Vector3(0, -m.getBoundingInfo().boundingBox.extendSize.y, 0), w), b = Vector3.TransformCoordinates(new Vector3(0, m.getBoundingInfo().boundingBox.extendSize.y, 0), w); for (let u = 0; u <= 40; u++) pts.push(Vector3.Lerp(a, b, u / 40)); const d = b.subtract(a); if (m.name === 'heldBar') worst('tilt', (Math.asin(Math.min(1, Math.abs(d.y) / d.length())) * 180) / Math.PI, T); }
          for (const p of pts) {
            worst('floor', -p.y * 100, `${T} ${m.name}`);
            for (const b of box) { const a = b.rx ?? 0, dx = p.x - (b.x ?? 0), dy = p.y - b.y, dz = p.z - b.z, y = dy * Math.cos(a) + dz * Math.sin(a), z = -dy * Math.sin(a) + dz * Math.cos(a); worst('prop', Math.min(b.w / 2 - Math.abs(dx), b.h / 2 - Math.abs(y), b.d / 2 - Math.abs(z)) * 100, `${T} ${m.name}`); }
            if (hands.some((h) => Vector3.Distance(h, p) < 0.17)) continue;   // (what the hand and wrist themselves cover)
            worst('body', (0.10 - Vector3.Distance(p, head)) * 100, `${T} ${m.name} head`);
            for (const c of caps) { const d = c.b.subtract(c.a), u = Math.max(0, Math.min(1, Vector3.Dot(p.subtract(c.a), d) / d.lengthSquared())), q = c.a.add(d.scale(u)); worst('body', (c.ra + (c.rb - c.ra) * u - Vector3.Distance(p, q)) * 100, `${T} ${m.name} ${c.n}`); }
          }
        }
        if ((gear === 'bar' || gear === 'handle') && !holdOf(clip)?.rest) { /* (a bar that lies on the body is not in the fists) */ const bar = parts.find((m) => m.name === 'heldBar')!, ax = Vector3.TransformNormal(new Vector3(0, 1, 0), bar.getWorldMatrix()).normalize(); held.grips().forEach((t, s) => holdOf(clip)?.hands === (s ? 'Left' : 'Right') || worst('turn', (Math.acos(Math.min(1, Math.abs(Vector3.Dot(t, ax)))) * 180) / Math.PI, `${T} ${s ? 'Right' : 'Left'}`)); }
      }
      g.dispose();
    }
    held.dispose();
  }
  fs.writeFileSync(out, JSON.stringify(res)); process.exit(0);
})();
