// OPEN-WORLD PASS, phase 6 (lane/open-world-2): the Coast's creatures notice you, each by its temper, and gulls wheel overhead.
import { describe, expect, it } from 'vitest';
import { NullEngine, Scene } from '@babylonjs/core';
import { SEA_Y, ZONE_MAX_X, ZONE_MAX_Z, ZONE_MIN_X, ZONE_MIN_Z, surfaceY } from './zoneLayout';
import {
  AWARE, COAST_CREATURE_AWARE, COAST_LOG_MEET_M, CreatureHerd, ZONE_CREATURES, creatureCanStand, type CreatureDef, type CreatureState, type Watched,
} from './zoneCreatures';
import { COAST_GULLS, GULL, MAX_GULLS, gullAt, gullOrbits, gullPlaces } from './zoneAmbient';
import { GullFlock } from './zoneLife';

const DT = 1 / 60;
const def = (id: string): CreatureDef => ZONE_CREATURES.find((c) => c.id === id)!;
const one = (id: string, aware = true) => { const h = new CreatureHerd([def(id)], aware); return { h, s: h.walkers[0].s, d: def(id) }; };
const dist = (s: CreatureState, p: { x: number; z: number }) => Math.hypot(s.x - p.x, s.z - p.z);
/** A standable point `r` metres from a creature's home, the first heading that fits. */
const standNear = (d: CreatureDef, r: number): { x: number; z: number } => {
  for (let k = 0; k < 72; k++) { const a = (k / 72) * Math.PI * 2, x = d.home[0] + Math.cos(a) * r, z = d.home[1] + Math.sin(a) * r; if (creatureCanStand(d, x, z)) return { x, z }; }
  throw new Error(`no standable point ${r} m from ${d.id}`);
};

describe('coast.creatureAware', () => {
  it('ships ON (the owner\'s pick, 2026-12-30)', () => { expect(COAST_CREATURE_AWARE).toBe(1); });

  it('every creature has a temper', () => {
    expect(ZONE_CREATURES.map((c) => `${c.id}:${c.temper}`)).toEqual(['shellhopper:curious', 'embergull:shy', 'palmglider:shy', 'reefstone:still']);
  });

  it('CONTROL: off, a player standing among them changes nothing — the herd walks the shipped wander, step for step', () => {
    const a = new CreatureHerd(), b = new CreatureHerd(ZONE_CREATURES, false);
    const p: Watched = { x: ZONE_CREATURES[0].home[0] + 2, z: ZONE_CREATURES[0].home[1], speed: 6 };
    for (let k = 0; k < 60 * 40; k++) { a.step(DT); b.step(DT, p); }
    expect(JSON.stringify(b.states)).toBe(JSON.stringify(a.states));
    expect(a.states.some((s) => dist(s, { x: def(s.id).home[0], z: def(s.id).home[1] }) > 0.5)).toBe(true);   // and they did wander
    for (const s of b.states) expect(s.mood).toBe('wander');
  });

  it('on, with nobody near, they wander as shipped too', () => {
    const a = new CreatureHerd(), b = new CreatureHerd(ZONE_CREATURES, true);
    const far: Watched = { x: ZONE_MAX_X - 5, z: ZONE_MIN_Z + 5, speed: 0 };
    for (let k = 0; k < 60 * 30; k++) { a.step(DT); b.step(DT, far); }
    expect(JSON.stringify(b.states)).toBe(JSON.stringify(a.states));
  });
});

