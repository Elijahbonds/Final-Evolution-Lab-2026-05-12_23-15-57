// lane/world-change, world.changeReact: the old lamps of Palm Key. Where they stand, what wakes them, and that they fit the phone's row.
import { describe, expect, it } from 'vitest';
import { NullEngine, Scene, FreeCamera, Vector3 } from '@babylonjs/core';
import { PLACE_DRAWS, PLACE_TRIS, placeCost } from '@/scripts/coast-zone-budget-tests';
import { ChangeField } from '@/lib/adventure/change/state';
import { react } from '@/lib/adventure/change/react';
import { COAST_EVENT_SPOTS, COAST_STORY_ANCHORS } from './coastGround';
import { richProps } from './zoneDressing';
import { coastThings, RUIN_AT } from './zoneBreaks';
import { ZONE_CREATURES } from './zoneCreatures';
import { LAMP, OldLamps, coastLamps } from './zoneLamps';
import { LAMP_SEEN_M, LAMP_WAKE_SEC, mountLamps } from './zoneLampsOn';
import { ZONE_COLS, ZONE_ROWS, ZoneStreamer, deckAt, pieceRect, terrainY, walkable, zoneProps } from './zoneLayout';
import { COAST_STREAM_FULL, COAST_STREAM_KEEP, COAST_STREAM_LOD } from './zoneLayout';
import { ALL_SPOTS, buildingTopAt } from './zoneTown';

describe('where the old lamps stand', () => {
  it('on dry level ground a player can walk round, clear of every person, game, home, animal, tree and thing', () => {
    expect(coastLamps()).toHaveLength(5);
    for (const l of coastLamps()) {
      expect(l.y, l.id).toBeGreaterThan(0.8); expect(deckAt(l.x, l.z)).toBeFalsy(); expect(buildingTopAt(l.x, l.z)).toBeNull();
      for (let a = 0; a < 6.28; a += 0.4) expect(walkable(l.x + Math.cos(a) * 1.5, l.z + Math.sin(a) * 1.5), l.id).toBe(true);
      for (const s of ALL_SPOTS) expect(Math.hypot(s.at[0] - l.x, s.at[1] - l.z), s.id).toBeGreaterThan(s.radius + 1);
      for (const s of [...COAST_EVENT_SPOTS, ...COAST_STORY_ANCHORS]) expect(Math.hypot(s.at[0] - l.x, s.at[1] - l.z), s.id).toBeGreaterThan(s.r + 1);
      for (const c of ZONE_CREATURES) expect(Math.hypot(c.home[0] - l.x, c.home[1] - l.z), c.id).toBeGreaterThan(c.wanderR);
      for (const p of [...zoneProps(), ...richProps(), ...coastThings()]) expect(Math.hypot(p.x - l.x, p.z - l.z)).toBeGreaterThan(2.5);
      expect(Math.hypot(RUIN_AT[0] - l.x, RUIN_AT[1] - l.z)).toBeGreaterThan(7);
    }
  });
});

