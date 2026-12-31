// lane/travel: the city's side of the one motion. The button, the kickers on the real city, the deck and the hint, and a scripted ride over a
// real kicker into flight and down again on the real host.
import { afterEach, describe, expect, it } from 'vitest';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave, neutralInput } from '@/lib/babylon/adventure/contracts';
import { pieceY } from '@/lib/babylon/adventure/world/pieces';
import { buildHubWorld, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { wrapCityWorld } from '@/lib/adventure/city/cityWorld';
import { DOORS_OFF } from '@/lib/adventure/city/cityDoors';
import { cityLifeTwoPlan } from '@/lib/adventure/city/cityLifeTwo';
import { clearAt } from '@/lib/adventure/city/cityServices';
import { ERRAND_PLACES } from '@/lib/adventure/city/cityErrands';
import { boardTopSpeed, inSquare, onStreet, type Ride } from '@/lib/adventure/city/cityVehicles';
import { rideNearAt, rideNearGeometry } from '@/lib/adventure/city/cityRideView';
import { buildCoastWorld } from '@/lib/adventure/coast/zoneWorld';
import { travelDeck, travelHint } from '@/components/adventure/travel-deck';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { cityPieces } from '@/lib/adventure/city/cityBlocks';
import { cityRamps, KICKER, SKYFIELD_STRIP } from './cityRamps';
import { rampGround, rampRun } from './templates';
import { NO_TRAVEL, Travel, travelUi, type TravelState } from './travel';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { TRAVEL_FLOW, TRAVEL_PLANE, TRAVEL_POSES, TRAVEL_WHISTLE, travelFlowOn, travelPlaneOn, travelWhistleOn } from './travelTune';

afterEach(() => { resetFeelForTests(); travelUi.reset(); });

const clear = (x: number, z: number) => clearAt(x, z, DOORS_OFF);
const PLAN = cityLifeTwoPlan({ doors: DOORS_OFF, routineDoors: [], rings: [], clear }, { clock: false, pick: 'clear', vehicles: true, spotsOn: false });
const RAMPS = cityRamps(PLAN.racks, clear, PLAN.spots.map((s) => s.at));

describe('the switches', () => {
  it('the one motion and the plane are on (the owner saw the film, 2026-12-28), the whistle and the flying poses too (the owner\'s yes, 2026-12-29); a page nothing drives is told nothing', () => {
    expect([TRAVEL_FLOW, TRAVEL_PLANE, TRAVEL_WHISTLE]).toEqual([1, 1, 1]);
    expect(TRAVEL_POSES).toBe(1);
    for (const id of ['travel.poses', 'travel.whistle']) expect(FEEL_KNOB_BY_ID.get(id)?.def, id).toBe(1);
    expect([travelFlowOn(), travelPlaneOn(), travelWhistleOn()]).toEqual([true, true, true]);
    setFeelUser(true); setFeelSession(null); setFeelOverride('travel.flow', 0);
    expect([travelFlowOn(), travelPlaneOn(), travelWhistleOn()]).toEqual([false, false, false]);   // the plane and the whistle need the motion
    expect(travelDeck(NO_TRAVEL)).toBeUndefined();
    expect(travelHint(NO_TRAVEL, 'pad')).toBe('');
  });
});

describe('the kickers', () => {
  it('stand on the street, clear of everything, off every ring, most stops with one', () => {
    expect(RAMPS.length).toBeGreaterThanOrEqual(6);
    for (const p of RAMPS) {
      expect(onStreet(p.at[0], p.at[2]), p.id).toBe(true);
      expect(inSquare(p.at[0], p.at[2]), p.id).toBe(false);
      for (const s of PLAN.spots) expect(Math.hypot(s.at[0] - p.at[0], s.at[1] - p.at[2]), `${p.id} ${s.id}`).toBeGreaterThan(KICKER.ringM);
    }
  });
  it('are ground the way they are drawn: the foot, the lip and the four turns', () => {
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const p = { id: 'k', kind: 'ramp' as const, at: [10, 0, 20] as const, yaw, length: 5, width: 3, rise: 1.5 };
      const g = rampGround(p), { axis, up } = rampRun(p), end = (s: number) => (axis === 'x' ? pieceY(g, 10 + s * up, 20) : pieceY(g, 10, 20 + s * up));
      expect(end(-2.499)!).toBeCloseTo(0, 2);
      expect(end(2.499)!).toBeCloseTo(1.5, 2);
      // the sin / cos of the yaw is the way up (0 = +z)
      expect(axis === 'x' ? Math.sin(yaw) * up : Math.cos(yaw) * up).toBeCloseTo(1, 6);
      const m = rideNearGeometry([], [], [p]);
      expect(m.idx.length / 3).toBe(10);
      for (let k = 0; k < m.idx.length; k += 3) {   // every face turned out (Babylon's front: against the normal's cross product)
        const v = [0, 1, 2].map((j) => m.pos.slice(m.idx[k + j] * 3, m.idx[k + j] * 3 + 3)), n = m.nrm.slice(m.idx[k] * 3, m.idx[k] * 3 + 3);
        const a = v[1].map((q, i) => q - v[0][i]), b = v[2].map((q, i) => q - v[0][i]);
        const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        const area = Math.hypot(...c);
        if (area > 1e-6) expect((c[0] * n[0] + c[1] * n[1] + c[2] * n[2]) / area, `yaw ${yaw} tri ${k / 3}`).toBeLessThan(-0.99);
      }
    }
  });
});

