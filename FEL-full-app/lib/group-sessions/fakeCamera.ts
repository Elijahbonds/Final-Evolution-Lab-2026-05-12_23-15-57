// lib/group-sessions/fakeCamera.ts — GROUP-SESSIONS (2026-12-29): a made-up camera, for the tests and the dev harness.
//
// NOT A PERSON AND NOT A RECORDING. Every frame here is one of the app's own synthetic takes: the Mirror's fixtures
// (lib/mirror/fixtures: drawn bodies, nobody filmed) for the four movements the camera grades, and the jump check's
// bench take (lib/jump/protocolBench: a still stand, then three jumps of 40, 42 and 41 cm) for a jump station. It
// stands in for lib/pose/PoseService so the phone's real camera loop (./cameraLoop.ts → ./phone.ts → the Mirror's set
// reader and the body reader) can be run end to end with no camera. Nothing here is shown outside /dev/group-session.
//
// It watches the session it is feeding: when the athlete's station starts its work, the take for that station begins;
// between stations the body stands still. Whoever owns the clock calls step(t) once per camera frame (30 a second).
//
// Deterministic: the same seed gives the same takes.
import { protocolTake } from '@/lib/jump/protocolBench';
import { filmFixture } from '@/lib/mirror/fixtures/build';
import { hingeSet, pushupSet } from '@/lib/mirror/fixtures/sideRepBuild';
import type { PoseFrame } from '@/lib/pose/landmarks';
import type { AthleteSession } from './athlete';
import type { PoseFeed } from './cameraLoop';
import { rng } from './sim';
import { stationsOf, type SessionTemplate, type Station } from './template';
import { isWork } from './timeline';

/** The made-up camera's frames a second: the fixtures' own. */
export const FAKE_CAMERA_FPS = 30;
/** The picture's width over its height (the fixtures' camera is 640 x 480). */
export const FAKE_CAMERA_ASPECT = 4 / 3;

export interface FakeCameraOptions {
  template: SessionTemplate;
  session: AthleteSession;
  seed?: number;
  /** Share of squat reps filmed clean; the rest cave a knee, which the Mirror's reader flags. Default 0.75. */
  cleanShare?: number;
}

export class FakeCamera implements PoseFeed {
  private readonly stations: Station[];
  private readonly roll: () => number;
  private listeners = new Set<(f: PoseFrame) => void>();
  private seg = -2;
  private queue: PoseFrame[] = [];
  private at = 0;
  private refill: (() => PoseFrame[]) | null = null;
  private readonly stand: PoseFrame;
  private held: PoseFrame;

  constructor(private readonly o: FakeCameraOptions) {
    this.stations = stationsOf(o.template);
    this.roll = rng(o.seed ?? 11);
    this.stand = filmFixture('stand_front')[0];
    this.held = this.stand;
  }

  onFrame(cb: (f: PoseFrame) => void): () => void {
    this.listeners.add(cb);
    return () => { this.listeners.delete(cb); };
  }

  /** The take for one visit to a station: what it starts with, and how it carries on when that runs out. */
  private plan(station: Station | null, grading: string): void {
    this.queue = []; this.at = 0; this.refill = null;
    if (!station) return;
    if (grading === 'jump') { this.queue = protocolTake('cmjHips', { fps: FAKE_CAMERA_FPS }).frames; return; }
    if (grading !== 'camera') return;
    const clean = this.o.cleanShare ?? 0.75;
    switch (station.movement) {
      case 'squat': this.refill = () => filmFixture(this.roll() < clean ? 'squat_clean' : 'squat_knee_in_left'); break;
      case 'lunge': this.refill = () => filmFixture('lunge_left_front'); break;
      case 'hinge': this.queue = hingeSet({ reps: 30 }); break;
      case 'pushup': this.queue = pushupSet({ reps: 30 }); break;
      default: break;
    }
  }

  /** One camera frame at session-clock time `t` (ms), handed to every listener. Call it 30 times a second. */
  step(t: number): PoseFrame {
    const v = this.o.session.view();
    const working = v.phase === 'live' && isWork(v.at.seg.kind);
    const seg = working ? v.at.seg.i : -1;
    if (seg !== this.seg) {
      this.seg = seg;
      this.plan(working && v.stationIdx !== null ? this.stations[v.stationIdx] : null, v.grading);
      if (!working) this.held = this.stand;
    }
    if (this.at >= this.queue.length && this.refill) { this.queue = this.refill(); this.at = 0; }
    const src = this.at < this.queue.length ? this.queue[this.at++] : this.held;
    this.held = src;
    // the take's own clock is replaced by the session's: one frame per call
    const f: PoseFrame = { t, present: src.present, image: src.image, ...(src.world ? { world: src.world } : {}) };
    for (const cb of [...this.listeners]) cb(f);
    return f;
  }
}
