/**
 * HOW A SCULPTED MONSTER MOVES (lane/monster-bar): which of its clips plays, how far in, from what the fight says. Pure: no scene, no clock of its own.
 *
 * The fight owns every number. A wind-up shows the clip at the fight's own place in the wind-up (`t01`), so the blow lands on the clip's blow
 * whatever the frame rate; the strike and the recovery run on from there in seconds. The walk is paced by the ground covered, never by time,
 * so a planted foot stays where it was put. Nothing here is read by the simulation.
 */

/** A clip as numbers: 30 frames a second, for each bone a turn (x y z w), a place and a size. */
export interface Clip { name: string; frames: number; sec: number; bones: number; data: Float32Array }
export const CLIP_FPS = 30;
/** Numbers a bone a frame: quaternion 4, position 3, scale 3. */
export const STRIDE = 10;

/** What the fight says this frame. */
export interface MotionInput {
  dt: number;
  /** Ground speed (m/s) and how fast the body turns (rad/s). */
  speed: number;
  turn: number;
  hp: number;
  stunned: boolean;
  /** Thrown up off its feet. A body with an `air` clip hangs in it and comes down in `land`. */
  air?: boolean;
  /** False while the player is still too far to see it get up: it lies as a heap until then. Left out = near. */
  near?: boolean;
  tell: { attackId: string; phase: 'windup' | 'strike'; t01: number; tellSec?: number } | null;
}
/** What to draw: the main clip (or the stand and the walk mixed), the flinch over it. */
export interface MotionOut {
  clip: string; t: number;
  /** 0..1 of the walk in the stand, when `clip` is the stand. */
  walk: number; walkT: number;
  /** Seconds into the flinch, or -1. */
  hitT: number;
  /** Set on the frame the clip changed: ease out of the last picture over this many seconds. */
  fade: number;
  /** Moments that happened this frame: `rise` (it has stood up), `land` (a blow met the ground), `slam` (thrown up, it came down), `fall` (it sat down for good). */
  moments: string[];
}
export interface MotionSpec {
  /** The fight's attack id → the clip, the wind-up's length in it (s), when the blow lands (s; 0 = no mark). */
  attacks: Readonly<Record<string, { plays: string; tell: number; land: number }>>;
  /** Metres the body covers in one turn of its walk clip. */
  strideM: number;
  /** When in the arrival it has risen, and in the defeat it has sat down. */
  riseAt: number; fallAt: number;
  sec: Readonly<Record<string, number>>;
}

/** The seconds one picture takes to ease into the next. [new, this lane; looks only] */
export const FADE = { attack: 0.10, open: 0.22, stand: 0.28, wake: 0.18, defeat: 0.12, air: 0.07, slam: 0.05 } as const;
/** Speed at which the walk is all walk, and turning on the spot counts as this many m/s a rad/s. [new, this lane; looks only] */
export const WALK_FULL_MPS = 0.9, TURN_AS_MPS = 0.35;

export class MonsterMotion {
  readonly out: MotionOut = { clip: 'wake', t: 0, walk: 0, walkT: 0, hitT: -1, fade: 0, moments: [] };
  private hp = NaN;
  private idleT = 0;
  private walk = 0;
  private attack: { id: string; struck: boolean } | null = null;
  /** `seed` 0..1: where in its stand it starts, so several of a kind are not in step. */
  constructor(private readonly spec: MotionSpec, seed = 0) { this.idleT = seed * (spec.sec.idle ?? 4); }

  private to(clip: string, t: number, fade: number): void { this.out.clip = clip; this.out.t = t; this.out.fade = fade; }
  private mark(clip: string, at: number, before: number, what: string): void { if (this.out.clip === clip && at > 0 && before < at && this.out.t >= at) this.out.moments.push(what); }

