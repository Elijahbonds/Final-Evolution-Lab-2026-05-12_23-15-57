// lane/world-change, slice 1b: a cast on the real Coast, in the real host, changes what the player stands on.
import { afterEach, describe, expect, it } from 'vitest';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave, type MoveInput } from '@/lib/babylon/adventure/contracts';
import { buildCoastWorld, WaterEdge } from '@/lib/adventure/coast/zoneWorld';
import { coastKeepOuts, coastPlace } from '@/lib/adventure/coast/zoneChange';
import { ZONE_CREATURES, creatureCanStand } from '@/lib/adventure/coast/zoneCreatures';
import { DECKS, DOCK_Z, ISLANDS, dropGroundChange, islandShoreR, mainlandShoreX, setGroundChange, surfaceY, terrainY, walkable } from '@/lib/adventure/coast/zoneLayout';
import { HOUSES, TOWNSFOLK } from '@/lib/adventure/coast/zoneTown';
import { ChangeField, ICE_Y } from './state';
import { ChangeCaster, type ChangeEvent } from './cast';

const SPELLS = ['bolt.ice', 'bolt.earth', 'bolt.fire', 'bolt.light'];
const ICE = 0, EARTH = 1, FIRE = 2, LIGHT = 3;
let undo: (() => void) | null = null;
afterEach(() => { undo?.(); undo = null; });

function coast(x: number, z: number, yaw: number) {
  const field = new ChangeField(coastKeepOuts());
  const spawn = { pos: { x, y: surfaceY(x, z), z }, yaw };
  const world = buildCoastWorld({ spawn, clear: (a, b) => field.clear(a, b) });
  const host = new AdventureHost({ world: world.source, save: emptyAdventureSave(0), playerSpawn: spawn, loadout: { known: SPELLS, equipped: SPELLS } });
  const events: ChangeEvent[] = [], place = coastPlace();
  const caster = new ChangeCaster({ field, place, mine: (id) => id === host.playerId, actorOf: (id) => host.world.actors.get(id), bolts: host.magic.bolts, bus: host.bus, shapeOf: (id) => host.magic.spells.get(id)?.shape, onEvent: (e) => events.push(e) });
  setGroundChange(field); undo = () => { dropGroundChange(field); host.dispose(); };
  const edge = new WaterEdge(spawn.pos);
  const pad = { x: 0, y: 0, yaw, cast: -1, heavy: false, jump: false };
  host.setInputSource(host.playerId, (i: MoveInput) => {
    i.move.x = pad.x; i.move.y = pad.y; i.camYaw = pad.yaw; i.jump = pad.jump; i.jumpHeld = pad.jump || i.jumpHeld; i.magicSlot = pad.cast >= 0 ? pad.cast : null; i.magic = pad.cast >= 0; i.attackHeavy = pad.heavy;
    pad.cast = -1; pad.heavy = false; pad.jump = false;
    caster.press(i, host.player);
  });
  host.onTick(() => { field.step(host.tSec, [host.player.pos]); caster.step(host.player); });
  const run = (sec: number, each?: () => void) => { for (let k = 0; k < sec * 60; k++) { host.tick(); edge.hold(host.player); each?.(); } };
  return { host, field, caster, pad, run, events, edge, me: host.player };
}
const beach = { x: mainlandShoreX(50) + 14, z: 50 };

