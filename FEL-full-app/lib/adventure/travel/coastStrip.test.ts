/** lane/travel, travel.coastStrip: the strip on the real Coast, and the plane flown to it and back through the real crossing. */
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { NullEngine, Scene, TargetCamera, Vector3 } from '@babylonjs/core';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave, type MoveInput } from '@/lib/babylon/adventure/contracts';
import { mulberry32 } from '@/lib/babylon/adventure/movement/math';
import { buildHubWorld, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { wrapCityWorld } from '@/lib/adventure/city/cityWorld';
import { richProps } from '@/lib/adventure/coast/zoneDressing';
import { setZoneGrow, surfaceY, zoneProps } from '@/lib/adventure/coast/zoneLayout';
import { ALL_SPOTS, townSolids } from '@/lib/adventure/coast/zoneTown';
import { buildCoastWorld } from '@/lib/adventure/coast/zoneWorld';
import { basedApproach, CLOUD_BASE, openSides } from '@/lib/adventure/world/cloudBase';
import { CROSS, PLACES, type Motion } from '@/lib/adventure/world/crossings';
import { openPlaces, type WorldPlace } from '@/lib/adventure/world/islands';
import { Seam, setStagePort, type Within } from '@/lib/adventure/world/seam';
import { twoGrounds } from '@/lib/adventure/world/twoGrounds';
import { SKYFIELD_STRIP } from './cityRamps';
import { COAST_STRIP, COAST_STRIP_Y, offCoastStrip, onCoastStrip } from './coastStrip';
import { PLANE, Plane } from './plane';
import { mountStripView } from './stripView';
import { TRAVEL_COAST_STRIP, travelCoastStripOn } from './travelTune';

setZoneGrow(true);
const venice = buildHubWorld(); venice.pieces.push(...hubSolids(v1Spots(), true));
const CITY = wrapCityWorld(venice).source, COAST = buildCoastWorld().source;
const SIDE = COAST_STRIP.width / 2, [SX, , SZ] = COAST_STRIP.at, HALF = COAST_STRIP.length / 2;

describe('the switch', () => {
  it('ships on (the owner\'s yes, 2026-12-29)', () => { expect(TRAVEL_COAST_STRIP).toBe(1); expect(travelCoastStripOn()).toBe(true); });
});

describe('the strip on the Coast', () => {
  it('lies level on the grass, walkable, no wall, no spot and no house on it', () => {
    for (let x = SX - SIDE; x <= SX + SIDE; x++) for (let z = SZ - HALF; z <= SZ + HALF; z += 2) {
      expect(Math.abs(COAST.groundY(x, z)! - COAST_STRIP_Y)).toBeLessThan(0.06);
      expect(Math.abs(surfaceY(x, z) - COAST_STRIP_Y)).toBeLessThan(0.06);
      expect(COAST.edge!(x, z)).toBe(false);
    }
    for (const s of ALL_SPOTS) expect(onCoastStrip(s.at[0], s.at[1], s.radius + PLANE.halfSpan), s.id).toBe(false);
    for (const t of townSolids()) expect(t.maxX < SX - SIDE - 5 || t.minZ > SZ + HALF + 5 || t.maxZ < SZ - HALF - 5, t.id).toBe(true);
  });
  it('no plant stands on it; every other plant stays', () => {
    const all = [...zoneProps(), ...richProps()], left = offCoastStrip(all);
    expect(left.some((p) => onCoastStrip(p.x, p.z, 2))).toBe(false);
    expect(all.length - left.length).toBeGreaterThan(0); expect(all.length - left.length).toBeLessThan(10);
    expect(offCoastStrip(zoneProps()).length).toBe(zoneProps().length);   // the shipped ones were never there
  });
  it('is one mesh, its asphalt just over the grass', () => {
    const e = new NullEngine(), scene = new Scene(e), v = mountStripView(scene, null, COAST_STRIP);
    v.mesh.computeWorldMatrix(true);
    const b = v.mesh.getBoundingInfo().boundingBox;
    expect(scene.meshes.length).toBe(1); expect(scene.textures.length).toBe(0);
    expect(b.minimumWorld.y).toBeGreaterThanOrEqual(COAST_STRIP_Y); expect(b.maximumWorld.y).toBeLessThan(COAST_STRIP_Y + 5);
    expect([b.minimumWorld.z, b.maximumWorld.z].map(Math.round)).toEqual([-126, -6]);
    v.dispose(); expect([...scene.meshes, ...scene.materials].filter((q) => q.name.startsWith('travel'))).toEqual([]); e.dispose();
  });
});

describe('the cloud over the sides', () => {
  const W = openPlaces(false), at = (x: number, y: number, z: number, vx: number, vz: number): Motion => ({ x, y, z, vx, vy: 0, vz });
  it('is clear over the strip, all there above it, and nobody is taken from the runway', () => {
    expect(basedApproach('coast', at(170, 10, -60, 0, -26), W)).toMatchObject({ veil: 0, lift: 0, cross: false });
    expect(basedApproach('coast', at(170, 10, -60, 4, -26), W)).toMatchObject({ lift: 0, cross: false });    // drifting
    expect(basedApproach('coast', at(170, CLOUD_BASE.hi, -60, 0, -26), W)!.veil).toBe(1);
    expect(basedApproach('coast', at(170, 40, -60, 26, 0), W)).toMatchObject({ lift: 1, cross: true });
    expect(basedApproach('coast', { ...at(170, 20, -60, 26, 0), vy: 0 }, W)!.lift).toBe(1);
    expect(basedApproach('coast', { ...at(170, 20, -60, 26, 0), vy: -5 }, W)).toMatchObject({ lift: 0, cross: false });   // letting down
    expect(basedApproach('coast', at(150, 10, -60, 26, 0), W)).toMatchObject({ veil: 0, lift: 0, cross: false });   // turning in for the strip
    expect(basedApproach('coast', at(170, 40, -60, 0, 0), W)!.cross).toBe(false);
  });
  it('only the sides with a crossing are open to the plane', () => {
    const r = openSides(PLACES.coast.rect, 'coast', W).rect, c = PLACES.coast.rect;
    expect([r.minX, r.minZ]).toEqual([c.minX, c.minZ]); expect(r.maxX - c.maxX).toBeGreaterThan(CROSS.line); expect(r.maxZ - c.maxZ).toBeGreaterThan(CROSS.line);
  });
});

/** The city's own wiring (CityMode), without the drawing: one host, two grounds, the seam, the plane. */
function world(o: { at?: 'city' | 'coast'; top?: number } = {}) {
  const engine = new NullEngine(), pen = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' ? () => ({ addColorStop: () => {} }) : () => {}), set: () => true });
  engine.createCanvas = ((width: number, height: number) => ({ width, height, getContext: () => pen })) as never;
  const scene = new Scene(engine), cam = new TargetCamera('c', new Vector3(0, 0, 0), scene);
  const g = twoGrounds(CITY), ways = openPlaces(false), all = openPlaces(true), plane = new Plane(SKYFIELD_STRIP, o.top ?? PLANE.topPhone);
  const h = new AdventureHost({ world: g.source, save: emptyAdventureSave(0), playerSpawn: { pos: { x: 757, y: 0, z: -224 }, yaw: Math.PI / 2 }, solidAir: true, flow: () => true });
  h.movement.setCarrier(plane);
  plane.hugs = true; plane.sides = openSides(CITY.bounds!, 'city', ways);
  let place: WorldPlace = 'city'; const been: string[] = [], st = { ready: true };
  const within: Within<WorldPlace> = {
    at: () => place, want: () => {}, ready: () => st.ready, broken: () => false, landing: () => ({ pos: { x: 92, y: 0.7, z: 24 }, yaw: 0 }), cloudBase: true,
    craft: { ways: () => (plane.mode === 'air' ? ways : null), shift: (d) => plane.shift(d), leave: () => { if (plane.flown) plane.getOut(); } },
    change: (to, d) => {
      if (plane.flown) plane.shift(d);
      plane.standAt(to === 'city' ? SKYFIELD_STRIP : to === 'coast' ? COAST_STRIP : null);
      place = to; been.push(to); g.use(to === 'city' ? null : COAST); h.world.bounds = (to === 'city' ? CITY : COAST).bounds ?? null;
      plane.sides = to === 'sanctuary' ? null : openSides(h.world.bounds!, to, ways);
    },
  };
  setStagePort({ want: () => {}, ready: () => null, cross: () => {}, moved: () => {}, plain: (to) => { been.push(`plain ${to}`); } });
  const seam = new Seam<WorldPlace>('city', h, scene, cam, { snapTo: () => {} } as never, null, within, all);
  const inp = { x: 0, y: 1, up: false, down: false, dash: false };
  h.setInputSource(h.playerId, (i: MoveInput) => { i.camYaw = Math.PI / 2; i.move.x = inp.x; i.move.y = inp.y; i.jumpHeld = inp.up; i.descendHeld = inp.down; i.dashHeld = inp.dash; });
  const cloud = (): number => { const m = scene.getMeshByName('seam_cloud'); return m?.isVisible ? m.material!.alpha : 0; };
  const go = (): void => { h.tick(); cam.position.set(h.player.pos.x, h.player.pos.y + 3, h.player.pos.z + 8); seam.frame(1 / 60); };
  /** Steer for a point until within `r` of it; false after `sec`. */
  const to = (x: number, z: number, y: number, r = 12, sec = 60): boolean => {
    for (let k = 0; k < sec * 60; k++) {
      const s = plane.s, dx = x - s.pos.x, dz = z - s.pos.z, was = place;
      if (Math.hypot(dx, dz) < r) return true;
      const e = Math.atan2(Math.sin(Math.atan2(dx, dz) - s.heading), Math.cos(Math.atan2(dx, dz) - s.heading));
      inp.x = Math.max(-1, Math.min(1, e * 2.5)); inp.up = s.pos.y < y - 1; inp.down = s.pos.y > y + 1;
      go();
      if (place !== was) return true;
    }
    return false;
  };
  return { h, plane, seam, inp, go, to, cloud, been, st, place: () => place, end: () => { seam.dispose(); h.dispose(); setStagePort(null); engine.dispose(); } };
}

/** Round over the town, under the cloud, and down onto the strip from the south. */
function land(w: ReturnType<typeof world>): boolean {
  if (!w.to(60, 30, 30) || !w.to(80, 110, 20) || !w.to(130, 120, 15) || !w.to(168, 85, 15, 10) || !w.to(170, 40, 15, 8) || !w.to(170, 0, 15, 8)) return false;
  for (let k = 0; k < 900 && w.plane.mode === 'air'; k++) {
    const e = Math.atan2(170 - w.plane.s.pos.x, -30), d = Math.atan2(Math.sin(e - w.plane.s.heading), Math.cos(e - w.plane.s.heading));
    w.inp.x = Math.max(-1, Math.min(1, d * 2.5)); w.inp.y = -1; w.inp.up = false; w.inp.down = true; w.go();
  }
  return w.plane.mode === 'roll';
}

describe('the plane, Skyfield to the Coast and back', () => {
  let w: ReturnType<typeof world>;
  afterEach(() => w.end());
  for (const top of [PLANE.topPhone, PLANE.topDesk]) it(`at ${top} m/s: takes off, crosses with its pace, lands on the strip, waits there, takes off and goes home`, () => {
    w = world({ top });
    w.go(); w.plane.getIn(); w.go(); expect(w.plane.flown).toBe(true);
    w.inp.up = true; for (let k = 0; k < 420; k++) w.go();
    expect(w.plane.mode).toBe('air');
    expect(w.to(600, -380, 60)).toBe(true);
    let pace = 0, yaw = 0;
    for (let k = 0; k < 60 * 60 && w.place() === 'city'; k++) { pace = w.plane.s.speed; yaw = w.plane.s.heading; w.inp.x = Math.max(-1, Math.min(1, Math.sin(Math.PI - w.plane.s.heading) * 2.5)); w.inp.up = w.plane.s.pos.y < 50; w.go(); }
    expect(w.been).toEqual(['coast']);
    expect(w.plane.flown).toBe(true); expect(Math.abs(w.plane.s.speed - pace)).toBeLessThan(0.5); expect(Math.abs(w.plane.s.heading - yaw)).toBeLessThan(0.05);
    expect(Math.hypot(w.h.player.pos.x - w.plane.s.pos.x, w.h.player.pos.y - w.plane.s.pos.y, w.h.player.pos.z - w.plane.s.pos.z)).toBeLessThan(0.01);
    expect(land(w)).toBe(true);
    expect(onCoastStrip(w.plane.s.pos.x, w.plane.s.pos.z), `${w.plane.s.pos.x.toFixed(1)}, ${w.plane.s.pos.z.toFixed(1)}`).toBe(true); expect(w.cloud()).toBe(0); expect(w.place()).toBe('coast');
    // roll out, step out, stand by it
    w.inp.x = 0; w.inp.y = -1; w.inp.down = false; for (let k = 0; k < 200 && w.plane.s.speed > 0.1; k++) w.go();
    expect(onCoastStrip(w.plane.s.pos.x, w.plane.s.pos.z)).toBe(true);
    w.inp.y = 0; w.plane.getOut(); for (let k = 0; k < 60; k++) w.go();
    expect(w.plane.mode).toBe('parked'); expect(w.h.player.state).toBe('ground'); expect(w.plane.near(w.h.player.pos)).toBe(true);
    // walk far off: it stands at the strip's end again, here and not in the city
    w.h.player.warp = { x: 90, y: 0, z: 70 }; w.go(); w.go();
    expect([w.plane.s.pos.x, w.plane.s.pos.y, w.plane.s.pos.z].map((v) => +v.toFixed(1))).toEqual([170, 3.4, -26]);
    // and home: off the strip to the north, round, out over the sea side to the city
    w.h.player.warp = { x: 173, y: 3.4, z: -26 }; w.go(); w.go(); w.plane.getIn(); w.go(); expect(w.plane.flown).toBe(true);
    w.inp.y = 1; w.inp.up = true; for (let k = 0; k < 200; k++) w.go();
    expect(w.plane.mode).toBe('air'); expect(w.place()).toBe('coast');
    expect(w.to(100, -60, 30)).toBe(true);
    expect(w.to(400, -60, 45)).toBe(true);
    expect(w.been).toEqual(['coast', 'city']); expect(w.plane.flown).toBe(true);
    for (let k = 0; k < 300; k++) { w.inp.x = 0; w.go(); }
    expect(w.place()).toBe('city');
  }, 60_000);
  it('the next place not built yet: held in the cloud with the plane, never apart, and through once it stands', () => {
    w = world(); w.st.ready = false;
    w.plane.mode = 'air'; w.plane.s.pos.set(-40, 40, 0); w.plane.s.heading = -Math.PI / 2; w.plane.s.speed = 26; w.inp.y = 1;
    for (let k = 0; k < 600; k++) { w.go(); expect(Math.abs(w.h.player.pos.x - w.plane.s.pos.x)).toBeLessThan(0.01); }
    expect(w.place()).toBe('city'); expect(w.plane.s.pos.x).toBeGreaterThan(PLACES.city.rect.minX + CROSS.line - 7);
    w.st.ready = true; w.go(); w.go(); expect(w.place()).toBe('coast');
  });
  it('left in the air, or not taken along, it is found on the strip of the place you are in; the garden has none', () => {
    w = world();
    w.plane.standAt(COAST_STRIP); expect(w.plane.s.pos.x).toBe(170); expect(w.plane.here).toBe(true);
    w.plane.standAt(null); expect(w.plane.here).toBe(false); expect(w.plane.near(w.plane.s.pos)).toBe(false);
    w.plane.standAt(SKYFIELD_STRIP); expect(w.plane.near(w.plane.s.pos)).toBe(true); expect(w.plane.s.pos.z).toBe(-224);
  });
  it('the boat from the map while you fly: you are out of the plane before it sails', () => {
    w = world();
    w.plane.mode = 'air'; w.plane.s.pos.set(300, 40, 0); w.plane.s.speed = 26; w.inp.y = 0;
    w.go(); expect(w.seam.ferry('coast')).toBe(true);
    for (let k = 0; k < 240; k++) w.go();
    expect(w.place()).toBe('coast'); expect(w.plane.flown).toBe(false); expect(w.plane.s.pos.x).toBe(170);
    expect(Math.hypot(w.h.player.pos.x - 92, w.h.player.pos.z - 24)).toBeLessThan(6);
  });
});

describe('a restless thumb over the Coast', () => {
  it('no jolt over 3 m/s in a frame, never inside anything, never standing in the sea, and it does land', () => {
    let landed = 0, outs = 0, jolt = 0, joltAt = ''; const bad: string[] = [];
    for (let seed = 1; seed <= Number(process.env.FLIGHTS ?? 16); seed++) {
      const rnd = mulberry32(seed), plane = new Plane(COAST_STRIP, seed % 2 ? PLANE.topPhone : PLANE.topDesk), inp = { x: 0, y: 1, up: true, down: false, dash: false };
      plane.hugs = true;
      const h = new AdventureHost({ world: COAST, save: emptyAdventureSave(0), playerSpawn: { pos: { x: 172, y: 3.4, z: -26 }, yaw: Math.PI }, solidAir: true, flow: () => true }), me = h.player;
      h.movement.setCarrier(plane);
      h.setInputSource(h.playerId, (i) => { i.camYaw = 0; i.move.x = plane.flown ? inp.x : 0; i.move.y = plane.flown ? inp.y : 0; i.jumpHeld = plane.flown && inp.up; i.descendHeld = inp.down; i.dashHeld = plane.flown && inp.dash; });
      h.tick(); plane.getIn();
      let next = 4, was: string = plane.mode, p = { ...me.pos }, v = { x: 0, z: 0 }, outAt = Infinity;
      for (let k = 0; k < 50 * 60 && k / 60 < outAt + 3; k++) {
        const t = k / 60;
        if (t > next) { next = t + 0.5 + rnd() * 3; inp.x = rnd() < 0.4 ? 0 : rnd() * 2 - 1; inp.y = rnd() < 0.8 ? 1 : -1; const d = rnd(); inp.up = d < 0.2; inp.down = d > 0.4; inp.dash = rnd() < 0.3; if (rnd() < 0.05 && plane.mode === 'roll') { outs++; outAt = t; plane.getOut(); } }
        h.tick();
        if (was === 'air' && plane.mode === 'roll') landed++;
        was = plane.mode;
        const n = { x: (me.pos.x - p.x) * 60, z: (me.pos.z - p.z) * 60 };
        const j = Math.hypot(n.x - v.x, n.z - v.z); if (k > 40 && plane.flown && j > jolt) { jolt = j; joltAt = `seed ${seed} t ${t.toFixed(2)} ${plane.mode} at ${me.pos.x.toFixed(1)}, ${me.pos.y.toFixed(1)}, ${me.pos.z.toFixed(1)}`; }
        p = { ...me.pos }; v = n;
        const g = COAST.groundY(me.pos.x, me.pos.z), sea = COAST.edge!(me.pos.x, me.pos.z);
        if (g === null || (!sea && me.pos.y < g - 1.55)) bad.push(`seed ${seed} t ${t.toFixed(1)} ${plane.mode} at ${me.pos.x.toFixed(0)},${me.pos.z.toFixed(0)}`);
        if (plane.mode === 'roll' && sea) bad.push(`seed ${seed} rolls in the sea at ${t.toFixed(1)}`);
      }
      h.dispose();
    }
    if (process.env.SHOW) console.log({ landed, outs, jolt, joltAt });
    expect(bad.slice(0, 5)).toEqual([]);
    expect(landed).toBeGreaterThan(10);
    expect(jolt, joltAt).toBeLessThan(3);
  }, 60_000);
});
afterAll(() => setZoneGrow(true));