describe('what the kickers cost', () => {
  it('no draw of their own (the racks\' near mesh carries them), and at most 20 triangles more on a phone, 50 on a computer', () => {
    for (const tier of ['mobile', 'desktop'] as const) for (const [x, z] of [...RAMPS.map((p) => [p.at[0], p.at[2]] as const), ...PLAN.racks.map((r) => r.ring)]) {
      const n = rideNearAt(PLAN.racks, ERRAND_PLACES, x, z, tier, RAMPS), tris = (r: typeof RAMPS) => rideNearGeometry(n.racks, n.places, r).idx.length / 3;
      expect(tris(n.ramps) - tris([])).toBeLessThanOrEqual(tier === 'mobile' ? 20 : 50);
    }
  });
});

describe('the one button', () => {
  const setup = () => {
    const me = { state: 'ground' as string, grounded: true, pos: { x: 0, y: 0, z: 0 } };
    const ride = { ride: 'none' as Ride, boardOk: true };
    const asks: Ride[] = [];
    const t = new Travel(() => me as never, { getSnapshot: () => ride, request: (r) => { asks.push(r); ride.ride = r; } });
    const press = () => { const i = neutralInput(); t.input(i, { fuse: true, descendHeld: false }); expect(i.fuse).toBe(false); };
    return { me, ride, asks, t, press };
  };
  it('on foot: the board out, then away; nowhere to ride: nothing', () => {
    const s = setup();
    s.press(); s.press();
    s.ride.boardOk = false; s.press();
    expect(s.asks).toEqual(['board', 'none']);
  });
  it('taking off puts the board away; readied in flight, you touch down rolling', () => {
    const s = setup();
    s.press();
    s.me.state = 'flight'; s.me.grounded = false; s.t.frame();
    expect(s.asks).toEqual(['board', 'none']);
    expect(travelUi.getSnapshot()).toEqual({ on: true, way: 'fly', air: false, board: true, ready: false, plane: null, wing: null });
    s.press(); s.t.frame();
    expect(travelUi.getSnapshot().ready).toBe(true);
    s.me.state = 'ground'; s.me.grounded = true; s.t.frame();
    expect(s.asks).toEqual(['board', 'none', 'board']);
    s.press(); s.me.state = 'flight'; s.me.grounded = false; s.press(); s.press(); s.t.frame();   // readied and changed your mind
    s.me.state = 'ground'; s.me.grounded = true; s.t.frame();
    expect(s.asks.at(-1)).toBe('none');
  });
  it('L1 reaches a flyer, and the coast (no board there) offers none', () => {
    const t = new Travel(() => ({ state: 'flight', grounded: false }) as never, null), i = neutralInput();
    t.input(i, { fuse: true, descendHeld: true }); t.frame();
    expect(i.descendHeld).toBe(true);
    expect(travelUi.getSnapshot().board).toBe(false);
  });
  it('by the plane the button gets you in (the board away first), in it out again', () => {
    const s = setup(), did: string[] = [], p = { flown: false, refused: null, near: () => true, getIn: () => { did.push('in'); p.flown = true; }, getOut: () => { did.push('out'); } };
    s.press(); s.t.usePlane(p); s.t.frame();
    expect(travelUi.getSnapshot().plane).toBe('near');
    s.press(); s.t.frame(); s.press();
    expect(did).toEqual(['in', 'out']);
    expect(s.asks).toEqual(['board', 'none']);
    expect(travelUi.getSnapshot().way).toBe('plane');
  });
  it('lane/switch-on-world: R1 is the hook on foot, never in the plane; the hint names each move by the one button that does it', () => {
    const s = setup(); let hooks = 0; const says = { hook: true, wall: false, charge: false, superJump: true };
    s.t.useKit({ hook: () => { hooks++; }, says: () => says });
    const lock = () => s.t.input(neutralInput(), { fuse: false, descendHeld: false, lock: true });
    lock(); s.t.frame(1);
    expect(hooks).toBe(1);
    expect(travelUi.getSnapshot().kit).toEqual(says);
    s.me.state = 'flight'; s.me.grounded = false; s.t.frame(1);
    expect(travelUi.getSnapshot().kit).toBeNull();
    const p = { flown: true, refused: null, near: () => true, getIn: () => {}, getOut: () => {} };
    s.t.usePlane(p); lock(); expect(hooks).toBe(1);
    const on = (kit: Partial<typeof says>, over: Partial<TravelState> = {}): string => travelHint({ on: true, way: 'foot', air: false, board: true, ready: false, plane: null, wing: null, kit: { ...says, hook: false, ...kit }, ...over }, 'touch');
    expect(on({ wall: true }, { air: true })).toMatch(/JUMP off the wall/);
    expect(on({ charge: true })).toMatch(/JUMP now for a high jump/);
    expect(on({})).toMatch(/JUMP twice to fly/);
    expect(on({}, { air: true })).toMatch(/JUMP again to fly/);
  });
  it('the strip is where the runway is painted, and it is clear and long enough on the real city', () => {
    const paint = cityPieces(DOORS_OFF).flatMap((p) => p.ground).filter((g) => g.color === '#3E4044');
    const S = SKYFIELD_STRIP, world = wrapCityWorld(buildHubWorld());
    expect([Math.min(...paint.map((g) => g.minX)), Math.max(...paint.map((g) => g.maxX))]).toEqual([S.at[0] - S.length / 2, S.at[0] + S.length / 2]);
    for (let x = S.at[0] - S.length / 2 + 4; x < S.at[0] + S.length / 2 - 4; x += 4) for (const z of [-9, 0, 9]) expect(world.source.groundY(x, S.at[2] + z), `${x} ${z}`).toBe(0);
  });
  it('the deck keeps the jump one button (a new label would let go of a held press), and the words are short', () => {
    const s = (over: Partial<TravelState>): TravelState => ({ on: true, way: 'foot', air: false, board: true, ready: false, plane: null, wing: null, ...over });
    for (const x of [s({}), s({ air: true }), s({ way: 'fly' }), s({ way: 'board' })]) {
      const d = travelDeck(x)!;
      expect(d.A).toBeUndefined();
      expect(d.X!.emit).toEqual({ t: 'dpad', dir: 'down', pressed: true });
      expect(!!d.Y).toBe(x.way === 'fly');
      for (const on of ['pad', 'keys', 'touch'] as const) expect(travelHint(x, on).length).toBeLessThan(on === 'touch' ? 24 : 90);
    }
  });
});

