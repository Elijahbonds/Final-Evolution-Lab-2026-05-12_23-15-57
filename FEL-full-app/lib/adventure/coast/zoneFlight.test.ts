// QUALITY WAVE 16 (audit Phase 11: "fantasy mounts or partner flight"): a flying mount on the Coast, on the REAL Adventure host.
// The open-world pass switched riding on behind coast.rideRule and noted "flight presses passed through while riding but
// untested". This is the test, and the hole it found: the zone's edge is a wall on the ground and nothing in the air, so a flight
// north from Gull Key left the zone, came down on the 2 m "wall" outside it, and walked about there. ZoneRide.fence closes it.
// Headless: the pure sim. Nothing here is seen (the rider on a flying mount, the camera at height).
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave, type MoveInput, type PartnerDef } from '@/lib/babylon/adventure/contracts';
import { GULL_KEY, ISLANDS, SEA_Y, inZoneAt, surfaceY, walkable } from './zoneLayout';
import { buildCoastWorld, SWIM_DRAFT, WaterEdge } from './zoneWorld';
import { besidePlayer, zonePartner } from './zonePartner';
import { COAST_RIDE_RULE, ZoneRide } from './zoneRide';

/** The zone's own "no fights" filter (CoastZoneMode zoneMoveOnly), as the mode runs it before the ride puts its presses back. */
function moveOnly(inp: MoveInput): MoveInput {
  inp.attackLight = false; inp.attackHeavy = false; inp.lock = false; inp.guardHeld = false;
  inp.magic = false; inp.magicHeld = false; inp.magicSlot = null; inp.focusHeld = false;
  inp.partner = false; inp.fuse = false; inp.ascendHeld = false; inp.descendHeld = false;
  return inp;
}
type Spawn = { pos: { x: number; y: number; z: number }; yaw: number };
const at = (x: number, z: number): Spawn => ({ pos: { x, y: surfaceY(x, z), z }, yaw: 0 });
const GULL = at(GULL_KEY.at[0], GULL_KEY.at[1]);
/** A point in the corner of the map's rectangle that is NOT zone (north of Gull Key's block). */
const OUTSIDE: [number, number] = [GULL_KEY.at[0], -100];

/** The zone as CoastZoneMode runs it. `stage`: the creature's stage (it carries from 1 and flies from 2). `fence`: the mode's own
 *  call after each frame (false = the zone as it was before this wave: the control). */
function zone(rule: number, o: { spawn?: Spawn; stage?: number; fence?: boolean } = {}) {
  const ride = new ZoneRide(rule);
  const world = buildCoastWorld({ swim: () => ride.swimming, ...(o.spawn ? { spawn: o.spawn } : {}) });
  ride.groundAt = (x, z) => world.source.groundY(x, z);
  const base = zonePartner(emptyAdventureSave(0)).partner!;
  const partner: PartnerDef = { ...base, creature: { ...base.creature!, stage: o.stage ?? 2, rideableAtStage: 1, flyableAtStage: 2 } };
  const partnerSpawn = { pos: besidePlayer(world.spawn.pos, world.spawn.yaw, { x: 0, y: 0, z: 0 }), yaw: world.spawn.yaw };
  const host = new AdventureHost({ world: world.source, save: { ...emptyAdventureSave(0), partner }, playerSpawn: world.spawn, partnerSpawn, band: null, mountSpecOf: ride.specOf() });
  const edge = new WaterEdge(world.spawn.pos);
  const ctl = { target: null as [number, number] | null, fuse: false, jump: false, up: false, down: false };
  host.setInputSource(host.playerId, (out) => {
    const p = host.player.pos;
    if (ctl.target) { out.camYaw = Math.atan2(ctl.target[0] - p.x, ctl.target[1] - p.z); out.move.x = 0; out.move.y = 1; } else { out.move.x = 0; out.move.y = 0; }
    const raw = { fuse: ctl.fuse, ascendHeld: ctl.up, descendHeld: ctl.down };
    out.jump = ctl.jump; out.jumpHeld = ctl.jump;
    ctl.fuse = false; ctl.jump = false;
    moveOnly(out);
    ride.input(out, raw, host.player);
  });
  const seen = { outside: 0, top: 0 };
  const frame = () => {
    host.frame(1 / 30);
    const me = host.player, q = host.partnerActor!;
    const riding = ride.after(me);
    if (riding && o.fence !== false) ride.fence(me, q);
    edge.hold(me, !riding);
    if (!inZoneAt(q.pos.x, q.pos.z)) seen.outside++;
    seen.top = Math.max(seen.top, q.pos.y);
  };
  const run = (sec: number, until?: () => boolean) => { for (let f = 0; f < sec * 30; f++) { frame(); if (until?.()) return true; } return false; };
  const mount = () => { ctl.fuse = true; run(0.3); };
  /** Two JUMP presses (off the ground, then the air's press that takes off), then climb for `sec`. */
  const takeOff = (sec = 1.5) => { ctl.jump = true; run(0.2); ctl.jump = true; run(0.2); ctl.up = true; run(sec); ctl.up = false; };
  return { host, ride, ctl, run, mount, takeOff, seen, me: host.player, q: host.partnerActor! };
}