  step(i: MotionInput): MotionOut {
    const o = this.out, s = this.spec, before = o.t;
    o.fade = 0; o.moments.length = 0;
    if (i.hp < this.hp - 1e-6 && i.hp > 0) { if (o.hitT < 0 || o.hitT > 0.25) o.hitT = 0; } else if (o.hitT >= 0) { o.hitT += i.dt; if (o.hitT > (s.sec.hit ?? 0.5)) o.hitT = -1; }
    this.hp = i.hp;
    this.idleT = (this.idleT + i.dt) % (s.sec.idle ?? 4);
    const pace = i.speed + Math.min(Math.abs(i.turn) * TURN_AS_MPS, 0.6);
    this.walk += (Math.min(1, pace / WALK_FULL_MPS) - this.walk) * (1 - Math.exp(-9 * i.dt));
    o.walk = this.walk < 0.01 ? 0 : this.walk;
    o.walkT = (o.walkT + (pace * i.dt / s.strideM) * s.sec.move) % s.sec.move;

    if (!(i.hp > 0)) {
      if (o.clip !== 'defeat') { this.to('defeat', 0, FADE.defeat); o.hitT = -1; } else { o.t = Math.min(o.t + i.dt, s.sec.defeat); this.mark('defeat', s.fallAt, before, 'fall'); }
      return o;
    }
    if (s.sec.air && i.air) { this.attack = null; if (o.clip !== 'air') this.to('air', 0, FADE.air); else o.t = Math.min(o.t + i.dt, s.sec.air); return o; }
    if (o.clip === 'air') { this.to('land', 0, FADE.slam); o.moments.push('slam'); return o; }
    const a = i.tell ? s.attacks[i.tell.attackId] : undefined;
    if (i.tell && a) {
      const fresh = !this.attack || this.attack.id !== i.tell.attackId || o.clip !== a.plays || (i.tell.phase === 'windup' && (this.attack.struck || i.tell.t01 * a.tell < o.t - 0.05));
      if (i.tell.phase === 'windup') { if (fresh) this.to(a.plays, i.tell.t01 * a.tell, FADE.attack); else o.t = i.tell.t01 * a.tell; this.attack = { id: i.tell.attackId, struck: false }; }
      else { if (fresh) this.to(a.plays, a.tell, FADE.attack); else o.t = this.attack!.struck ? o.t + i.dt : Math.max(o.t, a.tell); this.attack = { id: i.tell.attackId, struck: true }; if (!fresh) this.mark(a.plays, a.land, before, 'land'); }
      return o;
    }
    if (o.clip === 'land' && !(i.tell && a)) { o.t += i.dt; if (o.t < s.sec.land) return o; }   // it gathers itself before anything but a blow of its own
    if (i.stunned) { this.attack = null; if (o.clip !== 'open') this.to('open', 0, FADE.open); else o.t = (o.t + i.dt) % s.sec.open; return o; }
    if (this.attack) {                                  // the blow is spent: it gathers itself, unless the wind-up was broken
      const c = s.attacks[this.attack.id];
      if (this.attack.struck && o.clip === c.plays && o.t < s.sec[c.plays]) { o.t += i.dt; this.mark(c.plays, c.land, before, 'land'); if (o.t < s.sec[c.plays]) return o; }
      this.attack = null; this.to('idle', this.idleT, FADE.stand); return o;
    }
    if (o.clip === 'wake') {                            // it gets up once, and walks off out of it if the fight will not wait
      if (o.t <= 0 && i.near === false && i.speed < 0.1 && o.hitT < 0) return o;
      o.t += i.dt; this.mark('wake', s.riseAt, before, 'rise');
      if (o.t >= s.sec.wake || (o.t > s.riseAt + 0.2 && i.speed > 0.5)) this.to('idle', this.idleT, FADE.stand);
      return o;
    }
    if (o.clip !== 'idle') this.to('idle', this.idleT, FADE.stand); else o.t = this.idleT;
    return o;
  }
}

const Q = new Float32Array(4);
/** The clip at `t` seconds into `out` (bones × STRIDE): two frames mixed. `loop` runs its end into its start. */
export function sampleClip(c: Clip, t: number, out: Float32Array, loop = false): void {
  const last = c.frames - 1, f = loop ? (((t * CLIP_FPS) % last) + last) % last : Math.min(Math.max(t * CLIP_FPS, 0), last), i = Math.min(Math.floor(f), last - 1), k = f - i, n = c.bones * STRIDE, a = i * n, b = a + n, d = c.data;
  for (let p = 0; p < n; p += STRIDE) {
    mixQuat(d, a + p, d, b + p, k, out, p);
    for (let q = 4; q < STRIDE; q++) out[p + q] = d[a + p + q] + (d[b + p + q] - d[a + p + q]) * k;
  }
}
/** Two turns mixed the short way round, made one long again. */
export function mixQuat(A: Float32Array, a: number, B: Float32Array, b: number, k: number, out: Float32Array, o: number): void {
  const s = A[a] * B[b] + A[a + 1] * B[b + 1] + A[a + 2] * B[b + 2] + A[a + 3] * B[b + 3] < 0 ? -k : k; let l = 0;
  for (let q = 0; q < 4; q++) { Q[q] = A[a + q] * (1 - k) + B[b + q] * s; l += Q[q] * Q[q]; }
  l = 1 / Math.sqrt(l || 1); for (let q = 0; q < 4; q++) out[o + q] = Q[q] * l;
}
/** `into` moved toward `from` by `k` (0 leaves it). */
export function mixPose(into: Float32Array, from: Float32Array, k: number): void {
  if (k <= 0) return;
  for (let p = 0; p < into.length; p += STRIDE) { mixQuat(into, p, from, p, k, into, p); for (let q = 4; q < STRIDE; q++) into[p + q] += (from[p + q] - into[p + q]) * k; }
}
/** The flinch laid over a pose: its turns after the pose's own, its shifts from the rest place added, its sizes multiplied. */
export function addPose(into: Float32Array, hit: Float32Array, rest: Float32Array): void {
  for (let p = 0; p < into.length; p += STRIDE) {
    const ax = into[p], ay = into[p + 1], az = into[p + 2], aw = into[p + 3], bx = hit[p], by = hit[p + 1], bz = hit[p + 2], bw = hit[p + 3];
    into[p] = aw * bx + ax * bw + ay * bz - az * by; into[p + 1] = aw * by - ax * bz + ay * bw + az * bx; into[p + 2] = aw * bz + ax * by - ay * bx + az * bw; into[p + 3] = aw * bw - ax * bx - ay * by - az * bz;
    for (let q = 4; q < 7; q++) into[p + q] += hit[p + q] - rest[p + q];
    for (let q = 7; q < STRIDE; q++) into[p + q] *= hit[p + q];
  }
}
/** A blink's lid, 1 open: two quick closings now and then, never on a beat. */
export function lidAt(t: number, seed = 0): number {
  const cell = Math.floor(t / 3.1), r = Math.abs(Math.sin((cell + 1 + seed) * 78.233) * 43758.5453) % 1, at = 0.4 + r * 2.1, twice = r > 0.72 ? 0.26 : -9, u = t - cell * 3.1;
  const shut = (c: number) => Math.max(0, 1 - Math.abs(u - c) / 0.085);
  return 1 - 0.94 * Math.max(shut(at), shut(at + twice));
}
