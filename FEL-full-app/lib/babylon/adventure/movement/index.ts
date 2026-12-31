/**
 * The Adventure's movement system (lane A1; docs/ADVENTURE-PLAN.md "movement/index.ts"): run, spin jump, homing dash,
 * wall run, rail grind, free flight and cruise, and riding, for every body in the world, one fixed step at a time.
 *
 *   const movement = createMovementSystem({ mountCanFly: (id) => canFly(id) });   // A4 composes it in AdventureHost
 *   movement.step(ctx, 1 / SIM_HZ);
 *
 * WHAT IT WRITES (contracts.ts field ownership): pos, vel, facingYaw, grounded, state, stateSec, rail, ridingId,
 * wantsFlight, spinning — and it SPENDS energy for fused flight (spendPool). It reads hp and stunSec (A2), fusion (A3)
 * and impulse (A2: applied once, then zeroed — the one A2 field the contract hands A1 to clear).
 *
 * CONTRACTS v2 (A4, 2026-10-06): `warp` (A2's substitution spot) is applied and cleared here; while `moveLockSec` > 0
 * the body is CARRIED on the velocity A2 drives (no steering of A1's own: a roll, the homing dash to the lock, a lunge,
 * the Storm dash); `canFly` makes an innate flyer; `maxSpeed` caps the ground run exactly (a monster's preset); a
 * FUSED partner is never stepped (its hidden body is A3's while fused); the sprint stops at an empty stamina bar (A2's
 * handoff: the sprint reads stamina, never writes it); a body A2 launched falls at contracts.LAUNCH_GRAVITY until it
 * lands; and a hard lock on the ground faces its target while the stick circles it (the locked eight-way).
 *
 * ORDER INSIDE A STEP. Bodies that carry nobody step first (mounts included, driven by their rider's stick), then
 * riders sit on their mounts. So a rider is always exactly where its mount ended the tick.
 *
 * Pure: no Babylon, no DOM, no clock (ctx.tSec), no Math.random (a seed). The per-actor working state lives in
 * BodyState records made once; a tick allocates nothing for a body on the ground, in the air, on a rail or in flight.
 */

import { swingYaw } from '../combat/fightNotes';   // lane/fight-moves
import type {
  ActorId, AdventureActor, AdventureStepContext, AdventureSystem, FlightParams, FlightSource, MoveInput, MovementState,
} from '../contracts';
import { NEUTRAL_MOVE_INPUT } from '../contracts';
import { DEFAULT_FLIGHT, DEFAULT_FLIGHT_EXTRA, type FlightExtra, type WorldBounds } from '../flight/params';
import { canTakeOff, flightSpeedMult } from '../flight/gate';
import { dropFromFlight, overEdge, takeOff } from '../flight/common';
import { stepFree } from '../flight/free';
import { enterCruise, stepCruise } from '../flight/cruise';
import { buildRailIndex, type RailIndex } from '../rails/railMath';
import { enterGrind, exitGrind, findRailCatch, railCatch, stepGrind } from '../rails/grind';
import { integrateAir, startAirDash, tryLand } from './air';
import { newBody, type BodyState, type MountSpec, type StepEnv } from './body';
import { groundJump, leaveGround, stepGround } from './ground';
import { pushHint } from './hints';
import { pickHomingTarget, startHoming, stepHoming } from './homing';
import { lockFeetOn } from '../combat/swarmTuning';   // lane/lock-swarm
import { lockedPace } from './lockFeet';
import { wish, wishInto, type Wish } from './input';
import { isFiniteVec } from './math';
import { movementFeelFor, movementParams, type MovementParams } from './params';
import { defaultMountSpec, dismount, glueRider, mount, mountReason } from './riding';
import { keepInside } from './solid';
import { enterState, forcedState, settleState } from './state';
import { stepWallRun, tryWallRun } from './wallrun';

export { DEFAULT_FLIGHT } from '../flight/params';
export { DEFAULT_MOVEMENT, movementParams, movementFeelFor } from './params';
export { mountSpecFromPartner, defaultMountSpec } from './riding';
export type { MountSpec } from './body';

