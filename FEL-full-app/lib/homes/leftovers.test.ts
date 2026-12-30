// lane/homes-cities: coming down on the street's roofs, light in the windows (homes.night), somebody at the desk of the older rooms (homes.doorsFolk); both switches ship 0
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cityPieces } from '../adventure/city/cityBlocks';
import { artsRoomDoors } from '../adventure/city/cityArts';
import { sportsRoomDoors } from '../adventure/city/citySports';
import { houseRoomDoors } from '../adventure/city/cityHouseRooms';
import { edgesRoomDoors } from '../adventure/city/cityEdges';
import { DOORS_ALL, type DoorsOn } from '../adventure/city/cityDoors';
import { wrapCityWorld } from '../adventure/city/cityWorld';
import { buildHubWorld } from '../adventure/venice/hubWorld';
import { hollowOf, hollowSolids, inHollow, roomPoint, type Hollow } from './hollow';
import { keeperAt, keeperSeats } from './hollowFolk';
import { streetDoor, streetRoofs, withStreetWorld } from './cityStreetView';
import { STREET } from './cityStreet';
import { HOMES_DOORS_FOLK, HOMES_NIGHT, homesNight } from './knobs';
import { Layer, buildHome } from './build';
import { dressBuilding, plainBlock } from './blockDress';
import { starterHome } from './templates';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { readKit } from './kitFile';

const ON = { ...DOORS_ALL, services: true, cards: true, nexus: true, promos: true, arts: true, sports: true, edges: true, edgesHighpine: true, stormside: true, life: true, home: true, street: true } as DoorsOn;
describe('the switches', () => { it('ship at 1 (the owner\'s yes, 2026-12-29), and at 0 every hour is daylight', () => { expect([HOMES_NIGHT, HOMES_DOORS_FOLK]).toEqual([1, 1]); const hours = () => ['morning', 'midday', 'evening', 'night'].map(homesNight); expect(hours()).toEqual([0, 0, 0.6, 1]);
  setFeelUser(true); setFeelSession(null); setFeelOverride('homes.night', 0); try { expect(hours()).toEqual([0, 0, 0, 0]); } finally { resetFeelForTests(); } }); });
describe('over the street', () => {
  const w = withStreetWorld(wrapCityWorld(buildHubWorld(), ON)), roof = streetRoofs();
  it('on foot its doors are doors; from the air it is roofs, and beside it the ground is the ground', () => {
    for (const b of STREET) { const d = streetDoor(b), g = () => w.source.groundY(d.face[0], d.face[1])!; w.street.over = false; expect(g(), b.id).toBeLessThan(0.45); w.street.over = true; expect(g(), b.id).toBeGreaterThanOrEqual(3); expect(g()).toBeCloseTo(roof(...d.face)!, 6); const [x, z] = d.back; expect(w.source.groundY(x, z)!).toBeLessThan(0.45); }
    w.street.over = false;
  });
});
describe('light in the windows', () => {
  it('changes the glow and nothing else that is drawn outside', () => {
    const b = fs.readFileSync('public/models/homes/kit-phone.glb'), kit = readKit(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer), day = buildHome(starterHome(), kit, { mode: 'yard' }), dark = buildHome(starterHome(), kit, { mode: 'yard', night: 1 });
    const block = cityPieces(ON).flatMap((p) => p.buildings).find(plainBlock)!, put = (night?: number) => { const s = new Layer(), g = new Layer(); dressBuilding(s, g, block, [], night); return { s, g }; }, a = put(), z = put(0), n = put(1); expect(z.g.col).toEqual(a.g.col); expect(n.s.col).toEqual(a.s.col); expect(n.g.pos).toEqual(a.g.pos); expect(n.g.col).not.toEqual(a.g.col); expect(put(1).g.col).toEqual(n.g.col);
    expect(dark.solid.col).toEqual(day.solid.col); expect(dark.glow.pos).toEqual(day.glow.pos); expect(dark.glow.col).not.toEqual(day.glow.col);
  });
});
describe('somebody at the desk', () => {
  const b = cityPieces(ON).flatMap((p) => p.buildings), all = [...artsRoomDoors(ON), ...sportsRoomDoors(ON), ...houseRoomDoors(ON), ...edgesRoomDoors(ON)].map((d) => hollowOf(d, b)).filter((h): h is Hollow => !!h);
  it('stands inside, clear of everything, across the counter from you and facing you; at night nobody does', () => {
    let n = 0; for (const h of all) {
      const k = keeperAt(h); expect(keeperSeats(h, 'night', true)).toEqual([]); expect(keeperSeats(h, 'midday', true).length).toBe(k ? 1 : 0); if (!k) continue; n++;
      expect(inHollow(h, k.x, k.z), h.id).toBe(true); for (const p of hollowSolids(h)) if (p.top > 0.45) expect(k.x > p.minX - 0.25 && k.x < p.maxX + 0.25 && k.z > p.minZ - 0.25 && k.z < p.maxZ + 0.25, `${h.id} in ${p.id}`).toBe(false);
      const [x, z] = roomPoint(h, h.spec.desk[0], h.spec.desk[1]), l = Math.hypot(x - k.x, z - k.z); expect(l, h.id).toBeGreaterThan(1); expect(l, h.id).toBeLessThan(4.5); expect(Math.sin(k.yaw) * (x - k.x) + Math.cos(k.yaw) * (z - k.z)).toBeCloseTo(l, 5);
    }
    expect(n).toBe(9); expect(all.length).toBeGreaterThanOrEqual(13);
  });
});
