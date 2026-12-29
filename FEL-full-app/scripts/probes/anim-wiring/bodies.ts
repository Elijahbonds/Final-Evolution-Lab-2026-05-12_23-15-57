// EVERY CLIP ON EVERY KIND OF BODY (lane/anim-wiring): each shipped rig, gated as a spawn gates it, asked to build every authored clip.
//   npx tsx scripts/probes/anim-wiring/bodies.ts <glb under public/models> …
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { installShims, PUBLIC } from './shims';
async function main(): Promise<void> {
  installShims(); console.info = console.debug = () => undefined; console.warn = () => undefined; console.error = () => undefined;
  const { NullEngine, Scene, FreeCamera, Vector3, LoadAssetContainerAsync } = await import('@babylonjs/core'); await import('@babylonjs/loaders/glTF');
  const { gateContainerRig } = await import('../../../lib/babylon/anim/rigNormalize');
  const { CharacterAnimator } = await import('../../../lib/babylon/anim/CharacterAnimator');
  const { authoredBuilders } = await import('../../../lib/babylon/anim/authored') as any;
  const { variantFor } = await import('../../../lib/babylon/anim/opponentMotion'); void variantFor;
  for (const f of process.argv.slice(2)) {
    const t0 = Date.now(), engine = new NullEngine(), scene = new Scene(engine); new FreeCamera('c', new Vector3(0, 1, -4), scene);
    try {
      const c = await LoadAssetContainerAsync('data:model/gltf-binary;base64,' + readFileSync(join(PUBLIC, 'models', f)).toString('base64'), scene, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } } as any);
      gateContainerRig(c, f); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
      const sk = c.skeletons[0]; const an = new CharacterAnimator(scene, c.animationGroups); void an;
      const bad: string[] = []; let n = 0;
      for (const [name, build] of authoredBuilders(scene, sk)) {
        n++; let g: any = null; try { g = build(); } catch (e) { bad.push(`${name}!${(e as Error).message.slice(0, 40)}`); continue; }
        const nan = g?.targetedAnimations?.some((t: any) => t.animation.getKeys().some((k: any) => Object.values(k.value).some((v) => typeof v === 'number' && !Number.isFinite(v))));
        if (!g || !g.targetedAnimations.length || g.to <= g.from || nan) bad.push(name + (nan ? '!NaN' : '')); g?.dispose();
      }
      process.stdout.write(`${f}: bones ${sk.bones.length}, ${n - bad.length}/${n} clips, ${((Date.now() - t0) / 1000).toFixed(1)} s ${bad.slice(0, 20).join(' ')}\n`);
    } catch (e) { process.stdout.write(`${f}: ${(e as Error).message.slice(0, 200)}\n`); }
    scene.dispose(); engine.dispose();
  }
  process.exit(0);
}
void main();
