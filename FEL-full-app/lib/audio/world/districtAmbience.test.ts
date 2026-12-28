// quality pass 28 (audit Phase 16, world audio): district ambience, the model. Pure: nothing here is heard.
import { describe, expect, it } from 'vitest';
import { CITY_DISTRICTS, CITY_MAX_X, CITY_MAX_Z, CITY_MIN_X, CITY_MIN_Z, CITY_STOPS, PIECE_M, cityDistrictAt, districtRect } from '@/lib/adventure/city/cityLayout';
import { DAY_PARTS } from '@/lib/adventure/city/cityLifePeople';
import {
  AMBIENCE_BEDS, AMBIENCE_FALL_PER_SEC, AMBIENCE_RISE_PER_SEC, AMBIENCE_SUM_CAP, AmbienceSlew, BED_GAIN, BED_VOICES, BORDER_BLEND_M, DAY_PART_K,
  DISTRICT_RECIPES, INDOOR_K, MAX_STEP_SEC, ambienceTarget, bedGains, bedVoices, budgetBeds, districtWeights, mixOf, recipeMix, slewToward, sumGains,
  type AmbienceBed, type BedMix,
} from './districtAmbience';
import { BED_GAIN as ENV_BED_GAIN } from '@/lib/envWeather/plan';

const rng = (seed: number) => { let x = seed; return () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; };

describe('the recipes', () => {
  it('every district on the map has one: the 12 of Lanternside, Venice, and the three drawn edges', () => {
    const walkable = CITY_DISTRICTS.filter((d) => d.walkable).map((d) => d.id);
    expect(walkable.filter((id) => id !== 'venice')).toHaveLength(12);
    for (const d of CITY_DISTRICTS) expect(DISTRICT_RECIPES[d.id], d.id).toBeDefined();
    expect(Object.keys(DISTRICT_RECIPES).sort()).toEqual(CITY_DISTRICTS.map((d) => d.id).sort());   // and none for a district that is not there
  });

  it('every level is 0..1, every recipe sounds at every part of the day, and no two districts are the same', () => {
    const seen = new Set<string>();
    for (const [id, r] of Object.entries(DISTRICT_RECIPES)) {
      for (const b of Object.keys(r.mix) as AmbienceBed[]) { expect(AMBIENCE_BEDS).toContain(b); expect(r.mix[b]).toBeGreaterThanOrEqual(0); expect(r.mix[b]).toBeLessThanOrEqual(1); }
      for (const part of DAY_PARTS) {
        const m = recipeMix(id, part);
        for (const b of AMBIENCE_BEDS) { expect(m[b]).toBeGreaterThanOrEqual(0); expect(m[b]).toBeLessThanOrEqual(1); }
        expect(AMBIENCE_BEDS.some((b) => m[b] > 0), `${id} ${part}`).toBe(true);
      }
      const key = JSON.stringify(recipeMix(id, 'evening'));
      expect(seen.has(key), id).toBe(false);
      seen.add(key);
    }
  });

  it('the day moves it: insects are the night, the market is the day, Floodlight Hill is quiet by day and loud at night', () => {
    expect(DAY_PART_K.insects.midday).toBe(0);
    expect(recipeMix('commons', 'night').insects).toBeGreaterThan(recipeMix('commons', 'evening').insects);
    expect(recipeMix('market', 'midday').market).toBeGreaterThan(recipeMix('market', 'night').market * 5);
    expect(recipeMix('floodlight', 'night').crowd).toBeGreaterThan(recipeMix('floodlight', 'midday').crowd * 2);
    expect(recipeMix('harbor', 'night').water).toBe(recipeMix('harbor', 'midday').water);   // the water does not sleep
  });
});

