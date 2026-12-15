// lane/env-scale (2026-12-15): the horizon, the grass and the decals go only where each world's own rules say open ground is; every
// switch is registered with its constant; 0 builds nothing; the light rig's hook stays light.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { buildWorld1 } from '../adventure/world/ch1/world1';
import { blockedBy } from '../adventure/world/dress';
import { groundYOf } from '../adventure/world/pieces';
import { COURT, pavingOf } from '../adventure/world/art/stonerisePlan';
import { FENCE } from '@/lib/adventure/venice/courtsDressing';
import { ISLANDS, ISLAND_FOOT } from '@/lib/adventure/venice/midground';
import { busy, onPath } from '@/lib/sanctuary/art/plan';
import {
  COUNTS, ENV_DECALS, ENV_FOLIAGE, ENV_HORIZON, ENV_LOD, ENV_OCCLUSION, ENV_WORLDS, HORIZON, HORIZON_STEP, LOD, VENICE, arcIn, decalSpots,
  envReaches, envWorldOf, foliageSpots, grassKeep, horizonGeometry, horizonHeight, propDropDistance, veniceCourtAt,
} from './envScalePlan';
import { ENV_PARTS, envPartsWanted } from './envScaleKnobs';

const w1 = buildWorld1();

describe('env-scale: the switches', () => {
  it('each part has its knob in "Art · scale", 0..2, its default the shipped constant', () => {
    const rows: Array<[string, number]> = [['art.envHorizon', ENV_HORIZON], ['art.envFoliage', ENV_FOLIAGE], ['art.envDecals', ENV_DECALS], ['art.envLod', ENV_LOD], ['art.envOcclusion', ENV_OCCLUSION]];
    for (const [id, c] of rows) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect(k, id).toBeTruthy();
      expect([k.def, k.min, k.max, k.step, k.group], id).toEqual([c, 0, 2, 1, 'Art · scale']);
      expect(k.label, id).not.toMatch(/'/);
    }
    expect(ENV_PARTS).toHaveLength(5);
  });

  it('1 reaches desktop and TV, 2 phones too, 0 nothing; only the three worlds (never the city) mount anything', () => {
    expect(envReaches(0, 'desktop')).toBe(false); expect(envReaches(1, 'desktop')).toBe(true); expect(envReaches(1, 'mobile')).toBe(false);
    expect(envReaches(2, 'mobile')).toBe(true);
    expect(['venice_hub', 'adventure', 'sanctuary'].map(envWorldOf)).toEqual(['venice', 'stonerise', 'sanctuary']);
    for (const m of ['city', 'onevone', 'coast_zone', null, undefined]) { expect(envWorldOf(m)).toBeNull(); expect(envPartsWanted(m, 'desktop')).toEqual([]); }
  });

  it('as shipped: desktop and TV get the horizon and the grass in the three worlds; a phone gets nothing (nothing loaded, no row moves)', () => {
    for (const m of ['venice_hub', 'adventure', 'sanctuary']) {
      expect(envPartsWanted(m, 'desktop'), m).toEqual(['horizon', 'foliage']);
      expect(envPartsWanted(m, 'high'), m).toEqual(['horizon', 'foliage']);
      expect(envPartsWanted(m, 'mobile'), m).toEqual([]);
    }
  });

  it('the light rig\'s hook imports nothing heavy: the knobs file reads feel() only, the mount loads the rest on demand', () => {
    const knobs = readFileSync('lib/babylon/scene/envScaleKnobs.ts', 'utf8');
    expect([...knobs.matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1])).toEqual(['@/lib/feel-panel/feel']);
    const mount = readFileSync('lib/babylon/scene/envScaleMount.ts', 'utf8');
    expect(mount).toMatch(/import\('\.\/envScale'\)/);
    expect(mount).not.toMatch(/^import .* from '\.\/envScale'/m);
    expect(readFileSync('lib/babylon/scene/LightRig.ts', 'utf8')).toMatch(/envScale = mountEnvScaleLazy\(scene, tier\)/);
  });
});

describe('env-scale: the horizon', () => {
  it('every world has one, low on the sky: feet under the eye, tops under 10°, each layer some land and (islands) some gaps', () => {
    for (const w of ENV_WORLDS) {
      expect(HORIZON[w].length, w).toBeGreaterThan(0);
      for (const l of HORIZON[w]) {
        expect(l.base, l.id).toBeLessThan(0);
        let land = 0, gap = 0, top = 0;
        for (let az = 0; az < 360; az += 0.5) { const h = horizonHeight(l, az); expect(h).toBeGreaterThanOrEqual(0); if (h > 0) land++; else gap++; top = Math.max(top, l.base + h); }
        expect(land, l.id).toBeGreaterThan(10);
        expect(top, l.id).toBeLessThan(10);
        if (l.kind === 'islands') expect(gap, l.id).toBeGreaterThan(40);
      }
    }
  });

  it('Venice\'s sea stays open to the west but for the island; the arcs taper at their ends', () => {
    const v = HORIZON.venice;
    for (const az of [220, 230, 268, 280]) expect(v.every((l) => horizonHeight(l, az) === 0), `az ${az}`).toBe(true);
    const island = v.find((l) => l.id === 'island')!;
    expect(arcIn(island, 236)).toBe(0); expect(arcIn(island, 250)).toBeGreaterThan(0.9);
  });

  it('the geometry is a unit ring, valid and deterministic, the phone\'s coarser', () => {
    for (const w of ENV_WORLDS) {
      const d = horizonGeometry(HORIZON[w], HORIZON_STEP.desktop), p = horizonGeometry(HORIZON[w], HORIZON_STEP.mobile);
      expect(d).toEqual(horizonGeometry(HORIZON[w], HORIZON_STEP.desktop));
      expect(p.indices.length).toBeLessThan(d.indices.length);
      const n = d.positions.length / 3;
      expect(d.colors.length).toBe(n * 4);
      for (const i of d.indices) expect(i).toBeLessThan(n);
      for (let i = 0; i < n; i++) expect(Math.hypot(d.positions[i * 3], d.positions[i * 3 + 2])).toBeLessThanOrEqual(1 + 1e-9);
      for (let i = 0; i < n; i++) { const a = d.colors[i * 4 + 3]; expect(a).toBeGreaterThanOrEqual(0); expect(a).toBeLessThanOrEqual(1); }
    }
  });
});

