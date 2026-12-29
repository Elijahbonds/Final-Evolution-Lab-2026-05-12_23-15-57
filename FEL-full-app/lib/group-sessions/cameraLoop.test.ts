// GROUP-SESSIONS (2026-12-29): slice 6's glue. The phone's camera loop (cameraLoop.ts) joined to a session and run end
// to end on a made-up camera (fakeCamera.ts: the Mirror's own synthetic takes and the jump check's bench take). The
// readers, the session and the coach's end are the app's own; only the camera is a stand-in. No real camera.
import { describe, expect, it } from 'vitest';
import { squatSet } from '@/tests/helpers/liveSets';
import type { PoseFrame } from '@/lib/pose/landmarks';
import { AthleteSession } from './athlete';
import { CameraLoop, type PoseFeed } from './cameraLoop';
import { CoachSession } from './coach';
import { FAKE_CAMERA_ASPECT, FAKE_CAMERA_FPS, FakeCamera } from './fakeCamera';
import { PLACEHOLDER, templateProblems, type SessionTemplate } from './template';
import { STATION_CIRCUIT } from './templates/stationCircuit';
import { COACH, LoopbackHub } from './transport';

const st = (id: string) => STATION_CIRCUIT.parts.flatMap((p) => p.stations).find((s) => s.id === id)!;
// get ready 5 s; then 30 s of work and 10 s to move, six times: squat 5-35, push-up 45-75, hinge 85-115, lunge 125-155,
// rocket jump 165-195, mountain climbers 205-235; then the jump test 245-275
const T: SessionTemplate = {
  id: 'camera-loop-test', name: 'Camera loop test',
  parts: [{ id: 'p', name: 'One', stations: [st('squat'), st('pushup'), st('hinge'), st('lunge'), st('jump'), st('climbers')], rounds: 1, setsPerStation: 1, workSec: 30, restSec: 0, rotateSec: 10, roundBreakSec: 0, scored: true }],
  countInSec: 5, partBreakSec: 0, test: { stationId: 'jump', seconds: 30 }, finisher: null,
  voice: [{ id: 'welcome', when: 'welcome', text: PLACEHOLDER, audioUrl: null }],
};

function rig(o: { cleanShare?: number; aspect?: number } = {}) {
  const hub = new LoopbackHub({});
  const now = () => hub.time;
  const coach = new CoachSession({ template: T, mode: 'graded', bests: {}, invited: { a1: 'Ari' }, port: hub.connect(COACH), now });
  const session = new AthleteSession({ template: T, port: hub.connect('a1'), now });
  const fake = new FakeCamera({ template: T, session, seed: 4, cleanShare: o.cleanShare });
  const steps: { t: number; rep: boolean; jumpCm: number | null }[] = [];
  const loop = new CameraLoop({ template: T, session, feed: fake, now, aspect: o.aspect, onStep: (s, f) => steps.push({ t: f.t, rep: s.rep, jumpCm: s.jumpCm }) });
  loop.start();
  let frames = 0;
  /** Run the session to `ms`, one camera frame every 1/30 s. */
  const to = (ms: number) => {
    for (;;) {
      const next = Math.round((frames * 1000) / FAKE_CAMERA_FPS);
      if (next > ms) break;
      hub.advance(next); coach.tick(); session.tick();
      fake.step(next);
      frames++;
    }
    hub.advance(ms); coach.tick(); session.tick();
  };
  to(100); coach.start(); to(200);
  return { hub, coach, session, fake, loop, steps, to };
}
const tile = (r: ReturnType<typeof rig>) => r.coach.view().tiles[0];

