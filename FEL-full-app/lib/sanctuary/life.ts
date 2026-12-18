/**
 * GARDEN LIFE, slices 1–2 (lane/sanctuary; docs/SANCTUARY-PLAN.md §3.1–3.2): what every creature in the Sanctuary does on its own,
 * and how it reacts to you and to your care.
 *
 *   wander · idle · sit       around its home, on open ground (layout.creatureCanStand), at its own pace
 *   toBed · sleep             tired (its energy runs down while awake), it walks to a spot under the shelter and sleeps ("z")
 *   notice → greet | shy      you come within `noticeM`: it looks up ("!"); one that likes you runs over and hops (a heart), a shy
 *                             one watches you ("?") and goes back to what it was doing. Not again for NOTICE_AGAIN_SEC.
 *   follow                    your partner, called: it keeps a slot behind your right shoulder, running when it falls behind
 *   eat · pet · fetch/bring   care (the mode asks, after care.ts said yes): it chews, wiggles, or chases the ball and brings it back
 *   happy · refuse            a hop and a heart; a full creature turns a fruit down
 *   toStart · race            lane/sanctuary-finish (sanctuary.exhibitionsOn): the Garden run — it runs to its mark on the start line
 *                             and waits; then the mode places it on the course each frame (exhibition.ts GardenRun), and after the
 *                             finish the winner hops and the rest go back to their day. Unused, nothing here changes.
 *
 * On arrival your partner runs to meet you, wherever it is.
 *
 * Pure: no Babylon, no clock (the caller steps it), no Math.random (layout.hash01). Allocation-free per step except the few
 * objects a command makes. Every number is [TUNE].
 */

import { SLEEP_SPOTS, creatureCanStand, creatureY, hash01 } from './layout';
import type { Dweller } from './roster';

export type Act = 'wander' | 'idle' | 'sit' | 'toBed' | 'sleep' | 'notice' | 'greet' | 'shy' | 'follow' | 'eat' | 'pet' | 'fetch' | 'bring' | 'happy' | 'refuse' | 'train' | 'toStart' | 'race';
export type Emote = 'heart' | 'notice' | 'sleep' | 'question' | 'full';

export interface DwellerState {
  id: string;
  x: number; y: number; z: number;
  yaw: number;
  act: Act;
  /** Seconds in this act. */
  actSec: number;
  /** Ground speed this step (m/s): the view's walk cycle. */
  speed: number;
  emote: Emote | null;
  energy: number;
  following: boolean;
  carrying: boolean;
}

export interface Ball { active: boolean; x: number; y: number; z: number; flying: boolean; owner: string | null }

/** sanctuary.noticeM: a creature this near notices you (m). */
export const SANCTUARY_NOTICE_M = 7;
export const NOTICE_AGAIN_SEC = 25;
export const NOTICE_SEC = 0.7;
export const GREET_REACH_M = 1.5;
export const GREET_GIVE_UP_SEC = 7;
export const SHY_SEC = 2.5;
export const HAPPY_SEC = 1.2;
export const EAT_SEC = 2.4;
export const PET_SEC = 1.4;
export const REFUSE_SEC = 1.2;
/** lane/finish-p6 (sanctuary.trainOn): a drill — two hops and a spin — then a hop and a heart. */
export const TRAIN_SEC = 1.6;
/** Energy: a full creature tires in ~4 minutes awake (faster while walking) and sleeps ~45 s. */
export const ENERGY_DRAIN = 1 / 240;
export const ENERGY_SLEEP_GAIN = 1 / 45;
export const TIRED_AT = 0.12;
export const TURN_RATE = 6;
/** The follow slot: right of and behind you (m). */
export const FOLLOW_SIDE_M = 1.6;
export const FOLLOW_BACK_M = 1.4;
export const FOLLOW_RUN_M = 4;
export const PERSONAL_SPACE_M = 0.9;
export const BALL_FLIGHT_SEC = 0.8;
export const BALL_THROW_M = 7;
/** After you care for it, a creature stays by you this long (s) before it goes back to its day. */
export const LINGER_SEC = 9;
/** Where a creature comes to you (to greet you, to bring the ball): in front of you and to your right, so the chase camera behind
 *  your shoulder sees it, not hidden behind your own body (m). */
