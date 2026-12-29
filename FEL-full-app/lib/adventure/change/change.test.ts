// lane/world-change, slice 1a: the table and the state, headless, with the real movement host over the real Coast's heights.
import { describe, expect, it } from 'vitest';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import { DEFAULT_MOVEMENT } from '@/lib/babylon/adventure/movement/params';
import { surfaceY, terrainY } from '@/lib/adventure/coast/zoneLayout';
import { MATERIALS, SOURCES, WILD, resultOf } from './table';
import { CAPS, ChangeField, ICE_Y, LIFE, familyOf, type NewStamp } from './state';

const stamp = (o: Partial<NewStamp> & Pick<NewStamp, 'k'>): NewStamp => ({ x: 0, z: 0, y: 0, r: 2, len: 0, yaw: 0, h: 0, src: 'slam', ...o });
/** A flat floor with the field on it, a player at `z`, run north (+z) at `tilt` for `sec`. */
function run(f: ChangeField, z: number, sec: number, tilt = 1, base: (x: number, z: number) => number = () => 0) {
  const ground = (x: number, q: number) => f.over(x, q, f.land(x, q, base(x, q)));
  const h = new AdventureHost({ world: { groundY: ground, clear: (a, b) => f.clear(a, b), rails: { id: 't', segments: [] }, walls: [] }, save: emptyAdventureSave(0), playerSpawn: { pos: { x: 0, y: ground(0, z), z }, yaw: 0 } });
  h.setInputSource(h.playerId, (i) => { i.move.x = 0; i.move.y = tilt; i.camYaw = 0; });
  let minY = Infinity, maxY = -Infinity, air = 0;
  h.onTick(() => { f.step(h.tSec, [h.player.pos]); const p = h.player; minY = Math.min(minY, p.pos.y); maxY = Math.max(maxY, p.pos.y); if (!p.grounded) air++; });
  for (let i = 0; i < sec * 60; i++) h.tick();
  const out = { z: h.player.pos.z, y: h.player.pos.y, minY, maxY, air };
  h.dispose();
  return out;
}

describe('the table', () => {
  it('has a result for every element and the slam on every material, and none of the hard ones where people live', () => {
    const hard = new Set(['crater', 'wall', 'ramp', 'pillar', 'raise', 'scorch', 'bare', 'break', 'dim']);
    for (const s of SOURCES) for (const m of MATERIALS) {
      expect(WILD[s][m]).toBeTruthy();
      for (const force of [0.5, 1]) for (const o of resultOf(s, m, 'soft', force)) {
        expect(hard.has(o), `${s} on ${m} in town: ${o}`).toBe(false);
        if (o in LIFE) expect(LIFE[o as keyof typeof LIFE][1], o).toBeLessThanOrEqual(60);
      }
      expect(resultOf(s, m, 'still', 1)).toEqual([]);
    }
    expect(resultOf('fire', 'sand', 'wild', 1)).toEqual(['crater', 'scorch']);
  });
});