describe('the border blend', () => {
  it('the shares sum to 1 everywhere, in and out of the city', () => {
    const r = rng(7);
    for (let i = 0; i < 4000; i++) {
      const x = CITY_MIN_X - 200 + r() * (CITY_MAX_X - CITY_MIN_X + 400), z = CITY_MIN_Z - 200 + r() * (CITY_MAX_Z - CITY_MIN_Z + 400);
      const w = districtWeights(x, z);
      expect(w.reduce((s, q) => s + q.w, 0)).toBeCloseTo(1, 9);
      for (const q of w) { expect(q.w).toBeGreaterThan(0); expect(q.id).not.toBe('none'); }
    }
  });

  it('well inside a district it is that district alone; on a border it is half and half', () => {
    for (const s of CITY_STOPS) {
      const d = cityDistrictAt(s.at[0], s.at[1])!;
      const rect = districtRect(d);
      const cx = (rect.minX + rect.maxX) / 2, cz = (rect.minZ + rect.maxZ) / 2;
      if (cityDistrictAt(cx, cz)?.id !== d.id) continue;
      // a piece centre is 32 m from every edge: past the blend
      const px = Math.floor((cx - CITY_MIN_X) / PIECE_M) * PIECE_M + CITY_MIN_X + PIECE_M / 2, pz = Math.floor((cz - CITY_MIN_Z) / PIECE_M) * PIECE_M + CITY_MIN_Z + PIECE_M / 2;
      expect(districtWeights(px, pz)).toEqual([{ id: cityDistrictAt(px, pz)!.id, w: 1 }]);
    }
    // the Commons | Crossroads border is x = 480 (columns 9 | 10), rows 6..8: z = 0 is the middle of row 7
    const z = CITY_MIN_Z + 7.5 * PIECE_M;
    expect(cityDistrictAt(479, z)!.id).toBe('commons'); expect(cityDistrictAt(481, z)!.id).toBe('crossroads');
    const on = Object.fromEntries(districtWeights(480, z).map((q) => [q.id, q.w]));
    expect(on.commons).toBeCloseTo(0.5, 9); expect(on.crossroads).toBeCloseTo(0.5, 9);
  });

  it('walking across a border the mix is continuous, bounded and monotone: no step anywhere on the walk', () => {
    const z = CITY_MIN_Z + 7.5 * PIECE_M, STEP = 0.1;
    // the most a share can move per metre is 1 / (2 × the blend); a bed's level moves no more than that
    const perStep = STEP / (2 * BORDER_BLEND_M) + 1e-9;
    let prev = ambienceTarget({ x: 480 - 40, z, part: 'evening', indoor: false });
    const dirs = mixOf({});
    for (let x = 480 - 40 + STEP; x <= 480 + 40; x += STEP) {
      const m = ambienceTarget({ x, z, part: 'evening', indoor: false });
      for (const b of AMBIENCE_BEDS) {
        const d = m[b] - prev[b];
        expect(Math.abs(d)).toBeLessThanOrEqual(perStep);
        expect(m[b]).toBeGreaterThanOrEqual(0); expect(m[b]).toBeLessThanOrEqual(1);
        if (Math.abs(d) > 1e-12) { const s = Math.sign(d); if (dirs[b] === 0) dirs[b] = s; expect(s, `${b} turned round at x ${x.toFixed(1)}`).toBe(dirs[b]); }
      }
      prev = m;
    }
    // it ends as Crossroads alone and began as the Commons alone
    expect(prev).toEqual(recipeMix('crossroads', 'evening'));
    expect(dirs.trees).toBe(-1); expect(dirs.hum).toBe(1);
  });

  it('no step on any straight walk through the city, corners included', () => {
    const r = rng(99), STEP = 0.25, perStep = (2 * STEP) / (2 * BORDER_BLEND_M) + 1e-9;   // both axes may move at once
    for (let walk = 0; walk < 40; walk++) {
      let x = CITY_MIN_X + r() * (CITY_MAX_X - CITY_MIN_X), z = CITY_MIN_Z + r() * (CITY_MAX_Z - CITY_MIN_Z);
      const a = r() * Math.PI * 2, dx = Math.cos(a) * STEP, dz = Math.sin(a) * STEP;
      let prev = ambienceTarget({ x, z, part: 'night', indoor: false });
      for (let i = 0; i < 1200; i++) {
        x += dx; z += dz;
        const m = ambienceTarget({ x, z, part: 'night', indoor: false });
        for (const b of AMBIENCE_BEDS) expect(Math.abs(m[b] - prev[b])).toBeLessThanOrEqual(perStep);
        prev = m;
      }
    }
  });
});

