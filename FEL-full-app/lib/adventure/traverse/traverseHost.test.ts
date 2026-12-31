// The traversal kit on the real movement sim, in the real city (quality pass 12). Headless: the Adventure host, the city's world
// (Venice's park with its solids inside it), the kit handed to the host's movement system. Nothing here is seen or felt.
//
//   off        with the switches at 0 nothing is mounted; and a kit with every move off leaves the player's run identical, tick
//              for tick, to a host with no kit
//   today      two things the movement sim does today, measured, that the kit's solid rule stops when any switch is on
//   routes     a scripted player (the stick, JUMP, DASH) runs every route in traverseRoutes
//   never      random input for minutes of play: never under the ground, never out of the world, never on its edge, never higher
//              in one airtime than the jump and the reach allow
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave, type MoveInput } from '@/lib/babylon/adventure/contracts';
import { block, clearBetween, flat, groundYOf, type GroundPiece } from '@/lib/babylon/adventure/world/pieces';
import type { WorldSource } from '@/lib/babylon/adventure/host/hostWorld';
import { buildHubWorld, v1Area, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { wrapCityWorld, type CityWorld } from '@/lib/adventure/city/cityWorld';
import { CITY_DISTRICTS } from '@/lib/adventure/city/cityLayout';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { createTraverseKit, type TraverseKit } from './traverseHook';
import { airGainCap } from './traverseModel';
import { mountTraverse, traverseOf, unmountTraverse, type TraverseRider } from './traverseMount';
import { CITY_ROUTES, RoutePilot, routeById, type PilotOut } from './traverseRoutes';
import { defaultTraverseTune, type TraverseTune } from './traverseTune';
import { isEdgePiece, traverseWorldOf, type TraverseWorldSource } from './traverseWorld';

type On = Partial<Pick<TraverseTune, 'climb' | 'vault' | 'superJump' | 'hoverBoard'>>;
const ALL: On = { climb: true, vault: true, superJump: true, hoverBoard: true };

/** The city as the mode builds it: Venice's world with its solids (the fences, benches, hoops, the boardwalk row), the city round it. */
function city(): CityWorld {
  const venice = buildHubWorld();
  venice.pieces.push(...hubSolids(v1Spots(), true));
  return wrapCityWorld(venice);
}
const CITY = city();

interface Rig { host: AdventureHost; kit: TraverseKit | null; tune: TraverseTune; ask: { hover: boolean; enabled: boolean } }
function rig(world: TraverseWorldSource & { source: WorldSource }, at: readonly [number, number], on: On | null, o: { yaw?: number; rideTop?: number } = {}): Rig {
  const y = world.source.groundY(at[0], at[1]) ?? 0;
  const host = new AdventureHost({
    world: world.source, save: emptyAdventureSave(0), playerSpawn: { pos: { x: at[0], y, z: at[1] }, yaw: o.yaw ?? 0 },
    ...(o.rideTop ? { rideTopOf: () => o.rideTop } : {}),
  });
  const p = host.movement.params;
  const tune = defaultTraverseTune({ stepUp: p.ground.stepUp, gravity: p.air.gravity, jumpSpeed: p.air.jumpSpeed }, on ?? {});
  const ask = { hover: false, enabled: true };
  const kit = on ? createTraverseKit({ world: traverseWorldOf(world), tune, hoverAsk: () => ask.hover, enabled: () => ask.enabled }) : null;
  if (kit) host.movement.setTraverse(kit);
  return { host, kit, tune, ask };
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** A restless thumb: the stick swings to a new place every so often, JUMP and DASH are pressed and held at random. With `seek`,
 *  half of the swings point at that spot from where the player is (a thumb that keeps going back at a wall). */
function fuzzer(seed: number, seek?: { at: readonly [number, number]; me: () => { x: number; z: number } }): (inp: MoveInput) => void {
  const rnd = mulberry(seed);
  let hold = 0, mx = 0, my = 0, jumpHeld = false, dashHeld = false, still = false;
  return (inp) => {
    if (--hold <= 0) {
      hold = 8 + Math.floor(rnd() * 70);
      still = rnd() < 0.15;
      const mag = still ? 0 : 0.3 + rnd() * 0.7;
      let a = rnd() * Math.PI * 2;
      if (seek && rnd() < 0.5) { const p = seek.me(); a = Math.atan2(seek.at[1] - p.z, seek.at[0] - p.x) + (rnd() - 0.5) * 0.4; }
      mx = Math.cos(a) * mag; my = Math.sin(a) * mag;
      jumpHeld = rnd() < 0.6; dashHeld = rnd() < (still ? 0.7 : 0.4);   // a still thumb often sits on DASH (the charge)
    }
    inp.camYaw = 0; inp.move.x = mx; inp.move.y = my;
    inp.jump = rnd() < (still ? 0.02 : 0.06); inp.jumpHeld = jumpHeld || inp.jump;
    inp.dash = rnd() < 0.03; inp.dashHeld = dashHeld || inp.dash;
  };
}

/** A host's player as one line (every field the movement system writes), for comparing two runs. */
const line = (h: AdventureHost): string => {
  const a = h.player;
  return [a.pos.x, a.pos.y, a.pos.z, a.vel.x, a.vel.y, a.vel.z, a.facingYaw, a.grounded, a.state, a.stateSec].join(',');
};

/** The six moves ship on since 2026-12-30 (the owner's pick); these tests are about each one alone, so they start from all of them off. */
const movesOff = (): void => { setFeelUser(true); setFeelSession(null); for (const k of ['climb', 'vault', 'superJump', 'hoverBoard', 'wallRun', 'grapple']) setFeelOverride(`traverse.${k}`, 0); };
beforeEach(movesOff);
afterEach(() => { resetFeelForTests(); });

describe('off: the open world as before', () => {
  it('with the six switches at 0 nothing is mounted on the host', () => {
    const r = rig(CITY, [608, 30], null);
    expect(mountTraverse(r.host, CITY)).toBeNull();
    expect(traverseOf(r.host)).toBeNull();
  });

  it('a kit with every move off leaves the run identical, tick for tick, to a host with none', () => {
    const starts: ReadonlyArray<readonly [number, number]> = [[608, 30], [33, 476], [225, 460], [548, 435], [CITY.spawn.pos.x, CITY.spawn.pos.z], [352, 256]];
    let ticks = 0, airborne = 0, moved = 0;
    for (const [i, at] of starts.entries()) {
      const plain = rig(CITY, at, null), off = rig(CITY, at, {});
      expect(off.kit).not.toBeNull();
      const fa = fuzzer(100 + i), fb = fuzzer(100 + i);
      plain.host.setInputSource(plain.host.playerId, fa);
      off.host.setInputSource(off.host.playerId, fb);
      const x0 = plain.host.player.pos.x, z0 = plain.host.player.pos.z;
      for (let t = 0; t < 2400; t++) {
        plain.host.tick(); off.host.tick();
        const a = line(plain.host), b = line(off.host);
        if (a !== b) throw new Error(`start ${i}, tick ${t}: with the kit off the run differs\n  none: ${a}\n  off:  ${b}`);
        ticks++;
        if (!plain.host.player.grounded) airborne++;
      }
      moved += Math.hypot(plain.host.player.pos.x - x0, plain.host.player.pos.z - z0);
      expect(off.kit!.state).toMatchObject({ move: 'none', charge: 0, hover: false, lift: 0, climbs: 0, vaults: 0, superJumps: 0 });
      expect(off.kit!.airStops).toBe(0);
    }
    // the comparison saw real play: the run, and a good share of it in the air
    expect(ticks).toBe(starts.length * 2400);
    expect(airborne).toBeGreaterThan(ticks * 0.1);
    expect(moved).toBeGreaterThan(20);
  });

  it('a kit that stands aside (inside a room) is the same as none', () => {
    const plain = rig(CITY, [225, 460], null), aside = rig(CITY, [225, 460], ALL);
    aside.ask.enabled = false;
    plain.host.setInputSource(plain.host.playerId, fuzzer(7));
    aside.host.setInputSource(aside.host.playerId, fuzzer(7));
    for (let t = 0; t < 1800; t++) {
      plain.host.tick(); aside.host.tick();
      expect(line(aside.host), `tick ${t}`).toBe(line(plain.host));
    }
  });
});

/** Run east along z at the start's height, jumping once past `jumpAtX` with JUMP held. Returns the player after `ticks`. */
function runEastAndJump(r: Rig, jumpAtX: number, ticks: number): AdventureHost['player'] {
  let jumped = false;
  r.host.setInputSource(r.host.playerId, (inp) => {
    inp.camYaw = 0; inp.move.x = 1; inp.move.y = 0;
    inp.jump = !jumped && r.host.player.pos.x >= jumpAtX; inp.jumpHeld = true;
    if (inp.jump) jumped = true;
  });
  for (let t = 0; t < ticks; t++) r.host.tick();
  return r.host.player;
}

describe('today, measured: what the sim\'s air does without the kit', () => {
  // city.3.14.box.20: a double container stack, x 39..53, z 489..495, 5.2 m tall. The plain jump's apex is about 2.2 m.
  it('a plain jump INTO a 5.2 m face ends on its roof; with the kit on, the face is solid', () => {
    const none = runEastAndJump(rig(CITY, [25, 492], null), 36, 150);
    expect(none.pos.y).toBe(5.2);
    expect(none.grounded).toBe(true);
    const on = rig(CITY, [25, 492], { vault: true });   // any one switch: the solid rule, no climbing
    const kept = runEastAndJump(on, 36, 150);
    expect(kept.pos.y).toBe(0);
    expect(kept.pos.x).toBeLessThan(39);
    expect(on.kit!.airStops).toBeGreaterThan(0);
  });

  it('in Venice alone a jump over the park\'s 1 m rim falls out of the world; with the kit on the rim holds', () => {
    const venice = (): TraverseWorldSource & { source: WorldSource } => buildHubWorld();
    const a = v1Area();
    const none = runEastAndJump(rig(venice(), [a.maxX - 12, 0], null), a.maxX - 3, 240);
    expect(none.pos.x).toBeGreaterThan(a.maxX + 1);
    expect(none.pos.y).toBeLessThan(-20);
    const kept = runEastAndJump(rig(venice(), [a.maxX - 12, 0], { vault: true }), a.maxX - 3, 240);
    expect(kept.pos.x).toBeLessThanOrEqual(a.maxX);
    expect(kept.pos.y).toBe(0);
    expect(kept.grounded).toBe(true);
  });
});

/** What must hold after every step with the kit on. */
function checkStep(world: TraverseWorldSource & { source: WorldSource }, r: Rig, edge: (x: number, z: number) => boolean, what: string): void {
  const a = r.host.player, p = a.pos;
  if (!(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z))) throw new Error(`${what}: not a number`);
  const b = world.source.bounds;
  if (b && (p.x < b.minX || p.x > b.maxX || p.z < b.minZ || p.z > b.maxZ)) throw new Error(`${what}: out of the world at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`);
  const g = world.source.groundY(p.x, p.z);
  if (g === null) throw new Error(`${what}: over a void at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`);
  if (g - p.y > r.tune.stepUp + 1e-6) throw new Error(`${what}: ${(g - p.y).toFixed(2)} m under the ground at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)} (${a.state}, ${r.kit?.state.move})`);
  if (a.grounded && a.state === 'ground' && Math.abs(p.y - g) > r.tune.stepUp + 1e-6) throw new Error(`${what}: standing ${(p.y - g).toFixed(2)} m off the ground`);
  if (edge(p.x, p.z)) throw new Error(`${what}: on the world's edge at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`);
}

function runRoute(id: string, on: On, maxSec = 40): { done: boolean; sec: number; kit: TraverseKit; host: AdventureHost; leg: number } {
  const route = routeById(id)!;
  const r = rig(CITY, route.start, on);
  const tw = traverseWorldOf(CITY);
  const pilot = new RoutePilot(route);
  const out: PilotOut = { moveX: 0, moveZ: 0, jump: false, jumpHeld: false, dashHeld: false };
  r.host.setInputSource(r.host.playerId, (inp) => {
    pilot.step(1 / 60, { pos: r.host.player.pos, grounded: r.host.player.grounded, charge: r.kit!.state.charge, chargeFull: r.tune.superChargeSec, groundY: CITY.source.groundY }, out);
    inp.camYaw = 0; inp.move.x = out.moveX; inp.move.y = out.moveZ;
    inp.jump = out.jump; inp.jumpHeld = out.jumpHeld; inp.dash = false; inp.dashHeld = out.dashHeld;
  });
  for (let t = 0; t < maxSec * 60 && !pilot.done; t++) {
    r.host.tick();
    checkStep(CITY, r, tw.edge, `${id}, leg ${pilot.leg}, tick ${t}`);
  }
  return { done: pilot.done, sec: pilot.sec, kit: r.kit!, host: r.host, leg: pilot.leg };
}

describe('the routes, run by a scripted player with the stick, JUMP and DASH', () => {
  it('the routes are data: three rooftop lines and a vault, each naming the switches it needs', () => {
    expect(CITY_ROUTES.map((r) => r.id)).toEqual(['yard.containers', 'yard.stack', 'yard.shed', 'square.stone']);
    const walkable = new Set(CITY_DISTRICTS.filter((d) => d.walkable).map((d) => d.id));
    for (const r of CITY_ROUTES) {
      expect(r.legs.length).toBeGreaterThanOrEqual(3);
      expect(r.needs.length).toBeGreaterThan(0);
      expect(walkable.has(r.district), `${r.id}: ${r.district}`).toBe(true);
      // every leg ends where the city's ground is at the height the route says, and the route ends back on the street
      expect(CITY.source.groundY(r.start[0], r.start[1])).toBe(0);
      for (const l of r.legs) expect(CITY.source.groundY(l.to[0], l.to[1]), `${r.id} → ${l.to}`).toBe(l.y);
      expect(r.legs[r.legs.length - 1].y).toBe(0);
    }
    expect(CITY_ROUTES.filter((r) => Math.max(...r.legs.map((l) => l.y)) >= 2.6)).toHaveLength(3);
  });

  it('Container Line: a jump and a catch onto a 2.6 m box, two 4 m gaps, a drop', () => {
    const r = runRoute('yard.containers', { climb: true });
    expect(r.done).toBe(true);
    expect(r.sec).toBeLessThan(15);
    expect(r.kit.state.climbs).toBe(1);
    expect(r.host.player.pos.y).toBe(0);
  });

  it('The Stack: up a box, across a gap, the double stack\'s face caught and climbed, a 5.2 m drop', () => {
    const r = runRoute('yard.stack', { climb: true });
    expect(r.done).toBe(true);
    expect(r.sec).toBeLessThan(15);
    expect(r.kit.state.climbs).toBe(2);
    expect(r.host.player.pos.y).toBe(0);
  });

  it('Shed Roof: a full charge, the 5 m edge caught, the roof\'s length, a drop', () => {
    const r = runRoute('yard.shed', { superJump: true, climb: true });
    expect(r.done).toBe(true);
    expect(r.sec).toBeLessThan(15);
    expect(r.kit.state.superJumps).toBe(1);
    expect(r.kit.state.climbs).toBe(1);
  });

  it('Map Stone Vault: over the stone at a run, in one move', () => {
    const r = runRoute('square.stone', { vault: true });
    expect(r.done).toBe(true);
    expect(r.sec).toBeLessThan(5);
    expect(r.kit.state.vaults).toBe(1);
  });

  it('every route also runs with all four switches on', () => {
    for (const route of CITY_ROUTES) expect(runRoute(route.id, ALL).done, route.id).toBe(true);
  });

  it('the rooftop lines need their switches: with only the solid rule on, the pilot never gets up', () => {
    for (const id of ['yard.containers', 'yard.stack', 'yard.shed']) {
      const r = runRoute(id, { vault: true }, 12);
      expect(r.done, id).toBe(false);
      expect(r.host.player.pos.y, id).toBeLessThan(2.5);
    }
    // the shed needs the charge: climbing alone cannot reach a 5 m edge from the street
    expect(runRoute('yard.shed', { climb: true }, 12).done).toBe(false);
  });
});

describe('never: random input, the kit on', () => {
  it('minutes of a restless thumb: never under the ground, out of the world or on its edge, and never too high in one airtime', () => {
    const tw = traverseWorldOf(CITY);
    const park = v1Area();
    // [start, the spot half of the thumb's swings point at]
    type Pt = readonly [number, number];
    const starts: ReadonlyArray<readonly [Pt, Pt?]> = [
      [[608, 36], [608, 40]], [[33, 476], [46, 476]], [[225, 460], [238, 460]], [[548, 435], [576, 435]],   // the stone, the boxes, the shed
      [[41, 476], [64, 476]], [[269, 460], [274, 476]], [[570, 435]], [[255, 468], [274, 460]],             // up on the routes' roofs, and between the stacks
      [[CITY.spawn.pos.x, CITY.spawn.pos.z]], [[park.minX + 3, (park.minZ + park.maxZ) / 2], [park.minX - 5, (park.minZ + park.maxZ) / 2]],   // Venice's park, its west rim
      [[park.maxX - 2, 0]], [[-64, -72], [-64, -77]],                                                         // the seam; the boardwalk row (3 m)
      [[352, 256]], [[800, 192]], [[416, 512]],
    ];
    // the sim's own air dash on a plain jump, pressed at take-off (its most): less gravity for the dash's length
    const P = rig(CITY, [608, 30], null).host.movement.params.air;
    const vDash = P.jumpSpeed - P.gravity * P.airDashGravity * P.airDashSec, vNone = P.jumpSpeed - P.gravity * P.airDashSec;
    const dashGain = 0.5 * P.gravity * (1 - P.airDashGravity) * P.airDashSec ** 2 + (vDash * vDash - vNone * vNone) / (2 * P.gravity);
    expect(dashGain).toBeGreaterThan(1);
    expect(dashGain).toBeLessThan(2);
    let climbs = 0, vaults = 0, supers = 0, stops = 0, roofTicks = 0;
    for (const [i, [at, seek]] of starts.entries()) {
      const r = rig(CITY, at, ALL, { rideTop: 13 });
      const cap = airGainCap(r.tune, dashGain);
      const f = fuzzer(900 + i, seek ? { at: seek, me: () => r.host.player.pos } : undefined), rnd = mulberry(40 + i);
      r.host.setInputSource(r.host.playerId, (inp) => { f(inp); if (rnd() < 0.004) r.ask.hover = !r.ask.hover; });
      let leftY = r.host.player.pos.y;
      for (let t = 0; t < 3600; t++) {
        r.host.tick();
        checkStep(CITY, r, tw.edge, `start ${i}, tick ${t}`);
        const a = r.host.player;
        if (a.grounded) { leftY = a.pos.y; if (a.pos.y > 2) roofTicks++; }
        else if (a.pos.y - leftY > cap + 1e-6) throw new Error(`start ${i}, tick ${t}: ${(a.pos.y - leftY).toFixed(2)} m above the surface left (cap ${cap.toFixed(2)})`);
      }
      climbs += r.kit!.state.climbs; vaults += r.kit!.state.vaults; supers += r.kit!.state.superJumps; stops += r.kit!.airStops;
    }
    // the thumb really did use the kit
    expect(climbs).toBeGreaterThan(10);
    expect(supers).toBeGreaterThan(10);
    expect(vaults).toBeGreaterThanOrEqual(0);   // a random thumb seldom meets a low thin thing at a run: the next test does
    expect(stops).toBeGreaterThan(100);
    expect(roofTicks).toBeGreaterThan(600);
  });

  it('a thumb pressing JUMP at random, back and forth across the Map Stone and a park bench: vaults, climbs and plain jumps, never in the solid', () => {
    const tw = traverseWorldOf(CITY);
    const bench = CITY.pieces.find((p) => p.id.startsWith('venice.bench.'))!;
    expect(bench.maxX - bench.minX).toBeLessThan(0.6);   // thin along x: crossed east and west
    const bz = (bench.minZ + bench.maxZ) / 2, bx = (bench.minX + bench.maxX) / 2;
    const lines: Array<{ a: readonly [number, number]; b: readonly [number, number] }> = [
      { a: [608, 33], b: [608, 47] },          // the stone, north and south of it
      { a: [bx - 6, bz], b: [bx + 6, bz] },    // the bench, west and east of it
    ];
    let vaults = 0;
    for (const [i, ln] of lines.entries()) {
      const r = rig(CITY, ln.a, ALL);
      const rnd = mulberry(70 + i);
      let to = ln.b;
      r.host.setInputSource(r.host.playerId, (inp) => {
        const p = r.host.player.pos;
        if (Math.hypot(to[0] - p.x, to[1] - p.z) < 1) to = to === ln.b ? ln.a : ln.b;
        const d = Math.hypot(to[0] - p.x, to[1] - p.z) || 1;
        inp.camYaw = 0; inp.move.x = (to[0] - p.x) / d; inp.move.y = (to[1] - p.z) / d;
        // JUMP only off the ground (in the air it is the sim's air dash, which throws the body far past the line)
        inp.jump = r.host.player.grounded && rnd() < 0.08; inp.jumpHeld = rnd() < 0.5; inp.dash = false; inp.dashHeld = false;
      });
      for (let t = 0; t < 3600; t++) { r.host.tick(); checkStep(CITY, r, tw.edge, `line ${i}, tick ${t}`); }
      expect(r.kit!.state.vaults, `line ${i}`).toBeGreaterThan(0);
      vaults += r.kit!.state.vaults;
    }
    expect(vaults).toBeGreaterThanOrEqual(5);
  });

  /** A yard with one wall across it, `top` metres tall and 6 m deep, 3 m ahead of the start. */
  function yard(top: number): TraverseWorldSource & { source: WorldSource } {
    const pieces: GroundPiece[] = [flat('floor', -30, 30, -30, 30, 0), block('wall', -30, 30, 3, 9, top)];
    return { pieces, source: { groundY: (x, z) => groundYOf(pieces, x, z), clear: (a, b) => clearBetween(pieces, a, b), rails: { id: 'none', segments: [] }, walls: [], bounds: { minX: -30, maxX: 30, minZ: -30, maxZ: 30 } } };
  }
  /** Charge fully at the wall's foot, jump, steer in, dash in the air; again and again. Returns the highest the player ever stood. */
  function assault(world: TraverseWorldSource & { source: WorldSource }, sec: number): number {
    const r = rig(world, [0, 2.2], ALL);
    const rnd = mulberry(5);
    r.host.setInputSource(r.host.playerId, (inp) => {
      const a = r.host.player, full = r.kit!.state.charge >= r.tune.superChargeSec - 1e-6;
      inp.camYaw = 0; inp.move.x = 0;
      if (a.grounded && !full) { inp.move.y = 0; inp.dashHeld = true; inp.jump = false; }
      else { inp.move.y = 1; inp.dashHeld = a.grounded; inp.jump = a.grounded || rnd() < 0.2; inp.dash = !a.grounded && rnd() < 0.1; }
      inp.jumpHeld = true;
    });
    let stood = 0;
    for (let t = 0; t < sec * 60; t++) {
      r.host.tick();
      checkStep(world, r, () => false, `the wall, tick ${t}`);
      if (r.host.player.grounded) stood = Math.max(stood, r.host.player.pos.y);
    }
    return stood;
  }

  it('height does not chain: a wall just under the cap is topped, a wall over it never is', () => {
    const t = defaultTraverseTune({ stepUp: 0.45, gravity: 28, jumpSpeed: 11.1 }, ALL);
    expect(assault(yard(t.superApexM + t.grabReachM - 0.3), 20)).toBe(t.superApexM + t.grabReachM - 0.3);
    expect(assault(yard(t.superApexM + t.grabReachM + 0.6), 40)).toBe(0);
    expect(assault(yard(12), 40)).toBe(0);
  });

  it('the world\'s edge holds against a full super-jump: the park\'s west rim and the no-go wall behind it', () => {
    const a = v1Area(), z = (a.minZ + a.maxZ) / 2;
    const script = (r: Rig) => (inp: MoveInput): void => {
      const me = r.host.player, full = !!r.kit && r.kit.state.charge >= r.tune.superChargeSec - 1e-6;
      inp.camYaw = 0; inp.move.y = 0; inp.jumpHeld = true;
      if (r.kit && me.grounded && !full) { inp.move.x = 0; inp.dashHeld = true; inp.jump = false; }
      else { inp.move.x = -1; inp.dashHeld = false; inp.jump = me.grounded; inp.dash = false; }
    };
    const on = rig(CITY, [a.minX + 1.5, z], ALL);
    on.host.setInputSource(on.host.playerId, script(on));
    const tw = traverseWorldOf(CITY);
    for (let t = 0; t < 1200; t++) {
      on.host.tick();
      checkStep(CITY, on, tw.edge, `the rim, tick ${t}`);
      expect(on.host.player.pos.x).toBeGreaterThanOrEqual(a.minX - 1e-6);
    }
    expect(on.kit!.state.superJumps).toBeGreaterThan(3);
    // the control: without the kit the same thumb is over the rim and onto the no-go block within a jump
    const none = rig(CITY, [a.minX + 1.5, z], null);
    none.host.setInputSource(none.host.playerId, script(none));
    for (let t = 0; t < 240; t++) none.host.tick();
    expect(none.host.player.pos.x).toBeLessThan(a.minX - 1);
    expect(CITY.index.at(none.host.player.pos.x, z).some((p) => isEdgePiece(p.id))).toBe(true);
  });
});

describe('the hover board', () => {
  const east = (r: Rig, o: { dashAt?: number } = {}) => {
    let t = 0;
    r.host.setInputSource(r.host.playerId, (inp) => { inp.camYaw = 0; inp.move.x = 1; inp.move.y = 0; inp.jump = false; inp.dash = t === o.dashAt; inp.dashHeld = false; t++; });
  };
  const speed = (h: AdventureHost): number => Math.hypot(h.player.vel.x, h.player.vel.z);

  it('floats (drawing only), rides at the board\'s pace, and a dash boosts it for a while', () => {
    const r = rig(CITY, [560, 60], ALL, { rideTop: 13 });   // the square's open floor
    r.ask.hover = true;
    east(r, { dashAt: 240 });
    let top = 0;
    for (let t = 0; t < 240; t++) { r.host.tick(); top = Math.max(top, speed(r.host)); expect(r.host.player.pos.y).toBe(0); }
    expect(r.kit!.state.hover).toBe(true);
    expect(r.kit!.state.lift).toBeGreaterThan(r.tune.hoverFloatM * 0.95);
    expect(top).toBeGreaterThan(12);
    expect(top).toBeLessThanOrEqual(13 * 1.05 + 1e-6);          // the ride's pace × the run feel (a guest: within 5 %)
    let boosted = 0;
    for (let t = 0; t < 60; t++) { r.host.tick(); boosted = Math.max(boosted, speed(r.host)); }
    expect(boosted).toBeGreaterThan(top * 1.2);
    expect(boosted).toBeLessThanOrEqual(top * r.tune.hoverBoostMult + 1e-6);
    for (let t = 0; t < 600; t++) r.host.tick();                 // the boost is over: back toward the board's pace
    expect(speed(r.host)).toBeLessThanOrEqual(top + 0.5);
  });

  it('off a 5.2 m roof it glides: the fall never passes the sink, and it lands exactly on the street', () => {
    // city.6.14.box.02's roof (x 267..281, z 457..463, 5.2 m)
    const glide = rig(CITY, [270, 460], ALL, { rideTop: 13 });
    glide.ask.hover = true;
    east(glide);
    let worst = 0, air = 0;
    for (let t = 0; t < 600 && !(glide.host.player.grounded && glide.host.player.pos.y === 0); t++) {
      glide.host.tick();
      if (!glide.host.player.grounded) { air++; worst = Math.min(worst, glide.host.player.vel.y); glide.ask.hover = false; }   // the city's board view lets go at the ledge
    }
    expect(glide.host.player.pos.y).toBe(0);
    expect(worst).toBeGreaterThanOrEqual(-glide.tune.hoverGlideSink - 1e-9);
    expect(air / 60).toBeGreaterThan(5.2 / glide.tune.hoverGlideSink - 0.2);
    glide.host.tick();
    expect(glide.kit!.state.hover).toBe(false);   // the ask had gone: the ride ends on the landing
    // the control: on foot the same run-off falls far faster
    const foot = rig(CITY, [270, 460], ALL);
    east(foot);
    let footWorst = 0;
    for (let t = 0; t < 300; t++) { foot.host.tick(); footWorst = Math.min(footWorst, foot.host.player.vel.y); }
    expect(footWorst).toBeLessThan(-12);
  });

  it('on the board JUMP is the plain hop: no climb, no vault, no charge', () => {
    const r = rig(CITY, [33, 476], ALL, { rideTop: 13 });
    r.ask.hover = true;
    const kept = runEastAndJump(r, 38, 180);
    expect(kept.pos.y).toBe(0);
    expect(r.kit!.state).toMatchObject({ climbs: 0, vaults: 0, superJumps: 0 });
  });
});

describe('mounted on a host through the knobs', () => {
  const play = (name: string, calls: string[]) => { calls.push(name); return { name }; };
  it('with traverse.climb turned on: the kit is handed to the movement system, poses the body through a climb, and lets go', () => {
    setFeelUser(true); setFeelSession(null);
    expect(setFeelOverride('traverse.climb', 1)).toBe(1);
    const r = rig(CITY, [36.5, 476], null, { yaw: Math.PI / 2 });
    const m = mountTraverse(r.host, CITY)!;
    expect(m).not.toBeNull();
    expect(traverseOf(r.host)).toBe(m);
    expect(m.kit.tune).toMatchObject({ climb: true, vault: false, superJump: false, hoverBoard: false });
    const calls: string[] = [];
    const rider: TraverseRider & { animator: { currentGroup: unknown } } = {
      animator: { play: (n: string) => (rider.animator.currentGroup = play(n, calls)), currentGroup: null },
      body: { position: { y: 0 } }, clip: () => 'freerun_run',
    };
    m.bindView(rider);
    let jumped = false;
    r.host.setInputSource(r.host.playerId, (inp) => { m.input(inp); inp.camYaw = 0; inp.move.x = m.stats().climbs ? 0 : 1; inp.move.y = 0; inp.jump = !jumped && r.host.player.pos.x >= 38.2; inp.jumpHeld = true; if (inp.jump) jumped = true; });
    const seen = new Set<string>();
    for (let t = 0; t < 240; t++) { r.host.tick(); m.frame(1 / 60); seen.add(m.stats().move); }
    expect(seen.has('climb')).toBe(true);
    expect(r.host.player.pos.y).toBe(2.6);
    expect(calls.filter((c, i) => c !== calls[i - 1])).toEqual(['freerun_rise', 'freerun_land_light', 'freerun_run']);
    expect(m.stats()).toMatchObject({ move: 'none', climbs: 1, route: null });
    // a probe's route run takes the stick
    expect(m.run('nope')).toBe(false);
    expect(m.run('yard.containers')).toBe(true);
    expect(m.stats().route).toBe('yard.containers');
    unmountTraverse(r.host);
    expect(traverseOf(r.host)).toBeNull();
  });

  it('the float is added to the body after it is placed, and the mount takes the kit off again', () => {
    setFeelUser(true); setFeelSession(null);
    setFeelOverride('traverse.hoverBoard', 1);
    const r = rig(CITY, [560, 60], null);
    const m = mountTraverse(r.host, CITY)!;
    const rider: TraverseRider = { animator: { play: () => null, currentGroup: null }, body: { position: { y: 0 } }, clip: () => null };
    m.bindView(rider);
    for (let t = 0; t < 30; t++) { r.host.tick(); rider.body.position.y = r.host.player.pos.y; m.frame(1 / 60); }
    expect(rider.body.position.y).toBe(0);   // nobody is on the city's board: no float
    m.dispose();
    // off again: a jump into a face is the sim's own once more (the roof), which is how the test knows the kit is gone
    const again = rig(CITY, [25, 492], null);
    const m2 = mountTraverse(again.host, CITY)!;
    m2.dispose();
    expect(runEastAndJump(again, 36, 150).pos.y).toBe(5.2);
  });
});

describe('nowhere to be stuck', () => {
  // With the solid rule on, the sim's old way out of a walled-in spot (jump into a wall, land on its roof) is gone. So: is there
  // anywhere the kit can get to that it cannot get back from? The city on a 2 m grid (a 1 m grid measured the same, 2026-12-23):
  // from the square, flood everything reachable going up at most `up` per cell (any drop); then flood backwards for everything
  // that can reach the square. A cell in the first and not in the second is a trap.
  it('every place the kit can reach in the city can reach the square again (on foot plus the kit)', () => {
    const tw = traverseWorldOf(CITY), b = CITY.source.bounds!, S = 2;
    const W = Math.floor((b.maxX - b.minX) / S), H = Math.floor((b.maxZ - b.minZ) / S);
    const g = new Float32Array(W * H), shut = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = b.minX + (i + 0.5) * S, z = b.minZ + (j + 0.5) * S, y = CITY.source.groundY(x, z);
      g[j * W + i] = y ?? 0; shut[j * W + i] = y === null || tw.edge(x, z) ? 1 : 0;
    }
    const start = Math.floor((30 - b.minZ) / S) * W + Math.floor((608 - b.minX) / S);
    const flood = (ok: (from: number, to: number) => boolean): Uint8Array => {
      const s = new Uint8Array(W * H), q = [start];
      s[start] = 1;
      while (q.length) {
        const c = q.pop()!, ci = c % W, cj = (c - ci) / W;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ni = ci + di, nj = cj + dj;
          if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
          const n = nj * W + ni;
          if (!s[n] && !shut[n] && ok(c, n)) { s[n] = 1; q.push(n); }
        }
      }
      return s;
    };
    const t = defaultTraverseTune({ stepUp: 0.45, gravity: 28, jumpSpeed: 11.1 }, ALL);
    for (const up of [(11.1 * 11.1) / 56 + t.grabReachM, t.superApexM + t.grabReachM]) {   // the plain jump and a catch; a full charge and a catch
      const out = flood((from, to) => g[to] - g[from] <= up), back = flood((from, to) => g[from] - g[to] <= up);
      let reach = 0, roofs = 0, traps = 0;
      for (let n = 0; n < W * H; n++) if (out[n]) { reach++; if (g[n] > 2) roofs++; if (!back[n]) traps++; }
      expect(reach).toBeGreaterThan(200_000);
      expect(roofs, `roof cells within ${up.toFixed(1)} m`).toBeGreaterThan(1000);
      expect(traps, `traps within ${up.toFixed(1)} m`).toBe(0);
    }
  });
});
