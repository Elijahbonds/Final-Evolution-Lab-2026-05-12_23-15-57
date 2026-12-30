import { Vector3 } from '@babylonjs/core';
import { BallSim } from '../core/BallPhysics';
import { setRunningMode } from '../core/runningMode';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { netExitVelocity, NET_EXIT_DRIFT } from '../core/NetExit';
import { DUNK_BOUNCE_LOW, SLAM_BOUNCE_LOW, dunkNetMps, holdSlamBounce, madeBallExit, slamLeftNet, madeBallWay, MADE_BALL_CLEAR, MADE_BALL_PLAIN_DRIFT } from './madeBallWay';

const RIM = { x: 0.4, z: -6 };
const body = (at: { x: number; z: number }, on: boolean) => ({ skeleton: { bones: [] } as never, root: { position: at, metadata: { felOnRim: on } } as never });
describe('a made ball leaves the net past the player under it (hoops.madeBallClear)', () => {
  it('drifts away from the nearest body, wherever he hangs, at the same speeds', () => {
    for (let d = 0; d < 360; d += 15) {
      const a = (d * Math.PI) / 180, him = { x: RIM.x + 0.42 * Math.cos(a), z: RIM.z + 0.42 * Math.sin(a) }, w = madeBallWay(RIM, [him])!, v = netExitVelocity('dunk', w), was = netExitVelocity('dunk');
      expect(Math.hypot(v.x, v.z)).toBeCloseTo(NET_EXIT_DRIFT.dunk, 6); expect(v.y).toBe(was.y);
      for (const t of [0.2, 0.35, 0.5]) expect(Math.hypot(RIM.x + v.x * t - him.x, RIM.z + v.z * t - him.z), `${d} deg, ${t} s`).toBeGreaterThan(0.42 + 0.6 * NET_EXIT_DRIFT.dunk * t);
    }
  });
  it('takes the side with more room when a second body is near, and never the post straight behind the board', () => {
    const him = { x: RIM.x, z: RIM.z + 0.4 }, left = madeBallWay(RIM, [him, { x: RIM.x - 0.8, z: RIM.z - 0.4 }])!, right = madeBallWay(RIM, [him, { x: RIM.x + 0.8, z: RIM.z - 0.4 }])!;
    expect(left.x).toBeGreaterThan(0.5); expect(right.x).toBeLessThan(-0.5);
    for (let d = 0; d <= 180; d += 15) { const a = (d * Math.PI) / 180, w = madeBallWay(RIM, [{ x: RIM.x + 0.42 * Math.cos(a), z: RIM.z + 0.42 * Math.sin(a) }])!; expect(Math.abs(w.x), `hung at ${d} deg`).toBeGreaterThan(0.5); }
  });
  /** (the way it goes, beside NetExit's own speeds: hoops.dunkBounceLow at 0, its own tests are below) */
  const on = (run: () => void): void => { setFeelUser(true); setFeelSession(null); setFeelOverride('hoops.madeBallClear', 1); setFeelOverride('hoops.dunkBounceLow', 0); try { run(); } finally { setFeelOverride('hoops.madeBallClear', 0); setFeelOverride('hoops.dunkBounceLow', DUNK_BOUNCE_LOW); setFeelSession('UNKNOWN'); setFeelUser(false); } };
  it('is the net\'s own way with nobody under the ring, and at 0', () => {
    expect(madeBallWay(RIM, [{ x: 5, z: 0 }])).toBeUndefined(); expect(MADE_BALL_CLEAR).toBe(1); expect(netExitVelocity('dunk', undefined)).toEqual(netExitVelocity('dunk'));
    on(() => { setFeelOverride('hoops.madeBallClear', 0); for (const hung of [true, false]) for (const k of ['dunk', 'showtime', 'poster'] as const) { expect(madeBallExit(k, RIM, [], hung)).toEqual(netExitVelocity(k)); expect(madeBallExit(k, RIM, [body({ x: RIM.x, z: RIM.z - 0.3 }, true)], hung)).toEqual(netExitVelocity(k)); } });
  });
  it('after a hang: only for the finger body, at the same speed; today\'s own hang lands where the ball does not go', () => on(() => {
    const at = { x: RIM.x, z: RIM.z + 0.4 }; setFeelOverride('hoops.slamReach', 0); const v = madeBallExit('dunk', RIM, [body(at, true)], true);
    expect(madeBallExit('dunk', RIM, [body(at, false)], true)).toEqual(netExitVelocity('dunk'));
    setFeelOverride('hoops.slamReach', 1); for (const fingers of [true, false]) expect(madeBallExit('dunk', RIM, [body(at, fingers)], true), 'hung in front of the ring (hoops.slamReach): as after a dunk without a hang').toEqual(madeBallExit('dunk', RIM, [body(at, fingers)], false)); expect(v.z).toBeLessThan(-0.45); expect(Math.hypot(v.x, v.z)).toBeCloseTo(NET_EXIT_DRIFT.dunk, 6);
  }));
  it('after a dunk without a hang: straight away from any body, fast enough to pass his arms, and a poster no slower than it was', () => on(() => {
    for (const fingers of [true, false]) { const v = madeBallExit('dunk', RIM, [body({ x: RIM.x + 0.02, z: RIM.z - 0.29 }, fingers)], false); expect(Math.hypot(v.x, v.z)).toBeCloseTo(MADE_BALL_PLAIN_DRIFT, 6); expect(v.z).toBeGreaterThan(2.5); expect(v.y).toBe(netExitVelocity('dunk').y); }
    const p = madeBallExit('poster', RIM, [body({ x: RIM.x, z: RIM.z - 0.29 }, false)], false); expect(Math.hypot(p.x, p.z)).toBeCloseTo(NET_EXIT_DRIFT.poster, 6);
    const past = madeBallExit('dunk', RIM, [body({ x: RIM.x, z: RIM.z + 0.2 }, false)], false); expect(Math.abs(past.x), 'not into the post').toBeGreaterThan(1);
    const two = madeBallExit('dunk', RIM, [body({ x: RIM.x, z: RIM.z - 0.3 }, false), body({ x: RIM.x, z: RIM.z + 1 }, false)], false); expect(Math.abs(two.x), 'round a man in front').toBeGreaterThan(1);
  }));
  it('only a dunked ball asks, in both modes: a jumper through the net and a miss keep their way', () => {
    for (const f of ['OneVOneMode', 'ThreeVThreeMode']) { const s = readFileSync(`lib/babylon/modes/${f}.ts`, 'utf8'); expect(s.match(/madeBallExit\(/g)?.length, f).toBe(1); expect(s, f).toMatch(/madeBallExit\(dunkFlush\.kind, RIM, /); }
  });
});

describe('hoops.dunkBounceLow', () => {
  const up = (mps: number, dt: number): number => { const sim = new BallSim({ position: new Vector3(), rotate: () => {}, rotationQuaternion: null, rotation: new Vector3() } as unknown as ConstructorParameters<typeof BallSim>[0], 0.12); sim.launch(new Vector3(0, 2.4, 0), new Vector3(0, -mps, 0)); let hit = false, top = 0; for (let t = 0; t < 2; t += dt) { sim.step(dt); hit ||= sim.bounced; if (hit) top = Math.max(top, sim.pos.y); } return top; };
  const low = (run: () => void, on = 1): void => { setFeelUser(true); setFeelSession(null); setFeelOverride('hoops.dunkBounceLow', on); try { run(); } finally { setFeelOverride('hoops.dunkBounceLow', DUNK_BOUNCE_LOW); setFeelSession('UNKNOWN'); setFeelUser(false); setRunningMode(null); } };
  it('ships on (owner, 2026-12-29); off, every kind leaves as NetExit has it', () => { expect(DUNK_BOUNCE_LOW).toBe(1); low(() => { for (const k of ['layup', 'jumper', 'dunk', 'showtime', 'poster'] as const) { expect(dunkNetMps(k)).toBe(-netExitVelocity(k).y); expect(madeBallExit(k, RIM, [], false)).toEqual(netExitVelocity(k)); } }, 0); });
  it('on: a plain dunk comes up to about 2.3 m at 30, 60 and 120 frames a second; the poster, the showtime slam and a locked mode keep theirs', () => low(() => {
    for (const fps of [30, 60, 120]) { expect(up(dunkNetMps('dunk'), 1 / fps), String(fps)).toBeGreaterThan(2.1); expect(up(dunkNetMps('dunk'), 1 / fps), String(fps)).toBeLessThan(2.5); }
    expect(up(-netExitVelocity('dunk').y, 1 / 60), 'as before').toBeGreaterThan(3.3); expect(madeBallExit('dunk', RIM, [], false).y).toBe(-dunkNetMps('dunk'));
    for (const k of ['showtime', 'poster', 'jumper', 'layup'] as const) expect(dunkNetMps(k)).toBe(-netExitVelocity(k).y); setRunningMode('karate'); expect(dunkNetMps('dunk')).toBe(-netExitVelocity('dunk').y);
  }));
});

describe('hoops.slamBounceLow', () => {
  /** A dunked ball as the modes run it: launched out of the net, stepped. The highest it gets after the floor, and its speed on the way down. */
  const after = (kind: 'dunk' | 'showtime' | 'poster', seed: number): { top: number; down: number } => {
    let s = seed * 7919 + 17; const rnd = (): number => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }, a = rnd() * 6.283, d = 0.2 + rnd() * 0.5;
    const sim = new BallSim({ position: new Vector3(), rotate: () => {}, rotationQuaternion: null, rotation: new Vector3() } as unknown as ConstructorParameters<typeof BallSim>[0], 0.12), him = body({ x: RIM.x + d * Math.cos(a), z: RIM.z + d * Math.sin(a) }, rnd() < 0.5);
    const v = madeBallExit(kind, RIM, [him, body({ x: RIM.x + 3 * rnd() - 1.5, z: RIM.z + 2 * rnd() }, false)], rnd() < 0.5); sim.launch(new Vector3(RIM.x, 2.55 + 0.4 * rnd(), RIM.z), new Vector3(v.x, v.y, v.z)); slamLeftNet(sim, kind);
    let top = 0, hit = false; const fps = 24 + rnd() * 100; for (let t = 0; t < 6;) { const dt = Math.min(0.05, (0.6 + 0.8 * rnd()) / fps); t += dt; sim.step(dt); holdSlamBounce(sim); if (sim.bounced) hit = true; if (hit) top = Math.max(top, sim.pos.y); } return { top, down: -v.y };
  };
  const at = (slam: number, low: number, run: () => void): void => { setFeelUser(true); setFeelSession(null); setFeelOverride('hoops.slamBounceLow', slam); setFeelOverride('hoops.dunkBounceLow', low); try { run(); } finally { setFeelOverride('hoops.slamBounceLow', 0); setFeelOverride('hoops.dunkBounceLow', 0); setFeelSession('UNKNOWN'); setFeelUser(false); setRunningMode(null); } };
  it('with both bounce switches on no made dunk comes up to the ring again: every kind, 300 goes each, uneven frames', () => at(1, 1, () => {
    for (const k of ['dunk', 'showtime', 'poster'] as const) for (let i = 0; i < 300; i++) { const r = after(k, i); expect(r.top, `${k} ${i}`).toBeLessThan(2.7); expect(r.top, `${k} ${i} still bounces`).toBeGreaterThan(1.8); }
  }));
  it('the poster keeps its 80 mph through the net', () => at(1, 1, () => { expect(after('poster', 1).down).toBe(-netExitVelocity('poster').y); expect(after('showtime', 1).down).toBe(-netExitVelocity('showtime').y); }));
  it('ships on (owner, 2026-12-30), and is off in a locked mode: a poster flies up out of the picture as it did', () => { expect(SLAM_BOUNCE_LOW).toBe(1); at(0, 0, () => { expect(after('poster', 1).top).toBeGreaterThan(20); expect(after('showtime', 1).top).toBeGreaterThan(4); }); for (const m of ['karate', 'physics_arena_3v3']) at(1, 1, () => { setRunningMode(m); expect(after('poster', 1).top, m).toBeGreaterThan(20); }); });
  it('both modes tell it when a dunk leaves the net and ask it after every step', () => { for (const f of ['OneVOneMode', 'ThreeVThreeMode']) { const s = readFileSync(`lib/babylon/modes/${f}.ts`, 'utf8'); expect(s, f).toMatch(/slamLeftNet\(ballSim, dunkFlush\.kind\)/); expect(s.match(/ballSim\.step\(/g)?.length, f).toBe(1); expect(s, f).toMatch(/ballSim\.step\(dt\); holdSlamBounce\(ballSim\);/); } });
});
