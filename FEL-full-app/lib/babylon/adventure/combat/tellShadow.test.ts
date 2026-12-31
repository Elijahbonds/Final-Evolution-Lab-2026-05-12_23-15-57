/** The danger disc and the lock-on ring are marks of light: they are no shadow casters, so showing one never redraws a phone's cached shadow map (lane/monster-bar). */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/babylon/scene/EnvironmentIBL', () => ({ mountEnvironmentIBL: () => () => {} }));   // a float cube map NullEngine cannot build

import { FreeCamera, MeshBuilder, NullEngine, Scene, Vector3, type AbstractMesh, type DirectionalLight } from '@babylonjs/core';
import { mountLightRig } from '@/lib/babylon/scene/LightRig';
import { WARMUP_MS, mountShadowCache, type MapCopier } from '@/lib/babylon/scene/ShadowCache';
import { createArena, makeActor } from './testArena';
import { createCombatSystem } from './index';
import { bindCombatView } from './view';
import { isStoryMark } from '@/lib/babylon/scene/storyMarks';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { MONSTERS, createMonsterActor } from './monsters/defs';

const copier: MapCopier = { ready: () => true, save: () => true, restore: () => true, lost() {}, dispose() {} };

async function story(tier: 'mobile' | 'desktop', modeId?: string) {
  const scene = new Scene(new NullEngine()); if (modeId) scene.metadata = { felModeId: modeId }; new FreeCamera('cam', new Vector3(0, 5, -10), scene);
  const rig = mountLightRig(scene, tier === 'mobile' ? 'goldenHour' : 'dojoWarm', tier), gen = rig.shadows; gen.customAllowRendering = () => false;   // NullEngine draws nothing: the lists and the bakes are what is read
  const ar = createArena(), view = bindCombatView({ scene, bus: ar.bus, combat: createCombatSystem({ seed: 2 }), actors: ar.actors, localPlayerId: 'me', juice: { hitStop() {}, shake() {} }, burst() {} });
  MeshBuilder.CreateBox('lamp_post', { size: 1 }, scene);
  const other = MeshBuilder.CreateDisc('some_disc', { radius: 1 }, scene); other.setEnabled(false);
  await vi.waitFor(() => { scene.render(); expect(gen.getShadowMap()!.renderList!.some((m) => m.name === 'lamp_post')).toBe(true); }, { timeout: 4000, interval: 10 }); scene.render();   // Babylon tells of a new mesh a tick late, the rig judges it then
  return { scene, gen, view, other, discs: scene.meshes.filter((m) => /^adv_(tell_|lock_reticle)/.test(m.name)) as AbstractMesh[] };
}

describe('the danger disc, the lock-on ring and the shadow map', () => {
  it('casts on no tier, from the start; what stands does', async () => {
    for (const tier of ['mobile', 'desktop'] as const) {
      const { scene, gen, view, discs } = await story(tier), list = gen.getShadowMap()!.renderList!.map((m) => m.name);
      expect(discs.length).toBeGreaterThan(1); expect(discs.map((m) => m.name)).toContain('adv_lock_reticle'); expect(list.filter((n) => /^adv_(tell_|lock_reticle)/.test(n))).toEqual([]); expect(list).toContain('lamp_post'); view.dispose(); scene.dispose();
    }
  });
  it('the locked modes, the dunk contests and the arena judge the same names as they did: the marks are not asked for there', async () => {
    for (const id of ['karate', 'dunk', 'dunkduel', 'physics_arena', 'physics_arena_3v3']) { expect(isStoryMark('adv_tell_0', id), id).toBe(false); expect(isStoryMark('adv_lock_reticle', id), id).toBe(false); }
    for (const id of ['adventure', 'adventure_br', 'karate-vs', null, undefined]) expect(isStoryMark('adv_tell_0', id), String(id)).toBe(true); expect(isStoryMark('adv_shot_0', 'adventure')).toBe(false);
    const locked = await story('desktop', 'karate'), open = await story('desktop', 'adventure'), marks = (s: typeof open) => s.gen.getShadowMap()!.renderList!.filter((m) => /^adv_(tell_|lock_reticle)/.test(m.name)).length;
    expect(marks(locked)).toBeGreaterThan(1); expect(marks(open)).toBe(0); for (const s of [locked, open]) { s.view.dispose(); s.scene.dispose(); }
  });
  it('a phone draws the low lock ring thin and faint under a foe in the air; a computer, and a foe on the ground, keep the full ring', () => {
    setFeelUser(true); setFeelSession(null); expect(setFeelOverride('combat.lockRingLow', 1)).toBe(1);
    for (const [tier, up, faint] of [['mobile', true, true], ['mobile', false, false], ['desktop', true, false]] as const) {
      const scene = new Scene(new NullEngine()); scene.metadata = { felTier: tier }; const ar = createArena(), combat = createCombatSystem({ seed: 2 }), me = ar.add(makeActor('me', { x: 0, z: 0 })), foe = ar.add(createMonsterActor(MONSTERS.flyer, 'f', { x: 0, y: up ? 3 : 0, z: 6 }));
      const view = bindCombatView({ scene, bus: ar.bus, combat, actors: ar.actors, localPlayerId: 'me', juice: { hitStop() {}, shake() {} }, burst() {} }); foe.grounded = !up; me.lock = { actorId: 'f', part: null, hard: true }; view.sync();
      expect([!!scene.getMeshByName('adv_lock_reticle_quiet')?.isEnabled(), scene.getMeshByName('adv_lock_reticle')!.isEnabled()], `${tier} ${up}`).toEqual([faint, !faint]); view.dispose(); scene.dispose();
    }
    resetFeelForTests();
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