describe('a flying mount on the Coast (coast.rideRule 1 or 2, a creature at its flyable stage)', () => {
  it('riding still ships OFF', () => { expect(COAST_RIDE_RULE).toBe(0); });

  it('mount, JUMP twice, hold up: the pair flies and climbs; it never climbs without end', () => {
    const z = zone(1);
    z.mount();
    expect(z.me.ridingId).toBe(z.q.id);
    z.takeOff(1.5);
    expect(z.q.state).toBe('flight');
    const h1 = z.q.pos.y;
    expect(h1).toBeGreaterThan(8);
    z.ctl.up = true; z.run(30, () => z.q.state !== 'flight'); z.ctl.up = false;
    console.log(`[coast flight] held up from the Landing: the highest it got was ${z.seen.top.toFixed(1)} m`);
    expect(z.seen.top).toBeLessThan(120);     // the mount's stamina ends the climb (measured below): the sky is not a way out
  });

  it('a flight lasts as long as the mount\'s stamina, then the pair comes down and SWIMS where it lands; over the sea you cannot get off', () => {
    const z = zone(1);
    z.mount(); z.takeOff(1.5);
    const start = { x: z.q.pos.x, z: z.q.pos.z };
    z.ctl.target = [-140, -120];   // out over the open sea, well inside the zone
    let t = 0;
    z.run(60, () => { t++; return z.q.state !== 'flight'; });
    console.log(`[coast flight] a level flight lasted ${(t / 30).toFixed(1)} s and covered ${Math.round(Math.hypot(z.q.pos.x - start.x, z.q.pos.z - start.z))} m`);
    expect(t / 30).toBeGreaterThan(5); expect(t / 30).toBeLessThan(40);
    z.ctl.target = null; z.run(3);
    expect(z.q.state).toBe('ground');
    expect(walkable(z.q.pos.x, z.q.pos.z)).toBe(false);                 // open sea
    expect(z.q.pos.y).toBeCloseTo(SEA_Y - SWIM_DRAFT, 6);               // swimming, at the swim draft
    expect(z.seen.outside).toBe(0);
    z.ctl.fuse = true; z.run(0.5);
    expect(z.me.ridingId).toBe(z.q.id);                                 // the dismount press is dropped over deep water
    expect(z.ride.ui(z.me, z.q, null as unknown as PartnerDef)).toBeNull();
  });

  it('fly to another island, come down, get off: you stand on Palm Key', () => {
    const z = zone(1);
    z.mount(); z.takeOff(1.2);
    const isl = ISLANDS[0];
    z.ctl.target = [isl.at[0], isl.at[1]];
    z.run(40, () => Math.hypot(z.q.pos.x - isl.at[0], z.q.pos.z - isl.at[1]) < 6);
    z.ctl.target = null; z.ctl.down = true; z.run(20, () => z.q.state !== 'flight'); z.ctl.down = false; z.run(2);
    expect(z.q.state).toBe('ground');
    expect(walkable(z.q.pos.x, z.q.pos.z)).toBe(true);
    expect(Math.hypot(z.q.pos.x - isl.at[0], z.q.pos.z - isl.at[1])).toBeLessThan(isl.radius);
    z.ctl.fuse = true; z.run(1.5);
    expect(z.me.ridingId).toBeNull();
    expect(walkable(z.me.pos.x, z.me.pos.z)).toBe(true);
    expect(z.me.pos.y).toBeCloseTo(surfaceY(z.me.pos.x, z.me.pos.z), 1);
    expect(z.seen.outside).toBe(0);
  });
});

