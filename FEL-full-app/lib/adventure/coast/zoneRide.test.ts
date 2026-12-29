// OPEN-WORLD PASS, phase 2 (lane/open-world-2): riding the partner in the zone, on the REAL Adventure host — the mount verb,
// the swim across the sea, getting off only where you can stand — and the controls that say the rule is what does it.
import { describe, expect, it } from 'vitest';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave, type MoveInput } from '@/lib/babylon/adventure/contracts';
import { mountSpecFromPartner } from '@/lib/babylon/adventure/movement/riding';
import { ISLANDS, SEA_Y, WADE_DEPTH, surfaceY, walkable } from './zoneLayout';
import { buildCoastWorld, coastGroundY, DEEP_WALL_Y, SWIM_DRAFT, WaterEdge } from './zoneWorld';
import { ChangeField, ICE_Y } from '@/lib/adventure/change/state';
import { dropGroundChange, mainlandShoreX, setGroundChange } from './zoneLayout';
import { besidePlayer, zonePartner } from './zonePartner';
import { COAST_RIDE_RULE, ZoneRide, coastMountSpec } from './zoneRide';

/** The zone's own "no fights" filter (CoastZoneMode zoneMoveOnly), as the mode runs it before the ride puts its presses back. */
function moveOnly(inp: MoveInput): MoveInput {
  inp.attackLight = false; inp.attackHeavy = false; inp.lock = false; inp.guardHeld = false;
  inp.magic = false; inp.magicHeld = false; inp.magicSlot = null; inp.focusHeld = false;
  inp.partner = false; inp.fuse = false; inp.ascendHeld = false; inp.descendHeld = false;
  return inp;
}

/** The zone as CoastZoneMode runs it, with riding under `rule`: the host, the edges, a stick you can point and a fuse press. */
function zone(rule: number) {
  const ride = new ZoneRide(rule);
  const world = buildCoastWorld({ swim: () => ride.swimming });
  const partner = zonePartner(emptyAdventureSave(0)).partner!;   // the loaned default: a stage-0 creature
  const partnerSpawn = { pos: besidePlayer(world.spawn.pos, world.spawn.yaw, { x: 0, y: 0, z: 0 }), yaw: world.spawn.yaw };
  const host = new AdventureHost({ world: world.source, save: { ...emptyAdventureSave(0), partner }, playerSpawn: world.spawn, partnerSpawn, band: null, mountSpecOf: ride.specOf() });
  const edge = new WaterEdge(world.spawn.pos), qEdge = new WaterEdge(host.partnerActor!.pos);
  const ctl = { target: null as [number, number] | null, fuse: false };
  host.setInputSource(host.playerId, (out) => {
    const p = host.player.pos;
    if (ctl.target) { out.camYaw = Math.atan2(ctl.target[0] - p.x, ctl.target[1] - p.z); out.move.x = 0; out.move.y = 1; }
    const raw = { fuse: ctl.fuse, ascendHeld: false, descendHeld: false };
    ctl.fuse = false;
    moveOnly(out);
    ride.input(out, raw, host.player);
  });
  const stats = { seaFrames: 0, lowest: Infinity, turnedBack: 0 };
  const frame = () => {
    host.frame(1 / 30);
    const me = host.player, q = host.partnerActor!;
    const riding = ride.after(me);
    if (edge.hold(me, !riding)) stats.turnedBack++;
    qEdge.hold(q, !(riding && me.ridingId === q.id));
    if (!walkable(q.pos.x, q.pos.z)) stats.seaFrames++;
    stats.lowest = Math.min(stats.lowest, q.pos.y);
  };
  const run = (sec: number, until?: () => boolean) => { for (let f = 0; f < sec * 30; f++) { frame(); if (until?.()) return true; } return false; };
  const press = () => { ctl.fuse = true; run(0.2); };
  return { host, ride, ctl, stats, run, press, partner };
}

describe('coast.rideRule', () => {
  it('ships OFF: nobody has seen the rider on the mount in this zone yet', () => {
    expect(COAST_RIDE_RULE).toBe(0);
  });

  it('rule 2 lets any creature partner carry you (the loaned stage-0 one too) and changes nothing else of its spec', () => {
    const def = zonePartner(emptyAdventureSave(0)).partner!;
    const own = mountSpecFromPartner(def);
    expect(own.canRide).toBe(false);   // the Adventure's rule: a stage-0 creature does not carry
    expect(coastMountSpec(def, 1)).toEqual(own);
    expect(coastMountSpec(def, 2)).toEqual({ ...own, canRide: true });
    expect(coastMountSpec(def, 2).canFly).toBe(own.canFly);
  });
});

describe('the ground under a ridden mount', () => {
  it('deep water is a floor SWIM_DRAFT under the surface, shallows deeper than that are that floor too (no step out to sea)', () => {
    expect(coastGroundY(-180, -180, true, true)).toBe(SEA_Y - SWIM_DRAFT);
    expect(coastGroundY(-180, -180)).toBe(DEEP_WALL_Y);   // on foot: the wall it was
    // walk out from Palm Key's shore: the swim floor never steps by more than the sim's 0.45 m between samples 0.5 m apart
    const isl = ISLANDS[0];
    let prev = coastGroundY(isl.at[0], isl.at[1], true, true);
    for (let d = 0; d < 80; d += 0.5) {
      const g = coastGroundY(isl.at[0] - d, isl.at[1] - d * 0.3, true, true);
      expect(Math.abs(g - prev), `d ${d}`).toBeLessThan(0.45);
      expect(g).toBeGreaterThanOrEqual(SEA_Y - SWIM_DRAFT);
      prev = g;
    }
    expect(SWIM_DRAFT).toBeLessThan(WADE_DEPTH);   // a swimmer sits higher than the deepest wade: land is never a step up
  });

  it('dry land and the zone\'s edge are the same with and without swim', () => {
    const isl = ISLANDS[0];
    expect(coastGroundY(isl.at[0], isl.at[1], true, true)).toBe(surfaceY(isl.at[0], isl.at[1]));
    expect(coastGroundY(400, 0, true, true)).toBe(coastGroundY(400, 0));
  });
});