describe('on the real city', () => {
  it('the board over a real kicker, a jump off it, flight, and down: speed held all the way, never inside a building', () => {
    const venice = buildHubWorld(); venice.pieces.push(...hubSolids(v1Spots(), true));
    const city = wrapCityWorld(venice);
    for (const p of RAMPS) city.index.add(rampGround(p));
    for (const p of RAMPS) {
      const { axis, up } = rampRun(p), dx = axis === 'x' ? up : 0, dz = axis === 'z' ? up : 0;
      const h = new AdventureHost({ world: city.source, save: emptyAdventureSave(0), playerSpawn: { pos: { x: p.at[0] - dx * 17, y: 0, z: p.at[2] - dz * 17 }, yaw: Math.atan2(dx, dz) }, solidAir: true, flow: () => true, rideTopOf: () => (h.player.state === 'flight' ? undefined : boardTopSpeed()) });
      const me = h.player, at = () => (me.pos.x - p.at[0]) * dx + (me.pos.z - p.at[2]) * dz;
      let jumped = 0, lip = 0, slowest = Infinity, apex = 0;
      h.setInputSource(h.playerId, (i) => {
        i.camYaw = Math.atan2(dx, dz); i.move.x = 0; i.move.y = 1;
        i.jump = (jumped === 0 && at() > 2) || (jumped === 1 && me.state === 'air' && me.vel.y < 2);
        if (i.jump) { jumped++; if (jumped === 1) lip = Math.hypot(me.vel.x, me.vel.z); }
        i.jumpHeld = jumped === 1; i.descendHeld = jumped === 2 && me.stateSec > 0.6;
      });
      let landed = false;
      for (let k = 0; k < 900 && !landed; k++) {
        h.tick();
        apex = Math.max(apex, me.pos.y);
        if (jumped) slowest = Math.min(slowest, Math.hypot(me.vel.x, me.vel.z));
        expect(me.pos.y, `${p.id} under the ground`).toBeGreaterThanOrEqual(city.source.groundY(me.pos.x, me.pos.z)! - 0.46);
        landed = jumped === 2 && me.state === 'ground';
      }
      expect(landed, p.id).toBe(true);
      expect(lip, p.id).toBeGreaterThan(6);
      expect(apex, p.id).toBeGreaterThan(3.5);          // the jump alone is 2.2
      expect(slowest, p.id).toBeGreaterThan(lip - 1.5);
      h.dispose();
    }
  });
  it('the sea and the hills are edges and the streets are not; on the coast the deep water is', () => {
    const city = wrapCityWorld(buildHubWorld());
    expect(city.source.edge!(PLAN.racks[0].x, PLAN.racks[0].z)).toBe(false);
    const b = city.source.bounds!;
    let edges = 0;
    for (let x = b.minX + 32; x < b.maxX; x += 64) for (let z = b.minZ + 32; z < b.maxZ; z += 64) if (city.source.edge!(x, z)) edges++;
    expect(edges).toBeGreaterThan(5);
    const c = buildCoastWorld(), s = c.source;
    expect(s.edge!(c.spawn.pos.x, c.spawn.pos.z)).toBe(false);
    const q = s.bounds!; let sea = 0;
    for (let x = q.minX + 8; x < q.maxX; x += 16) for (let z = q.minZ + 8; z < q.maxZ; z += 16) if (s.edge!(x, z)) sea++;
    expect(sea).toBeGreaterThan(50);
  });
});
