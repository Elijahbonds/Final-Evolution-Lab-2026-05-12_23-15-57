// lib/group-sessions/sim.ts — GROUP-SESSIONS (2026-12-26): pretend athletes, for the tests and the dev harness.
//
// NOT A GRADER AND NOT A RECORDING. A simulated athlete is the real phone end (lib/group-sessions/athlete.ts) fed by a
// seeded dice roll in place of a camera: reps at a steady pace with a little spread, most of them clean. Its skeleton is
// a drawn stick figure that goes up and down in time with those reps, sent in the real pose frame (wire.ts encodePose),
// so the coach's board draws what it would draw from a phone. Nothing here is shown outside /dev/group-session.
//
// Deterministic: the same seed gives the same session.
import { MOVEMENT_SPECS } from '@/lib/coach/formReview/movements';
import type { Lm, PoseFrame } from '@/lib/pose/landmarks';
import { LANDMARK_COUNT } from '@/lib/pose/landmarks';
import { AthleteSession } from './athlete';
import { CoachSession, type CoachOptions } from './coach';
import { stationsOf, type GradedMovement, type SessionTemplate, type Station } from './template';
import { isWork } from './timeline';
import { COACH, LoopbackHub, type HubOptions, type Port } from './transport';
import { encodePose } from './wire';

/** A small seeded generator (mulberry32): the same seed, the same numbers. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── a stick figure ─────────────────────────────────────────────────────────────────────────────

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * A drawn pose for a movement at `phase` (0 = the top of a rep, 0.5 = the bottom, 1 = the top again), in the camera's
 * normalised image coordinates, in the view the Mirror grades that movement from (squat and lunge face the phone; the
 * hinge and the push-up are side-on). 33 landmarks in MediaPipe order; the ones a skeleton draws are set.
 */
export function simPose(movement: GradedMovement, phase: number, t = 0): PoseFrame {
  const d = 0.5 - 0.5 * Math.cos(2 * Math.PI * (((phase % 1) + 1) % 1));   // 0 at the top, 1 at the bottom
  const image: Lm[] = [];
  for (let i = 0; i < LANDMARK_COUNT; i++) image.push({ x: 0.5, y: 0.5, z: 0, v: 0 });
  const set = (i: number, x: number, y: number) => { image[i] = { x, y, z: 0, v: 0.95 }; };
  const pair = (l: number, r: number, cx: number, half: number, y: number) => { set(l, cx + half, y); set(r, cx - half, y); };
  if (movement === 'squat' || movement === 'lunge') {
    const lunge = movement === 'lunge';
    const hipY = 0.5 + (lunge ? 0.1 : 0.14) * d;
    const shY = hipY - 0.24;
    set(0, 0.5, shY - 0.09); pair(7, 8, 0.5, 0.03, shY - 0.095);
    pair(11, 12, 0.5, 0.09, shY); pair(23, 24, 0.5, 0.06, hipY);
    pair(13, 14, 0.5, lerp(0.12, 0.1, d), shY + lerp(0.12, 0.05, d));
    pair(15, 16, 0.5, lerp(0.13, 0.06, d), shY + lerp(0.24, 0.0, d));
    if (lunge) {
      // the left leg steps to the front (lower in the picture), the right knee drops behind
      set(25, 0.57, lerp(0.72, 0.74, d)); set(27, 0.58, 0.93); set(29, 0.58, 0.95); set(31, 0.6, 0.96);
      set(26, 0.44, lerp(0.72, 0.8, d)); set(28, 0.43, lerp(0.92, 0.88, d)); set(30, 0.43, lerp(0.94, 0.9, d)); set(32, 0.41, lerp(0.95, 0.9, d));
    } else {
      pair(25, 26, 0.5, lerp(0.07, 0.13, d), lerp(0.72, 0.7, d));
      pair(27, 28, 0.5, 0.08, 0.92); pair(29, 30, 0.5, 0.075, 0.94); pair(31, 32, 0.5, 0.1, 0.95);
    }
  } else if (movement === 'hinge') {
    const lean = (70 * Math.PI / 180) * d;
    const hip = { x: 0.52 + 0.07 * d, y: 0.52 };
    const sh = { x: hip.x - 0.25 * Math.sin(lean), y: hip.y - 0.25 * Math.cos(lean) };
    const head = { x: sh.x - 0.09 * Math.sin(lean), y: sh.y - 0.09 * Math.cos(lean) };
    set(0, head.x - 0.02, head.y); pair(7, 8, head.x, 0.004, head.y - 0.005);
    pair(11, 12, sh.x, 0.006, sh.y); pair(23, 24, hip.x, 0.006, hip.y);
    pair(13, 14, sh.x - 0.005, 0.006, sh.y + 0.11); pair(15, 16, sh.x - 0.01, 0.006, sh.y + 0.22);
    pair(25, 26, 0.5 + 0.01 * d, 0.006, 0.72); pair(27, 28, 0.5, 0.006, 0.92); pair(29, 30, 0.515, 0.006, 0.94); pair(31, 32, 0.45, 0.006, 0.95);
  } else {
    const shY = lerp(0.68, 0.84, d);
    const sh = { x: 0.3, y: shY };
    const ankle = { x: 0.8, y: 0.9 };
    const hip = { x: lerp(sh.x, ankle.x, 0.5), y: lerp(sh.y, ankle.y, 0.5) };
    const knee = { x: lerp(sh.x, ankle.x, 0.76), y: lerp(sh.y, ankle.y, 0.76) };
    set(0, 0.22, shY + 0.01); pair(7, 8, 0.245, 0.003, shY - 0.02);
    pair(11, 12, sh.x, 0.005, sh.y); pair(23, 24, hip.x, 0.005, hip.y);
    pair(13, 14, lerp(0.3, 0.37, d), 0.005, lerp(0.8, 0.82, d)); pair(15, 16, 0.3, 0.005, 0.92);
    pair(25, 26, knee.x, 0.005, knee.y); pair(27, 28, ankle.x, 0.005, ankle.y); pair(29, 30, 0.82, 0.005, 0.89); pair(31, 32, 0.81, 0.005, 0.94);
  }
  return { t, present: true, image };
}

