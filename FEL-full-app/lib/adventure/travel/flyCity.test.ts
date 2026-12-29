// lane/travel: your own flight on the real city, by a restless thumb: no wall stops you dead. (The one-motion switch is on since 2026-12-28.)
import { describe, expect, it } from 'vitest';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import { mulberry32 } from '@/lib/babylon/adventure/movement/math';
import { buildHubWorld, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { wrapCityWorld } from '@/lib/adventure/city/cityWorld';
import { CITY_STOPS } from '@/lib/adventure/city/cityLayout';

const venice = buildHubWorld(); venice.pieces.push(...hubSolids(v1Spots(), true));
const CITY = wrapCityWorld(venice);

/** A post: somebody flying brushes past it (movement/solid thinAt). */
const post = (x: number, z: number): boolean => [[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].every(([a, b]) => CITY.source.groundY(x + a, z + b)! < CITY.source.groundY(x, z)! - 1);

function fly(seed: number, sec: number) {
  const rnd = mulberry32(seed), stop = CITY_STOPS[seed % CITY_STOPS.length].at;
  const h = new AdventureHost({ world: CITY.source, save: emptyAdventureSave(0), playerSpawn: { pos: { x: stop[0], y: 0, z: stop[1] }, yaw: 0 }, solidAir: true, flow: () => true });
  const me = h.player, i0 = { x: 0, y: 1, cam: rnd() * 6, up: true, down: false, dash: false, tap: false };
  let next = 0, lost = 0, where = '', cruised = 0, up = 0; const bad: string[] = [];
  h.setInputSource(h.playerId, (i) => { i.camYaw = i0.cam; i.move.x = i0.x; i.move.y = i0.y; i.jumpHeld = i0.up; i.jump = me.state !== 'flight' && Math.floor(h.tSec * 5) % 2 === 0; i.descendHeld = i0.down; i.dash = i0.tap; i.dashHeld = i0.dash; i0.tap = false; });
  let v = { x: 0, z: 0 }, st = me.state as string;
  for (let k = 0; k < sec * 60; k++) {
    const t = k / 60;
    if (t > next) { next = t + 0.4 + rnd() * 2.5; i0.x = rnd() * 2 - 1; i0.y = rnd() < 0.8 ? 1 : 0; i0.cam += (rnd() - 0.5) * 2; const d = rnd(); i0.up = d < 0.25; i0.down = d > 0.75; i0.dash = rnd() < 0.7; i0.tap = i0.dash; }
    const tapped = i0.tap;
    h.tick();
    // what a wall takes: pace gone in one frame, in flight. Not counted: the frame a burst is asked for (it swaps the direction, by design), and
    // the first 0.1 s off the ground (a run that jumps with its nose on a wall: the run's own stop, as it always was)
    const was = Math.hypot(v.x, v.z), now = Math.hypot(me.vel.x, me.vel.z), burst = (h.movement.bodyOf(h.playerId)?.fl.dashT ?? 0) > 0;
    up = me.state === 'ground' || me.state === 'air' ? 0 : up + 1;
    if (up > 6 && !tapped && st === 'flight' && was - now > lost) { lost = was - now; where = `seed ${seed} t ${t.toFixed(2)} ${was.toFixed(1)} to ${now.toFixed(1)} at ${me.pos.x.toFixed(1)}, ${me.pos.y.toFixed(1)}, ${me.pos.z.toFixed(1)}${burst ? ' burst' : ''}`; }
    if (h.movement.inspect(h.playerId)?.flight.mode === 'cruise' && me.state === 'flight') cruised++;
    v = { x: me.vel.x, z: me.vel.z }; st = me.state;
    const g = CITY.source.groundY(me.pos.x, me.pos.z);
    if (g === null || (me.pos.y < g - 0.5 && !CITY.source.edge!(me.pos.x, me.pos.z) && !(me.state === 'flight' && post(me.pos.x, me.pos.z)))) bad.push(`seed ${seed} t ${t.toFixed(2)} ${me.state}`);
  }
  h.dispose();
  return { lost, where, bad, cruised };
}

describe('your own flight over the real city', () => {
  it('no wall takes more than 3 m/s in a frame, and you are never inside one', () => {
    const runs = Array.from({ length: Number(process.env.FLIGHTS ?? 60) }, (_, k) => fly(k + 1 + Number(process.env.FROM ?? 0), 40)).sort((a, b) => b.lost - a.lost);
    if (process.env.SHOW) console.log(runs.slice(0, 8).map((r) => `${r.lost.toFixed(1)} ${r.where}`).join('\n'));
    expect(runs.flatMap((r) => r.bad).slice(0, 4)).toEqual([]);
    expect(runs.reduce((n, r) => n + r.cruised, 0) / 60).toBeGreaterThan(300);   // seconds at a cruise
    expect(runs[0].lost, runs[0].where).toBeLessThan(3);
  }, 60_000);
});
