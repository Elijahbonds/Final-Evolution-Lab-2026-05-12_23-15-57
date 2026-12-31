// lane/bat-elbow: where the batter's two arms are in the stance and the swing, seen from his own chest, 60 frames a second, on him and her.
//   npx tsx scripts/probes/motion-bar/bat-arms.ts [on=1] [every=3] [file=<body.glb>] [clip=baseball_swing] [cut=<out prefix>]
// For each arm: which way the upper arm points (in: toward the other shoulder, fwd: to the front of the chest, up), how deep the arm goes into the chest (cm, an oval of the
// body's own shoulder width), the elbow's angle, the twist of the upper arm against the chest and the most it turns in a frame. on=1: with anim.batElbowOn.
import { readFileSync, writeFileSync } from 'node:fs';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, Vector3, type AnimationGroup, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../../lib/feel-panel/feel';
import { buildBatStance, buildBatSwing } from '../../../lib/babylon/anim/authored/baseball';
import { gateContainerRig } from '../../../lib/babylon/anim/rigNormalize';
import { boneNode } from '../../../lib/babylon/anim/boneLookup';
const kv = Object.fromEntries(process.argv.slice(2).map((x) => x.split('='))), DEG = 180 / Math.PI, S2 = ['Left', 'Right'] as const, EVERY = Number(kv.every ?? 99);
const about = (q: Quaternion, v: Vector3) => { const s = q.w < 0 ? -1 : 1, a = 2 * Math.atan2(s * (q.x * v.x + q.y * v.y + q.z * v.z), s * q.w) * DEG; return a > 180 ? a - 360 : a; };
async function one(file: string): Promise<void> {
  const log = console.log; console.info = () => {}; console.warn = () => {}; setFeelUser(true); setFeelSession(null); setFeelOverride('anim.batElbowOn', kv.on === '1' ? 1 : 0);
  const scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene); scene.metadata = { felModeId: 'baseball' };
  const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public/models/${file}`).toString('base64'), scene, undefined, '.glb'); gateContainerRig(c, file); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
  const sk = c.skeletons[0], n = (b: string) => boneNode(sk, b)!, all = sk.bones.map((x) => x.getTransformNode()!).filter(Boolean), bind = all.map((x) => ({ x, p: x.position.clone(), q: x.rotationQuaternion!.clone() }));
  const top = (() => { let x = n('Hips') as TransformNode; while (x.parent) x = x.parent as TransformNode; return x; })(), walk = (x: TransformNode): void => { x.computeWorldMatrix(true); for (const k of x.getChildTransformNodes(true)) walk(k); }, at = (b: string) => n(b).getAbsolutePosition().clone();
  walk(top); const inv = n('Spine2').getWorldMatrix().clone().invert(), right = at('RightArm').subtract(at('LeftArm')); right.y = 0; const wide = right.length() / 2; right.normalize(); const toe = at('LeftToeBase').subtract(at('LeftFoot')); toe.y = 0; let front = Vector3.Cross(right, Vector3.Up()).normalize(); if (Vector3.Dot(front, toe) < 0) front = front.scale(-1);
  const axes = [right, front, Vector3.Up()].map((v) => Vector3.TransformNormal(v, inv)), mid = Vector3.TransformCoordinates(at('LeftArm').add(at('RightArm')).scale(0.5), inv), rest: Record<string, Quaternion> = {};
  const live = (b: string) => { let q = Quaternion.Identity(); for (let x: TransformNode | null = n(b); x && x !== n('Spine2'); x = x.parent as TransformNode | null) q = x.rotationQuaternion!.multiply(q); return q; }; for (const s of S2) rest[s] = live(`${s}Arm`);
  for (const [name, make] of [['baseball_stance', buildBatStance], ['baseball_swing', buildBatSwing]] as const) { if (kv.clip && kv.clip !== name) continue;
    const g = make(scene, sk) as AnimationGroup, fps = g.targetedAnimations[0].animation.framePerSecond, sec = (g.to - g.from) / fps, max: Record<string, number> = {}, last: Record<string, Quaternion> = {}, kept: unknown[] = [];
    log(`${file} ${name} ${sec.toFixed(2)} s`); const hands: number[][] = [];
    for (let f = 0; f <= Math.round(sec * 60); f++) {
      for (const b of bind) { b.x.position.copyFrom(b.p); b.x.rotationQuaternion!.copyFrom(b.q); } for (const t of g.targetedAnimations) (t.target as Record<string, unknown>)[t.animation.targetProperty] = (t.animation.evaluate(g.from + Math.min(sec, f / 60) * fps) as { clone(): unknown }).clone(); walk(top);
      const m = n('Spine2').getWorldMatrix(), ax = axes.map((v) => Vector3.TransformNormal(v, m).normalize()), o = Vector3.TransformCoordinates(mid, m), seen = (p: Vector3) => { const d = p.subtract(o); return ax.map((a) => Vector3.Dot(d, a)); }, row: string[] = [];
      for (const s of S2) { const sh = at(`${s}Arm`), el = at(`${s}ForeArm`), wr = at(`${s}Hand`), d = el.subtract(sh).normalize(), dir = ax.map((a) => Vector3.Dot(a, d)), sign = s === 'Left' ? 1 : -1; let deep = 0;
        for (const [a, b, r, from] of [[sh, el, 0.045, 0.45], [el, wr, 0.035, 0]] as const) for (let k = from; k <= 1; k += 0.1) { const [x, z, y] = seen(Vector3.Lerp(a, b, k)); if (y > 0.05 || y < -0.42) continue; const e = Math.hypot(x / (wide * 0.92), (z - 0.01) / 0.115); if (e < 1.6) deep = Math.max(deep, (1 - e) * 0.115 + r); }
        const q = live(`${s}Arm`), tw = about(rest[s].clone().invert().multiply(q), n(`${s}ForeArm`).position.clone().normalize()), bend = Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(sh.subtract(el).normalize(), wr.subtract(el).normalize())))) * DEG, qa = n(`${s}Arm`).rotationQuaternion!.clone(), p = last[s], st = p ? 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(p, qa)))) * DEG : 0; last[s] = qa;
        for (const [k, v] of [['in', dir[0] * sign], ['deep', deep * 100], ['twist', Math.abs(tw)], ['step', st]] as const) max[`${s} ${k}`] = Math.max(max[`${s} ${k}`] ?? -9, v); max[`${s} fwd`] = Math.min(max[`${s} fwd`] ?? 9, dir[1]);
        row.push(`${s[0]} in ${(dir[0] * sign).toFixed(2)} fwd ${dir[1].toFixed(2)} up ${dir[2].toFixed(2)} deep ${(deep * 100).toFixed(1)} bend ${bend.toFixed(0)} twist ${tw.toFixed(0)}`); }
      const hq = S2.flatMap((s) => { const w = n(`${s}Hand`).getWorldMatrix().m; return [0, 1, 2, 4, 5, 6, 12, 13, 14].map((i) => w[i]); }); hands.push(hq);
      kept.push({ root: [0, 0, 0, 0, 0, 0, 1], hips: n('Hips').position.asArray(), q: all.flatMap((x) => x.rotationQuaternion!.asArray()), ball: null }); if (f % EVERY === 0) log(String(f).padStart(4), row.join(' | '));
    }
    log('   ', Object.entries(max).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ')); for (const b of bind) { b.x.position.copyFrom(b.p); b.x.rotationQuaternion!.copyFrom(b.q); }
    if (kv.cut) writeFileSync(`${kv.cut}-${name}-${file.replace(/\W+/g, '_')}.json`, JSON.stringify({ names: all.map((x) => x.name.replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, '')), hands, frames: kept }));
  }
}
void (async () => { for (const f of kv.file ? [kv.file] : ['candidates/fel-kit-male.glb', 'candidates/fel-kit-female.glb', 'fel-hero.glb']) await one(f); })().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
