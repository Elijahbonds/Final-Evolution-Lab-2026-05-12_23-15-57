import { describe, expect, it } from 'vitest';
import type { AdventureActor, MoveInput } from '../contracts';
import { BR_ISLAND_EDGE, brIslandEdge } from './edge';
import { BR_MAP_HALF } from './map';
import { BRMatch } from './match';
import { seededRng } from './rng';
import { landedMatch, put, run } from './testkit';

const KEEP = BR_MAP_HALF - 0.5;
const out = (a: AdventureActor): number => Math.max(Math.abs(a.pos.x), Math.abs(a.pos.z));
/** Eight ways off the island: [where he starts, the way he runs]. */
const WAYS: [string, number, number, number][] = [
  ['east', 150, 0, 90], ['west', -150, 0, 270], ['north', 0, 150, 0], ['south', 0, -150, 180],
  ['north-east', 150, 150, 45], ['north-west', -150, 150, 315], ['south-east', 150, -150, 135], ['south-west', -150, -150, 225],
];
/** `tries` seeded runs at one side: stick out, jump, dash and sprint at random. Returns the farthest he got and how many tries went past the ground's edge. */
function jumps(m: BRMatch, x: number, z: number, yaw: number, tries: number, seed: number): { far: number; over: number } {
  const rng = seededRng(seed); let far = 0, over = 0, sprint = false, held = 0;
  m.setInputSource(m.playerId!, (i: MoveInput) => {
    i.move.x = 0; i.move.y = 1; i.camYaw = yaw + (wide - 0.5) * 0.8; i.dashHeld = sprint; i.jump = rng() < 0.05; if (i.jump) held = 20; i.jumpHeld = held-- > 0; i.dash = rng() < 0.03;
  });
  let wide = 0.5; const p = m.player!;
  for (let k = 0; k < tries; k++) {
    sprint = rng() < 0.5; wide = rng(); put(m, p.id, x + (rng() - 0.5) * 12, z + (rng() - 0.5) * 12, yaw); let best = 0;
    for (let i = 0; i < 150; i++) { p.stats.hp.cur = p.stats.hp.max; p.stats.stamina.cur = p.stats.stamina.max; m.step(); best = Math.max(best, out(p)); }
    far = Math.max(far, best); if (best > BR_MAP_HALF) over++;
  }
  return { far, over };
}

