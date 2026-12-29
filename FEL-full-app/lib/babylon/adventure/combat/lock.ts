/**
 * Lock-on (plan A2): pick by distance, screen-centre and line of sight; switch with a stick flick; break past 25 m or
 * out of sight for 1 s. A boss's weak points are lock candidates of their own (`LockTarget.part`), so locking onto a
 * part and flicking between parts is the same verb as switching enemies (the monster-slayer feel: lock the weak point).
 *
 * Pure: plain data in, a choice out. The lock is written by the combat system (A2 owns `actor.lock`).
 */

import type { ActorId, AdventureActor, AdventureWorld, LockTarget, Vec3 } from '../contracts';
import { LOCK } from './tuning';

/** A boss weak point, in the body's local frame (+x right, +y up, +z forward). */
export interface WeakPointRef { part: string; offset: Vec3 }

/** Who lists an actor's weak points (the combat system answers from its registered boss defs). */
export type PartsOf = (actor: AdventureActor) => readonly WeakPointRef[] | null;

export interface LockCandidate { actorId: ActorId; part?: string; x: number; y: number; z: number; dist: number; harmless?: boolean }

const wrap = (a: number): number => {
  let d = a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
};

/** Yaw from a to b (0 faces +z, +π/2 faces +x: the contract's left-handed axes). */
export const yawTo = (ax: number, az: number, bx: number, bz: number): number => Math.atan2(bx - ax, bz - az);

/** A local offset on a body facing `yaw`, in world space (forward = (sin, cos), right = (cos, −sin)). */
export function partWorld(body: Pick<AdventureActor, 'pos' | 'facingYaw'>, offset: Vec3, out: Vec3): Vec3 {
  const s = Math.sin(body.facingYaw), c = Math.cos(body.facingYaw);
  out.x = body.pos.x + offset.x * c + offset.z * s;
  out.y = body.pos.y + offset.y;
  out.z = body.pos.z - offset.x * s + offset.z * c;
  return out;
}

/** Is `other` something `self` may fight: another team, alive. */
export function isHostile(self: AdventureActor, other: AdventureActor): boolean {
  return other.id !== self.id && other.team !== self.team && other.stats.hp.cur > 0 && other.kind !== 'npc';
}

const EYE_A: Vec3 = { x: 0, y: 0, z: 0 }, EYE_B: Vec3 = { x: 0, y: 0, z: 0 };
/** The point a body is seen by. Two scratch points, so a sight check allocates nothing. */
const eye = (a: AdventureActor, out: Vec3 = EYE_A): Vec3 => { out.x = a.pos.x; out.y = a.pos.y + a.height * 0.6; out.z = a.pos.z; return out; };

/**
 * Every lockable point within `rangeM` and in sight: hostile bodies, and each boss weak point as its own candidate.
 * Called on a lock press or a flick (edges), where it may allocate; the soft lock passes its own `pool`.
 */
export function lockCandidates(self: AdventureActor, world: AdventureWorld, partsOf: PartsOf, rangeM: number = LOCK.acquireM,
  harmlessOf?: (id: ActorId) => boolean, pool?: LockCandidate[]): LockCandidate[] {
  // `pool`: a caller that asks several times a second keeps the list and its rows (combat.lockAim's soft lock)
  const out: LockCandidate[] = pool ?? []; let n = 0;
  const add = (actorId: ActorId, part: string | undefined, x: number, y: number, z: number, dist: number, harmless?: boolean): void => {
    const c = out[n];
    if (c) { c.actorId = actorId; c.part = part; c.x = x; c.y = y; c.z = z; c.dist = dist; c.harmless = harmless; }
    else out[n] = { actorId, part, x, y, z, dist, harmless };
    n++;
  };
  const from = eye(self);
  for (const o of world.near(self.pos, rangeM)) {
    if (!isHostile(self, o)) continue;
    const d = Math.hypot(o.pos.x - self.pos.x, o.pos.z - self.pos.z);
    if (d > rangeM) continue;
    const to = eye(o, EYE_B);
    if (!world.clear(from, to)) continue;
    add(o.id, undefined, o.pos.x, to.y, o.pos.z, d, harmlessOf?.(o.id));
    const parts = partsOf(o);
    if (parts) {
      for (const p of parts) {
        const w = partWorld(o, p.offset, { x: 0, y: 0, z: 0 });
        add(o.id, p.part, w.x, w.y, w.z, Math.hypot(w.x - self.pos.x, w.z - self.pos.z));
      }
    }
  }
  out.length = n;
  return out;
}

