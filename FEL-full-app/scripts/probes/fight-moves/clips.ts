// FIGHT-MOVES ruler (lane/fight-moves, 2026-12-28): every fight clip on a real body, no browser (NullEngine). For each clip: length, the moment
// the striking limb is furthest out in front (the contact), how far out it is, the fastest moment, the lowest point of any bone, how far the
// planted foot drags, and how far the hips pitch (a roll turns over; a crouch does not). The body faces +z.
//   PUBLIC=<app with models> npx tsx scripts/probes/fight-moves/clips.ts [clip,clip]      BODY=fel-hero.glb  JSON=<file>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FreeCamera, LoadAssetContainerAsync, NullEngine, Quaternion, Scene, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from '../../../lib/babylon/anim/rigNormalize';
import { CharacterAnimator } from '../../../lib/babylon/anim/CharacterAnimator';
import { registerAuthoredClips } from '../../../lib/babylon/anim/authored';
import { DODGE_FORM_CLIPS, FIGHT_MOVE_CLIPS } from '../../../lib/babylon/anim/authored/fightMoves';
import { STRIKE_READS } from '../../../lib/babylon/adventure/combat/fightLook';
import { HERO_CAPTURE, installOpponentMotion, variantFor } from '../../../lib/babylon/anim/opponentMotion';

