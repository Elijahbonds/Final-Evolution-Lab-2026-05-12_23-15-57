// lane/variety-presentation (2026-12-08): the game's sweat — builds with live play, subtle, uniform-only, composes with the hero's effort.
import { describe, expect, it } from 'vitest';
import { Color3, FreeCamera, MeshBuilder, NullEngine, PBRMaterial, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import {
  GAME_SWEAT_SKIN, JERSEY_DARKEN, SHORTS_SHARE, SKIN_DARKEN, SWEAT_GAME_MODES,
  gameSweatLevel, mountGameSweat, skinSweatFor, sweatCadence, writeBodySweat,
} from './gameSweat';
import { SKIN_DRY, SKIN_SWEAT } from '../core/skinShading';

const body = (s: Scene) => {
  const root = new TransformNode('root', s);
  const mk = (mesh: string, mat: string, shaded = false) => {
    const m = MeshBuilder.CreateBox(mesh, {}, s); m.parent = root;
    const pm = new PBRMaterial(mat, s); pm.albedoColor = new Color3(0.8, 0.6, 0.4); pm.roughness = 0.6;
    if (shaded) pm.metadata = { felShaded: true };
    m.material = pm; return pm;
  };
  return { root, skin: mk('Body', 'skin', true), jersey: mk('Kit_tops_a', 'jersey.a'), shorts: mk('Kit_shorts_a', 'shorts.a'), plate: mk('jersey_decal_0', 'plate'), ball: mk('ball', 'ball') };
};

describe('gameSweat', () => {
  it('builds linearly with live play to full at the knob\'s minutes, and never past it', () => {
    expect(gameSweatLevel(0, 8)).toBe(0);
    expect(gameSweatLevel(240, 8)).toBeCloseTo(0.5);
    expect(gameSweatLevel(480, 8)).toBe(1);
    expect(gameSweatLevel(4000, 8)).toBe(1);
    expect(gameSweatLevel(10, 0)).toBe(1);   // a zero full time is "full at once" (the rig's late-game picture)
    expect(gameSweatLevel(-5, 8)).toBe(0);
  });

  it('the skin shows the wetter of the game (scaled) and the effort', () => {
    expect(skinSweatFor(1)).toBeCloseTo(GAME_SWEAT_SKIN);
    expect(skinSweatFor(0.5, 0.9)).toBeCloseTo(0.9);
    expect(skinSweatFor(1, 0.2)).toBeCloseTo(GAME_SWEAT_SKIN);
    expect(GAME_SWEAT_SKIN).toBeLessThan(1);   // a game alone never soaks like a flat-out sprint
  });

  it('phones write rarely and in coarse steps', () => {
    expect(sweatCadence('mobile')).toEqual({ everySec: 5, step: 0.1 });
    expect(sweatCadence('desktop').everySec).toBeLessThan(sweatCadence('mobile').everySec);
  });

  it('writes skin sheen, skin and kit darkening by name — never the number plate or a ball — and does not compound', () => {
    const s = new Scene(new NullEngine());
    const b = body(s);
    const n = writeBodySweat(b.root, skinSweatFor(1), 1);
    expect(n).toBe(3);
    expect(b.skin.roughness).toBeCloseTo(SKIN_DRY.roughness + (SKIN_SWEAT.roughness - SKIN_DRY.roughness) * GAME_SWEAT_SKIN);
    expect(b.skin.albedoColor.r).toBeCloseTo(0.8 * (1 - SKIN_DARKEN));
    expect(b.jersey.albedoColor.g).toBeCloseTo(0.6 * (1 - JERSEY_DARKEN));
    expect(b.shorts.albedoColor.b).toBeCloseTo(0.4 * (1 - JERSEY_DARKEN * SHORTS_SHARE));
    expect(b.jersey.roughness).toBeLessThan(0.6);
    expect(b.plate.albedoColor.r).toBe(0.8); expect(b.ball.albedoColor.r).toBe(0.8);
    // written again (every second): the same, not darker again
    writeBodySweat(b.root, skinSweatFor(1), 1); writeBodySweat(b.root, skinSweatFor(1), 1);
    expect(b.jersey.albedoColor.g).toBeCloseTo(0.6 * (1 - JERSEY_DARKEN));
    // back to dry: the colour comes back exactly
    writeBodySweat(b.root, 0, 0);
    expect(b.jersey.albedoColor.g).toBeCloseTo(0.6); expect(b.jersey.roughness).toBeCloseTo(0.6);
    // a team tint written since becomes the new base
    b.jersey.albedoColor.set(0.1, 0.2, 0.9);
    writeBodySweat(b.root, 0, 1);
    expect(b.jersey.albedoColor.b).toBeCloseTo(0.9 * (1 - JERSEY_DARKEN));
  });

  it('the hero\'s sheen is left to A9.14 (null), the darkening still applies', () => {
    const s = new Scene(new NullEngine());
    const b = body(s);
    b.skin.roughness = 0.5;
    writeBodySweat(b.root, null, 1);
    expect(b.skin.roughness).toBe(0.5);
    expect(b.skin.albedoColor.r).toBeCloseTo(0.8 * (1 - SKIN_DARKEN));
  });

  it('subtle: a full game darkens the jersey less than a fifth and the skin by a twentieth', () => {
    expect(JERSEY_DARKEN).toBeLessThan(0.2);
    expect(SKIN_DARKEN).toBeLessThanOrEqual(0.05);
  });

  it('mounts only in the 1v1 / 3v3, and its clock runs only in live play', () => {
    const s = new Scene(new NullEngine());
    new FreeCamera('c', new Vector3(0, 1, -5), s);
    const b = body(s);
    const opts = { tier: 'desktop' as const, bodies: () => [b.root], hero: () => null, heroSkinOwned: false };
    expect(mountGameSweat(s, { ...opts, modeId: 'karate', live: () => true })).toBeNull();
    expect(SWEAT_GAME_MODES.has('threevthree')).toBe(true);
    let live = false;
    const h = mountGameSweat(s, { ...opts, modeId: 'threevthree', live: () => live })!;
    expect(h).not.toBeNull();
    for (let i = 0; i < 30; i++) s.render();
    expect(h.level).toBe(0);   // not live: no clock
    h.dispose();
  });
});