/** A press or a flick never takes an anchor (a rim, a light, a skitter) while a living foe is in reach; with none, it still may (the chasm's chain). */
export function foesFirst(cands: LockCandidate[], anchor: (id: ActorId) => boolean): LockCandidate[] {
  return cands.some((c) => !anchor(c.actorId)) ? cands.filter((c) => !anchor(c.actorId)) : cands;
}

/** The HUD's line for a lock: who, which part, and the health left. An anchor has no health to beat, so no number. */
export const lockLine = (t: Pick<AdventureActor, 'kind' | 'stats'>, part: string | undefined, anchor: boolean): string =>
  `${t.kind === 'boss' ? 'BOSS' : 'TARGET'}${part ? ` · ${part.toUpperCase()}` : ''}${anchor ? '' : ` ${Math.round(t.stats.hp.cur)}`}`;

/**
 * The best candidate for a fresh lock: the one nearest the screen centre (the camera's forward) and nearest the body,
 * among those on screen. With nothing on screen, the nearest anywhere in range (a lock press never does nothing when
 * an enemy is behind you; the camera then swings to it). −1 when there is nothing.
 */
export function pickLock(self: Pick<AdventureActor, 'pos'>, camYaw: number, cands: readonly LockCandidate[]): number {
  let best = -1, bestScore = Infinity, nearest = -1, nearestD = Infinity;
  for (let i = 0; i < cands.length; i++) {
    const c = cands[i];
    if (c.part) continue;   // a fresh lock takes the body; a flick reaches the parts
    const dist = c.dist + (c.harmless ? LOCK.harmlessM : 0);
    if (dist < nearestD) { nearestD = dist; nearest = i; }
    const ang = Math.abs(wrap(yawTo(self.pos.x, self.pos.z, c.x, c.z) - camYaw));
    if (ang > LOCK.acquireHalfAngleRad) continue;
    const score = dist * LOCK.distWeight + ang * LOCK.angleWeight;
    if (score < bestScore) { bestScore = score; best = i; }
  }
  return best >= 0 ? best : nearest;
}

/** What the player is asking for (combat.lockAim): where the stick is pushed (null = not), where the view looks, who is about to strike. */
export interface LockAsk { camYaw: number; pushYaw: number | null; dangerous: (id: ActorId) => boolean; onScreen: (x: number, z: number) => boolean; maxAngle?: number; maxDist?: number; skip?: ActorId | null; /** nobody pressed: the lock goes on by itself */ auto?: boolean; /** only these */ only?: (id: ActorId) => boolean }
/**
 * combat.lockAim: the enemy a player means. Pushing the stick at one says so; with the stick at rest it is the one looked at. Then what is
 * near, and what is about to hit. The nearest anywhere when nothing is in front (unless `maxAngle` says a lock may also be nothing). -1 = none.
 */