export const MEET_AHEAD_M = 1.1;
export const MEET_SIDE_M = 1.0;
/** lane/sanctuary-finish: a runner this near its start mark is on it (m). */
export const RACE_MARK_M = 0.3;

interface Mind {
  d: Dweller;
  s: DwellerState;
  tx: number; tz: number;
  wait: number;
  n: number;
  noticedAt: number;
  bed: number;
  /** After a care act or a greeting: the act to go back to. */
  hasTarget: boolean;
  /** Idle by you after care (it faces you, and does not wander off until its wait is up). */
  lingering: boolean;
  /** lane/finish-p6 (the care answer): it stops and looks at you until this garden time (a press it could not take). */
  attendUntil: number;
  /** lane/sanctuary-finish: the way it faces on its start mark (rad). */
  raceYaw: number;
}

const TWO_PI = Math.PI * 2;
function turnToward(cur: number, want: number, max: number): number {
  let d = (want - cur) % TWO_PI;
  if (d > Math.PI) d -= TWO_PI; else if (d < -Math.PI) d += TWO_PI;
  return cur + Math.max(-max, Math.min(max, d));
}

/** The steering tries: straight, then wider and wider either side. */
const TRIES = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9];

export interface PlayerSpot { x: number; z: number; yaw: number }

export class GardenLife {
  readonly minds: Mind[];
  readonly ball: Ball = { active: false, x: 0, y: 0, z: 0, flying: false, owner: null };
  private ballFrom = { x: 0, z: 0 };
  private ballTo = { x: 0, z: 0 };
  private ballT = 0;
  t = 0;
  private greeted = false;
  /** lane/finish-p6 (sanctuary.careAnswerOn): the turn rate toward you while a creature attends to you; null = TURN_RATE (as before). */
  private careTurn: number | null = null;

  constructor(dwellers: readonly Dweller[], private readonly likes: (id: string) => boolean) {
    this.minds = dwellers.map((d, i) => {
      const [x, z] = this.spawnAt(d);
      const s: DwellerState = {
        id: d.id, x, y: creatureY(x, z), z, yaw: hash01(d.seed, 0, 9) * TWO_PI, act: 'idle', actSec: 0, speed: 0, emote: null,
        energy: 0.35 + 0.65 * hash01(d.seed, 0, 4), following: false, carrying: false,
      };
      return { d, s, tx: x, tz: z, wait: 0.5 + i * 0.4, n: 0, noticedAt: -1e9, bed: i % SLEEP_SPOTS.length, hasTarget: false, lingering: false, attendUntil: -1, raceYaw: 0 };
    });
  }

  get states(): DwellerState[] { return this.minds.map((m) => m.s); }
  mind(id: string): Mind | undefined { return this.minds.find((m) => m.d.id === id); }
  state(id: string): DwellerState | undefined { return this.mind(id)?.s; }

  private spawnAt(d: Dweller): [number, number] {
    for (let k = 0; k < 24; k++) {
      const a = hash01(d.seed, k, 1) * TWO_PI, r = Math.sqrt(hash01(d.seed, k, 2)) * d.home.r;
      const x = d.home.x + Math.cos(a) * r, z = d.home.z + Math.sin(a) * r;
      if (creatureCanStand(x, z)) return [x, z];
    }
    return [3, -3];
  }

  private setAct(m: Mind, act: Act, emote: Emote | null = null): void {
    m.s.act = act; m.s.actSec = 0; m.s.emote = emote;
  }

  private pickWander(m: Mind): void {
    const d = m.d;
    for (let k = 0; k < 12; k++) {
      m.n++;
      const a = hash01(d.seed, m.n, 1) * TWO_PI, r = Math.sqrt(hash01(d.seed, m.n, 2)) * d.home.r;
      const x = d.home.x + Math.cos(a) * r, z = d.home.z + Math.sin(a) * r;
      if (creatureCanStand(x, z)) { m.tx = x; m.tz = z; m.hasTarget = true; return; }
    }
    m.hasTarget = false;
  }

