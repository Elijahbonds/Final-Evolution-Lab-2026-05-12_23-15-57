/**
 * THE PLANE IN THE OPEN WORLD (lane/travel, slice 5; the owner, 2026-12-28: "planes"). Walk up, get in, roll down the strip, lift off, fly,
 * land where the ground is flat, clear and long enough, step out while it still rolls, or in the air into your own flight.
 *
 * The flying is the shipped arcade plane (lib/babylon/racing/ArcadeFlight: it never stalls, it levels itself), not a second model. New here
 * is only what that mode never needed: the roll, the lift-off, the landing, and buildings (its floor would carry a plane up a wall).
 *
 * The movement system asks it before the player's own step (`carrier`): while the plane has the player, this writes the body and nothing
 * else does. Outside `movement/` on purpose: ArcadeFlight is written in Vector3, and that folder is kept free of Babylon.
 *
 *   on the ground   stick forward (or dash) rolls, stick back brakes, left and right steer; jump held lifts off once it is fast enough
 *   in the air      stick left and right turn, jump held climbs, L1 (Q) lets down, dash held is full power, stick back is slow and tight
 */
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AdventureActor, MoveInput } from '@/lib/babylon/adventure/contracts';
import type { BodyState, StepEnv } from '@/lib/babylon/adventure/movement/body';
import type { Carrier } from '@/lib/babylon/adventure/movement';
import { boundSteer } from '@/lib/babylon/adventure/flight/cruise';
import { pushHint } from '@/lib/babylon/adventure/movement/hints';
import { enterState } from '@/lib/babylon/adventure/movement/state';
import { ARCADE_TRAINER, forwardOf, spawnArcade, stepArcade, type ArcadeInput, type ArcadeState, type ArcadeTune } from '@/lib/babylon/racing/ArcadeFlight';
import type { TravelPiece } from './templates';

/** assumption: every number is a first cut nobody has felt. [TUNE] */
export const PLANE = {
  /** Top speed, m/s: a phone's city pieces must be in before you are there (docs/TRAVEL-PLAN.md section 4). */
  topPhone: 26, topDesk: 32, coast: 20,
  rollAccel: 8, rollBrake: 14, rollDrag: 2, taxiTurn: 0.9,
  /** With jump held it lifts from this pace; at the second it lifts by itself. */
  liftAt: 15, liftByItself: 21,
  /** Reach of the walk-up, and the hop into the seat. */
  reachM: 6, boardSec: 0.6,
  /** What a landing needs ahead: this long, this wide, this flat. */
  landM: 36, landHalfW: 3, landFlat: 0.3,
  /** Air kept under it unless you are letting it down onto ground it can land on; the ceiling. */
  skimM: 2, ceilingY: 110,
  /** Heading for a building this near (s of flight), it banks for the open side by itself; this wide a look to each side. */
  seeSec: 1.6, lookRad: 0.6,
  /** Nearer than this it turns harder than the stick can, at up to this rate (rad/s) and never
   *  more than this change of velocity in a frame (m/s), and slows; on the ground it brakes for what is ahead (m/s²). */
  hardM: 18, hardTurn: 6, hardPull: 1.45, sightBrake: 60, noseGap: 0.4,
  /** Backing off a wall (m/s). */
  backUp: 2.5,
  /** Out on the ground: a step clear of the wing root while you both move. */
  outSec: 0.3, outM: 1.9,
  /** Half the span and the nose, for walls. */
  halfSpan: 2.8, nose: 1.6,
  /** Left in the air it flies on this long, then stands on its strip again; left on the ground it waits until you are this far. */
  awaySec: 2.5, fetchM: 120,
} as const;

/** The fastest the ground lifts it, m a tick (12 m/s). [TUNE] */
const LIFT_STEP_M = 0.2;
/** On the ground anything taller than this is a wall; in the air it steers round it too, but what it still meets no taller than HOP_M (a hedge, a
 *  kicker, a low roof's edge) it climbs over instead of stopping at. m */
const STEP_M = 0.45, HOP_M = 1.5;

