import { afterEach, describe, expect, it, vi } from 'vitest';
import { FreeCamera, MeshBuilder, NullEngine, PBRMaterial, Scene, Vector3 } from '@babylonjs/core';
import { clearSide, lift, worldSees } from './superCut';
import { mountSuperDirector, type SuperDirectorOptions } from './superDirector';
import { SUPER_BEAT, supersOf } from './supers';

vi.mock('@/lib/a11y/reducedMotion', () => ({ motionPolicy: () => ({ travel: true, flash: true }) }));
const engine = new NullEngine(); const scenes: Scene[] = [];
const mk = () => { const s = new Scene(engine); scenes.push(s); const cam = new FreeCamera('c', new Vector3(0, 3, -6), s); cam.minZ = 0.1; s.activeCamera = cam; return { s, cam }; };
const atk = { x: 0, z: 0 }, def = { x: 0, z: 1.5 };
afterEach(() => { for (const s of scenes.splice(0)) s.dispose(); });

describe('a super in a world that is not a flat ring', () => {
  it('height 0 leaves a pose alone; another lifts the lens and what it looks at', () => {
    const p = { pos: { x: 1, y: 1.35, z: 0 }, target: { x: 0, y: 1.2, z: 0 }, fov: 0.7 };
    expect(lift(p, 0)).toBe(p); expect([lift(p, 5).pos.y, lift(p, 5).target.y, lift(p, 5).fov]).toEqual([6.35, 6.2, 0.7]);
  });
  it('the asked side when it is clear, the other when a wall is there, none between two walls', () => {
    const { s } = mk(); const wall = (x: number) => { const m = MeshBuilder.CreateBox('wall', { width: 0.2, height: 8, depth: 20 }, s); m.position.x = x; m.material = new PBRMaterial('w', s); m.computeWorldMatrix(true); return m; };
    const side = () => clearSide(1, 0.3, false, atk, def, 0, worldSees(s));
    expect(side()).toBe(1);
    const a = wall(-2); const one = side(); a.dispose(); wall(2); const two = side(); expect([one, two].sort()).toEqual([-1, 1]);
    wall(-2); expect(side()).toBe(0);
  });
  it('a see-through wall does not count', () => {
    const { s } = mk(); for (const x of [-2, 2]) { const m = MeshBuilder.CreateBox('storm', { width: 0.2, height: 8, depth: 20 }, s); m.position.x = x; const t = new PBRMaterial('w', s); t.alpha = 0.2; m.material = t; m.computeWorldMatrix(true); }
    expect(clearSide(1, 0.3, false, atk, def, 0, worldSees(s))).toBe(1);
  });
  const shoot = (o: Partial<SuperDirectorOptions>): number => {
    const { s, cam } = mk(); const cine = Object.values(supersOf('adventure')).find((d) => SUPER_BEAT[d.tier].swing)!;
    const d = mountSuperDirector({ mode: 'adventure', scene: s, camera: cam, pres: null, juice: null, stingers: false, ...o });
    d.start(cine, { mine: true, atk: () => atk, def: () => def, windupSec: 0.3 }); for (let i = 0; i < 4; i++) d.step(0.05);
    s.onBeforeRenderObservable.notifyObservers(s); const y = cam.position.y; d.dispose(); return y;
  };
  it('the director lifts the cut to the floor it is given, and leaves the play camera when no side is clear', () => {
    const flat = shoot({}), high = shoot({ floor: () => 10 });
    expect(flat).toBeLessThan(3); expect(high).toBeGreaterThan(flat + 5);
    expect(shoot({ sees: () => false })).toBe(3);
  });
});