describe('curious: the Shellhopper comes over', () => {
  it('it walks to you and stops about keepM off, facing you, never leaving the ground it may stand on', () => {
    const { h, s, d } = one('shellhopper');
    const p = { ...standNear(d, 6), speed: 0 };
    const d0 = dist(s, p);
    expect(d0).toBeGreaterThan(AWARE.keepM + 2); expect(d0).toBeLessThan(AWARE.noticeM);
    let came = false;
    for (let k = 0; k < 60 * 12; k++) { h.step(DT, p); if (s.mood === 'come') came = true; expect(creatureCanStand(d, s.x, s.z)).toBe(true); expect(s.y).toBeCloseTo(surfaceY(s.x, s.z), 9); }
    expect(came).toBe(true);
    expect(dist(s, p)).toBeLessThan(AWARE.keepM + 0.1);
    expect(dist(s, p)).toBeGreaterThan(AWARE.keepM - 0.1);          // it does not walk into you
    expect(dist(s, p)).toBeLessThan(COAST_LOG_MEET_M);              // close enough to be met: the quest's "meet a Shellhopper"
    expect(s.mood).toBe('watch'); expect(s.moving).toBe(false);
    expect(s.yaw).toBeCloseTo(Math.atan2(p.x - s.x, p.z - s.z), 6);
  });

  it('you leave: it goes back to its wander', () => {
    const { h, s, d } = one('shellhopper');
    const p = { ...standNear(d, 5), speed: 0 };
    for (let k = 0; k < 60 * 8; k++) h.step(DT, p);
    const far = { x: d.home[0] + 60, z: d.home[1], speed: 0 };
    let moved = false;
    for (let k = 0; k < 60 * 20; k++) { h.step(DT, far); expect(s.mood).toBe('wander'); if (s.moving) moved = true; }
    expect(moved).toBe(true);
  });
});

describe('shy: the Ember Gull and the Palm Glider', () => {
  for (const id of ['embergull', 'palmglider']) {
    it(`${id}: WALK up and it stands and watches — you can meet it`, () => {
      const { h, s, d } = one(id);
      const from = standNear(d, 8);
      for (let k = 0; k < 60 * 2; k++) h.step(DT, { x: d.home[0] + 80, z: d.home[1], speed: 0 });   // let it settle where it is
      const start = { x: s.x, z: s.z };
      // walk straight at it at 1.6 m/s, to 1 m
      const p = { x: from.x, z: from.z, speed: 1.6 };
      let met = false;
      for (let k = 0; k < 60 * 20 && !met; k++) {
        const dx = s.x - p.x, dz = s.z - p.z, g = Math.hypot(dx, dz);
        if (g > 1) { p.x += (dx / g) * p.speed * DT; p.z += (dz / g) * p.speed * DT; }
        h.step(DT, p);
        expect(s.mood).not.toBe('flee');
        if (dist(s, p) <= COAST_LOG_MEET_M) met = true;
      }
      expect(met).toBe(true);
      expect(s.mood).toBe('watch');
      expect(Math.hypot(s.x - start.x, s.z - start.z)).toBeLessThan(AWARE.noticeM + 6);   // it did not run off
    });

    it(`${id}: RUN at it and it bolts away from you, faster than it walks, staying on its ground; then it settles`, () => {
      const { h, s, d } = one(id);
      const p = { ...standNear(d, 7), speed: AWARE.runSpeed + 1 };
      const d0 = dist(s, p), at0 = { x: s.x, z: s.z };
      for (let k = 0; k < 60; k++) { h.step(DT, p); expect(creatureCanStand(d, s.x, s.z)).toBe(true); }
      expect(s.mood).toBe('flee');
      expect(dist(s, p)).toBeGreaterThan(d0 + 1);
      expect(Math.hypot(s.x - at0.x, s.z - at0.z)).toBeGreaterThan(d.speed * 1.2);   // further in a second than its walk would take it
      // you stop: after calmSec it is no longer fleeing
      p.speed = 0;
      for (let k = 0; k < Math.ceil((AWARE.calmSec + 0.2) * 60); k++) h.step(DT, p);
      expect(s.mood).not.toBe('flee');
    });

    it(`${id}: CONTROL — the same run from beyond spookM does not spook it`, () => {
      const { h, s, d } = one(id);
      const p = { x: d.home[0] + AWARE.spookM + 4, z: d.home[1], speed: AWARE.runSpeed + 3 };
      for (let k = 0; k < 30; k++) { h.step(DT, p); expect(s.mood).not.toBe('flee'); }
    });
  }
});