/** What of the plane meets a wall: the nose, the wing tips and the wings' middles (ahead, to the right). */
const BODY: ReadonlyArray<readonly [number, number]> = [[PLANE.nose, 0], [0, PLANE.halfSpan], [0, -PLANE.halfSpan], [0.6, PLANE.halfSpan / 2], [0.6, -PLANE.halfSpan / 2]];

const NOSE = [BODY[0]];

/** A post, a lamp, a tree trunk: under 1 m through both ways. The plane steers round what it sees and brakes for it, but a wing that still swings
 *  into one brushes past: stopping dead on a lamp post is worse than touching it. */
const thin = (env: Pick<StepEnv, 'world'>, x: number, z: number, top: number): boolean => {
  const low = (dx: number, dz: number): boolean => { const g = env.world.groundY(x + dx, z + dz); return g !== null && g <= top; };
  return low(0.8, 0) && low(-0.8, 0) && low(0, 0.8) && low(0, -0.8);
};

/** The metres it needs to stop in, at the brake it uses for what is ahead. */
const stopIn = (pace: number): number => (pace * pace) / (2 * PLANE.sightBrake) + pace / 60 + PLANE.noseGap;

/** Where it stands on a strip: at its near end, facing down it. */
const nearEnd = (strip: TravelPiece): { x: number; y: number; z: number; yaw: number } => {
  const [x, y, z] = strip.at, back = strip.length / 2 - 20;
  return { x: x - Math.sin(strip.yaw) * back, y, z: z - Math.cos(strip.yaw) * back, yaw: strip.yaw };
};

/** The sides with those you only fly along moved off: less than 20 degrees outward and still 14 m from it (a turn there takes 2 m more). [TUNE] */
function alongside(b: NonNullable<StepEnv['bounds']>, x: number, z: number, yaw: number): NonNullable<StepEnv['bounds']> {
  const hx = Math.sin(yaw), hz = Math.cos(yaw), off = (out: number, d: number): number => (out < 0.35 && d > 14 ? 100 : 0);
  return { minX: b.minX - off(-hx, x - b.minX), maxX: b.maxX + off(hx, b.maxX - x), minZ: b.minZ - off(-hz, z - b.minZ), maxZ: b.maxZ + off(hz, b.maxZ - z) };
}

export type PlaneMode = 'parked' | 'board' | 'roll' | 'air' | 'away' | 'out';
/** Why the ground ahead will not do, or null. */
export type NoLanding = 'edge' | 'short' | null;

