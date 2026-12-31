/** lane/travel, travel.finds: every find can be taken with the real movement in the real city, once, and only this device remembers. */
import { afterEach, describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import { DEFAULT_FLIGHT } from '@/lib/babylon/adventure/flight/params';
import { buildHubWorld, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { cityLifeTwoPlan } from '@/lib/adventure/city/cityLifeTwo';
import { DOORS_ALL, DOORS_OFF } from '@/lib/adventure/city/cityDoors';
import { cityDistrictAt } from '@/lib/adventure/city/cityLayout';
import { cityDoorsOn } from '@/lib/adventure/city/cityUi';
import { boardTopSpeed } from '@/lib/adventure/city/cityVehicles';
import { wrapCityWorld } from '@/lib/adventure/city/cityWorld';
import { clearAt } from '@/lib/adventure/city/cityServices';
import { FindCounts, FindNote } from '@/components/adventure/travel-finds';
import { cityRamps, SKYFIELD_STRIP } from './cityRamps';
import { FIND, findNote, FINDS_KEY, Finds, findsUi, readFinds, SKY_LINES, takes, travelFinds, writeFinds, type FindsState, type FindStore, type TravelFind } from './finds';
import { mountFindsView } from './findsView';
import { PLANE, Plane } from './plane';
import { rampGround, rampRun } from './templates';
import { TRAVEL_FINDS, travelFindsOn } from './travelTune';

const make = (d = DOORS_OFF) => { const v = buildHubWorld(); v.pieces.push(...hubSolids(v1Spots(), true)); return wrapCityWorld(v, d); };
const clear = (x: number, z: number) => clearAt(x, z, DOORS_OFF);
const PLAN = cityLifeTwoPlan({ doors: DOORS_OFF, routineDoors: [], rings: [], clear }, { clock: false, pick: 'clear', vehicles: true, spotsOn: false });
const RAMPS = cityRamps(PLAN.racks, clear, PLAN.spots.map((s) => s.at));
const CITY = make(); for (const p of RAMPS) CITY.index.add(rampGround(p));
const G = CITY.source.groundY, ALL = travelFinds(G, RAMPS, (x, z) => cityDistrictAt(x, z)?.name ?? '');
const of = (k: TravelFind['kind']) => ALL.filter((f) => f.kind === k);
const box = (): FindStore & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; };
const host = (x: number, y: number, z: number, yaw: number, ride?: () => number | undefined) => new AdventureHost({ world: CITY.source, save: emptyAdventureSave(0), playerSpawn: { pos: { x, y, z }, yaw }, solidAir: true, flow: () => true, ...(ride ? { rideTopOf: ride } : {}) });
const turn = (want: number, has: number): number => Math.max(-1, Math.min(1, Math.atan2(Math.sin(want - has), Math.cos(want - has)) * 2.5));
afterEach(() => findsUi.set(null));

describe('what there is', () => {
  it('ships on (owner 2026-12-30: "City events and finds")', () => { expect(TRAVEL_FINDS).toBe(1); expect(travelFindsOn()).toBe(true); });
  it('25 sky rings, a lantern on 12 roofs, a ring for every kicker, no id twice', () => {
    expect([of('sky').length, of('roof').length, of('ramp').length]).toEqual([25, 12, RAMPS.length]); expect(RAMPS.length).toBeGreaterThan(4);
    expect(new Set(ALL.map((f) => f.id)).size).toBe(ALL.length);
    for (const f of ALL) expect(f.where.length, f.id).toBeGreaterThan(3);
  });
  it('the sky lines and the roofs are the same and clear whatever doors are open', () => {
    const worlds = [make(DOORS_ALL), make(cityDoorsOn()), make({ ...cityDoorsOn(), home: true, street: true })];
    for (const w of worlds) {
      expect(travelFinds(w.source.groundY, [], () => '').filter((f) => f.kind === 'roof').map((f) => [f.id, f.y])).toEqual(of('roof').map((f) => [f.id, f.y]));
      for (const l of SKY_LINES) for (let i = 1; i < l.at.length; i++) {
        const [a, b] = [l.at[i - 1], l.at[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 2);
        for (let k = 0; k <= n; k++) for (let q = 0; q < 9; q++) {
          const s = k / n, r = q ? FIND.skyR + 1 : 0, y = a[1] + (b[1] - a[1]) * s;
          const g = w.source.groundY(a[0] + (b[0] - a[0]) * s + Math.cos(q * 0.785) * r, a[2] + (b[2] - a[2]) * s + Math.sin(q * 0.785) * r)!;
          expect(y - FIND.skyR - g, `${l.id} ${i} at ${s.toFixed(2)}`).toBeGreaterThan(0.5);
        }
      }
    }
  });
  it('a roof is flat round its lantern, and nothing is out of a flyer\'s reach', () => {
    for (const f of of('roof')) for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) expect(G(f.x + a, f.z + b), f.id).toBeCloseTo(f.y - FIND.roofUp, 1);
    for (const f of ALL) expect(f.y).toBeLessThan(Math.min(DEFAULT_FLIGHT.ceilingY, PLANE.ceilingY) - 10);
  });
});

describe('taking them', () => {
  for (const how of ['alone', 'in the plane'] as const) it(`every sky line, flown ${how}, one after the other`, () => {
    for (const l of SKY_LINES) {
      const [a, b] = l.at, yaw = Math.atan2(b[0] - a[0], b[2] - a[2]), x0 = a[0] - Math.sin(yaw) * 40, z0 = a[2] - Math.cos(yaw) * 40;
      const h = host(x0, G(x0, z0) ?? 0, z0, yaw), me = h.player, plane = new Plane(SKYFIELD_STRIP, PLANE.topPhone), F = new Finds(ALL, null, { set: () => {} }), flown = how !== 'alone';
      let i = 0, x = 0, up = false, down = false, k = 0;
      h.setInputSource(h.playerId, (m) => { m.camYaw = flown ? 0 : Math.atan2(l.at[i][0] - me.pos.x, l.at[i][2] - me.pos.z); m.move.x = flown ? x : 0; m.move.y = 1; m.jump = !flown && (k === 5 || k === 20); m.jumpHeld = up; m.descendHeld = down; });
      if (flown) { h.movement.setCarrier(plane); plane.s.pos.set(x0, a[1], z0); plane.s.heading = yaw; plane.s.speed = 20; plane.mode = 'air'; }
      const took: string[] = [];
      for (; k < 60 * 90 && i < l.at.length; k++) {
        const p = l.at[i], feet = p[1] - 0.9; x = turn(Math.atan2(p[0] - me.pos.x, p[2] - me.pos.z), plane.s.heading);
        up = me.pos.y < feet - 1 || (!flown && k < 60 && k > 20); down = me.pos.y > feet + 1;
        h.tick();
        const f = F.frame(me.pos, flown || me.state === 'flight');
        if (f) { took.push(f.id); i++; }
      }
      expect(took, `${l.id} ${how} at ${me.pos.x.toFixed(0)},${me.pos.y.toFixed(0)},${me.pos.z.toFixed(0)} ${me.state}`).toEqual(l.at.map((_, n) => `sky.${l.id}.${n + 1}`));
      h.dispose();
    }
  }, 60_000);
  it('every roof: down onto it, and the lantern is yours', () => {
    for (const f of of('roof')) {
      const h = host(f.x, f.y - FIND.roofUp + 0.02, f.z + 3.2, Math.PI), F = new Finds(ALL, null, { set: () => {} });
      h.setInputSource(h.playerId, (m) => { m.camYaw = Math.PI; m.move.y = 0.5; });
      let got: string | undefined;
      for (let k = 0; k < 240 && !got; k++) { h.tick(); got = F.frame(h.player.pos, false)?.id; }
      expect(h.player.grounded, f.id).toBe(true); h.dispose();
      expect(got).toBe(f.id);
    }
  });
  it('every ramp ring: a jump off the kicker on the board goes through it', () => {
    const miss: string[] = [];
    for (const p of RAMPS) {
      const { axis, up } = rampRun(p), dx = axis === 'x' ? up : 0, dz = axis === 'z' ? up : 0, F = new Finds(ALL, null, { set: () => {} });
      const h = host(p.at[0] - dx * 17, 0, p.at[2] - dz * 17, Math.atan2(dx, dz), () => boardTopSpeed()), me = h.player, at = () => (me.pos.x - p.at[0]) * dx + (me.pos.z - p.at[2]) * dz;
      let jumped = false, got = '';
      h.setInputSource(h.playerId, (i) => { i.camYaw = Math.atan2(dx, dz); i.move.y = 1; i.jump = !jumped && at() > 2; if (i.jump) jumped = true; i.jumpHeld = jumped; });
      let path = '';
      for (let k = 0; k < 400 && !got; k++) { h.tick(); if (at() > 5 && at() < 8) path += `${at().toFixed(1)}:${me.pos.y.toFixed(1)} `; got = F.frame(me.pos, me.state === 'flight')?.id ?? ''; }
      h.dispose();
      if (!got.startsWith('ramp.')) miss.push(`${p.id} ${path}`);
    }
    expect(miss).toEqual([]);
  });
  it('a ramp ring is not for a flyer, a ring is not taken beside it or by being moved, and each counts once', () => {
    const f = of('ramp')[0], s = of('sky')[0], n = (q: TravelFind, d: number) => ({ x: q.x + Math.sin(q.yaw) * d, y: q.y - 0.9, z: q.z + Math.cos(q.yaw) * d });
    const F = new Finds(ALL, null, { set: () => {} });
    F.frame(n(f, -0.3), true); expect(F.frame(n(f, 0.3), true)).toBeNull(); F.rest();
    F.frame(n(f, -0.3), false); expect(F.frame(n(f, 0.3), false)?.id).toBe(f.id); expect(F.frame(n(f, -0.3), false)).toBeNull();
    expect(takes(s, n(s, 0.3), n(s, -0.3))).toBe(true); expect(takes(s, n(s, -20), n(s, 20))).toBe(false);
    const side = { x: Math.cos(s.yaw) * 7, z: -Math.sin(s.yaw) * 7 }, a = n(s, -0.3), b = n(s, 0.3);
    expect(takes(s, { ...a, x: a.x + side.x, z: a.z + side.z }, { ...b, x: b.x + side.x, z: b.z + side.z })).toBe(false);
  });
});

describe('what is remembered and shown', () => {
  it('kept under its own key and nothing else; anything unreadable is a fresh start; a store that refuses is no error', () => {
    const m = box(); writeFinds(m, new Set(['sky.market.1', 'gone.from.a.later.build']));
    expect([...m.m.keys()]).toEqual([FINDS_KEY]); expect(readFinds(m).size).toBe(2);
    for (const bad of ['{', '[]', '{"v":2,"got":["a"]}', '{"v":1,"got":"a"}', 'x'.repeat(9000), 'null']) { m.setItem(FINDS_KEY, bad); expect(readFinds(m).size, bad.slice(0, 20)).toBe(0); }
    m.setItem(FINDS_KEY, '{"v":1,"got":["a",7,null]}'); expect([...readFinds(m)]).toEqual(['a']);
    const no: FindStore = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('full'); } };
    expect(readFinds(no).size).toBe(0); expect(() => writeFinds(no, new Set(['a']))).not.toThrow(); expect(readFinds(null).size).toBe(0);
  });
  it('a find from another build does not count, and the next visit starts with what you have', () => {
    const m = box(); writeFinds(m, new Set(['sky.market.1', 'gone'])); let s: FindsState | null = null;
    const F = new Finds(ALL, m, { set: (q) => { s = q; } });
    expect(s!.counts[0]).toEqual({ kind: 'sky', got: 1, of: 25 }); expect(s!.last).toBeNull(); expect(F.open().length).toBe(ALL.length - 1);
  });
  it('the words: a count, a finished line, all of them; the map\'s counts; nothing at all with the switch off', () => {
    expect(findNote({ kind: 'sky', got: 3, of: 25, where: 'Skyfield', line: false, at: 1 })).toBe('Sky ring 3 of 25');
    expect(findNote({ kind: 'sky', got: 5, of: 25, where: 'Skyfield', line: true, at: 1 })).toBe('Skyfield, the whole line! Sky ring 5 of 25');
    expect(findNote({ kind: 'roof', got: 12, of: 12, where: 'x', line: false, at: 1 })).toBe('You found all 12 roof lanterns!');
    expect(renderToStaticMarkup(createElement(FindCounts))).toBe(''); expect(renderToStaticMarkup(createElement(FindNote, { on: true }))).toBe('');
  });
  it('drawn as one mesh with no picture file; found ones go; none near, nothing drawn', () => {
    const e = new NullEngine(), scene = new Scene(e), F = new Finds(ALL, null, { set: () => {} }), v = mountFindsView(scene, null, () => F.open(), true), s = of('sky')[0];
    v.frame(1, s); const n = v.shown; expect(n).toBeGreaterThan(1); expect(scene.meshes.length).toBe(1); expect(scene.textures.length).toBe(0); expect(v.mesh.isEnabled()).toBe(true);
    F.got.add(s.id); v.frame(1, s); expect(v.shown).toBe(n - 1);
    v.frame(1, { x: 5000, y: 0, z: 0 }); expect(v.mesh.isEnabled()).toBe(false);
    v.dispose(); e.dispose();
  });
  it('a ramp\'s ring is not drawn across the lens, and is there again from further off; a sky ring is drawn wherever the camera is', () => {
    const e = new NullEngine(), scene = new Scene(e), F = new Finds(ALL, null, { set: () => {} }), v = mountFindsView(scene, null, () => F.open(), true);
    for (const kind of ['ramp', 'sky'] as const) {
      const f = of(kind)[0], cam = new FreeCamera('c', new Vector3(f.x, f.y, f.z - 40), scene); scene.activeCamera = cam;
      cam.computeWorldMatrix(true); v.frame(1, f); const n = v.shown;
      cam.position.z = f.z - 4; cam.computeWorldMatrix(true); v.frame(1, f);
      expect(v.shown, kind).toBeLessThanOrEqual(n); expect(v.shown === n, kind).toBe(kind === 'sky');
      cam.dispose();
    }
    v.dispose(); e.dispose();
  });
});
