import { describe, expect, it } from 'vitest';
import { FreeCamera, Mesh, MeshBuilder, NullEngine, Scene, ShaderLanguage, StandardMaterial, Vector3 } from '@babylonjs/core';
import { FIGHT, STORY_CH2_FIGHT_LIGHT, StormCourtPlugin, innerFaceOnly, mountFightLight, stormRim } from './fightLight';
import { SEE, STORY_SEE_THROUGH, SeeThroughPlugin, aimSeeThrough, givesWay, seeThrough } from '../../host/seeThrough';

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

describe('see through what hides you (story.seeThrough)', () => {
  it('a post between the eye and the player gives way, whatever stands beside or behind does not, the floor never', () => {
    aimSeeThrough({ x: 0, y: 4, z: -8 }, { x: 0, y: 0, z: 0 });
    expect(givesWay({ x: 0, y: 2, z: -4 })).toBe(1); expect(givesWay({ x: 3, y: 2, z: -4 })).toBe(0); expect(givesWay({ x: 0, y: 2, z: 1 })).toBe(0); expect(givesWay({ x: 0, y: 2, z: -9 })).toBe(0); expect(givesWay({ x: 0, y: 0.02, z: -4 })).toBe(0);
    expect(givesWay({ x: SEE.atPlayer * 1.1, y: 1, z: -0.5 })).toBe(0); aimSeeThrough({ x: 1, y: 1, z: 1 }, { x: 1, y: 1, z: 1 }); expect(givesWay({ x: 1, y: 3, z: 1 })).toBe(0);   // a scene's own camera
  });
  it('one term on a material, each mesh its own say', () => {
    const s = new Scene(new NullEngine()), mat = new StandardMaterial('m', s), a = MeshBuilder.CreateBox('a', {}, s), b = MeshBuilder.CreateBox('b', {}, s), x = seeThrough(a, mat), y = seeThrough(b, mat, 0);
    expect(x.way).toBe(1); expect(y.way).toBe(0); expect(mat.pluginManager!.getPlugin<SeeThroughPlugin>('FELSeeThrough')!.isEnabled).toBe(true); expect(seeThrough(a, mat, 0.5)).toBe(x); expect(x.way).toBe(0.5);
  });
});
