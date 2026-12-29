/**
 * QUALITY PASS 17 (audit Phase 13, middle third: "posture and shield breaks, knockback and ring-outs, light-burst KOs"; built
 * 2026-12-23). The pure rules of the fight's win conditions, in one file, so the damage pipeline (damage.ts), the system
 * (index.ts, ringStep.ts), the view (view.ts) and the HUD (hud.ts) read one table. Pure: no Babylon, no clock, no randomness.
 *
 * EVERY PART IS A SWITCH (combat/winSwitches.ts, feel knobs "Adventure · win conditions (pass 17)"), and all ship 0. A switch
 * at 0 is the fight as it was before this pass.
 *
 *   POSTURE (advWin.posture)   every fighter has a posture meter that FILLS: a guarded hit fills the guard's, a parry fills
 *       the attacker's, a clean hit fills a little of the target's. Left alone for a beat it drains (not while the guard is
 *       held: a held guard is pressure, not rest). Full = the posture BREAKS: the fighter is OPEN for `postureBreakSec()`, a
 *       stagger on the reaction clip the fight already has. A fighter who has just been opened cannot be opened again for
 *       `POSTURE.safeSec` after the window, so a stagger never chains into a stagger.
 *   AURA (advWin.shield)       a foe the data gives an aura (combat/rings.ts WIN_FOES) loses aura, not health, until the aura
 *       is gone; the hit that empties it opens the foe. `HitSpec.shieldMult` (damage.ts) is the element weakness input: a
 *       plain multiplier on the aura a hit removes, 1 unless the caller sets it.
 *   KNOCKBACK (advWin.knockback)   the push a hit gives reads the target's posture (an open fighter is pushed further, a
 *       pressed one a little further), and a guarded hit pushes the guard back a share. `stepSlide` is the same slide as a
 *       pure function (friction, and a wall stops it), used to warn a player who is being carried to a ring edge.
 *   RING-OUT (advWin.ringOut)  an arena that declares a ring (combat/rings.ts) can be won by pushing a foe out of it; see
 *       ringStep.ts for the teeter at the edge and for what happens to a player.
 *   POSTURE FINISH (advWin.postureFinish)   a finisher on an open foe whose aura is gone ends the fight; a boss drops to its
 *       next phase instead, so every phase is still entered.
 *   RESULT (advWin.result)     health gone, a posture finish and a ring-out all end the same way: one result record
 *       (`{ how, by, at }`) and the light burst of quality pass 1 (#67). The words: restored, cleared, out of the ring.
 *   AIR FOLLOW (advWin.airFollow)   a launcher lifts an open foe, armoured or not, for two air hits; it comes down on its feet.
 *
 * Clean combat (docs/ADVENTURE-PLAN.md): a foe is restored, never harmed; every end is light.
 * assumption: every number in this file is a starting value nobody has felt.
 */

import { elementMultiplier, type ActorId, type AdventureActor, type AdventureBus, type DamageSource, type Element } from '../contracts';
import { skillTreesOn } from '../skills/switches';
import type { FightState } from './fightState';
import { HIT } from './tuning';
import { knockbackScale, postureBreakSec, postureDrainPerSec, postureMax, shieldOn } from './winSwitches';

export {
  WIN_POSTURE, WIN_SHIELD, WIN_KNOCKBACK, WIN_RING_OUT, WIN_POSTURE_FINISH, WIN_RESULT, WIN_AIR_FOLLOW, WIN_HUD,
  POSTURE_MAX, POSTURE_DRAIN_PER_SEC, POSTURE_BREAK_SEC, KNOCKBACK_SCALE, RING_TEETER_SEC, SHIELD_PIP, SHIELD_PIPS_MAX,
  postureOn, shieldOn, knockbackOn, ringOutOn, postureFinishOn, winResultOn, airFollowOn, winHudOn,
  postureMax, postureDrainPerSec, postureBreakSec, knockbackScale, ringTeeterSec,
} from './winSwitches';

// ── posture ───────────────────────────────────────────────────────────────────────────────────────────────────────
export const POSTURE = {
  /** A fighter must be left alone this long before posture starts to drain. */
  drainDelaySec: 1.2,
  /** Break immunity after the open window closes: no second break inside it. */
  safeSec: 4,
  /** A guarded hit fills the guard's posture by the damage it would have done × this. */
  blockFillPerDamage: 1.5,
  /** A parry fills the attacker's posture by this much. */
  parriedFill: 40,
  /** A clean hit fills the target's posture by its poise damage × this. */
  hitFillPerPoise: 0.5,
} as const;

