// lane/depth-world (the depth pass, phase 7): the arena's horizon, glass, nets and grass — the off values restore today exactly, and
// the on values stand where the pictures need them.
// The court and the pitch paint DynamicTextures, which reach for OffscreenCanvas: a no-op 2D surface lets them build under node
// (lib/adventure/coast/streamSlice.test.ts's stub).
if (typeof (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas === 'undefined') {
  const ctx2d = new Proxy({}, {
    get: (_t, k) => (k === 'measureText' ? () => ({ width: 0 })
      : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop: () => undefined })
      : k === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
      : () => undefined),
    set: () => true,
  });
  (globalThis as unknown as { OffscreenCanvas: unknown }).OffscreenCanvas = class {
    width: number; height: number;
    constructor(w: number, h: number) { this.width = w; this.height = h; }
    getContext(): unknown { return ctx2d; }
  };
}
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { NullEngine, Scene, StandardMaterial } from '@babylonjs/core';
import * as C from './arenaConfig';
import { GRAIN_MEAN, HORIZONS, HORIZON_RADIUS_M, grainTint, horizonFor, mountArenaHorizon, ringPlacement } from './arenaHorizon';
import { Color3 } from '@babylonjs/core';
import { BOARD_PAINT, GLASS, mountArenaCourt } from './arenaCourt';
import { NET_LATTICE, PITCH_GRAIN, latticeUVs, mountSoccerPitch } from './soccerPitch';
import { BOARD as HOOP_BOARD } from './hoopGeometry';
import { PITCH } from './soccerGeometry';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { floorDetailFor } from '../visual/groundTextures';

const scene = (): Scene => new Scene(new NullEngine());
const names = (s: Scene): string[] => s.meshes.map((m) => m.name);

describe('arena.horizonV1 and arena.materialsV1: off is the look before, on is the owner\'s pick', () => {
  it('both ship at the owner\'s picks (owner 2026-12-01, round 2: the links horizon, the materials ON; both were 0)', () => {
    expect(C.ARENA_HORIZON_V1).toBe(3);
    expect(C.ARENA_MATERIALS_V1).toBe(1);
    expect(C.arenaHorizonPick()).toBe(3);
    expect(C.arenaMaterialsOn()).toBe(true);
  });
  it('set to 0 by the knobs, both read off (the look before 2026-12-01)', () => {
    setFeelUser(true); setFeelSession(null);
    setFeelOverride('arena.horizonV1', 0); setFeelOverride('arena.materialsV1', 0);
    try {
      expect(C.arenaHorizonPick()).toBe(0);
      expect(C.arenaMaterialsOn()).toBe(false);
    } finally { resetFeelOverride('arena.horizonV1'); resetFeelOverride('arena.materialsV1'); setFeelUser(false); }
  });
  it('pick 0 (and anything not in the table) mounts nothing', () => {
    expect(horizonFor(0)).toBeNull();
    expect(horizonFor(9)).toBeNull();
    const s = scene();
    const before = s.meshes.length;
    expect(mountArenaHorizon(s, { x: 0, z: 0 }, 0)).toBeNull();
    expect(s.meshes.length).toBe(before);
  });
  it('the court and the pitch with both knobs at 0 draw the meshes before: the wire square, the pale panels, no horizon, no paint', () => {
    setFeelUser(true); setFeelSession(null);
    setFeelOverride('arena.horizonV1', 0); setFeelOverride('arena.materialsV1', 0);
    try {
      const s = scene();
      mountArenaCourt(s);
      const court = names(s);
      expect(court).toContain('arena_square');
      expect(court).not.toContain('arena_board_paint');
      expect(court.some((n) => n.startsWith('arena_horizon'))).toBe(false);
      const s2 = scene();
      mountSoccerPitch(s2);
      expect(names(s2).some((n) => n.startsWith('arena_horizon'))).toBe(false);
      expect(s2.materials.some((m) => m.name === 'soccer_net_lattice_mat')).toBe(false);
      expect(s2.materials.some((m) => m.name === 'soccer_net_north_mat')).toBe(true);
    } finally { resetFeelOverride('arena.horizonV1'); resetFeelOverride('arena.materialsV1'); setFeelUser(false); }
  });
  it('the court and the pitch at the shipped defaults draw the owner\'s picks: the links ring, the board paint, the lattice nets', () => {
    const s = scene();
    mountArenaCourt(s);
    const court = names(s);
    expect(court).toContain('arena_horizon_ring');
    expect(court).toContain('arena_board_paint');
    expect(court).not.toContain('arena_square');
    const s2 = scene();
    mountSoccerPitch(s2);
    expect(names(s2)).toContain('arena_horizon_ring');
    expect(s2.materials.filter((m) => m.name === 'soccer_net_lattice_mat')).toHaveLength(1);
    expect(s2.materials.some((m) => m.name === 'soccer_net_north_mat')).toBe(false);
  });
});

