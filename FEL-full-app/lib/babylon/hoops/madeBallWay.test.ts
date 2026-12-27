import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { netExitVelocity, NET_EXIT_DRIFT } from '../core/NetExit';
import { madeBallWay, madeBallWayPast, MADE_BALL_CLEAR } from './madeBallWay';

const RIM = { x: 0.4, z: -6 };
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
  it('is the net\'s own way with nobody under the ring, and at 0', () => {
    expect(madeBallWay(RIM, [{ x: 5, z: 0 }])).toBeUndefined(); expect(MADE_BALL_CLEAR).toBe(0); expect(madeBallWayPast(RIM, [])).toBeUndefined();
    expect(netExitVelocity('dunk', undefined)).toEqual(netExitVelocity('dunk'));
  });
  it('asks only for a dunker in the finger body\'s hang, and only with the knob on: any other lands where the ball does not go', () => {
    setFeelUser(true); setFeelSession(null); const one = (on: boolean) => ({ skeleton: { bones: [] } as never, root: { position: { x: RIM.x, z: RIM.z + 0.4 }, metadata: { felOnRim: on } } as never });
    try {
      expect(madeBallWayPast(RIM, [one(true)])).toBeUndefined(); setFeelOverride('hoops.madeBallClear', 1);
      expect(madeBallWayPast(RIM, [one(false)])).toBeUndefined(); expect(madeBallWayPast(RIM, [one(true)])!.z).toBeLessThan(-0.5);
    } finally { setFeelOverride('hoops.madeBallClear', 0); setFeelSession('UNKNOWN'); setFeelUser(false); }
  });
  it('only a dunked ball asks, in both modes: a jumper through the net and a miss keep their way', () => {
    for (const f of ['OneVOneMode', 'ThreeVThreeMode']) { const s = readFileSync(`lib/babylon/modes/${f}.ts`, 'utf8'); expect(s.match(/madeBallWayPast\(/g)?.length, f).toBe(1); expect(s, f).toMatch(/netExitVelocity\(dunkFlush\.kind, madeBallWayPast\(/); }
  });
});
