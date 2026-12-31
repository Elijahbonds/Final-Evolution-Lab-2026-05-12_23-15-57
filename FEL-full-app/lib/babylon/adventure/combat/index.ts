/**
 * The combat system (plan A2: `createCombatSystem()`). One `AdventureSystem` that runs, per fixed step, after A1's
 * movement and before A3's stats:
 *
 *   1. timers on every actor, on its OWN clock (dt × the host's `timeScaleOf`): stun, i-frames, stamina and poise
 *      regen, the roll, the riposte window, a juggle's air time. Slow-time therefore slows the monsters' tells and
 *      not the caster's swing, without this system knowing slow-time exists.
 *   2. the inputs of every actor that has one (player, partner, bot, net peer): guard and parry presses, lock and
 *      flick, the dash button (dodge / roll / homing dash / substitution / sprint), light and heavy presses.
 *   3. the monster and boss brains: their movement intent goes out through `aiInputs` (A4 feeds it to A1 next
 *      step), their swings land here.
 *   4. swings advance through their frame data; a swing's hit is resolved on its active frame.
 *   5. projectiles; lock upkeep; boss phase checks; camera hints for the local player.
 *
 * Writes only A2's fields: hp, poise, stamina, lock, stunSec, iframeSec, impulse (and spends energy for a
 * substitution); contracts v2 adds moveLockSec (mirrored from the fight record), warp (a substitution's spot), maxSpeed
 * (a monster's preset), the hp a `revive` restores, and the `telegraph` event when a wind-up begins.
 * Pure: no Babylon, no clock, no Math.random (the monsters' picks use a seeded generator).
 *
 * A4 (2026-10-06): on a rail the light / heavy buttons are A1's tricks and the dash does nothing (the plan's control
 * table), so this system neither swings nor dodges for a body in the 'grind' state.
 */

import { combatEnergyOn, LOCK_COMBO_WINDOW_SEC, ULTIMATE_HOLD_SEC } from './barsTuning';
import { DriveStore } from './drive';
import { GuardHeavyBuffer, pickDriveTier, type DriveTierPick } from './tiers';
import { MOVES, pickTarget, stickDirTo, lungeFor, DASH_ATTACK_SEC, type Body2, type StickDir } from '@/lib/babylon/core/HordeDynamics';
import { DASH } from '@/lib/babylon/core/StormCombat';
import { ratingsFrom, routeFor } from '@/lib/babylon/core/FighterStyle';
import { threatLandsIn } from '@/lib/babylon/core/RivalCombatBrain';
import {
  neutralInput, spendPool, wishDir, type ActorId, type AdventureBus, type AdventureEvents, type AdventureActor, type AdventureStepContext, type AdventureSystem,
  type CameraHint, type DamageEvent, type LockTarget, type MoveInput, type Vec3,
} from '../contracts';
import { applyHit, makeHitSpec, requestPlanarVel, resetHitSpec, type HitSpec } from './damage';
import { chargeMult, chargeStep, DODGE_CANCEL_SEC, AFTER_DODGE_SEC, formMove, PLANT_KEEP, stepIn, strikeFormsOn, strikeNoteOf, withStartup } from './strikeForms';   // lane/fight-moves
import { faceFoeOn, noteTarget } from './fightNotes';   // lane/fight-moves
import { startDodge, startHoming, stepDodgeMotion } from './dash';
import { elementOf, fightStateOf, type FightState } from './fightState';
import {
  cycleLock, foesFirst, isHostile, lockCandidates, lockHolds, lockPoint, pickLock, pickLockAim, type LockAsk, type LockCandidate, yawTo, type PartsOf,
} from './lock';
import { ProjectilePool } from './projectiles';
import { drainStamina, spendStaminaSwing, tickStamina } from './stamina';
import { ADVENTURE_MOVES, pressString, stickStrike, stickStrikesOn, stickWay, STICK_MEDIUM_STAMINA, swingSec, throwStick, type AdventureMove, type StrikeInput } from './strings';
import { AIR, GUARD, LOCK, POISE, STAMINA, SUBSTITUTION } from './tuning';
import { SwarmDirector, inPicture, roomPass, type RoomBody } from './swarm';   // lane/lock-swarm
import { lockAimOn, swarmOn, swarmRolesOn } from './swarmTuning';
import { linkWinState, ringOutOn, setShield, shieldOn, tickWin, winStateOf, type RingDef, type WinState } from './winConditions';
import { stepRing } from './ringStep';
import { winFoeOf } from './rings';
import { AttackTokens, MonsterBrain } from './monsters/brain';
import type { MonsterAttack, MonsterDef } from './monsters/defs';
import { BossRuntime } from './bosses/boss';
import type { BossDef } from './bosses/defs';
import { combatUltimatesOn, pickSuper, superDamageFor, supersOf, UltimateLedger, type SuperDef, type SuperMode } from '@/lib/babylon/combat/supers';   // lane/combat-hud

export interface CombatSystemOptions {
  /** The local player, for camera hints. Default: the first actor of kind 'player'. */
  localPlayerId?: ActorId;
  /** Seed for the monsters' attack picks (deterministic given a seed). */
  seed?: number;
  /** Projectile pool size (the budget). Default 48. */
  projectiles?: number;
  /** lane/combat-hud: whose super table a HEAVY reads (combat.ultimates). Default the story's ('adventure'); the BR passes its own. */
  supers?: Extract<SuperMode, 'adventure' | 'adventure_br'>;
}

/** lane/combat-hud: a super a fighter threw this step, for the view's beat (drainSupers). */
export interface SuperEvent { id: string; actorId: ActorId; targetId: ActorId | null; phase: 'start' | 'land' | 'miss' }

/** A monster's or boss's tell, for the view (the wind-up the player reads) and for tests. */
export interface Telegraph {
  attackId: string;
  label: string;
  kind: MonsterAttack['kind'];
  phase: 'windup' | 'strike';
  tellSec: number;
  /** 0..1 through the wind-up (1 during the strike). */
  t01: number;
  lineX: number;
  lineZ: number;
  range: number;
  arcDeg: number;
}

export interface CombatSystem extends AdventureSystem {
  /** Spawned monsters and bosses are registered once (A4 spawns them with `createMonsterActor`). */
  registerMonster(actor: AdventureActor, def: MonsterDef): void;
  registerBoss(actor: AdventureActor, def: BossDef): void;
  unregister(id: ActorId): void;
  /** The monsters' and bosses' movement intent from this step; A4 merges it into the next step's inputs. */
  readonly aiInputs: ReadonlyMap<ActorId, MoveInput>;
  /** The tell in progress. The record is reused: read it now, do not keep it. */
  telegraphOf(id: ActorId): Telegraph | null;
  /** Phase 6 Audio (#34 / Q-5): optional callback fired strictly on wind-up -> strike release (not interrupted wind-ups). */
  /** lane/lock-swarm: the crowd's turns, calls and off-screen warnings, for the view and the sound (idle with combat.swarm at 0). */
  readonly swarm: SwarmDirector;
  setOnTelegraphRelease?(cb: ((actorId: ActorId) => void) | null): void;
  /** 1-based phase of a registered boss, 0 for anything else. */
  bossPhaseOf(id: ActorId): number;
  /** lane/combat-hud: a registered boss's def (its name and phase thresholds, for the big HUD bar), null for anything else. */
  bossDefOf(id: ActorId): BossDef | null;
  /** A thing to home onto, not a foe (MonsterDef.anchor). */
  isAnchor(id: ActorId): boolean;
  /** lane/combat-hud: the supers thrown since the last drain (start / land / miss), appended to `out`; the queue empties. */
  drainSupers(out: SuperEvent[]): SuperEvent[];
  /** Read-only current combo count for an actor (0 when idle). */
  comboOf(id: ActorId): number;
  /** Read-only combat-owned Drive meter (0..100) for an actor. */
  driveOf(id: ActorId): number;
  /**
   * A substitution's landing spot, taken once (A1 owns `pos`, so the host applies it). Contract request: an actor
   * field for a warp A1 applies, so this side channel can go.
   */
  takeWarp(id: ActorId): Vec3 | null;
  /** Seconds a combat verb holds the body (A1 should skip its own steering while > 0; contract request). */
  moveLockOf(id: ActorId): number;
  /** lane/open-fire: seconds into the strike this body is swinging, -1 when none (the swing's sound). */
  swingAtOf(id: ActorId): number;
  /** lane/open-fire: guard + dash (the vanish) refused so far, and why the last time. It refused in silence. */
  vanishRefusal(id: ActorId): { n: number; why: 'energy' | 'cooldown' } | null;
  /** Weak points by actor (bosses), for lock-on and the view's reticle. */
  readonly partsOf: PartsOf;
  readonly projectiles: ProjectilePool;
  /**
   * quality pass 17 (advWin.ringOut): the rings this arena declares (combat/rings.ts `ringsFor`). None by default, and
   * none is read with the switch off: a fight with no ring is decided by health alone.
   */
  setRings(rings: readonly RingDef[]): void;
  /** quality pass 17: this host's win record (how its fights ended, its rings), or null before the first step. */
  winState(): WinState | null;
}

