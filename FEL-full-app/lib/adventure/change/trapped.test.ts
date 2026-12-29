// lane/world-change, before world.change goes on: a restless player who casts, slams, jumps and turns at random all over the Coast is never
// left where they cannot walk away, and no creature, person, game or quest thing is ever dug under, walled in or stood on.
import { describe, expect, it } from 'vitest';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave, type MoveInput } from '@/lib/babylon/adventure/contracts';
import { buildCoastWorld, WaterEdge } from '@/lib/adventure/coast/zoneWorld';
import { coastKeepOuts, coastPlace } from '@/lib/adventure/coast/zoneChange';
import { coastThings, propId } from '@/lib/adventure/coast/zoneBreaks';
import { CreatureHerd } from '@/lib/adventure/coast/zoneCreatures';
import { DECKS, DOCK_Z, dropGroundChange, setGroundChange, surfaceY, terrainY, walkable, type GroundChange } from '@/lib/adventure/coast/zoneLayout';
import { GreyLand } from '@/lib/adventure/coast/zoneGrey';
import { ALL_SPOTS, TOWNSFOLK } from '@/lib/adventure/coast/zoneTown';
import { Breaks } from './breaks';
import { ChangeField, familyOf, inStone } from './state';
import { ChangeCaster } from './cast';

/** The grey hollows are there for a third of the players (world.restore). */
const SP = ['bolt.ice', 'bolt.earth', 'bolt.fire', 'bolt.light'];
/** Where each player starts: the beach, the dock's end, the town, each creature's own ground, Palm Key by the ring, the shallows. */
const STARTS: [number, number][] = [[90, 50], [DECKS[0].minX + 1, DOCK_Z], [104, 24], [80, 13], [106, -6], [-34, -36], [-122, 72], [-47, -29], [76, 40], [60, -36], [91, 118], [-262, 148]];

