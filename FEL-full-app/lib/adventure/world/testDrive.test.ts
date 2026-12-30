// lane/world-integrate: THE TEST DRIVE, headless. One host, one player, one unbroken run: a city street, your home and out again, over to the Coast,
// ice, stone and a lamp, a fight in the ring, and back to the city. Measured the whole way: the cost of each step, memory, and errors. The real page's
// drive (pictures, frames, textures) is scripts/probes/world-integrate/drive.mjs.
import { describe, expect, it } from 'vitest';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave, type MoveInput } from '@/lib/babylon/adventure/contracts';
import { MONSTERS } from '@/lib/babylon/adventure/combat/monsters/defs';
import { ChangeCaster } from '@/lib/adventure/change/cast';
import { StoneFoes } from '@/lib/adventure/change/story/foes';
import { walledBy } from '@/lib/adventure/change/wayRound';
import { RING, Sparring } from '@/lib/adventure/coast/sparring';
import { coastPlace } from '@/lib/adventure/coast/zoneChange';
import { coastField, lentLoadout } from '@/lib/adventure/coast/zoneChangeOn';
import { dropGroundChange, terrainY } from '@/lib/adventure/coast/zoneLayout';
import { buildCoastWorld } from '@/lib/adventure/coast/zoneWorld';
import { wrapCityWorld } from '@/lib/adventure/city/cityWorld';
import { withRoomWorld } from '@/lib/adventure/city/interior/cityRooms';
import { buildHubWorld, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { CITY_PLOT, withHomeWorld } from '@/lib/homes/plot';
import { homeTemplate } from '@/lib/homes/templates';
import { Hands } from './hands';
import { twoGrounds } from './twoGrounds';

describe('the test drive', () => {
  it('city, home, Coast, magic, a fight and home again: one host, never rebuilt, no error, no step over budget, no memory left behind', () => {
    const venice = buildHubWorld(); venice.pieces.push(...hubSolids(v1Spots(), true));
    const doc = homeTemplate('courtyard').make(), city = withHomeWorld(withRoomWorld(wrapCityWorld(venice))), grounds = twoGrounds(city.source);
    city.home.set(CITY_PLOT.homePieces(doc), CITY_PLOT.homeFloor(doc, 0), CITY_PLOT.sightPieces(doc));
    const door = CITY_PLOT.homeDoorSpot(doc), start = door.back, own = { known: ['bolt.wind'], equipped: ['bolt.wind', null, null, null] as (string | null)[] };
    const errors: string[] = [], host = new AdventureHost({ world: grounds.source, save: emptyAdventureSave(0), playerSpawn: { pos: { x: start[0], y: 0, z: start[1] }, yaw: 0 }, seed: 4, solidAir: true, loadout: own, onError: (e: unknown) => errors.push(String(e)) } as ConstructorParameters<typeof AdventureHost>[0]);
    const me = host.player, field = coastField(true), bare = buildCoastWorld({ clear: (a, b) => field.clear(a, b) }), hands = new Hands(host.loadout);
    const coast = { ...bare.source, walled: (a: Parameters<typeof walledBy>[1], b: Parameters<typeof walledBy>[2]) => walledBy(field, a, b) };
    let at: 'city' | 'coast' = 'city';
    const caster = new ChangeCaster({ field, place: coastPlace(), mine: () => at === 'coast', actorOf: (id) => host.world.actors.get(id), bolts: host.magic.bolts, bus: host.bus, shapeOf: (id) => host.magic.spells.get(id)?.shape }), foes = new StoneFoes(host, field, terrainY);
    const spar = new Sparring({ now: () => host.tSec, me: () => ({ x: me.pos.x, z: me.pos.z, grounded: me.grounded, hp: me.stats.hp.cur }), spawn: (id, x, z) => { host.spawnMonster(MONSTERS.swarm, id, { x, y: host.world.groundY(x, z) ?? 0, z }); }, hpOf: (id) => host.world.actors.get(id)?.stats.hp.cur ?? null, despawn: (id) => host.despawn(id), stand: () => host.bus.emit('revive', { actorId: me.id, byId: me.id, hpRatio: 1 }), say: () => {} });
    host.onTick(() => { field.step(host.tSec); if (at === 'coast') { caster.step(me); spar.step(1 / 60); foes.step(1 / 60); } });
    const pad = { to: null as [number, number] | null, slot: -1, hit: false };
    host.setInputSource(me.id, (i: MoveInput) => { i.move.x = 0; i.move.y = 0; i.camYaw = 0; if (pad.to) { const dx = pad.to[0] - me.pos.x, dz = pad.to[1] - me.pos.z, d = Math.hypot(dx, dz); if (d > 0.3) { i.move.x = dx / d; i.move.y = dz / d; } } i.magic = pad.slot >= 0; i.magicSlot = pad.slot >= 0 ? pad.slot : null; pad.slot = -1; i.attackLight = pad.hit; pad.hit = false; });
    const cost: number[] = [], legs: Record<string, { sec: number; worstMs: number; p95Ms: number }> = {}; let lastPos = { ...me.pos }, jumps = 0;
    const run = (leg: string, sec: number, each?: () => boolean | void): boolean => {
      const from = cost.length; let done = false;
      for (let k = 0; k < sec * 60 && !done; k++) { const t = performance.now(); host.tick(); cost.push(performance.now() - t); if (Math.hypot(me.pos.x - lastPos.x, me.pos.z - lastPos.z) > 2) jumps++; lastPos = { ...me.pos }; done = !!each?.(); }
      const c = cost.slice(from).sort((a, b) => a - b); legs[leg] = { sec: +(c.length / 60).toFixed(1), worstMs: +c[c.length - 1].toFixed(2), p95Ms: +c[Math.floor(c.length * 0.95)].toFixed(3) }; return done;
    };
    const near = (p: readonly [number, number], r = 0.6) => () => Math.hypot(me.pos.x - p[0], me.pos.z - p[1]) < r;
    const go = (leg: string, p: readonly [number, number], sec = 20, r = 0.6): void => { pad.to = [p[0], p[1]]; expect(run(leg, sec, near(p, r)), `${leg}: at ${me.pos.x.toFixed(1)}, ${me.pos.z.toFixed(1)}`).toBe(true); };
    const cross = (to: 'city' | 'coast', p: { x: number; y: number; z: number }): void => { at = to; grounds.use(to === 'coast' ? coast : null); host.world.bounds = (to === 'coast' ? coast.bounds : city.source.bounds) ?? null; me.pos.x = p.x; me.pos.z = p.z; me.pos.y = p.y; host.movement.reset(me.id); lastPos = { ...me.pos }; if (to === 'coast') hands.lend(lentLoadout()); else hands.back(); };
    const heap = () => { (globalThis as { gc?: () => void }).gc?.(); return process.memoryUsage().heapUsed / 1048576; };
    const h0 = heap(), hp0 = me.stats.hp.max, tidy = (): void => { me.stats.energy.cur = me.stats.energy.max; };

    go('city: up the path', door.ring); go('home: in at the door', door.step, 20, 0.35); const inside: [number, number] = [2 * door.face[0] - door.step[0], 2 * door.face[1] - door.step[1]]; go('home: inside', inside, 12, 0.35);
    expect(CITY_PLOT.protects(me.pos.x, me.pos.z)).toBe(true); expect(host.world.groundY(me.pos.x, me.pos.z)).not.toBeNull();
    go('home: back to the door', door.face, 20, 0.35); go('home: out again', door.step, 20, 0.35); go('city: down the path', door.ring); go('city: the street', door.back);
    me.stats.hp.cur = hp0 * 0.8; const hurt = me.stats.hp.cur;   // carried over the sea
    cross('coast', { x: 60, y: bare.source.groundY(60, 24)!, z: 24 }); run('Coast: the dock', 0.3);
    expect(me.stats.hp.cur).toBeGreaterThanOrEqual(hurt - 0.01); expect(host.loadout.equipped[0]).toBe('bolt.ice');
    go('Coast: ashore', [92, 26]); go('Coast: up the beach', [96, 44]); pad.to = null; run('Coast: stop', 0.6);
    pad.slot = 1; tidy(); run('Coast: stone', 1.4); expect(field.list.some((s) => ['wall', 'ramp', 'pillar'].includes(s.k)), 'stone').toBe(true);
    pad.slot = 3; tidy(); run('Coast: light', 1.6); expect(field.list.some((s) => s.k === 'bloom'), 'flowers').toBe(true);
    run('Coast: the stone goes back', 20); expect(field.list.some((s) => s.k === 'wall')).toBe(false);
    go('Coast: past the houses', [111, 44], 25, 1.2); go('Coast: into the street', [111, 25], 25, 1.2); go('Coast: along it', [150, 22], 25, 1.5); go('Coast: the ring', [RING.x, RING.z], 25, 0.6); expect(run('Coast: they rise', 4, () => spar.begun > 0)).toBe(true);
    expect(run('the fight', 90, () => {
      const f = [...host.world.actors.values()].filter((a) => a.id.startsWith('spar.') && a.stats.hp.cur > 0).sort((a, b) => Math.hypot(a.pos.x - me.pos.x, a.pos.z - me.pos.z) - Math.hypot(b.pos.x - me.pos.x, b.pos.z - me.pos.z))[0];
      if (f) { const d = Math.hypot(f.pos.x - me.pos.x, f.pos.z - me.pos.z); pad.to = d > 1.5 ? [f.pos.x, f.pos.z] : null; if (host.world.actors.size && Math.round(host.tSec * 60) % 14 === 0 && d < 2.4) pad.hit = true; } else pad.to = null;
      return spar.won > 0;
    }), `won; begun ${spar.begun}`).toBe(true);
    expect([...host.world.actors.keys()].some((id) => id.startsWith('spar.')), 'no foe left').toBe(false);
    cross('city', { x: door.back[0], y: 0, z: door.back[1] }); go('city again: up your path', door.ring);
    expect(host.loadout).toEqual({ known: ['bolt.wind'], equipped: ['bolt.wind', null, null, null] }); expect(field.stoneOver(0, 0, 0)).toBe(false);
    const all = [...cost].sort((a, b) => a - b), p95 = all[Math.floor(all.length * 0.95)], grew = heap() - h0;
    console.info(`[test drive] ${(cost.length / 60).toFixed(0)} s played, ${cost.length} steps: median ${all[all.length >> 1].toFixed(3)} ms, 95 in 100 under ${p95.toFixed(3)} ms, worst ${all[all.length - 1].toFixed(1)} ms; memory ${grew >= 0 ? '+' : ''}${grew.toFixed(1)} MB; errors ${errors.length + host.errors.length}; jumps ${jumps}\n${Object.entries(legs).map(([k, v]) => `  ${k}: ${v.sec} s, worst ${v.worstMs} ms`).join('\n')}`);
    expect(errors).toEqual([]); expect(host.errors).toEqual([]); expect(jumps, 'never moved but by walking').toBe(0); expect(p95, 'a sixtieth is 16.7 ms').toBeLessThan(8); expect(grew).toBeLessThan(60);
    dropGroundChange(field); caster.dispose(); host.dispose();
  }, 60_000);
});
