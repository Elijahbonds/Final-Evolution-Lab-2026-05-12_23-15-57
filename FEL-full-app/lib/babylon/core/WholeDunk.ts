// WholeDunk — one of the owner's dunks as ONE continuous take, from the last stride to the end of the landing (lane/motion-dunks, 2026-12-25).
//
// WHY. The owner watched the rebuilt between-the-legs and said "It looks awkward". Its joints were his, but they were laid on the game's own
// jump: a 0.6 s move spread over 1.5 s, so he hung still with the ball out in front, came to the ring head-high to it, and stood there. Here
// the body and the way it travels come from the same take, and nothing in it is ever stretched. The WORLD slows down in the air instead:
// the player, the ball, the net and the crowd together, about full speed off the floor, slowest from under the leg to the top of the reach,
// full speed again for the slam, the fall and the landing.
//
// TWO CLOCKS. `life` is the take's own second. The flight clock the contest judges by (clipTime) runs in REAL seconds while this is on, so the
// slam's window is as long on the clock on the wall as it is today. The take meets the ring at one fixed moment, just after that window
// closes: a press anywhere in it is a slam that is already on its way.
import { bareBoneName } from '../anim/boneLookup';
import { SCAN_IRON } from '../anim/seenIron';
import { Matrix, Quaternion, TransformNode, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Animation, Skeleton } from '@babylonjs/core';
import type { CaptureClipData } from '../anim/captureClip';

export { WHOLE_DUNK_ON, WHOLE_SCOOP_ON } from './DunkAssist';

/** The moments of a take, in its own seconds (life speed). */
export interface WholeTake {
  clip: string;
  /** The trick (DunkSystem AIR_TRICKS) this take is. */
  trick: string;
  /** The second of the capture the clip starts at: every other number here is a capture second, as in the video. */
  t0: number;
  /** The feet leave the floor (a call in the air goes over to the take here) · the slowest part begins and ends · the ball
   *  meets the ring · the feet are down · the take ends. */
  off: number; slowFrom: number; slowTo: number; ring: number; down: number; end: number;
  /** Which hand has the ball from each second on (the owner's own hands). */
  ball: readonly (readonly [number, 'Left' | 'Right'])[];
  /** Off a lob: the moment both hands meet the ball. */
  meet?: number;
  /** Both hands stay on the ball, floor to ring: it sits between the palms. */
  both?: boolean;
  /** The ground today's jump had over the take is given up all the way to the ring (else by slowTo): his ball comes up late, so he must still be coming in. */
  giveToRing?: boolean;
}
export const BETWEEN_LEGS: WholeTake = { clip: 'dunk_whole_between_legs', trick: 'betweenlegs', t0: 0.2, off: 0.71, slowFrom: 0.92, slowTo: 1.2, ring: 1.335, down: 1.66, end: 2.06, ball: [[0, 'Right'], [0.79, 'Left'], [1.02, 'Right']] };

/** The contest's 360 as the owner's 360 scoop off the dribble: the ball swung down behind him and up the far side as he turns, one hand over the top.
 *  Its landing is his own from the between-the-legs (his clip is cut at the first foot down). */
export const SCOOP_360: WholeTake = { clip: 'dunk_whole_scoop', trick: 'spin360', t0: 0.02, off: 0.538, slowFrom: 0.7, slowTo: 1.06, ring: 1.158, down: 1.355, end: 1.76, ball: [[0, 'Right']] };
/** The 360 scoop off ONE foot (`anim.spinBodyOn`): his own one-foot take-off from another of his clips, the long last step, the plant of 0.21 s and the free knee driven
 *  to the hips, joined in the first tenths after it into the scoop's body. Same height and same distance from the ring in both, so every second is the scoop's. */
export const SCOOP_ONE: WholeTake = { ...SCOOP_360, clip: 'dunk_whole_scoop_one' };
/** The 360 scoop off a lob, as the owner did it: both hands meet the ball in the push, a tenth of a second BEFORE the feet leave the floor (the game's own
 *  lobs are caught at 0.62 s, near the top). It is gone over to in the crouch, LOB_SCOOP_LEAD before its first picture. */