export interface MovementSystemOptions {
  /** The plan's signature: can the mount fly? One answer for every mount, or per mount id. */
  mountCanFly?: boolean | ((mountId: ActorId) => boolean);
  /** A mount's carry and pace (riding.mountSpecFromPartner). Without it: defaultMountSpec(mountCanFly). */
  mountSpecOf?: (mountId: ActorId) => MountSpec | null;
  /** lane/open-fire: could a full meter fuse at all (the story opened it, the bond reaches a tier)? False: the one FUSE / RIDE button rides. Absent = true. */
  fuseOpen?: () => boolean;
  params?: { [K in keyof MovementParams]?: Partial<MovementParams[K]> };
  flight?: Partial<FlightParams>;
  flightExtra?: Partial<FlightExtra>;
  /** The world's sides for flight. Default: the world's own `bounds` (contracts v2), else none. */
  bounds?: WorldBounds | null;
  /** Whose camera hints to push. Default: the first actor of kind 'player'. */
  localId?: ActorId | null;
  /** Bodies another system moves (this one leaves them alone). */
  skip?: (a: AdventureActor) => boolean;
  /** The seed for every body's generator (the rail balance's wander). */
  seed?: number;
  /**
   * Bodies that fly by nature (A2's flying monsters, a boss): they take off like a fused body, at no energy cost,
   * and one spawned with `wantsFlight` starts in the air. Players never: their flight is fusion or a flying mount.
   */
  innateFlyer?: (a: AdventureActor) => boolean;
  /**
   * The top ground speed while hard-locked on a target (the locked circle, CombatMovement's eight-way). [TUNE] default
   * the jog (6 m/s): circling is a fight's footwork, not a run.
   */
  lockedTopSpeed?: number;
  /**
   * lane/city-c9 (the city's bike and board, `city.vehicles`): a ground top speed for a body that rides something the host draws
   * (m/s, exact, like a mount's), or undefined for the body's own run. Absent (every mode but the city) = today exactly.
   */
  rideTopOf?: (a: AdventureActor) => number | undefined;
  /**
   * lane/travel: a building's face stops a body in the air and in flight, and it slides along (movement/solid.ts). The open places set
   * it; absent (the story, the royale, the yard) = the old air, where a body that enters a face comes out on its roof.
   */
  solidAir?: boolean;
  /**
   * lane/br-edge: the edge of the ground, for a place with nothing past it. No body this system moves ends a step outside it, whoever it is and whatever
   * moved it (a run, a jump, a dash, a knockback, a mount, a fall while down). Sides only: walls, roofs and flight are as they were. Absent = no such rule.
   */
  keepIn?: WorldBounds | null;
  /**
   * lane/travel (`travel.flow`; the owner, 2026-12-28: run, board, ramp, jump, fly, land running, in one motion). True for a body now:
   *   it flies on its own, at no cost: a second jump press in the air takes off (the fused body's own button), L1 lets down;
   *   it keeps its speed at every change: flight eases down to its own top instead of braking to it, a jump off a ramp adds the
   *   climb, and a cruise let down to the ground touches down at speed and runs out;
   *   ground nobody may stand on (world.edge: the sea, the hills) is flown over, never landed on.
   * False or absent = the rule of 2026-10-06 exactly (flight is fused, or on a flying partner): the story and the royale never set it.
   */
  flow?: (a: AdventureActor) => boolean;
}

/**
 * lane/travel: something the player sits in that moves them itself (the open world's plane, lib/adventure/travel/plane). Asked before the
 * player's own step, once the forced states are done. True: it wrote the body this step. Null (every mode until a place sets one) = today.
 */
export interface Carrier { step(a: AdventureActor, b: BodyState, inp: MoveInput, env: StepEnv, dt: number): boolean }

/**
 * quality pass 12 (the open world's traversal kit, lib/adventure/traverse): a place may hand the system a kit that moves the PLAYER's
 * body itself on some steps (a climb, a vault, a charged jump, the hover board) and holds it out of solid faces in the air. ABSENT
 * (every mode until a place sets one, and the hub and the city with every traverse.* switch at 0) = today exactly.
 */
export interface TraverseHook {
  /** Before a body's own step, once the forced states, the combat hold and the mount are done. True: the kit moved the body this
   *  step, and the body's own step is skipped. `groundTop` is the ground top speed this step would use (a ride's pace), if any. */
  pre(a: AdventureActor, b: BodyState, inp: MoveInput, w: Wish, env: StepEnv, dt: number, groundTop: number | undefined): boolean;
  /** Straight after the air's own move, before the landing check. */
  air(a: AdventureActor, b: BodyState, env: StepEnv): void;
}

/** A fused partner's body is inside its player (contracts v2: A3's while fused). */
export const isFusedPartner = (a: AdventureActor): boolean => a.kind === 'partner' && a.fusion.active;

/** What a view (or a test, or A2's spin-attack check) can read about a body's traversal. Refreshed by inspect(). */
export interface MovementTelemetry {
  id: ActorId;
  state: MovementState;
  /** The speed that matters in this state: run, rail, or airspeed (m/s), and it over that state's top. */
  speed: number;
  speed01: number;
  flowTier: number;
  flow01: number;
  /** In the spin ball (a jump, a homing dash): a damaging body for A2. */
  spinning: boolean;
  skidding: boolean;
  airDashing: boolean;
  homingTargetId: ActorId | null;
  homingChain: number;
  rail: { lean: number; needle: number; turn: number; tricking: boolean; trickChain: number; switching: boolean };
  flight: { mode: 'free' | 'cruise'; bank: number; pitch: number; glide: boolean; dashing: boolean; boomAtSec: number | null; reserve01: number };
  /** A mount's flight stamina 0..1, or null for a body that is not a mount. */
  mountStamina01: number | null;
  jumpedAt: number;
  landedAt: number;
  /** How hard the last touchdown was (m/s downward). */
  landedMps: number;
}

