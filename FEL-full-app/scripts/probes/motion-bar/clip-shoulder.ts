// lane/motion-3v3-2: how far each upper arm is turned against the chest over a clip, on the player's body at 60 frames a second.
//   npx tsx scripts/probes/motion-bar/clip-shoulder.ts <clip,clip,...> [trace=1] [hinge=1] [knob=value ...]
// mended=1: with the mended clips (anim.shoulderClipsOn), mended=2: with the arms drawn again (anim.armClipsOn).  cut=<out prefix>: also every frame's joints, for film-again.mjs.
// total: the whole turn of the arm from where it hangs in the rest pose, against the chest. twist: the part about the arm's own length (the rest is the swing that
// points it). hinge=1: as the game draws it, after its own last arm layer (motionLayers.applyHinges) has rolled the arm onto the elbow's hinge. fore: the same twist of the forearm against the upper arm. The twist is what wrings a sleeve; a shoulder has about 90 degrees either way, a forearm 90.
import { readFileSync, writeFileSync } from 'node:fs';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, Vector3, type AnimationGroup, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../../lib/feel-panel/feel';
import { CharacterAnimator } from '../../../lib/babylon/anim/CharacterAnimator';
import { registerAuthoredClips } from '../../../lib/babylon/anim/authored';
import { installOpponentMotion } from '../../../lib/babylon/anim/opponentMotion';
import { sanitizeImportedGroups } from '../../../lib/babylon/anim/importSanitizer';
import { boneNode } from '../../../lib/babylon/anim/boneLookup';
import { ARM_PACK, SHOULDER_PACK, cleanerFor, setCleanPack } from '../../../lib/babylon/anim/cleanClips';
import { MotionLayers } from '../../../lib/babylon/anim/motionLayers';
const [clips = 'bball_hook', ...kv] = process.argv.slice(2);
const DEG = 180 / Math.PI, turn = (q: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(q.w))) * DEG;
/** The part of q about the axis v, -180 to 180. */
const about = (q: Quaternion, v: Vector3) => { const s = q.w < 0 ? -1 : 1, a = 2 * Math.atan2(s * (q.x * v.x + q.y * v.y + q.z * v.z), s * q.w) * DEG; return a > 180 ? a - 360 : a; };
async function main(): Promise<void> {
  const trace = kv.includes('trace=1'), hinge = kv.includes('hinge=1'); setFeelUser(true); setFeelSession(null); for (const p of kv) { const [k, v] = p.split('='); if (!['trace', 'hinge', 'mended', 'cut', 'scene'].includes(k)) setFeelOverride(k, Number(v)); }
  const engine = new NullEngine(), scene = new Scene(engine); new FreeCamera('c', new Vector3(0, 1, -3), scene); console.info = () => {}; const log = console.log; console.warn = () => {};
  const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + readFileSync('public/models/fel-hero.glb').toString('base64'), scene, undefined, '.glb');
  for (const g of r.animationGroups) g.stop(); const sk = r.skeletons[0]; sanitizeImportedGroups(r.animationGroups);
  const A = new CharacterAnimator(scene, r.animationGroups), cut = kv.find((x) => x.startsWith('cut='))?.slice(4);
  if (!kv.includes('scene=0')) scene.metadata = { felModeId: 'onevone' };
  if (kv.includes('mended=1')) { setFeelOverride('anim.shoulderClipsOn', 1); setCleanPack(SHOULDER_PACK, JSON.parse(readFileSync('public/models/clips/clean/shoulder.json', 'utf8'))); A.refine = await cleanerFor(scene, sk); }
  if (kv.includes('mended=2')) { setFeelOverride('anim.armClipsOn', 1); setCleanPack(ARM_PACK, JSON.parse(readFileSync('public/models/clips/clean/arms.json', 'utf8'))); A.refine = await cleanerFor(scene, sk); }
  registerAuthoredClips(A, scene, sk, null); installOpponentMotion(A, scene, sk, null);
  const n = (b: string) => boneNode(sk, b)!, S2 = ['Left', 'Right'] as const;
  // bind turns from the skin itself, so no clip or rest pose that ran before can move the zero
  const world = (b: string) => { const x = sk.bones[sk.getBoneIndexByName(n(b).name)] ?? sk.bones.find((y) => y.getTransformNode() === n(b))!; const m = x.getAbsoluteInverseBindMatrix().clone().invert(); const q = new Quaternion(); m.decompose(undefined, q); return q; };
  const rest = Object.fromEntries(S2.flatMap((s) => [[`${s}Arm`, world('Spine2').invert().multiply(world(`${s}Arm`))], [`${s}ForeArm`, world(`${s}Arm`).invert().multiply(world(`${s}ForeArm`))]]));
  const live = (b: string) => { let q = Quaternion.Identity(); const stop = b.endsWith('ForeArm') ? n(b).parent : n('Spine2'); for (let x: TransformNode | null = n(b); x && x !== stop; x = x.parent as TransformNode | null) q = x.rotationQuaternion!.multiply(q); return q; };
  const layers = hinge ? MotionLayers.forBody(sk) : null; let stamp = 0;
  for (const clip of clips.split(',')) { stamp += 10;
    const g = (A as unknown as { groups: Map<string, AnimationGroup> }).groups.get(clip); if (!g) { log(clip, 'not on this body'); continue; }
    const fps = g.targetedAnimations[0].animation.framePerSecond, sec = (g.to - g.from) / fps, top: Record<string, [number, number]> = {}, step: Record<string, number> = {}; let last: Record<string, Quaternion> = {}; const all = sk.bones.map((x) => x.getTransformNode()!).filter(Boolean), kept: unknown[] = [];
    for (let f = 0; f <= Math.round(sec * 60); f++) {
      for (const t of g.targetedAnimations) (t.target as Record<string, unknown>)[t.animation.targetProperty] = (t.animation.evaluate(g.from + Math.min(sec, f / 60) * fps) as { clone(): unknown }).clone();
      layers?.applyHinges(1 / 60, ++stamp);
      if (cut) kept.push({ root: [0, 0, 0, 0, 0, 0, 1], hips: n('Hips').position.asArray(), q: all.flatMap((x) => x.rotationQuaternion!.asArray()), ball: null });
      const row: string[] = [], q: Record<string, Quaternion> = {};
      for (const s of S2) { const a = rest[`${s}Arm`].clone().invert().multiply(live(`${s}Arm`)), e = rest[`${s}ForeArm`].clone().invert().multiply(live(`${s}ForeArm`)), ax = n(`${s}ForeArm`).position.clone().normalize(), fx = n(`${s}Hand`).position.clone().normalize();
        for (const [k, v] of [['total', turn(a)], ['twist', about(a, ax)], ['fore', about(e, fx)]] as const) { const id = `${s} ${k}`; if (!top[id] || Math.abs(v) > Math.abs(top[id][0])) top[id] = [v, f]; row.push(v.toFixed(0).padStart(5)); }
        for (const b of ['Arm', 'ForeArm']) { q[s + b] = n(s + b).rotationQuaternion!.clone(); const p = last[s + b]; if (p) step[s + b] = Math.max(step[s + b] ?? 0, turn(p.clone().invert().multiply(q[s + b]))); } row.push('|'); }
      last = q; if (trace) log(String(f).padStart(4), ...row);
    }
    if (cut) writeFileSync(`${cut}-${clip}.json`, JSON.stringify({ from: 0, still: null, names: all.map((x) => x.name.replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '')), frames: kept }));
    log(clip.padEnd(26), sec.toFixed(2) + 's', ...S2.map((s) => `${s}: total ${top[`${s} total`][0].toFixed(0)}@${top[`${s} total`][1]} twist ${top[`${s} twist`][0].toFixed(0)}@${top[`${s} twist`][1]} fore ${top[`${s} fore`][0].toFixed(0)}@${top[`${s} fore`][1]} most a frame ${step[`${s}Arm`].toFixed(0)}/${step[`${s}ForeArm`].toFixed(0)}  `));
  }
}
void main().then(() => process.exit(0));