export interface ClipRead { clip: string; group: string; sec: number; limb: string; contactSec: number; reachM: number; fastSec: number; topMps: number; lowestM: number; hipsPitchDeg: number; hipsMinM: number; headMinM: number; dragCm: number; hipsFwdM: number; bones: number }
async function main() {
const PUB = process.env.PUBLIC ?? (existsSync('public/models') ? process.cwd() : '/home/user/wt/smoke/FEL-full-app'), BODY = process.env.BODY ?? 'fel-hero.glb';
const DEFAULT = 'jab,karate_cross,uppercut,high_kick,karate_whirl,roundhouse,karate_typhoon,karate_heavy,karate_hammer,karate_rush,hook,karate_backspin,karate_elbow,karate_spin_elbow,karate_block,karate_parry,karate_guard_impact,karate_hit_react,karate_stagger,karate_roll,karate_evade,karate_lean_dodge,karate_shuffle_left,karate_shuffle_right,karate_idle_stance,karate_guard_step,karate_jump,karate_counter_throw';
const names = (process.argv[2] ?? DEFAULT).split(',');
const scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1.5, -4), scene); scene.metadata = { felModeId: 'adventure' };
const c = await LoadAssetContainerAsync('data:model/gltf-binary;base64,' + readFileSync(join(PUB, 'public/models', BODY)).toString('base64'), scene, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } } as never);
gateContainerRig(c, BODY); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
const sk = c.skeletons[0], roots = c.rootNodes as TransformNode[];
const bind = sk.bones.map((b) => { const n = b.getTransformNode()!; return [n, (n.rotationQuaternion ?? Quaternion.FromEulerVector(n.rotation)).clone(), n.position.clone()] as const; });
const an = new CharacterAnimator(scene, c.animationGroups); registerAuthoredClips(an, scene, sk); installOpponentMotion(an, scene, sk, undefined, HERO_CAPTURE);
const OWN = { ...FIGHT_MOVE_CLIPS, ...DODGE_FORM_CLIPS };
for (const k of Object.keys(OWN)) { const g = OWN[k](scene, sk); if (g) an.register(g); }
const groups = (an as unknown as { groups: Map<string, AnimationGroup> }).groups;
const J = ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase', 'Hips', 'Head', 'Spine2', 'LeftForeArm', 'RightForeArm'];
const nodeOf = new Map(J.map((j) => [j, bind.find(([n]) => n.name.replace(/^mixamorig:?/, '') === j)?.[0]]));
const out: ClipRead[] = [];
const v = (n: TransformNode) => n.getAbsolutePosition();
for (const name of names) {
  const got = variantFor(name, an.clipNames), g = groups.get(got) ?? groups.get(name);
  if (!g) { console.log(name, 'NOT BUILT'); continue; }
  const fps = g.targetedAnimations[0].animation.framePerSecond, sec = (g.to - g.from) / fps, N = Math.max(2, Math.round(sec * 60));
  const P: Record<string, Vector3[]> = {}; for (const j of J) P[j] = [];
  let low = 9, pitch = 0, hipsMin = 9, headMin = 9; const lows: number[] = [];
  for (let f = 0; f <= N; f++) {
    for (const [n, q, p] of bind) { n.rotationQuaternion = q.clone(); n.position.copyFrom(p); }
    for (const ta of g.targetedAnimations) (ta.target as Record<string, unknown>)[ta.animation.targetProperty] = (ta.animation.evaluate(g.from + (f / N) * (g.to - g.from)) as Quaternion).clone();
    for (const r of roots) { r.computeWorldMatrix(true); for (const d of r.getDescendants(false)) (d as TransformNode).computeWorldMatrix?.(true); }
    let l = 9; for (const [n] of bind) l = Math.min(l, v(n).y); lows.push(l); low = Math.min(low, l);
    for (const j of J) P[j].push(v(nodeOf.get(j)!).clone());
    const hy = v(nodeOf.get('Hips')!).y; hipsMin = Math.min(hipsMin, hy); headMin = Math.min(headMin, v(nodeOf.get('Head')!).y);
    const up = v(nodeOf.get('Spine2')!).subtract(v(nodeOf.get('Hips')!)).normalize(); pitch = Math.max(pitch, Math.acos(Math.max(-1, Math.min(1, up.y))) * 57.3);
  }
  const root = roots[0].getAbsolutePosition();
  const planar = (a: Vector3) => Math.hypot(a.x - root.x, a.z - root.z);
  let best = { limb: '', f: 0, d: 0 }, fast = { f: 0, s: 0 };
  for (const j of ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'LeftForeArm', 'RightForeArm']) for (let f = 0; f <= N; f++) { const p = P[j][f]; if (j.includes('Foot') && p.y < 0.35) continue; const d = planar(p) * (p.z - root.z >= -0.1 ? 1 : 0.6); if (d > best.d) best = { limb: j, f, d: planar(p) }; }
  if (best.limb) for (let f = 1; f <= N; f++) { const s = Vector3.Distance(P[best.limb][f], P[best.limb][f - 1]) * (N / sec); if (s > fast.s) fast = { f, s }; }
  if (process.env.CURVES) for (const j of ['LeftHand', 'RightHand', ...(/elbow/.test(name) ? ['LeftForeArm', 'RightForeArm'] : []), ...(/kick|house|whirl|typhoon|spin/.test(name) ? ['LeftFoot', 'RightFoot'] : [])]) console.log(name.padEnd(16), j.padEnd(9), P[j].map((p, f) => f % 2 ? null : `${((f / N) * sec).toFixed(2)}:${(p.z - root.z).toFixed(2)}/${p.y.toFixed(1)}`).filter(Boolean).join(' '));
  if (process.env.STICKS) {   // every bone's place, 13 moments: sticks.py draws them (side and front)
    const par = bind.map(([n]) => bind.findIndex(([m]) => m === n.parent)), frames: number[][][] = [];
    for (let k = 0; k <= 12; k++) {
      for (const [n, q, p] of bind) { n.rotationQuaternion = q.clone(); n.position.copyFrom(p); }
      for (const ta of g.targetedAnimations) (ta.target as Record<string, unknown>)[ta.animation.targetProperty] = (ta.animation.evaluate(g.from + (k / 12) * (g.to - g.from)) as Quaternion).clone();
      for (const r of roots) { r.computeWorldMatrix(true); for (const d of r.getDescendants(false)) (d as TransformNode).computeWorldMatrix?.(true); }
      frames.push(bind.map(([n]) => { const p = v(n); return [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)]; }));
    }
    writeFileSync(join(process.env.STICKS, `${name}.json`), JSON.stringify({ name, sec, par, names: bind.map(([n]) => n.name), frames }));
  }
  let drag = 0; for (const s of ['Left', 'Right']) { let d = 0; for (let f = 1; f <= N; f++) { const a = P[`${s}ToeBase`][f - 1], b = P[`${s}ToeBase`][f]; if (a.y < 0.06 && b.y < 0.06) d += Math.hypot(b.x - a.x, b.z - a.z); } drag = Math.max(drag, d); }
  const r = (x: number, k = 2) => +x.toFixed(k);
  const read = STRIKE_READS[name];   // where the striking limb points at the clip's contact, against the way the body faces (deg, + = the body's right)
  if (read) { const p = P[read.limb][Math.round((read.contactSec / sec) * N)]; console.log('BEARING', name.padEnd(18), read.limb.padEnd(12), r(Math.atan2(p.x - root.x, p.z - root.z) * 57.3, 0), 'out', r(planar(p))); }
  out.push({ clip: name, group: g.name, sec: r(sec, 3), limb: best.limb, contactSec: r((best.f / N) * sec, 3), reachM: r(best.d), fastSec: r((fast.f / N) * sec, 3), topMps: r(fast.s, 1), lowestM: r(low, 3), hipsPitchDeg: r(pitch, 0), hipsMinM: r(hipsMin), headMinM: r(headMin), dragCm: r(drag * 100, 0), hipsFwdM: r(Math.max(...P.Hips.map((p) => p.z - root.z))), bones: g.targetedAnimations.length });
}
console.table(out);
if (process.env.JSON) writeFileSync(process.env.JSON, JSON.stringify(out, null, 1));
process.exit(0);
}
void main();
