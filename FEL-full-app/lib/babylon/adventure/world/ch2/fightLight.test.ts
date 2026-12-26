import { describe, expect, it } from 'vitest';
import { FreeCamera, Mesh, MeshBuilder, NullEngine, Scene, ShaderLanguage, StandardMaterial, Vector3 } from '@babylonjs/core';
import { FIGHT, STORY_CH2_FIGHT_LIGHT, StormCourtPlugin, innerFaceOnly, mountFightLight, stormRim } from './fightLight';
import { SEE, STORY_SEE_THROUGH, SeeThroughPlugin, aimSeeThrough, between, seeThrough } from '../../host/seeThrough';

describe('the storm lights its fights (story.ch2FightLight)', () => {
  const s = new Scene(new NullEngine()); s.activeCamera = new FreeCamera('c', new Vector3(0, 4, -10), s); s.activeCamera.computeWorldMatrix(true);
  it('ships off', () => { expect(STORY_CH2_FIGHT_LIGHT).toBe(0); expect(STORY_SEE_THROUGH).toBe(0); });
  it('the wall keeps its inner face only: from outside it is behind the fight, half the triangles', () => {
    const m = MeshBuilder.CreateCylinder('w', { diameter: 2, height: 1, tessellation: 40, cap: Mesh.NO_CAP, sideOrientation: Mesh.DOUBLESIDE }, s), n = m.getTotalIndices() / 3;
    expect(innerFaceOnly(m)).toBe(n / 2); expect(m.getTotalIndices() / 3).toBe(n / 2);
  });
  it('the low light stands behind the foe as the camera sees it; it comes on softly and goes with the storm', () => {
    const mat = new StandardMaterial('court', s), l = mountFightLight(s, mat), p = mat.pluginManager!.getPlugin('FELStormCourt') as StormCourtPlugin;
    l.sync({ x: 0, z: 0, r: 7 }, { x: 0, z: 2 }, 1 / 30); expect(p.lamp[2]).toBeCloseTo(2 + FIGHT.behindM, 5); expect(p.zone[3]).toBeGreaterThan(0); expect(p.zone[3]).toBeLessThan(0.1);
    for (let i = 0; i < 200; i++) l.sync({ x: 0, z: 0, r: 7 }, { x: 0, z: 2 }, 1 / 30); expect(p.zone[3]).toBeGreaterThan(0.99); for (let i = 0; i < 200; i++) l.sync({ x: 0, z: 0, r: 7 }, null, 1 / 30); expect(p.zone[3]).toBeCloseTo(FIGHT.alone, 2); for (let i = 0; i < 200; i++) l.sync(null, null, 1 / 30); expect(p.zone[3]).toBeLessThan(0.01);
    expect(p.getCustomCode('fragment', ShaderLanguage.WGSL)).toBeNull();
    const g = { renderTransparentMeshes: true }; Object.defineProperty(s, 'geometryBufferRenderer', { value: g, configurable: true }); l.sync(null, null, 1 / 30); expect(g.renderTransparentMeshes).toBe(false); l.dispose(); expect(g.renderTransparentMeshes).toBe(true);   // the storm's wall stays out of the depth the corner-darkening reads
  });
  it('a stand-in keeps its colour in the middle and gets the cool edge', () => {
    const m = new StandardMaterial('b', s); m.emissiveColor.set(0.1, 0.1, 0.12); stormRim(m); expect(m.emissiveFresnelParameters!.rightColor.r).toBeCloseTo(0.1); expect(m.emissiveFresnelParameters!.leftColor.b).toBeGreaterThan(m.emissiveFresnelParameters!.leftColor.r);
  });
});

describe('see past what hides you (story.seeThrough)', () => {
  const hoop = { x: 0, z: -4, w: 1, d: 1 };
  it('a hoop is in the way only between the eye and the player, seen from above', () => {
    aimSeeThrough({ x: 0, z: -9 }, { x: 0, z: 0 }); expect(between(hoop, 0)).toBe(true); expect(between({ ...hoop, x: 3 }, SEE.near)).toBe(false); expect(between({ ...hoop, z: 4 }, SEE.near)).toBe(false); expect(between({ ...hoop, z: -13 }, SEE.near)).toBe(false);
    aimSeeThrough({ x: -5, z: -9 }, { x: 5, z: 1 }); expect(between(hoop, 0)).toBe(true); expect(between({ ...hoop, x: -4 }, 0)).toBe(false);
    aimSeeThrough({ x: 0, z: -4 }, { x: 0, z: -4 }); expect(between(hoop, SEE.near)).toBe(false);   // a scene's own camera
  });
  it('it fades out whole and stays out while it is in the way, and comes back after', () => {
    const s = new Scene(new NullEngine()), mat = new StandardMaterial('m', s), h = seeThrough(MeshBuilder.CreateBox('a', {}, s), mat, [{ ...hoop, x: 9 }, hoop]), p = mat.pluginManager!.getPlugin<SeeThroughPlugin>('FELSeeThrough')!, go = (sec: number) => { for (let t = 0; t < sec; t += 1 / 60) h.sync(1 / 60); };
    expect(p.isEnabled).toBe(true); aimSeeThrough({ x: 5, z: -9 }, { x: 5, z: 0 }); go(0.5); expect(h.hidden()).toBe(false);
    for (const x of [3, 1.9, 1, 0]) aimSeeThrough({ x, z: -9 }, { x, z: 0 }); go(0.05); expect(p.much).toBeGreaterThan(0); expect(p.much).toBeLessThan(1); go(SEE.sec); expect(p.much).toBe(1); expect(p.gone).toEqual([0, -4, 1, 1]);
    aimSeeThrough({ x: 1 + SEE.near + 0.1, z: -9 }, { x: 1 + SEE.near + 0.1, z: 0 }); go(0.5); expect(p.much).toBe(1);   // at the edge it does not flicker
    aimSeeThrough({ x: 4, z: -9 }, { x: 4, z: 0 }); go(0.05); expect(h.hidden()).toBe(true); go(SEE.sec); expect(h.hidden()).toBe(false);
    aimSeeThrough({ x: 0, z: -9 }, { x: 0, z: 0 }); h.sync(1 / 60); expect(p.much).toBe(1); aimSeeThrough({ x: 5, z: -9 }, { x: 5, z: 0 }); h.sync(1 / 60); expect(p.much).toBe(0);   // a cut: there at once, gone at once
    expect(p.getCustomCode('fragment', ShaderLanguage.WGSL)).toBeNull(); s.dispose();
  });
});