describe('the state', () => {
  it('leaves the Coast exactly as it is with no stamps, and overlaps by the deepest, in any order', () => {
    const f = new ChangeField();
    for (let x = -300; x < 190; x += 7) for (let z = -190; z < 190; z += 7) expect(f.over(x, z, f.land(x, z, terrainY(x, z)))).toBe(terrainY(x, z));
    const a = new ChangeField([], 'a'), b = new ChangeField([], 'b');
    const s = [stamp({ k: 'crater', h: 0.6 }), stamp({ k: 'crater', x: 1.5, h: 0.4 }), stamp({ k: 'crater', x: -1.5, z: 1, h: 0.5 })];
    s.forEach((d, i) => a.put({ ...d, id: `${i}`, t0: 0, until: 180 })); [...s].reverse().forEach((d, i) => b.put({ ...d, id: `${2 - i}`, t0: 0, until: 180 }));
    a.step(10); b.step(10);
    for (let x = -5; x <= 5; x += 0.25) for (let z = -5; z <= 5; z += 0.25) { expect(a.land(x, z, 2)).toBeCloseTo(b.land(x, z, 2), 12); expect(a.land(x, z, 2)).toBeGreaterThanOrEqual(1.4 - 1e-9); }
  });

  it('keeps its caps, renews in place, and everything mends', () => {
    const f = new ChangeField();
    for (let i = 0; i < 60; i++) for (const k of ['crater', 'pillar', 'floe', 'scorch'] as const) f.add(stamp({ k, x: i * 9, h: 0.5 }), false, i * 0.01);
    for (const fam of ['land', 'stone', 'ice', 'mark'] as const) expect(f.list.filter((s) => familyOf(s.k) === fam).length).toBe(CAPS[fam]);
    f.step(1000); expect(f.list.length).toBe(0); expect(f.land(0, 0, 1)).toBe(1);
    expect(f.add(stamp({ k: 'crater', h: 0.5 }))).toMatchObject({ ok: true, renewed: false });
    expect(f.add(stamp({ k: 'crater', x: 0.3, h: 0.5 }))).toMatchObject({ ok: true, renewed: true });
  });

  it('never touches a home or a placed thing, and digs no road', () => {
    const f = new ChangeField([{ id: 'h', minX: -4, maxX: 4, minZ: -4, maxZ: 4, why: 'home' }, { id: 'r', minX: 20, maxX: 30, minZ: -4, maxZ: 4, why: 'road' }]);
    for (const k of Object.keys(LIFE) as (keyof typeof LIFE)[]) expect(f.add(stamp({ k, x: 5, r: 2 })).ok, k).toBe(false);
    expect(f.add(stamp({ k: 'crater', x: 25 })).ok).toBe(false);
    expect(f.add(stamp({ k: 'puddle', x: 25 })).ok).toBe(true);
  });
});

describe('walking on changed ground (the real movement sim)', () => {
  const step = DEFAULT_MOVEMENT.ground;
  it('crosses the deepest crater at a walk and at a run without a stop or a hop', () => {
    for (const tilt of [0.2, 0.6, 1]) {
      const f = new ChangeField(); f.add(stamp({ k: 'crater', r: 2.8, h: 0.63 }));
      const p = run(f, -8, tilt < 0.5 ? 24 : 6, tilt, () => 2);   // 2 m up: at sea level the bowl is cut at BOWL_FLOOR_Y
      expect(p.z, `tilt ${tilt}`).toBeGreaterThan(8); expect(p.minY).toBeLessThan(2 - 0.55); expect(p.air).toBe(0);
    }
  });
  it('a wall stops a creep, a jog and a run; a ramp carries you up', () => {
    for (const tilt of [0.05, 0.2, 0.6, 1]) {
      const f = new ChangeField(); f.add(stamp({ k: 'wall', r: 0.35, len: 5, h: 1.9 }));
      f.step(1);
      const p = run(f, -3, 10, tilt); expect(p.z, `tilt ${tilt}`).toBeLessThan(0); expect(p.maxY).toBeLessThan(step.stepUp);
    }
    const r = new ChangeField(); r.add(stamp({ k: 'ramp', r: 1.6, len: 5, h: 1.7 }));
    expect(run(r, -6, 4).maxY).toBeGreaterThan(1.5);
  });
  it('stone that comes up under you lifts you, and sets you down again', () => {
    const f = new ChangeField(); f.add(stamp({ k: 'pillar', r: 1.3, h: 1.6 }));
    const p = run(f, 0, LIFE.pillar[0] + 1, 0); expect(p.maxY).toBeCloseTo(1.6, 2); expect(p.y).toBeCloseTo(0, 6);
  });
  it('a frozen path carries a runner over water too deep to stand in, and stays while they stand on it', () => {
    const f = new ChangeField(); f.add(stamp({ k: 'floe', x: 0, z: 4.5, r: 2.2, len: 9 }));
    const sea = (_x: number, z: number) => (z < 0 ? -0.05 : -3);
    const p = run(f, -2, 1.1, 0.6, sea); expect(p.z).toBeGreaterThan(2); expect(p.y).toBeCloseTo(ICE_Y, 1);
    const g = new ChangeField(); g.add(stamp({ k: 'floe', z: 4.5, r: 2.2, len: 9 }));
    const q = run(g, 4, LIFE.floe[0] + 20, 0, sea); expect(q.y).toBeCloseTo(ICE_Y, 6); expect(g.list.length).toBe(1);
    expect(g.melt(0, 4, 3)).toBe(0); g.step(1e4); expect(g.list.length).toBe(0);
  });
  it('the Coast has water deep enough to need it', () => { expect(surfaceY(20, 0)).toBeLessThan(-0.85); });
});