  /** Walk toward (tx, tz) at `speed`, steering round what it cannot stand on. Returns the distance left. */
  private walkTo(m: Mind, tx: number, tz: number, speed: number, dt: number, stopAt = 0.15): number {
    const s = m.s;
    const dx = tx - s.x, dz = tz - s.z, dist = Math.hypot(dx, dz);
    if (dist <= stopAt) { s.speed = 0; return dist; }
    const want = Math.atan2(dx, dz);
    const step = Math.min(dist - stopAt * 0.5, speed * dt);
    for (const off of TRIES) {
      const a = want + off;
      const nx = s.x + Math.sin(a) * step, nz = s.z + Math.cos(a) * step;
      if (!creatureCanStand(nx, nz)) continue;
      s.x = nx; s.z = nz; s.y = creatureY(nx, nz);
      s.yaw = turnToward(s.yaw, a, TURN_RATE * dt);
      s.speed = step / Math.max(1e-6, dt);
      return Math.hypot(tx - nx, tz - nz);
    }
    s.speed = 0;
    return dist;
  }

  private face(m: Mind, x: number, z: number, dt: number): void {
    const rate = this.careTurn !== null && this.attending(m) ? this.careTurn : TURN_RATE;
    m.s.yaw = turnToward(m.s.yaw, Math.atan2(x - m.s.x, z - m.s.z), rate * dt);
  }

  /** lane/finish-p6: busy with your care (or looking at you after a press it could not take). */
  private attending(m: Mind): boolean {
    const a = m.s.act;
    return a === 'eat' || a === 'pet' || a === 'refuse' || a === 'train' || (a === 'fetch' && m.s.actSec < 0.3) || m.attendUntil > this.t;
  }
  /** lane/finish-p6: is this creature attending to you now (the care answer's head look follows it)? */
  isAttending(id: string): boolean { const m = this.mind(id); return !!m && this.attending(m); }

  /** The meeting spot by the player: ahead and to the right, or the other side when that is not open ground. */
  private meetSpot(p: PlayerSpot): [number, number] {
    for (const side of [MEET_SIDE_M, -MEET_SIDE_M]) {
      const x = p.x + Math.sin(p.yaw) * MEET_AHEAD_M + Math.cos(p.yaw) * side;
      const z = p.z + Math.cos(p.yaw) * MEET_AHEAD_M - Math.sin(p.yaw) * side;
      if (creatureCanStand(x, z)) return [x, z];
    }
    return [p.x, p.z];
  }

  /** Back to idle by you after care: it stays and watches you a while (or follows, if called). */
  private linger(m: Mind): void {
    if (m.s.following) { this.setAct(m, 'follow'); return; }
    this.setAct(m, 'idle');
    m.wait = LINGER_SEC;
    m.lingering = true;
  }

  private busy(a: Act): boolean {
    return a === 'eat' || a === 'pet' || a === 'fetch' || a === 'bring' || a === 'happy' || a === 'refuse' || a === 'notice' || a === 'greet' || a === 'shy' || a === 'train';
  }

  // ── commands (the mode calls these after care.ts said yes) ──

  /** Toggle your partner following you. Returns the new state. */
  setFollow(id: string, on: boolean): boolean {
    const m = this.mind(id);
    if (!m) return false;
    m.s.following = on;
    if (on && (m.s.act === 'sleep' || m.s.act === 'toBed')) this.setAct(m, 'happy', 'heart');
    else if (!on && m.s.act === 'follow') this.setAct(m, 'idle');
    return m.s.following;
  }

  eat(id: string): void { const m = this.mind(id); if (m) this.setAct(m, 'eat'); }
  /** lane/finish-p6 (sanctuary.trainOn): a drill by you. */
  train(id: string): void {
    const m = this.mind(id);
    if (!m) return;
    if (m.s.act === 'sleep') m.s.energy = Math.max(m.s.energy, 0.6);
    this.setAct(m, 'train');
  }
  /** lane/finish-p6 (the care answer): stop and look at you for `sec` (a press it could not take). Never wakes a sleeper. */
  attend(id: string, sec: number): void {
    const m = this.mind(id);
    if (!m || m.s.act === 'sleep') return;
    m.attendUntil = this.t + sec;
  }
  refuse(id: string): void { const m = this.mind(id); if (m) this.setAct(m, 'refuse', 'full'); }
  pet(id: string): void {
    const m = this.mind(id);
    if (!m) return;
    if (m.s.act === 'sleep') m.s.energy = Math.max(m.s.energy, 0.6);   // woken by a pet: rested enough, and happy about it
    this.setAct(m, 'pet', 'heart');
  }