describe('still: the Reef Stone', () => {
  it('does not move for you; it turns to keep you in view', () => {
    const { h, s, d } = one('reefstone');
    const at = { x: s.x, z: s.z };
    for (const a of [0, 1.3, 2.9, 4.4]) {
      const p = { x: at.x + Math.sin(a) * 4, z: at.z + Math.cos(a) * 4, speed: 5 };
      for (let k = 0; k < 20; k++) h.step(DT, p);
      expect(s.x).toBe(at.x); expect(s.z).toBe(at.z); expect(s.mood).toBe('watch');
      expect(Math.cos(s.yaw - a)).toBeCloseTo(1, 6);
    }
    expect(d.temper).toBe('still');
  });
});

describe('the same every run', () => {
  it('two herds given the same player do the same thing', () => {
    const run = () => {
      const h = new CreatureHerd(ZONE_CREATURES, true), p = { x: ZONE_CREATURES[1].home[0] + 9, z: ZONE_CREATURES[1].home[1], speed: 4 };
      for (let k = 0; k < 600; k++) { p.x -= 4 * DT; h.step(DT, p); }
      return JSON.stringify(h.states);
    };
    expect(run()).toBe(run());
  });
});

describe('coast.gulls', () => {
  it('ships at eight (2026-12-30; assumption: enough to notice, half of the cap); the knob\'s count is what flies, capped', () => {
    expect(COAST_GULLS).toBe(8);
    expect(gullOrbits(0).length).toBe(0);
    expect(gullOrbits(7).length).toBe(7);
    expect(gullOrbits(99).length).toBe(MAX_GULLS);
    expect(gullPlaces().length).toBe(5);
  });

  it('every gull stays in the air over the zone, moves smoothly, and heads the way it is going', () => {
    const p0 = { x: 0, y: 0, z: 0, yaw: 0, bank: 0, flap: 0 }, p1 = { ...p0 };
    for (const o of gullOrbits(MAX_GULLS)) {
      for (let t = 0; t < 120; t += 0.37) {
        gullAt(o, t, p0); gullAt(o, t + DT, p1);
        expect(p0.y).toBeGreaterThanOrEqual(SEA_Y + GULL.minY);
        expect(p0.y).toBeLessThan(40);
        expect(p0.x).toBeGreaterThan(ZONE_MIN_X - 30); expect(p0.x).toBeLessThan(ZONE_MAX_X + 30); expect(p0.z).toBeGreaterThan(ZONE_MIN_Z - 30); expect(p0.z).toBeLessThan(ZONE_MAX_Z + 30);
        const step = Math.hypot(p1.x - p0.x, p1.z - p0.z);
        expect(step).toBeGreaterThan(0.05); expect(step).toBeLessThan(9 * DT);          // 5.5 to 8 m/s: no jump
        // its heading is its direction of travel
        expect(Math.cos(p0.yaw - Math.atan2(p1.x - p0.x, p1.z - p0.z))).toBeGreaterThan(0.999);
        expect(Math.abs(p0.flap)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('the flock is one mesh: a thin instance a gull, two triangles, and none at 0', () => {
    const engine = new NullEngine(), scene = new Scene(engine);
    const before = scene.meshes.length;
    const flock = new GullFlock(scene, 12);
    expect(scene.meshes.length).toBe(before + 1);
    expect(flock.mesh.thinInstanceCount).toBe(12);
    expect(flock.mesh.getTotalIndices() / 3).toBe(2);
    flock.frame(0.5);
    const empty = new GullFlock(scene, 0);
    expect(empty.count).toBe(0); expect(empty.mesh.isEnabled()).toBe(false);
    flock.dispose(); empty.dispose();
    expect(scene.meshes.length).toBe(before);
    scene.dispose(); engine.dispose();
  });
});
