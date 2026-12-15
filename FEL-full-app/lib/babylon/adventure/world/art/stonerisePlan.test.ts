// lane/env-world1: Stonerise's dressing is view only, and keeps clear of everything the party plays with.
import { describe, expect, it } from 'vitest';
import { buildWorld1 } from '../ch1/world1';
import { buildHub } from '../hub/hub';
import { blockedBy } from '../dress';
import { groundYOf } from '../pieces';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import {
  ART_WORLD1, ART_WORLD1_LIFE, COURT, FLOCKS, WEIGHT_Z, artOn, pavingOf, solidsOf, stoneriseWeight,
} from './stonerisePlan';

const w1 = buildWorld1();

describe('Stonerise plan (art.world1)', () => {
  it('ships on for desktop, TV and phones, and 0 builds nothing (the knob rows match the constants)', () => {
    expect(FEEL_KNOB_BY_ID.get('art.world1')!.def).toBe(ART_WORLD1);
    expect(FEEL_KNOB_BY_ID.get('art.world1Life')!.def).toBe(ART_WORLD1_LIFE);
    expect(artOn(0, false)).toBe(false); expect(artOn(0, true)).toBe(false);
    expect(artOn(1, false)).toBe(true); expect(artOn(1, true)).toBe(false);
    expect(artOn(2, true)).toBe(true);
  });

  it('the mood is World 1\'s south of the arena\'s lip and the hub\'s own north of the void, smoothly between', () => {
    expect(stoneriseWeight(-592)).toBe(1);
    expect(stoneriseWeight(-110.6)).toBeGreaterThan(0.99);
    expect(stoneriseWeight(0)).toBe(0);
    expect(stoneriseWeight(-36)).toBe(0);   // the hub's south edge: exactly as before
    let last = 0;
    for (let z = WEIGHT_Z.none; z >= WEIGHT_Z.full; z -= 1) { const k = stoneriseWeight(z); expect(k).toBeGreaterThanOrEqual(last); last = k; }
  });

  it('reads the world and never changes it: pieces, rails, walls, spawns, encounters and gates are exactly as built', () => {
    const before = JSON.stringify(buildWorld1());
    pavingOf(w1); solidsOf(w1);
    expect(JSON.stringify(w1)).toBe(before);
  });

  it('every column, arch pier, lantern and banner post stands on World 1\'s ground and clear of every spawn, monster, boss, rail, wall and block', () => {
    const { solids, lanterns, banners } = solidsOf(w1);
    expect(solids.length).toBeGreaterThan(20);
    expect(lanterns.length).toBeGreaterThan(6);
    expect(banners.length).toBeGreaterThan(2);
    for (const s of solids) { expect(groundYOf(w1.pieces, s.x, s.z), `${s.kind} at ${s.x},${s.z}`).toBe(0); expect(blockedBy(w1, s.x, s.z, true), `${s.kind} at ${s.x},${s.z}`).toBeNull(); }
    for (const l of lanterns) { expect(groundYOf(w1.pieces, l.x, l.z)).toBe(0); expect(blockedBy(w1, l.x, l.z, false), `lantern ${l.x},${l.z}`).toBeNull(); }
    for (const b of banners) { expect(groundYOf(w1.pieces, b.x, b.z)).toBe(0); expect(blockedBy(w1, b.x, b.z, true), `banner ${b.x},${b.z}`).toBeNull(); }
  });

  it('the paving lies inside the decks (an overlay at ground height: nothing to trip on, no edge over a void)', () => {
    const rects = pavingOf(w1);
    expect(rects.length).toBe(5);
    for (const r of rects) for (const [x, z] of [[r.x0, r.z0], [r.x1, r.z0], [r.x0, r.z1], [r.x1, r.z1]]) expect(groundYOf(w1.pieces, x, z), `${x},${z}`).toBe(0);
  });

  it('the court sits on the arena floor, its rims hung off the side walls (solid pieces), clear of the boss\'s ring', () => {
    const boss = w1.encounters.find((e) => e.boss)!.boss!;
    expect(groundYOf(w1.pieces, 0, COURT.z)).toBe(0);
    for (const s of [-1, 1]) {
      const wall = w1.pieces.find((p) => p.kind === 'block' && p.id === (s < 0 ? 'w1.arena.w' : 'w1.arena.e'))!;
      expect(Math.abs(s * COURT.baseX)).toBeLessThan(Math.max(Math.abs(wall.minX), Math.abs(wall.maxX)));
      expect(Math.hypot(s * COURT.baseX - boss.pos.x, COURT.z - boss.pos.z)).toBeGreaterThan(12);
    }
  });

  it('the birds fly over the drops, above the decks\' heads', () => {
    for (const f of FLOCKS) expect(f.y - 1.6).toBeGreaterThan(8);
  });

  it('the hub gets none of it (Crossroads Court keeps its look)', () => {
    const hub = buildHub();
    expect(pavingOf(hub)).toEqual([]);
    expect(solidsOf(hub)).toEqual({ solids: [], lanterns: [], banners: [] });
  });
});
