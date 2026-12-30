// lane/homes-cities: your plot in the city: off, the city is exactly today's; on, the lot is yours, solid, reachable and inside the far mesh's cap.
import { describe, expect, it } from 'vitest';
import { cityPieces } from '@/lib/adventure/city/cityBlocks';
import { DOORS_ALL, DOORS_OFF, doorsKey, GARDEN, type DoorsOn } from '@/lib/adventure/city/cityDoors';
import { cityDarkArches } from '@/lib/adventure/city/cityArches';
import { farGeometry } from '@/lib/adventure/city/cityView';
import { standable, wrapCityWorld } from '@/lib/adventure/city/cityWorld';
import { cityDoorsOn } from '@/lib/adventure/city/cityUi';
import { CITY_SPOT_IDS } from '@/lib/adventure/city/cityReturn';
import { pieceRect } from '@/lib/adventure/city/cityLayout';
import { withRoomWorld } from '@/lib/adventure/city/interior/cityRooms';
import { buildHubWorld } from '@/lib/adventure/venice/hubWorld';
import { HOMES_ACCOUNT, HOMES_BUILD, HOMES_ON, homesBuildOn, homesOn } from './knobs';
import { DRESS_DISTRICTS } from './dressLooks';
import { HOME_CELL, HOME_CLEARED, HOME_SPOT } from './plotCell';
import { edgePoint, frontDoor } from './doc';
import { PLOT, PLOT_RECT, buildProtected, homeDoorSpot, homePieces, toPlot, toWorld, withHomeWorld } from './plot';
import { HOME_TEMPLATES, starterHome } from './templates';
import { HOME_ID } from './uses';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

const ALL: DoorsOn = { ...DOORS_ALL, services: true, cards: true, nexus: true, promos: true, arts: true, sports: true, edges: true, edgesHighpine: true, stormside: true, life: true };

