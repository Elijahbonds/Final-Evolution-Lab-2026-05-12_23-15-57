// QUALITY PASS 25 (audit Phase 15, third pass): the Coast as story ground. Everything the description names stands on the real
// ground (zoneLayout / zoneTown, read only), the walk lines can be walked, and with `coast.ground` 0 nobody is handed anything.
import { afterEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { dayPartAt, DAY_PARTS } from '@/lib/adventure/city/cityLifePeople';
import { dayOf } from '@/lib/adventure/city/cityMemory';
import { ROAM_ZONES, SAFE_WORLDS, encounterById } from '@/lib/babylon/adventure/roam/data';
import { GULL_KEY, ISLANDS, setZoneGrow, surfaceY, zoneGrown } from './zoneLayout';
import { ALL_SPOTS, STREET } from './zoneTown';
import { ZONE_CREATURES } from './zoneCreatures';
import {
  ALL_ANCHORS, COAST_EVENT_SPOTS, COAST_GROUND, COAST_PARTS, COAST_PLACES, COAST_ROAM_WORLD, COAST_ROAM_ZONES, COAST_STORY_ANCHORS, GULL_HIGH, REEF_HIGH, SIM_STEP_M,
  WALK_LINES, alongLine, coastDayOf, coastGroundOn, coastPartAt, coastPartOf, coastPlaces, groundAnchors, lineLength, placeAt, placeById, spotProblem,
  validateCoastGround, walkLines, wet,
} from './coastGround';

const on = () => { resetFeelForTests(); setFeelUser(true); setFeelSession(null); setFeelOverride('coast.ground', 1); };
afterEach(() => { resetFeelForTests(); setZoneGrow(true); });

describe('coast.ground: the switch', () => {
  it('ships ON (the owner\'s pick, 2026-12-30), and off hands out nothing', () => {
    expect(COAST_GROUND).toBe(1); expect(coastGroundOn()).toBe(true);
    setFeelUser(true); setFeelSession(null); setFeelOverride('coast.ground', 0);
    expect(coastGroundOn()).toBe(false);
    expect(groundAnchors()).toEqual([]);
    expect(groundAnchors('story')).toEqual([]);
    expect(groundAnchors('event', 'morning')).toEqual([]);
  });
  it('on: the anchors by kind and by day part', () => {
    on();
    expect(groundAnchors()).toHaveLength(ALL_ANCHORS.length);
    expect(groundAnchors('story').map((a) => a.id)).toEqual(COAST_STORY_ANCHORS.map((a) => a.id));
    expect(groundAnchors('event', 'night').map((a) => a.id)).toEqual(['event.palmkey.lanterns']);
    expect(groundAnchors('roam')).toHaveLength(COAST_ROAM_ZONES.length);
    for (const p of COAST_PARTS) expect(groundAnchors('story', p).length).toBeGreaterThanOrEqual(2);
  });
  it('on, with the zone not grown: nothing on Gull Key is handed out', () => {
    on(); setZoneGrow(false);
    expect(zoneGrown()).toBe(false);
    expect(groundAnchors().some((a) => a.place === 'gullkey')).toBe(false);
    expect(coastPlaces().some((p) => p.id === 'gullkey')).toBe(false);
    expect(walkLines().some((l) => l.to === 'gullkey')).toBe(false);
    expect(validateCoastGround()).toEqual([]);
  });
});

describe('the description stands on the real ground', () => {
  it('validates clean against the zone as built', () => {
    expect(validateCoastGround()).toEqual([]);
  });
  it('names every landform and every existing spot and creature exactly once', () => {
    expect(COAST_PLACES.map((p) => p.id)).toEqual(['landing', 'town', 'beach.north', 'beach.south', 'backfield', 'bridge', 'palmkey', 'sandbar', 'reefrock', 'gullkey']);
    const has = COAST_PLACES.flatMap((p) => p.has);
    expect(new Set(has).size).toBe(has.length);
    for (const s of ALL_SPOTS) expect(has, s.id).toContain(s.id);
    for (const c of ZONE_CREATURES) expect(has, c.id).toContain(`creature.${c.id}`);
    for (const isl of [...ISLANDS, GULL_KEY]) expect(placeById(isl.id)?.kind).toBe('island');
  });
  it('every stand spot is dry or wadeable, reachable on foot, and off every door ring', () => {
    for (const p of COAST_PLACES) for (const s of p.stand) expect(spotProblem(s.at[0], s.at[1]), s.id).toBe('');
    expect(wet(...placeById('sandbar')!.stand[0].at)).toBe(true);
    expect(wet(...placeById('palmkey')!.stand[0].at)).toBe(false);
  });
  it('a spot in a house, in deep water or on a ring is refused (the check can see what it is for)', () => {
    expect(spotProblem(STREET.x0 + 14, STREET.z + 12)).toBe('inside a building');
    expect(spotProblem(0, 100)).toBe('not walkable');
    const net = ALL_SPOTS.find((s) => s.id === 'volley.net')!;
    expect(spotProblem(net.at[0], net.at[1])).toMatch(/on the ring of volley\.net/);
    expect(spotProblem(net.at[0], net.at[1], { offRings: false })).toBe('');
  });
  it('the islands pinch at their middles, which is why two spots stand beside them (a finding, not a fix)', () => {
    const worst = (c: readonly [number, number]) => { let m = 0; for (let a = 0; a < 6.28; a += 0.1) m = Math.max(m, Math.abs(surfaceY(c[0] + Math.cos(a), c[1] + Math.sin(a)) - surfaceY(c[0] + Math.cos(a + 0.5), c[1] + Math.sin(a + 0.5)))); return m; };
    expect(worst(ISLANDS[1].at)).toBeGreaterThan(SIM_STEP_M);        // Reef Rock: more than a step inside a metre of its centre
    expect(worst(REEF_HIGH)).toBeLessThan(SIM_STEP_M);
    expect(worst(GULL_HIGH)).toBeLessThan(SIM_STEP_M);
    expect(worst(ISLANDS[0].at)).toBeLessThan(0.05);                 // Palm Key's top is level
  });
});

describe('the walk lines', () => {
  it('every metre of every line is standable, outside the houses, and never more than a step up or down', () => {
    for (const l of WALK_LINES) {
      let prev: number | null = null;
      for (const [x, z] of alongLine(l.pts, 1)) {
        expect(spotProblem(x, z, { offRings: false }), `${l.id} at ${x.toFixed(0)}, ${z.toFixed(0)}`).toBe('');
        const y = surfaceY(x, z);
        if (prev !== null) expect(Math.abs(y - prev), `${l.id} at ${x.toFixed(0)}, ${z.toFixed(0)}`).toBeLessThanOrEqual(SIM_STEP_M);
        prev = y;
      }
    }
  });
  it('join every place to the Landing, and only the two wading lines get your feet wet', () => {
    const seen = new Set(['landing']);
    for (let pass = 0; pass < WALK_LINES.length; pass++) for (const l of WALK_LINES) { if (seen.has(l.from)) seen.add(l.to); if (seen.has(l.to)) seen.add(l.from); }
    // the sandbar is the ground the palmkey-reefrock line crosses: it has no line of its own
    for (const p of COAST_PLACES) expect(seen.has(p.id) || p.id === 'sandbar' || p.id === 'bridge', p.id).toBe(true);
    expect(WALK_LINES.filter((l) => l.wade).map((l) => l.id)).toEqual(['palmkey-reefrock', 'reefrock-gullkey']);
    for (const l of WALK_LINES) expect(alongLine(l.pts, 1).some(([x, z]) => wet(x, z)), l.id).toBe(l.wade);
    expect(lineLength(WALK_LINES.find((l) => l.id === 'reefrock-gullkey')!.pts)).toBeGreaterThan(120);
  });
});

describe('the anchors', () => {
  it('story anchors: clear room on standable ground, a known place, a facing, plain words', () => {
    expect(COAST_STORY_ANCHORS.length).toBeGreaterThanOrEqual(8);
    for (const a of COAST_STORY_ANCHORS) {
      expect(placeById(a.place), a.id).toBeTruthy();
      expect(a.r).toBeGreaterThanOrEqual(1.5);
      expect(Number.isFinite(a.yaw)).toBe(true);
      expect(a.parts.length).toBeGreaterThan(0);
      expect(placeAt(a.at[0], a.at[1]), a.id).toBeTruthy();
      expect(a.use).not.toMatch(/kill|dead|die|fight|beat|hurt|destroy/i);
    }
  });
  it('event spots stand off every existing door ring', () => {
    for (const a of COAST_EVENT_SPOTS) expect(spotProblem(a.at[0], a.at[1]), a.id).toBe('');
  });
  it('roaming candidates: pass 18 shape, level ground, known gentle groups, and NOT wired into roaming', () => {
    for (const z of COAST_ROAM_ZONES) {
      expect(z.worldId).toBe(COAST_ROAM_WORLD);
      for (const id of z.encounters) expect(encounterById(id), id).toBeTruthy();
      expect(z.encounters.some((id) => encounterById(id)?.minLevel === 1)).toBe(true);
      expect(surfaceY((z.minX + z.maxX) / 2, (z.minZ + z.maxZ) / 2)).toBeCloseTo(z.y, 1);
    }
    expect(ROAM_ZONES.some((z) => z.worldId === COAST_ROAM_WORLD)).toBe(false);   // roam/data.ts is untouched
    expect(SAFE_WORLDS).not.toContain(COAST_ROAM_WORLD);
  });
});

describe('the day part comes from the device clock, on the city bands', () => {
  it('agrees with the city for every half hour, and has the same four parts', () => {
    expect([...COAST_PARTS]).toEqual([...DAY_PARTS]);
    for (let h = 0; h < 24; h += 0.5) expect(coastPartAt(h), String(h)).toBe(dayPartAt(h));
    expect(coastPartAt(NaN)).toBe('midday');
  });
  it('agrees with the city on the day number, and honours ?daypart=', () => {
    for (const iso of ['2026-12-23T00:10:00', '2026-12-23T23:50:00', '2027-01-01T12:00:00']) { const d = new Date(iso); expect(coastDayOf(d)).toBe(dayOf(d)); }
    const noon = new Date('2026-12-23T12:00:00');
    expect(coastPartOf('', noon)).toBe('midday');
    expect(coastPartOf('?daypart=night', noon)).toBe('night');
    expect(coastPartOf('?daypart=lunch', noon)).toBe('midday');
  });
});