/** Does this body have a posture meter? Every fighter who is not a foe; a foe only when the data names it (story set pieces stay as they are). */
export function hasPosture(a: AdventureActor, fs: FightState): boolean {
  return (a.kind !== 'monster' && a.kind !== 'boss') || fs.winFoe;
}

/** 0..1 of the meter. */
export function posture01(fs: FightState): number {
  return Math.max(0, Math.min(1, fs.posture / postureMax()));
}

/** Open a fighter: the meter empties, the window and the immunity start, the body staggers for the window. */
export function openPosture(a: AdventureActor, fs: FightState, sec: number = postureBreakSec()): void {
  fs.posture = 0;
  fs.postureIdleSec = 0;
  fs.postureOpenSec = sec;
  fs.postureSafeSec = sec + POSTURE.safeSec;
  fs.postureBreaks++;
  a.stunSec = Math.max(a.stunSec, sec);
  fs.move = null;
}

/** Add to a fighter's posture. Returns true when this broke it (the fighter is now open). Nothing while open or immune. */
export function addPosture(a: AdventureActor, fs: FightState, amount: number): boolean {
  if (!(amount > 0) || !hasPosture(a, fs) || fs.postureOpenSec > 0 || fs.postureSafeSec > 0 || !(a.stats.hp.cur > 0)) return false;
  fs.posture += amount;
  fs.postureIdleSec = 0;
  if (fs.posture < postureMax()) return false;
  openPosture(a, fs);
  return true;
}

/** The pass's timers for one fighter, on its own clock. With the switches off every field is at rest and this changes nothing. */
export function tickWin(fs: FightState, adt: number, guardHeld: boolean): void {
  if (fs.postureOpenSec > 0) fs.postureOpenSec = Math.max(0, fs.postureOpenSec - adt);
  if (fs.postureSafeSec > 0) fs.postureSafeSec = Math.max(0, fs.postureSafeSec - adt);
  if (fs.pushedSec > 0) fs.pushedSec = Math.max(0, fs.pushedSec - adt);
  if (fs.ringSafeSec > 0) fs.ringSafeSec = Math.max(0, fs.ringSafeSec - adt);
  if (fs.posture > 0) {
    fs.postureIdleSec += adt;
    if (!guardHeld && fs.postureIdleSec >= POSTURE.drainDelaySec) fs.posture = Math.max(0, fs.posture - postureDrainPerSec() * adt);
  }
}

// ── the aura (a foe's shield) ─────────────────────────────────────────────────────────────────────────────────────
/** The weakness input is held inside these bounds: no caller can make an aura vanish in one hit or never. */
export const SHIELD = { minMult: 0.25, maxMult: 4 } as const;

/** `HitSpec.shieldMult` as it is used: 1 for anything that is not a finite number, else held inside SHIELD's bounds. */
export function shieldMultOf(mult: number | undefined): number {
  if (mult === undefined || !Number.isFinite(mult)) return 1;
  return Math.max(SHIELD.minMult, Math.min(SHIELD.maxMult, mult));
}

/**
 * QUALITY PASS 30 (wave 8 loose end of passes 16 and 17; no new switch, no new number): THE ELEMENT WEAKNESS OF AN AURA. What
 * a CAST multiplies `HitSpec.shieldMult` by: the element relation the fight already has (`elementMultiplier` in contracts.ts:
 * ELEMENT_STRONG when the cast's element is strong against the foe's, ELEMENT_WEAK the other way round, 1 for no relation),
 * read from the cast's element (a bolt's own, a partner cast's partner element) against the element the foe defends with.
 * Exactly 1 unless BOTH `advWin.shield` and `advSkills.trees` are on, for a strike or any hit that is not a cast, and for a
 * cast or a foe with no element. It scales aura only (damage.ts), never health, and `hitShield` still holds the product
 * inside SHIELD's bounds.
 *
 * NOTE for whoever tunes it: the damage a cast does is ALREADY scaled by the same relation (damage.ts `damageAmount`), and an
 * aura takes that damage. So with both switches on a strong element takes aura at ELEMENT_STRONG squared and a weak one at
 * ELEMENT_WEAK squared. Nobody has felt it.
 */
export function auraWeakness(source: DamageSource, castElement: Element | null, foeElement: Element | null): number {
  if (source !== 'spell' && source !== 'partner') return 1;
  if (!shieldOn() || !skillTreesOn()) return 1;
  return elementMultiplier(castElement, foeElement);
}