export interface MovementSystem extends AdventureSystem {
  /** The body's traversal telemetry (one object per body, refreshed by this call). Null for a body never stepped. */
  inspect(id: ActorId): Readonly<MovementTelemetry> | null;
  /** The rail network as baked for the current world (rebuilt when world.rails changes identity). */
  railIndex(): RailIndex | null;
  /** The working record of a body (tests and the debug overlay). */
  bodyOf(id: ActorId): Readonly<BodyState> | null;
  /** Forget a body (respawn, a net handover): the next step rebuilds it from the actor. */
  reset(id?: ActorId): void;
  /** lane/br-online: write the record of a body another page steps (its clip and tilt are read from it), and enough of its motion that this
   *  page can step it from there if it takes the match over. */
  puppet(a: AdventureActor, world: AdventureStepContext['world'], p: PuppetPose): void;
  /** lane/travel: the player's plane, or none. */
  setCarrier(c: Carrier | null): void;
  /** lane/travel (world.seams): a flyer arrives from another place: in the air here at once, at this place, pace and heading. */
  arrive(a: AdventureActor, bus: AdventureStepContext['bus'], at: { x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; cruise: boolean }): void;
  /** quality pass 12: the open world's traversal kit for bodies that carry nobody (null: none, today's movement exactly). */
  setTraverse(hook: TraverseHook | null): void;
  readonly params: MovementParams;
  readonly flight: FlightParams;
}

/** What a page that draws knows of a body's traversal (lane/br-online). */
export interface PuppetPose {
  tSec: number;
  cruise: boolean; glide: boolean; bank: number; pitch: number;
  lean: number; tricking: boolean; switching: boolean;
  skidding: boolean; airDashing: boolean; homing: boolean;
}

const NEUTRAL: MoveInput = NEUTRAL_MOVE_INPUT as MoveInput;
const ZERO_WISH: Wish = wish();

function newTelemetry(id: ActorId): MovementTelemetry {
  return {
    id, state: 'ground', speed: 0, speed01: 0, flowTier: 0, flow01: 0, spinning: false, skidding: false,
    airDashing: false, homingTargetId: null, homingChain: 0,
    rail: { lean: 0, needle: 0, turn: 0, tricking: false, trickChain: 0, switching: false },
    flight: { mode: 'free', bank: 0, pitch: 0, glide: false, dashing: false, boomAtSec: null, reserve01: 0 },
    mountStamina01: null, jumpedAt: -Infinity, landedAt: -Infinity, landedMps: 0,
  };
}