describe('THE HOLE: the zone\'s edge was a wall on the ground and nothing in the air', () => {
  it('CONTROL (the zone before this wave): a flight north from Gull Key leaves the zone, lands on the 2 m wall outside it and walks about there', () => {
    const z = zone(1, { spawn: GULL, fence: false });
    z.mount(); z.takeOff(1.5);
    z.ctl.target = OUTSIDE;
    z.run(60, () => z.q.state !== 'flight');
    z.run(8);
    expect(z.seen.outside).toBeGreaterThan(100);
    expect(inZoneAt(z.q.pos.x, z.q.pos.z)).toBe(false);
    expect(z.q.state).toBe('ground');
    expect(z.q.pos.y).toBe(2);                                          // standing on the "wall" the world answers outside the zone
    z.ctl.target = null; z.ctl.fuse = true; z.run(0.5);
    expect(z.me.ridingId).toBe(z.q.id);                                 // and no way to get off out there
  });

  it('FIXED: with the fence the same flight never leaves the zone; it is turned back at the edge and comes down inside, swimming', () => {
    const z = zone(1, { spawn: GULL });
    z.mount(); z.takeOff(1.5);
    z.ctl.target = OUTSIDE;
    z.run(60, () => z.q.state !== 'flight');
    z.run(8);
    expect(z.seen.outside).toBe(0);
    expect(z.ride.turnedBack).toBeGreaterThan(0);
    expect(inZoneAt(z.q.pos.x, z.q.pos.z)).toBe(true); expect(inZoneAt(z.me.pos.x, z.me.pos.z)).toBe(true);
    expect(z.q.state).toBe('ground');
    expect(z.q.pos.y).toBeLessThan(1.5);                                // not on the wall
    // and it can still fly back the way it came
    const from = { x: z.q.pos.x, z: z.q.pos.z };
    z.ctl.target = [GULL_KEY.at[0], GULL_KEY.at[1]]; z.run(6);
    expect(Math.hypot(z.q.pos.x - from.x, z.q.pos.z - from.z)).toBeGreaterThan(5);
    expect(z.seen.outside).toBe(0);
  });

  it('every side: a flight held at each edge of the map for a minute never leaves the zone', () => {
    for (const [what, spawn, target] of [
      ['west of Gull Key', GULL, [GULL_KEY.at[0] - 200, GULL_KEY.at[1]]],
      ['south of Gull Key', GULL, [GULL_KEY.at[0], GULL_KEY.at[1] + 200]],
      ['north of the Landing', at(57, 24), [57, -400]],
      ['east of the Landing', at(57, 24), [600, 24]],
    ] as const) {
      const z = zone(2, { spawn });
      z.mount(); z.takeOff(1.2);
      z.ctl.target = [target[0], target[1]];
      for (let k = 0; k < 6; k++) { z.run(10); if (z.q.state !== 'flight') { z.ctl.jump = true; z.run(0.2); z.ctl.jump = true; z.run(0.2); } }
      expect(z.seen.outside, what).toBe(0);
      expect(Number.isFinite(z.q.pos.x) && Number.isFinite(z.q.pos.y) && Number.isFinite(z.q.pos.z), what).toBe(true);
    }
  });

  it('the mode calls the fence after each frame while riding', () => {
    expect(fs.readFileSync(path.resolve(__dirname, '../../babylon/modes/CoastZoneMode.ts'), 'utf8')).toMatch(/const riding = S\.ride\.after\(me\);\n[^\n]*\n\s*if \(riding && h\.partnerActor\) S\.ride\.fence\(me, h\.partnerActor\);/);
  });
});

describe('who flies', () => {
  it('rule 0 (as shipped): nothing mounts, nothing flies, and the fence does nothing', () => {
    const z = zone(0);
    z.mount();
    expect(z.me.ridingId).toBeNull();
    z.takeOff(1);
    expect(z.q.state).not.toBe('flight'); expect(z.me.state).not.toBe('flight');
    expect(z.ride.fence(z.me, z.q)).toBe(false);
  });
  it('a creature below its flyable stage carries you (rule 2) and never flies, however JUMP and up are pressed', () => {
    const z = zone(2, { stage: 0 });
    z.mount();
    expect(z.me.ridingId).toBe(z.q.id);
    for (let k = 0; k < 5; k++) { z.takeOff(0.5); expect(z.q.state).not.toBe('flight'); }
    expect(z.seen.top).toBeLessThan(6);
  });
  it('on foot there is no flight', () => {
    const z = zone(1);
    z.takeOff(1);
    expect(z.me.state).not.toBe('flight');
  });
});