describe('the target', () => {
  it('is pure: the same place and time give the same mix', () => {
    const a = { x: 352, z: 256, part: 'night' as const, indoor: false, sky: { cover: 1, rain: 0.6, storm: 0.3 } };
    expect(ambienceTarget(a)).toEqual(ambienceTarget({ ...a }));
  });

  it('a room is quieter: every bed at the indoor share', () => {
    const out = ambienceTarget({ x: 608, z: 192, part: 'midday', indoor: false }), room = ambienceTarget({ x: 608, z: 192, part: 'midday', indoor: true });
    expect(INDOOR_K).toBeLessThan(0.5);
    for (const b of AMBIENCE_BEDS) expect(room[b]).toBeCloseTo(out[b] * INDOOR_K, 12);
  });

  it('rain hushes the people and the insects; a storm lifts the air and the trees; the water does not care', () => {
    const at = { x: 224, z: -64, part: 'night' as const, indoor: false };
    const dry = ambienceTarget(at), wet = ambienceTarget({ ...at, sky: { cover: 1, rain: 1, storm: 1 } });
    expect(wet.crowd).toBeLessThan(dry.crowd); expect(wet.insects).toBeLessThan(dry.insects * 0.2);
    expect(wet.air).toBeGreaterThan(dry.air); expect(wet.trees).toBeGreaterThanOrEqual(dry.trees);
    expect(wet.water).toBe(dry.water); expect(wet.hum).toBe(dry.hum);
    for (const b of AMBIENCE_BEDS) expect(wet[b]).toBeLessThanOrEqual(1);
  });
});

describe('the slew', () => {
  it('starts silent and never moves faster than its two rates, whatever it is asked', () => {
    const r = rng(3), s = new AmbienceSlew();
    expect(s.now()).toEqual(mixOf({}));
    let prev = s.now();
    for (let i = 0; i < 5000; i++) {
      const dt = 0.005 + r() * 0.2;
      const target = mixOf(Object.fromEntries(AMBIENCE_BEDS.map((b) => [b, r() < 0.1 ? (r() < 0.5 ? 0 : 1) : r()])) as Partial<BedMix>);
      const v = s.step(target, dt);
      for (const b of AMBIENCE_BEDS) {
        const d = v[b] - prev[b];
        expect(d).toBeLessThanOrEqual(AMBIENCE_RISE_PER_SEC * dt + 1e-12);
        expect(d).toBeGreaterThanOrEqual(-AMBIENCE_FALL_PER_SEC * dt - 1e-12);
        expect(v[b]).toBeGreaterThanOrEqual(0); expect(v[b]).toBeLessThanOrEqual(1);
      }
      prev = v;
    }
  });

  it('a fast travel (the target jumps) is a fade that only goes one way until it lands', () => {
    const s = new AmbienceSlew(), from = recipeMix('cedar', 'night'), to = recipeMix('market', 'night');
    for (let i = 0; i < 100; i++) s.step(from, 0.1);
    expect(s.now()).toEqual(from);
    let prev = s.now();
    for (let i = 0; i < 100; i++) {
      const v = s.step(to, 0.1);
      for (const b of AMBIENCE_BEDS) { const d = v[b] - prev[b], want = Math.sign(to[b] - from[b]); if (Math.abs(d) > 1e-12) expect(Math.sign(d)).toBe(want); }
      prev = v;
    }
    for (const b of AMBIENCE_BEDS) expect(prev[b]).toBeCloseTo(to[b], 9);
  });

  it('a stalled frame is not a jump: one step never covers more than MAX_STEP_SEC', () => {
    expect(slewToward(0, 1, 30, AMBIENCE_RISE_PER_SEC, AMBIENCE_FALL_PER_SEC)).toBeCloseTo(AMBIENCE_RISE_PER_SEC * MAX_STEP_SEC, 12);
    expect(slewToward(0.5, 1, NaN, 1, 1)).toBe(0.5);
    expect(slewToward(0.5, 0, -1, 1, 1)).toBe(0.5);
  });
});