describe('the switches', () => {
  it('the home and its tool ship on (the owner\'s yes, 2026-12-29), the account copy off; at 0 the city asks for nothing of it', () => {
    expect([HOMES_ON, HOMES_BUILD, HOMES_ACCOUNT]).toEqual([1, 1, 0]);
    expect(homesOn()).toBe(true); expect(homesBuildOn()).toBe(true); expect(cityDoorsOn().home).toBe(true);
    setFeelUser(true); setFeelSession(null); setFeelOverride('homes.on', 0); try { expect(homesOn()).toBe(false); expect(homesBuildOn()).toBe(false); expect('home' in cityDoorsOn()).toBe(false); } finally { resetFeelForTests(); }
    expect(doorsKey({ ...ALL, home: false })).toBe(doorsKey(ALL));
  });
});
describe('homes.on 1', () => {
  const on: DoorsOn = { ...ALL, home: true };
  it('only your lot changes: two blocks go, grass comes, every other piece is as before but for the colours of the blocks round it and the old tree in the garden (lane/world-on); Your Place is no dark arch and no other arch moves', () => {
    const a = cityPieces(ALL), b = cityPieces(on);
    const bare = (p: (typeof a)[number]) => ({ ...p, buildings: p.buildings.filter((q) => !/^sts\.garden\.(canopy|trunk)\./.test(q.id)).map((q) => ({ ...q, wall: '', roof: '' })) });
    a.forEach((p, i) => { if (p.k === HOME_CELL[0] && p.r === HOME_CELL[1]) return; if (DRESS_DISTRICTS.has(p.district)) expect(bare(b[i]), `${p.k},${p.r}`).toEqual(bare(p)); else expect(b[i], `${p.k},${p.r}`).toEqual(p); });
    const [was, now] = [a, b].map((q) => q.find((p) => p.k === HOME_CELL[0] && p.r === HOME_CELL[1])!);
    expect(was.buildings.filter((x) => !now.buildings.some((y) => y.id === x.id)).map((x) => x.id).sort()).toEqual([...HOME_CLEARED].sort());
    expect(now.buildings.length).toBe(2); expect(now.ground.length).toBe(was.ground.length + 1);
    for (const x of now.buildings) expect(x.maxX).toBeLessThan(PLOT_RECT.minX);
    for (const p of now.props) expect(buildProtected(p.x, p.z), `a lamp or a tree at ${p.x}, ${p.z}`).toBe(false);
    const before = cityDarkArches(ALL), after = cityDarkArches(on);
    expect(before.some((x) => x.id === `dark.${HOME_SPOT}`)).toBe(true);
    expect(after).toEqual(before.filter((x) => x.id !== `dark.${HOME_SPOT}`));
  });
  it('the far mesh only loses triangles', () => { expect(farGeometry(on).idx.length).toBeLessThan(farGeometry(ALL).idx.length); expect(farGeometry(DOORS_OFF).idx.length).toBeGreaterThan(0); });
  it('it stands inside its lot, its gate opposite the partner\'s garden, across the street', () => {
    const lot = pieceRect(...HOME_CELL);
    expect(PLOT_RECT.minX).toBeGreaterThan(lot.minX + 5); expect(PLOT_RECT.maxX).toBe(lot.maxX - 5); expect(PLOT_RECT.minZ).toBeGreaterThan(lot.minZ + 5); expect(PLOT_RECT.maxZ).toBeLessThan(lot.maxZ - 5);
    expect(PLOT.z).toBe(GARDEN.gateZ);
    const [x, z] = toWorld(0, PLOT.d / 2); expect(x).toBe(347); expect(z).toBe(288);
    for (const [a, b] of [[3, 7], [-11, 2.5]]) { const [p, q] = toPlot(...toWorld(a, b)); expect(p).toBeCloseTo(a); expect(q).toBeCloseTo(b); }
  });
  it('you walk in by your door and nowhere else, and never through the fence; a change is solid at once; a room still takes over', () => {
    for (const t of HOME_TEMPLATES) {
      const home = withHomeWorld(wrapCityWorld(buildHubWorld(), on)), w = withRoomWorld(home), d = t.make(), s = homeDoorSpot(d);
      const door = frontDoor(d)!, wall = toWorld(...edgePoint(d, door.c, door.t)), side: [number, number] = [wall[0], wall[1] + 1.02];   // the plot stands a quarter turn round: along the wall is z
      expect(standable(w, side[0], side[1])).toBe(true);
      home.home.set(homePieces(d));
      expect(standable(w, side[0], side[1]), t.id).toBe(false); for (const p of [s.step, s.face]) expect(standable(w, p[0], p[1]), `${t.id}: the doorway`).toBe(true);
      for (const p of [s.ring, s.back]) expect(standable(w, p[0], p[1]), t.id).toBe(true);
      expect(w.source.clear({ x: s.back[0], y: 1, z: s.back[1] }, { x: s.back[0] - 5.5, y: 1, z: s.back[1] })).toBe(true);   // you see in by the open door
      expect(w.source.clear({ x: s.back[0], y: 1, z: s.back[1] + 1.05 }, { x: s.back[0] - 5.5, y: 1, z: s.back[1] + 1.05 })).toBe(false);
      expect(home.source.groundY(700, 0)).toBe(0);
      w.rooms.set([]); expect(w.source.groundY(s.back[0], s.back[1])).toBeNull(); w.rooms.set(null);
      home.home.set(null); expect(standable(w, side[0], side[1])).toBe(true);
    }
  });
  it('every solid of a home says whose it is, and the way back is known', () => {
    for (const p of homePieces(starterHome())) { expect(p.id.startsWith('home.')).toBe(true); expect(buildProtected((p.minX + p.maxX) / 2, (p.minZ + p.maxZ) / 2, 0.2)).toBe(true); }
    expect(HOME_ID).toBe(HOME_SPOT); expect(CITY_SPOT_IDS).toContain(HOME_SPOT);
  });
});