describe('env-scale: the grass and the decals go only on open ground', () => {
  it('Stonerise: on a top at ground level, off the paving, clear of every spawn, gate, rail, wall, block and monster', () => {
    const before = JSON.stringify(w1);
    const paving = pavingOf(w1);
    for (const tier of ['desktop', 'mobile']) {
      const t = foliageSpots('stonerise', tier, w1);
      expect(t.length).toBeGreaterThan(tier === 'mobile' ? 2000 : 6000);
      expect(t.length).toBeLessThanOrEqual(tier === 'mobile' ? COUNTS.stonerise.tufts[1] : COUNTS.stonerise.tufts[0]);
      for (const s of t) {
        expect(groundYOf(w1.pieces, s.x, s.z)).toBe(0);
        expect(blockedBy(w1, s.x, s.z, false)).toBeNull();
        expect(paving.some((r) => s.x > r.x0 && s.x < r.x1 && s.z > r.z0 && s.z < r.z1)).toBe(false);
      }
    }
    for (const d of decalSpots('stonerise', 'desktop', w1)) {
      expect(groundYOf(w1.pieces, d.x, d.z)).toBe(0);
      expect(Math.abs(d.x) < COURT.baseX + 1 && Math.abs(d.z - COURT.z) < COURT.halfW + 1.5, 'on the old court').toBe(false);
    }
    expect(JSON.stringify(w1)).toBe(before);   // read, never changed
  });

  it('Venice: never inside a court\'s fence or on the camera hoop; the copies of the fence and the islands match their sources', () => {
    expect(VENICE.fence).toEqual({ halfW: FENCE.halfW, halfL: FENCE.halfL });
    expect(VENICE.islands.map(([x, z]) => [x, z])).toEqual(ISLANDS.map(([x, z]) => [x, z]));
    expect(VENICE.islandFoot).toEqual({ w: ISLAND_FOOT.w, d: ISLAND_FOOT.d });
    for (const tier of ['desktop', 'mobile']) {
      const t = foliageSpots('venice', tier);
      expect(t.length).toBeGreaterThan(tier === 'mobile' ? 600 : 1800);
      for (const s of t) expect(veniceCourtAt(s.x, s.z)).toBe(false);
      for (const d of decalSpots('venice', tier)) expect(veniceCourtAt(d.x, d.z, 1)).toBe(false);
    }
  });

  it('the Sanctuary: the lawn\'s grass never on a busy spot (paths, plaza, pond, court, deck, trees, crystals); its puddles on a path', () => {
    const t = foliageSpots('sanctuary', 'desktop');
    const inside = t.filter((s) => Math.max(Math.abs(s.x), Math.abs(s.z)) < 28);
    expect(inside.length).toBeGreaterThan(3000);
    for (const s of inside) expect(busy(s.x, s.z)).toBe(false);
    const d = decalSpots('sanctuary', 'desktop');
    for (const p of d.filter((x) => x.kind === 'puddle')) expect(onPath(p.x, p.z)).toBe(true);
    expect(d.filter((x) => x.kind === 'leaf').length).toBe(COUNTS.sanctuary.leaves[0]);
  });

  it('every world: the phone gets fewer, the same seed gives the same places, and every decal is a crack, a leaf or a puddle', () => {
    for (const w of ENV_WORLDS) {
      const W = w === 'stonerise' ? w1 : null;
      expect(foliageSpots(w, 'mobile', W).length).toBeLessThan(foliageSpots(w, 'desktop', W).length);
      expect(decalSpots(w, 'desktop', W)).toEqual(decalSpots(w, 'desktop', W));
      for (const d of decalSpots(w, 'desktop', W)) expect(['crack', 'leaf', 'puddle']).toContain(d.kind);
    }
  });
});

describe('env-scale: LOD numbers', () => {
  it('the grass keeps everything near, nothing far, and thins smoothly between', () => {
    for (const tier of ['desktop', 'mobile'] as const) {
      expect(grassKeep(0, tier)).toBe(1);
      expect(grassKeep(LOD.grassFull[tier], tier)).toBe(1);
      expect(grassKeep(LOD.grassGone[tier], tier)).toBe(0);
      let last = 1; for (let d = 0; d < 80; d += 0.5) { const k = grassKeep(d, tier); expect(k).toBeLessThanOrEqual(last); last = k; }
    }
  });
  it('a prop drops where it covers 1.5 px: a 0.5 m bench on a 1080-px screen at 0.8 rad is ~850 m off', () => {
    const d = propDropDistance(0.5, 1080, 0.8);
    expect(d).toBeGreaterThan(800); expect(d).toBeLessThan(900);
    expect(propDropDistance(1, 1080, 0.8)).toBeCloseTo(2 * d, 6);
  });
});
