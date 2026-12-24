// lane/one-look-b (2026-12-24): a guest's default jersey and shorts in the modes that put no player palette on him.
import { describe, expect, it } from 'vitest';
import { Color3, MeshBuilder, NullEngine, PBRMaterial, Scene, TransformNode } from '@babylonjs/core';
import { tintGuestKit } from './playerIdentity';
import { inkFor } from './jerseyDecals';
import { BASKETBALL_MODES, GUEST_COLOURS } from './sportKitDefaults';

const DEFAULT = { jersey: '#00E5FF', shorts: '#0b1220', shoes: '#A855F7', accent: '#FFD700' };
const luma = (hex: string) => { const c = Color3.FromHexString(hex); return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b; };

function body() {
  const scene = new Scene(new NullEngine());
  const root = new TransformNode('root', scene);
  const part = (name: string) => {
    const m = MeshBuilder.CreateBox(name, {}, scene); const mat = new PBRMaterial(name, scene);
    mat.albedoColor = Color3.FromHexString('#383840'); m.material = mat; m.parent = root; return m;
  };
  const meshes = [part('Kit_tops_top_football'), part('Kit_shorts_shorts_court'), part('Body_skin')];
  const hex = () => meshes.map((m) => (m.material as PBRMaterial).albedoColor.toHexString().toLowerCase());
  return { spawn: { root, meshes }, hex };
}

describe('the guest kit', () => {
  it('a guest gets a light jersey over dark shorts, and nothing else is painted', () => {
    const { spawn, hex } = body();
    expect(tintGuestKit(spawn, { custom: false, palette: DEFAULT }, 'football')).toBe(true);
    expect(hex()).toEqual([GUEST_COLOURS.football.jersey, GUEST_COLOURS.football.shorts, '#383840']);
    for (const c of Object.values(GUEST_COLOURS)) expect(luma(c.jersey) - luma(c.shorts)).toBeGreaterThan(0.45);
    // the number a jersey prints is drawn in the dark ink on both
    for (const c of Object.values(GUEST_COLOURS)) expect(luma(c.jersey) - luma(inkFor(c.jersey).fill)).toBeGreaterThan(0.45);
  });
  it('a player with a look of their own is never touched, and a picked colour wins slot by slot', () => {
    const mine = body();
    expect(tintGuestKit(mine.spawn, { custom: true, palette: DEFAULT }, 'football')).toBe(false);
    expect(mine.hex()).toEqual(['#383840', '#383840', '#383840']);
    const picked = body();
    tintGuestKit(picked.spawn, { custom: false, palette: { ...DEFAULT, jersey: '#123456' } }, 'dunkduel');
    expect(picked.hex()).toEqual(['#123456', '#0b1220', '#383840']);
  });
  it('reaches only the modes that wear an added jersey; the frozen arena and every other mode keep theirs', () => {
    for (const m of Object.keys(GUEST_COLOURS)) expect(m === 'football' || BASKETBALL_MODES.has(m)).toBe(true);
    for (const m of ['physics_arena', 'karate', 'skateboard', 'tennis', 'dunk', null, undefined]) {
      const { spawn, hex } = body();
      expect(tintGuestKit(spawn, null, m)).toBe(false);
      expect(hex()[0]).toBe('#383840');
    }
  });
});
