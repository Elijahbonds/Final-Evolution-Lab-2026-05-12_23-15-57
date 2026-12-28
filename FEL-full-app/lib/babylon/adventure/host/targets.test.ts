// lane/open-fire: the training targets of world.showMoves (Venice, the city, the coast): on open ground, real hits, nothing earned.
import { afterAll, describe, expect, it, vi } from 'vitest';
import { buildHubWorld } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { boatRoute } from '@/lib/adventure/venice/coastDoor';
import { storyGateSpot, storyRoute } from '@/lib/adventure/venice/storyDoor';
import { v1Spots } from '@/lib/adventure/venice/hubWorld';
import { wrapCityWorld } from '@/lib/adventure/city/cityWorld';
import { DOORS_ALL } from '@/lib/adventure/city/cityDoors';
import { bikeRacks, RACK_RING_R } from '@/lib/adventure/city/cityVehicles';
import { stopById } from '@/lib/adventure/city/cityLayout';
import { buildCoastWorld } from '@/lib/adventure/coast/zoneWorld';
import { ALL_SPOTS } from '@/lib/adventure/coast/zoneTown';
import { walkable } from '@/lib/adventure/coast/zoneLayout';
import { citySpots } from '../../modes/CityMode';
import { emptyAdventureSave } from '../contracts';
import { sandboxPartner } from '../world/sandboxSetup';
import { AdventureHost } from './AdventureHost';
import { createInputMapper } from './inputMap';
import { headlessScene } from './fireKit';
import { LEAN, mountTargetsView } from './targetsView';
import { TARGET_BODY, TARGET_SPOTS, TrainingTargets, withTargets, type TargetPlace } from './targets';
import type { WorldSource } from './hostWorld';

vi.spyOn(console, 'info').mockImplementation(() => {});
afterAll(() => { vi.restoreAllMocks(); });

type Ring = { id: string; at: readonly [number, number]; radius: number };
interface PlaceUnder { source: WorldSource; from: { x: number; z: number }; rings: readonly Ring[]; ways: { x: number; z: number }[]; ok(x: number, z: number): boolean }
const venice = buildHubWorld(); venice.pieces.push(...hubSolids(v1Spots(), true));
const city = wrapCityWorld(buildHubWorld(), DOORS_ALL), stop = stopById('crossroads')!, coast = buildCoastWorld();
// the bike stand beside the stop is drawn (a lit board as tall as you) and is in no solids list: the first bag stood inside it
const flatAt = (x: number, z: number) => city.source.groundY(x, z) === 0;
const racks = bikeRacks(flatAt, citySpots(DOORS_ALL).map((s) => [s.at[0], s.at[1]] as const)).flatMap((r) => [{ id: r.id, at: r.ring, radius: RACK_RING_R }, { id: `${r.id}.board`, at: [r.x, r.z] as const, radius: 4 }]);
const home = { x: venice.spawn.pos.x, z: venice.spawn.pos.z };
const PLACE: Record<TargetPlace, PlaceUnder> = {
  venice: { source: venice.source, from: home, rings: [...v1Spots(), storyGateSpot()], ways: [home, ...boatRoute(home)], ok: (x, z) => venice.source.groundY(x, z) === 0 },
  city: { source: city.source, from: { x: stop.at[0], z: stop.at[1] }, rings: [...citySpots(DOORS_ALL), ...racks], ways: [], ok: (x, z) => city.source.groundY(x, z) === 0 },
  coast: { source: coast.source, from: { x: coast.spawn.pos.x, z: coast.spawn.pos.z }, rings: ALL_SPOTS, ways: [], ok: (x, z) => walkable(x, z) && (coast.source.groundY(x, z) ?? 9) < 3 },
};
const toWay = (p: { x: number; z: number }, a: { x: number; z: number }, b: { x: number; z: number }): number => {
  const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
};

