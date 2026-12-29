// FIGHT-MOVES (lane/fight-moves, 2026-12-28): on which side of a body its Left and Right bones really are, per model, with nothing playing.
// The body faces the way its toes point. No browser. npx tsx scripts/probes/fight-moves/sides.ts [model.glb ...]
import { readFileSync } from 'node:fs';
import { FreeCamera, LoadAssetContainerAsync, NullEngine, Scene, Vector3, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from '../../../lib/babylon/anim/rigNormalize';
async function main() {
  for (const m of process.argv.slice(2).length ? process.argv.slice(2) : ['elijah-meshy.glb', 'fel-hero.glb', 'elijah-hero.glb', 'rivals/umber.glb']) {
    const scene = new Scene(new NullEngine()); new FreeCamera('c', Vector3.Zero(), scene);
    const c = await LoadAssetContainerAsync('data:model/gltf-binary;base64,' + readFileSync(`public/models/${m}`).toString('base64'), scene, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } } as never);
    gateContainerRig(c, m); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
    const at = (n: string): Vector3 => { const t = c.skeletons[0].bones.map((b) => b.getTransformNode()).find((t) => t?.name.replace(/^mixamorig:?/, '') === n) as TransformNode; t.computeWorldMatrix(true); let p: TransformNode | null = t; const up: TransformNode[] = []; while (p) { up.unshift(p); p = p.parent as TransformNode | null; } for (const u of up) u.computeWorldMatrix(true); return t.getAbsolutePosition().clone(); };
    const front = at('RightToeBase').add(at('LeftToeBase')).subtract(at('RightFoot')).subtract(at('LeftFoot')); front.y = 0; front.normalize();
    const right = Vector3.Cross(Vector3.Up(), front);   // left-handed world: up x front = the body's right
    const d = (n: string) => +Vector3.Dot(at(n).subtract(at('Hips')), right).toFixed(2);
    console.log(m.padEnd(20), 'front', front.asArray().map((v) => +v.toFixed(2)).join(','), ' right of the hips by: RightArm', d('RightArm'), ' RightFoot', d('RightFoot'), ' LeftArm', d('LeftArm'));
  }
  process.exit(0);
}
void main();
