// GROUP-SESSIONS (2026-12-27): the athlete's camera joined to the session, with the app's own readers and the app's own
// recorded-style takes (tests/helpers/liveSets for the Mirror's sets, lib/jump/protocolBench for the jump check's).
import { describe, expect, it } from 'vitest';
import { squatSet } from '@/tests/helpers/liveSets';
import { protocolTake } from '@/lib/jump/protocolBench';
import type { PoseFrame } from '@/lib/pose/landmarks';
import { AthleteSession } from './athlete';
import { CoachSession } from './coach';
import { PhoneInputs } from './phone';
import { PLACEHOLDER, templateProblems, type SessionTemplate } from './template';
import { STATION_CIRCUIT } from './templates/stationCircuit';
import { COACH, LoopbackHub } from './transport';
import { decodePose } from './wire';

const st = (id: string) => STATION_CIRCUIT.parts.flatMap((p) => p.stations).find((s) => s.id === id)!;
// get ready 10 s; squat 10 to 70 s; move; rocket jump 90 to 150 s; move; mountain climbers 170 to 230 s; set up; the jump test 250 to 280 s
const T: SessionTemplate = {
  id: 'phone-test', name: 'Phone test',
  parts: [{ id: 'p', name: 'One', stations: [st('squat'), st('jump'), st('climbers')], rounds: 1, setsPerStation: 1, workSec: 60, restSec: 0, rotateSec: 20, roundBreakSec: 0, scored: true }],
  countInSec: 10, partBreakSec: 0, test: { stationId: 'jump', seconds: 30 }, finisher: null,
  voice: [{ id: 'welcome', when: 'welcome', text: PLACEHOLDER, audioUrl: null }],
};

function rig() {
  const hub = new LoopbackHub({});
  const now = () => hub.time;
  const coach = new CoachSession({ template: T, mode: 'graded', bests: {}, invited: { a1: 'Ari' }, port: hub.connect(COACH), now });
  const session = new AthleteSession({ template: T, port: hub.connect('a1'), now });
  const tests: PoseFrame[][] = [];
  const phone = new PhoneInputs({ template: T, session, now, onTestFrames: (f) => tests.push(f) });
  const poses: number[] = [];
  const tick = (t: number) => { hub.advance(t); coach.tick(); session.tick(); };
  const to = (t: number) => { for (let x = hub.time; x < t;) { x = Math.min(t, x + 50); tick(x); } };
  /** Play frames whose clock is the session's. */
  const play = (frames: readonly PoseFrame[]) => frames.map((f) => { tick(f.t); const r = phone.frame(f); if (r.sent) poses.push(f.t); return r; });
  to(100); coach.start(); to(200);
  return { hub, coach, session, phone, to, play, tests, poses };
}
const shift = (frames: readonly PoseFrame[], by: number): PoseFrame[] => frames.map((f) => ({ ...f, t: f.t + by }));
const tile = (r: ReturnType<typeof rig>) => r.coach.view().tiles[0];

describe('the phone\'s camera in a session', () => {
  it('the template is sound', () => { expect(templateProblems(T)).toEqual([]); });

  it('a CAMERA station: the Mirror\'s own reader counts the set, a rep with a fault is counted and not clean, and the coach has the same numbers', () => {
    const r = rig();
    r.to(12_000);
    const out = r.play(squatSet(['clean', 'clean', 'kneeInLeft', 'clean'], 12_000));
    expect(out.filter((x) => x.rep)).toHaveLength(4);
    r.to(r.hub.time + 1_000);
    expect(r.session.view().tally).toEqual({ reps: 4, clean: 3, unread: 0 });
    expect(tile(r).tally).toEqual({ reps: 4, clean: 3, unread: 0 });
    expect(tile(r).grading).toBe('camera');
  });

  it('a set done in the GET READY, or while the group is moving, counts nothing; and a rep is never carried into the next station', () => {
    const r = rig();
    r.play(squatSet(['clean', 'clean'], 1_000));            // before the first work
    r.to(11_000);
    expect(r.session.view().tally.reps).toBe(0);
    r.to(71_000);
    r.play(squatSet(['clean', 'clean'], 71_000));           // moving to the jump station
    r.to(91_000);
    expect(r.session.view().tally.reps).toBe(0);
    expect(tile(r).tally.reps).toBe(0);
  });

  it('a JUMP station: each landing\'s height is measured by the app\'s body reader and the best of the visit is the score, in centimetres', () => {
    const r = rig();
    const take = protocolTake('cmjHips', { fps: 60 });       // a still stand, then three jumps of 40, 42 and 41 cm
    const last = take.frames[take.frames.length - 1].t;
    expect(last).toBeLessThan(55_000);
    r.to(91_000);
    const out = r.play(shift(take.frames, 91_000));
    const jumps = out.map((x) => x.jumpCm).filter((x): x is number => x !== null);
    expect(jumps).toHaveLength(3);
    for (const [i, cm] of jumps.entries()) expect(Math.abs(cm - take.truth[i].heightFlightCm), `jump ${i + 1}: ${cm}`).toBeLessThanOrEqual(4);
    r.to(91_000 + last + 1_000);
    const best = Math.max(...jumps);
    expect(r.session.view().tally.clean).toBe(best);
    expect([tile(r).grading, tile(r).tally.clean]).toEqual(['jump', best]);
    expect(Math.abs(best - 42)).toBeLessThanOrEqual(4);
  });

  it('a station that is NOT SCORED takes nothing from the camera, whatever the athlete does in front of it', () => {
    const r = rig();
    r.to(172_000);
    expect(r.session.view().grading).toBe('none');
    const out = r.play(squatSet(['clean', 'clean', 'clean'], 172_000));
    expect(out.some((x) => x.rep || x.jumpCm !== null)).toBe(false);
    expect(tile(r).tally.reps).toBe(0);
  });

  it('the TEST at a jump station is measured the same way, and its frames are handed over for the checked read when it ends', () => {
    const r = rig();
    const take = protocolTake('cmjHips', { fps: 60, heightsM: [0.5] });
    r.to(250_500);
    expect(r.session.view().at.seg.kind).toBe('test');
    r.play(shift(take.frames, 250_500));
    expect(r.tests).toHaveLength(0);                         // still in the test
    r.to(281_000);
    r.play(shift(take.frames.slice(0, 5), 281_000));         // the next frame after the block: the reader is dropped
    expect(r.tests).toHaveLength(1);
    expect(r.tests[0].length).toBe(take.frames.length);
    const recap = r.coach.view().recap!;
    expect(Math.abs(recap.test[0].tally.clean - 50)).toBeLessThanOrEqual(4);
  });

  it('the coach\'s board gets the stick figure at the rate it asked for (10 a second), not every camera frame, and only numbers', () => {
    const r = rig();
    r.to(12_000);
    const frames = squatSet(['clean', 'clean', 'clean'], 12_000);
    r.play(frames);
    const secs = (frames[frames.length - 1].t - frames[0].t) / 1000;
    expect(r.poses.length / secs).toBeGreaterThan(9);
    expect(r.poses.length / secs).toBeLessThan(11);
    expect(frames.length / secs).toBeGreaterThan(20);        // the camera itself was faster
    const stats = r.hub.stats.get('a1')!;
    expect(stats.poseBytes / stats.poseFrames).toBe(105);
    r.to(r.hub.time + 200);
    expect(r.coach.poseOf('a1')?.present).toBe(true);
    void decodePose;
  });
});