describe.each(['venice', 'city', 'coast'] as const)('the targets in %s', (id) => {
  const p = PLACE[id], spots = TARGET_SPOTS[id];
  it('stand on open ground near where you arrive, out of every ring and off the walks', () => {
    for (const s of spots) {
      for (let a = 0; a < 8; a++) expect(p.ok(s.x + Math.cos(a) * 2, s.z + Math.sin(a) * 2), `${s.kind} ${s.x},${s.z}`).toBe(true);
      const d = Math.hypot(s.x - p.from.x, s.z - p.from.z);
      expect(d).toBeGreaterThan(5); expect(d).toBeLessThan(42);
      for (const r of p.rings) expect(Math.hypot(r.at[0] - s.x, r.at[1] - s.z), r.id).toBeGreaterThan(r.radius + 2);
      for (let i = 1; i < p.ways.length; i++) expect(toWay(s, p.ways[i - 1], p.ways[i])).toBeGreaterThan(2);
      for (const o of spots) if (o !== s) expect(Math.hypot(o.x - s.x, o.z - s.z)).toBeGreaterThan(2.5);
    }
  });

  it('is left alone by your partner', () => {
    const save = { ...emptyAdventureSave(0), partner: sandboxPartner('creature') }, at = spots[0], y = p.source.groundY(at.x, at.z) ?? 0;
    const host = new AdventureHost({ world: withTargets(p.source, spots), save, playerSpawn: { pos: { x: at.x, y, z: at.z + 2 }, yaw: Math.PI } });
    const targets = new TrainingTargets(host, spots, p.source.groundY);
    let hits = 0; host.bus.on('damage', (e) => { if (e.targetId.startsWith('target.')) hits++; });
    for (let i = 0; i < 240; i++) host.tick();
    expect(hits).toBe(0);
    targets.dispose(); host.dispose();
  });

  it('takes a real hit and leans, cannot be walked through, and nothing is earned', () => {
    const at = spots[0], y = p.source.groundY(at.x, at.z) ?? 0;
    const save = { ...emptyAdventureSave(0), partner: null };
    const host = new AdventureHost({ world: withTargets(p.source, spots), save, playerSpawn: { pos: { x: at.x, y, z: at.z + 1.4 }, yaw: Math.PI } });
    const mapper = createInputMapper(), scene = headlessScene();
    host.setInputSource(host.playerId, (out) => { mapper.fill(out, { camYaw: Math.PI, state: host.player.state }); });
    const targets = new TrainingTargets(host, spots, p.source.groundY), view = mountTargetsView(scene, host, targets);
    let hits = 0, xp = 0, ko = 0, deepest = 0;
    host.bus.on('damage', (e) => { if (e.targetId === 'target.0' && e.outcome === 'hit') hits++; });
    host.bus.on('xp', () => { xp++; }); host.bus.on('ko', () => { ko++; });
    const run = (n: number) => { for (let i = 0; i < n; i++) { host.tick(); view.sync(1 / 60); deepest = Math.max(deepest, view.lean(0)); } };
    run(10);
    for (let i = 0; i < 12; i++) { mapper.onInput({ t: 'button', btn: i % 3 === 2 ? 'Y' : 'X', pressed: true }); run(3); mapper.onInput({ t: 'button', btn: i % 3 === 2 ? 'Y' : 'X', pressed: false }); run(22); }
    expect(hits).toBeGreaterThan(5);
    expect(deepest).toBeGreaterThan(0.05); expect(deepest).toBeLessThanOrEqual(LEAN.max);
    expect([xp, ko, host.player.stats.special, host.player.fusion.meter]).toEqual([0, 0, 0, 0]);
    expect(targets.bodies[0].actor.stats.hp.cur).toBe(targets.bodies[0].actor.stats.hp.max);
    expect(host.player.stats.hp.cur).toBe(host.player.stats.hp.max);
    run(240); expect(view.lean(0)).toBe(0);
    mapper.onInput({ t: 'stick', side: 'L', x: 0, y: -1 }); run(90);   // straight at it
    expect(Math.abs(host.player.pos.z - at.z) >= TARGET_BODY.solid - 0.05 || Math.abs(host.player.pos.x - at.x) >= TARGET_BODY.solid - 0.05).toBe(true);
    expect(host.player.pos.y).toBeLessThan(y + 1);
    expect(scene.meshes.filter((m) => m.name.startsWith('training_')).length).toBe(spots.length);
    view.dispose(); targets.dispose(); host.dispose();
    expect(scene.meshes.length).toBe(0);
    scene.dispose();
  });
});
