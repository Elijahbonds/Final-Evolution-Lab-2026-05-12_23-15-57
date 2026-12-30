// lane/city-c2 (2026-12-15): Lanternside's phase C2 — the hoops doors, the Garden Gate, the dark arches, the ways back and the party
// seat (docs/WORLD-LOCATIONS-SPEC.md §6 phase 2; owner card 2026-12-08). The spec's place list and the typed data in step; every door
// where its card says, on its own route; every switch's 0 = the C1 shell; every ring stood on and walked to.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CITY_PLACES } from './cityPlaces';
import {
  CITY_DOORS, DOORS_ALL, DOORS_OFF, GARDEN, BLOSSOM_COURT, COURT_HALF_L, COURT_HALF_W, cityDoorById, doorAtCell, doorDrained, doorsOnList, type DoorsOn,
} from './cityDoors';
import { doorsDrained } from './cityLife';
import { C1_BUILT, CITY_FIXTURES, cityDarkArches, darkArchById, unbuiltPlaces } from './cityArches';
import { cityPieces, pieceContent } from './cityBlocks';
import { CITY_STOPS, CITY_WALKUPS, GATE_ARCHES, cityDistrictAt, districtOfCell } from './cityLayout';
import { standable, wrapCityWorld, type CityWorld } from './cityWorld';
import { farGeometry } from './cityView';
import { arrivalFrom, cityCoastHref, cityDoorHref, cityHrefFor, cityReturnHref, cityStoryHref, isCitySpot } from './cityReturn';
import { CITY_ACTIVITY_PREFIX, CITY_PARTY_PLACES, cityActivity, cityBackFor, partyCityReturn } from './cityLinks';
import { CITY_EDGES, CITY_EDGES_HIGHPINE } from './cityUi';   // lane/city-c6
import { CITY_LIFE_NPCS } from './cityUi';   // lane/city-c8
import { CITY_CARDS, CITY_NEXUS, CITY_PROMOS, CITY_DARK_ARCHES, CITY_DOORS_HOOPS, CITY_DOORS_STORY, CITY_PARTY_SEAT, CITY_PLAY_CHIP, CITY_RETURN_EXITS, cityDoorsOn } from './cityUi';
import { buildHubWorld, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { hubHome } from '@/lib/adventure/venice/layout';
import { PARTY_MODE_FOR_SPOT, partyVeniceReturn, veniceActivity } from '@/lib/adventure/venice/hubReturn';
import { storyExitFor } from '@/lib/adventure/venice/storyDoor';
import { veniceReturnHref } from '@/lib/adventure/coast/door';

const JSON_PLACES = JSON.parse(readFileSync('docs/world-locations.json', 'utf8')) as Array<{ id: string; name: string; district: string; kind: string; phase: number; opens: string[]; unlock: string }>;
const worldWith = (o: DoorsOn): CityWorld => { const v = buildHubWorld(); v.pieces.push(...hubSolids(v1Spots(), true)); return wrapCityWorld(v, o); };

/** Every 2 m cell reached on foot from Venice's court gate (the C1 walk, over the city with C2's switches). */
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

describe('the place list in step with the spec (§5.1: typed data, held to docs/world-locations.json)', () => {
  it('every place of the city\'s districts, with its name, district, kind and phase, and nothing else', () => {
    const city = new Set(['crossroads', 'stormside', 'commons', 'soundcheck', 'market', 'dawnline', 'floodlight', 'cedar', 'harbor', 'skyfield', 'highpine']);
    const want = JSON_PLACES.filter((p) => city.has(p.district)).map(({ id, name, district, kind, phase }) => ({ id, name, district, kind, phase }));
    expect(CITY_PLACES).toEqual(want);
    expect(CITY_PLACES.length).toBe(93);
  });

  it('the doors are the spec\'s phase-2 places, opening exactly what their cards list (the Gate Ring is C1\'s Stonerise gate)', () => {
    const phase2 = JSON_PLACES.filter((p) => p.phase === 2).map((p) => p.id).sort();
    expect([...CITY_DOORS.map((d) => d.id), 'xr.gates'].sort()).toEqual(phase2);
    for (const d of CITY_DOORS) {
      const card = JSON_PLACES.find((p) => p.id === d.id)!;
      expect(d.opens.map((o) => o.href), d.id).toEqual(card.opens);
      expect(d.district, d.id).toBe(card.district);
      expect(districtOfCell(d.cell[0], d.cell[1])?.id, d.id).toBe(d.district);
      expect(cityDistrictAt(d.ring[0], d.ring[1])?.id, `${d.id}'s ring in its district`).toBe(d.district);
    }
  });

  it('hoops first (owner pick 6): every hoops court, gym and the arena door is family hoops; the Garden Gate is the story\'s', () => {
    expect(CITY_DOORS.filter((d) => d.family === 'hoops').map((d) => d.id)).toEqual(['com.courts', 'com.blossom', 'fh.lanterngym', 'fh.physics']);
    expect(CITY_DOORS.filter((d) => d.family === 'story').map((d) => d.id)).toEqual(['sts.gardengate']);
  });

  it('a drained door still opens its game (owner pick 3): the Lantern Gym waits on Chapter 2 and opens every game on its card', () => {
    const gym = cityDoorById('fh.lanterngym')!;
    expect(`story:${gym.unlock}`).toBe(JSON_PLACES.find((p) => p.id === gym.id)!.unlock);
    expect(gym.drained).toMatch(/Chapter 2/);
    expect(gym.opens.length).toBe(4);
    expect(cityDoorById('fh.physics')!.needs).toBe('arena');   // the arena's own switch, not the city's
    // only a door that waits on a flag is ever drained, and none of the city's doors is a core place (owner 2026-12-15)
    expect(CITY_DOORS.filter((d) => d.unlock).map((d) => d.id)).toEqual(['fh.lanterngym']);
  });

  it('drained only through env-restore\'s life level: world.lifeOn on, a story started, Chapter 2 not done', () => {
    const started = { chapterId: 'ch01', beatId: null, flags: {} };
    expect(doorsDrained(false, started)).toBe(false);   // world.lifeOn 0 (shipped): today's look, every door alive
    expect(doorsDrained(true, null)).toBe(false);       // a story never started reads as today's look (lifeFromFlags)
    expect(doorsDrained(true, started)).toBe(true);
    expect(doorsDrained(true, { ...started, flags: { 'chapter.ch02.done': true } })).toBe(false);
    const gym = cityDoorById('fh.lanterngym')!;
    expect(doorDrained(gym, DOORS_ALL)).toBe(false);
    expect(doorDrained(gym, { ...DOORS_ALL, drained: true })).toBe(true);
    expect(doorDrained(cityDoorById('com.courts'), { ...DOORS_ALL, drained: true })).toBe(false);
    const boards = (o: DoorsOn) => cityPieces(o).find((p) => p.k === 11 && p.r === 3)!.buildings.filter((b) => /lanterngym\.board/.test(b.id)).length;
    expect([boards(DOORS_ALL), boards({ ...DOORS_ALL, drained: true })]).toEqual([0, 4]);
  });
});

describe('every switch\'s 0 is the C1 shell', () => {
  it('the switches ship on, the chip too (measured inside the city\'s phone row); the live reader gives the shipped mix', () => {
    expect([CITY_DOORS_HOOPS, CITY_DOORS_STORY, CITY_DARK_ARCHES, CITY_RETURN_EXITS, CITY_PARTY_SEAT, CITY_PLAY_CHIP]).toEqual([1, 1, 1, 1, 1, 1]);
    // drained false: the life level is read where the city runs (cityLife.ts). lane/city-c3: the reader also carries city.services
    // (shipped 1; its own tests are cityServices.test.ts) — C2's four switches are asserted exactly as before
    // lane/city-c4b: the reader carries the house's three switches too, at their shipped values (cityHouse.test.ts holds them)
    // lane/city-c6: and the edges' switches, at their shipped values (cityEdges.test.ts holds them)
    // lane/city-flip: the shipped switches EXACTLY — the arts, the sports and Highpine's edges ship 1 now (the Nexus stays 0) (measured inside the
    // city phone row with every switch on; FEEL-PANEL.md "city-flip"), so the reader carries arts, sports and edgesHighpine too
    expect([CITY_CARDS, CITY_NEXUS, CITY_PROMOS, CITY_EDGES, CITY_EDGES_HIGHPINE, CITY_LIFE_NPCS]).toEqual([1, 1, 1, 1, 1, 1]);   // lane/city-c8: and the life   // lane/city-finish: the Nexus ships 1 (FEEL-PANEL.md "city-finish")
    expect(cityDoorsOn()).toEqual({ ...DOORS_ALL, services: true, cards: true, nexus: true, promos: true, arts: true, sports: true, edges: true, edgesHighpine: true, life: true, stormside: true, home: true });   // lane/city-finish: Stormside ships 1 (the owner's card c-storm); lane/world-on: your home too (the owner, 2026-12-29); the street of templates waits at 0 (2026-12-30, a phone's cost)
  });

  it('with every switch off there is no door, no arch, and the far mesh is C1\'s', () => {
    expect(doorsOnList(DOORS_OFF)).toEqual([]);
    expect(cityDarkArches(DOORS_OFF)).toEqual([]);
    for (const p of cityPieces(DOORS_OFF)) expect(p.buildings.some((b) => /^(com\.|fh\.|sts\.|dark\.)/.test(b.id)), `${p.k},${p.r}`).toBe(false);
    expect(farGeometry(DOORS_OFF).idx.length).toBeLessThan(farGeometry(DOORS_ALL).idx.length);
  });

  it('a door touches only its own piece: every other piece is the same with the doors on or off', () => {
    const off = cityPieces(DOORS_OFF), on = cityPieces(DOORS_ALL);
    let doorPieces = 0;
    off.forEach((p, i) => {
      if (doorAtCell(p.k, p.r, DOORS_ALL)) { doorPieces++; expect(on[i], `${p.k},${p.r} holds its door`).not.toEqual(p); return; }
      expect(on[i], `${p.k},${p.r}`).toEqual(p);
    });
    expect(doorPieces).toBe(CITY_DOORS.length);
    expect(pieceContent(7, 7)).toEqual(off.find((p) => p.k === 7 && p.r === 7));   // the default argument is C1's
  });
});

describe('standing, walking and coming back', () => {
  const world = worldWith(DOORS_ALL);
  const reached = walkFrom(world);

  it('every door\'s ring and its way back are open ground, reached on foot from Venice\'s court gate', () => {
    for (const d of CITY_DOORS) for (const [what, p] of [['ring', d.ring], ['back', d.back]] as const) {
      expect(standable(world, p[0], p[1]), `${d.id} ${what} standable`).toBe(true);
      expect(reached(p[0], p[1]), `${d.id} ${what} reached`).toBe(true);
    }
    for (const s of CITY_STOPS) expect(reached(s.at[0], s.at[1]), `${s.id} still reached with the doors`).toBe(true);
    for (const w of CITY_WALKUPS) expect(reached(w.x, w.z), `${w.id} still reached`).toBe(true);
  });

  it('the doors stand: the hoops\' poles, the gym, the arena hall, the hedges and the gate are solid; the courts are open', () => {
    expect(standable(world, 576, -228)).toBe(false);   // inside the Lantern Gym
    expect(standable(world, 704, -229)).toBe(false);   // inside the arena hall
    expect(standable(world, GARDEN.minX + 0.6, GARDEN.gateZ)).toBe(false);   // the gate is shut: the garden is the Sanctuary's page
    expect(standable(world, GARDEN.tree[0], GARDEN.tree[1] + 12)).toBe(true);   // the lawn inside (a lot walled by the hedge)
    expect(reached(GARDEN.tree[0], GARDEN.tree[1] + 12)).toBe(false);           // …and nobody walks into it
    expect(standable(world, 320, 21.5)).toBe(true);   // centre court
    expect(standable(world, 320 - COURT_HALF_L - 1, 21.5)).toBe(false);   // a hoop's pole
    expect(world.source.groundY(320 - COURT_HALF_L - 1, 21.5)).toBeGreaterThan(3);
  });

  it('Blossom Park: the cherries are pink and none stands on the court', () => {
    const p = cityPieces(DOORS_ALL).find((q) => q.k === 6 && q.r === 8)!;
    const canopies = p.buildings.filter((b) => /\.canopy\./.test(b.id));
    expect(canopies.length).toBeGreaterThan(0);
    for (const c of canopies) expect(c.roof).toBe('#F4B6CF');
    const B = BLOSSOM_COURT;
    for (const t of p.props.filter((q) => q.kind === 'tree')) expect(Math.abs(t.x - B.cx) > COURT_HALF_L + 2 || Math.abs(t.z - B.cz) > COURT_HALF_W + 2, `trunk at ${t.x.toFixed(1)},${t.z.toFixed(1)}`).toBe(true);
  });

  it('every place not built yet has exactly one dark arch, in its district, its ring stood on and walked to', () => {
    const places = unbuiltPlaces(DOORS_ALL);
    expect(places.length).toBe(78);
    for (const p of places) expect(C1_BUILT.has(p.id) || CITY_FIXTURES.has(p.id)).toBe(false);
    const arches = cityDarkArches(DOORS_ALL).filter((a) => a.kind === 'place');
    expect(arches.map((a) => a.id).sort()).toEqual(places.map((p) => `dark.${p.id}`).sort());
    for (const a of arches) {
      expect(cityDistrictAt(a.x, a.z)?.id, a.id).toBe(a.district);
      expect(standable(world, a.ring[0], a.ring[1]), `${a.id} ring standable`).toBe(true);
      expect(reached(a.ring[0], a.ring[1]), `${a.id} ring reached`).toBe(true);
    }
    // the two dark arches of the gate ring (C1's) say what they wait for
    const gates = cityDarkArches(DOORS_ALL).filter((a) => a.kind === 'gate');
    expect(gates.map((g) => g.id)).toEqual(GATE_ARCHES.filter((g) => !g.lit).map((g) => g.id));
    for (const g of gates) expect(reached(g.ring[0], g.ring[1]), g.id).toBe(true);
    expect(darkArchById('dark.ev.hall', DOORS_ALL)?.name).toBe('Evolution Hall [PLACEHOLDER]');
  });

  it('no two walk-up rings overlap (each is 4 m; 8.5 m apart at least), Venice\'s courts included', () => {
    const rings: Array<[string, number, number]> = [
      ...CITY_WALKUPS.map((w) => [w.id, w.x, w.z] as [string, number, number]),
      ...CITY_DOORS.map((d) => [d.id, d.ring[0], d.ring[1]] as [string, number, number]),
      ...cityDarkArches(DOORS_ALL).map((a) => [a.id, a.ring[0], a.ring[1]] as [string, number, number]),
      ...v1Spots().map((s) => [s.id, s.at[0], s.at[1]] as [string, number, number]),
    ];
    for (let i = 0; i < rings.length; i++) for (let j = i + 1; j < rings.length; j++) {
      expect(Math.hypot(rings[i][1] - rings[j][1], rings[i][2] - rings[j][2]), `${rings[i][0]} / ${rings[j][0]}`).toBeGreaterThanOrEqual(8.5);
    }
  });

  it('a door opens its own page told it came from the city (its query kept); the end screen comes back beside it', () => {
    const blossom = cityDoorById('com.blossom')!;
    expect(cityDoorHref(blossom, blossom.opens[0].href)).toBe('/play/onevone?location=blossom&from=city&spot=com.blossom');
    for (const d of CITY_DOORS) for (const o of d.opens) {
      const href = cityDoorHref(d, o.href), [path, q] = href.split('?');
      expect(isCitySpot(d.id), d.id).toBe(true);
      expect(cityReturnHref(path, `?${q}`, 0), href).toBe(cityHrefFor(d.id));
    }
    expect(arrivalFrom('?spot=com.courts', null)).toEqual({ kind: 'spot', spot: 'com.courts' });
    expect(isCitySpot('dark.ev.hall')).toBe(false);   // a dark arch opens nothing, so nothing comes back to it
  });

  it('back from a door you stand beside it, facing it', async () => {
    const { cityArrival } = await import('@/lib/babylon/modes/CityMode');
    for (const d of CITY_DOORS) {
      const a = cityArrival(world, `?spot=${d.id}`)!;
      expect([a.pos.x, a.pos.z], d.id).toEqual([d.back[0], d.back[1]]);
      expect(a.look, d.id).toEqual(d.face);
    }
  });
});

describe('the ways back (city.returnExits)', () => {
  it('the story\'s two gates in the city come back to the city beside the gate; Venice\'s and Play\'s ways are unchanged', () => {
    expect(cityStoryHref('xr.gate.stonerise')).toBe('/play/adventure?from=city&spot=xr.gate.stonerise');
    expect(storyExitFor('?from=city&spot=xr.gate.stonerise')).toEqual({ href: '/play/city?spot=xr.gate.stonerise', label: 'Back to the city', venice: false });
    expect(storyExitFor('?from=city&spot=story.gate')).toMatchObject({ href: '/play/city?spot=story.gate' });
    expect(storyExitFor('?from=city&spot=<script>')).toMatchObject({ href: '/play/city?spot=xr.gate.stonerise' });
    expect(storyExitFor('?from=venice')).toEqual({ href: '/play/venice?spot=story.gate', label: 'Back to Venice', venice: true });
    expect(storyExitFor('')).toEqual({ href: '/play', label: 'Back to Play', venice: false });
  });

  it('the boat taken in the city comes back to the city at Venice\'s pier; from Venice, to Venice', () => {
    expect(cityCoastHref()).toBe('/play/coast?from=city&spot=pier.end');
    expect(veniceReturnHref('?from=city&spot=pier.end')).toBe('/play/city?spot=pier.end');
    expect(veniceReturnHref('?from=venice&spot=pier.end')).toBe('/play/venice?spot=pier.end');
    expect(veniceReturnHref('')).toBe('/play/venice?spot=pier.end');
  });

  it('a page with its own corner link (the Sanctuary) goes back to the city only when the city opened it', () => {
    expect(cityBackFor('?from=city&spot=sts.gardengate')).toEqual({ href: '/play/city?spot=sts.gardengate', label: 'City' });
    for (const q of ['', '?from=venice&spot=sts.gardengate', '?from=city', '?from=city&spot=../../x', null]) expect(cityBackFor(q), String(q)).toBeNull();
    const loader = readFileSync('app/play/sanctuary/loader.tsx', 'utf8');
    expect(loader).toMatch(/<Link href="\/play" data-testid="sanctuary-back"/);   // the first paint's way out is still Play
    expect(loader).toContain('cityBackFor(window.location.search)');
  });

  it('cityLinks is lean: no import (the party bar on every page and the Sanctuary\'s first paint read it)', () => {
    expect(readFileSync('lib/adventure/city/cityLinks.ts', 'utf8')).not.toMatch(/^import /m);
  });
});

describe('the party seat (owner pick 5: your party only walks your city)', () => {
  it('the host\'s line names the court in under netd\'s 40 characters; each member\'s countdown reads it back', () => {
    for (const [spot, p] of Object.entries(CITY_PARTY_PLACES)) {
      const line = cityActivity(spot)!;
      expect(line.length, line).toBeLessThanOrEqual(40);
      expect(line.startsWith(CITY_ACTIVITY_PREFIX)).toBe(true);
      expect(partyCityReturn([{ host: false, activity: null }, { host: true, activity: line }]), spot).toBe(spot);
      expect(isCitySpot(spot), spot).toBe(true);
      if (PARTY_MODE_FOR_SPOT[spot]) expect(p.mode, spot).toBe(PARTY_MODE_FOR_SPOT[spot]);   // Venice's seats seat the same game
    }
    expect(cityActivity('com.blossom')).toBeNull();   // no party seat there
    // only the HOST's line counts, and Venice's and the city's lines never read as each other
    expect(partyCityReturn([{ host: false, activity: cityActivity('com.courts') }, { host: true, activity: 'Picking a game' }])).toBeNull();
    expect(partyCityReturn([{ host: true, activity: veniceActivity('court.run') }])).toBeNull();
    expect(partyVeniceReturn([{ host: true, activity: cityActivity('court.run') }])).toBeNull();
    expect(partyCityReturn([{ host: true, activity: `${CITY_ACTIVITY_PREFIX}Somewhere Else` }])).toBeNull();
  });

  it('the city\'s card offers the party seat only to the party\'s host with a friend connected; the countdown adds the city\'s way back', () => {
    const stage = readFileSync('app/play/city/stage.tsx', 'utf8');
    expect(stage).toMatch(/const canPartyStart = !!spot && !!partyMode && isHost\(party\) && crowd >= 2;/);
    expect(stage).toMatch(/c\.setActivity\(cityActivity\(spot\.id\)\);\s*c\.startTogether\(partyMode\);/);
    const start = readFileSync('components/party/social/party-start.tsx', 'utf8');
    expect((start.match(/partyCityReturn\(/g) ?? []).length).toBe(2);   // the seat's countdown and the bench's Watch
  });
});

describe('the City chip on Play (owner pick 4)', () => {
  it('is behind city.playChip, beside the other places, opening /play/city with its own words', () => {
    const page = readFileSync('app/play/page.tsx', 'utf8');
    expect(page).toMatch(/\{cityPlayChipOn\(\) && <Chip href=\{CITY_ROUTE\} prefetch=\{false\} testId="play-city-entry"/);
    expect(JSON.parse(readFileSync('messages/en/play.json', 'utf8')).city).toBe('Lanternside');
  });

  it('is the only way in from a menu: no other page or component names the city\'s route', () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = `${d}/${e.name}`; if (e.isDirectory()) walk(p); else if (/\.tsx?$/.test(e.name) && !e.name.includes('.test.')) files.push(p); } };
    for (const root of ['app', 'components']) walk(root);
    const users = files.filter((f) => !f.startsWith('app/play/city/') && /\bCITY_ROUTE\b|cityHrefFor|cityAtHref/.test(readFileSync(f, 'utf8')));
    expect(users).toEqual(['app/play/page.tsx']);
  });
});