describe('waking them', () => {
  it('light on or beside one, or lightning; nothing else; each once; and only a lit one gives energy', () => {
    const got: string[] = [], o = new OldLamps((l, n, of) => got.push(`${l.id} ${n}/${of}`)), [a, b] = o.lamps;
    for (const s of ['fire', 'ice', 'earth', 'water', 'wind', 'shadow', 'slam'] as const) expect(o.touch(s, a.x, a.z, 1)).toEqual([]);
    expect(o.gives(a.x + 2, a.z)).toBe(0); expect(o.darkBy(a.x + 3, a.z)).toBe(a);
    expect(o.touch('light', a.x + 2, a.z, 1)).toEqual([a]); expect(o.touch('light', a.x, a.z, 2)).toEqual([]); expect(o.touch('light', b.x + 4, b.z, 2)).toEqual([]);
    expect(o.gives(a.x + 2, a.z)).toBe(LAMP.perSec); expect(o.gives(a.x + 9, a.z)).toBe(0);
    for (const l of o.lamps) o.touch('lightning', l.x, l.z, 3); expect(got).toHaveLength(5); expect(got[4]).toMatch(/5\/5$/);
  });
  it('a puddle carries the charge to a lamp the bolt never touched', () => {
    const o = new OldLamps(), l = o.lamps[0], f = new ChangeField(); for (const d of [1.5, 5]) f.add({ k: 'puddle', x: l.x + d, z: l.z, y: l.y, r: 1.7, len: 0, yaw: 0, h: 0, src: 'water' });
    expect(o.touch('lightning', l.x + 5, l.z, 1)).toEqual([]);
    for (const p of react(f, 'lightning', l.x + 5, l.z, ['scorch']).reached) o.touch('lightning', p.x, p.z, 1, p.r - LAMP.wakeM + 0.3); expect(o.lit.has(l.id)).toBe(true);
  });
  it('a post stops you and a bolt, and you can walk past it', () => {
    const o = new OldLamps(), l = o.lamps[2]; expect(o.topAt(l.x, l.z)).toBeCloseTo(l.y + LAMP.h); expect(o.topAt(l.x + 0.5, l.z)).toBeNull(); expect(o.stops(l.x + 0.2, l.y + 1, l.z)).toBe(true); expect(o.stops(l.x, l.y + 4, l.z)).toBe(false);
  });
});

describe('drawn', () => {
  it('one draw near, none far; the glass comes up over a second and stays; gone clean', () => {
    const engine = new NullEngine(), scene = new Scene(engine); new FreeCamera('c', new Vector3(0, 4, 0), scene); const o = new OldLamps(), v = mountLamps(scene, o), m = scene.getMeshByName('__change_lamps')!, l = o.lamps[0];
    const bright = () => { const c = m.getVerticesData('color')!; let n = 0; for (let k = 0; k < c.length; k += 4) if (c[k] > 1) n++; return n; };
    v.frame(0, l); expect(m.isEnabled()).toBe(true); expect(bright()).toBe(0); v.frame(0, { x: l.x + LAMP_SEEN_M + 60, z: l.z }); expect(m.isEnabled()).toBe(false);
    o.touch('light', l.x, l.z, 1); v.frame(1 + LAMP_WAKE_SEC / 4, l); const half = bright(); v.frame(1 + LAMP_WAKE_SEC, l); expect(half).toBeLessThanOrEqual(bright()); expect(bright()).toBe(m.getTotalVertices() / 20);
    v.dispose(); expect(scene.getMeshByName('__change_lamps')).toBeNull(); scene.dispose(); engine.dispose();
  });
  it('wherever a player stands with the lamps in sight, the place stays inside its phone limits with them drawn', () => {
    const engine = new NullEngine(), scene = new Scene(engine), o = new OldLamps(), v = mountLamps(scene, o); let worst = { draws: 0, tris: 0 }, seen = 0;
    for (let i = 0; i < ZONE_COLS; i++) for (let j = 0; j < ZONE_ROWS; j++) {
      const r = pieceRect(i, j), d = Math.min(...o.lamps.map((l) => Math.hypot(Math.max(r.minX - l.x, 0, l.x - r.maxX), Math.max(r.minZ - l.z, 0, l.z - r.maxZ)))); if (d > LAMP_SEEN_M) continue;
      const s = new ZoneStreamer({ full: COAST_STREAM_FULL, lod: COAST_STREAM_LOD, keep: COAST_STREAM_KEEP }); s.step(i, j); const c = placeCost(s.tiers, true, [i, j]); seen++;
      worst = { draws: Math.max(worst.draws, c.draws + 1), tris: Math.max(worst.tris, c.tris + v.tris) };
    }
    console.info(`[world-change] lamps: ${v.tris} triangles, 1 draw; worst place in sight of them ${worst.draws} of ${PLACE_DRAWS} draws, ${worst.tris} of ${PLACE_TRIS} triangles`);
    expect(seen).toBeGreaterThan(3); expect(worst.draws).toBeLessThanOrEqual(PLACE_DRAWS); expect(worst.tris).toBeLessThanOrEqual(PLACE_TRIS); expect(terrainY(0, 0)).toBeDefined();
    v.dispose(); scene.dispose(); engine.dispose();
  });
});