interface MonsterRuntime { def: MonsterDef; brain: MonsterBrain; input: MoveInput; lungeStop: boolean; windup: boolean }

/** mulberry32: a tiny seeded generator, so a fight replays the same from the same seed. */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const wrap = (a: number): number => {
  let d = a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
};

export function createCombatSystem(opts: CombatSystemOptions = {}): CombatSystem {
  const rng = seededRng(opts.seed ?? 1);
  const monsters = new Map<ActorId, MonsterRuntime>();
  const bosses = new Map<ActorId, BossRuntime & { input: MoveInput; lungeStop: boolean; windup: boolean }>();
  // The fight records of actors this system has stepped, by id (takeWarp / moveLockOf get only an id).
  const warpOf = new Map<ActorId, FightState>();
  const aiInputs = new Map<ActorId, MoveInput>();
  const tokens = new AttackTokens();
  const projectiles = new ProjectilePool(opts.projectiles ?? 48);
  let onTelegraphRelease: ((actorId: ActorId) => void) | null = null;
  // lane/combat-hud (combat.ultimates): a HEAVY may be a SPECIAL (stick back on an opener, 40% of the special meter), a FINISHER (the
  // foe low and staggered) or the ULTIMATE (a full meter, once on each foe: the ledger's key is attacker>foe). The meter is A3's to
  // write: A3 spends it when the super's damage event (via 'super:<id>') arrives. Off: a heavy is a heavy, as before.
  const superMode = opts.supers ?? 'adventure';
  const superLedger = new UltimateLedger();
  const armedSuper = new Map<ActorId, SuperDef>();
  const driveStore = new DriveStore();
  const guardHeavyBuf = new Map<ActorId, GuardHeavyBuffer>();
  const armedDriveTier = new Map<ActorId, DriveTierPick>();
  const comboCounts = new Map<ActorId, { n: number; leftSec: number }>();   // lane/open-fire: landed hits in a row, and the window's seconds left
  const vanishNo = new Map<ActorId, { n: number; why: 'energy' | 'cooldown' }>();   // lane/open-fire
  const superEvents: SuperEvent[] = [];
  const pushSuper = (id: string, actorId: ActorId, targetId: ActorId | null, phase: SuperEvent['phase']): void => {
    if (superEvents.length < 32) superEvents.push({ id, actorId, targetId, phase });
  };
  const spec: HitSpec = makeHitSpec();
  const scratchPoint: Vec3 = { x: 0, y: 0, z: 0 };
  const bodies: Body2[] = [];
  const bodyActors: AdventureActor[] = [];
  const hits: AdventureActor[] = [];
  // One telegraph record, refilled per call (the view asks every frame for every monster: no allocation).
  const tele: Telegraph = { attackId: '', label: '', kind: 'melee', phase: 'windup', tellSec: 0, t01: 0, lineX: 0, lineZ: 1, range: 0, arcDeg: 0 };
  const hintLock: CameraHint = { preset: 'lock', priority: 50 };
  const hintBoss: CameraHint = { preset: 'boss', priority: 60 };
  const hintBeat: CameraHint = { preset: 'boss', priority: 90 };
  // contracts v2: revives arrive on the bus (A3's channel) and are applied at the top of this system's next step, so
  // the hp write is this system's own; the telegraph payload is one reused object (read it inside the handler).
  const revives: AdventureEvents['revive'][] = [];
  let bus: AdventureBus | null = null;
  let offRevive: (() => void) | null = null;
  const telegraphEv: AdventureEvents['telegraph'] = { actorId: '', attackId: '', tellSec: 0 };

  // lane/lock-swarm: the crowd's director, and which way each person is looking (their last input), so it knows what is in the picture
  const swarm = new SwarmDirector();
  const room: RoomBody[] = [];   // every fighting monster and boss, for the pass that keeps them out of each other
  const leaveRoom = (id: ActorId): void => { const i = room.findIndex((q) => q.a.id === id); if (i >= 0) room.splice(i, 1); };
  const viewYaw = new Map<ActorId, number>();
  const viewYawOf = (id: ActorId): number | null => viewYaw.get(id) ?? null;

  const partsOf: PartsOf = (a) => bosses.get(a.id)?.parts ?? null;

  // quality pass 17: the arena's rings, this host's win record, and how a restarted round gives a foe its health back
  // (a boss returns to the top of the phase it is in, so no phase is entered twice)
  let rings: readonly RingDef[] = [];
  let win: WinState | null = null;
  const restoreFoe = (foe: AdventureActor): void => {
    const b = bosses.get(foe.id);
    const top = b ? b.def.phases[b.phase].fromHp01 : 1;
    foe.stats.hp.cur = Math.max(foe.stats.hp.cur, Math.round(foe.stats.hp.max * top));
  };

  function localId(ctx: AdventureStepContext): ActorId | null {
    if (opts.localPlayerId) return opts.localPlayerId;
    for (const a of ctx.world.actors.values()) if (a.kind === 'player') return a.id;
    return null;
  }

  // ── 1. timers ─────────────────────────────────────────────────────────────────────────────────────────────────
  function tickTimers(a: AdventureActor, fs: FightState, adt: number, dt: number): void {
    fs.localSec += adt;
    a.stunSec = Math.max(0, a.stunSec - adt);
    a.iframeSec = Math.max(0, a.iframeSec - adt);
    if (a.iframeSec === 0) fs.iframeCause = 'other';
    fs.rollCooldownSec = Math.max(0, fs.rollCooldownSec - adt);
    fs.counterSec = Math.max(0, fs.counterSec - adt);
    fs.subArmedSec = Math.max(0, fs.subArmedSec - adt);
    fs.subCooldownSec = Math.max(0, fs.subCooldownSec - adt);
    fs.subVulnerableSec = Math.max(0, fs.subVulnerableSec - adt);
    fs.afterDashSec = Math.max(0, fs.afterDashSec - adt);
    fs.moveLockSec = Math.max(0, fs.moveLockSec - adt);
    fs.comboSec = Math.max(0, fs.comboSec - adt);
    if (fs.comboSec === 0) fs.combo = 0;
    if (fs.airSec > 0) { fs.airSec = Math.max(0, fs.airSec - adt); if (fs.airSec === 0) fs.airLinks = 0; }
    fs.slowMo.tick(dt);
    // Poise regen after a quiet spell.
    fs.poiseIdleSec += adt;
    const p = a.stats.poise;
    if (fs.poiseIdleSec >= POISE.regenDelaySec && p.cur < p.max) p.cur = Math.min(p.max, p.cur + POISE.regenPerSec * adt);
    tickStamina(a, fs, adt, fs.guardWasHeld);
    tickWin(fs, adt, fs.guardWasHeld);   // quality pass 17 (advWin.*): at rest, and so nothing, with the switches off
    if (a.stats.hp.cur <= 0) { fs.move = null; fs.rollSec = 0; fs.homingSec = 0; fs.guardWasHeld = false; fs.queue.clear(); }
    fs.incomingSec = fs.incomingNext;
    fs.incomingNext = Infinity;
  }

  // ── 2. inputs ─────────────────────────────────────────────────────────────────────────────────────────────────
  function setLock(ctx: AdventureStepContext, a: AdventureActor, lock: LockTarget | null): void {
    a.lock = lock;
    fightStateOf(a).lockLostSec = 0;
    ctx.bus.emit('lock', { actorId: a.id, target: lock });
  }

  /** lane/lock-swarm: hostile only so it can be struck or homed onto (a light, a rim): it never attacks. */
  const harmless = (id: ActorId): boolean => monsters.get(id)?.def.aggroM === 0;

  const isAnchor = (id: ActorId): boolean => monsters.get(id)?.def.anchor === true;   // lane/monster-bar

  // lane/lock-swarm (combat.lockAim): what the lock does by itself: goes on after a knock-out, is taken back from behind a wall, and a soft one
  // on the likely enemy while none is chosen
  interface AimState { inSec: number; next: boolean; lostId: ActorId | null; lostSec: number; softSec: number }
  const aims = new Map<ActorId, AimState>();
  const aimOf = (id: ActorId): AimState => { let s = aims.get(id); if (!s) { s = { inSec: 0, next: false, lostId: null, lostSec: 0, softSec: 0 }; aims.set(id, s); } return s; };
  let askFor: AdventureActor | null = null;
  const softPool: LockCandidate[] = [];
  const ask: LockAsk = {
    camYaw: 0, pushYaw: null,
    dangerous: (id) => { const b = monsters.get(id)?.brain ?? bosses.get(id)?.brain; return !!b && b.attacking && b.targetId === askFor?.id; },
    onScreen: (x, z) => !askFor || inPicture(askFor.pos.x, askFor.pos.z, ask.camYaw, x, z, swarm.viewHalfRad),
  };
  const askOf = (a: AdventureActor, camYaw: number, wish: { x: number; z: number; mag: number } | null): LockAsk => {
    askFor = a; ask.camYaw = camYaw; ask.pushYaw = wish && wish.mag > 0.3 ? Math.atan2(wish.x, wish.z) : null;
    ask.maxAngle = undefined; ask.maxDist = undefined; ask.skip = null; ask.auto = false; ask.only = undefined; return ask;
  };
  /** Already fighting somebody: a lock never passes by itself to one that has noticed nobody (a calm group), or the partner would start on it. */
  const inFight = (id: ActorId): boolean => !!(monsters.get(id)?.brain ?? bosses.get(id)?.brain)?.targetId;
  /** A person's lock between presses. */
  function tendAim(ctx: AdventureStepContext, a: AdventureActor, fs: FightState, input: MoveInput, wish: { x: number; z: number; mag: number }, dt: number): void {
    const s = aimOf(a.id);
    if (input.lock) { s.next = false; s.lostId = null; }
    if (a.lock?.hard) { s.lostId = null; s.next = false; a.softAim = null; return; }
    if (s.next && (s.inSec -= dt) <= 0) {
      s.next = false;
      const cands = lockCandidates(a, ctx.world, partsOf, LOCK.next.rangeM, harmless), q = askOf(a, input.camYaw, wish);
      q.maxAngle = LOCK.next.halfAngleRad; q.auto = true; q.only = inFight;
      const i = pickLockAim(a, q, cands);
      if (i >= 0 && !cands[i].harmless) { setLock(ctx, a, { actorId: cands[i].actorId, sinceSec: ctx.tSec, hard: true }); return; }
    }
    if (s.lostId && (s.lostSec -= dt) > 0) {
      const t = ctx.world.actors.get(s.lostId);
      if (!t || !(t.stats.hp.cur > 0)) s.lostId = null;
      else if (lockHolds(a, { actorId: s.lostId, sinceSec: 0, hard: true }, ctx.world, 0, 1e-3).lostSec === 0 && Math.hypot(t.pos.x - a.pos.x, t.pos.z - a.pos.z) < LOCK.acquireM) {
        const id = s.lostId; s.lostId = null; setLock(ctx, a, { actorId: id, sinceSec: ctx.tSec, hard: true }); return;
      }
    } else s.lostId = null;
    if ((s.softSec -= dt) <= 0 && !fs.move) {
      s.softSec = LOCK.soft.everySec;
      const cands = lockCandidates(a, ctx.world, partsOf, LOCK.soft.rangeM, harmless, softPool), q = askOf(a, input.camYaw, wish);
      q.maxAngle = LOCK.soft.halfAngleRad; q.auto = true;
      const i = pickLockAim(a, q, cands), id = i >= 0 && !cands[i].harmless ? cands[i].actorId : null;
      a.softAim = id;   // not a lock: nothing was pressed
    }
  }

  function acquire(ctx: AdventureStepContext, a: AdventureActor, camYaw: number, wish: { x: number; z: number; mag: number } | null = null): void {
    if (lockAimOn() && a.kind === 'player') {
      const cands = foesFirst(lockCandidates(a, ctx.world, partsOf, LOCK.acquireM, harmless), isAnchor), i = pickLockAim(a, askOf(a, camYaw, wish), cands);
      if (i >= 0) setLock(ctx, a, { actorId: cands[i].actorId, sinceSec: ctx.tSec, hard: true });
      return;
    }
    const cands = foesFirst(lockCandidates(a, ctx.world, partsOf, LOCK.acquireM, harmless), isAnchor);
    const i = pickLock(a, camYaw, cands);
    if (i < 0) return;
    setLock(ctx, a, { actorId: cands[i].actorId, part: cands[i].part, sinceSec: ctx.tSec, hard: true });
  }

  function cycle(ctx: AdventureStepContext, a: AdventureActor, dir: 1 | -1): void {
    if (!a.lock) return;
    const cur = lockPoint(a.lock, ctx.world, partsOf, scratchPoint);
    if (!cur) return;
    const cands = foesFirst(lockCandidates(a, ctx.world, partsOf), isAnchor);
    const i = cycleLock(a, { x: cur.x, z: cur.z, actorId: a.lock.actorId, part: a.lock.part }, dir, cands);
    if (i < 0) return;
    setLock(ctx, a, { actorId: cands[i].actorId, part: cands[i].part, sinceSec: ctx.tSec, hard: true });
  }

  function handleInput(ctx: AdventureStepContext, a: AdventureActor, input: MoveInput, dt: number): void {
    const fs = fightStateOf(a);
    if (a.stats.hp.cur <= 0) return;
    const now = fs.localSec;
    const onRail = a.state === 'grind';

    // Guard: the press time is the parry's clock.
    if (input.guardHeld && !fs.guardWasHeld) fs.guardPressSec = now;
    fs.guardWasHeld = input.guardHeld;
    if (combatEnergyOn() && a.kind === 'player' && a.id === localId(ctx)) {
      let buf = guardHeavyBuf.get(a.id);
      if (input.guardHeld && input.attackHeavy) {
        if (!buf) { buf = new GuardHeavyBuffer(); guardHeavyBuf.set(a.id, buf); }
        buf.onHeavyPressWhileGuard(now);
      }
      if (buf) buf.tick(dt, input.guardHeld, input.attackHeavyHeld ?? input.attackHeavy);   // lane/open-fire: the button HELD, not its press edge
    }

    // Lock toggle and the flick.
    if (input.lock) {
      if (a.lock && a.lock.hard) setLock(ctx, a, null);
      else acquire(ctx, a, input.camYaw, wishDir(input));
    }
    if (a.kind === 'player') { if (lockAimOn()) tendAim(ctx, a, fs, input, wishDir(input), dt); else if (a.softAim) a.softAim = null; }   // lane/lock-swarm
    const lx = input.look.x;
    if (a.lock && a.lock.hard && Math.abs(lx) > LOCK.flick && Math.abs(fs.lookXWas) <= LOCK.flick) cycle(ctx, a, lx > 0 ? 1 : -1);
    fs.lookXWas = lx;

    // The dash button: XButtonReader turns press / release into a tap, a double tap, or a hold (the sprint).
    let gesture: 'tap' | 'double' | 'held' | null = null;
    if (onRail) { fs.dashWasHeld = false; }
    else if (input.dash) {
      fs.xButton.press(now);
      fs.dashWasHeld = true;
      if (!input.dashHeld) { gesture = fs.xButton.release(now); fs.dashWasHeld = false; }
    } else if (fs.dashWasHeld && !input.dashHeld) {
      gesture = fs.xButton.release(now);
      fs.dashWasHeld = false;
    }
    const wish = wishDir(input);
    const locked = !!(a.lock && a.lock.hard);
    const note = strikeNoteOf(a);   // lane/fight-moves: a kept press reads the stick it is thrown with
    note.stickX = wish.mag > 0 ? wish.x : 0; note.stickZ = wish.mag > 0 ? wish.z : 0; note.heldHeavy = input.attackHeavy || !!input.attackHeavyHeld;
    if (gesture === 'tap' && input.guardHeld) {
      // Substitution (DefenseSystem): guard + dash, armed for a beat, paid in energy up front.
      if (fs.subCooldownSec <= 0 && a.stunSec <= 0 && spendPool(a.stats.energy, SUBSTITUTION.energyCost)) {
        fs.subArmedSec = SUBSTITUTION.armedSec;
      } else if (a.stunSec <= 0) {   // lane/open-fire: say why
        const why = fs.subCooldownSec > 0 ? 'cooldown' : 'energy', v = vanishNo.get(a.id);
        if (v) { v.n++; v.why = why; } else vanishNo.set(a.id, { n: 1, why });
      }
    } else if (gesture === 'tap') {
      const r = startDodge(a, fs, locked ? 'roll' : 'dash', wish.x, wish.z, ctx.bus);
      // A strike out of a dash is the dash attack (HordeDynamics' rush): the window runs past the dash's own length.
      if (r.ok) fs.afterDashSec = DASH_ATTACK_SEC + (locked ? 0 : DASH.sec);
    } else if (gesture === 'double') {
      if (locked) startHoming(a, fs, a.lock!.actorId);
      else { const r = startDodge(a, fs, 'dash', wish.x, wish.z, ctx.bus); if (r.ok) fs.afterDashSec = DASH_ATTACK_SEC + DASH.sec; }
    }
    // Sprint: the held button on the ground drains stamina (A1 runs the sprint; it should stop at an empty bar).
    if (input.dashHeld && fs.dashWasHeld && fs.xButton.guardHeld(now) && a.state === 'ground' && !locked
      && Math.hypot(a.vel.x, a.vel.z) > 1) {
      drainStamina(a, fs, STAMINA.sprintPerSec * ctx.timeScaleOf(a.id) * dt);
    }

    if (onRail) return;   // X / Y on a rail are A1's tricks
    if (input.attackLight) press(ctx, a, fs, 'light', wish);
    if (holdForUltimate(ctx, a, fs, input, wish)) return;   // lane/open-fire
    if (input.attackHeavy) press(ctx, a, fs, 'heavy', wish);
  }

  /**
   * lane/open-fire: the drive bar FILLS. drive.ts had every gain (a clean hit, a parry, a dodge, a hit taken) and nothing called one: the
   * bar was seeded once, ran down and never came back, so after the first special there was never another. A drive move pays nothing back.
   */
  function gainDrive(e: DamageEvent, me: ActorId | null): void {
    if (!me || !combatEnergyOn()) return;
    if (e.targetId === me) {
      if (e.outcome === 'parried') driveStore.onParry(me, e.tSec);
      else if (e.outcome === 'dodged' && e.sourceId) driveStore.onPerfectDodge(me, e.tSec);
      else if (e.outcome === 'hit' && e.amount > 0) driveStore.onTakeCleanHit(me, e.tSec);
    } else if (e.sourceId === me && e.source === 'strike' && e.outcome === 'hit' && e.amount > 0 && !e.via?.startsWith('drive:')) {
      const id = (e.via ?? '').split('+')[0];
      driveStore.onCleanHit(me, { heavy: ADVENTURE_MOVES[id as keyof typeof ADVENTURE_MOVES]?.weight === 'heavy', comboCount: comboCounts.get(me)?.n ?? 0, targetId: e.targetId, targetHpAfter: 1, moveId: id, nowSec: e.tSec });
    }
  }

  /**
   * lane/open-fire: GUARD + HEAVY with a full drive waits for the button: held to the ultimate's 0.6 s it is the ultimate, let go
   * sooner it is the heavy (special, finisher) it always was. Before, the swing started on the press with 0 s held, so the ultimate
   * could not be asked for on any device. Without a full drive (or with the energy switch off) nothing waits. True = the press is spoken for.
   */
  const holding = new Set<ActorId>();
  function holdForUltimate(ctx: AdventureStepContext, a: AdventureActor, fs: FightState, input: MoveInput, wish: { x: number; z: number; mag: number }): boolean {
    if (input.attackHeavyHeld === undefined || !combatEnergyOn() || a.kind !== 'player' || a.id !== localId(ctx)) return false;
    if (input.attackHeavy && input.guardHeld && driveStore.canSpend(a.id, 3)) { holding.add(a.id); return true; }
    if (!holding.has(a.id)) return false;
    const heldSec = guardHeavyBuf.get(a.id)?.heldSec ?? 0;
    if (a.stunSec <= 0 && input.attackHeavyHeld && input.guardHeld && heldSec < ULTIMATE_HOLD_SEC - 1e-9) return true;
    holding.delete(a.id);
    press(ctx, a, fs, 'heavy', wish);
    return true;
  }

  function press(ctx: AdventureStepContext, a: AdventureActor, fs: FightState, kind: StrikeInput, wish: { x: number; z: number; mag: number }): void {
    if (a.stunSec > 0) return;
    if (fs.rollSec > 0) { strikeNoteOf(a).pending = kind; return; }   // lane/fight-moves: kept, thrown as the dodge ends (it was dropped)
    if (fs.homingSec > 0) { fs.homingSec = 0; fs.moveLockSec = 0; fs.afterDashSec = DASH_ATTACK_SEC; }
    const stick = wish.mag > 0 ? { x: wish.x, z: wish.z } : null;
    if (fs.move && fs.moveT < fs.move.cancelAtSec) {
      // Before the cancel point the press waits (HordeDynamics' queue): mashing early still chains.
      const t = aimTarget(ctx, a, stick);
      const dir: StickDir = t ? stickDirTo(stick, yawTo(a.pos.x, a.pos.z, t.pos.x, t.pos.z)) : 'n';
      fs.queue.push(kind === 'heavy' ? 'Y' : 'A', dir, fs.localSec);
      const n = t ?? (stick && stickStrikesOn() ? aimTarget(ctx, a, null) : null);   // lane/fight-moves: the stick strike it asks for (nobody that way = of the one it fights)
      strikeNoteOf(a).keptWay = n ? stickWay(stick, yawTo(a.pos.x, a.pos.z, n.pos.x, n.pos.z)) : 'n';
      return;
    }
    startSwing(ctx, a, fs, kind, stick, null);
  }

  /** The hard lock, else the best body for a soft lock (HordeDynamics.pickTarget: the stick's cone, else a threat). */
  function aimTarget(ctx: AdventureStepContext, a: AdventureActor, stick: { x: number; z: number } | null): AdventureActor | null {
    if (a.lock && a.lock.hard) return ctx.world.actors.get(a.lock.actorId) ?? null;
    bodies.length = 0; bodyActors.length = 0;
    for (const o of ctx.world.near(a.pos, 6)) {
      if (!isHostile(a, o)) continue;
      const ob = monsters.get(o.id)?.brain ?? bosses.get(o.id)?.brain;
      bodies.push({ x: o.pos.x, z: o.pos.z, threat: !!ob && ob.attacking && ob.targetId === a.id });
      bodyActors.push(o);
    }
    const i = pickTarget(a.pos, stick, bodies);
    return i >= 0 ? bodyActors[i] : null;
  }

  /**
   * lane/open-fire: STICK BACK + HEAVY is the special, and without a lock it could not be thrown: a pulled-back stick finds nobody in its
   * cone, the body turns the way it is pulled, and the press read as a push forward (the rush). With enough meter, an opener pulled away
   * from a foe in reach is aimed at that foe. Without the meter nothing changes.
   */
  function awayFrom(ctx: AdventureStepContext, a: AdventureActor, fs: FightState, stick: { x: number; z: number }): AdventureActor | null {
    const s = supersOf(superMode).special;
    if (!combatUltimatesOn(superMode) || combatEnergyOn() || a.stats.special < s.cost01 - 1e-6 || !fs.book.opensAt(fs.localSec)) return null;
    const o = aimTarget(ctx, a, null);
    if (!o || Math.hypot(o.pos.x - a.pos.x, o.pos.z - a.pos.z) - o.radius > s.reachM) return null;
    return stickDirTo(stick, yawTo(a.pos.x, a.pos.z, o.pos.x, o.pos.z)) === 'b' ? o : null;
  }

  function startSwing(ctx: AdventureStepContext, a: AdventureActor, fs: FightState, kind: StrikeInput,
    stick: { x: number; z: number } | null, queuedDir: StickDir | null): void {
    let t = aimTarget(ctx, a, stick) ?? (kind === 'heavy' && stick ? awayFrom(ctx, a, fs, stick) : null);   // lane/open-fire: awayFrom
    // lane/fight-moves (knob combat.stickStrikesV1): the stick picks a foe first; with nobody that way it names a strike at the one being fought
    // (it used to swing at the empty air, away from them)
    if (!t && stick && stickStrikesOn()) {
      const n = aimTarget(ctx, a, null);
      if (n && stickStrike(kind, stickWay(stick, yawTo(a.pos.x, a.pos.z, n.pos.x, n.pos.z)), { link: fs.book.opensAt(fs.localSec) ? 1 : fs.book.history.length + 1, air: fightStateOf(n).airSec > 0, airborne: a.state === 'air', afterDash: fs.afterDashSec > 0 })) t = n;
    }
    const tfs = t ? fightStateOf(t) : null;
    const dist = t ? Math.hypot(t.pos.x - a.pos.x, t.pos.z - a.pos.z) : Infinity;
    const lineYaw = t ? yawTo(a.pos.x, a.pos.z, t.pos.x, t.pos.z) : a.facingYaw;
    const dir = queuedDir ?? stickDirTo(stick, lineYaw);
    const air = !!(t && tfs && tfs.airSec > 0 && Math.abs(t.pos.y - a.pos.y) <= AIR.verticalReachM);
    // ── lane/fight-moves (knob combat.stickStrikesV1): the eight strikes only a stick direction reaches (strings.ts STICK_STRIKES) ──
    const way = queuedDir !== null ? strikeNoteOf(a).keptWay : t ? stickWay(stick, lineYaw) : 'n';
    const byStick = t && stickStrikesOn() ? stickStrike(kind, way, { link: fs.book.opensAt(fs.localSec) ? 1 : fs.book.history.length + 1, air, airborne: !air && a.state === 'air', afterDash: fs.afterDashSec > 0 }) : null;
    const cost = kind === 'heavy' ? STAMINA.heavy : byStick ? STICK_MEDIUM_STAMINA : STAMINA.light;
    if (!spendStaminaSwing(a, fs, cost)) return;
    let move = byStick ? throwStick(fs.book, byStick, kind, fs.localSec) : pressString(fs.book, kind, dir, fs.localSec, {
      air, airborne: !air && a.state === 'air', close: dist < 0.9, afterDash: fs.afterDashSec > 0,
    });
    // ── lane/fight-moves (knob combat.strikeFormsV1): off the run, out of a dodge, the charge, and the step in to where the limb touches ──
    const forms = strikeFormsOn(), note = strikeNoteOf(a);
    let step: { m: number; startupSec: number } | null = null;
    if (forms) {
      const id = formMove(kind, { opener: fs.book.history.length === 1, air, airborne: a.state === 'air', speedMps: Math.hypot(a.vel.x, a.vel.z), afterDodge: note.afterDodge > 0 });
      if (id && !byStick && !(fs.afterDashSec > 0 && !note.afterDodge)) move = ADVENTURE_MOVES[id];   // a press right out of a dash stays the dash attack (the book's rush; the move list names it), not the kick off the run
      if (t) { step = stepIn(Math.max(0, dist - t.radius), move); move = withStartup(move, step.startupSec); }
    }
    note.afterDodge = 0; note.pending = null; note.charge = 0; note.charging = false; note.canCharge = forms && kind === 'heavy' && !air && a.state === 'ground'; note.stepped = false;
    fs.afterDashSec = 0;
    fs.move = move; fs.moveT = 0; fs.moveHitDone = false; fs.moveTarget = t ? t.id : null;
    noteTarget(a, t);   // lane/fight-moves: the body turns to them (combat/fightLook.ts)
    armedSuper.delete(a.id);
    armedDriveTier.delete(a.id);
    const useDriveForActor = combatEnergyOn() && a.kind === 'player' && a.id === localId(ctx);
    if (useDriveForActor) {
      driveStore.seedFromSpecial(a.id, a.stats.special, ctx.tSec);
      if (kind === 'heavy' && fs.guardWasHeld) {
        let buf = guardHeavyBuf.get(a.id);
        if (!buf) { buf = new GuardHeavyBuffer(); guardHeavyBuf.set(a.id, buf); }
        const heldSec = buf.consumeHold();
        const tierPick = pickDriveTier({
          drive: driveStore.valueOf(a.id),
          canSpend: (segs) => driveStore.canSpend(a.id, segs),
          heavyHeldSec: heldSec,
          lockedTarget: t ? {
            hpCur: t.stats.hp.cur,
            hpMax: t.stats.hp.max,
            poiseBroken: t.stunSec > 0,
            isBoss: t.kind === 'boss',
            bossPhaseIframe: t.iframeSec > 0 && t.kind === 'boss',
          } : null,
          inHang: (a.state as string) === 'hang',
        });
        if (tierPick && driveStore.spend(a.id, tierPick.segments)) {
          armedDriveTier.set(a.id, tierPick); note.canCharge = false;   // (a drive move is not charged on top: join of open-fire's held button and fight-moves' charge)
          buf.clearBuffer();
        }
      }
    }
    if (kind === 'heavy' && combatUltimatesOn(superMode) && !useDriveForActor) {   // lane/combat-hud: the heavy reads the super table
      const sup = pickSuper(superMode, {
        stickAway: dir === 'b' && fs.book.history.length === 1, meter01: a.stats.special,
        foeHp01: t ? t.stats.hp.cur / Math.max(1, t.stats.hp.max) : 1, foeStaggered: !!t && t.stunSec > 0,
        inReach: !!t && dist - t.radius <= supersOf(superMode).finisher.reachM,
        ultimateUsed: superLedger.spent(`${a.id}>${t ? t.id : '-'}`), ultimateLicensed: !!t,
      });
      if (sup) {
        armedSuper.set(a.id, sup); note.canCharge = false;   // (nor is a super)
        if (sup.tier === 'ultimate') superLedger.spend(`${a.id}>${t!.id}`);
        pushSuper(sup.id, a.id, t ? t.id : null, 'start');
      }
    }
    if (t && !(a.lock && a.lock.hard)) a.lock = { actorId: t.id, sinceSec: ctx.tSec, hard: false };
    // The lunge: close on a far target during the startup (HordeDynamics.lungeFor).
    if (t) {
      const l = step ? step.m : lungeFor(Math.max(0, dist - t.radius), MOVES[move.id]);
      if (l > 0.05) {
        note.stepped = !!step;   // lane/fight-moves: the feet plant on the hit (advanceSwing); at 0 a string begun far off coasts on through the foe (fights are 12 % longer without that: docs/handoff/fight-moves.md)
        const v = l / Math.max(0.05, move.startupSec);
        requestPlanarVel(a, Math.sin(lineYaw) * v, Math.cos(lineYaw) * v);
        fs.moveLockSec = Math.max(fs.moveLockSec, move.startupSec);
      }
    }
  }

  // ── 4. a swing's hit ──────────────────────────────────────────────────────────────────────────────────────────
  function resolveSwing(ctx: AdventureStepContext, a: AdventureActor, fs: FightState, move: AdventureMove): void {
    const target = fs.moveTarget ? ctx.world.actors.get(fs.moveTarget) : undefined;
    const aimYaw = target ? yawTo(a.pos.x, a.pos.z, target.pos.x, target.pos.z) : a.facingYaw;
    // lane/combat-hud: an armed super reaches its own distance; the ULTIMATE is a nova (every side, up to six bodies)
    const sup = armedSuper.get(a.id) ?? null;
    if (sup) armedSuper.delete(a.id);
    const driveTier = armedDriveTier.get(a.id) ?? null;
    if (driveTier) armedDriveTier.delete(a.id);
    const range = sup ? Math.max(move.range, sup.reachM) : (driveTier && driveTier.areaRangeM > 0 ? Math.max(move.range, driveTier.areaRangeM) : move.range);
    const half = sup?.tier === 'ultimate' || driveTier?.tier === 'ultimate' ? Math.PI : (move.arcDeg * Math.PI) / 360;
    const vReach = move.air ? AIR.verticalReachM : 1.6;
    hits.length = 0;
    let primary: AdventureActor | null = null, primaryD = Infinity;
    for (const o of ctx.world.near(a.pos, range + 3)) {
      if (!isHostile(a, o)) continue;
      const d = Math.hypot(o.pos.x - a.pos.x, o.pos.z - a.pos.z);
      if (d - o.radius > range) continue;
      if (Math.abs(o.pos.y - a.pos.y) > vReach + o.height * 0.5) continue;
      if (d > 0.3 && Math.abs(wrap(yawTo(a.pos.x, a.pos.z, o.pos.x, o.pos.z) - aimYaw)) > half) continue;
      if (ctx.world.walled?.(a.pos, o.pos)) continue;   // lane/world-change: raised stone is cover, both ways
      hits.push(o);
      const score = o === target ? -1 : d;
      if (score < primaryD) { primaryD = score; primary = o; }
    }
    if (!primary) { if (sup) pushSuper(sup.id, a.id, target ? target.id : null, 'miss'); return; }
    // A narrow strike hits one body; a wide one (a sweep, a spin) everything in its arc, at most six.
    const wide = move.arcDeg >= 150 || sup?.tier === 'ultimate' || driveTier?.tier === 'ultimate';
    if (wide && swarmOn()) swarm.crowdHit(a, hits.length);   // lane/lock-swarm: one strike on three scatters the rest
    const ratings = ratingsFrom(a.stats.attrs ?? {});
    if (!wide) { hits.length = 0; hits.push(primary); }
    let n = 0;
    for (const o of hits) {
      if (n++ >= 6) break;
      resetHitSpec(spec);
      spec.base = move.dmg; spec.source = 'strike'; spec.via = move.id; spec.staggerSec = move.staggerSec;
      spec.knockbackM = move.knockbackM; spec.launch = move.launch; spec.slam = move.slam; spec.air = move.air;
      spec.finisher = move.ender; spec.fromX = a.pos.x; spec.fromZ = a.pos.z;
      spec.element = a.fusion.active ? (a.fusion.element ?? a.stats.element) : null;
      if (sup) {   // lane/combat-hud: the super's own share of the foe's health (supers.ts, flagged); A3 spends the meter on this event
        spec.base = superDamageFor(sup, o.stats.hp.max); spec.via = `super:${sup.id}`;
        if (sup.tier !== 'special') { spec.finisher = true; spec.launch = true; spec.staggerSec = Math.max(spec.staggerSec, 1.2); }
      }
      if (driveTier) {
        spec.mult *= driveTier.damageScale;
        spec.via = `drive:${driveTier.moveId}`;
        if (driveTier.finisher) { spec.finisher = true; spec.staggerSec = Math.max(spec.staggerSec, 1.0); }
        if (driveTier.tier === 'ultimate') { spec.launch = true; spec.staggerSec = Math.max(spec.staggerSec, 1.2); }
      }
      if (strikeNoteOf(a).charge > 0) { spec.mult *= chargeMult(strikeNoteOf(a).charge); }   // lane/fight-moves: the charged heavy
      if (o === primary) {
        if (fs.counterSec > 0) { spec.mult *= GUARD.riposteMult; fs.counterSec = 0; }
        fs.landed.push(move.route);
        if (fs.landed.length > 3) fs.landed.shift();
        const route = routeFor(fs.landed, ratings);
        if (route) {
          spec.mult *= route.payoff;
          if (route.ender === 'launch') spec.launch = true;
          spec.finisher = true;
          spec.via = `${move.id}+route:${route.id}`;
        }
        const lk = a.lock;
        if (lk && lk.actorId === o.id && lk.part) {
          const wp = bosses.get(o.id)?.weakPoint(lk.part);
          if (wp) { spec.part = lk.part; spec.partMult = wp.damageMult; spec.poiseMult *= wp.poiseMult; }
        }
        const ev = applyHit(ctx.bus, ctx.tSec, a, o, spec);
        if (sup) pushSuper(sup.id, a.id, o.id, ev && ev.outcome === 'hit' ? 'land' : 'miss');   // lane/combat-hud
        if (!ev || ev.outcome !== 'hit') fs.landed.pop();
        else if (route) fs.landed.length = 0;
      } else {
        applyHit(ctx.bus, ctx.tSec, a, o, spec);
      }
    }
  }

  function advanceSwing(ctx: AdventureStepContext, a: AdventureActor, fs: FightState, adt: number): void {
    const move = fs.move;
    if (!move) return;
    const note = strikeNoteOf(a);   // lane/fight-moves: a held heavy waits at the top of its wind-up
    fs.moveT = note.canCharge && !fs.moveHitDone ? chargeStep(note, fs.moveT, move.startupSec, adt) : fs.moveT + adt;
    if (note.charging) { requestPlanarVel(a, 0, 0); fs.moveLockSec = Math.max(fs.moveLockSec, 0.05); }
    if (note.stepped && fs.moveT >= move.startupSec) { note.stepped = false; requestPlanarVel(a, a.vel.x * PLANT_KEEP, a.vel.z * PLANT_KEEP); }   // the feet plant on the hit
    if (!fs.moveHitDone && fs.moveT >= move.startupSec) {
      fs.moveHitDone = true;
      resolveSwing(ctx, a, fs, move);
      if (fs.move !== move) return;   // parried or staggered by the answer
    }
    const pastCancel = fs.moveT >= move.cancelAtSec;
    const done = fs.moveT >= swingSec(move);
    if ((pastCancel && fs.queue.pending) || done) {
      const q = pastCancel ? fs.queue.take(fs.localSec) : null;
      fs.move = null;
      if (a.lock && !a.lock.hard) a.lock = null;
      // lane/fight-moves: a kept press goes where the stick points now, as a fresh one does; nobody there = the nearest, as before
      const s = strikeNoteOf(a), stick = Math.hypot(s.stickX, s.stickZ) > 0 ? { x: s.stickX, z: s.stickZ } : null;
      if (q) startSwing(ctx, a, fs, q.btn === 'Y' ? 'heavy' : 'light', faceFoeOn() && stick && aimTarget(ctx, a, stick) ? stick : null, q.dir);
    }
  }

  // ── 3. monsters and bosses ────────────────────────────────────────────────────────────────────────────────────
  function stepBrain(ctx: AdventureStepContext, a: AdventureActor, brain: MonsterBrain, input: MoveInput, dt: number,
    rt: { lungeStop: boolean; windup: boolean }): void {
    const scale = ctx.timeScaleOf(a.id);
    const adt = dt * scale;
    const was = brain.targetId;
    // contracts v2: the preset's speed, exact (A1 caps the run at it; the brain then sends a full stick)
    const top = brain.presetSpeed();
    if (a.maxSpeed !== top) a.maxSpeed = top;
    const ev = brain.step(a, ctx.world, adt, input, tokens);
    const winding = brain.attacking && brain.phase === 'windup' && !!brain.attack;
    if (winding && !rt.windup) {
      telegraphEv.actorId = a.id; telegraphEv.attackId = brain.attack!.id; telegraphEv.tellSec = brain.attack!.tellSec;
      ctx.bus.emit('telegraph', telegraphEv);
    }
    if (rt.windup && brain.attacking && brain.phase === 'strike' && !!brain.attack) {
      onTelegraphRelease?.(a.id);
    }
    rt.windup = winding;
    if (brain.targetId !== was) a.lock = brain.targetId ? { actorId: brain.targetId, sinceSec: ctx.tSec, hard: false } : null;
    const target = brain.targetId ? ctx.world.actors.get(brain.targetId) : undefined;
    const atk = brain.attack;
    if (target && atk && brain.attacking) {
      // The perfect-dodge read: when this swing lands, in the target's own seconds; only a swing that can reach
      // counts (RivalCombatBrain.threatLandsIn: a whiff already out of range is not a dodge read).
      const reach = atk.kind === 'projectile' || atk.kind === 'nova' ? atk.range : atk.range + target.radius;
      const dist = Math.hypot(target.pos.x - a.pos.x, target.pos.z - a.pos.z);
      const travel = atk.kind === 'projectile' ? dist / Math.max(0.1, atk.projectileSpeed ?? 10) : 0;   // a bolt still has to fly
      const lands = threatLandsIn(dist, reach, (brain.secToLand + travel) / Math.max(1e-3, scale));
      if (lands >= 0) {
        const tfs = fightStateOf(target);
        tfs.incomingNext = Math.min(tfs.incomingNext, lands * ctx.timeScaleOf(target.id));
      }
    }
    // A lunge through the strike, until it lands.
    if (atk && atk.lungeSpeed && brain.phase === 'strike') {
      const v = ev === 'land' || rt.lungeStop ? 0 : atk.lungeSpeed;
      requestPlanarVel(a, brain.lineX * v, brain.lineZ * v);
      if (ev === 'land') rt.lungeStop = true;
    } else rt.lungeStop = false;
    if (ev === 'land' && atk) landMonsterAttack(ctx, a, brain, atk);
  }

  function landMonsterAttack(ctx: AdventureStepContext, a: AdventureActor, brain: MonsterBrain, atk: MonsterAttack): void {
    const blockable = atk.blockable ?? atk.kind !== 'nova';
    const parryable = atk.parryable ?? (atk.kind === 'melee' || atk.kind === 'dive');
    resetHitSpec(spec);
    spec.base = atk.damage; spec.source = 'strike'; spec.element = elementOf(a); spec.via = atk.id;
    spec.staggerSec = atk.staggerSec; spec.knockbackM = atk.knockbackM; spec.launch = !!atk.launch;
    spec.poiseMult = atk.poiseMult ?? 1; spec.blockable = blockable; spec.parryable = parryable;
    spec.fromX = a.pos.x; spec.fromZ = a.pos.z;
    if (atk.kind === 'projectile') {
      const t = brain.targetId ? ctx.world.actors.get(brain.targetId) : undefined;
      const from = { x: a.pos.x + brain.lineX * (a.radius + 0.3), y: a.pos.y + a.height * 0.6, z: a.pos.z + brain.lineZ * (a.radius + 0.3) };
      const ty = t ? t.pos.y + t.height * 0.5 : from.y;
      const dx = brain.lineX, dz = brain.lineZ;
      const flat = t ? Math.hypot(t.pos.x - from.x, t.pos.z - from.z) : 10;
      projectiles.fire(a, from, { x: dx, y: (ty - from.y) / Math.max(1, flat), z: dz }, atk.projectileSpeed ?? 10, atk.range,
        atk.projectileRadius ?? 0.3, spec);
      return;
    }
    const half = (atk.arcDeg * Math.PI) / 360;
    const lineYaw = Math.atan2(brain.lineX, brain.lineZ);
    const vReach = atk.verticalReachM ?? 1.6;
    for (const o of ctx.world.near(a.pos, atk.range + 3)) {
      if (!isHostile(a, o)) continue;
      const d = Math.hypot(o.pos.x - a.pos.x, o.pos.z - a.pos.z);
      if (d - o.radius > atk.range) continue;
      if (Math.abs(o.pos.y - a.pos.y) > vReach + o.height * 0.5) continue;
      if (atk.kind !== 'nova' && d > 0.3 && Math.abs(wrap(yawTo(a.pos.x, a.pos.z, o.pos.x, o.pos.z) - lineYaw)) > half) continue;
      if (ctx.world.walled?.(a.pos, o.pos)) continue;   // lane/world-change
      applyHit(ctx.bus, ctx.tSec, a, o, spec);
    }
  }

  // ── 5. upkeep ─────────────────────────────────────────────────────────────────────────────────────────────────
  function upkeepLock(ctx: AdventureStepContext, a: AdventureActor, fs: FightState, adt: number): void {
    const lk = a.lock;
    if (!lk || !lk.hard) return;
    const r = lockHolds(a, lk, ctx.world, fs.lockLostSec, adt);
    fs.lockLostSec = r.lostSec;
    if (r.breakReason) {
      if (a.kind === 'player' && lockAimOn()) {   // lane/lock-swarm: a knock-out passes it on, a wall only borrows it
        const s = aimOf(a.id);
        if (r.breakReason === 'gone') { s.next = true; s.inSec = LOCK.next.beatSec; }
        else if (r.breakReason === 'sight') { s.lostId = lk.actorId; s.lostSec = LOCK.regainSec; }
      }
      setLock(ctx, a, null);
    }
  }

  const system: CombatSystem = {
    id: 'adventure.combat',
    aiInputs,
    partsOf,
    projectiles,
    swarm,

    registerMonster(actor, def) {
      const fs = fightStateOf(actor);
      fs.weight = def.weight;
      fs.hyperArmor = def.hyperArmor;
      const input = neutralInput();
      const side = monsters.size % 2 === 0 ? 1 : -1;
      const brain = new MonsterBrain(def, def.attacks, rng, side);
      monsters.set(actor.id, { def, brain, input, lungeStop: false, windup: false });
      if (def.aggroM > 0) { swarm.add(actor, def, brain); leaveRoom(actor.id); room.push({ a: actor, input, free: false, px: 0, pz: 0 }); }   // lane/lock-swarm
      aiInputs.set(actor.id, input);
      // quality pass 17: a foe the win-condition data names (read only with the advWin switches on)
      const wf = winFoeOf(def.id);
      if (wf) { fs.winFoe = true; setShield(fs, wf.aura); }
    },

    registerBoss(actor, def) {
      const fs = fightStateOf(actor);
      fs.weight = 'heavy';
      fs.hyperArmor = true;
      const rt = Object.assign(new BossRuntime(def, rng), { input: neutralInput(), lungeStop: false, windup: false });
      const p0 = def.phases[0];
      if (p0.element !== undefined) fs.element = p0.element;
      bosses.set(actor.id, rt);
      aiInputs.set(actor.id, rt.input);
      leaveRoom(actor.id); room.push({ a: actor, input: rt.input, free: false, px: 0, pz: 0 });   // lane/lock-swarm: a boss is never pushed, the others give way
      // quality pass 17: as for a monster, and a posture finish drops a boss one phase at a time
      const wf = winFoeOf(def.id);
      if (wf) { fs.winFoe = true; setShield(fs, wf.aura); fs.finishSteps = def.phases.slice(1).map((p) => p.fromHp01); }
    },

    unregister(id) {
      const m = monsters.get(id) ?? bosses.get(id);
      if (m) m.brain.interrupt(tokens);
      monsters.delete(id); bosses.delete(id); aiInputs.delete(id); swarm.remove(id); leaveRoom(id);
    },

    setOnTelegraphRelease(cb) { onTelegraphRelease = cb; },
    telegraphOf(id) {
      const brain = monsters.get(id)?.brain ?? bosses.get(id)?.brain;
      if (!brain || !brain.attack || !brain.attacking) return null;
      const a = brain.attack, t = tele;
      t.attackId = a.id; t.label = a.label; t.kind = a.kind; t.phase = brain.phase === 'windup' ? 'windup' : 'strike';
      t.tellSec = a.tellSec; t.t01 = brain.phase === 'windup' ? Math.min(1, brain.t / a.tellSec) : 1;
      t.lineX = brain.lineX; t.lineZ = brain.lineZ; t.range = a.range; t.arcDeg = a.arcDeg;
      return t;
    },

    bossPhaseOf(id) { const b = bosses.get(id); return b ? b.phase + 1 : 0; },
    bossDefOf(id) { return bosses.get(id)?.def ?? null; },
    isAnchor,

    drainSupers(out) { for (const e of superEvents) out.push(e); superEvents.length = 0; return out; },

    comboOf(id) { return comboCounts.get(id)?.n ?? 0; },

    driveOf(id) { return driveStore.valueOf(id); },

    takeWarp(id) {
      // Look the actor up through any state we hold; a warp is only ever pending on an actor we have touched.
      const pending = warpOf.get(id);
      if (!pending || !pending.subPending) return null;
      pending.subPending = false;
      return { ...pending.subSpot };
    },

    /** The same number as the actor's `moveLockSec` (contracts v2; A1 reads the field). Kept for the test arena. */
    moveLockOf(id) { return warpOf.get(id)?.moveLockSec ?? 0; },
    vanishRefusal(id) { return vanishNo.get(id) ?? null; },
    swingAtOf(id) { const f = warpOf.get(id); return f?.move ? f.moveT : -1; },

    setRings(next) { rings = next; if (win) win.rings = next; },
    winState() { return win; },

    step(ctx, dt) {
      const world = ctx.world;
      if (bus !== ctx.bus) {
        offRevive?.();
        bus = ctx.bus;
        const offRev = bus.on('revive', (e) => { revives.push({ actorId: e.actorId, byId: e.byId, hpRatio: e.hpRatio }); });
        // lane/open-fire: the combo count was read (comboOf) and never written. A landed hit adds one; being hit ends the string.
        const offHit = bus.on('damage', (e) => {
          if (e.outcome !== 'hit' || !(e.amount > 0)) return;
          if (e.sourceId && (e.source === 'strike' || e.source === 'spell')) { const c = comboCounts.get(e.sourceId); if (c) { c.n++; c.leftSec = LOCK_COMBO_WINDOW_SEC; } else comboCounts.set(e.sourceId, { n: 1, leftSec: LOCK_COMBO_WINDOW_SEC }); }
          comboCounts.delete(e.targetId);
        });
        const offDrive = bus.on('damage', (e) => gainDrive(e, opts.localPlayerId ?? null));
        offRevive = () => { offRev(); offHit(); offDrive(); };
        win = winStateOf(ctx.bus);
        win.rings = rings;
      }
      // quality pass 17: the win record's clock, and the HUD's way to it (it has only the actor table)
      if (win) { win.nowSec = ctx.tSec; linkWinState(world.actors, win); }
      for (const [id, c] of comboCounts) { c.leftSec -= dt; if (c.leftSec <= 0) comboCounts.delete(id); }   // lane/open-fire
      // A revive A3 completed since the last step: hp back (this system's field), the get-up is A1's state machine.
      for (const r of revives) {
        const a = world.actors.get(r.actorId);
        if (!a || a.stats.hp.cur > 0) continue;
        const ratio = Math.max(0.05, Math.min(1, Number.isFinite(r.hpRatio) ? r.hpRatio : 0.3));
        a.stats.hp.cur = Math.max(1, Math.round(a.stats.hp.max * ratio));
        a.stunSec = 0;
        fightStateOf(a).poiseIdleSec = 0;
      }
      revives.length = 0;
      for (const a of world.actors.values()) {
        const fs = fightStateOf(a);
        warpOf.set(a.id, fs);
        tickTimers(a, fs, dt * ctx.timeScaleOf(a.id), dt);
      }
      for (const [id, input] of ctx.inputs) {
        if (monsters.has(id) || bosses.has(id)) continue;
        const a = world.actors.get(id);
        if (a) { if (a.kind === 'player') viewYaw.set(id, input.camYaw); handleInput(ctx, a, input, dt); }
      }
      // lane/lock-swarm: the crowd's turns and places (combat.swarm; 0 = each for itself), then the brains, then room between the bodies
      if (swarmOn()) swarm.step(world, dt, swarmRolesOn(), viewYawOf); else swarm.release();
      for (const [id, rt] of monsters) {
        const a = world.actors.get(id);
        if (!a) continue;
        stepBrain(ctx, a, rt.brain, rt.input, dt, rt);
      }
      for (const q of room) { const b = monsters.get(q.a.id)?.brain; q.free = !!b && !b.attacking && q.a.stunSec <= 0 && q.a.stats.hp.cur > 0; }
      roomPass(room);
      for (const [id, rt] of bosses) {
        const a = world.actors.get(id);
        if (!a) continue;
        rt.beatSec = Math.max(0, rt.beatSec - dt);
        if (a.iframeSec > 0 && fightStateOf(a).iframeCause === 'phase') { rt.input.move.x = 0; rt.input.move.y = 0; continue; }
        stepBrain(ctx, a, rt.brain, rt.input, dt, rt);
      }
      for (const a of world.actors.values()) {
        const fs = fightStateOf(a);
        const adt = dt * ctx.timeScaleOf(a.id);
        const m = stepDodgeMotion(a, fs, world, adt);
        if (m === 'arrived') fs.afterDashSec = DASH_ATTACK_SEC;
        const note = strikeNoteOf(a);   // lane/fight-moves: a press kept during a dodge is thrown as its push ends
        note.afterDodge = fs.rollSec > 0 && strikeFormsOn() ? AFTER_DODGE_SEC : Math.max(0, note.afterDodge - adt);
        if (note.pending && a.stunSec > 0) note.pending = null;
        if (note.pending && fs.rollSec <= (strikeFormsOn() ? DODGE_CANCEL_SEC : 0)) {
          const kind = note.pending; fs.rollSec = 0; fs.moveLockSec = 0; note.pending = null;
          startSwing(ctx, a, fs, kind, note.stickX || note.stickZ ? { x: note.stickX, z: note.stickZ } : null, null);
        }
        advanceSwing(ctx, a, fs, adt);
        upkeepLock(ctx, a, fs, adt);
      }
      projectiles.step(ctx, dt);
      // quality pass 17 (advWin.ringOut; 0 = no ring anywhere): the ring's edge, after every hit of the step has landed
      if (win && rings.length > 0 && ringOutOn()) {
        for (const a of world.actors.values()) {
          const fs = fightStateOf(a);
          const adt = dt * ctx.timeScaleOf(a.id);
          for (const ring of rings) stepRing(ctx, win, ring, a, fs, adt, restoreFoe);
        }
      }
      // contracts v2: the hold on A1's steering, as a field (written only when it changes)
      for (const a of world.actors.values()) {
        const ml = fightStateOf(a).moveLockSec;
        if (a.moveLockSec !== ml) a.moveLockSec = ml;
      }
      for (const [id, rt] of bosses) {
        const a = world.actors.get(id);
        // quality pass 17 (advWin.shield; 0 = as before): a boss's aura comes back with each new phase
        if (a && rt.checkPhase(a, ctx.bus, tokens) > 0 && shieldOn()) { const fs = fightStateOf(a); fs.shield = fs.shieldMax; }
      }
      if (combatEnergyOn()) {
        const meId = localId(ctx);
        const meAct = meId ? world.actors.get(meId) : undefined;
        if (meAct) {
          driveStore.seedFromSpecial(meAct.id, meAct.stats.special, ctx.tSec);
          if (meAct.stats.hp.cur <= 0 || meAct.state === 'ko') driveStore.onDown(meAct.id);
          else driveStore.tick(meAct.id, dt, ctx.tSec);
        }
      }
      // Camera hints for the local player: a boss's phase beat over a boss lock over a lock.
      const me = localId(ctx);
      const mine = me ? world.actors.get(me) : undefined;
      for (const [id, rt] of bosses) if (rt.beatSec > 0) { hintBeat.targetId = id; ctx.hint(hintBeat); }
      if (mine && mine.lock && mine.lock.hard) {
        const t = world.actors.get(mine.lock.actorId);
        if (t && t.kind === 'boss') { hintBoss.targetId = t.id; ctx.hint(hintBoss); }
        hintLock.targetId = mine.lock.actorId; ctx.hint(hintLock);
      }
    },

    dispose() {
      offRevive?.(); offRevive = null; bus = null; revives.length = 0; win = null; rings = [];
      monsters.clear(); bosses.clear(); swarm.clear(); room.length = 0; aims.clear(); aiInputs.clear(); projectiles.clear(); warpOf.clear(); driveStore.clear(); guardHeavyBuf.clear(); armedDriveTier.clear(); comboCounts.clear(); holding.clear(); vanishNo.clear();
    },
  };
  return system;
}

export { ADVENTURE_MOVES };
export { CutinController, CUTIN_BUDGET_SEC, CUTIN_BANNER_LABEL, type CutinRequest, type CutinDone, type ActivePushIn } from './cutin';
