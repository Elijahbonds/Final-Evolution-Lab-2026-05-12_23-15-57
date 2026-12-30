// lane/homes-cities (homes.coast, 1): a second home on the coast: level, clear of everything, facing the sea, kept beside the first; off, the Coast is as it was
import { afterEach, describe, expect, it } from 'vitest';
import { COAST_PLOT, COAST_STORE } from './coastPlot';
import { CITY_PLOT, homePieces, withHomeWorld } from './plot';
import { plotGround } from './coastHome';
import { HOMES_KEY, COAST_HOMES_KEY, loadHome, storeHome } from './save';
import { homeProblems } from './plan';
import { ON_ROOF, nextStorey, roofY } from './upstairs';
import { floorCells } from './doc';
import { HOMES_COAST } from './knobs';
import { layCoastPlot, terrainY, zoneProps, zonePieces, inZoneAt, mainlandShoreX } from '@/lib/adventure/coast/zoneLayout';
import { ALL_SPOTS, townSolids } from '@/lib/adventure/coast/zoneTown';
import { ZONE_CREATURES } from '@/lib/adventure/coast/zoneCreatures';
import { zoneFinds } from '@/lib/adventure/coast/zoneFinds';
import { dressingClear, richProps } from '@/lib/adventure/coast/zoneDressing';
import { coastKeepOuts } from '@/lib/adventure/coast/zoneChange';
import { buildCoastWorld } from '@/lib/adventure/coast/zoneWorld';

const { site: S, rect: R, protects } = COAST_PLOT;
afterEach(() => layCoastPlot(null));
describe('the plot on the coast', () => {
  it('ships on (the owner\'s yes, 2026-12-29), and off the zone has every palm it had', () => { expect(HOMES_COAST).toBe(1); const n = zoneProps().length; layCoastPlot(R); expect(zoneProps().length).toBeLessThan(n); layCoastPlot(null); expect(zoneProps().length).toBe(n); expect(coastKeepOuts().some((k) => k.id === 'home.plot')).toBe(false); });
  it('lies on dry, nearly level grass inside the zone, its floor over every bit of it and a step up at most', () => {
    let lo = 99; for (let x = R.minX; x <= R.maxX; x++) for (let z = R.minZ; z <= R.maxZ; z++) { expect(inZoneAt(x, z)).toBe(true); const y = terrainY(x, z); lo = Math.min(lo, y); expect(y).toBeLessThan(S.y); }
    expect(S.y - lo).toBeLessThan(0.45); expect(Math.min(...plotGround().solid.pos.filter((_, i) => i % 3 === 1)) + S.y).toBeLessThan(lo);
    expect(R.minX - mainlandShoreX(S.z)).toBeGreaterThan(25);
  });
  it('keeps clear of the town, the games, the creatures and the sea glass; with it there no palm stands on it and magic keeps off', () => {
    for (const s of townSolids()) expect(s.minX < R.maxX && s.maxX > R.minX && s.minZ < R.maxZ && s.maxZ > R.minZ, s.id).toBe(false);
    for (const s of ALL_SPOTS) expect(protects(s.at[0], s.at[1], s.radius), s.id).toBe(false); for (const c of ZONE_CREATURES) expect(protects(c.home[0], c.home[1], c.wanderR), c.id).toBe(false); for (const f of zoneFinds()) expect(protects(f.x, f.z)).toBe(false);
    layCoastPlot(R); for (const p of zoneProps()) expect(protects(p.x, p.z, 1)).toBe(false); expect(dressingClear(S.x, S.z)).toBe(false); expect(coastKeepOuts().find((k) => k.id === 'home.plot')).toMatchObject({ ...R, why: 'home' }); expect(richProps().length).toBeGreaterThan(0); expect(zonePieces().length).toBeGreaterThan(0);
  });
  it('looks at the sea, and you walk up from the sand, in at the door and out again', () => {
    const d = COAST_STORE.first(), door = COAST_PLOT.homeDoorSpot(d); expect(homeProblems(d)).toEqual([]); expect(door.ring[0]).toBeLessThan(door.face[0]);   // -x is the sea
    const bare = buildCoastWorld({}), w = withHomeWorld({ source: bare.source }, COAST_PLOT), cells = floorCells(d); let storey = 0; const load = () => { const q = COAST_PLOT.storeyPieces(d, storey); w.home.set(q.feet, COAST_PLOT.homeFloor(d, storey), q.sight); }; load();
    const go = (from: readonly [number, number], to: readonly [number, number]): boolean => { let [x, z] = from, y = w.source.groundY(x, z)!; for (let n = 0; n < 4000; n++) { const l = Math.hypot(to[0] - x, to[1] - z); if (l < 0.06) return true; x += ((to[0] - x) / l) * 0.05; z += ((to[1] - z) / l) * 0.05; const g = w.source.groundY(x, z)!; if (g - y > 0.45) return false; y = g; } return false; };
    const gate = d.parts.find((p) => p.p === 'gate')!, out = COAST_PLOT.toWorld((gate.c[0] - 7.5) * 2, 17), way = COAST_PLOT.toWorld((gate.c[0] - 7.5) * 2, 10); expect(go(out, way)).toBe(true); expect(go(way, door.back)).toBe(true); expect(go(door.back, door.face)).toBe(true); expect(w.source.groundY(...door.face)).toBeCloseTo(S.y, 5);
    expect(go(COAST_PLOT.toWorld(-15, 17), COAST_PLOT.toWorld(-15, 10))).toBe(false);   // its fence holds
    const [rx, rz] = COAST_PLOT.toPlot(...door.face); storey = nextStorey(d, cells, nextStorey(d, cells, 0, 0, 9, 13.9), rx, 9, rz); expect(storey).toBe(ON_ROOF); load(); expect(w.source.groundY(...door.face)).toBeCloseTo(S.y + roofY(d, rx, rz)!, 5);
    expect(w.source.edge).toBeTypeOf('function'); w.home.set(null); expect(w.source.groundY(S.x, S.z)).toBe(bare.source.groundY(S.x, S.z));
  });
  it('is kept apart from the first home, on this device', () => {
    const m = new Map<string, string>(), s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
    const a = loadHome(s), b = loadHome(s, COAST_STORE.key, COAST_STORE.first); expect(b.home.template).toBe('courtyard'); expect(a.home.template).toBe('cottage'); expect(COAST_HOMES_KEY).not.toBe(HOMES_KEY);
    storeHome({ ...b, rev: 3 }, s, COAST_STORE.key); expect(m.has(HOMES_KEY)).toBe(false); expect(loadHome(s, COAST_STORE.key).rev).toBe(3); expect(loadHome(s).rev).toBe(0);
    m.set(COAST_HOMES_KEY, '{broken'); loadHome(s, COAST_STORE.key); expect(m.get(`${COAST_HOMES_KEY}.aside`)).toBe('{broken'); expect([...m.keys()].includes('fel.homes.v1.aside')).toBe(false);
  });
  it('the first home stands exactly where it stood', () => { expect(CITY_PLOT.site.y).toBe(0); const d = loadHome(null).home, [p] = homePieces(d); expect(p.id.startsWith('home.')).toBe(true); expect(CITY_PLOT.homeFloor(d, 0)(333, 288)).toBeNull(); });
});