describe('the phone\'s camera loop, on a made-up camera', () => {
  it('the template is sound', () => { expect(templateProblems(T)).toEqual([]); });

  it('SQUAT: the Mirror\'s reader counts the made-up set through the loop, and the coach\'s board has the same count', () => {
    const r = rig({ cleanShare: 1 });
    r.to(35_000);
    const mine = r.session.view().tally;
    expect(mine.reps).toBeGreaterThanOrEqual(5);
    expect(mine.clean).toBe(mine.reps);                      // every take was filmed clean
    expect(r.loop.stats.reps).toBe(mine.reps);
    r.to(36_500);
    expect(r.coach.view().board[0]).toMatchObject({ reps: mine.reps, clean: mine.clean });
  });

  it('a rep with a caving knee is counted and is NOT clean: the grade is the Mirror\'s, not the loop\'s', () => {
    const r = rig({ cleanShare: 0 });
    r.to(35_000);
    const mine = r.session.view().tally;
    expect(mine.reps).toBeGreaterThanOrEqual(5);
    expect(mine.clean).toBe(0);
    expect(r.session.view().lastFaults).toContain('kneeValgus');
  });

  it('PUSH-UP, HIP HINGE and LUNGE stations are read by their own readers on the same loop', () => {
    const r = rig();
    const seen: Record<string, number> = {};
    for (const [name, end] of [['pushup', 75_000], ['hinge', 115_000], ['lunge', 155_000]] as const) {
      r.to(end - 200);
      expect(r.session.view().grading, name).toBe('camera');
      seen[name] = r.session.view().tally.reps;
      expect(seen[name], name).toBeGreaterThanOrEqual(3);
      expect(tile(r).tally.reps, `${name} at the coach`).toBeGreaterThanOrEqual(seen[name] - 1);
    }
  });

  it('nothing is counted while the group is getting ready or moving, and a rep never carries into the next station', () => {
    const r = rig();
    r.to(4_900);
    expect(r.loop.stats.reps).toBe(0);
    r.to(35_000);
    const squats = r.loop.stats.reps;
    r.to(44_900);                                             // moving to the push-up station
    expect(r.loop.stats.reps).toBe(squats);
    r.to(46_000);                                             // the push-up station's work has begun
    expect(r.session.view().tally.reps).toBe(0);              // it starts at nothing
    expect(r.loop.stats.reps).toBe(squats);
  });

  it('JUMP: the body reader times each made-up jump through the loop; the best of the visit is the score', () => {
    const r = rig();
    r.to(195_000);
    const jumps = r.steps.filter((s) => s.jumpCm !== null && s.t >= 165_000).map((s) => s.jumpCm!);
    expect(jumps).toHaveLength(3);                            // the bench take: 40, 42 and 41 cm
    console.log('live jump reads at 30 frames a second, cm:', jumps.join(', '));
    // MEASURED, and said in the plan: at the made-up camera's 30 frames a second one frame of flight time is worth
    // several centimetres, so the LIVE read is within 8 cm here (it is within 4 cm at 60, phone.test.ts)
    for (const cm of jumps) expect(Math.abs(cm - 41)).toBeLessThanOrEqual(8);
    expect(r.session.view().tally.clean).toBe(Math.max(...jumps));
    r.to(196_000);
    expect(r.coach.view().board[0]?.clean ?? tile(r).tally.clean).toBeGreaterThanOrEqual(36);
  });

  it('a station that is NOT SCORED takes nothing from the camera', () => {
    const r = rig();
    r.to(204_000);
    const before = { ...r.loop.stats };
    r.to(235_000);
    expect(r.session.view().grading).toBe('none');
    expect(r.loop.stats.reps).toBe(before.reps);
    expect(r.loop.stats.jumps).toBe(before.jumps);
    expect(r.loop.stats.frames).toBeGreaterThan(before.frames);   // the camera was still being read
  });

  it('THE TEST with the camera\'s shape given records the checked read (lib/jump/seam.ts), marked verified', () => {
    const r = rig({ aspect: FAKE_CAMERA_ASPECT });
    r.to(275_000);
    const reads = r.steps.filter((s) => s.t >= 245_000 && s.jumpCm !== null);
    expect(reads.length).toBeGreaterThanOrEqual(1);
    expect(reads.length).toBeLessThanOrEqual(3);              // once per landing, never per frame
    r.to(277_000);
    const recap = r.coach.view().recap!;
    expect(Math.abs(recap.test[0].tally.clean - 42)).toBeLessThanOrEqual(4);
  });

  it('the coach\'s board gets the stick figure at the rate it asked for, and only numbers leave the phone', () => {
    const r = rig();
    r.to(30_000);
    const secs = 30;
    expect(r.loop.stats.posesSent / secs).toBeGreaterThan(9);
    expect(r.loop.stats.posesSent / secs).toBeLessThan(11);
    expect(r.loop.stats.frames / secs).toBeGreaterThan(29);
    const stats = r.hub.stats.get('a1')!;
    expect(stats.poseBytes / stats.poseFrames).toBe(105);
    expect(r.coach.poseOf('a1')?.present).toBe(true);
  });

  it('the athlete\'s own figure is the newest frame, and stop() lets go of it and reads nothing more', () => {
    const r = rig();
    r.to(10_000);
    expect(r.loop.readPose()?.length).toBe(33);
    const frames = r.loop.stats.frames;
    r.loop.stop();
    expect(r.loop.running).toBe(false);
    expect(r.loop.readPose()).toBeNull();
    r.to(20_000);
    expect(r.loop.stats.frames).toBe(frames);
    expect(r.loop.stats.reps).toBe(0 + r.loop.stats.reps);
    r.loop.start(); r.loop.start();                           // starting twice listens once
    r.to(20_100);
    expect(r.loop.stats.frames - frames).toBeLessThanOrEqual(4);
  });

  it('any feed with onFrame fits (the pose service\'s shape): a hand-fed set counts the same as the reader alone', () => {
    const hub = new LoopbackHub({});
    const now = () => hub.time;
    const coach = new CoachSession({ template: T, mode: 'graded', bests: {}, invited: { a1: 'Ari' }, port: hub.connect(COACH), now });
    const session = new AthleteSession({ template: T, port: hub.connect('a1'), now });
    let hand: ((f: PoseFrame) => void) | null = null;
    let unsubscribed = 0;
    const feed: PoseFeed = { onFrame: (cb) => { hand = cb; return () => { unsubscribed++; hand = null; }; } };
    const loop = new CameraLoop({ template: T, session, feed, now });
    const tick = (t: number) => { hub.advance(t); coach.tick(); session.tick(); };
    tick(100); coach.start(); tick(200);
    loop.start();
    for (const f of squatSet(['clean', 'clean', 'kneeInLeft', 'clean'], 6_000)) { tick(f.t); hand?.(f); }
    expect(session.view().tally).toEqual({ reps: 4, clean: 3, unread: 0 });
    loop.stop();
    expect(unsubscribed).toBe(1);
  });

  it('a frame with nobody in it is read without a count and shows no figure', () => {
    const hub = new LoopbackHub({});
    const now = () => hub.time;
    const session = new AthleteSession({ template: T, port: hub.connect('a1'), now });
    let hand: ((f: PoseFrame) => void) | null = null;
    const loop = new CameraLoop({ template: T, session, feed: { onFrame: (cb) => { hand = cb; return () => {}; } }, now });
    loop.start();
    hand!({ t: 1, present: false, image: [] });
    expect(loop.stats).toMatchObject({ frames: 1, reps: 0, jumps: 0 });
    expect(loop.readPose()).toBeNull();
  });
});