// ── a pretend athlete ────────────────────────────────────────────────────────────────────────────

export interface SimProfile {
  /** Seconds a rep takes, by movement. */
  repSec: Readonly<Record<GradedMovement, number>>;
  /** Share of reps with no fault. */
  cleanShare: number;
  /** Share of reps the camera could not read. */
  unreadShare: number;
  /** VIDEO (2026-12-29, the dev harness's board): the door's answer for this pretend athlete. Left out: never asked. */
  adult?: boolean;
  /** What a pretend adult answers when the coach's question is put: yes, "Not now", or (left out) no answer yet. */
  videoAnswer?: 'yes' | 'notNow';
}

export const SIM_PROFILE: SimProfile = { repSec: { squat: 2.6, lunge: 3.2, hinge: 3.0, pushup: 2.4 }, cleanShare: 0.8, unreadShare: 0.03 };

export class SimAthlete {
  readonly session: AthleteSession;
  private readonly roll: () => number;
  private readonly profile: SimProfile;
  private seg = -1;
  private repStart = 0;
  private repLen = 0;
  private lastPose = -Infinity;
  private seq = 0;
  /** The pose this athlete is in now (the harness draws it as the phone's own view). */
  frame: PoseFrame | null = null;

  constructor(readonly id: string, template: SessionTemplate, port: Port, private readonly now: () => number, seed: number, profile: Partial<SimProfile> = {}) {
    this.roll = rng(seed);
    this.profile = { ...SIM_PROFILE, ...profile, repSec: { ...SIM_PROFILE.repSec, ...profile.repSec } };
    this.session = new AthleteSession({ template, port, now, ...(this.profile.adult === true ? { video: true } : {}) });
    this.stations = stationsOf(template);
  }
  private readonly stations: Station[];

