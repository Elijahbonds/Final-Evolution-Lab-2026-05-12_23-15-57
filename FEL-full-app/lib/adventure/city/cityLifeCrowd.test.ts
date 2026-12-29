// lane/city-c8: the life's crowds clone their blocks without the body's animation (VAT) manager (crowdStands `shareVat`).
// Mesh.clone deep-copies the manager, and the copy's RawTexture.clone allocates a fresh float texture and then drops it for the
// shared one: about 0.17 MB of GPU memory per block that nothing frees. Measured on the phone rig with the life's people at the
// Commons Courts: the `city` row's texture read 88.18 MB against 87.84 MB without them.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BakedVertexAnimationManager, Constants, MeshBuilder, NullEngine, RawTexture, Scene, Texture, type Mesh } from '@babylonjs/core';

const vatScene = (): { scene: Scene; body: Mesh; manager: BakedVertexAnimationManager; dispose(): void } => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const body = MeshBuilder.CreateBox('body', { size: 1 }, scene);
  const tex = RawTexture.CreateRGBATexture(new Float32Array(8 * 4 * 4), 8, 4, scene, false, false, Texture.NEAREST_NEAREST, Constants.TEXTURETYPE_FLOAT);
  const manager = new BakedVertexAnimationManager(scene);
  manager.texture = tex;
  body.bakedVertexAnimationManager = manager;
  return { scene, body, manager, dispose: () => { scene.dispose(); engine.dispose(); } };
};

describe('the life crowds clone their blocks without copying the body animation texture', () => {
  it('CONTROL: a plain Mesh.clone deep-copies the VAT manager and its texture', () => {
    const { scene, body, manager, dispose } = vatScene();
    const before = scene.textures.length;
    const clone = body.clone('block', null, true) as Mesh;
    expect(clone.bakedVertexAnimationManager).toBeTruthy();
    expect(clone.bakedVertexAnimationManager).not.toBe(manager);
    expect(clone.bakedVertexAnimationManager!.texture).not.toBe(manager.texture);
    expect(scene.textures.length).toBe(before + 1);
    dispose();
  });

  it('with the manager detached while cloning (shareVat) no texture is copied, and the body keeps its own', () => {
    const { scene, body, manager, dispose } = vatScene();
    const before = scene.textures.length;
    body.bakedVertexAnimationManager = null;
    const clone = body.clone('block', null, true) as Mesh;
    body.bakedVertexAnimationManager = manager;
    expect(clone.bakedVertexAnimationManager ?? null).toBeNull();
    expect(scene.textures.length).toBe(before);
    expect(body.bakedVertexAnimationManager).toBe(manager);
    clone.bakedVertexAnimationManager = manager;   // what the block then wears, as before
    expect(clone.bakedVertexAnimationManager.texture).toBe(manager.texture);
    dispose();
  });

  // lane/perf-carry (2026-12-17): this pin said "no other crowd does" while only the city's life crowds asked. The behaviour changed
  // on purpose (FEEL-PANEL city-c8: "passing shareVat: true there is one line each"): every other caller now asks through the
  // crowd.shareVat switch. The pin is updated to the new truth, not relaxed: each caller must pass it, and the switch must exist.
  it('crowdStands detaches it only when asked; the life view asks; every other crowd asks through crowd.shareVat', () => {
    const strip = (s: string): string => s.replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
    const stands = strip(readFileSync(join(__dirname, '../../babylon/visual/crowd/crowdStands.ts'), 'utf8'));
    expect(stands).toMatch(/const vat = opts\.shareVat \? body\.mesh\.bakedVertexAnimationManager : null;\s*if \(vat\) body\.mesh\.bakedVertexAnimationManager = null;\s*const mesh = body\.mesh\.clone\([^\n]*\n\s*if \(vat\) body\.mesh\.bakedVertexAnimationManager = vat;/);
    expect(stands).toMatch(/mesh\.bakedVertexAnimationManager = body\.manager;/);
    const view = strip(readFileSync(join(__dirname, 'cityLifeView.ts'), 'utf8'));
    expect(view).toMatch(/mountCrowd\(scene, venueOf\(g\.stands\[0\]\.stand\), \{ [^}]*seats, shareVat: true \}\)/);
    expect(stands).toMatch(/export const crowdShareVatOn = \(\): boolean => feel\('crowd\.shareVat', CROWD_SHARE_VAT\) >= 0\.5;/);
    const others: [string, number][] = [['../venice/hubLife.ts', 2], ['../../babylon/visual/crowd/courtWatchers.ts', 1], ['../../babylon/visual/crowd/modeCrowd.ts', 1]];
    for (const [f, n] of others) {
      const src = strip(readFileSync(join(__dirname, f), 'utf8'));
      const calls = src.match(/mountCrowd\([^;]*\)/g) ?? [];
      expect(calls.length, f).toBe(n);
      for (const c of calls) expect(c, f).toMatch(/shareVat: crowdShareVatOn\(\)/);
    }
  });
});