describe('the Coast answers to magic', () => {
  it('an ice path carries you from the end of the dock to Palm Key on one bar of energy, and you never turn back', () => {
    const isl = ISLANDS[0], x = DECKS[0].minX + 1, z = DOCK_Z, yaw = Math.atan2(isl.at[0] - x, isl.at[1] - z);
    const g = coast(x, z, yaw);
    let casts = 0, minY = 9, next = 0;
    g.pad.cast = ICE; casts++;
    g.run(0.6);
    g.pad.y = 0.8;
    const shoreD = () => Math.hypot(g.me.pos.x - isl.at[0], g.me.pos.z - isl.at[1]) - islandShoreR(isl, g.me.pos.x - isl.at[0], g.me.pos.z - isl.at[1]);
    g.run(30, () => {
      next -= 1 / 60;
      // stop short of the ice's end and freeze on: what a player does
      const s = Math.sin(yaw), c = Math.cos(yaw), ahead = walkable(g.me.pos.x + s * 4, g.me.pos.z + c * 4);
      g.pad.y = shoreD() < -6 ? 0 : ahead ? 0.8 : 0.35;
      if (shoreD() > -2 && !walkable(g.me.pos.x + s * 6, g.me.pos.z + c * 6) && next <= 0) { g.pad.cast = ICE; next = 1.15; casts++; }
      minY = Math.min(minY, g.me.pos.y);
    });
    expect(shoreD()).toBeLessThan(-4);
    expect(g.edge.turnedBack).toBe(0);
    expect(minY).toBeGreaterThan(-0.8);
    expect(casts).toBeGreaterThanOrEqual(5); expect(casts).toBeLessThanOrEqual(8);
    expect(surfaceY(x + Math.sin(yaw) * 6, z + Math.cos(yaw) * 6)).toBeLessThanOrEqual(ICE_Y);
  });

  it('HEAVY hops and slams: a crater under you that you run out of; the drawn land and the stood-on land are one function', () => {
    const g = coast(beach.x, beach.z, 0);
    let top = 0; const y0 = g.me.pos.y;
    g.pad.heavy = true;
    g.run(1, () => { top = Math.max(top, g.me.pos.y - y0); });
    const c = g.field.list.find((s) => s.k === 'crater')!;
    expect(c).toBeTruthy(); expect(top).toBeGreaterThan(1.5);
    expect(g.me.pos.y).toBeLessThan(y0 - 0.3); expect(g.me.grounded).toBe(true);
    expect(g.events.filter((e) => e.kind === 'slam')).toHaveLength(1);
    g.pad.y = 1; let air = 0; g.run(2, () => { if (!g.me.grounded) air++; });
    expect(g.me.pos.z).toBeGreaterThan(beach.z + 8); expect(air).toBe(0);
    expect(terrainY(beach.x, beach.z)).toBeCloseTo(y0, 6);   // the authored land is untouched
  });

  it('standing raises a wall, running a ramp you can jump from, and a jump a pillar to land on', () => {
    let g = coast(beach.x, beach.z, 0);
    g.pad.cast = EARTH; g.run(1); expect(g.field.list.map((s) => s.k)).toEqual(['wall']);
    g.pad.y = 1; g.run(2); expect(g.me.pos.z).toBeLessThan(beach.z + 3);
    undo!();
    g = coast(beach.x, beach.z, 0);
    g.pad.y = 1; g.run(1.2); g.pad.cast = EARTH;
    let maxY = -9, jumped = false;
    g.run(3, () => {
      const r = g.field.list.find((s) => s.k === 'ramp');
      if (r && !jumped && g.me.pos.z > r.z + r.len / 2 - 0.7) { g.pad.jump = true; jumped = true; }
      maxY = Math.max(maxY, g.me.pos.y - terrainY(g.me.pos.x, g.me.pos.z));
    });
    expect(jumped).toBe(true); expect(maxY).toBeGreaterThan(3.2);
    undo!();
    g = coast(beach.x, beach.z, 0);
    g.pad.jump = true; g.run(0.1); g.pad.cast = EARTH; g.run(1.5);
    expect(g.field.list.map((s) => s.k)).toEqual(['pillar']); expect(g.me.pos.y - terrainY(g.me.pos.x, g.me.pos.z)).toBeGreaterThan(1.3);
  });

  it('a bolt meets the ground: level fire scorches ahead of you, from the air it opens a crater; it stops at raised stone', () => {
    let g = coast(beach.x, beach.z, 0);
    g.pad.cast = FIRE; g.run(1.2);
    const s = g.field.list.find((q) => q.k === 'scorch')!;
    expect(s).toBeTruthy(); expect(s.z - beach.z).toBeGreaterThan(5); expect(s.z - beach.z).toBeLessThan(12); expect(g.field.list).toHaveLength(1);
    undo!();
    g = coast(beach.x, beach.z, 0);
    g.pad.jump = true; g.run(0.15); g.pad.cast = FIRE; g.run(1.2);
    expect(g.field.list.map((q) => q.k).sort()).toEqual(['crater', 'scorch']);
    undo!();
    g = coast(beach.x, beach.z, 0);
    g.pad.cast = EARTH; g.run(1.4); g.pad.cast = FIRE; g.run(1.2);
    const hit = g.events.filter((e) => e.src === 'fire'); expect(hit).toHaveLength(1); expect(hit[0].z).toBeLessThan(beach.z + 3.2);
    g.pad.cast = LIGHT; g.run(1.2); expect(g.events.at(-1)!.ops).toContain('bloom');
  });

  it('freezing on from the sloped tip of the last path lifts you onto the new ice (the film found you shut in there)', () => {
    const isl = ISLANDS[0], x = DECKS[0].minX + 1, yaw = Math.atan2(isl.at[0] - x, isl.at[1] - DOCK_Z);
    const g = coast(x, DOCK_Z, yaw);
    g.pad.cast = ICE; g.run(0.8); g.pad.y = 0.8; g.run(4);   // run on until the ice's edge stops you, knee-deep
    expect(g.me.pos.y).toBeLessThan(-0.4);
    const at = Math.hypot(g.me.pos.x - x, g.me.pos.z - DOCK_Z);
    g.pad.cast = ICE; g.run(2);
    expect(g.me.pos.y).toBeCloseTo(ICE_Y, 1); expect(Math.hypot(g.me.pos.x - x, g.me.pos.z - DOCK_Z)).toBeGreaterThan(at + 4); expect(g.edge.turnedBack).toBe(0);
  });

  it('a runner who casts well before the ice ends still gets the next length, and a fire bolt over deep water ends at the water', () => {
    const isl = ISLANDS[0], x = DECKS[0].minX + 1, yaw = Math.atan2(isl.at[0] - x, isl.at[1] - DOCK_Z);
    const g = coast(x, DOCK_Z, yaw);
    g.pad.cast = ICE; g.run(1.2);
    g.pad.y = 0.5; g.run(1.2); g.pad.y = 0; g.run(0.4);   // some 5 m along, 6 m before the end
    g.pad.cast = ICE; g.run(1); expect(g.events.map((e) => e.kind)).toEqual(['path', 'path']);
    g.me.facingYaw = yaw + 1.5; g.pad.cast = FIRE; g.run(1.5);
    const hit = g.events.at(-1)!; expect(hit.src).toBe('fire'); expect(hit.y).toBe(0); expect(Math.hypot(hit.x - g.me.pos.x, hit.z - g.me.pos.z)).toBeLessThan(12);
  });

  it('straight off the end of the dock, past the moored boat, the ice is not refused; an ice bolt from the air freezes a round', () => {
    const g = coast(DECKS[0].minX + 1, DOCK_Z, -Math.PI / 2);
    g.pad.cast = ICE; g.run(1); expect(g.events.map((e) => e.kind)).toEqual(['path']);
    undo!();
    const h = coast(DECKS[0].minX + 1, DOCK_Z - 1, -2.2); h.field.add({ k: 'floe', x: 30, z: 15, y: 0, r: 2.2, len: 0, yaw: 0, h: 0, src: 'ice' }); h.run(0.5);
    expect(surfaceY(30, 15)).toBeCloseTo(ICE_Y, 6);
  });

  it('from a hilltop a spell thrown downhill still meets the ground, and one thrown uphill too', () => {
    for (const [z, yaw] of [[72, 0], [72, 1.6], [72, 3.1], [72, -1.6], [58, 0]] as const) {
      const g = coast(-122, z, yaw); g.pad.cast = LIGHT; g.run(1.6);
      expect(g.events.filter((e) => e.src === 'light'), `z ${z} yaw ${yaw}`).toHaveLength(1);
      expect(Math.hypot(g.events[0].x + 122, g.events[0].z - z)).toBeLessThan(14); undo!();
    }
  });

  it('fire melts ice, but never the ice you stand on', () => {
    const isl = ISLANDS[0], x = DECKS[0].minX + 1, yaw = Math.atan2(isl.at[0] - x, isl.at[1] - DOCK_Z);
    const g = coast(x, DOCK_Z, yaw);
    g.pad.cast = ICE; g.run(1.2); g.pad.y = 0.6; g.run(1); g.pad.y = 0; g.run(0.5);
    expect(g.me.pos.y).toBeCloseTo(ICE_Y, 1);
    g.pad.cast = FIRE; g.run(1.5); expect(g.field.list.filter((s) => s.k === 'floe')).toHaveLength(1); expect(g.edge.turnedBack).toBe(0);
  });

  it('nothing is raised or dug at a house, on the dock, under townsfolk or an animal; animals keep off stone', () => {
    const h = HOUSES[0], p = TOWNSFOLK[0], c = ZONE_CREATURES[1];
    const f = new ChangeField(coastKeepOuts());
    for (const [x, z] of [[h.minX - 0.6, (h.minZ + h.maxZ) / 2], [DECKS[0].minX + 5, DOCK_Z], p.at] as const) for (const k of ['crater', 'wall', 'pillar', 'ramp'] as const) {
      expect(f.add({ k, x, z, y: 0, r: 1.3, len: 4, yaw: 0, h: 1, src: 'earth' }).ok, `${k} at ${x},${z}`).toBe(false);
    }
    const g = coast(c.home[0], c.home[1] - 3, 0);   // a wall aimed at the animal's own spot
    const place = coastPlace({ animals: () => [{ x: c.home[0], z: c.home[1] }] });
    expect(place.someoneAt(c.home[0], c.home[1] - 0.5, 2)).toBe(true);
    expect(creatureCanStand(c, c.home[0], c.home[1])).toBe(true);
    g.field.add({ k: 'pillar', x: c.home[0], z: c.home[1], y: terrainY(...c.home), r: 1.3, len: 0, yaw: 0, h: 1.6, src: 'earth' });
    expect(creatureCanStand(c, c.home[0], c.home[1])).toBe(false);
  });

  it('with no field the Coast is as it was, and an older zone closing leaves a newer field alone', () => {
    const a = new ChangeField(), b = new ChangeField();
    setGroundChange(a); setGroundChange(b); dropGroundChange(a);
    b.add({ k: 'pillar', x: beach.x, z: beach.z, y: 1, r: 1.3, len: 0, yaw: 0, h: 1.6, src: 'earth' }); b.step(1);
    expect(surfaceY(beach.x, beach.z)).toBeCloseTo(2.6, 6);
    dropGroundChange(b); expect(surfaceY(beach.x, beach.z)).toBe(terrainY(beach.x, beach.z));
  });
});
