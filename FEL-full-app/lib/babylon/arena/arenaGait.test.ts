// ARENA GAIT (2026-12-17): the clip over a physics capsule.
import { describe, expect, it } from 'vitest';
import { isResolvable } from '../anim/clipRegistry';
import { requestAllowed, scopeForMode } from '../anim/clipScope';
import { LAND_SEC, travelWay, type ArenaGaitIn } from './arenaGait';
import { HoopsGait } from './arenaGaitHoops';
import { FieldGait } from './arenaGaitField';

const DT = 1 / 60;
/** Recorded clips registered on the body under these names (mocapOpponents), not in the static list. */
const CAPTURED = new Set(['bball_dribble_walk', 'bball_dribble_jog']);
const base: ArenaGaitIn = { vx: 0, vy: 0, vz: 0, yaw: 0, grounded: true, ball: false, guarding: false };
type Kind = 'hoops' | 'soccer' | 'keeper';
function rig(kind: Kind = 'hoops') {
  const plays: string[] = []; const rates: number[] = []; let cur = '';
  const g = kind === 'hoops' ? new HoopsGait(true) : new FieldGait(kind === 'keeper');
  const an = { play: (c: string) => { plays.push(c); }, setPlaybackScale: (_c: string, k: number) => { rates.push(k); } };
  return { plays, rates, g, step(o: Partial<ArenaGaitIn>, n = 1) { for (let k = 0; k < n; k++) { const i = { ...base, ...o }; g.floor(i.grounded, DT); cur = g.drive(an, cur, i, DT); } return cur; } };
}

describe('arena gait', () => {
  it('a defender steps the way he is going: sideways, backward, or a run at his man', () => {
    const d = (vx: number, vz: number) => rig().step({ guarding: true, vx, vz });
    expect(d(0, 0)).toBe('bball_defend_stance');
    expect(d(2, 0)).toBe('bball_defend_slide_right'); expect(d(-2, 0)).toBe('bball_defend_slide_left');
    expect(d(4, 0)).toBe('bball_defend_slide_hard_right'); expect(d(0, -2)).toBe('bball_defend_backpedal'); expect(d(0, 4)).toBe('run');
  });
  it('a speed or a direction riding an edge plays one clip, not two', () => {
    const r = rig(); for (let i = 0; i < 60; i++) r.step({ ball: true, vz: i % 2 ? 4.9 : 4.5 });
    expect(r.plays.filter((c) => c === 'bball_dribble_run').length).toBe(1);
    const t = rig(); for (let i = 0; i < 60; i++) { const a = Math.PI / 4 + (i % 2 ? 0.08 : -0.08); t.step({ guarding: true, vx: Math.sin(a) * 3, vz: Math.cos(a) * 3 }); }
    expect(t.plays.length).toBeLessThanOrEqual(2);
    expect(travelWay(0, -1, 0, null)).toBe('back');
  });
  it('the feet keep pace: faster ground, faster stride', () => {
    const at = (vz: number) => { const r = rig(); r.step({ ball: true, vz }, 60); return r.rates[r.rates.length - 1]; };
    expect(at(4.4)).toBeGreaterThan(at(2.6) * 1.4);
  });
  it('a jump goes up, comes down and lands soft; a bump off the floor is not a jump', () => {
    const r = rig(); r.step({}, 5); r.step({ grounded: false, vy: 0.2 }, 2); expect(r.step({})).toBe('bball_idle_stand');
    expect(r.step({ grounded: false, vy: 3 }, 10)).toBe('jump_up');
    expect(r.step({ grounded: false, vy: -2.5 }, 20)).toBe('freerun_fall');
    expect(r.step({})).toBe('freerun_land_light');
    expect(r.step({}, Math.ceil(LAND_SEC / DT) + 1)).toBe('bball_idle_stand');
  });
  it('a landing after a shot is still a landing (the floor is told while the shot owns the body)', () => {
    const r = rig(); for (let i = 0; i < 40; i++) r.g.floor(false, DT); expect(r.step({})).toBe('freerun_land_light');
  });
  it('a soccer player has the runner\'s gears, and a keeper side-steps along his line', () => {
    expect([0, 1.5, 4, 6, 7.4].map((vz) => rig('soccer').step({ vz }))).toEqual(['idle_stand', 'walk', 'freerun_jog', 'freerun_run', 'freerun_sprint']);
    expect(rig('keeper').step({ vx: 2 })).toBe('strafe_right'); expect(rig('keeper').step({})).toBe('keeper_set');
  });
  it('every clip it can ask for is real and allowed in the modes that ask', () => {
    const seen = new Map<string, Set<string>>();
    for (const kind of ['hoops', 'soccer', 'keeper'] as const) for (const ball of [false, true]) for (const guarding of [false, true]) for (const grounded of [true, false])
      for (const vy of [3, -5]) for (const [vx, vz] of [[0, 0], [1, 0], [-2, 0], [4, 0], [-4, 0], [0, 1], [0, 3], [0, 6], [0, 8], [0, -3]]) {
        const s = seen.get(kind) ?? new Set(); seen.set(kind, s); s.add(rig(kind).step({ ball, guarding, grounded, vx, vz, vy }, 6));
      }
    for (const [kind, clips] of seen) for (const c of [...clips, 'freerun_land_light']) {
      expect(isResolvable(c) || CAPTURED.has(c), c).toBe(true);
      for (const m of kind === 'hoops' ? ['physics_arena', 'physics_arena_3v3'] : kind === 'soccer' ? ['physics_arena_soccer', 'physics_arena_soccer_3v3'] : ['physics_arena_soccer_3v3']) {
        expect(requestAllowed(scopeForMode(m), c, new Set([c])), `${m}: ${c}`).toBe(true);
      }
    }
  });
});