export const SCOOP_LOB: WholeTake = { clip: 'dunk_whole_lob_scoop', trick: 'spin360', t0: 0, off: 0.154, slowFrom: 0.3, slowTo: 0.63, ring: 0.73, down: 0.99, end: 1.4, ball: [[0, 'Right']], meet: 0.055 };
/** Knob `anim.wholeLobScoopOn`: 1 = the 360 called while a lob is in the air is that take, and that ball is met early. It needs `anim.wholeDunkOn`. (new, off) */
export const WHOLE_LOB_SCOOP_ON = 0;
/** AUT 360: the owner's two-handed 360 off two feet, both hands on the ball up into the ring. */
export const AUT_TAKE: WholeTake = { clip: 'dunk_whole_aut_360', trick: 'aut360', t0: 0, off: 0.343, slowFrom: 0.5, slowTo: 0.68, ring: 0.867, down: 1.19, end: 1.6, ball: [[0, 'Right']], both: true, giveToRing: true };
/** Knob `anim.wholeAutOn`: 1 = the 360 called with the stick up (the two-hand slam's) is AUT 360. It needs `anim.wholeDunkOn`. (new, off: the owner has not seen it) */
export const WHOLE_AUT_ON = 0;
/** Seconds before the take's first picture that he starts over to it · the call is refused when less than this is left to meet the ball. (new, on trial) */
export const LOB_SCOOP_LEAD = 0.08, LOB_SCOOP_MIN_FLIGHT = 0.3;
/** Seconds after the take-off line at which the ball is met: the run-in take joined at `life`, then this one's crouch. */
export const lobMeetSec = (run: WholeTake, lob: WholeTake, life: number): number => Math.max(0, run.off - life - (lob.off - (lob.meet ?? 0)));

/** A run comes in straight at the ring and the take a little from the side: how much of that sideways gap is left at `life` (1 .. 0). It is closed in the air, at an even speed: it was
 *  closed while his feet were planted, and they slid 0.6 m across the floor. It starts as he leaves the floor (0.06 s before) and is gone before his body reaches the net. */
export function sideLeft(t: WholeTake, life: number): number {
  const a = t.off - 0.06, b = t.slowTo - 0.06, i = 0.1, o = 0.12, x = Math.min(b - a, Math.max(0, life - a)), all = b - a - (i + o) / 2, end = b - a - o;
  return 1 - (x < i ? (x * x) / (2 * i) : x < end ? x - i / 2 : all - (b - a - x) ** 2 / (2 * o)) / all;
}

/** How much of what today's jump had over the take is still there at `life`, a call at `from` (1 .. 0). */
export function gapLeft(t: WholeTake, from: number, life: number): number {
  const u = Math.min(1, Math.max(0, (life - from) / ((t.giveToRing ? t.ring : t.slowTo) - from))); return t.giveToRing ? (1 - u) ** 1.2 : 1 - u * u * (3 - 2 * u);
}
/** The arms and the hips by their node's name, the suffix of a spawned body included (anim/matchNames.test.ts). */
export const WHOLE_ARM_RE = /(Shoulder|Arm|Hand)(_|$)/, WHOLE_HIPS_RE = /(^|:)Hips(_|$)/;
const ease = (u: number): number => { const x = Math.min(1, Math.max(0, u)); return x * x * (3 - 2 * x); };
/** How fast the world runs at `life` (1 = real speed), with the slowest part at `min`. */
export function worldRate(t: WholeTake, life: number, min: number): number {
  if (life <= t.off || life >= t.ring) return 1;
  if (life < t.slowFrom) return 1 + (min - 1) * ease((life - t.off) / (t.slowFrom - t.off));
  if (life <= t.slowTo) return min;
  return min + (1 - min) * ease((life - t.slowTo) / (t.ring - t.slowTo));
}
/** Real seconds the take needs from `a` to `b`. */
export function realSecs(t: WholeTake, a: number, b: number, min: number): number {
  const n = 200, d = (b - a) / n; let s = 0; for (let i = 0; i < n; i++) s += d / worldRate(t, a + (i + 0.5) * d, min); return s;
}
/** The world is never slower than this in the air. (new, on trial) */
export const SLOWEST = 0.3;
/** The slowest rate that brings the ball to the ring `real` seconds after `from`. */
export function slowFor(t: WholeTake, from: number, real: number): number {
  let lo = SLOWEST, hi = 1; if (realSecs(t, from, t.ring, lo) <= real) return lo; if (realSecs(t, from, t.ring, hi) >= real) return hi;
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (realSecs(t, from, t.ring, m) > real) lo = m; else hi = m; } return (lo + hi) / 2;
}
/** Where on the take the run meets it: the last second at which his hips are still `dist` metres short of the ring. */
export function joinAt(t: WholeTake, way: readonly number[], fps: number, dist: number): number {
  const last = Math.floor((t.off - 0.2 - t.t0) * fps); let k = 0; while (k < last && -way[k * 3 + 2] / 1000 > dist) k++;
  if (k === 0) return t.t0; const a = -way[k * 3 - 1] / 1000, b = -way[k * 3 + 2] / 1000; return t.t0 + (k - (a > b ? Math.min(1, Math.max(0, (dist - b) / (a - b))) : 0)) / fps;
}

