// lane/city-c8 (2026-12-16): Lanternside phase 8, "Life I: people", WITHOUT the channel (owner pick "game-life"; docs/WORLD-LOCATIONS-SPEC.md
// §4c, §4d, §6 phase 8). The five places in step with the spec's list; the channel's places still dark arches or fixtures; each city
// place on its dark arch's slot and drawn on the arch's own boxes (the far mesh does not grow: it is at its shared cap); Venice's
// two on the seam street, near-only; every ring and way back stood on and walked to; one ring at a time; the Radio Tower drained
// only under the life switch and still opening; the people capped on a phone and never on a court, a ring or a way back; the
// switch's 0 = today's city.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CITY_PLACES } from './cityPlaces';
import { DOORS_ALL, DOORS_OFF, CITY_DOORS, COMMONS_COURTS, BLOSSOM_COURT, COURT_HALF_L, COURT_HALF_W, type DoorsOn } from './cityDoors';
import { CITY_FIXTURES, cityDarkArches, unbuiltPlaces } from './cityArches';
import { cityServiceDoors } from './cityServices';
import { cityArtsDoors, VENICE_ARTS } from './cityArts';
import { citySportsDoors, sportsNearOf, VENICE_SPORTS } from './citySports';
import {
  CITY_PORTALS, FAME_PLATES, LEGEND_COURTS, LIFE_CARDS, LIFE_IDS, NO_LIFE_CARDS, PORTAL_FRAMES, cardHref, isCardSlug, litPortals, namedSlugs,
  portalHref, readLifeAnswer, readPoster, shownVoices, signedVoices, trophyLines, type CityLifeCards, type PublicCityCard,
} from './cityLifeLinks';
import {
  EMPTY_PAINT, LIFE_FIXTURES, LIFE_RING_SHOW_M, VENICE_LIFE, cityLifeDoors, lifeDoorBoxes, lifeDoorById, lifeDrainedNow, lifeFixtures, lifeNearOf, lifePaintOf, withLifeDrained,
} from './cityLifePlaces';
import {
  DAY_PARTS, LIFE_STANDS, NPC_SCHEDULES, PHONE_MAX_PEOPLE, PHONE_NEAR_M, PHONE_PER_STAND, PICKUP_COURT, dayPartAt, dayPartOf, pickupOn, standCount, standSeats, whoIsHere,
} from './cityLifePeople';
import { PHONE_CROWD_STAND, crowdGroups, lifeNearAt, lifeNearGeometry, lifeRingShown, standsNear } from './cityLifeView';
import { arrivalFrom, isCitySpot } from './cityReturn';
import { CITY_RING_R, CITY_WALKUPS, SEAM, cityDistrictAt } from './cityLayout';
import { CITY_LIFE_NPCS, CITY_LIFE_PHONE_PEOPLE, cityDoorsOn } from './cityUi';
import { standable, wrapCityWorld, type CityWorld } from './cityWorld';
import { farGeometry } from './cityView';
import { buildHubWorld, v1Area, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { hubHome } from '@/lib/adventure/venice/layout';
import { CAST, type CastMember } from '@/lib/babylon/audio/mic/cast';

const JSON_PLACES = JSON.parse(readFileSync('docs/world-locations.json', 'utf8')) as Array<{ id: string; name: string; district: string; phase: number; opens: string[]; unlock: string; interior: boolean }>;
/** Every switch of phases 2–6 on (the most crowded city), and the life on top. */
const C5: DoorsOn = { ...DOORS_ALL, services: true, cards: true, nexus: true, promos: true, arts: true, sports: true, edges: true, edgesHighpine: true };   // and city-c6's edges
const ON: DoorsOn = { ...C5, life: true };
const worldWith = (o: DoorsOn): CityWorld => { const v = buildHubWorld(); v.pieces.push(...hubSolids(v1Spots(), true)); return wrapCityWorld(v, o); };
const CHANNEL = ['bc.set', 'bc.greenroom', 'fh.jumbotron', 'mk.diner.tv', 'sts.home.tv'];

/** Every 2 m cell reached on foot from Venice's court gate (city.test.ts's walk). */
function walkFrom(world: CityWorld): (x: number, z: number) => boolean {
  const STEP = 2, x0 = -160, z0 = -448, nx = 672, nz = 544;
  const ok = (i: number, j: number) => standable(world, x0 + i * STEP + 1, z0 + j * STEP + 1);
  const home = hubHome('V1');
  const start = Math.floor((home.at[0] - x0) / STEP) + Math.floor((home.at[1] - z0) / STEP) * nx;
  const seen = new Uint8Array(nx * nz), q = [start];
  seen[start] = 1;
  while (q.length) {
    const c = q.pop()!, i = c % nx, j = (c - i) / nx;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
      const n = a + b * nx;
      if (seen[n] || !ok(a, b)) continue;
      seen[n] = 1; q.push(n);
    }
  }
  return (x, z) => seen[Math.floor((x - x0) / STEP) + Math.floor((z - z0) / STEP) * nx] === 1;
}

