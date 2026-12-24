// STEP 1 of the clip clean-up (docs/CLEAN-CLIPS.md): every clip a mode's body plays, read off the real body at 60 frames a second.
//   npx tsx scripts/anim/clean/bake-clips.mts <pack> <out.json>        pack: a key of packs.json
// Clips are built exactly as a match builds them (the authored table, the older captures, the owner's moves on trial), with the clean
// clips off. Written per clip: its length, which bones it keys, each bone's own turn per frame and the hips' place; plus the body's rest pose.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as BABYLON from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '../../..');
const imp = async (rel: string) => { const m = await import(pathToFileURL(path.join(APP, rel)).href) as Record<string, unknown>; return (m.default && typeof m.default === 'object' ? { ...(m.default as object), ...m } : m) as Record<string, any>; };   // eslint
const { FreeCamera, NullEngine, Quaternion, Scene, Vector3, SceneLoader } = ((BABYLON as unknown as { default?: typeof BABYLON }).default ?? BABYLON) as typeof BABYLON;
const [packName, OUT] = process.argv.slice(2);
const pack = JSON.parse(readFileSync(path.join(HERE, 'packs.json'), 'utf8')).packs[packName] as { modes: string[]; clips: string; onDemand?: string } | undefined;
if (!pack || !OUT) { console.error('usage: bake-clips.mts <pack in packs.json> <out.json>'); process.exit(2); }
const onlyAt = process.argv.indexOf('--only'), some = onlyAt > 0 ? new RegExp(process.argv[onlyAt + 1]) : null;   // --only <regex>: just these clips of the pack
const want = { test: (n: string) => new RegExp(pack.clips).test(n) && (!some || some.test(n)) }, FPS = 60;
const feel = await imp('lib/feel-panel/feel.ts'); feel.setFeelUser(true); feel.setFeelSession(null); feel.setFeelOverride('anim.cleanClipsOn', 0);
const { registerAuthoredClips, buildAuthoredClip } = await imp('lib/babylon/anim/authored/index.ts');
const { CharacterAnimator } = await imp('lib/babylon/anim/CharacterAnimator.ts');
const { installOpponentMotion } = await imp('lib/babylon/anim/opponentMotion.ts');
const { suiteOfClip } = await imp('lib/babylon/anim/clipScope.ts');
const { gateContainerRig } = await imp('lib/babylon/anim/rigNormalize.ts');
console.info = () => { /* the registry's long lines */ };
const engine = new NullEngine(); const scene = new Scene(engine); new FreeCamera('c', new Vector3(0, 1, -3), scene);
const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(path.join(APP, 'public/models/players/hero-one/hero-one.glb')).toString('base64'), scene, undefined, '.glb');
gateContainerRig(c, 'hero-one'); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
const sk = c.skeletons[0], nodes = sk.bones.map((x) => x.getTransformNode()!), names = nodes.map((n) => n.name);
const bindQ = nodes.map((n) => (n.rotationQuaternion ?? Quaternion.FromEulerVector(n.rotation)).clone()), bindP = nodes.map((n) => n.position.clone());
const r5 = (v: number) => Math.round(v * 1e5) / 1e5, clips: Record<string, unknown> = {};
const read = (base: string, g: BABYLON.AnimationGroup): void => {
  const name = (g.metadata as { own?: boolean } | null)?.own ? `${base}@own` : base;
  if (clips[name] || !want.test(base) || !g.targetedAnimations.length) return;
  const dur = (g.to - g.from) / g.targetedAnimations[0].animation.framePerSecond, N = Math.max(2, Math.round(dur * FPS) + 1), q: number[][] = [], h: number[][] = [];
  const keyed = [...new Set(g.targetedAnimations.map((t) => (t.target as { name: string }).name))], hips = g.targetedAnimations.some((t) => t.animation.targetProperty === 'position');
  for (let f = 0; f < N; f++) {
    const t = (f / (N - 1)) * dur; nodes.forEach((n, i) => { n.rotationQuaternion = bindQ[i].clone(); n.position.copyFrom(bindP[i]); });
    for (const ta of g.targetedAnimations) (ta.target as unknown as Record<string, unknown>)[ta.animation.targetProperty] = (ta.animation.evaluate(g.from + t * ta.animation.framePerSecond) as { clone(): unknown }).clone();
    q.push(nodes.flatMap((n) => { const x = n.rotationQuaternion!; return [r5(x.x), r5(x.y), r5(x.z), r5(x.w)]; })); const p = nodes[names.indexOf('Hips')].position; h.push([r5(p.x), r5(p.y), r5(p.z)]);
  }
  clips[name] = { dur, suite: suiteOfClip(base), keyed, hips, q, h };
};
await (await imp('lib/babylon/anim/ownMoves.ts')).readyOwnMoves(true);
for (const level of [0, 2]) for (const mode of pack.modes) {   // the clips of today, then the owner's own moves (named "<clip>@own")
  feel.setFeelOverride('anim.captureMovesOn', level);
  scene.metadata = { felModeId: mode }; const an = new CharacterAnimator(scene, []); registerAuthoredClips(an, scene, sk); installOpponentMotion(an, scene, sk);
  for (const [n, g] of (an as unknown as { groups: Map<string, BABYLON.AnimationGroup> }).groups) read(n, g);
  for (const [n, g] of an.versions?.all() ?? []) read(n, g);   // a second take of a move: "<clip>~2@own"
}
if (pack.onDemand) {
  scene.metadata = { felModeId: pack.modes[0] }; const src = readFileSync(path.join(APP, 'lib/babylon/anim/authored/index.ts'), 'utf8');
  for (const n of new Set([...src.matchAll(/\['([a-z0-9_]+)',/g)].map((m) => m[1]))) if (n.startsWith(pack.onDemand)) { const an = new CharacterAnimator(scene, []); buildAuthoredClip(an, scene, sk, n); for (const [k, g] of (an as unknown as { groups: Map<string, BABYLON.AnimationGroup> }).groups) read(k, g); }
}
writeFileSync(OUT, JSON.stringify({ fps: FPS, bones: names, parent: nodes.map((n) => names.indexOf((n.parent as { name: string } | null)?.name ?? '')), bindQ: bindQ.map((x) => [x.x, x.y, x.z, x.w]), bindP: bindP.map((p) => [p.x, p.y, p.z]), clips }));
console.log(`${packName}: ${Object.keys(clips).length} clips`); process.exit(0);