export function createMovementSystem(opts: MovementSystemOptions = {}): MovementSystem {
  const params = movementParams(opts.params ?? {});
  const flight: FlightParams = {
    ...DEFAULT_FLIGHT, ...opts.flight,
    drainPerSec: { ...DEFAULT_FLIGHT.drainPerSec, ...opts.flight?.drainPerSec },
  };
  const fx: FlightExtra = { ...DEFAULT_FLIGHT_EXTRA, ...opts.flightExtra };
  const seed = opts.seed ?? 0x5eed;
  const bodies = new Map<ActorId, BodyState>();
  const telemetry = new Map<ActorId, MovementTelemetry>();
  /** The PRQ inputs each body's feel was derived from (re-derived only when they change: no per-tick string keys). */
  const feelBand = new Map<ActorId, { band: string; mental: number | undefined }>();
  const riderOf = new Map<ActorId, AdventureActor>();
  /** Riders at the start of the step: one who mounts this tick is already seated and is not stepped again. */
  const seated = new Set<ActorId>();
  const w: Wish = wish();
  const caught = railCatch();
  /** The ground's catch: the air's window, tighter (a rail at the feet, not one beside the runner). [TUNE] 0.6 m */
  const groundRail = { ...params.rail, catchReach: Math.min(0.6, params.rail.catchReach) };
  const lastGood = { x: 0, y: 0, z: 0 };
  let rails: RailIndex | null = null;
  let carrier: Carrier | null = null;   // lane/travel (setCarrier): null = today
  let trav: TraverseHook | null = null;   // quality pass 12 (setTraverse): null = today
  /** [TUNE] 6 m/s: the plan's jog. */
  const lockedTop = opts.lockedTopSpeed ?? params.ground.jogSpeed;
  /** The input with the sprint let go (one object, refilled: no allocation). */
  const sprintless: MoveInput = { ...NEUTRAL, move: { x: 0, y: 0 }, look: { x: 0, y: 0 } };
  const noSprint = (inp: MoveInput): MoveInput => {
    Object.assign(sprintless, inp);
    sprintless.dashHeld = false;
    return sprintless;
  };

  const keep = opts.keepIn ?? null;   // lane/br-edge
  const canFly = (id: ActorId): boolean =>
    typeof opts.mountCanFly === 'function' ? opts.mountCanFly(id) : !!opts.mountCanFly;
  const specOf = (id: ActorId): MountSpec | null => {
    if (opts.mountSpecOf) return opts.mountSpecOf(id);
    return defaultMountSpec(canFly(id));
  };

  const env: StepEnv = {
    tSec: 0, world: null as unknown as StepEnv['world'], bus: null as unknown as StepEnv['bus'], p: params, flight, fx,
    rails: null as unknown as RailIndex, bounds: opts.bounds ?? null, hint: null, freeFlight: false, solidAir: opts.solidAir === true, flow: false,
  };

  function bodyFor(a: AdventureActor): BodyState {
    let b = bodies.get(a.id);
    if (!b) {
      b = newBody(a.id, seed);
      b.heading = a.facingYaw;
      b.speed = Math.hypot(a.vel.x, a.vel.z);
      bodies.set(a.id, b);
    }
    const fb = feelBand.get(a.id), mental = a.stats.attrs?.mental;
    if (!fb || fb.band !== a.stats.prqBand || fb.mental !== mental) {
      b.feel = movementFeelFor(a.stats);
      feelBand.set(a.id, { band: a.stats.prqBand, mental });
    }
    return b;
  }

  /** An A2 impulse: added to the velocity once, then cleared. A launch takes a body off the ground or a rail. */
  function applyImpulse(a: AdventureActor, b: BodyState): void {
    const im = a.impulse!;
    a.impulse = null;
    if (!isFiniteVec(im)) return;
    if (a.state === 'grind') exitGrind(a, b, 'hit', env);
    if (a.state === 'wallrun') { b.wall = null; enterState(a, 'air', env.bus); }
    if (b.homingId) { const id = b.homingId; b.homingId = null; env.bus.emit('homing', { actorId: a.id, targetId: id, hit: false }); }
    if (a.state === 'flight' && b.fl.mode === 'cruise') { b.fl.mode = 'free'; b.fl.bank = 0; }
    // lane/fight-moves: a body that is still reeling on its feet is pushed and launched like any other. It was not: the push was added and then
    // overwritten by the ground step, so no blow after the first of a string ever moved or lifted a foe.
    const reeling = a.state === 'stunned' && a.grounded && a.kind === 'monster';
    if (a.state === 'ground' || reeling) {
      a.vel.x = Math.sin(b.heading) * b.speed; a.vel.z = Math.cos(b.heading) * b.speed;
    }
    a.vel.x += im.x; a.vel.y += im.y; a.vel.z += im.z;
    if (a.state === 'ground' || reeling) {
      b.speed = Math.hypot(a.vel.x, a.vel.z);
      if (b.speed > 0.1) b.heading = Math.atan2(a.vel.x, a.vel.z);
      if (im.y > 0.5) { if (reeling) { a.grounded = false; b.rising = false; b.skidding = false; } else leaveGround(a, b, env); b.coyote = Infinity; }
    }
    if (im.y > 0.5 && !a.grounded) b.launched = true;
  }

  /** A2's warp (a substitution's landing spot): put the body there on the ground, once (contracts v2). */
  function applyWarp(a: AdventureActor, b: BodyState): void {
    const wp = a.warp!;
    a.warp = null;
    if (!isFiniteVec(wp)) return;
    if (a.state === 'grind') exitGrind(a, b, 'hit', env);
    if (b.wall) b.wall = null;
    const gy = env.world.groundY(wp.x, wp.z);
    a.pos.x = wp.x; a.pos.z = wp.z;
    a.pos.y = gy ?? wp.y;
    a.vel.x = 0; a.vel.z = 0; a.vel.y = 0; b.speed = 0;
    if (gy !== null && a.state !== 'flight') { a.grounded = true; if (a.state === 'air' || a.state === 'wallrun') enterState(a, 'ground', env.bus); }
  }

  /**
   * A combat verb holds the body (moveLockSec > 0): no steering of A1's own. The body rides the velocity A2 set through
   * its impulse — along the ground (steps, ledges and walls still apply), through the air under gravity, or in flight.
   */
  function carried(a: AdventureActor, b: BodyState, dt: number): void {
    if (a.state === 'flight') { a.pos.x += a.vel.x * dt; a.pos.y += a.vel.y * dt; a.pos.z += a.vel.z * dt; return; }
    if (!a.grounded || a.state === 'air') {
      integrateAir(a, b, NEUTRAL, ZERO_WISH, env, dt);
      tryLand(a, b, env);
      return;
    }
    const g = params.ground;
    const sp = Math.hypot(a.vel.x, a.vel.z);
    b.speed = sp;
    if (sp > 0.1) b.heading = Math.atan2(a.vel.x, a.vel.z);
    const nx = a.pos.x + a.vel.x * dt, nz = a.pos.z + a.vel.z * dt;
    const gy = env.world.groundY(nx, nz);
    a.vel.y = 0;
    if (gy !== null && gy - a.pos.y > g.stepUp) { a.vel.x = 0; a.vel.z = 0; b.speed = 0; }
    else if (gy === null || a.pos.y - gy > g.stepDown) { a.pos.x = nx; a.pos.z = nz; leaveGround(a, b, env); }
    else { a.pos.x = nx; a.pos.z = nz; a.pos.y = gy; }
  }

  /** The yaw from a hard-locked body to its live target, or null (no hard lock, the target gone or down). */
  function lockYaw(a: AdventureActor): number | null {
    const lk = a.lock;
    if (!lk || !lk.hard) return null;
    const t = env.world.actors.get(lk.actorId);
    if (!t || !(t.stats.hp.cur > 0)) return null;
    const dx = t.pos.x - a.pos.x, dz = t.pos.z - a.pos.z;
    return dx * dx + dz * dz > 1e-6 ? Math.atan2(dx, dz) : null;
  }

  /** No control (stunned, down): the body keeps moving, slows, falls and lands. */
  function passive(a: AdventureActor, b: BodyState, dt: number): void {
    if (a.grounded) {
      const st = a.state;
      stepGround(a, b, NEUTRAL, ZERO_WISH, env, dt);
      if (a.state !== st) enterState(a, st, env.bus);   // a ledge does not end a stun
      if (!a.grounded) b.coyote = Infinity;
      return;
    }
    integrateAir(a, b, NEUTRAL, ZERO_WISH, env, dt);
    const gy = env.world.groundY(a.pos.x, a.pos.z);
    if (gy !== null && a.pos.y <= gy && a.vel.y <= 0) {
      a.pos.y = gy; a.vel.y = 0; a.grounded = true; b.launched = false;
      b.speed = Math.hypot(a.vel.x, a.vel.z);
      if (b.speed > 0.1) b.heading = Math.atan2(a.vel.x, a.vel.z);
    }
  }

  function leaveForced(a: AdventureActor, b: BodyState): void {
    if (a.state === 'grind') exitGrind(a, b, 'hit', env);
    if (a.state === 'flight') dropFromFlight(a, b, env);
    if (b.wall) b.wall = null;
    if (b.homingId) { const id = b.homingId; b.homingId = null; env.bus.emit('homing', { actorId: a.id, targetId: id, hit: false }); }
    a.wantsFlight = false;
    b.spinning = false; b.rising = false; b.airDashT = 0;
  }

  function flightStep(a: AdventureActor, b: BodyState, inp: MoveInput, dt: number, source: FlightSource, spec: MountSpec | null): void {
    const mult = flightSpeedMult(source, a.fusion.tier, spec?.flySpeedMult ?? 1, fx, b.feel.flight);
    if (b.fl.mode === 'cruise') stepCruise(a, b, inp, env, dt, source, mult);
    else stepFree(a, b, inp, w, env, dt, source, mult);
    if (a.state === 'flight') {
      if (b.fl.mode === 'cruise') pushHint(env, 'cruise', a.id, 8 + 12 * Math.min(1, b.fl.speed / (flight.cruiseSpeed * mult)));
      else pushHint(env, 'flight', a.id, 4 * Math.min(1, Math.hypot(a.vel.x, a.vel.y, a.vel.z) / (flight.freeSpeed * mult)));
    }
  }

  /** The air's one button, in priority order: coyote jump, homing, wall run, take off, air dash, else buffer it. */
  function airPress(a: AdventureActor, b: BodyState, source: FlightSource | null, isMount: boolean, rider: AdventureActor | null): void {
    if (b.coyote <= params.air.coyoteSec) { groundJump(a, b, env); return; }
    if (!isMount) {
      const t = pickHomingTarget(a, env.world, params.homing, b.lastHomedId);
      if (t) { startHoming(a, b, t); return; }
      if (tryWallRun(a, b, env)) return;
    }
    if (source) {
      takeOff(a, b, env);
      if (rider) rider.wantsFlight = true;
      return;
    }
    if (!isMount && startAirDash(a, b, w, env)) return;
    b.jumpBuffer = params.air.jumpBufferSec;
  }

  function stepBody(a: AdventureActor, ctx: AdventureStepContext, dt: number): void {
    const b = bodyFor(a);
    env.flow = false;
    a.stateSec += dt;
    if (b.recatchT > 0) b.recatchT = Math.max(0, b.recatchT - dt);
    const rider = riderOf.get(a.id) ?? null;
    const isMount = !!rider;
    const spec = isMount ? specOf(a.id) : null;
    const inp = (rider ? ctx.inputs.get(rider.id) : ctx.inputs.get(a.id)) ?? NEUTRAL;
    wishInto(inp, params.ground.deadzone, w);
    lastGood.x = a.pos.x; lastGood.y = a.pos.y; lastGood.z = a.pos.z;

    if (a.warp) applyWarp(a, b);
    if (a.impulse) applyImpulse(a, b);

    // Another lane's field forces the state: down or stunned.
    const forced = forcedState(a);
    if (forced === 'ko' || forced === 'stunned') {
      if (a.state !== forced) { leaveForced(a, b); enterState(a, forced, env.bus); }
      passive(a, b, dt);
      a.spinning = false;
      return;
    }
    if (carrier && !isMount && a.kind === 'player' && carrier.step(a, b, inp, env, dt)) return;   // lane/travel
    if (a.state === 'ko' || a.state === 'stunned' || a.state === 'riding') enterState(a, settleState(a.grounded), env.bus);

    // A combat verb holds the body (contracts v2 moveLockSec): carried, not steered. A rail or a wall lets go first.
    if ((a.moveLockSec ?? 0) > 0 && !isMount && a.state !== 'grind' && a.state !== 'wallrun') {
      if (b.homingId) { const id = b.homingId; b.homingId = null; env.bus.emit('homing', { actorId: a.id, targetId: id, hit: false }); }
      carried(a, b, dt);
      const ly = lockYaw(a);
      if (ly !== null) a.facingYaw = ly;
      else if (Math.hypot(a.vel.x, a.vel.z) > 0.5) a.facingYaw = Math.atan2(a.vel.x, a.vel.z);
      a.spinning = b.spinning;
      return;
    }

    env.flow = !isMount && a.kind === 'player' && !!opts.flow?.(a);   // lane/travel
    // The mount verb (a body that carries nobody, beside its partner).
    if (!isMount && inp.fuse && a.partnerId && (a.state === 'ground' || a.state === 'air')) {
      const m = env.world.actors.get(a.partnerId);
      const mSpec = m ? specOf(m.id) : null;
      const taken = m ? riderOf.get(m.id)?.id ?? null : null;
      if (m && mountReason(a, m, mSpec, params.ride.mountReach, taken, opts.fuseOpen?.() ?? true) === 'ok') {
        mount(a, b, m, env);
        riderOf.set(m.id, a);
        glueRider(a, m, mSpec!.seatHeight);
        return;
      }
    }

    // Flight's source: the fusion for a body on its own, the mount's wings for a body carrying a rider.
    if (isMount && spec && spec.canFly && b.mountStaminaMax === 0) { b.mountStaminaMax = spec.staminaMax; b.mountStamina = spec.staminaMax; }
    const innate = !isMount && a.kind !== 'player' && (a.canFly === true || !!opts.innateFlyer?.(a));
    const flow = env.flow;
    const source: FlightSource | null = isMount
      ? (spec?.canFly && a.stats.hp.cur > 0 ? 'mount' : null)
      : innate || flow ? 'fusion' : canTakeOff(a, false);
    env.freeFlight = innate || flow;
    const locked = lockYaw(a);
    const rideTop = !isMount && opts.rideTopOf ? opts.rideTopOf(a) : undefined;   // lane/city-c9: the city's bike or board (absent: today)
    const groundTop = isMount && spec ? spec.groundSpeed * b.feel.run
      : rideTop !== undefined && rideTop > 0 ? rideTop * b.feel.run
      : a.kind !== 'player' && a.maxSpeed !== undefined && a.maxSpeed > 0 ? a.maxSpeed
      : locked !== null ? lockedTop * b.feel.run * (lockFeetOn() && a.kind === 'player' ? lockedPace(w, locked) : 1)   // lane/lock-swarm
      : undefined;

    // A body that already wants flight and has a source flies (contracts: fusion.active && wantsFlight → 'flight'):
    // a restored save, a net handover, a monster spawned on the wing.
    // A4: an innate flyer that landed (a dive, a knock-down) takes off again when its brain asks to climb.
    if (source && (a.wantsFlight || (innate && inp.ascendHeld)) && (a.state === 'ground' || a.state === 'air')) takeOff(a, b, env);

    // quality pass 12: the traversal kit may take the step (null, or false: the body's own step, as before)
    const took = trav !== null && !isMount && trav.pre(a, b, inp, w, env, dt, groundTop);
    if (!took) switch (a.state) {
      case 'flight': {
        if (!source) { dropFromFlight(a, b, env); if (rider) rider.wantsFlight = false; break; }
        flightStep(a, b, inp, dt, source, spec);
        // lane/lock-swarm (combat.lockFeet): free flight keeps its front to the enemy; the cruise flies where it points
        if (locked !== null && !isMount && lockFeetOn() && b.fl.mode !== 'cruise') a.facingYaw = locked;
        break;
      }
      case 'grind':
        stepGrind(a, b, inp, w, env, dt);
        break;
      case 'wallrun':
        stepWallRun(a, b, inp, env, dt);
        break;
      case 'ground': {
        b.coyote = 0;
        if (inp.jump || b.jumpBuffer > 0) { groundJump(a, b, env); integrateAir(a, b, inp, w, env, dt); if (trav && !isMount) trav.air(a, b, env); break; }
        // The sprint (held dash) runs on stamina: an empty bar stops it (A2's handoff; read, never written).
        stepGround(a, b, inp.dashHeld && !(a.stats.stamina.cur > 0) ? noSprint(inp) : inp, w, env, dt, groundTop);
        if (locked !== null && a.state === 'ground') a.facingYaw = lockYaw(a) ?? locked;
        else if (a.state === 'ground' && b.speed <= 0.1) { const sy = swingYaw(a); if (sy !== null) { a.facingYaw = sy; b.heading = sy; } }   // lane/fight-moves
        // A low rail run onto from the ground (a tighter window than the air's catch).
        if (!isMount && a.state === 'ground' && b.speed > 2 && b.recatchT <= 0) {
          if (findRailCatch(env.rails, a.pos, a.vel, a.facingYaw, groundRail, b.recatchId, caught)) enterGrind(a, b, caught, env);
        }
        break;
      }
      case 'air':
      default: {
        if (b.homingId) { stepHoming(a, b, env, dt); break; }
        if (inp.jump) airPress(a, b, source, isMount, rider);
        if (a.state !== 'air') break;
        if (b.homingId) { stepHoming(a, b, env, dt); break; }
        if (inp.dash && !isMount && b.airDashT <= 0) startAirDash(a, b, w, env);
        integrateAir(a, b, inp, w, env, dt);
        if (trav && !isMount) trav.air(a, b, env);   // quality pass 12
        if (!isMount && findRailCatch(env.rails, a.pos, a.vel, a.facingYaw, params.rail, b.recatchT > 0 ? b.recatchId : null, caught)) {
          enterGrind(a, b, caught, env);
          break;
        }
        // lane/travel: over the sea or the hills there is nothing to land on, so a body that can fly is flying again
        if (flow && source && a.vel.y <= 0 && overEdge(a, env)) { takeOff(a, b, env); break; }
        if (tryLand(a, b, env) && b.jumpBuffer > 0) groundJump(a, b, env);
        if (locked !== null && !isMount && lockFeetOn() && !b.homingId && b.airDashT <= 0 && a.kind === 'player') a.facingYaw = locked;   // lane/lock-swarm
        break;
      }
    }

    // A mount's wings rest on the ground (FlightController: +6/s while not flying).
    if (b.mountStaminaMax > 0 && a.state !== 'flight') {
      b.mountStamina = Math.min(b.mountStaminaMax, b.mountStamina + fx.mountRegenPerSec * dt);
    }
    // lane/travel: in the open places nobody runs, jumps or steps out of a plane past the world's side (the city's north side was a fall for ever)
    const bd = env.solidAir && a.kind === 'player' ? env.bounds : null;
    if (bd) keepInside(a, bd);
    // The last line of defence: a non-finite position never leaves this system.
    if (!isFiniteVec(a.pos) || !isFiniteVec(a.vel)) {
      a.pos.x = lastGood.x; a.pos.y = lastGood.y; a.pos.z = lastGood.z;
      a.vel.x = 0; a.vel.y = 0; a.vel.z = 0; b.speed = 0;
    }
    if (a.grounded || a.state !== 'air') b.launched = false;
    a.spinning = b.spinning;
  }

  function stepRider(r: AdventureActor, ctx: AdventureStepContext, dt: number): void {
    const b = bodyFor(r);
    r.stateSec += dt;
    const m = env.world.actors.get(r.ridingId!);
    const inp = ctx.inputs.get(r.id) ?? NEUTRAL;
    const forced = !(r.stats.hp.cur > 0) ? 'ko' : r.stunSec > 0 ? 'stunned' : null;
    const mountDown = !m || !(m.stats.hp.cur > 0) || m.state === 'ko' || m.stunSec > 0;
    const thrown = !!r.impulse && Math.hypot(r.impulse.x, r.impulse.y, r.impulse.z) >= params.ride.throwOffImpulse;
    if (forced || mountDown || thrown || inp.fuse) {
      dismount(r, b, m, env);
      if (r.impulse) applyImpulse(r, b);
      if (forced) enterState(r, forced, env.bus);
      return;
    }
    r.impulse = null;   // a small knock is absorbed by the mount
    r.warp = r.warp ? null : r.warp;   // a seated rider is never teleported off its mount (the mount carries it)
    r.spinning = false;
    if (r.state !== 'riding') enterState(r, 'riding', env.bus);
    const spec = specOf(m!.id) ?? defaultMountSpec(false);
    glueRider(r, m!, spec.seatHeight);
    r.wantsFlight = m!.state === 'flight';
    b.speed = Math.hypot(r.vel.x, r.vel.z);
    if (env.hint) {
      const mb = bodies.get(m!.id);
      if (m!.state === 'flight' && mb?.fl.mode === 'cruise') pushHint(env, 'cruise', r.id, 8 + 12 * Math.min(1, mb.fl.speed / flight.cruiseSpeed));
      else if (m!.state === 'flight') pushHint(env, 'flight', r.id, 2);
      else pushHint(env, 'ride', r.id, 3 * Math.min(1, b.speed / Math.max(1, spec.groundSpeed)));
    }
  }

  function inspect(id: ActorId): Readonly<MovementTelemetry> | null {
    const b = bodies.get(id);
    const a = env.world?.actors.get(id);
    if (!b || !a) return null;
    let t = telemetry.get(id);
    if (!t) { t = newTelemetry(id); telemetry.set(id, t); }
    t.state = a.state;
    const g = params.ground;
    if (a.state === 'grind' && a.rail) { t.speed = a.rail.speed; t.speed01 = a.rail.speed / (params.rail.topSpeed * b.feel.grind); }
    else if (a.state === 'flight') {
      t.speed = b.fl.mode === 'cruise' ? b.fl.speed : Math.hypot(a.vel.x, a.vel.y, a.vel.z);
      t.speed01 = t.speed / (b.fl.mode === 'cruise' ? flight.cruiseSpeed : flight.freeSpeed);
    } else { t.speed = Math.hypot(a.vel.x, a.vel.z); t.speed01 = t.speed / (g.flowTopSpeeds[3] * b.feel.run); }
    t.flowTier = b.flow.tier; t.flow01 = b.flow.frac;
    t.spinning = b.spinning; t.skidding = b.skidding; t.airDashing = b.airDashT > 0;
    t.homingTargetId = b.homingId; t.homingChain = b.homingChain;
    t.rail.lean = b.lean; t.rail.needle = b.balance.needle; t.rail.turn = b.turn; t.rail.tricking = b.trickT > 0;
    t.rail.trickChain = b.trickChain; t.rail.switching = b.hopT > 0;
    t.flight.mode = b.fl.mode; t.flight.bank = b.fl.bank; t.flight.pitch = b.fl.pitch; t.flight.glide = b.fl.glide;
    t.flight.dashing = b.fl.dashT > 0; t.flight.boomAtSec = b.fl.boomAtSec;
    t.flight.reserve01 = a.state === 'flight'
      ? (b.mountStaminaMax > 0 && riderOf.has(id) ? b.mountStamina / b.mountStaminaMax : a.stats.energy.cur / Math.max(1, a.stats.energy.max))
      : 1;
    t.mountStamina01 = b.mountStaminaMax > 0 ? b.mountStamina / b.mountStaminaMax : null;
    t.jumpedAt = b.jumpedAt; t.landedAt = b.landedAt; t.landedMps = b.landedMps;
    return t;
  }

  return {
    id: 'adventure.movement',
    params,
    flight,
    step(ctx: AdventureStepContext, dt: number): void {
      const world = ctx.world;
      if (!rails || rails.net !== world.rails) rails = buildRailIndex(world.rails);
      env.tSec = ctx.tSec; env.world = world; env.bus = ctx.bus; env.rails = rails;
      env.bounds = opts.bounds !== undefined ? opts.bounds : world.bounds ?? null;
      let localId = opts.localId ?? null;
      riderOf.clear(); seated.clear();
      for (const a of world.actors.values()) {
        if (!localId && opts.localId === undefined && a.kind === 'player') localId = a.id;
        if (a.ridingId) { riderOf.set(a.ridingId, a); seated.add(a.id); }
      }
      for (const a of world.actors.values()) {
        if (a.ridingId || isFusedPartner(a) || opts.skip?.(a)) continue;
        env.hint = a.id === localId ? ctx.hint : null;
        stepBody(a, ctx, dt * ctx.timeScaleOf(a.id));
      }
      for (const a of world.actors.values()) {
        if (!a.ridingId || !seated.has(a.id) || opts.skip?.(a)) continue;
        env.hint = a.id === localId ? ctx.hint : null;
        stepRider(a, ctx, dt * ctx.timeScaleOf(a.id));
      }
      env.hint = null;
      if (keep) for (const a of world.actors.values()) if (!opts.skip?.(a)) keepInside(a, keep);   // lane/br-edge: last, so no way out of a body's step is missed
    },
    inspect,
    puppet(a, world, p): void {
      env.world ??= world;
      const b = bodyFor(a), up = a.vel.y;
      const wasDown = b.coyote === 0;
      // the one-beat clips: left the ground going up, and came back to it (how hard: the fall kept from the last frame in the air)
      if (wasDown && !a.grounded && up > 2) b.jumpedAt = p.tSec;
      if (!a.grounded) b.landedMps = Math.max(0, -up);
      else if (!wasDown) b.landedAt = p.tSec;
      b.coyote = a.grounded ? 0 : Infinity;
      b.speed = Math.hypot(a.vel.x, a.vel.z);
      b.heading = b.speed > 0.5 ? Math.atan2(a.vel.x, a.vel.z) : a.facingYaw;
      b.skidding = p.skidding; b.spinning = !!a.spinning;
      b.airDashT = p.airDashing ? 0.05 : 0;
      b.homingId = p.homing ? a.lock?.actorId ?? a.id : null;
      b.lean = p.lean; b.trickT = p.tricking ? 0.05 : 0; b.hopT = p.switching ? 0.05 : 0;
      b.fl.mode = p.cruise ? 'cruise' : 'free'; b.fl.glide = p.glide; b.fl.bank = p.bank; b.fl.pitch = p.pitch;
      b.fl.heading = b.heading; b.fl.speed = Math.hypot(a.vel.x, a.vel.y, a.vel.z);
    },
    railIndex: () => rails,
    setCarrier(c: Carrier | null): void { carrier = c; },   // lane/travel
    arrive(a, bus, at): void {
      env.bus = bus;   // a place just built has not stepped yet
      const b = bodyFor(a);
      a.pos.x = at.x; a.pos.y = at.y; a.pos.z = at.z;
      takeOff(a, b, env);
      a.vel.x = at.vx; a.vel.y = at.vy; a.vel.z = at.vz;
      a.facingYaw = b.heading = at.yaw;
      if (at.cruise) enterCruise(a, b);
    },
    bodyOf: (id) => bodies.get(id) ?? null,
    setTraverse(hook: TraverseHook | null): void { trav = hook; },
    reset(id?: ActorId): void {
      if (id === undefined) { bodies.clear(); telemetry.clear(); feelBand.clear(); return; }
      bodies.delete(id); telemetry.delete(id); feelBand.delete(id);
    },
    dispose(): void { bodies.clear(); telemetry.clear(); feelBand.clear(); riderOf.clear(); seated.clear(); rails = null; },
  };
}