/** The flight's camera while a take plays: today's rim cut (dunkCamFraming RIM_CUT_OFFSET: 2.9, 1.15 up, 1.9 off the ring, aim 1.5) lost his feet and
 *  half the pass under the leg off the bottom of the picture. The same side and the same height, 1.2 m further back and aimed 1 m lower: from the
 *  cut to the landing the ball, both shoes and the ring stay inside 90 % of the picture (measured on the take, 16:9). Upright phones: 2.6 m back. */
export const WHOLE_CAM = { wide: { backM: 1.2, y: 1.15, aimH: 0.5 }, upright: { backM: 2.6, y: 1.5, aimH: 0.6 } } as const;
export function wholeCamSpot(rim: { x: number; z: number }, off: { x: number; z: number }, aspect: number): { at: { x: number; y: number; z: number }; aimH: number } {
  const c = aspect > 0 && aspect < 1 ? WHOLE_CAM.upright : WHOLE_CAM.wide, l = Math.hypot(off.x, off.z), k = (l + c.backM) / l;
  return { at: { x: rim.x + off.x * k, y: c.y, z: rim.z + off.z * k }, aimH: c.aimH };
}
/** The scanned hoop's iron as it stands in the game, centre to the middle of the bar (m): the one number for it, anim/seenIron SCAN_IRON. A hang
 *  holds this iron. (It read 0.296 here before: that fit had the net's collar in it.) */
export const SCAN_RING_M = SCAN_IRON.r;
/** The slam's ball off the floor: this high at most (m, its middle: about a man's waist), then as any ball. Thrown down at up to 12 m/s it came
 *  back through the net to 5 m. */
export const SLAM_BOUNCE_M = 1.0;
export const slamBounceMps = (ballR: number): number => Math.sqrt(2 * 9.81 * (SLAM_BOUNCE_M - ballR));
/** A one-hand hang (rad): how far the chest leans off the hand he hangs by, how steeply that collarbone stands, and how far each thigh may stand
 *  off the straight line down (the hanging side, the free side). */
export const HANG_LEAN = 0.3, HANG_SHRUG = 0.8, HANG_THIGH = [0.12, 0.32] as const;
/** Where in a celebration a man still in his crouch comes in (s): the roar stands up first and sinks again, and after a landing that is a second dip. */
export const CELEB_FROM_CROUCH: Readonly<Record<string, number>> = { dunk_celeb_roar: 0.45 };

