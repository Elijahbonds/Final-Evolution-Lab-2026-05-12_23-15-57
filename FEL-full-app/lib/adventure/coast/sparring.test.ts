// lane/world-integrate: the Coast's sparring ring: where it stands, how a fight begins and ends, and one played through on the real host.
import { describe, expect, it } from 'vitest';
import { Sparring, RING, type SparPort } from './sparring';
import { deckAt, terrainY } from './zoneLayout';
import { ALL_SPOTS, TOWNSFOLK, buildingTopAt } from './zoneTown';
import { COAST_EVENT_SPOTS, COAST_STORY_ANCHORS } from './coastGround';
import { ZONE_CREATURES } from './zoneCreatures';
import { COAST_PLOT } from '@/lib/homes/coastPlot';

function bench() {
  const w = { t: 0, x: RING.x, z: RING.z, grounded: true, hp: 100, foes: new Map<string, number>(), stood: 0, said: [] as string[] };
  const port: SparPort = { now: () => w.t, me: () => w, spawn: (id) => { w.foes.set(id, 50); }, hpOf: (id) => w.foes.get(id) ?? null, despawn: (id) => { w.foes.delete(id); }, stand: () => { w.stood++; w.hp = 100; }, say: (l) => { w.said.push(l); } };
  const s = new Sparring(port); return { w, s, run: (sec: number) => { for (let k = 0; k < sec * 60; k++) { w.t += 1 / 60; s.step(1 / 60); } } };
}
describe('the sparring ring', () => {
  it('stands on open, nearly level, dry ground, and the whole fight is far from every person, animal, game and home', () => {
    const R = RING.fromM + 3; let lo = Infinity, hi = -Infinity;
    for (let a = 0; a < 6.28; a += 0.3) for (const r of [0, R / 2, R]) { const x = RING.x + Math.cos(a) * r, z = RING.z + Math.sin(a) * r, y = terrainY(x, z); expect(deckAt(x, z)).toBeFalsy(); expect(buildingTopAt(x, z)).toBeNull(); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    expect(lo).toBeGreaterThan(0.35); expect(hi - lo).toBeLessThan(1.4);
    for (const s of [...ALL_SPOTS, ...TOWNSFOLK]) expect(Math.hypot(s.at[0] - RING.x, s.at[1] - RING.z), s.id).toBeGreaterThan(25);
    for (const s of [...COAST_EVENT_SPOTS, ...COAST_STORY_ANCHORS]) expect(Math.hypot(s.at[0] - RING.x, s.at[1] - RING.z)).toBeGreaterThan(s.r + 14);
    for (const c of ZONE_CREATURES) expect(Math.hypot(c.home[0] - RING.x, c.home[1] - RING.z)).toBeGreaterThan(c.wanderR + 16);
    expect(Math.hypot(COAST_PLOT.site.x - RING.x, COAST_PLOT.site.z - RING.z)).toBeGreaterThan(44);
  });
  it('passing over or through it starts nothing; standing in it does; restoring all three wins, once', () => {
    const b = bench(); b.w.grounded = false; b.run(5); expect(b.s.begun).toBe(0); b.w.grounded = true; b.run(1); b.w.x += 10; b.run(1); expect(b.s.begun).toBe(0);
    b.w.x = RING.x; b.run(1.4); expect(b.w.foes.size).toBe(3); for (const k of b.w.foes.keys()) b.w.foes.set(k, 0); b.run(1.5); expect(b.w.foes.size).toBe(0); expect(b.s.won).toBe(1);
    b.run(20); expect(b.s.begun, 'not again while you still stand in it').toBe(1); b.w.x += 6; b.run(0.1); b.w.x = RING.x; b.run(1.4); expect(b.s.begun).toBe(2);
  });
  it('walk away and they go; go down and you stand up whole; nothing is left behind', () => {
    const b = bench(); b.run(1.4); b.w.x += RING.leaveM + 1; b.run(0.1); expect(b.w.foes.size).toBe(0); expect(b.s.won).toBe(0);
    b.run(RING.restSec + 1); b.w.x = RING.x; b.run(1.4); b.w.hp = 0; b.run(0.1); expect(b.w.stood).toBe(1); expect(b.w.foes.size).toBe(0);
  });
});
