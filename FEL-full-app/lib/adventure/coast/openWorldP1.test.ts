// OPEN-WORLD PASS, phase 1 (lane/open-world-2, 2026-12-08): the Coast's logic. Four defects found by reading, each held here:
// the zone's edge on high ground (a drop, not a wall), the partner put inside a house, the quest note's clock, and whose teardown
// it is (Venice's PR #635 race, which the Coast still had).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import { ZONE_MAX_X, ZONE_MAX_Z, ZONE_MIN_X, ZONE_MIN_Z, mainlandShoreX, surfaceY, walkable } from './zoneLayout';
import { buildCoastWorld, coastGroundY, DEEP_WALL_Y, WaterEdge } from './zoneWorld';
import { HOUSES, buildingTopAt, returnSpawnFor } from './zoneTown';
import { besidePlayer } from './zonePartner';
import { noteDue } from './zoneUi';

/** The sim's step-up (m): a rise over this is a wall (zoneWorld's header). */
const STEP = 0.45;

describe('the ground answers a wall exactly where a person cannot stand', () => {
  it('on a 4 m grid over the zone and 8 m past it: above the step where not walkable, the surface (or a roof) where walkable', () => {
    let walls = 0, floors = 0;
    for (let z = ZONE_MIN_Z - 8; z <= ZONE_MAX_Z + 8; z += 4) for (let x = ZONE_MIN_X - 8; x <= ZONE_MAX_X + 8; x += 4) {
      const g = coastGroundY(x, z), s = surfaceY(x, z);
      if (walkable(x, z)) { floors++; expect(g, `${x},${z}`).toBe(buildingTopAt(x, z) === null ? s : Math.max(buildingTopAt(x, z)!, s)); }
      else { walls++; expect(g - s, `${x},${z}`).toBeGreaterThan(STEP); expect(g, `${x},${z}`).toBeGreaterThanOrEqual(DEEP_WALL_Y); }
    }
    expect(walls).toBeGreaterThan(1000);
    expect(floors).toBeGreaterThan(1000);
  });

  it('deep water is the same wall as before (DEEP_WALL_Y)', () => {
    expect(coastGroundY(-180, -180)).toBe(DEEP_WALL_Y);
  });

  it('the zone\'s edge on the mainland\'s high ground is a wall from where you stand, east, north and south', () => {
    // the grass behind the beach is above DEEP_WALL_Y here: a flat DEEP_WALL_Y outside was a drop
    expect(surfaceY(ZONE_MAX_X - 1, 24)).toBeGreaterThan(DEEP_WALL_Y);
    for (let z = ZONE_MIN_Z + 4; z < ZONE_MAX_Z; z += 8) {
      expect(coastGroundY(ZONE_MAX_X + 1, z) - surfaceY(ZONE_MAX_X - 1, z), `east, z ${z}`).toBeGreaterThan(STEP);
    }
    for (let x = mainlandShoreX(ZONE_MIN_Z) + 20; x < ZONE_MAX_X; x += 8) {
      expect(coastGroundY(x, ZONE_MIN_Z - 1) - surfaceY(x, ZONE_MIN_Z + 1), `north, x ${x}`).toBeGreaterThan(STEP);
    }
    for (let x = mainlandShoreX(ZONE_MAX_Z) + 20; x < ZONE_MAX_X; x += 8) {
      expect(coastGroundY(x, ZONE_MAX_Z + 1) - surfaceY(x, ZONE_MAX_Z - 1), `south, x ${x}`).toBeGreaterThan(STEP);
    }
  });
});

/** Run east from the kart spot's return spawn at the zone's east edge for `sec`, on the real host, with the water's edge on. */
function runEast(groundY: ((x: number, z: number) => number) | null, sec = 12) {
  const spawn = returnSpawnFor('kart.start')!;
  const world = buildCoastWorld({ spawn });
  const source = groundY ? { ...world.source, groundY } : world.source;
  const host = new AdventureHost({ world: source, save: emptyAdventureSave(0), playerSpawn: world.spawn, band: null });
  const edge = new WaterEdge(world.spawn.pos);
  host.setInputSource(host.playerId, (out) => { out.camYaw = Math.PI / 2; out.move.x = 0; out.move.y = 1; });   // +x: east
  let outside = 0, maxX = -Infinity;
  for (let f = 0; f < sec * 30; f++) {
    host.frame(1 / 30);
    if (!walkable(host.player.pos.x, host.player.pos.z)) outside++;
    edge.hold(host.player);
    maxX = Math.max(maxX, host.player.pos.x);
  }
  const r = { turnedBack: edge.turnedBack, outside, x: host.player.pos.x, maxX, startX: spawn.pos.x };
  host.dispose();
  return r;
}