describe('the voice budget', () => {
  it('a phone plays fewer beds than a desktop', () => {
    expect(bedVoices('mobile')).toBe(BED_VOICES.mobile); expect(bedVoices('desktop')).toBe(BED_VOICES.other);
    expect(BED_VOICES.mobile).toBeLessThan(BED_VOICES.other); expect(BED_VOICES.other).toBeLessThan(AMBIENCE_BEDS.length);
  });

  it('keeps the loudest, never more than the cap, in every district at every part of the day', () => {
    for (const d of CITY_DISTRICTS) for (const part of DAY_PARTS) for (const max of [BED_VOICES.mobile, BED_VOICES.other]) {
      const m = recipeMix(d.id, part), kept = budgetBeds(m, max);
      const on = AMBIENCE_BEDS.filter((b) => kept[b] > 0);
      expect(on.length).toBeLessThanOrEqual(max);
      for (const b of on) expect(kept[b]).toBe(m[b]);
      const quietestKept = Math.min(...on.map((b) => m[b] * BED_GAIN[b]));
      for (const b of AMBIENCE_BEDS) if (kept[b] === 0 && m[b] > 0) expect(m[b] * BED_GAIN[b]).toBeLessThanOrEqual(quietestKept + 1e-12);
    }
  });

  it('a bed already sounding is not dropped for one that is only just louder', () => {
    const m = mixOf({ air: 0.5, crowd: 0.5 * (BED_GAIN.air / BED_GAIN.crowd) * 1.05 });   // crowd 5 % louder than air
    expect(budgetBeds(m, 1).crowd).toBeGreaterThan(0);
    expect(budgetBeds(m, 1, new Set<AmbienceBed>(['air'])).air).toBeGreaterThan(0);
    expect(budgetBeds(m, 0)).toEqual(mixOf({}));
  });
});

describe('the gains', () => {
  it('air and crowd sit at the levels lib/envWeather measured for the same two synths', () => {
    expect(BED_GAIN.air).toBe(ENV_BED_GAIN.wind); expect(BED_GAIN.crowd).toBe(ENV_BED_GAIN.crowd);
  });

  it('with every bed at its most the sum is the cap at volume 1, and the cap times the knob above it', () => {
    const all = mixOf(Object.fromEntries(AMBIENCE_BEDS.map((b) => [b, 1])) as Partial<BedMix>);
    expect(sumGains(bedGains(all, 1))).toBeCloseTo(AMBIENCE_SUM_CAP, 12);
    expect(sumGains(bedGains(all, 2))).toBeCloseTo(AMBIENCE_SUM_CAP * 2, 12);
    expect(sumGains(bedGains(all, 0))).toBe(0);
    const r = rng(11);
    for (let i = 0; i < 2000; i++) {
      const m = mixOf(Object.fromEntries(AMBIENCE_BEDS.map((b) => [b, r() * 1.5])) as Partial<BedMix>);
      const g = bedGains(m, 1);
      expect(sumGains(g)).toBeLessThanOrEqual(AMBIENCE_SUM_CAP + 1e-12);
      for (const b of AMBIENCE_BEDS) expect(g[b]).toBeGreaterThanOrEqual(0);
    }
  });

  it('the cap scales the beds together and continuously: a small change of the mix is a small change of every gain', () => {
    const base = mixOf({ air: 1, crowd: 1, market: 1, hum: 1, water: 0.2 });
    let prev = bedGains(base, 1);
    for (let w = 0.2; w <= 1; w += 0.01) {
      const g = bedGains({ ...base, water: w }, 1);
      for (const b of AMBIENCE_BEDS) expect(Math.abs(g[b] - prev[b])).toBeLessThan(0.001);
      prev = g;
    }
  });
});