export function pickLockAim(self: Pick<AdventureActor, 'pos'>, ask: LockAsk, cands: readonly LockCandidate[]): number {
  const w = LOCK.aim, push = ask.pushYaw !== null, yaw = ask.pushYaw ?? ask.camYaw;
  let best = -1, bestS = Infinity, nearest = -1, nearestD = Infinity;
  for (let i = 0; i < cands.length; i++) {
    const c = cands[i];
    if (c.part || c.actorId === ask.skip || (ask.only && !ask.only(c.actorId)) || (ask.maxDist !== undefined && c.dist > ask.maxDist)) continue;
    const ang = c.dist < 0.4 ? 0 : Math.abs(wrap(yawTo(self.pos.x, self.pos.z, c.x, c.z) - yaw));
    if (ask.maxAngle !== undefined && ang > ask.maxAngle) continue;
    const extra = (c.harmless ? LOCK.harmlessM : 0) + (ask.onScreen(c.x, c.z) ? 0 : w.offScreenM) + (ask.auto && c.y - self.pos.y > w.highAboveM ? w.highM : 0) - (c.dist < w.parryM && ask.dangerous(c.actorId) ? w.dangerM : 0);
    if (c.dist + extra < nearestD) { nearestD = c.dist + extra; nearest = i; }
    if (ang > LOCK.acquireHalfAngleRad) continue;
    const s = push ? ang * w.pushAngle + c.dist * w.pushDist + extra * 0.5 : ang * w.viewAngle + c.dist * w.viewDist + extra;
    if (s < bestS) { bestS = s; best = i; }
  }
  return best >= 0 ? best : nearest;
}

/**
 * The next candidate in the flick's direction (+1 = to the right, −1 = to the left), measured as the turn from the
 * current lock around the body. Wraps: past the rightmost target the flick comes round to the leftmost. −1 when the
 * current lock is the only candidate.
 */
export function cycleLock(self: Pick<AdventureActor, 'pos'>, current: { x: number; z: number; actorId: ActorId; part?: string },
  dir: 1 | -1, cands: readonly LockCandidate[]): number {
  const base = yawTo(self.pos.x, self.pos.z, current.x, current.z);
  let best = -1, bestTurn = Infinity, wrapBest = -1, wrapTurn = -Infinity;
  for (let i = 0; i < cands.length; i++) {
    const c = cands[i];
    if (c.actorId === current.actorId && c.part === current.part) continue;
    let turn = wrap(yawTo(self.pos.x, self.pos.z, c.x, c.z) - base) * dir;
    // A part on the same body sits at almost the same bearing: order it by its distance so a flick still reaches it.
    if (Math.abs(turn) < 1e-3) turn = 1e-3 + c.dist * 1e-4;
    if (turn > 0 && turn < bestTurn) { bestTurn = turn; best = i; }
    if (turn <= 0 && -turn > wrapTurn) { wrapTurn = -turn; wrapBest = i; }
  }
  return best >= 0 ? best : wrapBest;
}

/** Where a lock points in the world (a part's world position, or the body's chest). Null when the target is gone. */
export function lockPoint(lock: LockTarget, world: AdventureWorld, partsOf: PartsOf, out: Vec3): Vec3 | null {
  const t = world.actors.get(lock.actorId);
  if (!t) return null;
  if (lock.part) {
    const parts = partsOf(t);
    const p = parts?.find((q) => q.part === lock.part);
    if (p) return partWorld(t, p.offset, out);
  }
  out.x = t.pos.x; out.y = t.pos.y + t.height * 0.6; out.z = t.pos.z;
  return out;
}

export type LockBreak = 'range' | 'sight' | 'gone' | null;

/**
 * Should a hard lock hold this tick? Breaks past `LOCK.breakM`, when the target is gone or down, or after
 * `LOCK.lostSightSec` out of sight. `lostSec` is the caller's accumulator (returned updated).
 */
export function lockHolds(self: AdventureActor, lock: LockTarget, world: AdventureWorld, lostSec: number, dt: number):
  { breakReason: LockBreak; lostSec: number } {
  const t = world.actors.get(lock.actorId);
  if (!t || t.stats.hp.cur <= 0) return { breakReason: 'gone', lostSec: 0 };
  const d = Math.hypot(t.pos.x - self.pos.x, t.pos.z - self.pos.z);
  if (d > LOCK.breakM) return { breakReason: 'range', lostSec: 0 };
  const seen = world.clear(eye(self), eye(t, EYE_B));
  const lost = seen ? 0 : lostSec + dt;
  if (lost >= LOCK.lostSightSec) return { breakReason: 'sight', lostSec: 0 };
  return { breakReason: null, lostSec: lost };
}
