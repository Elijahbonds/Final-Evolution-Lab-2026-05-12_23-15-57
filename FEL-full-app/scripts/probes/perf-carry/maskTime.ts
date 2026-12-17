// lane/perf-carry (KIT-FIT-PLAN 9.5): where a spawn's after-frame fitting spends its CPU, headless (NullEngine, the real kit and mask
// code, the garment sets applied as CharacterLibrary.loadContainer applies them). Prints, per body file: the three steps of
// maskBodySteps (1: the body's skin and the waistband fit; 2: the edge flare and the garments' skins; 3: the mask and the rest) and
// computeBodyMask alone on the same surfaces. Not shipped.
//   npx tsx scripts/probes/perf-carry/maskTime.ts [public/models/candidates/fel-kit-male.glb …]
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ArcRotateCamera, NullEngine, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import type { Mesh, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { applyKit } from '../../../lib/babylon/core/kit';
import { computeBodyMask, isBodyMesh, maskBodySteps, maskSlotOf, skinnedWorld, type MaskSurface } from '../../../lib/babylon/core/bodyMask';
import { applyGarmentSet, garmentSetKnobs, garmentSetsFor, parseGarmentSet } from '../../../lib/babylon/core/kitGarmentSet';
import { CharacterAnimator } from '../../../lib/babylon/anim/CharacterAnimator';
import { registerAuthoredClips } from '../../../lib/babylon/anim/authored';
import { sanitizeImportedGroups } from '../../../lib/babylon/anim/importSanitizer';

const ROOT = resolve(__dirname, '../../..');
const now = () => performance.now();
async function main(): Promise<void> {
  const files = process.argv.slice(2).length ? process.argv.slice(2) : ['public/models/candidates/fel-kit-male.glb', 'public/models/candidates/fel-kit-male.lod1.glb', 'public/models/rivals/ace.glb'];
  const quiet = console.warn; console.warn = () => undefined; console.info = () => undefined;
  const engine = new NullEngine(); const scene = new Scene(engine);
  scene.activeCamera = new ArcRotateCamera('c', -Math.PI / 2, 1.2, 3.2, new Vector3(0, 1, 0), scene);
  scene.metadata = { felTier: 'mobile', felModeId: 'onevone' };
  (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60; scene.useConstantAnimationDeltaTime = true;
  for (const f of files) {
    const c = await SceneLoader.LoadAssetContainerAsync('', `data:model/gltf-binary;base64,${readFileSync(resolve(ROOT, f)).toString('base64')}`, scene, undefined, '.glb');
    for (const u of garmentSetsFor('/' + f.replace(/^public\//, ''), garmentSetKnobs())) applyGarmentSet(c, parseGarmentSet(new Uint8Array(readFileSync(resolve(ROOT, 'public' + u))).buffer));
    for (let rep = 0; rep < 3; rep++) {
      const inst = c.instantiateModelsToScene((x) => `${x}_c${rep}`, false, { doNotInstantiate: true });
      for (const g of inst.animationGroups) g.stop();
      sanitizeImportedGroups(inst.animationGroups);
      const root = inst.rootNodes[0] as TransformNode, sk = inst.skeletons[0];
      const meshes = root.getChildMeshes();
      const animator = new CharacterAnimator(scene, inst.animationGroups);
      registerAuthoredClips(animator, scene, sk, null);
      const t0 = now(); applyKit(meshes, null, 'onevone'); const tKit = now() - t0;
      animator.play('idle_stand', { loop: true, fadeSec: 0, restart: true });
      for (let i = 0; i < 3; i++) scene.render();
      const body = meshes.find((m) => isBodyMesh(m.name.replace(/_c\d+$/, '')) || /^Body/.test(m.name)) as Mesh;
      const it = maskBodySteps(body, meshes); const steps: number[] = [];
      for (;;) { const s = now(); const r = it.next(); steps.push(now() - s); if (r.done) break; }
      // computeBodyMask alone, on the surfaces the mask just measured (tops and shorts un-flared, shoes as flared)
      const bySlot = new Map<string, MaskSurface[]>();
      for (const m of root.getChildMeshes()) {
        const slot = maskSlotOf(m.name); if (!slot || !m.isVisible || !(m as Mesh).skeleton) continue;
        const s = skinnedWorld(m as Mesh, slot === 'shoes' ? undefined : (m as { __felFlare0?: Float32Array }).__felFlare0); const ind = (m as Mesh).getIndices(); if (!s || !ind) continue;
        (bySlot.get(slot) ?? bySlot.set(slot, []).get(slot)!).push({ P: s.P, N: s.N, ind });
      }
      const bs = skinnedWorld(body)!; const mi = body.getVerticesData('matricesIndices')!, mw = body.getVerticesData('matricesWeights')!, bones = body.skeleton!.bones;
      const bbw = (v: number, re: RegExp) => { let w = 0; for (let k = 0; k < 4; k++) if (mw[v * 4 + k] > 0 && re.test(bones[mi[v * 4 + k]]?.name ?? '')) w += mw[v * 4 + k]; return w; };
      const s0 = now(); const res = computeBodyMask({ bodyP: bs.P, bodyN: bs.N, bodyInd: (body.metadata as { felBodyIndices0: number[] }).felBodyIndices0, bodyBoneWeight: bbw, slots: [...bySlot].map(([slot, surfaces]) => ({ slot, surfaces })) }); const tMask = now() - s0;
      console.log(JSON.stringify({ file: f.split('/').pop(), rep, bodyVerts: bs.P.length / 3, applyKitMs: +tKit.toFixed(1), stepsMs: steps.map((x) => +x.toFixed(1)), totalMs: +steps.reduce((a, b) => a + b, 0).toFixed(1), computeBodyMaskMs: +tMask.toFixed(1), hidden: res.hiddenBySlot, tris: [res.trisBefore, res.trisAfter] }));
      root.dispose();
    }
    c.dispose();
  }
  console.warn = quiet;
  scene.dispose(); engine.dispose();
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
