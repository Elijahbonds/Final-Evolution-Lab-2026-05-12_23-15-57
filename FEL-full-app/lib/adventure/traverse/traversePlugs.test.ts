// Where the wall-run and the grapple plug in (lane/world-integrate): nothing registered is the kit as it was; a registered move gets the
// ground of the place you are in, holds the body alone, and is dropped when you change places or go indoors.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave, type MoveInput } from '@/lib/babylon/adventure/contracts';
import { buildHubWorld } from '@/lib/adventure/venice/hubWorld';
import { buildCoastWorld } from '@/lib/adventure/coast/zoneWorld';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { mountTraverse, unmountTraverse } from './traverseMount';
import { plugTraverse, plugsOn, type TraverseGround, type TraversePlugId, type TraversePlugMove } from './traversePlugs';

const outs: Array<() => void> = [];
/** The six moves ship on since 2026-12-30 (the owner's pick); these tests are about each one alone, so they start from all of them off. */
const movesOff = (): void => { setFeelUser(true); setFeelSession(null); for (const k of ['climb', 'vault', 'superJump', 'hoverBoard', 'wallRun', 'grapple']) setFeelOverride(`traverse.${k}`, 0); };
beforeEach(movesOff);
afterEach(() => { for (const o of outs.splice(0)) o(); resetFeelForTests(); });

/** A stand-in move: takes the body when `want`, lifts it 0.1 m a step for `n` steps, and writes down what it was asked. */
function fake(id: TraversePlugId, on = true) {
  const s = { want: false, left: 0, asked: 0, air: 0, resets: 0, ground: null as TraverseGround | null, held: false };
  const make = (g: TraverseGround): TraversePlugMove => { s.ground = g; return {
    pre: (a) => { s.asked++; if (!s.held && s.want) { s.held = true; s.want = false; s.left = 5; } if (!s.held) return false; a.pos.y += 0.1; a.grounded = false; if (--s.left <= 0) s.held = false; return true; },
    air: () => { s.air++; }, holding: () => s.held, reset: () => { s.resets++; s.held = false; }, clip: () => ({ clip: 'freerun_rise', loop: true, fadeSec: 0.1 }),
  }; };
  outs.push(plugTraverse({ id, on: () => on, make }));
  return s;
}
function rig(rooms = { active: false }) {
  const w = buildHubWorld();
  const host = new AdventureHost({ world: w.source, save: emptyAdventureSave(0), playerSpawn: w.spawn });
  const m = mountTraverse(host, { source: w.source, pieces: w.pieces, rooms });
  outs.push(() => unmountTraverse(host));
  return { host, m, w, step: (n = 1) => { for (let i = 0; i < n; i++) host.tick(); } };
}

describe('the plug-in points', () => {
  it('nothing registered, or registered and switched off: nothing is mounted', () => {
    expect(plugsOn()).toEqual([]);
    expect(rig().m).toBeNull();
    fake('wallRun', false); fake('grapple', false);
    expect(plugsOn()).toEqual([]);
    expect(rig().m).toBeNull();
  });

  it('a move takes the body, alone, until it lets go; the wall before the line', () => {
    const line = fake('grapple'), wall = fake('wallRun');
    expect(plugsOn().map((p) => p.id)).toEqual(['wallRun', 'grapple']);
    const { host, step } = rig(); step(30);
    const y = host.player.pos.y; line.want = true;
    step(5);
    const askedWall = wall.asked;
    expect(host.player.pos.y).toBeCloseTo(y + 0.5, 5);
    expect(line.held).toBe(false);
    line.want = true; step(3);
    expect(wall.asked).toBe(askedWall + 1);   // asked on the first of the three only: the line has the body after it
    wall.want = true; step(1); expect(wall.held).toBe(false);
  });

  it('a move that asks for nothing changes nothing: the run is the same, step for step', () => {
    let t = 0; const thumb = (inp: MoveInput): void => { inp.move.x = Math.sin(t / 40); inp.move.y = Math.cos(t / 55); inp.camYaw = 0; inp.jump = t % 90 === 0; };
    const plain = rig(); fake('wallRun'); const withOne = rig();
    for (const r of [plain, withOne]) r.host.setInputSource(r.host.playerId, thumb);
    for (let i = 0; i < 400; i++) {
      t = i; plain.step(); withOne.step();
      expect(withOne.host.player.pos).toEqual(plain.host.player.pos);
    }
  });

  it('sees the ground of the place you are in, and lets go when you change places', () => {
    const wall = fake('wallRun'), { host, m, w, step } = rig(), coast = buildCoastWorld();
    const g = wall.ground!, at = coast.spawn.pos;
    expect([g.place, g.groundY(w.spawn.pos.x, w.spawn.pos.z)]).toEqual(['city', w.source.groundY(w.spawn.pos.x, w.spawn.pos.z)]);
    expect(g.piecesAt(w.spawn.pos.x, w.spawn.pos.z).length).toBeGreaterThan(0);
    wall.want = true; step(2); expect(wall.held).toBe(true);
    m!.setPlace({ id: 'coast', source: coast.source });
    expect([wall.held, wall.resets, g.place]).toEqual([false, 1, 'coast']);
    expect(g.groundY(at.x, at.z)).toBe(coast.source.groundY(at.x, at.z));
    expect(g.bounds).toEqual(coast.source.bounds);
    expect(g.edge(coast.source.bounds!.minX - 20, 0)).toBe(true);
    expect(g.piecesAt(at.x, at.z)).toEqual([]);
    m!.setPlace(null); expect(g.place).toBe('city');
    expect(host.player.stats.hp.cur).toBeGreaterThan(0);
  });

  it('stands aside indoors', () => {
    const rooms = { active: false }, wall = fake('wallRun'), { step } = rig(rooms);
    wall.want = true; step(1); expect(wall.held).toBe(true);
    rooms.active = true; step(1); expect(wall.held).toBe(false);
    const n = wall.asked; step(10); expect(wall.asked).toBe(n);
  });

  it('sits beside the kit when the kit is on too', () => {
    setFeelUser(true); setFeelSession(null); expect(setFeelOverride('traverse.climb', 1)).toBe(1);
    const wall = fake('wallRun'), { m, step } = rig(); step(10);
    expect(m!.kit.tune.climb).toBe(true); expect(wall.asked).toBeGreaterThan(5);
  });
});