export class Plane implements Carrier {
  mode: PlaneMode = 'parked';
  readonly s: ArcadeState;
  /** Letting down over ground it cannot land on (the page says so). */
  refused: NoLanding = null;
  private ask: 'in' | 'out' | null = null;
  private t = 0;
  /** Just landed: it does not lift off by itself again until it has slowed. */
  private landed = false;
  private refusedT = 0;
  /** The side it is clearing a building on, kept until it is clear: 0 none. */
  private side = 0;
  /** The share of its pace it really makes: under 1 only right in front of something it cannot turn from in time. */
  private creep = 1;
  /** The step out: which side, how much of it is done, and the way and pace the pilot leaves at. */
  private out = { side: 1, k: 0, yaw: 0, speed: 0 };
  /** Where you were when you got in, and the pace you had. */
  private readonly from = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };
  private readonly tune: ArcadeTune;
  private home: { x: number; y: number; z: number; yaw: number };
  /** From `y` m up, the sides it turns itself back from (one you may cross by is open: world/cloudBase); null, and lower: the ground's own. */
  sides: { y: number; rect: NonNullable<StepEnv['bounds']> } | null = null;
  /** A strip lies along a side: it turns back only near it, and flying along it is not flying out (`alongside`). */
  hugs = false;
  /** False in a place without a strip: it is neither drawn nor near. */
  here = true;

  constructor(strip: TravelPiece, top: number = PLANE.topDesk) {
    this.home = nearEnd(strip);
    this.tune = { ...ARCADE_TRAINER, top, coast: Math.min(PLANE.coast, top) };
    this.s = spawnArcade(new Vector3(this.home.x, this.home.y, this.home.z), strip.yaw, this.tune);
    this.s.speed = 0;
  }

  get flown(): boolean { return this.mode === 'board' || this.mode === 'roll' || this.mode === 'air'; }
  /** Close enough to get in. */
  near(p: { x: number; y: number; z: number }): boolean {
    return this.here && this.mode === 'parked' && Math.hypot(p.x - this.s.pos.x, p.y - this.s.pos.y, p.z - this.s.pos.z) <= PLANE.reachM;
  }
  /** Get in, or out: taken on the next step. */
  getIn(): void { this.ask = 'in'; }
  getOut(): void { this.ask = 'out'; }

  /** You are in another place now: its strip is home (null: it has none). In it, you keep it; else it stands there. */
  standAt(strip: TravelPiece | null): void {
    this.here = !!strip;
    if (strip) this.home = nearEnd(strip);
    if (!this.flown) this.goHome();
  }
  /** Moved with you: into the next place, up into the cloud. */
  shift(d: { x: number; y: number; z: number }): void { this.s.pos.x += d.x; this.s.pos.y += d.y; this.s.pos.z += d.z; }

  /** The ground ahead of a plane at (x, z): can it land and stop there? */
  landing(env: Pick<StepEnv, 'world'>): NoLanding {
    const s = this.s, g = env.world.groundY(s.pos.x, s.pos.z);
    if (g === null || env.world.edge?.(s.pos.x, s.pos.z)) return 'edge';
    const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
    for (let d = 0; d <= PLANE.landM; d += 3) for (const w of [-PLANE.landHalfW, 0, PLANE.landHalfW]) {
      const x = s.pos.x + fx * d + fz * w, z = s.pos.z + fz * d - fx * w, y = env.world.groundY(x, z);
      if (y === null || env.world.edge?.(x, z)) return 'edge';
      if (Math.abs(y - g) > PLANE.landFlat) return 'short';
    }
    return this.room(env, s.heading, g, PLANE.landM, true) < PLANE.landM ? 'short' : null;   // and no post in the way
  }

  step(a: AdventureActor, b: BodyState, inp: MoveInput, env: StepEnv, dt: number): boolean {
    const s = this.s, ask = this.ask;
    this.ask = null;
    if (this.mode === 'away') this.flyOn(env, dt);
    else if (this.mode === 'parked') {
      if (ask === 'in' && this.near(a.pos)) {
        this.mode = 'board'; this.t = 0;
        this.from.x = a.pos.x; this.from.y = a.pos.y; this.from.z = a.pos.z; this.from.vx = a.vel.x; this.from.vz = a.vel.z;
        // the run you came with goes into the roll (only what points down the strip)
        s.speed = Math.max(0, a.vel.x * Math.sin(s.heading) + a.vel.z * Math.cos(s.heading));
      } else if (Math.hypot(a.pos.x - s.pos.x, a.pos.z - s.pos.z) > PLANE.fetchM) this.goHome();
    }
    if (this.mode === 'out') return this.stepOut(a, b, env, dt);
    if (!this.flown) return false;
    if (ask === 'out') { this.leave(a, b, inp, env); return true; }

    if (this.mode === 'air') this.air(inp, env, dt);
    else this.roll(inp, env, dt);

    const f = forwardOf(s);
    let k = 1;
    if (this.mode === 'board') { this.t += dt; k = Math.min(1, this.t / PLANE.boardSec); if (k >= 1) this.mode = 'roll'; }
    // from your own run into the seat's motion: both ends keep their pace (a plain slide left the seat with a jolt of 18 m/s)
    const e = k * k * k * (k * (k * 6 - 15) + 10), hop = Math.sin(Math.PI * k), ax = this.from.x + this.from.vx * this.t, az = this.from.z + this.from.vz * this.t;
    a.pos.x = ax + (s.pos.x - ax) * e; a.pos.z = az + (s.pos.z - az) * e;
    a.pos.y = this.from.y + (s.pos.y - this.from.y) * e + hop * hop * 0.8;
    if (k >= 1) { a.pos.x = s.pos.x; a.pos.y = s.pos.y; a.pos.z = s.pos.z; }
    a.vel.x = f.x * s.speed; a.vel.y = f.y * s.speed; a.vel.z = f.z * s.speed;
    a.facingYaw = s.heading;
    a.grounded = this.mode !== 'air';
    a.wantsFlight = false;
    b.speed = Math.hypot(a.vel.x, a.vel.z); b.heading = s.heading; b.spinning = false; b.jumpBuffer = 0;
    enterState(a, 'riding', env.bus);
    pushHint(env, 'cruise', a.id, 10 * Math.min(1, s.speed / this.tune.top));
    return true;
  }

  private roll(inp: MoveInput, env: StepEnv, dt: number): void {
    const s = this.s, go = inp.move.y > 0.2 || inp.dashHeld, stop = inp.move.y < -0.3 && !inp.dashHeld;
    if (stop) s.speed = Math.max(s.speed > 0 ? 0 : -PLANE.backUp, s.speed - PLANE.rollBrake * dt);
    else if (go && !(this.landed && s.speed >= PLANE.liftAt)) { if (s.speed < this.tune.top) s.speed = Math.min(this.tune.top, s.speed + PLANE.rollAccel * dt); }
    else s.speed = s.speed > 0 ? Math.max(0, s.speed - PLANE.rollDrag * dt) : 0;
    const turned = s.heading + inp.move.x * PLANE.taxiTurn * Math.max(0.35, Math.min(1, Math.abs(s.speed) / 5)) * dt;
    if (this.mayTurn(env, turned, s.pos.y, Math.max(0, s.speed), true)) s.heading = turned;
    s.pitch *= Math.max(0, 1 - 8 * dt); s.roll *= Math.max(0, 1 - 8 * dt); s.yawAt = 0;
    // it stops short of a post, a wall and the water's edge: the pace it can still lose before what is ahead
    if (s.speed > 0) {
      const need = stopIn(s.speed) + 1;
      const free = Math.max(0, this.room(env, s.heading, s.pos.y, need, true) - PLANE.noseGap);
      s.speed = Math.max(0, Math.min(s.speed, Math.max(Math.sqrt(2 * PLANE.sightBrake * free), s.speed - 2 * PLANE.sightBrake * dt)));
    }
    const dx = Math.sin(s.heading) * s.speed * dt, dz = Math.cos(s.heading) * s.speed * dt;
    // the pilot is never in a wall or over the water's edge; a wing that swung into something is stopped by the brake above, not in one frame
    const gx = s.pos.x + dx, gz = s.pos.z + dz, g0 = env.world.groundY(gx, gz);
    if (g0 === null || env.world.edge?.(gx, gz) || (g0 > s.pos.y + STEP_M && !thin(env, gx, gz, s.pos.y + STEP_M))) { s.speed = 0; return; }
    if (s.speed < 0 && this.blocked(env, gx, gz, s.pos.y, true) && !this.blocked(env, s.pos.x, s.pos.z, s.pos.y, true)) { s.speed = 0; return; }
    s.pos.x += dx; s.pos.z += dz;
    const g = env.world.groundY(s.pos.x, s.pos.z);
    if (g !== null && g > s.pos.y + STEP_M) { /* brushing past a post: never up it */ }
    else if (g !== null && s.pos.y - g <= env.p.ground.stepDown) s.pos.y = g;
    else this.lift();                                                        // off a roof or a quay: it flies
    if ((s.speed >= PLANE.liftAt && inp.jumpHeld) || (!this.landed && s.speed >= PLANE.liftByItself)) this.lift();
    if (s.speed < PLANE.liftAt) this.landed = false;
  }

  private lift(): void { this.mode = 'air'; this.creep = Math.min(1, Math.max(0, this.s.speed) / this.tune.minSpeed); this.side = 0; this.landed = false; this.s.pitch = Math.max(this.s.pitch, 0.12); }

  private air(inp: MoveInput, env: StepEnv, dt: number): void {
    const s = this.s, down = inp.descendHeld || inp.guardHeld;   // the mapper calls L1 the guard outside its own flight state
    const g0 = env.world.groundY(s.pos.x, s.pos.z) ?? 0, high = s.pos.y - g0;
    const no = down && high < 14 ? this.landing(env) : null, letDown = down && no === null;
    // the page's line holds half a second: between two lamp posts the answer changes many times a second
    if (no) { this.refused = no; this.refusedT = 0.5; } else if ((this.refusedT -= dt) <= 0) this.refused = null;
    const began = s.heading;
    const bounds = this.sides && s.pos.y >= this.sides.y ? this.sides.rect : env.bounds;
    const back = boundSteer(s.pos.x, s.pos.z, s.heading, this.hugs && bounds ? alongside(bounds, s.pos.x, s.pos.z, s.heading) : bounds, this.hugs ? 30 : 60) || this.steerClear(env, s.pos.y, dt);
    const ctl: ArcadeInput = {
      steer: back !== 0 ? back : Math.max(-1, Math.min(1, inp.move.x)),
      climb: inp.jumpHeld ? Math.max(0, Math.min(1, (PLANE.ceilingY - s.pos.y - 1) / 15)) : down ? (high < 8 ? -0.35 : -1) : 0,          // the flare: gentle over the last metres
      gas: inp.dashHeld ? 1 : inp.move.y > 0.2 ? 0.4 : 0, brake: inp.move.y < -0.3 || this.side !== 0 ? 1 : 0, boostK: 0, bananas: 0,
    };
    const px = s.pos.x, pz = s.pos.z, feet = s.pos.y, was = s.speed;
    // a roof ahead is a wall, not a floor: the floor under the plane is only ground it is already above
    const floorAt = (x: number, z: number): number => { const g = env.world.groundY(x, z); return g === null ? -1e3 : g > feet + HOP_M ? g0 : g; };
    const headed = began, nose = s.pitch, sure = this.creep;
    const touched = stepArcade(s, ctl, dt, this.tune, floorAt, PLANE.ceilingY, letDown ? 0 : Math.min(PLANE.skimM, Math.max(0.02, high)));
    s.pitch = Math.min(s.pitch, nose + 3 * dt);                               // the ground raises the nose, it does not snap it
    // the turn it makes never swings into something nearer than it can stop in, and in front of a wall it slows to what it can stop from
    if (this.side !== 0 && !this.mayTurn(env, s.heading, feet, s.speed * sure, false)) { const h = s.heading; s.heading = headed; if (this.room(env, h, feet, 3) >= 1.5) s.heading = h; }
    if (this.swings(env, px, pz, feet + HOP_M - STEP_M, headed)) s.heading = headed;
    // a wing tip that is in a wall anyway: no stop. The plane eases down over a metre or so, turns out on the clear side and creeps away
    const wall = feet + HOP_M - STEP_M, touching = this.blocked(env, px, pz, wall);
    if (touching) { if (this.side === 0) this.side = s.yawAt < 0 ? -1 : 1; s.heading = headed + this.side * 2.5 * dt; }
    const free = touching ? Math.max(0, this.roomFrom(env, px, pz, s.heading, wall, 6, false, NOSE) - 1) * 0.3
      : Math.max(0, this.roomFrom(env, px, pz, s.heading, wall, stopIn(s.speed) + 1) - PLANE.noseGap);
    const want = Math.min(1, Math.sqrt(2 * PLANE.sightBrake * free) / s.speed), step = (2 * PLANE.sightBrake * dt) / s.speed;
    this.creep = Math.max(want, sure - step); if (want > sure) this.creep = Math.min(want, sure + step);
    s.pos.x = px + (s.pos.x - px) * this.creep; s.pos.z = pz + (s.pos.z - pz) * this.creep;
    // lifted off right beside a side the plane could not turn from: it leans along it, it does not stop dead at it
    if (env.bounds && this.hugs) {
      const b = env.bounds, most = (d: number): number => Math.sqrt(2 * PLANE.sightBrake * Math.max(0, d - 1)) * dt;
      s.pos.x = px + Math.max(-most(px - b.minX), Math.min(most(b.maxX - px), s.pos.x - px)); s.pos.z = pz + Math.max(-most(pz - b.minZ), Math.min(most(b.maxZ - pz), s.pos.z - pz));
    }
    // the air kept under it follows a rise in the ground (a kerb, a low roof, the sea's edge) as a climb, not a step
    const most = feet + Math.max(LIFT_STEP_M, Math.sin(Math.max(0, s.pitch)) * s.speed * dt + 1e-6);
    if (s.pos.y > most) s.pos.y = most;
    if (touched) s.speed = was;                                    // nor is a landing, or skimming a roof, a scrape
    // the pilot is never in a wall, whatever the wings do
    const g1 = env.world.groundY(s.pos.x, s.pos.z);
    if (g1 !== null && g1 > Math.max(feet, s.pos.y) + HOP_M && !env.world.edge?.(s.pos.x, s.pos.z) && !thin(env, s.pos.x, s.pos.z, feet + HOP_M)) { s.pos.x = px; s.pos.z = pz; this.creep = 0; }
    const bd = env.bounds;
    if (bd) { s.pos.x = Math.max(bd.minX + 1, Math.min(bd.maxX - 1, s.pos.x)); s.pos.z = Math.max(bd.minZ + 1, Math.min(bd.maxZ - 1, s.pos.z)); }
    const g = env.world.groundY(s.pos.x, s.pos.z);
    if (letDown && g !== null && s.pos.y - g < 0.06 && !env.world.edge?.(s.pos.x, s.pos.z)) { s.pos.y = g; s.speed *= this.creep * Math.cos(s.pitch); this.mode = 'roll'; this.landed = true; s.pitch = 0; }
  }

  /** Is any of the plane (the nose, both wings) inside something taller than its feet? */
  private blocked(env: StepEnv, x: number, z: number, feet: number, edges = false): boolean {
    const fx = Math.sin(this.s.heading), fz = Math.cos(this.s.heading);
    for (const [f, w] of BODY) {
      const px = x + fx * f + fz * w, pz = z + fz * f - fx * w;
      const g = env.world.groundY(px, pz);
      if (g === null) return true;                                             // the world's end
      if (env.world.edge?.(px, pz)) { if (edges) return true; continue; }      // the sea and the hills: flown over, never rolled onto
      if (g > feet + STEP_M && !thin(env, px, pz, feet + STEP_M)) return true;
    }
    return false;
  }

  /** How far the plane can go along `yaw` before its nose or a wing meets something taller than `feet` (up to `reach`, else Infinity). */
  private room(env: Pick<StepEnv, 'world'>, yaw: number, feet: number, reach: number, edges = false): number {
    return this.roomFrom(env, this.s.pos.x, this.s.pos.z, yaw, feet, reach, edges);
  }
  private roomFrom(env: Pick<StepEnv, 'world'>, x0: number, z0: number, yaw: number, feet: number, reach: number, edges = false, body = BODY): number {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    // a lamp post is 0.3 m across: every step of it near, buildings only further out
    for (let d = 0; d <= reach; d += d < PLANE.hardM ? 0.28 : 2) for (const [f, w] of body) {
      const x = x0 + fx * (d + f) + fz * w, z = z0 + fz * (d + f) - fx * w, g = env.world.groundY(x, z);
      if (g === null) return d;
      if (env.world.edge?.(x, z)) { if (edges) return d; } else if (g > feet + STEP_M) return d;
    }
    return Infinity;
  }

  /** May it point along `yaw` at this pace: not if that swings a wing into something, or leaves less room than it needs to stop in. */
  private mayTurn(env: StepEnv, yaw: number, feet: number, pace: number, edges: boolean): boolean {
    const need = stopIn(pace) + 0.6;
    return this.room(env, yaw, feet, need, edges) >= need || this.room(env, this.s.heading, feet, need, edges) < need;
  }

  /** Does the heading it now has put a wing into a wall where it was, when `headed` did not? */
  private swings(env: StepEnv, x: number, z: number, feet: number, headed: number): boolean {
    if (!this.blocked(env, x, z, feet)) return false;
    const h = this.s.heading;
    this.s.heading = headed;
    const was = this.blocked(env, x, z, feet);
    this.s.heading = h;
    return !was;
  }

  /** A building in the way: the turn toward the side with more room, or 0; close to it, the turn the stick cannot make. */
  private steerClear(env: StepEnv, feet: number, dt: number): number {
    const s = this.s, reach = Math.max(PLANE.hardM, s.speed * PLANE.seeSec), ahead = this.room(env, s.heading, feet, reach);
    if (ahead === Infinity) { this.side = 0; return 0; }
    if (this.side === 0) {
      let l = 0, r = 0;   // the first way out, looking wider and wider
      for (let a = PLANE.lookRad; a <= Math.PI && l === r; a += PLANE.lookRad) { l = this.room(env, s.heading - a, feet, reach); r = this.room(env, s.heading + a, feet, reach); }
      this.side = l === r ? (s.yawAt < 0 ? -1 : 1) : r > l ? 1 : -1;
    }
    if (ahead < PLANE.hardM) {
      const most = Math.max(0, Math.min(PLANE.hardTurn, PLANE.hardPull / (s.speed * dt)) - Math.abs(s.yawAt));
      s.heading += this.side * Math.min(most, PLANE.hardTurn * 1.6 * (1 - ahead / PLANE.hardM)) * dt;
    }
    return this.side;
  }

  /** Out on the ground: the plane stands, you run on at its pace and drift clear of the wing root. */
  private stepOut(a: AdventureActor, b: BodyState, env: StepEnv, dt: number): boolean {
    const o = this.out, k = Math.min(1, o.k + dt / PLANE.outSec), side = (k - o.k) * PLANE.outM * o.side;
    o.k = k;
    const x = a.pos.x + Math.sin(o.yaw) * o.speed * dt + Math.cos(o.yaw) * side, z = a.pos.z + Math.cos(o.yaw) * o.speed * dt - Math.sin(o.yaw) * side, g = env.world.groundY(x, z);
    if (g !== null && Math.abs(g - a.pos.y) < 0.45) { a.pos.x = x; a.pos.z = z; a.pos.y = g; } else o.k = 1;
    if (o.k >= 1) this.mode = 'parked';
    return true;
  }

  /** Out: running on at the plane's pace, or flying on your own at it. */
  private leave(a: AdventureActor, b: BodyState, inp: MoveInput, env: StepEnv): void {
    const s = this.s, flying = this.mode === 'air';
    b.heading = s.heading; b.coyote = 0; b.airDashes = 1; b.rising = false;
    b.speed = b.landCap = s.speed;
    if (flying) {
      a.grounded = false; a.wantsFlight = true;
      b.fl.mode = 'free'; b.fl.dashT = 0; b.fl.bank = 0; b.fl.pitch = 0; b.fl.glide = false; b.fl.heading = s.heading; b.fl.speed = s.speed;
      enterState(a, 'flight', env.bus);
      this.mode = 'away'; this.t = 0;
    } else {
      this.out = { side: inp.move.x < 0 ? -1 : 1, k: 0, yaw: s.heading, speed: s.speed };
      a.grounded = true;
      enterState(a, 'ground', env.bus);
      this.mode = 'out'; s.speed = 0;
    }
  }

  private flyOn(env: StepEnv, dt: number): void {
    this.t += dt;
    stepArcade(this.s, { steer: 0, climb: 0.6, gas: 1, brake: 0, boostK: 0, bananas: 0 }, dt, this.tune, (x, z) => env.world.groundY(x, z) ?? -1e3, 400, 4);
    if (this.t >= PLANE.awaySec) this.goHome();
  }

  private goHome(): void {
    const s = this.s, h = this.home;
    s.pos.set(h.x, h.y, h.z); s.heading = h.yaw; s.pitch = 0; s.roll = 0; s.yawAt = 0; s.speed = 0;
    this.mode = 'parked';
  }
}