/** A take on a body: its pose and its way at any second of it, blended over whatever the clips have put there. */
export class WholeBody {
  private readonly rows: { n: TransformNode; a: Animation; arm: boolean }[] = [];
  private readonly base: Quaternion[] = []; private readonly hipBase = new Vector3(); private wrote = false;
  private readonly hips: TransformNode; private readonly inv = new Matrix();
  /** The ball's place against the ring at the moment they meet is the take's; this brings it exactly there (m: left, up, onward). */
  readonly nudge = new Vector3();
  constructor(readonly take: WholeTake, readonly data: CaptureClipData, group: AnimationGroup, hips: TransformNode) {
    this.hips = hips;
    for (const t of group.targetedAnimations) if (t.animation.targetProperty === 'rotationQuaternion') { this.rows.push({ n: t.target as TransformNode, a: t.animation, arm: WHOLE_ARM_RE.test((t.target as TransformNode).name) }); this.base.push(new Quaternion()); }
  }
  /** The hips' way at `life`: left, up, onward (m), the ring's middle at 0, 0. */
  way(life: number, out: Vector3): Vector3 {
    const w = this.data.way!, n = w.length / 3, f = Math.min(n - 1.001, Math.max(0, (life - this.take.t0) * this.data.fps)), i = Math.floor(f), u = f - i, at = (k: number, c: number) => w[Math.min(n - 1, Math.max(0, k)) * 3 + c] / 1000;
    const v = (c: number): number => { const p0 = at(i - 1, c), p1 = at(i, c), p2 = at(i + 1, c), p3 = at(i + 2, c); return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u); };
    const k = ease((life - this.take.off) / (this.take.ring - this.take.off)), d = Math.min(1, Math.max(0, (life - this.take.ring) / (this.take.down - this.take.ring))), up = k * (1 - d * d);   // the lift comes in over the whole rise and goes as a fall does: a smooth-step back down was a second, harder pull (16 m/s2)
    return out.set(v(0) + this.nudge.x * k, v(1) + this.nudge.y * up, v(2) + this.nudge.z * k);
  }
  /** The bones as the clips left them, put back before the clips run again: nothing this writes is ever read as a clip's. */
  restore(): void {
    if (!this.wrote) return; this.wrote = false;
    this.rows.forEach((r, i) => r.n.rotationQuaternion!.copyFrom(this.base[i])); this.hips.position.copyFrom(this.hipBase);
  }
  private readonly q = new Quaternion();
  /** The take's pose at `life`, `w` of the way over the clips' pose; `at` = where the hips are in the world (null = where the clips have
   *  them); `arm` = the same as `w` for the arms (the run's ball hand has further to come than its feet). */
  pose(life: number, w: number, at: Vector3 | null, arm = w): void {
    const fps = this.rows[0].a.framePerSecond, f = Math.max(0, Math.min(this.take.end - this.take.t0, life - this.take.t0)) * fps;
    if (!this.wrote) { this.rows.forEach((r, i) => this.base[i].copyFrom(r.n.rotationQuaternion!)); this.hipBase.copyFrom(this.hips.position); this.wrote = true; }
    for (const r of this.rows) { this.q.copyFrom(r.a.evaluate(f) as Quaternion); Quaternion.SlerpToRef(r.n.rotationQuaternion!, this.q, r.arm ? arm : w, r.n.rotationQuaternion!); }
    const p = this.hips.parent as TransformNode; p.computeWorldMatrix(true);
    if (at) { p.getWorldMatrix().invertToRef(this.inv); Vector3.TransformCoordinatesToRef(at, this.inv, this.at2); Vector3.LerpToRef(this.hips.position, this.at2, w, this.hips.position); }
    this.refresh(this.hips);
  }
  private readonly at2 = new Vector3();
  /** A ONE-HAND HANG, `k` of the way over the clips' pose: the slam's clip leaves his chest leaning AWAY from the hand on the iron, so the
   *  shoulder he hangs by sat 15 cm under the free one and his head stood up in the net beside a crumpled shoulder. Hung from one hand, the
   *  shoulder line rises to that hand, the shoulder comes up by the ear and the hips hang under the grip. Turns the body as one piece about the
   *  hips (which way he faces is kept), lifts the one collarbone, and lets the thighs down with gravity. `up` = which way he hangs (world: up,
   *  or the swing's own). The caller has the shoulder under the grip. */
  hang(k: number, side: 'Left' | 'Right', up: Vector3): void {
    if (k <= 0) return; const j = this.joints; if (!j) return;
    if (!this.wrote) { this.rows.forEach((r, i) => this.base[i].copyFrom(r.n.rotationQuaternion!)); this.hipBase.copyFrom(this.hips.position); this.wrote = true; }
    this.refresh(this.hips);
    const p = (n: TransformNode): Vector3 => n.getAbsolutePosition(), own = side === 'Left' ? j.Left : j.Right, other = side === 'Left' ? j.Right : j.Left;
    const frame = (across: Vector3, u: Vector3): Quaternion => { const y = u.normalizeToNew(), x = across.subtract(y.scale(Vector3.Dot(across, y))).normalize(); return Quaternion.RotationQuaternionFromAxis(x, y, Vector3.Cross(x, y)); };
    const chest = p(own.collar).add(p(other.collar)).scaleInPlace(0.5), across = p(own.collar).subtract(p(other.collar)), level = across.subtract(up.scale(Vector3.Dot(across, up))); if (level.lengthSquared() < 1e-6) return; level.normalize();
    const lean = Math.tan(HANG_LEAN), want = up.subtract(level.scale(lean)), now = frame(across, chest.subtract(p(this.hips))), then = frame(level, want);
    this.turn(this.hips, then.multiply(Quaternion.Inverse(now)), k);
    { const d = p(own.arm).subtract(p(own.collar)).normalize(), rise = Math.asin(Math.min(1, Math.max(-1, Vector3.Dot(d, up)))); this.turn(own.collar, Quaternion.RotationAxis(Vector3.Cross(d, up).normalize(), HANG_SHRUG - rise), k); }
    for (const s of [own, other]) { const d = p(s.knee).subtract(p(s.thigh)).normalize(), down = up.scale(-1), a = Math.acos(Math.min(1, Math.max(-1, Vector3.Dot(d, down)))), room = s === own ? HANG_THIGH[0] : HANG_THIGH[1]; if (a > room) this.turn(s.thigh, Quaternion.RotationAxis(Vector3.Cross(d, down).normalize(), a - room), k); }
  }
  /** The head leans `rad` off a post at `from` as he goes past it: the neck alone, sideways to where it stands, the turn of the body as it is. After pose(). */
  headAside(rad: number, from: Vector3): void {
    const neck = this.neck ??= this.rows.find((r) => bareBoneName(r.n.name) === 'Neck')?.n ?? null; if (!neck || rad < 1e-3) return;
    const at = neck.getAbsolutePosition(), away = new Vector3(at.x - from.x, 0, at.z - from.z); if (away.lengthSquared() < 1e-4) return;
    this.turn(neck, Quaternion.RotationAxis(Vector3.Cross(Vector3.Up(), away).normalize(), rad), 1);
  }
  private neck: TransformNode | null | undefined;
  /** Turns a bone by `q` in the world, `k` of the way. The spawned bodies hang under a mirrored root, so the turn goes into the parent's space
   *  through its matrix: the axis with it, the sense the other way round in a mirror. */
  private turn(n: TransformNode, q: Quaternion, k: number): void {
    const m = (n.parent as TransformNode).getWorldMatrix(); m.invertToRef(this.inv);
    const part = Quaternion.Slerp(Quaternion.Identity(), q, k), v = new Vector3(part.x, part.y, part.z), s = v.length(); if (s < 1e-7) return;
    const a = Vector3.TransformNormal(v, this.inv).normalize().scaleInPlace(m.determinant() < 0 ? -s : s);
    n.rotationQuaternion!.copyFrom(new Quaternion(a.x, a.y, a.z, part.w).multiply(n.rotationQuaternion!)); this.refresh(n);
  }
  private get joints(): Record<'Left' | 'Right', { collar: TransformNode; arm: TransformNode; thigh: TransformNode; knee: TransformNode }> | null {
    if (this.found !== undefined) return this.found;
    const of = (b: string) => this.rows.find((r) => bareBoneName(r.n.name) === b)?.n, one = (s: string) => { const collar = of(`${s}Shoulder`), arm = of(`${s}Arm`), thigh = of(`${s}UpLeg`), knee = of(`${s}Leg`); return collar && arm && thigh && knee ? { collar, arm, thigh, knee } : null; };
    const Left = one('Left'), Right = one('Right'); return (this.found = Left && Right ? { Left, Right } : null);
  }
  private found: Record<'Left' | 'Right', { collar: TransformNode; arm: TransformNode; thigh: TransformNode; knee: TransformNode }> | null | undefined;
  private refresh(n: TransformNode): void { n.computeWorldMatrix(true); for (const c of n.getChildTransformNodes(true)) this.refresh(c); }
}
export function wholeBody(sk: Skeleton, take: WholeTake, data: CaptureClipData | undefined, group: AnimationGroup | undefined): WholeBody | null {
  const hips = sk.bones.map((b) => b.getTransformNode()).find((n) => n && WHOLE_HIPS_RE.test(n.name)) as TransformNode | undefined;
  return data?.way && group && hips?.parent ? new WholeBody(take, data, group, hips) : null;
}
