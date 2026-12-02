// lane/depth-world (the depth pass, phase 8): the Venice hub's middle distance and the zones' air — the off values are today, the
// islands stay off every walk, and the haze only ever thickens the rig's own.
import { describe, expect, it } from 'vitest';
import { NullEngine, Scene, TransformNode } from '@babylonjs/core';
import { HUB_MIDGROUND_V1, ISLANDS, ISLAND_SOLID, KEEP_CLEAR, TENTS, islandSolids, midgroundSet, mountHubDepth, mountHubMidground, propMatrix, ISLAND } from './midground';
import { ZONE_HAZE, ZONE_HALF_M, densityForHalf, mountZoneHaze, zoneHazeDensity } from '../zoneHaze';
import { HAZE_DENSITY, hazeAt } from '@/lib/babylon/scene/Atmosphere';
import { buildHubWorld, courtsRect, v1Spots } from './hubWorld';
import { hubSolids, probeRoute } from './hubSolids';
import { STORY_GATE, storyRoute } from './storyDoor';
import { BOAT_STOP, boatRoute } from './coastDoor';
import { pieceY } from '@/lib/babylon/adventure/world/pieces';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

const scene = (): Scene => new Scene(new NullEngine());

describe('venue.hubMidgroundV1 and look.zoneHaze: off is the look before', () => {
  it('the planters ship ON (owner 2026-12-02, round 3: "Turn it on"; was 0, round 2 not answered); the haze ships at half strength (round 2: "Half strength (0.5)"; was 0)', () => {
    expect(HUB_MIDGROUND_V1).toBe(1); expect(ZONE_HAZE).toBe(0.5);
  });
  it('off (both switches set to 0), the hub mount adds nothing: no mesh, no solid, no fog change', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('look.zoneHaze', 0); setFeelOverride('venue.hubMidgroundV1', 0);
    try {
      const s = scene(), root = new TransformNode('r', s), solids = hubSolids(v1Spots(), true), n = solids.length;
      const meshes = s.meshes.length;
      s.fogMode = Scene.FOGMODE_EXP2; s.fogDensity = HAZE_DENSITY.goldenHour;
      expect(mountHubMidground(s, root, solids)).toBeNull();
      expect(mountZoneHaze(s, 'venice')).toBeNull();
      mountHubDepth(s, root, solids);
      s.onBeforeRenderObservable.notifyObservers(s);
      expect(s.meshes.length).toBe(meshes);
      expect(solids.length).toBe(n);
      expect(s.fogDensity).toBe(HAZE_DENSITY.goldenHour);
    } finally { resetFeelOverride('look.zoneHaze'); resetFeelOverride('venue.hubMidgroundV1'); setFeelUser(false); }
  });
  it('at the shipped half strength, the planters set to 0, the hub mount adds no mesh and no solid, thickens the rig\'s haze half-way once, and gives it back', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('venue.hubMidgroundV1', 0);
    try {
      const s = scene(), root = new TransformNode('r', s), solids = hubSolids(v1Spots(), true), n = solids.length;
      const meshes = s.meshes.length, base = HAZE_DENSITY.goldenHour;
      s.fogMode = Scene.FOGMODE_EXP2; s.fogDensity = base;
      const d = mountHubDepth(s, root, solids);
      s.onBeforeRenderObservable.notifyObservers(s);
      s.onBeforeRenderObservable.notifyObservers(s);
      expect(s.meshes.length).toBe(meshes);
      expect(solids.length).toBe(n);
      expect(s.fogDensity).toBeCloseTo(zoneHazeDensity('venice', 0.5, base), 12);
      expect(s.fogDensity).toBeGreaterThan(base); expect(s.fogDensity).toBeLessThan(zoneHazeDensity('venice', 1, base));
      d.dispose();
      expect(s.fogDensity).toBe(base);
    } finally { resetFeelOverride('venue.hubMidgroundV1'); setFeelUser(false); }
  });
  it('as shipped (the planters ON), the hub mount adds the islands to the hub\'s solids, one block each, and settles', async () => {
    const s = scene(), root = new TransformNode('r', s), solids = hubSolids(v1Spots(), true), n = solids.length;
    const mid = mountHubMidground(s, root, solids);
    expect(mid).not.toBeNull();
    expect(solids.length).toBe(n + ISLANDS.length);
    expect(solids.slice(n).map((p) => p.id)).toEqual(islandSolids().map((p) => p.id));
    // the kit models cannot load under node (no files served): each import is skipped with a warning and the mount still settles
    expect(await mid!.done).toBeGreaterThanOrEqual(0);
    mid!.dispose();
    // with no solids given (the hub's solids off) the walk is left as it is
    const s2 = scene(), mid2 = mountHubMidground(s2, new TransformNode('r2', s2), null);
    expect(mid2).not.toBeNull(); await mid2!.done; mid2!.dispose();
  });
});