const card = (slug: string, accent = '#22AA88'): PublicCityCard => ({ slug, displayName: slug.toUpperCase(), accent, mode: 'dunk', topScore: 90, prq: 500 });

describe('the places, in step with the spec (§4c, §4d, §6 phase 8), and the channel left out', () => {
  it('the five places of the brief, each with the spec\'s name, district and story gate', () => {
    expect([...LIFE_IDS].sort()).toEqual(['com.portals', 'ev.voices', 'sr.radio', 'ven.legends', 'ven.walkoffame']);
    expect(LIFE_CARDS.map((c) => c.id).sort()).toEqual([...LIFE_IDS].sort());
    for (const c of LIFE_CARDS) {
      const p = JSON_PLACES.find((q) => q.id === c.id)!;
      expect(p.phase, c.id).toBe(8);
      expect([c.name, c.district], c.id).toEqual([p.name, p.district]);
      expect(c.unlock ? `story:${c.unlock}` : 'core', c.id).toBe(p.unlock);
      expect(!!c.drained, c.id).toBe(!!c.unlock);
      if (c.district !== 'venice') expect(CITY_PLACES.find((q) => q.id === c.id), c.id).toBeDefined();
    }
  });

  it('every other phase 8 place is the channel, and it stays a dark arch or an unlit fixture with the life on', () => {
    const phase8 = JSON_PLACES.filter((p) => p.phase === 8).map((p) => p.id);
    expect(phase8.filter((id) => !LIFE_IDS.includes(id)).sort()).toEqual([...CHANNEL].sort());
    const arches = cityDarkArches(ON).map((a) => a.id);
    for (const id of CHANNEL) {
      if (CITY_FIXTURES.has(id)) continue;
      expect(arches, id).toContain(`dark.${id}`);
    }
    expect(cityLifeDoors(ON).some((d) => CHANNEL.includes(d.id))).toBe(false);
    // no video surface, no /live, no stream anywhere in this lane's code
    const src = ['cityLifeLinks.ts', 'cityLifePlaces.ts', 'cityLifePeople.ts', 'cityLifeView.ts', 'cityLife-server.ts'].map((f) => readFileSync(`lib/adventure/city/${f}`, 'utf8')).join('\n')
      + readFileSync('app/play/city/lifeCard.tsx', 'utf8');
    const code = src.replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
    expect(code).not.toMatch(/['"`]\/live|VideoTexture|HTMLVideoElement|<video|MediaSource|getUserMedia|new Audio\(/);
  });

  it('a card says what it is in plain words: no price, no ad, no outside brand', () => {
    for (const c of LIFE_CARDS) {
      for (const w of [c.name, c.line, c.note, c.empty, c.drained ?? '']) {
        expect(w, c.id).not.toMatch(/[$€£]|\d+\s*(coins?|shards?|LC|%)|\bads?\b|sponsor|price|\bpaid\b|\bbuy\b/i);
        expect(w, c.id).not.toMatch(/\b(2K|NBA|NFL|FIFA|UFC|WWE|Nintendo|Sony|Xbox|YouTube|Twitch|Netflix|Spotify|Nike|Adidas)\b/i);
      }
    }
  });
});

describe('where they stand', () => {
  it('city.lifeNpcs ships as measured; 0 (or absent) = today\'s city exactly', () => {
    expect([CITY_LIFE_NPCS, CITY_LIFE_PHONE_PEOPLE].every((v) => v === 0 || v === 1)).toBe(true);
    expect(cityDoorsOn().life ?? false).toBe((CITY_LIFE_NPCS as number) === 1);
    for (const o of [C5, { ...C5, life: false }, DOORS_OFF]) {
      expect(cityLifeDoors(o)).toEqual([]);
      expect(lifeFixtures(o)).toEqual([]);
      expect(withLifeDrained(o)).toBe(o);   // off: the very same switches
    }
    expect(cityDarkArches({ ...C5, life: false })).toEqual(cityDarkArches(C5));
    expect(farGeometry({ ...C5, life: false }).idx.length).toBe(farGeometry(C5).idx.length);
  });

  it('the three city places take their arches\' exact slots; every other arch and door stays', () => {
    const c5 = cityDarkArches(C5), c8 = cityDarkArches(ON), doors = cityLifeDoors(ON).filter((d) => !VENICE_LIFE[d.id]);
    expect(doors.map((d) => d.id).sort()).toEqual(['com.portals', 'ev.voices', 'sr.radio']);
    for (const d of doors) {
      const was = c5.find((a) => a.id === `dark.${d.id}`)!;
      expect(was, d.id).toBeDefined();
      expect([d.x, d.z, d.onWall, d.ring], d.id).toEqual([was.x, was.z, was.onWall, was.ring]);
      expect(cityDistrictAt(d.x, d.z)?.id, d.id).toBe(d.district);
    }
    expect(c8).toEqual(c5.filter((a) => !LIFE_IDS.includes(a.id.replace(/^dark\./, ''))));
    expect(unbuiltPlaces(ON).length).toBe(unbuiltPlaces(C5).length - doors.length);
    expect(cityServiceDoors(ON)).toEqual(cityServiceDoors(C5));
    expect(cityArtsDoors(ON)).toEqual(cityArtsDoors(C5));
    expect(citySportsDoors(ON)).toEqual(citySportsDoors(C5));
    expect(cityLifeDoors({ ...ON, dark: false })).toEqual(cityLifeDoors(ON));   // the slots do not depend on the arches being drawn
  });

  it('Venice\'s two stand on the seam street out of Venice\'s park, clear of the arts\' and the sports\' places', () => {
    const park = v1Area();
    const ven = cityLifeDoors(ON).filter((d) => VENICE_LIFE[d.id]);
    expect(ven.map((d) => d.id).sort()).toEqual(['ven.legends', 'ven.walkoffame']);
    const others = citySportsDoors(ON).filter((d) => VENICE_SPORTS[d.id]).flatMap((d) => sportsNearOf(d).boxes);
    for (const d of ven) {
      expect(d.ring[0] - CITY_RING_R, d.id).toBeGreaterThan(park.maxX);
      for (const p of [d.ring, d.back]) { expect(p[1], d.id).toBeGreaterThan(SEAM.minZ); expect(p[1], d.id).toBeLessThan(SEAM.maxZ); }
      const near = lifeNearOf(d);
      for (const b of near.boxes) {
        expect(b.minZ, b.id).toBeGreaterThanOrEqual(SEAM.maxZ - 0.01);   // off the street, on its south side
        for (const o of others) {
          const apart = b.maxX <= o.minX || o.maxX <= b.minX || b.maxZ <= o.minZ || o.maxZ <= b.minZ;
          expect(apart, `${b.id} / ${o.id}`).toBe(true);
        }
      }
      for (const p of near.patches) expect(p.minZ, d.id).toBeGreaterThanOrEqual(SEAM.minZ);
      // C4a's three (the stage, the screen, the arcade): 8 m clear of their spot when on the same side of the street
      for (const a of Object.values(VENICE_ARTS)) for (const b of near.boxes) expect(Math.abs((b.minX + b.maxX) / 2 - a.x) > 8 || a.z < (SEAM.minZ + SEAM.maxZ) / 2, `${b.id} / ${a.x}`).toBe(true);
    }
  });

  it('the far mesh: each city place is its arch\'s four boxes re-coloured, so the far mesh does not grow (it is at the shared cap)', () => {
    const boxes = lifeDoorBoxes(cityLifeDoors(ON));
    for (const id of ['com.portals', 'ev.voices', 'sr.radio']) expect(boxes.filter((b) => b.id.startsWith(`life.${id}`)).length, id).toBe(4);
    expect(boxes.some((b) => b.id.startsWith('life.ven.'))).toBe(false);   // Venice's two: near-only
    const c5 = farGeometry(C5).idx.length / 3, c8 = farGeometry(ON).idx.length / 3, off = farGeometry(DOORS_OFF).idx.length / 3;
    expect(c8).toBeLessThanOrEqual(c5);
    expect(c8 - off).toBeLessThanOrEqual(4500);
    // CONTROL: the doors are in the far mesh (without the dark arches it would be smaller by exactly their boxes)
    expect(farGeometry({ ...ON, dark: false }).idx.length / 3).toBeGreaterThan(farGeometry({ ...C5, dark: false }).idx.length / 3);
  });

  it('the near mesh: only the near pieces\' places and fixtures, small in triangles; the fixtures only with the court doors', () => {
    const ds = cityLifeDoors(ON), fs = lifeFixtures(ON);
    expect(fs.map((f) => f.id).sort()).toEqual(LIFE_FIXTURES.map((f) => f.id).sort());
    expect(lifeFixtures({ ...ON, hoops: false })).toEqual([]);
    for (const f of fs) expect(CITY_DOORS.some((d) => d.id === f.door), f.id).toBe(true);
    const all = lifeNearGeometry(ds, fs).idx.length / 3;
    expect(all).toBeLessThanOrEqual(1500);
    const commons = lifeNearAt(ds, fs, COMMONS_COURTS.cx, 10, 'mobile');
    expect(commons.fixtures.map((f) => f.id)).toContain('trophies.commons');
    expect(commons.doors.some((d) => d.id.startsWith('ven.'))).toBe(false);
    const seam = lifeNearAt(ds, fs, 100, -20, 'mobile');
    expect(seam.doors.map((d) => d.id).sort()).toEqual(['ven.legends', 'ven.walkoffame']);
    expect(seam.fixtures.some((f) => f.id.endsWith('.commons'))).toBe(false);
    // painted frames are the same geometry (a repaint never grows the mesh)
    const paint = lifePaintOf({ legends: { dunk: card('kingdunk') }, fame: [card('plate-one')], named: {} });
    expect(lifeNearGeometry(ds, fs, paint).idx.length).toBe(lifeNearGeometry(ds, fs, EMPTY_PAINT).idx.length);
  });
});

describe('standing, walking and coming back', () => {
  const world = worldWith(ON);
  const reached = walkFrom(world);

  it('the façades are not solid: the city stands the same with the life on or off', () => {
    const c5 = worldWith(C5);
    for (const d of cityLifeDoors(ON)) for (const dz of [-0.5, -1, -2, 0.5, 1, 2]) expect(standable(world, d.x, d.z + dz), `${d.id} ${dz}`).toBe(standable(c5, d.x, d.z + dz));
  });

  it('every ring and its way back are open ground, reached on foot from Venice\'s court gate; the way back is outside the ring', () => {
    for (const d of cityLifeDoors(ON)) {
      for (const [what, p] of [['ring', d.ring], ['back', d.back]] as const) {
        expect(standable(world, p[0], p[1]), `${d.id} ${what} standable`).toBe(true);
        expect(reached(p[0], p[1]), `${d.id} ${what} reached`).toBe(true);
      }
      expect(Math.hypot(d.back[0] - d.ring[0], d.back[1] - d.ring[1]), d.id).toBeGreaterThan(CITY_RING_R + 0.5);
    }
  });

  it('no two walk-up rings overlap (8.5 m apart at least), and no way back stands in another ring', () => {
    const rings: Array<[string, number, number]> = [
      ...CITY_WALKUPS.map((w) => [w.id, w.x, w.z] as [string, number, number]),
      ...CITY_DOORS.map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...cityDarkArches(ON).map((a) => [a.id, a.ring[0], a.ring[1]] as [string, number, number]),
      ...cityServiceDoors(ON).map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...cityArtsDoors(ON).map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...citySportsDoors(ON).map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...cityLifeDoors(ON).map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...v1Spots().map((s) => [s.id, s.at[0], s.at[1]] as [string, number, number]),
    ];
    for (let i = 0; i < rings.length; i++) for (let j = i + 1; j < rings.length; j++) {
      expect(Math.hypot(rings[i][1] - rings[j][1], rings[i][2] - rings[j][2]), `${rings[i][0]} / ${rings[j][0]}`).toBeGreaterThanOrEqual(8.5);
    }
    for (const d of cityLifeDoors(ON)) for (const r of rings) if (r[0] !== d.id) expect(Math.hypot(d.back[0] - r[1], d.back[1] - r[2]), `${d.id} back / ${r[0]}`).toBeGreaterThan(CITY_RING_R + 0.5);
  });

  it('a place is a walk-up of the city; coming back you stand beside it, facing it', async () => {
    const { cityArrival, citySpots, cityRings } = await import('@/lib/babylon/modes/CityMode');
    const spots = citySpots(ON), rings = cityRings(ON);
    for (const d of cityLifeDoors(ON)) {
      expect(isCitySpot(d.id), d.id).toBe(true);
      expect(spots.find((s) => s.id === d.id)?.at, d.id).toEqual(d.ring);
      expect(rings.find((r) => r.id === d.id), `${d.id}: its ring is the life view's (one at a time)`).toBeUndefined();
      expect(arrivalFrom(`?spot=${d.id}`, null)).toEqual({ kind: 'spot', spot: d.id });
      const a = cityArrival(world, `?spot=${d.id}`)!;
      expect([a.pos.x, a.pos.z], d.id).toEqual([d.back[0], d.back[1]]);
      expect(a.look, d.id).toEqual(d.face);
    }
    expect(citySpots(C5).some((s) => LIFE_IDS.includes(s.id))).toBe(false);
    expect(lifeDoorById('sr.radio', C5)).toBeUndefined();
  });

  it('one life ring at most is shown, anywhere: your own from its way back, and only within its distance', () => {
    const ds = cityLifeDoors(ON);
    for (const d of ds) expect(lifeRingShown(ds, d.back[0], d.back[1]), d.id).toBe(d.id);
    for (const d of ds) expect(lifeRingShown(ds, d.ring[0], d.ring[1]), d.id).toBe(d.id);
    expect(lifeRingShown(ds, 608, -100)).toBeNull();
    expect(LIFE_RING_SHOW_M).toBeLessThanOrEqual(16);
  });
});

describe('the Radio Tower: drained until Chapter 2, only under the life switch, and it still opens', () => {
  it('drained draws the tower\'s arch boxes in the same places, darker; every other place never drained', () => {
    const lit = cityLifeDoors(ON), dark = cityLifeDoors({ ...ON, lifeDrained: true });
    for (const d of dark) expect(d.isDrained, d.id).toBe(d.id === 'sr.radio');
    for (const d of lit) expect(d.isDrained, d.id).toBe(false);
    const a = lifeDoorBoxes(lit), b = lifeDoorBoxes(dark);
    expect(b.map((x) => [x.id, x.minX, x.maxZ, x.h])).toEqual(a.map((x) => [x.id, x.minX, x.maxZ, x.h]));
    expect(b.find((x) => x.id.startsWith('life.sr.radio') && x.id.endsWith('opening'))!.wall).not.toBe(a.find((x) => x.id.startsWith('life.sr.radio') && x.id.endsWith('opening'))!.wall);
    expect(lifeDoorById('sr.radio', { ...ON, lifeDrained: true })!.drained).toMatch(/Chapter 2/);
    // the tower's light: drawn and dimmed, never removed
    const n0 = lifeNearOf(lit.find((d) => d.id === 'sr.radio')!), n1 = lifeNearOf(dark.find((d) => d.id === 'sr.radio')!);
    expect(n1.boxes.length).toBe(n0.boxes.length);
  });

  it('city-c7\'s one-load preview (?city.life=) drains or lights it like every story place; without it, off = on air', () => {
    expect(lifeDrainedNow('?city.life=0')).toBe(true);
    expect(lifeDrainedNow('?city.life=0.4')).toBe(true);
    expect(lifeDrainedNow('?city.life=1')).toBe(false);
    // CONTROL: no preview and world.lifeOn shipped 0 → on air (today)
    expect(lifeDrainedNow('')).toBe(false);
  });
});

describe('CARD-SAFE-1 and SPEC-THE-MIC on the walls', () => {
  it('a voice shows only when its card is SIGNED; none is signed today, so the booths stand empty (honest)', () => {
    expect(signedVoices().length).toBe(CAST.filter((c) => c.card?.status === 'signed').length);
    const pendingSlugs = CAST.flatMap((c) => (c.card && c.card.status !== 'signed' ? [c.card.slug] : []));
    expect(pendingSlugs.length).toBeGreaterThan(0);   // CONTROL: there are pending cards to hold back
    // even when the server hands back a card for a pending voice, the wall does not show it
    const cards: CityLifeCards = { legends: {}, fame: [], named: Object.fromEntries(pendingSlugs.map((s) => [s, card(s)])) };
    expect(shownVoices(cards)).toEqual([]);
    const signedCast: CastMember[] = CAST.map((c) => (c.card ? { ...c, card: { ...c.card, status: 'signed' as const } } : c));
    expect(shownVoices(cards, signedCast).length).toBe(pendingSlugs.length);
    expect(namedSlugs(signedCast, [])).toEqual(expect.arrayContaining(pendingSlugs.filter(isCardSlug)));
    // no take is ever played by the city: no audio is loaded by this lane's code
    const code = ['cityLifeView.ts', 'cityLifePlaces.ts', 'cityLifeLinks.ts'].map((f) => readFileSync(`lib/adventure/city/${f}`, 'utf8')).join('\n').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
    expect(code).not.toMatch(/\.(mp3|ogg|wav|m4a)\b|Sound\(|playTake|loadTake/);
  });

  it('the portals: none is approved yet, so they stand dark; a portal lights only with a token, a title and its maker\'s cleared card', () => {
    expect(CITY_PORTALS).toEqual([]);
    expect(litPortals(NO_LIFE_CARDS)).toEqual([]);
    const p = { token: 'abcDEF12345', title: 'Rim Run', maker: 'maker-one' };
    expect(litPortals(NO_LIFE_CARDS, [p])).toEqual([]);   // maker not cleared: no portal
    expect(litPortals({ ...NO_LIFE_CARDS, named: { 'maker-one': card('maker-one') } }, [p]).map((q) => q.token)).toEqual([p.token]);
    expect(litPortals({ ...NO_LIFE_CARDS, named: { 'maker-one': card('maker-one') } }, [{ ...p, token: 'bad token!' }])).toEqual([]);
    expect(litPortals({ ...NO_LIFE_CARDS, named: { 'maker-one': card('maker-one') } }, Array(9).fill(p)).length).toBe(PORTAL_FRAMES);
    expect(portalHref(p.token)).toBe('/play/shared/abcDEF12345');
    expect(cardHref('maker-one')).toBe('/card/maker-one');
  });

  it('the answer is read field by field: a malformed card is dropped, a broken answer is the empty walls', () => {
    expect(readLifeAnswer(null)).toEqual(NO_LIFE_CARDS);
    expect(readLifeAnswer('x')).toEqual(NO_LIFE_CARDS);
    const r = readLifeAnswer({
      legends: { dunk: card('good-king'), onevone: { slug: 'Bad Slug', displayName: 'x' }, notamode: card('nope') },
      fame: [card('plate-a'), { slug: 'p', displayName: '' }, ...Array(9).fill(card('plate-b'))],
      named: { 'voice-a': card('voice-a'), 'voice-b': card('voice-c') },
    });
    expect(Object.keys(r.legends)).toEqual(['dunk']);
    expect(r.fame.length).toBe(FAME_PLATES);
    expect(Object.keys(r.named)).toEqual(['voice-a']);   // a card under another slug's name is dropped
    // only display fields survive (no owner id, no email, nothing else)
    const raw = { ...card('extra-key'), ownerId: 'u1', email: 'x@y.z', dobYear: 1990 };
    expect(Object.keys(readLifeAnswer({ fame: [raw] }).fame[0]).sort()).toEqual(['accent', 'displayName', 'mode', 'prq', 'slug', 'topScore']);
    expect(readLifeAnswer({ fame: [{ ...card('bad-accent'), accent: 'red;background:url(x)' }] }).fame[0].accent).toBe('#00E5FF');
  });

  it('the paint: a frame per card, the rest dark; the Legends Wall\'s four courts in order', () => {
    const p = lifePaintOf({ legends: { threepoint: card('arc-king', '#123456') }, fame: [card('a1', '#AAAAAA')], named: {} });
    expect(p.legends.length).toBe(LEGEND_COURTS.length);
    expect(p.legends[LEGEND_COURTS.findIndex((c) => c.mode === 'threepoint')]).toBe('#123456');
    expect(p.fame.length).toBe(FAME_PLATES); expect(p.fame[0]).toBe('#AAAAAA'); expect(p.fame[1]).toBeNull();
    expect(p.voices.every((v) => v === null)).toBe(true);
    expect(p.portals.every((v) => v === null)).toBe(true);
  });
});

describe('the posters and the trophy case', () => {
  it('the poster is this week\'s Signature Challenge and its top score, never a name off the leaderboard', () => {
    const lines = readPoster({ signatures: [
      { mode: 'dunkContest', modeLabel: 'Dunk Contest', modifier: { name: 'Low Rim', blurb: 'x' }, targetScore: 84, leaderboard: [{ rank: 1, name: 'Some Kid', score: 97 }] },
      { mode: 'threePoint', modeLabel: 'Three-Point', modifier: { name: 'Moving Racks' }, targetScore: 61, leaderboard: [] },
      { broken: true },
    ] });
    expect(lines).toEqual([
      { mode: 'dunkContest', label: 'Dunk Contest', twist: 'Low Rim', target: 84, top: 97 },
      { mode: 'threePoint', label: 'Three-Point', twist: 'Moving Racks', target: 61, top: null },
    ]);
    expect(JSON.stringify(lines)).not.toMatch(/Some Kid/);
    expect(readPoster(null)).toEqual([]);
  });

  it('the trophy case reads the end screen\'s records: the hoops games you have a best in', () => {
    expect(trophyLines({ modes: {} })).toEqual([]);
    expect(trophyLines({ modes: { dunkContest: { best: 88.4, runs: 3 }, hoops1v1: { best: 0, runs: 0 }, snowboard: { best: 9, runs: 1 } } }))
      .toEqual([{ key: 'dunkContest', label: 'Flight Night', best: 88, runs: 3 }]);
  });
});

describe('the people: day routines, capped on a phone, never on a court or in a ring', () => {
  it('four day parts by the clock; ?daypart= previews one', () => {
    expect(DAY_PARTS).toEqual(['morning', 'midday', 'evening', 'night']);
    expect([4, 5, 10, 11, 15, 16, 20, 21, 23].map(dayPartAt)).toEqual(['night', 'morning', 'morning', 'midday', 'midday', 'evening', 'evening', 'night', 'night']);
    const noon = new Date(2026, 11, 16, 12, 0);
    expect(dayPartOf('', noon)).toBe('midday');
    expect(dayPartOf('?daypart=night', noon)).toBe('night');
    expect(dayPartOf('?daypart=nonsense', noon)).toBe('midday');
  });

  it('every named person is somewhere (or away) in every part; the court rivals are at the courts at some part of the day', () => {
    for (const n of NPC_SCHEDULES) for (const p of DAY_PARTS) expect(n.where[p], `${n.id} ${p}`).toBeTruthy();
    const atCourts = NPC_SCHEDULES.filter((n) => DAY_PARTS.some((p) => String(n.where[p]).startsWith('courts.') || String(n.where[p]).startsWith('blossom.')));
    expect(atCourts.length).toBeGreaterThan(0);
    for (const p of DAY_PARTS) expect(whoIsHere('com.courts', p).every((l) => !/undefined|null/.test(l)), p).toBe(true);
    expect(DAY_PARTS.some((p) => whoIsHere('com.courts', p).length > 0)).toBe(true);
    // the pickup line only where a pickup run is drawn (never on a phone)
    for (const p of DAY_PARTS) {
      expect(whoIsHere('com.courts', p, true).some((l) => /pickup/i.test(l)), p).toBe(false);
      expect(whoIsHere('com.courts', p, false).some((l) => /pickup/i.test(l)), p).toBe(pickupOn(p, false));
    }
  });

  it('a phone: at most PHONE_PER_STAND a stand, one body, within PHONE_NEAR_M, never the pickup run; off with phonePeople 0', () => {
    for (const st of LIFE_STANDS) for (const p of DAY_PARTS) {
      expect(standCount(st.id, p, true), `${st.id} ${p}`).toBeLessThanOrEqual(PHONE_PER_STAND);
      expect(standCount(st.id, p, false), `${st.id} ${p}`).toBeLessThanOrEqual(st.max);
      expect(standCount(st.id, p, true)).toBeLessThanOrEqual(standCount(st.id, p, false));
    }
    for (const p of DAY_PARTS) expect(pickupOn(p, true)).toBe(false);
    expect(DAY_PARTS.some((p) => pickupOn(p, false))).toBe(true);
    for (const p of DAY_PARTS) {
      expect(standsNear(COMMONS_COURTS.cx, 30, p, true, false)).toEqual([]);
      for (const w of standsNear(COMMONS_COURTS.cx, 30, p, true, true)) {
        const cx = (w.stand.a[0] + w.stand.b[0]) / 2, cz = (w.stand.a[2] + w.stand.b[2]) / 2;
        expect(Math.hypot(cx - COMMONS_COURTS.cx, cz - 30)).toBeLessThanOrEqual(PHONE_NEAR_M);
        expect(standSeats(w.stand, w.n, true).every((s) => s.body === 0)).toBe(true);
      }
    }
    // a phone at the busiest spot (the courts, the evening) draws few people in all
    const busiest = Math.max(...DAY_PARTS.map((p) => standsNear(COMMONS_COURTS.cx, 30, p, true, true).reduce((a, w) => a + w.n, 0)));
    expect(busiest).toBeLessThanOrEqual(PHONE_MAX_PEOPLE);
    // anywhere, at any hour (the square's two stands and the courts' two: the nearest whole stands up to the cap)
    for (let x = 200; x <= 680; x += 6) for (let z = -40; z <= 120; z += 6) for (const p of DAY_PARTS) {
      expect(standsNear(x, z, p, true, true).reduce((a, w) => a + w.n, 0)).toBeLessThanOrEqual(PHONE_MAX_PEOPLE);
    }
    // a stand drawn already is kept past the reach (no mount-and-drop at the edge); CONTROL: not kept, it is dropped there
    const bl = LIFE_STANDS.find((s) => s.id === 'courts.bleacher')!, bz = bl.a[2] + PHONE_NEAR_M + 10;
    const part = DAY_PARTS.find((p) => standCount('courts.bleacher', p, true) > 0)!;
    expect(standsNear(COMMONS_COURTS.cx, bz, part, true, true, new Set(['courts.bleacher'])).some((w) => w.stand.id === 'courts.bleacher')).toBe(true);
    expect(standsNear(COMMONS_COURTS.cx, bz, part, true, true).some((w) => w.stand.id === 'courts.bleacher')).toBe(false);
  });

  it('a phone draws its stands as ONE crowd (one block: each block clones its body texture); a desktop one crowd per stand', () => {
    let seen = 0;
    for (let x = 200; x <= 680; x += 6) for (let z = -40; z <= 120; z += 6) for (const p of DAY_PARTS) {
      const want = standsNear(x, z, p, true, true);
      const g = crowdGroups(want, true);
      expect(g.length).toBe(want.length ? 1 : 0);
      if (!g.length) continue;
      expect(g[0].n).toBe(want.reduce((a, w) => a + w.n, 0));
      expect(g[0].n).toBeLessThanOrEqual(PHONE_MAX_PEOPLE);
      if (want.length > 1) seen++;
    }
    expect(seen, 'CONTROL: some phone spot has more than one stand near (so the merge is exercised)').toBeGreaterThan(0);
    // CONTROL: a desktop keeps one crowd per stand (the pickup cheer finds the bleacher's crowd by its stand id)
    const part = DAY_PARTS.find((p) => standsNear(COMMONS_COURTS.cx, 30, p, false, true).length > 1)!;
    const want = standsNear(COMMONS_COURTS.cx, 30, part, false, true);
    expect(crowdGroups(want, false).map((g) => g.key)).toEqual(want.map((w) => w.stand.id));
    expect(PHONE_CROWD_STAND.startsWith('city_life_')).toBe(true);
  });

  it('nobody stands on a playing court, in a ring or on a way back; the pickup run stays on court A\'s east half', () => {
    const courts = [
      { cx: COMMONS_COURTS.cx, cz: COMMONS_COURTS.zA }, { cx: COMMONS_COURTS.cx, cz: COMMONS_COURTS.zB }, { cx: BLOSSOM_COURT.cx, cz: BLOSSOM_COURT.cz },
    ];
    const rings = [...CITY_DOORS.map((d) => d.ring), ...CITY_DOORS.map((d) => d.back), ...cityLifeDoors(ON).map((d) => d.ring)];
    for (const st of LIFE_STANDS) for (const s of standSeats(st, st.max, false)) {
      for (const c of courts) {
        const onCourt = Math.abs(s.pos[0] - c.cx) < COURT_HALF_L && Math.abs(s.pos[2] - c.cz) < COURT_HALF_W;
        expect(onCourt, `${st.id} on a court`).toBe(false);
      }
      for (const r of rings) expect(Math.hypot(s.pos[0] - r[0], s.pos[2] - r[1]), `${st.id} in a ring`).toBeGreaterThan(CITY_RING_R);
    }
    expect(PICKUP_COURT.x).toBeGreaterThan(COMMONS_COURTS.cx);
    expect(PICKUP_COURT.x).toBeLessThan(COMMONS_COURTS.cx + COURT_HALF_L);
    expect(PICKUP_COURT.z).toBe(COMMONS_COURTS.zA);
  });

  it('the people use only the shipped crowd and the shipped NPC hooper: no new art, no new file loaded', () => {
    const code = readFileSync('lib/adventure/city/cityLifeView.ts', 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
    expect(code).toMatch(/mountCrowd\(/);
    expect(code).toMatch(/CharacterPipeline\.spawnNpc\(scene, DUNK_CONFIG\.heroUrl/);
    expect(code).not.toMatch(/\.glb|\.gltf|\.png|\.jpg|\.ktx|SceneLoader|ImportMesh|new Texture\(/);
  });
});