/** Take a hit's damage out of an aura. Returns true when this emptied it. Health is the caller's: while an aura stands it does not move. */
export function hitShield(fs: FightState, amount: number, mult: number | undefined): boolean {
  if (!(fs.shield > 0)) return false;
  fs.shield = Math.max(0, fs.shield - Math.max(0, amount) * shieldMultOf(mult));
  return fs.shield <= 0;
}

/** Give a foe its aura (registration, a boss's new phase, a restarted round). */
export function setShield(fs: FightState, max: number): void {
  fs.shieldMax = Math.max(0, max);
  fs.shield = fs.shieldMax;
}

// ── the posture finish ────────────────────────────────────────────────────────────────────────────────────────────
/** The health a finish leaves: the next phase threshold below `hpCur` (a boss), else zero. */
export function finishFloor(fs: FightState, hpCur: number, hpMax: number): number {
  if (!fs.finishSteps) return 0;
  for (const step of fs.finishSteps) {
    const at = Math.floor(step * hpMax);
    if (at < hpCur) return Math.max(0, at);
  }
  return 0;
}

// ── knockback ─────────────────────────────────────────────────────────────────────────────────────────────────────
export const KNOCKBACK = {
  /** An open fighter is pushed this much further. */
  openMult: 1.6,
  /** A fighter under pressure is pushed further by up to this share (at a full meter). */
  pressureMult: 0.5,
  /** A guarded hit pushes the guard back by this share of the hit's push. */
  blockedShare: 0.35,
  /** The slide's friction, per second (velocity × e^(−k·t)), and the speed under which a slide is over. */
  frictionPerSec: 10,
  restSpeed: 0.2,
  /** A body counts as "pushed" for this long after a knockback (the ring only takes a body that was pushed over its edge). */
  pushedSec: 1.2,
} as const;

/** What the push reads of its target. */
export interface PostureRead { fill01: number; open: boolean; guarding: boolean }

/**
 * The speed a hit of `strengthM` (a move's knockback, metres) gives its target, m/s. With `scale` 1, an idle meter and no
 * guard it is exactly the push before this pass (strength ÷ HIT.knockbackSec).
 */
export function knockbackSpeed(strengthM: number, p: PostureRead, scale: number = knockbackScale()): number {
  if (!(strengthM > 0) || !(scale > 0)) return 0;
  let m = p.open ? KNOCKBACK.openMult : 1 + KNOCKBACK.pressureMult * Math.max(0, Math.min(1, p.fill01));
  if (p.guarding) m *= KNOCKBACK.blockedShare;
  return (strengthM * scale * m) / HIT.knockbackSec;
}

export interface Seg { ax: number; az: number; bx: number; bz: number }
export interface Slide { x: number; z: number; vx: number; vz: number }

function crossAt(ax: number, az: number, bx: number, bz: number, w: Seg): number {
  const rx = bx - ax, rz = bz - az, sx = w.bx - w.ax, sz = w.bz - w.az;
  const d = rx * sz - rz * sx;
  if (Math.abs(d) < 1e-12) return -1;
  const t = ((w.ax - ax) * sz - (w.az - az) * sx) / d;
  const u = ((w.ax - ax) * rz - (w.az - az) * rx) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : -1;
}

/**
 * One step of a knockback slide: move, lose speed to friction, stop at once at the first wall the step would cross.
 * Returns 'wall' when a wall stopped it, 'rest' when it has slowed to a stop, else 'slide'. Mutates `s`.
 */
export function stepSlide(s: Slide, dt: number, walls: readonly Seg[] = [], frictionPerSec: number = KNOCKBACK.frictionPerSec): 'slide' | 'wall' | 'rest' {
  if (Math.hypot(s.vx, s.vz) <= KNOCKBACK.restSpeed) { s.vx = 0; s.vz = 0; return 'rest'; }
  const nx = s.x + s.vx * dt, nz = s.z + s.vz * dt;
  let first = -1;
  for (const w of walls) {
    const t = crossAt(s.x, s.z, nx, nz, w);
    if (t >= 0 && (first < 0 || t < first)) first = t;
  }
  if (first >= 0) {
    const t = Math.max(0, first - 1e-3);   // just short of the wall, never through it
    s.x += s.vx * dt * t; s.z += s.vz * dt * t; s.vx = 0; s.vz = 0;
    return 'wall';
  }
  s.x = nx; s.z = nz;
  const f = Math.exp(-Math.max(0, frictionPerSec) * dt);
  s.vx *= f; s.vz *= f;
  return 'slide';
}

