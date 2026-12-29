// lane/travel: the plane on the real city, flown by a restless thumb. The owner's switch-on asks: no jolt over 3 m/s in one frame, and
// landing and stepping out safe everywhere.
import { describe, expect, it } from 'vitest';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import { mulberry32 } from '@/lib/babylon/adventure/movement/math';
import { buildHubWorld, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { wrapCityWorld } from '@/lib/adventure/city/cityWorld';
import { SKYFIELD_STRIP } from './cityRamps';
import { PLANE, Plane } from './plane';

const venice = buildHubWorld(); venice.pieces.push(...hubSolids(v1Spots(), true));
const CITY = wrapCityWorld(venice), at = CITY.source.groundY, edge = CITY.source.edge!;

/** A post, which a wing may brush past (plane.ts thin). */
const thin = (x: number, z: number): boolean => [[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].every(([a, b]) => at(x + a, z + b)! < at(x, z)! - 1);

function flight(seed: number, sec: number) {
  const rnd = mulberry32(seed), plane = new Plane(SKYFIELD_STRIP, seed % 2 ? PLANE.topPhone : PLANE.topDesk);
  const h = new AdventureHost({ world: CITY.source, save: emptyAdventureSave(0), playerSpawn: { pos: { x: 752, y: 0, z: -224 + (rnd() - 0.5) * 6 }, yaw: Math.PI / 2 }, solidAir: true, flow: () => true });
  h.movement.setCarrier(plane);
  const me = h.player, inp = { x: 0, y: 1, up: true, down: false, dash: false };
  let nextAt = 5, jolt = 0, joltAt = '', outs = 0, landed = 0, was = plane.mode;
  const bad: string[] = [];
  h.setInputSource(h.playerId, (i) => { i.camYaw = Math.PI / 2; i.move.x = plane.flown ? inp.x : 0; i.move.y = inp.y; i.jumpHeld = inp.up; i.descendHeld = inp.down; i.dashHeld = inp.dash; });
  h.tick(); plane.getIn();
  let p = { ...me.pos }, v = { x: 0, y: 0, z: 0 }, outAt = -1;
  for (let k = 0; k < sec * 60; k++) {
    const t = k / 60;
    if (t > nextAt) {   // a new idea: turn, climb, let down (mostly), full power; now and then get out
      nextAt = t + 0.5 + rnd() * 3; inp.x = rnd() < 0.4 ? 0 : rnd() * 2 - 1; inp.y = rnd() < 0.8 ? 1 : -1; const d = rnd(); inp.up = d < 0.2; inp.down = d > 0.4; inp.dash = rnd() < 0.3;
      if (rnd() < 0.12 && plane.flown && plane.mode !== 'board') { outs++; plane.getOut(); outAt = t; }
    }
    if (outAt >= 0 && t > outAt + 3) break;
    h.tick();
    if (was === 'air' && plane.mode === 'roll') landed++;
    was = plane.mode;
    const n = { x: (me.pos.x - p.x) * 60, y: (me.pos.y - p.y) * 60, z: (me.pos.z - p.z) * 60 };
    if (k > 30 && plane.flown) {   // the plane's own time: what your feet do after is the run's and the flight's
      const j = Math.hypot(n.x - v.x, n.z - v.z);
      if (j > jolt) { jolt = j; joltAt = `seed ${seed} t ${t.toFixed(2)} ${plane.mode} pace ${Math.hypot(v.x, v.z).toFixed(1)} to ${Math.hypot(n.x, n.z).toFixed(1)}, turned ${((Math.atan2(n.x, n.z) - Math.atan2(v.x, v.z)) * 57.3).toFixed(1)} deg, s ${plane.s.speed.toFixed(1)}, at ${me.pos.x.toFixed(1)}, ${me.pos.y.toFixed(1)}, ${me.pos.z.toFixed(1)}`; }
    }
    p = { ...me.pos }; v = n;
    const g = at(me.pos.x, me.pos.z);
    if (g === null) bad.push(`${seed} outside at ${t} ${plane.mode} ${me.state} ${me.pos.x.toFixed(1)} ${me.pos.z.toFixed(1)}`);
    else if (me.pos.y < g - (plane.flown ? 1.55 : 0.5) && !edge(me.pos.x, me.pos.z) && !(plane.flown && thin(me.pos.x, me.pos.z))) bad.push(`seed ${seed} t ${t.toFixed(2)} ${plane.mode} ${(g - me.pos.y).toFixed(1)} m inside ${me.pos.x.toFixed(1)}, ${me.pos.z.toFixed(1)}`);
    if (me.grounded && edge(me.pos.x, me.pos.z)) bad.push(`seed ${seed} standing on the edge at ${t}`);
  }
  h.dispose();
  return { jolt, joltAt, outs, landed, bad };
}

describe('the plane over the real city', () => {
  it('a restless thumb: no jolt over 3 m/s in a frame, never inside a building, never on the sea, out anywhere', () => {
    const runs = Array.from({ length: Number(process.env.FLIGHTS ?? 60) }, (_, k) => flight(k + 1 + Number(process.env.FROM ?? 0), 60));
    const by = [...runs].sort((a, b) => b.jolt - a.jolt);
    if (process.env.SHOW) console.log(by.slice(0, 12).map((r) => `${r.jolt.toFixed(1)} ${r.joltAt}`).join('\n'), runs.reduce((n, r) => n + r.outs, 0), runs.reduce((n, r) => n + r.landed, 0), runs.flatMap((r) => r.bad).slice(0, 12));
    expect(runs.flatMap((r) => r.bad).slice(0, 5)).toEqual([]);
    expect(runs.reduce((n, r) => n + r.outs, 0)).toBeGreaterThan(20);
    expect(runs.reduce((n, r) => n + r.landed, 0)).toBeGreaterThan(20);
    expect(by[0].jolt, by[0].joltAt).toBeLessThan(3);
  }, 60_000);
});