  step(): void {
    const s = this.session;
    const now = this.now();
    const v = s.view();
    if (v.video.ask && this.profile.videoAnswer) { if (this.profile.videoAnswer === 'yes') s.chooseVideo(true); else s.declineVideo(); }
    const station = v.stationIdx === null ? null : this.stations[v.stationIdx];
    const movement = station?.movement ?? null;
    // a station the camera cannot grade is drawn as the nearest stick figure (a squat's up and down) and counts nothing
    const drawn: GradedMovement | null = station ? movement ?? 'squat' : null;
    if (v.phase === 'live' && drawn && isWork(v.at.seg.kind)) {
      if (this.seg !== v.at.seg.i) { this.seg = v.at.seg.i; this.repStart = now + 600 * this.roll(); this.repLen = this.next(drawn); }
      while (now >= this.repStart + this.repLen) {
        if (station?.grading === 'jump') s.measure(28 + Math.round(this.roll() * 30 * this.profile.cleanShare));
        if (movement) {
          const unread = this.roll() < this.profile.unreadShare;
          const clean = !unread && this.roll() < this.profile.cleanShare;
          const faults = MOVEMENT_SPECS[movement].faults;
          s.rep({ read: !unread, faults: unread || clean ? [] : [faults[Math.floor(this.roll() * faults.length)]] });
        }
        this.repStart += this.repLen;
        this.repLen = this.next(drawn);
      }
    } else this.seg = -1;
    s.tick();
    if (drawn && now - this.lastPose >= 1000 / s.poseHz - 0.5) {
      this.lastPose = now;
      const working = this.seg >= 0 && now >= this.repStart;
      this.frame = simPose(drawn, working ? (now - this.repStart) / this.repLen : 0, now);
      s.sendPose(encodePose(this.frame, this.seq++, now));
    }
  }

  private next(m: GradedMovement): number { return this.profile.repSec[m] * 1000 * (0.85 + 0.3 * this.roll()); }
}

// ── a whole session in memory ──────────────────────────────────────────────────────────────────────

export interface SimSession {
  hub: LoopbackHub;
  coach: CoachSession;
  athletes: Map<string, SimAthlete>;
  /** Each page's own clock: the hub's time plus that page's skew. */
  skew: Map<string, number>;
  /** Run to hub time `to` in steps of `stepMs`. */
  run(to: number, stepMs?: number): void;
  /** An athlete comes in (or comes back with a fresh page). */
  add(id: string, seed?: number, profile?: Partial<SimProfile>): SimAthlete;
  drop(id: string): void;
  /** The coach's page goes. */
  dropCoach(): void;
  /** The coach's page comes back: with what it saved (`restore`), or with nothing (it asks the phones). */
  returnCoach(how: 'restore' | 'ask'): CoachSession;
}

export interface SimOptions extends HubOptions {
  template: SessionTemplate;
  coach: Omit<CoachOptions, 'port' | 'now' | 'template'>;
  /** true = a scripted coach enters a number at coach-scored stations. */
  coachScores?: boolean;
  /** ms each page's clock is off the hub's (default 0). */
  skewOf?: (id: string) => number;
  seed?: number;
}

export function simSession(o: SimOptions): SimSession {
  const hub = new LoopbackHub(o);
  const skew = new Map<string, number>();
  const clockOf = (id: string) => { if (!skew.has(id)) skew.set(id, o.skewOf?.(id) ?? 0); return () => hub.time + skew.get(id)!; };
  const athletes = new Map<string, SimAthlete>();
  const score = rng((o.seed ?? 1) * 31 + 7);
  let saved = null as ReturnType<CoachSession['snapshot']> | null;
  const mk = (extra: Partial<CoachOptions>) => new CoachSession({ ...o.coach, template: o.template, port: hub.connect(COACH), now: clockOf(COACH), ...extra });
  const sim: SimSession = {
    hub, athletes, skew,
    coach: mk({}),
    run(to, stepMs = 50) {
      for (let t = hub.time; t < to;) {
        t = Math.min(to, t + stepMs);
        hub.advance(t);
        if (hub.has(COACH)) {
          sim.coach.tick();
          // a scripted coach: halfway through the work at a station only the coach can score, a number for everyone there
          if (o.coachScores) {
            const v = sim.coach.view();
            if (v.phase === 'live' && v.at.seg.kind === 'work' && v.at.intoMs * 2 >= v.at.seg.durMs) {
              for (const tile of v.tiles) if (tile.here && tile.grading === 'coach' && tile.tally.reps === 0) sim.coach.enterScore(tile.athleteId, 4 + Math.floor(score() * 12));
            }
          }
          saved = sim.coach.snapshot();
        }
        for (const [id, a] of athletes) if (hub.has(id)) a.step();
      }
      hub.advance(to);
    },
    add(id, seed = (o.seed ?? 1) * 1000 + athletes.size + 1, profile) {
      const a = new SimAthlete(id, o.template, hub.connect(id), clockOf(id), seed, profile);
      athletes.set(id, a);
      return a;
    },
    drop(id) { hub.disconnect(id); },
    dropCoach() { hub.disconnect(COACH); },
    returnCoach(how) {
      sim.coach = mk(how === 'restore' ? { restore: saved } : { rejoining: true });
      return sim.coach;
    },
  };
  return sim;
}

