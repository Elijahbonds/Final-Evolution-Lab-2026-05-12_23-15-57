// models-p F11 experiment: spawn the guest kit body, dispose, spawn again, on a NullEngine; print every hair part's box.
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { NullEngine, Scene, ArcRotateCamera, Vector3, SceneLoader } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';

const ROOT = resolve(__dirname, '../../..');
const orig = SceneLoader.LoadAssetContainerAsync.bind(SceneLoader);
(SceneLoader as unknown as { LoadAssetContainerAsync: unknown }).LoadAssetContainerAsync = (rootUrl: string, file: unknown, scene: Scene, ...rest: unknown[]) => {
  if (typeof file === 'string' && `${rootUrl}${file}`.startsWith('/')) {
    const p = resolve(ROOT, 'public', `.${rootUrl}${file}`);
    if (!existsSync(p)) return Promise.reject(new Error(`no file ${p}`));
    return orig('', `data:model/gltf-binary;base64,${readFileSync(p).toString('base64')}`, scene, undefined, '.glb');
  }
  return (orig as (...a: unknown[]) => unknown)(rootUrl, file, scene, ...rest);
};

async function main(): Promise<void> {
  const { CharacterLibrary } = await import('../../../lib/babylon/core/CharacterLibrary');
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.activeCamera = new ArcRotateCamera('c', -Math.PI / 2, 1.2, 3.2, new Vector3(0, 1, 0), scene);
  scene.metadata = { felTier: process.env.TIER ?? 'desktop', felModeId: 'models-p' };
  const read = (label: string, b: { root: unknown; meshes: import('@babylonjs/core').AbstractMesh[]; skeleton: import('@babylonjs/core').Skeleton }) => {
    for (let i = 0; i < 3; i++) scene.render();
    const head = b.skeleton.bones.find((x) => x.name === 'Head');
    const hp = head?.getTransformNode()?.getAbsolutePosition();
    const rows = scene.meshes.filter((m) => /hair/i.test(m.name) && m.isEnabled() && m.isVisible && m.getTotalVertices() > 0).map((m) => {
      m.refreshBoundingInfo({ applySkeleton: true, applyMorph: true });
      const bb = m.getBoundingInfo().boundingBox;
      return { n: m.name, geo: (m as import('@babylonjs/core').Mesh).geometry?.uniqueId, geoUsers: (m as import('@babylonjs/core').Mesh).geometry?.meshes.length, sk: m.skeleton?.uniqueId, mtm: (m as import('@babylonjs/core').Mesh).morphTargetManager?.numTargets ?? 0, minY: +bb.minimumWorld.y.toFixed(3), maxY: +bb.maximumWorld.y.toFixed(3), parent: m.parent?.name };
    });
    console.log(label, 'skel', b.skeleton.uniqueId, 'headY', hp?.y.toFixed(3), JSON.stringify(rows));
  };
  const quiet = console.log; console.warn = () => undefined; console.info = () => undefined;
  console.log = (...a: unknown[]) => { if (!/^(BJS|\[FEL-)/.test(String(a[0]))) quiet(...a); };
  const url = process.env.URL ?? '/models/candidates/fel-kit-male.glb';
  const a = await CharacterLibrary.spawn(scene, url, { role: 'player', modeId: 'models-p' } as never);
  read('spawn1', a as never);
  a.dispose();
  const b = await CharacterLibrary.spawn(scene, url, { role: 'player', modeId: 'models-p' } as never);
  read('spawn2', b as never);
  if (process.env.THIRD) { const c = await CharacterLibrary.spawn(scene, url, { role: 'player', modeId: 'models-p', position: new Vector3(2, 0, 0) } as never); read('spawn3 (b alive)', c as never); }
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