describe('the horizon (arena.horizonV1 1..3)', () => {
  it('every pick is a shipped baked backdrop, a real band of it, and stands outside the play and inside the sky', () => {
    for (const [k, p] of Object.entries(HORIZONS)) {
      expect(fs.existsSync(path.resolve(__dirname, `../../../public/backdrops/baked/${p.file}.jpg`)), p.file).toBe(true);
      expect(p.v0).toBeGreaterThanOrEqual(0); expect(p.v1).toBeLessThanOrEqual(1); expect(p.v1 - p.v0).toBeGreaterThan(0.1);
      expect(p.fade).toBeGreaterThan(0); expect(p.fade).toBeLessThan(1);
      const at = ringPlacement(p, { x: 0, z: 4.6 });
      expect(at.y - at.height / 2, `pick ${k}: its foot under the floor`).toBeLessThan(0);
      expect(at.y + at.height / 2, `pick ${k}: its top well under the dome`).toBeLessThan(60);
    }
    // past the soccer pitch's corner and the court's walls by far, inside the harness's dome (radius 280) and ring (235)
    expect(HORIZON_RADIUS_M).toBeGreaterThan(Math.hypot(PITCH.halfW, PITCH.halfL) * 4);
    expect(HORIZON_RADIUS_M).toBeLessThan(235);
  });
  it('the floor\'s grain is tinted to the photograph\'s foot colour (a multiply of at most 1 a channel: a canvas fill cannot brighten)', () => {
    for (const p of Object.values(HORIZONS)) {
      const foot = Color3.FromHexString(p.ground), mean = GRAIN_MEAN[p.grain], t = grainTint(foot, mean);
      for (const c of ['r', 'g', 'b'] as const) {
        expect(t[c]).toBeLessThanOrEqual(1);
        expect(t[c] * mean[c], `${p.id} ${c}`).toBeCloseTo(foot[c], 6);   // every pick's foot is reachable without clamping
      }
    }
  });
  it('mounts a ring and a floor (no floor when the arena\'s own apron is on), and disposes both', () => {
    const s = scene();
    const h = mountArenaHorizon(s, { x: 0, z: 4.6 }, 1)!;
    expect(names(s)).toEqual(expect.arrayContaining(['arena_horizon_ring', 'arena_horizon_ground']));
    // never a shadow caster, never picked: LightRig's receiver hint and its 25 m caster radius both keep it out of the map
    for (const m of s.meshes) { expect(m.isPickable).toBe(false); expect(m.getBoundingInfo().boundingSphere.radiusWorld).toBeGreaterThan(25); }
    // the floor draws through its EMISSIVE: unlit, a standard material shows nothing else (a diffuse-tinted floor drew black)
    const fm = s.getMeshByName('arena_horizon_ground')!.material as StandardMaterial;
    expect(fm.disableLighting).toBe(true);
    expect(!!fm.emissiveTexture || fm.emissiveColor.toLuminance() > 0.05).toBe(true);
    h.dispose();
    expect(s.meshes.length).toBe(0);
    const s2 = scene();
    mountArenaHorizon(s2, { x: 0, z: 0 }, 2, { floor: false });
    expect(names(s2)).toEqual(['arena_horizon_ring']);
  });
  it('the court and the pitch mount it from the knob', () => {
    setFeelUser(true); setFeelSession(null);
    setFeelOverride('arena.horizonV1', 3);
    try {
      const s = scene(); mountArenaCourt(s);
      expect(names(s)).toContain('arena_horizon_ring');
      const s2 = scene(); mountSoccerPitch(s2);
      expect(names(s2)).toContain('arena_horizon_ring');
    } finally { resetFeelOverride('arena.horizonV1'); setFeelUser(false); }
  });
});

describe('the materials (arena.materialsV1)', () => {
  it('the glass is see-through (more than today\'s 0.42 slab), the paint fits on it, the pitch takes the shipped grass preset', () => {
    expect(GLASS.alpha).toBeLessThan(0.42);
    expect(BOARD_PAINT.squareW).toBeLessThan(HOOP_BOARD.w); expect(BOARD_PAINT.squareH).toBeLessThan(HOOP_BOARD.h);
    expect(PITCH_GRAIN.kind).toBe(floorDetailFor('pitch')!.kind);
    expect(PITCH_GRAIN.blend).toBeLessThan(floorDetailFor('pitch')!.blend);   // lighter than the preset: its tile edges showed at 0.55
    expect(NET_LATTICE.cordAlpha).toBeGreaterThan(NET_LATTICE.gapAlpha);
  });
  it('a lattice cell stays square on every face of a net panel', () => {
    const uv = latticeUVs(3.2, 2, 1.2), c = NET_LATTICE.cellM;
    expect(uv).toHaveLength(6);
    expect(uv[0].z).toBeCloseTo(3.2 / c, 9); expect(uv[0].w).toBeCloseTo(2 / c, 9);
    expect(uv[2].z).toBeCloseTo(1.2 / c, 9); expect(uv[4].w).toBeCloseTo(1.2 / c, 9);
  });
  it('on: the board paint replaces the wire square; the nets share one lattice material', () => {
    setFeelUser(true); setFeelSession(null);
    setFeelOverride('arena.materialsV1', 1);
    try {
      const s = scene(); mountArenaCourt(s);
      expect(names(s)).not.toContain('arena_square');
      // the paint is one merged mesh: one draw
      expect(names(s).filter((n) => n.startsWith('arena_board_paint'))).toEqual(['arena_board_paint']);
      const s2 = scene(); mountSoccerPitch(s2);
      expect(s2.materials.filter((m) => m.name === 'soccer_net_lattice_mat')).toHaveLength(1);
      expect(s2.materials.some((m) => m.name === 'soccer_net_north_mat')).toBe(false);
    } finally { resetFeelOverride('arena.materialsV1'); setFeelUser(false); }
  });
});
