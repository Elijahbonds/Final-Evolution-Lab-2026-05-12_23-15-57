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
// score a jump the moment it lands. For the session's TEST to be a checked number, the frames of the test block should
// be kept on the phone and read by gradeT5 when the block ends: that is `onTestFrames` below, wired to nothing yet
// (docs/GROUP-SESSIONS-PLAN.md section 7).
//
// Client-safe. No DOM, no camera of its own: the caller owns the pose service and hands frames in.
import { createSetReader, type SetReader } from '@/lib/coach/formReview/reader';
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
}

export interface PhoneStep { rep: boolean; jumpCm: number | null; sent: boolean }

export class PhoneInputs {
  private readonly stations: Station[];
  private block = -1;
  private set: SetReader | null = null;
  private body: BodyReader | null = null;
  private kept: PoseFrame[] | null = null;
  private lastPose = -Infinity;
  private seq = 0;

  constructor(private readonly o: PhoneOptions) { this.stations = stationsOf(o.template); }

  private drop(): void {
    if (this.kept && this.kept.length) this.o.onTestFrames?.(this.kept);
    this.block = -1; this.set = null; this.body = null; this.kept = null;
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
        if (v.at.seg.kind === 'test' && this.o.onTestFrames) this.kept = [];
      }
    }
    if (this.set) {
      const rep = this.set.step(f);
      if (rep) out.rep = session.rep({ read: rep.read, faults: rep.faults }) >= 0;
    } else if (this.body) {
      this.kept?.push(f);
      for (const e of this.body.read(f).events) {
        if (e.kind !== 'land') continue;
        const cm = e.heightM * 100;
        if (cm >= JUMP_MIN_CM && session.measure(cm) >= 0) out.jumpCm = Math.round(cm);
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
