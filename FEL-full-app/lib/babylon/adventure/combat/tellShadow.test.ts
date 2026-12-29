/** The danger disc and the lock-on ring are marks of light: they are no shadow casters, so showing one never redraws a phone's cached shadow map (lane/monster-bar). */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/babylon/scene/EnvironmentIBL', () => ({ mountEnvironmentIBL: () => () => {} }));   // a float cube map NullEngine cannot build

import { FreeCamera, MeshBuilder, NullEngine, Scene, Vector3, type AbstractMesh, type DirectionalLight } from '@babylonjs/core';
import { mountLightRig } from '@/lib/babylon/scene/LightRig';
import { WARMUP_MS, mountShadowCache, type MapCopier } from '@/lib/babylon/scene/ShadowCache';
import { createArena } from './testArena';
import { createCombatSystem } from './index';
import { bindCombatView } from './view';

const copier: MapCopier = { ready: () => true, save: () => true, restore: () => true, lost() {}, dispose() {} };

async function story(tier: 'mobile' | 'desktop') {
  const scene = new Scene(new NullEngine()); new FreeCamera('cam', new Vector3(0, 5, -10), scene);
  const rig = mountLightRig(scene, tier === 'mobile' ? 'goldenHour' : 'dojoWarm', tier), gen = rig.shadows; gen.customAllowRendering = () => false;   // NullEngine draws nothing: the lists and the bakes are what is read
  const ar = createArena(), view = bindCombatView({ scene, bus: ar.bus, combat: createCombatSystem({ seed: 2 }), actors: ar.actors, localPlayerId: 'me', juice: { hitStop() {}, shake() {} }, burst() {} });
  MeshBuilder.CreateBox('lamp_post', { size: 1 }, scene);
  const other = MeshBuilder.CreateDisc('some_disc', { radius: 1 }, scene); other.setEnabled(false);
  await new Promise((r) => setTimeout(r, 10)); scene.render();   // Babylon tells of a new mesh a tick late, the rig judges it then
  return { scene, gen, view, other, discs: scene.meshes.filter((m) => /^adv_(tell_|lock_reticle)/.test(m.name)) as AbstractMesh[] };
}

describe('the danger disc, the lock-on ring and the shadow map', () => {
  it('casts on no tier, from the start; what stands does', async () => {
    for (const tier of ['mobile', 'desktop'] as const) {
      const { scene, gen, view, discs } = await story(tier), list = gen.getShadowMap()!.renderList!.map((m) => m.name);
      expect(discs.length).toBeGreaterThan(1); expect(discs.map((m) => m.name)).toContain('adv_lock_reticle'); expect(list.filter((n) => /^adv_(tell_|lock_reticle)/.test(n))).toEqual([]); expect(list).toContain('lamp_post'); view.dispose(); scene.dispose();
    }
  });
  it('shown, moved, hidden and taken away, it never re-bakes the phone cache; another flat disc shown the same way does', async () => {
    const { scene, gen, view, other, discs } = await story('mobile'); let ms = 0; const frames = (n: number) => { for (let i = 0; i < n; i++) { ms += 16.7; scene.render(); } };
    const cache = mountShadowCache(scene, gen, gen.getLight() as DirectionalLight, { copier, now: () => ms }); cache.arm(); frames(Math.ceil(WARMUP_MS / 16.7) + 2);
    expect(cache.stats().state).toBe('cached'); const baked = cache.stats().bakes;
    for (let k = 0; k < 3; k++) for (const d of discs) { d.position.x += 1; d.setEnabled(true); frames(4); d.setEnabled(false); frames(4); }
    expect(cache.stats().bakes).toBe(baked); for (const d of discs) d.dispose(); frames(4); expect(cache.stats().bakes).toBe(baked);
    other.setEnabled(true); frames(4); other.setEnabled(false); frames(4); expect(cache.stats().bakes).toBe(baked + 2);   // the control: this is what a disc in the map costs
    view.dispose(); scene.dispose();
  });
});