describe('the islands stand off every walk', () => {
  const route = (pts: Array<{ x: number; z: number }>, from: { x: number; z: number }) => [from, ...pts];
  const hits = (pts: Array<{ x: number; z: number }>) => {
    const solids = islandSolids();
    const out: string[] = [];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25));
      for (let k = 0; k <= n; k++) {
        const x = a.x + ((b.x - a.x) * k) / n, z = a.z + ((b.z - a.z) * k) / n;
        for (const p of solids) if (pieceY(p, x, z) !== null) out.push(`${p.id} at ${x.toFixed(1)},${z.toFixed(1)}`);
      }
    }
    return out;
  };
  it('inside the park, clear of the corridors, the gap between the rows, the arrival spot and every court', () => {
    const c = courtsRect();
    for (const [x, z] of ISLANDS) {
      expect(x, `${x},${z}`).toBeLessThanOrEqual(KEEP_CLEAR.parkMaxX - ISLAND_SOLID.halfW);
      expect(z).toBeGreaterThan(c.minZ); expect(z).toBeLessThan(c.maxZ);
      for (const cx of KEEP_CLEAR.corridorsX) expect(Math.abs(x - cx), `${x},${z} off the corridor at x ${cx}`).toBeGreaterThan(KEEP_CLEAR.corridorHalfW + 2);
      expect(Math.abs(z - KEEP_CLEAR.gapZ), `${x},${z} off the gap`).toBeGreaterThan(KEEP_CLEAR.gapHalfW + 2);
      expect(Math.hypot(x - KEEP_CLEAR.arrival.x, z - KEEP_CLEAR.arrival.z)).toBeGreaterThan(KEEP_CLEAR.arrival.r);
      for (const s of v1Spots()) expect(Math.abs(x - s.at[0]) > 16 || Math.abs(z - s.at[1]) > 20, `${x},${z} off ${s.id}`).toBe(true);
    }
    for (const [x, z] of TENTS) {
      expect(Math.abs(z - KEEP_CLEAR.gapZ)).toBeGreaterThan(KEEP_CLEAR.gapHalfW + 2);
      expect(x).toBeLessThanOrEqual(KEEP_CLEAR.parkMaxX);
    }
  });
  it('no probe walk crosses an island: to every court, to the boat and to the story gate, from the arrival spot', () => {
    const from = buildHubWorld().spawn.pos;
    for (const s of v1Spots()) expect(hits(route(probeRoute(v1Spots(), from, s), from))).toEqual([]);
    expect(hits(route(boatRoute(from), from))).toEqual([]);
    expect(hits(route(storyRoute(from), from))).toEqual([]);
    expect(STORY_GATE.x).toBeGreaterThan(KEEP_CLEAR.parkMaxX); expect(BOAT_STOP.x).toBeLessThan(courtsRect().minX);
  });
  it('the phone draws the islands only; desktop and high add the tents', () => {
    expect(midgroundSet('mobile')).toEqual({ islands: ISLANDS.length, tents: 0 });
    expect(midgroundSet('desktop')).toEqual({ islands: ISLANDS.length, tents: TENTS.length });
  });
  it('a prop stands on its island: the palm in the planter, the bushes either side along the island\'s own axis', () => {
    const palm = ISLAND.find((p) => p.model === 'tree_palmShort')!, bush = ISLAND.find((p) => p.dx && p.dx < 0)!;
    const m = propMatrix(palm, 10, -40, 0.5).m;
    expect([m[12], m[13], m[14]]).toEqual([10, 1, -40]);
    const b = propMatrix(bush, 10, -40, Math.PI / 2).m;
    expect(b[12]).toBeCloseTo(10, 6); expect(b[14]).toBeCloseTo(-40 + 1.9, 5);   // Babylon's yaw turns local +x toward -z
  });
  it('on, the islands join the hub\'s solids (one block each)', () => {
    const solids = islandSolids();
    expect(solids).toHaveLength(ISLANDS.length);
    for (const p of solids) expect(p.kind === 'block' && p.top).toBe(ISLAND_SOLID.top);
  });
});

describe('look.zoneHaze: the zones\' own air', () => {
  it('the density for a half distance is EXP2\'s (Atmosphere\'s own half rule agrees)', () => {
    for (const half of [130, 150, 244]) {
      const d = densityForHalf(half);
      expect(1 - Math.exp(-((d * half) ** 2))).toBeCloseTo(0.5, 9);
    }
    expect(hazeAt('goldenHour', 0.83 / HAZE_DENSITY.goldenHour)).toBeCloseTo(0.5, 2);
  });
  it('0 keeps the base, 1 the zone\'s own, never thinner than the base, thicker than today on both zones', () => {
    const base = HAZE_DENSITY.goldenHour;
    expect(zoneHazeDensity('venice', 0, base)).toBe(base);
    expect(zoneHazeDensity('venice', 1, base)).toBeCloseTo(densityForHalf(ZONE_HALF_M.venice), 12);
    expect(zoneHazeDensity('coast', 1, HAZE_DENSITY.daylight)).toBeGreaterThan(HAZE_DENSITY.daylight);
    expect(zoneHazeDensity('venice', 1, 0.05)).toBe(0.05);
    expect(zoneHazeDensity('venice', 0.5, base)).toBeGreaterThan(base);
    expect(zoneHazeDensity('venice', 0.5, base)).toBeLessThan(zoneHazeDensity('venice', 1, base));
    // the play area stays clear: under 3 % at 15 m on either zone
    for (const z of ['venice', 'coast'] as const) { const d = zoneHazeDensity(z, 1, 0.003); expect(1 - Math.exp(-((d * 15) ** 2))).toBeLessThan(0.03); }
  });
});