function play(seed: number, sec: number) {
  let s = seed * 7919 + 1; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const [x, z] = STARTS[seed % STARTS.length], field = new ChangeField(coastKeepOuts(true)), b = new Breaks(coastThings()), herd = new CreatureHerd(undefined, seed % 2 === 0);
  const solid: GroundChange = { land: (a, c, y) => field.land(a, c, y), over: (a, c, y) => Math.max(field.over(a, c, y), b.topAt(a, c) ?? -Infinity), raisedAt: (a, c, p) => field.raisedAt(a, c, p) || b.topAt(a, c, p) !== null };
  setGroundChange(solid);
  const grey = seed % 3 === 0 ? new GreyLand(0) : null; if (grey) b.asleep = (t) => t.kind === 'bush' && grey.at(t.x, t.z) > 0.5;
  const spawn = { pos: { x, y: surfaceY(x, z), z }, yaw: 0 };
  const host = new AdventureHost({ world: buildCoastWorld({ spawn, clear: (p, q) => field.clear(p, q) }).source, save: emptyAdventureSave(0), playerSpawn: spawn, loadout: { known: SP, equipped: SP } });
  const caster = new ChangeCaster({ field, place: coastPlace({ gone: (p) => !b.whole(propId(p)), stops: (a, y, c) => b.stops(a, y, c), animals: () => herd.states, ...(grey ? { grey: (a: number, c: number) => grey.at(a, c) } : {}) }), mine: () => true, actorOf: (id) => host.world.actors.get(id), bolts: host.magic.bolts, bus: host.bus, shapeOf: (id) => host.magic.spells.get(id)?.shape, onEvent: (e) => { if (e.src === 'light') grey?.touch(e.x, e.z, host.tSec); }, strike: (e, a, c, f) => b.hit(e, a, c, f, host.tSec).length > 0 });
  const edge = new WaterEdge(spawn.pos), me = host.player, pad = { y: 0, yaw: 0, wild: true, hop: 0, ice: false };
  host.setInputSource(host.playerId, (i: MoveInput) => {
    if (pad.wild) { if (rnd() < 0.02) pad.yaw = rnd() * 6.28; if (rnd() < 0.02) pad.y = rnd() < 0.25 ? 0 : rnd(); }
    i.move.x = 0; i.move.y = pad.y; i.camYaw = pad.yaw; i.jumpHeld = true;
    i.jump = pad.wild ? rnd() < 0.01 : ++pad.hop % 45 === 0;
    const cast = pad.ice || (pad.wild && rnd() < 0.04); i.magic = cast; i.magicSlot = pad.ice ? 0 : cast ? Math.floor(rnd() * 4) : null; pad.ice = false; i.attackHeavy = pad.wild && rnd() < 0.008;
    caster.press(i, me); me.stats.energy.cur = me.stats.energy.max;   // never short of energy: as much change as the rules allow
  });
  host.onTick(() => { field.step(host.tSec, [me.pos]); b.step(host.tSec); grey?.step(host.tSec); caster.step(me); });
  const bad: string[] = [], homes = herd.states.map((c) => ({ x: c.x, z: c.z }));
  const tick = () => { host.tick(); edge.hold(me); herd.step(1 / 60, { x: me.pos.x, z: me.pos.z, speed: Math.hypot(me.vel.x, me.vel.z) }); };
  /** Can they walk 4 m from here, some way, with a hop allowed, in two and a half seconds? The world is as it is: nothing is mended first.
   *  On a stone they raised in the deep sea, with one ice spell each way: what anyone standing there has, and nothing else. */
  const free = (): boolean => {
    pad.wild = false;
    for (let h = 0; h < 16; h++) {
      if (h >= 8) { if (terrainY(me.pos.x, me.pos.z) > -0.85) break; pad.y = 0; pad.ice = true; for (let k = 0; k < 90; k++) tick(); }
      const ax = me.pos.x, az = me.pos.z; pad.yaw = pad.yaw + Math.PI / 4; pad.y = 0.8;
      for (let k = 0; k < 150; k++) { tick(); if (Math.hypot(me.pos.x - ax, me.pos.z - az) > 4) { pad.wild = true; return true; } }
    }
    pad.wild = true; return false;
  };
  let changes = 0, was = -1;
  for (let k = 0; k < sec * 60; k++) {
    tick();
    if (field.rev !== was) { was = field.rev; changes++; }
    if (k % 30 === 0) {
      for (const c of herd.states) {
        if (field.list.some((q) => familyOf(q.k) === 'stone' && inStone(q, c.x, c.z))) bad.push(`${c.id} in stone`);
        if (Math.abs(c.y - surfaceY(c.x, c.z)) > 0.75) bad.push(`${c.id} off the ground by ${(c.y - surfaceY(c.x, c.z)).toFixed(2)}`);
      }
      for (const t of TOWNSFOLK) if (Math.abs(surfaceY(t.at[0], t.at[1]) - field.land(t.at[0], t.at[1], surfaceY(t.at[0], t.at[1]))) > 1e-9 || field.raisedAt(t.at[0], t.at[1])) bad.push(`${t.id} touched`);
      for (const t of ALL_SPOTS) if (t.kind !== 'venice' && field.list.some((q) => (familyOf(q.k) === 'stone' || q.k === 'crater') && Math.hypot(q.x - t.at[0], q.z - t.at[1]) < q.r + 0.5)) bad.push(`${t.id} blocked`);
      // (a jump rises through a wall's face for a moment and lands on top: the movement's own rule, today, everywhere)
      if (!Number.isFinite(me.pos.y) || (me.grounded && me.pos.y < surfaceY(me.pos.x, me.pos.z) - 0.6)) bad.push(`under the ground at ${me.pos.x.toFixed(1)},${me.pos.z.toFixed(1)}`);
    }
    if (k % 600 === 599 && !free()) bad.push(`shut in at ${me.pos.x.toFixed(1)},${me.pos.y.toFixed(2)},${me.pos.z.toFixed(1)} state ${me.state} walkable ${walkable(me.pos.x, me.pos.z)} ${JSON.stringify(field.list.filter((q) => Math.hypot(q.x - me.pos.x, q.z - me.pos.z) < 8).map((q) => [q.k, +q.x.toFixed(1), +q.z.toFixed(1), +q.y.toFixed(2)]))}`);
  }
  const moved = homes.some((h, i) => Math.hypot(h.x - herd.states[i].x, h.z - herd.states[i].z) > 0.5);
  dropGroundChange(solid); host.dispose();
  return { bad: [...new Set(bad)], changes, moved };
}

describe('nobody is trapped and nothing alive is touched', () => {
  it('sixty restless players, forty seconds each', () => {
    let changes = 0; const bad: string[] = [];
    for (let seed = 0; seed < 60; seed++) { const r = play(seed, 40); changes += r.changes; bad.push(...r.bad.map((q) => `player ${seed}: ${q}`)); }
    expect(bad).toEqual([]);
    expect(changes).toBeGreaterThan(800);   // they really did change the place
  }, 60000);
});