/** Run a slide to its end (at most `maxSec`). Returns how it ended; `s` holds where. */
export function slideToRest(s: Slide, walls: readonly Seg[] = [], dt = 1 / 60, maxSec = 3): 'wall' | 'rest' {
  for (let t = 0; t < maxSec; t += dt) {
    const r = stepSlide(s, dt, walls);
    if (r !== 'slide') return r;
  }
  s.vx = 0; s.vz = 0;
  return 'rest';
}

// ── the ring ──────────────────────────────────────────────────────────────────────────────────────────────────────
export type RingShape =
  | { kind: 'disc'; x: number; z: number; r: number }
  | { kind: 'box'; minX: number; maxX: number; minZ: number; maxZ: number };

/** An arena's ring, as data. An arena with no ring is decided by health alone. */
export interface RingDef {
  id: string;
  shape: RingShape;
  /** Stretches of the edge that are walled: a body behind one is held by the wall, not out. */
  walls?: readonly Seg[];
  /** Which foes a ring-out clears: every foe, the monsters but not a boss, or none. */
  foes: 'all' | 'monsters' | 'none';
  /** Can the PLAYER be rung out here? False everywhere a chapter of the story has not said otherwise. */
  player: boolean;
  /** Where a rung-out player is put back (inside the ring) for the round to start again. */
  restart: { x: number; y: number; z: number };
}

export const RING = {
  /** A body that has just come into the ring, or been put back in it, cannot be rung out for this long. */
  spawnSafeSec: 2,
  /** A teetering body that gets this far back inside has recovered. */
  safeInsetM: 0.5,
  /** A body that walks this far past the edge on its own has left the fight (it is not out, it is elsewhere). */
  leaveM: 6,
  /** The HUD warns when a slide would end this close to the edge, or past it. */
  warnM: 2.5,
} as const;

/** Metres past the ring's edge (negative = that far inside). */
export function ringOutBy(shape: RingShape, x: number, z: number): number {
  if (shape.kind === 'disc') return Math.hypot(x - shape.x, z - shape.z) - shape.r;
  const dx = Math.max(shape.minX - x, x - shape.maxX), dz = Math.max(shape.minZ - z, z - shape.maxZ);
  if (dx <= 0 && dz <= 0) return Math.max(dx, dz);
  return Math.hypot(Math.max(0, dx), Math.max(0, dz));
}

/** The unit direction that leads out of the ring from (x, z). */
export function ringOutward(shape: RingShape, x: number, z: number, out: { x: number; z: number }): { x: number; z: number } {
  if (shape.kind === 'disc') {
    const dx = x - shape.x, dz = z - shape.z, d = Math.hypot(dx, dz);
    if (d < 1e-6) { out.x = 0; out.z = 1; } else { out.x = dx / d; out.z = dz / d; }
    return out;
  }
  const dl = x - shape.minX, dr = shape.maxX - x, db = z - shape.minZ, df = shape.maxZ - z;
  const m = Math.min(dl, dr, db, df);
  out.x = m === dl ? -1 : m === dr ? 1 : 0;
  out.z = out.x !== 0 ? 0 : m === db ? -1 : 1;
  return out;
}

/** The middle of the ring. */
export function ringCentre(shape: RingShape, out: { x: number; z: number }): { x: number; z: number } {
  if (shape.kind === 'disc') { out.x = shape.x; out.z = shape.z; }
  else { out.x = (shape.minX + shape.maxX) / 2; out.z = (shape.minZ + shape.maxZ) / 2; }
  return out;
}

const scratchC = { x: 0, z: 0 };
/** Is (x, z) behind a walled stretch of the edge (a wall stands between it and the middle of the ring)? */
export function behindRingWall(ring: RingDef, x: number, z: number): boolean {
  if (!ring.walls || ring.walls.length === 0) return false;
  const c = ringCentre(ring.shape, scratchC);
  for (const w of ring.walls) if (crossAt(c.x, c.z, x, z, w) >= 0) return true;
  return false;
}

/** May this ring take this body? A partner is never rung out; a player only where the ring says so. */
export function ringTakes(ring: RingDef, a: AdventureActor): boolean {
  if (a.kind === 'player') return ring.player;
  if (a.kind === 'monster') return ring.foes !== 'none';
  if (a.kind === 'boss') return ring.foes === 'all';
  return false;
}