describe('riding on the real Adventure host', () => {
  const palm = ISLANDS[0];

  it('rule 2: the press beside your partner mounts; you ride straight across the sea to Palm Key; you get off there', () => {
    const z = zone(2);
    z.run(0.5);
    expect(z.ride.ui(z.host.player, z.host.partnerActor, z.host.partnerDefNow())).toBe('can');
    z.press();
    expect(z.host.player.ridingId).toBe(z.host.partnerActor!.id);
    expect(z.host.player.state).toBe('riding');
    // straight at Palm Key from the dock: open sea all the way (the bridge is 60 m north)
    z.ctl.target = [palm.at[0], palm.at[1]];
    const arrived = z.run(60, () => Math.hypot(z.host.player.pos.x - palm.at[0], z.host.player.pos.z - palm.at[1]) < 6);
    expect(arrived).toBe(true);
    expect(z.stats.seaFrames).toBeGreaterThan(60);                       // it really crossed water too deep to stand in
    expect(z.stats.lowest).toBeGreaterThanOrEqual(SEA_Y - SWIM_DRAFT - 0.05);
    expect(z.stats.turnedBack).toBe(0);
    expect(z.host.player.ridingId).toBe(z.host.partnerActor!.id);        // still on
    expect(z.ride.ui(z.host.player, z.host.partnerActor, z.host.partnerDefNow())).toBe('riding');
    z.ctl.target = null;
    z.press();
    z.run(1.5);
    expect(z.host.player.ridingId).toBeNull();
    expect(walkable(z.host.player.pos.x, z.host.player.pos.z)).toBe(true);
    expect(z.stats.turnedBack).toBe(0);
    z.host.dispose();
  });

  it('rule 2: out at sea the dismount press is dropped (you stay on), and the page says so', () => {
    const z = zone(2);
    z.run(0.5); z.press();
    z.ctl.target = [palm.at[0], palm.at[1]];
    const atSea = z.run(30, () => !walkable(z.host.player.pos.x, z.host.player.pos.z) && z.stats.seaFrames > 30);
    expect(atSea).toBe(true);
    expect(z.ride.ui(z.host.player, z.host.partnerActor, z.host.partnerDefNow())).toBe('sea');
    z.press();
    expect(z.host.player.ridingId).toBe(z.host.partnerActor!.id);
    z.host.dispose();
  });

  it('CONTROL rule 1 (the Adventure\'s rule): the loaned stage-0 creature does not carry you, and the page offers nothing', () => {
    const z = zone(1);
    z.run(0.5);
    expect(z.ride.ui(z.host.player, z.host.partnerActor, z.host.partnerDefNow())).toBeNull();
    z.press();
    expect(z.host.player.ridingId).toBeNull();
    z.host.dispose();
  });

  it('CONTROL rule 0 (shipped): the press does nothing, and the sea is the wall it was', () => {
    const z = zone(0);
    z.run(0.5);
    expect(z.ride.ui(z.host.player, z.host.partnerActor, z.host.partnerDefNow())).toBeNull();
    z.press();
    expect(z.host.player.ridingId).toBeNull();
    z.ctl.target = [palm.at[0], palm.at[1]];
    z.run(20);
    expect(walkable(z.host.player.pos.x, z.host.player.pos.z)).toBe(true);   // held at the water's edge
    expect(Math.hypot(z.host.player.pos.x - palm.at[0], z.host.player.pos.z - palm.at[1])).toBeGreaterThan(40);
    z.host.dispose();
  });
});

// lane/world-change: a ridden mount meets what magic left
describe('riding over changed ground', () => {
  const ridden = (at: [number, number], stamp: Parameters<ChangeField['add']>[0], to: [number, number], sec: number) => {
    const f = new ChangeField(); setGroundChange(f);
    try {
      const z = zone(2); z.host.onTick(() => f.step(z.host.tSec, [z.host.player.pos]));
      z.press(); expect(z.host.player.ridingId).toBeTruthy();
      z.ctl.target = at; z.run(60, () => Math.hypot(z.host.player.pos.x - at[0], z.host.player.pos.z - at[1]) < 2.5);
      f.add(stamp, false, z.host.tSec); z.run(0.5);
      z.ctl.target = to; let hi = -9;
      const there = z.run(sec, () => { hi = Math.max(hi, z.host.partnerActor!.pos.y); return Math.hypot(z.host.player.pos.x - to[0], z.host.player.pos.z - to[1]) < 2.5; });
      const y = z.host.partnerActor!.pos.y; z.host.dispose();
      return { there, hi, y };
    } finally { dropGroundChange(f); }
  };
  it('swims up on to a frozen path, along it and off the far end', () => {
    const r = ridden([20, 0], { k: 'floe', x: 5, z: 0, y: 0, r: 2.2, len: 11, yaw: Math.PI / 2, h: 0, src: 'ice' }, [-9, 0], 12);
    expect(r.there).toBe(true); expect(r.hi).toBeCloseTo(ICE_Y, 1); expect(r.y).toBeLessThan(-0.3);
  });
  it('crosses the deepest crater on the beach without a stop', () => {
    const x = mainlandShoreX(50) + 14;
    expect(ridden([x, 40], { k: 'crater', x, z: 50, y: surfaceY(x, 50), r: 3.1, len: 0, yaw: 0, h: 0.66, src: 'slam' }, [x, 60], 12).there).toBe(true);
  });
});