describe('the east edge on the real Adventure host', () => {
  it('a runner stops at the edge as at a wall: never outside the zone, never pulled back', () => {
    const r = runEast(null);
    expect(r.x).toBeGreaterThan(r.startX + 5);          // it did run to the edge
    expect(r.x).toBeLessThanOrEqual(ZONE_MAX_X);
    expect(r.outside).toBe(0);
    expect(r.turnedBack).toBe(0);
  });

  it('CONTROL: with the old flat wall the same run steps off the edge and is pulled back (so the new wall is what holds it)', () => {
    const old = (x: number, z: number) => (walkable(x, z) ? coastGroundY(x, z) : DEEP_WALL_Y);
    const r = runEast(old);
    expect(r.outside).toBeGreaterThan(0);
    expect(r.turnedBack).toBeGreaterThan(0);
  });
});

describe('the partner is never put inside a building', () => {
  it('beside a player standing against a house: the spot is on open ground', () => {
    const h = HOUSES[0];
    const p = { x: h.minX + 4, y: 0, z: h.minZ - 1 };
    // facing north (away from the house), the first three candidate spots are inside it
    const yaw = Math.PI;
    const inHouse = ([side, back]: readonly [number, number]) => buildingTopAt(p.x + Math.cos(yaw) * side - Math.sin(yaw) * back, p.z - Math.sin(yaw) * side - Math.cos(yaw) * back) !== null;
    expect(inHouse([1.6, 1.2])).toBe(true);   // the control: the old rule (walkable only) took this one
    const out = besidePlayer(p, yaw, { x: 0, y: 0, z: 0 });
    expect(buildingTopAt(out.x, out.z)).toBeNull();
    expect(walkable(out.x, out.z)).toBe(true);
    expect(Math.hypot(out.x - p.x, out.z - p.z)).toBeLessThan(2.5);
  });
});

describe('the quest note\'s clock', () => {
  const note = { id: 'q.net', title: 'A match at the net', at: 1000 };
  it('does not start while the zone loads (the note renders only while playing)', () => {
    expect(noteDue(note, false, 0)).toBe(false);
  });
  it('starts once playing, and once per note (a pause and resume does not bring it back)', () => {
    expect(noteDue(note, true, 0)).toBe(true);
    expect(noteDue(note, true, 1000)).toBe(false);
    expect(noteDue({ ...note, at: 2000 }, true, 1000)).toBe(true);
    expect(noteDue(null, true, 0)).toBe(false);
  });
  it('the page uses it for the quest note', () => {
    const stage = readFileSync('app/play/coast/stage.tsx', 'utf8');
    expect(stage).toContain("noteDue(n, phase === 'playing', questShownAt.current)");
  });
});

describe('whose teardown is it (Venice\'s PR #635 race, in the Coast)', () => {
  const mode = readFileSync('lib/babylon/modes/CoastZoneMode.ts', 'utf8');
  it('each zone closes with ITS scene, and dispose() closes no live zone', () => {
    expect(mode).toContain('scene.onDisposeObservable.addOnce(() => closeZone(scene));');
    expect(mode).toContain('for (const scene of zones.scenes()) if ((scene as { isDisposed?: boolean }).isDisposed) closeZone(scene);');
    expect(mode).not.toContain('for (const S of live)');
  });
  it('a load that is no longer the page\'s zone writes none of the page\'s globals', () => {
    expect(mode).toContain('if (current) zoneUi.setLog(log.entries(), null);');
    expect(mode).toContain('if (current) zoneUi.onTakeQuest(');
    expect(mode).toContain('if (current) probeState = S;');
    expect(mode).toContain('if (zones.isCurrent(S.scene)) zoneUi.setQuests(');
  });
});
