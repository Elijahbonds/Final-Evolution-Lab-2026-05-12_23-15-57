// lib/group-sessions/cameraLoop.ts — GROUP-SESSIONS (2026-12-29): the phone's camera loop (plan slice 6, the glue).
//
// phone.ts reads ONE camera frame (the Mirror's set reader feeds rep(), the body reader feeds measure()). This file is
// what calls it for every frame: it listens to a pose feed, hands each frame to PhoneInputs, and keeps the newest frame
// so the athlete's own figure can be drawn. Nothing is graded here and nothing is stored: one frame is held, and it is
// replaced by the next.
//
// THE FEED is anything with `onFrame(cb) → unsubscribe`. The app's one camera owner (lib/pose/PoseService.ts) has that
// shape, so the real page passes `poseService()`; a test or the dev harness passes made-up takes (./fakeCamera.ts).
// This file never opens a camera: whoever owns the feed starts and stops it.
//
// Client-safe. No DOM, no timers.
import type { Lm, PoseFrame } from '@/lib/pose/landmarks';
import type { AthleteSession } from './athlete';
import { PhoneInputs, type PhoneStep } from '@/lib/group-sessions/phone';   // (the full path: a scan elsewhere reads a bare ./phone import as another feature's file)
import type { SessionTemplate } from './template';

/** Where pose frames come from. lib/pose/PoseService.ts fits. */
export interface PoseFeed { onFrame(cb: (f: PoseFrame) => void): () => void }

export interface CameraLoopOptions {
  template: SessionTemplate;
  session: AthleteSession;
  feed: PoseFeed;
  /** This page's clock, ms: the one the session was given. */
  now: () => number;
  /** The camera picture's width over its height, when it is known: the jump TEST then records the checked read
   *  (phone.ts `testAspect`). Left out: the live read. */
  aspect?: number;
  /** A rep closed or a jump was measured on this frame (for a sound or a flash; the count itself is in the session). */
  onStep?: (step: PhoneStep, frame: PoseFrame) => void;
}

/** What the loop has done since it started: for a test, and for a dev read-out. Numbers only. */
export interface CameraLoopStats { frames: number; reps: number; jumps: number; posesSent: number }

export class CameraLoop {
  private readonly phone: PhoneInputs;
  private off: (() => void) | null = null;
  private newest: PoseFrame | null = null;
  readonly stats: CameraLoopStats = { frames: 0, reps: 0, jumps: 0, posesSent: 0 };

  constructor(private readonly o: CameraLoopOptions) {
    this.phone = new PhoneInputs({ template: o.template, session: o.session, now: o.now, ...(o.aspect !== undefined && Number.isFinite(o.aspect) && o.aspect > 0 ? { testAspect: o.aspect } : {}) });
  }

  get running(): boolean { return this.off !== null; }

  /** Begin listening. Calling it again while it runs does nothing. */
  start(): void {
    if (this.off) return;
    this.off = this.o.feed.onFrame((f) => this.frame(f));
  }

  /** Stop listening and let go of the frame that was held. */
  stop(): void {
    const off = this.off;
    this.off = null;
    this.newest = null;
    try { off?.(); } catch { /* the feed is already gone */ }
  }

  private frame(f: PoseFrame): void {
    if (!this.off) return;   // a frame that arrives after stop() is not read
    this.newest = f;
    this.stats.frames++;
    let step: PhoneStep;
    try { step = this.phone.frame(f); } catch { return; }   // a bad frame never takes the session down
    if (step.rep) this.stats.reps++;
    if (step.jumpCm !== null) this.stats.jumps++;
    if (step.sent) this.stats.posesSent++;
    if (step.rep || step.jumpCm !== null) this.o.onStep?.(step, f);
  }

  /** The newest frame's landmarks, for this phone's own stick figure; null when nobody is in the picture. */
  readPose = (): readonly Lm[] | null => (this.newest && this.newest.present ? this.newest.image : null);
}