const scratchSlide: Slide = { x: 0, z: 0, vx: 0, vz: 0 };
/**
 * The HUD's ring warning for a body fighting in `ring`: 2 = teetering at the edge, 1 = its slide ends at the edge or past it
 * (or it already stands that close), 0 = nothing to say.
 */
export function ringEdgeOf(ring: RingDef, a: AdventureActor, fs: FightState): 0 | 1 | 2 {
  if (fs.ringId !== ring.id || !ringTakes(ring, a)) return 0;
  if (fs.teeterSec > 0) return 2;
  const s = scratchSlide;
  s.x = a.pos.x; s.z = a.pos.z; s.vx = fs.pushedSec > 0 ? a.vel.x : 0; s.vz = fs.pushedSec > 0 ? a.vel.z : 0;
  slideToRest(s, ring.walls ?? []);
  return ringOutBy(ring.shape, s.x, s.z) > -RING.warnM ? 1 : 0;
}

// ── air follow-ups ────────────────────────────────────────────────────────────────────────────────────────────────
/** A launcher on an open foe allows this many air hits (the usual launch allows AIR.maxLinks). */
export const AIR_FOLLOW = { maxLinks: 2 } as const;

// ── the result ────────────────────────────────────────────────────────────────────────────────────────────────────
/** How a fight ended for one body: its health ran out and it was restored; it was pushed out of the ring; it was finished while open. */
export type FightEnd = 'restored' | 'ringOut' | 'postureFinish';
export const FIGHT_ENDS: readonly FightEnd[] = ['restored', 'ringOut', 'postureFinish'];

export interface FightResult {
  /** Whose fight ended. */
  id: ActorId;
  how: FightEnd;
  /** Who ended it (null: the world did). */
  by: ActorId | null;
  /** The sim time, seconds. */
  at: number;
  /** 'restart' when the body is put back and the round starts again (a rung-out player), 'win' when it is cleared from the fight. */
  to: 'win' | 'restart';
}

/** The words for an end, as the HUD and a results card say them. */
export const RESULT_WORDS: Readonly<Record<FightEnd, string>> = {
  restored: 'RESTORED',
  ringOut: 'OUT OF THE RING',
  postureFinish: 'CLEARED',
};
export const RESULT_RESTART_WORDS = 'OUT OF THE RING · THE ROUND STARTS AGAIN';
/** The result line stays on the HUD this long. */
export const RESULT_SHOW_SEC = 3;

/** The one line a result reads as. `name` is the foe's shown name (null = "FOE"). */
export function resultLine(r: FightResult, name: string | null): string {
  if (r.to === 'restart') return RESULT_RESTART_WORDS;
  return `${(name ?? 'FOE').toUpperCase()} · ${RESULT_WORDS[r.how]}`;
}

/** One host's win record: the rings its arena declared, and how its fights ended (the last 16). */
export class WinState {
  rings: readonly RingDef[] = [];
  readonly results: FightResult[] = [];
  last: FightResult | null = null;
  total = 0;
  /** The sim time of the last combat step (the HUD ages the result line against it). */
  nowSec = 0;
  private readonly subs = new Set<(r: FightResult) => void>();

  record(r: FightResult): void {
    this.total++;
    this.last = r;
    this.results.push(r);
    if (this.results.length > 16) this.results.shift();
    for (const fn of this.subs) { try { fn(r); } catch { /* a listener must not stop a fight */ } }
  }

  on(fn: (r: FightResult) => void): () => void {
    this.subs.add(fn);
    return () => { this.subs.delete(fn); };
  }

  ringOf(id: string | null): RingDef | null {
    if (!id) return null;
    for (const r of this.rings) if (r.id === id) return r;
    return null;
  }
}

/**
 * The record is keyed by the host's bus (damage.ts has only the bus when a KO fires, whichever system threw the hit) and,
 * once the combat system has stepped, by the world's actor table too (the HUD has only that). Both are WeakMaps: a test's
 * or a closed page's record goes with its bus.
 */
const byBus = new WeakMap<AdventureBus, WinState>();
const byActors = new WeakMap<object, WinState>();

export function winStateOf(bus: AdventureBus): WinState {
  let s = byBus.get(bus);
  if (!s) { s = new WinState(); byBus.set(bus, s); }
  return s;
}
export function linkWinState(actors: object, state: WinState): void {
  if (byActors.get(actors) !== state) byActors.set(actors, state);
}
export function winStateFor(actors: object): WinState | null { return byActors.get(actors) ?? null; }
