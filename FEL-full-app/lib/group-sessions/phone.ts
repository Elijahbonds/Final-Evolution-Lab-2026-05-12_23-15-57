// lib/group-sessions/phone.ts — GROUP-SESSIONS (2026-12-27): the athlete's camera, joined to the session.
//
// One call per camera frame. It asks the session where the athlete is and feeds the frame to the right reader:
//   a camera station   the Mirror's own set reader (lib/coach/formReview/reader.ts createSetReader), the one a filmed set
//                      and a 1-to-1 live set are graded by. A rep that closes goes to AthleteSession.rep().
//   a jump station     the games' body reader (lib/pose/BodyReader.ts): each landing's height, from the time in the air,
//                      goes to AthleteSession.measure() in centimetres.
//   anything else      no reader: a coach-scored or unscored station takes nothing from the phone.
// A reader lives for one visit to a station and is dropped when the work ends, so a rep or a jump can never be carried
// from one station into the next. Both readers are imported and used as they are: nothing is graded here.
//
// It also thins the pose frames for the coach's board to the rate the coach asked for.
//
// THE JUMP MEASURE, said plainly. BodyReader is the live reader the games use (it calibrates on the first still stand
// it sees, then times each flight). The Mirror's checked jump (lib/assess/graders/t5-cmj.ts gradeT5, with lib/jump's
// re-timing and its refusals) reads a whole recorded take at once and needs the space check's calibration, so it cannot
// score a jump the moment it lands.
//
// THE TEST IS THE CHECKED NUMBER (2026-12-28) when the caller gives `testAspect`. The frames of the test block are kept
// on the phone; each time a jump has landed and its landing has settled (t5.landingWindowMs, the wait the live takes
// use), the take so far is read by lib/jump/seam.ts readJumpTake (the stand, gradeT5, the verified rule) and ITS best
// is what the session records. The live reader's own heights are not recorded in that block: it only says "a jump
// just landed". The read happens while the test is still running because the session takes a number only during the
// block it belongs to. Two limits, said plainly: a jump that lands in the last t5.landingWindowMs of the test is not
// read in time and does not count; and the session keeps the largest number it was given, so if the checked best of the
// take later falls (a later jump verifies and an earlier, higher one did not) the earlier number stands.
// Without `testAspect` the test is measured by the live reader, as every other jump station is.
// `onTestFrames` still hands the kept frames over when the block ends (docs/GROUP-SESSIONS-PLAN.md section 7).
//
// Client-safe. No DOM, no camera of its own: the caller owns the pose service and hands frames in.
import { createSetReader, type SetReader } from '@/lib/coach/formReview/reader';
import { th } from '@/lib/assess/thresholds';
import { readJumpTake } from '@/lib/jump/seam';
import { BodyReader } from '@/lib/pose/BodyReader';
import type { PoseFrame } from '@/lib/pose/landmarks';
import type { AthleteSession } from './athlete';
import { stationsOf, type SessionTemplate, type Station } from './template';
import { isWork } from './timeline';
import { encodePose } from './wire';

/** A jump under this is a hop or a misread, not a jump to score (assumption; a first value). */
export const JUMP_MIN_CM = 5;

export interface PhoneOptions {
  template: SessionTemplate;
  session: AthleteSession;
  /** This page's clock, ms (the one the session was given). */
  now: () => number;
  /** The frames of a test block at a jump station, handed over when the block ends, for a checked read. */
  onTestFrames?: (frames: PoseFrame[]) => void;
  /** The camera picture's width over its height. Given: the TEST at a jump station records the checked read
   *  (lib/jump/seam.ts readJumpTake). Left out: the live read, as at every other jump station. */
  testAspect?: number;
}

/** `verified` is set only on a checked read (the test, with `testAspect`): the owner's verified rule passed for it. */
export interface PhoneStep { rep: boolean; jumpCm: number | null; sent: boolean; verified?: boolean }

export class PhoneInputs {
  private readonly stations: Station[];
  private block = -1;
  private set: SetReader | null = null;
  private body: BodyReader | null = null;
  private kept: PoseFrame[] | null = null;
  /** The test's checked read is due at this frame time (a jump landed; its landing is settling). */
  private checkAt: number | null = null;
  private lastPose = -Infinity;
  private seq = 0;

  constructor(private readonly o: PhoneOptions) { this.stations = stationsOf(o.template); }

  private drop(): void {
    if (this.kept && this.kept.length) this.o.onTestFrames?.(this.kept);
    this.block = -1; this.set = null; this.body = null; this.kept = null; this.checkAt = null;
  }

  /** One camera frame. */
  frame(f: PoseFrame): PhoneStep {
    const { session } = this.o;
    const v = session.view();
    const out: PhoneStep = { rep: false, jumpCm: null, sent: false };
    const working = v.phase === 'live' && isWork(v.at.seg.kind);
    const block = working ? v.at.seg.block : -1;
    if (block !== this.block) {
      this.drop();
      this.block = block;
      const station = block >= 0 && v.stationIdx !== null ? this.stations[v.stationIdx] : null;
      if (station && v.grading === 'camera' && station.movement) this.set = createSetReader(station.movement);
      else if (station && v.grading === 'jump') {
        this.body = new BodyReader({});
        if (v.at.seg.kind === 'test' && (this.o.onTestFrames || this.o.testAspect !== undefined)) this.kept = [];
      }
    }
    if (this.set) {
      const rep = this.set.step(f);
      if (rep) out.rep = session.rep({ read: rep.read, faults: rep.faults }) >= 0;
    } else if (this.body) {
      this.kept?.push(f);
      const checked = this.kept !== null && this.o.testAspect !== undefined;
      for (const e of this.body.read(f).events) {
        if (e.kind !== 'land') continue;
        if (checked) { this.checkAt = f.t + th('t5.landingWindowMs'); continue; }
        const cm = e.heightM * 100;
        if (cm >= JUMP_MIN_CM && session.measure(cm) >= 0) out.jumpCm = Math.round(cm);
      }
      if (checked && this.checkAt !== null && f.t >= this.checkAt) {
        this.checkAt = null;
        const r = readJumpTake(this.kept!, { aspect: this.o.testAspect! });
        if (r.bestCm !== null && r.bestCm >= JUMP_MIN_CM && session.measure(r.bestCm) >= 0) { out.jumpCm = Math.round(r.bestCm); out.verified = r.verified; }
      }
    }
    // the coach's board: the stick figure, thinned to what the coach asked for
    const now = this.o.now();
    if (now - this.lastPose >= 1000 / session.poseHz - 0.5) {
      this.lastPose = now;
      session.sendPose(encodePose(f, this.seq++, now));
      out.sent = true;
    }
    return out;
  }
}