describe('nobody leaves the island (combat.brIslandEdge)', () => {
  it('is on, and holds the ground\'s own edge', () => { expect(BR_ISLAND_EDGE).toBe(1); expect(brIslandEdge()).toEqual({ minX: -BR_MAP_HALF, maxX: BR_MAP_HALF, minZ: -BR_MAP_HALF, maxZ: BR_MAP_HALF }); });

  it('many jumps, dashes and sprints at every side and corner: he stays on it, and without the rule he did not', () => {
    const on = landedMatch({ seed: 7, humans: 1 }), off = landedMatch({ seed: 7, humans: 1, edge: false }); let went = 0;
    for (const [name, x, z, deg] of WAYS) {
      const yaw = (deg * Math.PI) / 180, r = jumps(on, x, z, yaw, 12, 100 + deg); expect(r.far, name).toBeLessThanOrEqual(KEEP); expect(r.over, name).toBe(0);
      const w = jumps(off, x, z, yaw, 4, 100 + deg); expect(w.over, `${name}, as before`).toBeGreaterThan(0); went += w.over;
    }
    expect(went).toBeGreaterThan(8);
  });

  it('a knockback off the rim holds everyone: a player, a bot, somebody stunned, somebody out of health', () => {
    for (const edge of [true, false]) {
      const m = landedMatch({ seed: 9, humans: 1, edge }), bot = m.fighters.find((f) => !f.human && f.status === 'alive')!.id, far = { player: 0, bot: 0, stunned: 0, down: 0 };
      const hit = (id: string, key: keyof typeof far, set: (a: AdventureActor) => void): void => {
        for (const [, x, z, deg] of WAYS) {
          const a = m.world.actors.get(id)!, yaw = (deg * Math.PI) / 180; put(m, id, Math.sign(x) * 158.5 || 0, Math.sign(z) * 158.5 || 0, yaw); a.pos.y = 5; set(a);
          a.impulse = { x: Math.sin(yaw) * 30, y: 9, z: Math.cos(yaw) * 30 };
          for (let i = 0; i < 50; i++) { m.movement.step({ ...ctxOf(m) }, 1 / 60); far[key] = Math.max(far[key], out(a)); }
        }
      };
      hit(m.playerId!, 'player', () => {}); hit(bot, 'bot', () => {}); hit(bot, 'stunned', (a) => { a.stunSec = 5; }); hit(bot, 'down', (a) => { a.stunSec = 0; a.stats.hp.cur = 0; });
      for (const [k, v] of Object.entries(far)) if (edge) expect(v, k).toBeLessThanOrEqual(KEEP); else expect(v, `${k}, as before`).toBeGreaterThan(BR_MAP_HALF);
    }
  });

  it('the rim still stops a run where it did, can still be stood on, and a flyer is held where he was', () => {
    for (const edge of [true, false]) {
      const m = landedMatch({ seed: 7, humans: 1, edge }), p = m.player!; let jump = false;
      m.setInputSource(p.id, (i) => { i.move.x = 0; i.move.y = 1; i.camYaw = Math.PI / 2; i.jump = jump; i.jumpHeld = jump; });
      put(m, p.id, 150, 0, Math.PI / 2); run(m, 3); expect(p.pos.x).toBeCloseTo(159, 1); expect(p.pos.y).toBe(0);
      if (edge) { jump = true; run(m, 0.05); jump = false; run(m, 2); expect(p.pos.y).toBe(4); expect(p.pos.x).toBe(KEEP); expect(p.grounded).toBe(true); }
    }
    const fly = [true, false].map((edge) => {
      const m = new BRMatch({ seed: 7, humans: 1, edge }), p = m.player!; m.setInputSource(p.id, (i) => { i.move.x = 0; i.move.y = 1; i.camYaw = Math.PI / 2; });
      p.pos.x = 140; p.pos.y = 90; m.movement.reset(p.id); let far = 0; for (let i = 0; i < 240; i++) { m.step(); far = Math.max(far, p.pos.x); } return [far, p.pos.x, p.pos.y, p.pos.z];
    });
    expect(fly[0]).toEqual(fly[1]);
  });

  it('two matches from one seed and the same buttons are the same match to the last digit, at the edge too', () => {
    const [a, b] = [0, 1].map(() => { const m = landedMatch({ seed: 21, humans: 1 }); jumps(m, 150, -150, (135 * Math.PI) / 180, 3, 5); return JSON.stringify(m.snapshot()); });
    expect(a).toBe(b);
  });

  it('a page that only foresees its own fighter (online) is held at the same place as the page that runs the match', () => {
    const [runs, sees] = [0, 1].map((k) => {
      const m = landedMatch({ seed: 33, humans: 1 }), p = m.player!; let t = 0; if (k) m.drawOnly(new Set([p.id]));
      const fill = (i: MoveInput): void => { i.move.x = 0; i.move.y = 1; i.camYaw = Math.PI / 2; i.jump = t === 20; i.jumpHeld = t >= 20 && t < 50; };
      m.setInputSource(p.id, fill); put(m, p.id, 154, 0, Math.PI / 2); const way: number[] = [];
      for (; t < 150; t++) { if (k) { fill(m.inputs.get(p.id)!); m.predictStep(); } else m.step(); way.push(p.pos.x, p.pos.y); } return way;
    });
    expect(Math.max(...runs.filter((_, i) => i % 2 === 0))).toBe(KEEP); expect(sees).toEqual(runs);
  });

  it('bots kept off the edge by themselves: with the rule and without it a match of bots is the same match', () => {
    for (const seed of [1, 2]) {
      const [a, b] = [true, false].map((edge) => { const m = new BRMatch({ seed, humans: 0, edge }); let far = 0; for (let i = 0; i < 60 * 60; i++) { m.step(); for (const x of m.world.actors.values()) far = Math.max(far, out(x)); } return { far, s: JSON.stringify(m.snapshot()) }; });
      expect(b.far).toBeLessThan(BR_MAP_HALF); expect(a.s).toBe(b.s);
    }
  });
});

/** The match's own step context (movement alone is stepped: nothing else decides where the body goes). */
const ctxOf = (m: BRMatch): Parameters<BRMatch['movement']['step']>[0] => (m as unknown as { ctx: Parameters<BRMatch['movement']['step']>[0] }).ctx;