  /** Throw the ball from `p` along its yaw; `id` chases it. False when there is no clear spot to throw to. */
  play(id: string, p: PlayerSpot): boolean {
    const m = this.mind(id);
    if (!m) return false;
    for (const dist of [BALL_THROW_M, 5, 3.5]) {
      for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
        const a = p.yaw + off, x = p.x + Math.sin(a) * dist, z = p.z + Math.cos(a) * dist;
        if (!creatureCanStand(x, z)) continue;
        this.ballFrom = { x: p.x, z: p.z }; this.ballTo = { x, z }; this.ballT = 0;
        Object.assign(this.ball, { active: true, flying: true, x: p.x, y: 1.4, z: p.z, owner: null });
        if (m.s.act === 'sleep') m.s.energy = Math.max(m.s.energy, 0.6);
        this.setAct(m, 'fetch', 'notice');
        return true;
      }
    }
    return false;
  }

  // ── lane/sanctuary-finish (sanctuary.exhibitionsOn): the Garden run. The mode moves a runner; its own day waits until the run is over.

  /** Run to a start mark (x, z) and wait there facing `yaw`. Wakes a sleeper; the follow switch is kept for after the run. */
  raceGather(id: string, x: number, z: number, yaw: number): void {
    const m = this.mind(id);
    if (!m) return;
    if (m.s.act === 'sleep') m.s.energy = Math.max(m.s.energy, 0.6);
    m.tx = x; m.tz = z; m.raceYaw = yaw; m.lingering = false;
    this.setAct(m, 'toStart', 'notice');
  }
  /** On its start mark (and waiting there)? */
  raceReady(id: string): boolean {
    const m = this.mind(id);
    return !!m && (m.s.act === 'race' || (m.s.act === 'toStart' && Math.hypot(m.tx - m.s.x, m.tz - m.s.z) <= RACE_MARK_M));
  }
  /** Placed by the run (each frame): where it is on the course, the way it runs (turned toward at the run's own rate, so a bend is a
   *  turn and not a snap) and its pace for the stride. */
  racePlace(id: string, x: number, z: number, yaw: number, speed: number, dt: number): void {
    const m = this.mind(id);
    if (!m) return;
    if (m.s.act !== 'race') this.setAct(m, 'race');
    m.s.x = x; m.s.z = z; m.s.y = creatureY(x, z); m.s.speed = speed; m.s.emote = null;
    m.s.yaw = speed > 0 ? turnToward(m.s.yaw, yaw, TURN_RATE * 2 * dt) : turnToward(m.s.yaw, yaw, TURN_RATE * dt);
  }
  /** The run is over: the winner hops with a heart, the rest stay a while by the line, then go back to their day. */
  raceEnd(id: string, won: boolean): void {
    const m = this.mind(id);
    if (!m || (m.s.act !== 'race' && m.s.act !== 'toStart')) return;
    m.s.speed = 0;
    if (won) this.setAct(m, 'happy', 'heart'); else this.linger(m);
  }

  // ── the step ──

  step(dt: number, player: PlayerSpot, o: { noticeM: number; careTurn?: number | null }): void {
    this.t += dt;
    this.careTurn = o.careTurn ?? null;
    this.stepBall(dt);
    for (const m of this.minds) this.think(m, dt, player, o.noticeM);
    this.separate(player);
    this.greeted = true;
  }

  private stepBall(dt: number): void {
    const b = this.ball;
    if (!b.active) return;
    if (b.flying) {
      this.ballT += dt;
      const k = Math.min(1, this.ballT / BALL_FLIGHT_SEC);
      b.x = this.ballFrom.x + (this.ballTo.x - this.ballFrom.x) * k;
      b.z = this.ballFrom.z + (this.ballTo.z - this.ballFrom.z) * k;
      b.y = creatureY(b.x, b.z) + 0.15 + (1.25 * (1 - k)) + 2.2 * k * (1 - k) * 2;
      if (k >= 1) { b.flying = false; b.y = creatureY(b.x, b.z) + 0.15; }
    }
  }

  private think(m: Mind, dt: number, p: PlayerSpot, noticeM: number): void {
    const s = m.s, d = m.d;
    s.actSec += dt;
    const awake = s.act !== 'sleep';
    if (awake && !s.following) s.energy = Math.max(0, s.energy - ENERGY_DRAIN * dt * (s.speed > 0.2 ? 1.5 : 1));
    const toPlayer = Math.hypot(p.x - s.x, p.z - s.z);

    // your partner runs to meet you when you arrive
    if (!this.greeted && d.kind === 'partner') { m.noticedAt = this.t; this.setAct(m, 'greet', 'notice'); s.energy = Math.max(s.energy, 0.6); }

    switch (s.act) {
      case 'sleep':
        s.speed = 0; s.emote = 'sleep';
        s.energy = Math.min(1, s.energy + ENERGY_SLEEP_GAIN * dt);
        if (s.energy >= 1) this.setAct(m, 'idle');
        return;
      case 'toBed': {
        const [bx, bz] = SLEEP_SPOTS[m.bed];
        if (this.walkTo(m, bx, bz, d.walk, dt, 0.3) <= 0.3 || s.actSec > 40) this.setAct(m, 'sleep', 'sleep');
        return;
      }
      case 'notice':
        s.speed = 0; this.face(m, p.x, p.z, dt);
        if (s.actSec >= NOTICE_SEC) {
          if (this.likes(d.id)) this.setAct(m, 'greet');
          else this.setAct(m, 'shy', 'question');
        }
        return;
      case 'greet':
        if (s.actSec < 0.4 && d.kind === 'partner' && s.emote === 'notice') { s.speed = 0; this.face(m, p.x, p.z, dt); return; }
        s.emote = null;
        {
          const [gx, gz] = this.meetSpot(p);
          if (this.walkTo(m, gx, gz, d.run, dt, 0.3) <= 0.35 || Math.hypot(p.x - s.x, p.z - s.z) <= 0.9) { this.face(m, p.x, p.z, dt); this.setAct(m, 'happy', 'heart'); }
          else if (s.actSec > GREET_GIVE_UP_SEC) this.setAct(m, 'idle');
        }
        return;
      case 'shy':
        s.speed = 0; this.face(m, p.x, p.z, dt);
        if (s.actSec >= SHY_SEC) this.setAct(m, 'idle');
        return;
      case 'eat':
        s.speed = 0; this.face(m, p.x, p.z, dt);
        if (s.actSec >= EAT_SEC) this.setAct(m, 'happy', 'heart');
        return;
      case 'pet':
        s.speed = 0; this.face(m, p.x, p.z, dt);
        if (s.actSec >= PET_SEC) this.linger(m);
        return;
      case 'refuse':
        s.speed = 0;
        if (this.careTurn !== null) this.face(m, p.x, p.z, dt);   // lane/finish-p6: the answer looks at you while it says no
        if (s.actSec >= REFUSE_SEC) this.linger(m);
        return;
      case 'train':
        s.speed = 0; this.face(m, p.x, p.z, dt);
        if (s.actSec >= TRAIN_SEC) this.setAct(m, 'happy', 'heart');
        return;
      case 'toStart':   // lane/sanctuary-finish: to its mark on the start line, then wait there facing up the course
        if (this.walkTo(m, m.tx, m.tz, d.run, dt, RACE_MARK_M * 0.5) <= RACE_MARK_M) { s.speed = 0; s.emote = null; s.yaw = turnToward(s.yaw, m.raceYaw, TURN_RATE * dt); }
        return;
      case 'race':   // lane/sanctuary-finish: the mode places it (racePlace)
        return;
      case 'happy':
        s.speed = 0; this.face(m, p.x, p.z, dt);
        if (s.actSec >= HAPPY_SEC) this.linger(m);
        return;
      case 'fetch': {
        const b = this.ball;
        if (!b.active) { this.setAct(m, 'idle'); return; }
        if (s.actSec < 0.3) { s.speed = 0; this.face(m, b.x, b.z, dt); return; }
        s.emote = null;
        const left = this.walkTo(m, this.ballTo.x, this.ballTo.z, d.run, dt, 0.45);
        if (left <= 0.5 && !b.flying) { s.carrying = true; b.owner = d.id; this.setAct(m, 'bring'); }
        else if (s.actSec > 12) { b.active = false; this.setAct(m, 'idle'); }
        return;
      }
      case 'bring': {
        const b = this.ball;
        b.x = s.x + Math.sin(s.yaw) * 0.45; b.z = s.z + Math.cos(s.yaw) * 0.45; b.y = s.y + 0.45;
        const [bx2, bz2] = this.meetSpot(p);
        if (this.walkTo(m, bx2, bz2, d.run, dt, 0.3) <= 0.35 || s.actSec > 12) {
          s.carrying = false; b.active = false; b.owner = null;
          this.setAct(m, 'happy', 'heart');
        }
        return;
      }
      default: break;
    }

    // lane/finish-p6 (the care answer): a press it could not take — it stops and looks at you a moment
    if (this.careTurn !== null && m.attendUntil > this.t && !s.following) {
      s.speed = 0; this.face(m, p.x, p.z, dt);
      if (s.act === 'wander') this.setAct(m, 'idle');
      return;
    }

    // following (your partner, called)
    if (s.following) {
      if (s.act !== 'follow') this.setAct(m, 'follow');
      const sx = p.x + Math.cos(p.yaw) * FOLLOW_SIDE_M - Math.sin(p.yaw) * FOLLOW_BACK_M;
      const sz = p.z - Math.sin(p.yaw) * FOLLOW_SIDE_M - Math.cos(p.yaw) * FOLLOW_BACK_M;
      const far = Math.hypot(sx - s.x, sz - s.z) > FOLLOW_RUN_M;
      if (this.walkTo(m, sx, sz, far ? d.run : d.walk * 1.4, dt, 0.35) <= 0.35) this.face(m, p.x + Math.sin(p.yaw) * 4, p.z + Math.cos(p.yaw) * 4, dt);
      return;
    }

    // you came near: it notices you
    if (!m.lingering && toPlayer <= noticeM && this.t - m.noticedAt > NOTICE_AGAIN_SEC) {
      m.noticedAt = this.t;
      this.setAct(m, 'notice', 'notice');
      return;
    }

    // tired: to bed
    if (s.energy < TIRED_AT) { this.setAct(m, 'toBed'); return; }

    // on its own: wander, idle, sit
    if (s.act === 'wander') {
      if (!m.hasTarget || this.walkTo(m, m.tx, m.tz, d.walk, dt) <= 0.2 || s.actSec > 20) {
        const sit = hash01(d.seed, m.n, 5) < 0.3;
        m.wait = sit ? 3 + hash01(d.seed, m.n, 6) * 4 : 1.5 + hash01(d.seed, m.n, 3) * 3;
        this.setAct(m, sit ? 'sit' : 'idle');
      }
      return;
    }
    s.speed = 0;
    if (s.act !== 'idle' && s.act !== 'sit') this.setAct(m, 'idle');
    if (m.lingering) this.face(m, p.x, p.z, dt);
    m.wait -= dt;
    if (m.wait <= 0) { m.lingering = false; this.pickWander(m); this.setAct(m, 'wander'); }
  }

  /** Bodies keep a little room: from each other, and from you. Only onto ground a creature can stand on. */
  private separate(p: PlayerSpot): void {
    const ms = this.minds;
    for (let i = 0; i < ms.length; i++) {
      const a = ms[i].s;
      if (a.act === 'sleep' || a.act === 'race') continue;   // lane/sanctuary-finish: a runner keeps its lane
      const pd = Math.hypot(a.x - p.x, a.z - p.z);
      if (pd < PERSONAL_SPACE_M && pd > 1e-4) this.nudge(a, (a.x - p.x) / pd, (a.z - p.z) / pd, PERSONAL_SPACE_M - pd);
      for (let j = i + 1; j < ms.length; j++) {
        const b = ms[j].s;
        const dx = a.x - b.x, dz = a.z - b.z, dd = Math.hypot(dx, dz);
        if (dd < 0.75 && dd > 1e-4) {
          const k = (0.75 - dd) / 2;
          this.nudge(a, dx / dd, dz / dd, k);
          if (b.act !== 'sleep' && b.act !== 'race') this.nudge(b, -dx / dd, -dz / dd, k);
        }
      }
    }
  }

  private nudge(s: DwellerState, nx: number, nz: number, k: number): void {
    const x = s.x + nx * k, z = s.z + nz * k;
    if (creatureCanStand(x, z)) { s.x = x; s.z = z; s.y = creatureY(x, z); }
  }

  /** The nearest creature to (x, z) within r, or null. */
  nearest(x: number, z: number, r: number): DwellerState | null {
    let best: DwellerState | null = null, bd = r;
    for (const m of this.minds) {
      const d = Math.hypot(m.s.x - x, m.s.z - z);
      if (d <= bd) { bd = d; best = m.s; }
    }
    return best;
  }

  isAsleep(id: string): boolean { return this.state(id)?.act === 'sleep'; }
}
