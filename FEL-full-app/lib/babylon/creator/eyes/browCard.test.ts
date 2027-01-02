// lane/brow-fix: a forge rival's brows ride in a second node named `eyes` on a material named `eyes`. When a look's eyes were drawn on such a body
// (the Dunk Contest's opponent on a phone), the eye picture went on the brows too: a second pair of eyes over gray brows.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { NullEngine, Scene, SceneLoader, type AbstractMesh, type PBRMaterial } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { eyeParams } from './eyeTexture';
import { applyEyes, eyeTextureOf, isBrowCard, isEyeMesh } from './renderEyes';

const RIVALS = 'public/models/rivals', names = readdirSync(RIVALS).filter((f) => /^[a-z]+\.glb$/.test(f)).map((f) => f.slice(0, -4));
async function load(file: string) {
  const scene = new Scene(new NullEngine()), quiet = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const c = await SceneLoader.LoadAssetContainerAsync('', `data:model/gltf-binary;base64,${readFileSync(file).toString('base64')}`, scene); quiet.mockRestore();
  const inst = c.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true }), root = inst.rootNodes[0] as never as { getChildMeshes(): AbstractMesh[] };
  return { scene, root: root as never, eyes: root.getChildMeshes().filter((m) => m.material && isEyeMesh(m)) };
}
const picture = (m: AbstractMesh) => (m.material as PBRMaterial).albedoTexture;

describe('a rival\'s brows are not eyes', () => {
  it('all 24 are here', () => expect(names).toHaveLength(24));
  it.each(names)('%s: one brow card and one pair of eyeballs, told apart in every file that has them; only the eyeballs take the drawn eyes', async (k) => {
    for (const f of [`${k}.glb`, `${k}.lod1.glb`, `${k}.lod2.glb`]) {
      const b = await load(`${RIVALS}/${f}`); expect(b.eyes.map(isBrowCard).sort(), f).toEqual([false, true]);
      const brow = b.eyes.find(isBrowCard)!, ball = b.eyes.find((m) => !isBrowCard(m))!, own = brow.material, was = picture(brow); expect(!!was, f).toBe(true);
      applyEyes({ root: b.root, meshes: b.eyes }, eyeParams('#5B3A1E', undefined), false);
      // (asked as yes or no: a failing toBe would print the whole scene and run the worker out of memory)
      expect({ file: f, eyeballsDrawn: picture(ball) === eyeTextureOf(b.root), browKeepsItsMaterial: brow.material === own, browKeepsItsPicture: picture(brow) === was })
        .toEqual({ file: f, eyeballsDrawn: true, browKeepsItsMaterial: true, browKeepsItsPicture: true });
      // a look without a head still hides both
      applyEyes({ root: b.root, meshes: b.eyes }, eyeParams('#5B3A1E', undefined), true); expect(b.eyes.map((m) => m.isVisible), f).toEqual([false, false]);
      b.scene.dispose();
    }
  }, 60_000);
  it.each(['candidates/fel-kit-male.glb', 'candidates/fel-kit-female.glb', 'candidates/fel-kit-male.mobile.glb', 'candidates/fel-kit-female.mobile.glb'])('a player\'s own eyes are drawn as before (%s)', async (f) => {
    expect(existsSync(`public/models/${f}`)).toBe(true); const b = await load(`public/models/${f}`); expect(b.eyes.length).toBeGreaterThan(0);
    applyEyes({ root: b.root, meshes: b.eyes }, eyeParams('#5B3A1E', undefined), false); for (const m of b.eyes) expect(picture(m) === eyeTextureOf(b.root)).toBe(true); b.scene.dispose();
  }, 60_000);
});
