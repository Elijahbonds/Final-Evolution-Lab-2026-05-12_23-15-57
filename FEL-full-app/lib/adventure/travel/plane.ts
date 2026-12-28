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
import { ARCADE_TRAINER, forwardOf, spawnArcade, stepArcade, wallTurn, type ArcadeInput, type ArcadeState, type ArcadeTune } from '@/lib/babylon/racing/ArcadeFlight';
import type { TravelPiece } from './templates';

/** assumption: every number is a first cut nobody has felt. [TUNE] */
export const PLANE = {
  /** Top speed, m/s: a phone's city pieces must be in before you are there (docs/TRAVEL-PLAN.md section 4). */
  topPhone: 26, topDesk: 32, coast: 20,
  rollAccel: 8, rollBrake: 14, rollDrag: 2, taxiTurn: 0.9,
  /** With jump held it lifts from this pace; at the second it lifts by itself. */
  liftAt: 15, liftByItself: 21,
  /** Reach of the walk-up, and the hop into the seat. */
  reachM: 6, boardSec: 0.5,
  /** What a landing needs ahead: this long, this wide, this flat. */
  landM: 36, landHalfW: 3, landFlat: 0.3,
  /** Air kept under it unless you are letting it down onto ground it can land on; the ceiling. */
  skimM: 2, ceilingY: 110,
  /** Heading for a building this near (s of flight), it banks for the open side by itself; this wide a look to each side. */
  seeSec: 1.6, lookRad: 0.6,
  /** Out on the ground: a step clear of the wing root while you both move. */
  outSec: 0.3, outM: 1.9,
  /** Half the span and the nose, for walls. */
  halfSpan: 2.8, nose: 1.6,
  /** Left in the air it flies on this long, then stands on its strip again; left on the ground it waits until you are this far. */
  awaySec: 2.5, fetchM: 120,
} as const;

/** The fastest the ground lifts it, m a tick (12 m/s). [TUNE] */
const LIFT_STEP_M = 0.2;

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
  /** The step out: which side, how much of it is done, and the way and pace the pilot leaves at. */
  private out = { side: 1, k: 0, yaw: 0, speed: 0 };
  private readonly from = { x: 0, y: 0, z: 0 };
  private readonly tune: ArcadeTune;
  private readonly home: { x: number; y: number; z: number; yaw: number };

  constructor(strip: TravelPiece, top: number = PLANE.topDesk) {
    const [x, y, z] = strip.at, back = strip.length / 2 - 20;   // at its near end, facing down it
    this.home = { x: x - Math.sin(strip.yaw) * back, y, z: z - Math.cos(strip.yaw) * back, yaw: strip.yaw };
    this.tune = { ...ARCADE_TRAINER, top, coast: Math.min(PLANE.coast, top), wallScrub: 0.2 };
    this.s = spawnArcade(new Vector3(this.home.x, this.home.y, this.home.z), strip.yaw, this.tune);
    this.s.speed = 0;
  }

  get flown(): boolean { return this.mode === 'board' || this.mode === 'roll' || this.mode === 'air'; }
  /** Close enough to get in. */
  near(p: { x: number; y: number; z: number }): boolean {
    return this.mode === 'parked' && Math.hypot(p.x - this.s.pos.x, p.y - this.s.pos.y, p.z - this.s.pos.z) <= PLANE.reachM;
  }
  /** Get in, or out: taken on the next step. */
  getIn(): void { this.ask = 'in'; }
  getOut(): void { this.ask = 'out'; }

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
    return null;
  }

  step(a: AdventureActor, b: BodyState, inp: MoveInput, env: StepEnv, dt: number): boolean {
    const s = this.s, ask = this.ask;
    this.ask = null;
    if (this.mode === 'away') this.flyOn(env, dt);
    else if (this.mode === 'parked') {
      if (ask === 'in' && this.near(a.pos)) {
        this.mode = 'board'; this.t = 0;
        this.from.x = a.pos.x; this.from.y = a.pos.y; this.from.z = a.pos.z;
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
    a.pos.x = this.from.x + (s.pos.x - this.from.x) * k; a.pos.z = this.from.z + (s.pos.z - this.from.z) * k;
    a.pos.y = this.from.y + (s.pos.y - this.from.y) * k + (k < 1 ? Math.sin(Math.PI * k) * 0.8 : 0);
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
    s.speed = stop ? Math.max(0, s.speed - PLANE.rollBrake * dt)
      : go && !(this.landed && s.speed >= PLANE.liftAt) ? (s.speed < this.tune.top ? Math.min(this.tune.top, s.speed + PLANE.rollAccel * dt) : s.speed)
      : Math.max(0, s.speed - PLANE.rollDrag * dt);
    s.heading += inp.move.x * PLANE.taxiTurn * Math.min(1, s.speed / 5) * dt;
    s.pitch *= Math.max(0, 1 - 8 * dt); s.roll *= Math.max(0, 1 - 8 * dt); s.yawAt = 0;
    const dx = Math.sin(s.heading) * s.speed * dt, dz = Math.cos(s.heading) * s.speed * dt;
    if (s.speed > 0 && this.blocked(env, s.pos.x + dx, s.pos.z + dz, s.pos.y)) { s.speed = 0; return; }
    s.pos.x += dx; s.pos.z += dz;
    const g = env.world.groundY(s.pos.x, s.pos.z);
    if (g !== null && s.pos.y - g <= env.p.ground.stepDown) s.pos.y = g;
    else this.lift();                                                        // off a roof or a quay: it flies
    if ((s.speed >= PLANE.liftAt && inp.jumpHeld) || (!this.landed && s.speed >= PLANE.liftByItself)) this.lift();
    if (s.speed < PLANE.liftAt) this.landed = false;
  }

  private lift(): void { this.mode = 'air'; this.landed = false; this.s.pitch = Math.max(this.s.pitch, 0.12); }

  private air(inp: MoveInput, env: StepEnv, dt: number): void {
    const s = this.s, down = inp.descendHeld || inp.guardHeld;   // the mapper calls L1 the guard outside its own flight state
    const g0 = env.world.groundY(s.pos.x, s.pos.z) ?? 0, high = s.pos.y - g0;
    const no = down && high < 14 ? this.landing(env) : null, letDown = down && no === null;
    // the page's line holds half a second: between two lamp posts the answer changes many times a second
    if (no) { this.refused = no; this.refusedT = 0.5; } else if ((this.refusedT -= dt) <= 0) this.refused = null;
    const back = boundSteer(s.pos.x, s.pos.z, s.heading, env.bounds, 60) || this.steerClear(env, s.pos.y);
    const ctl: ArcadeInput = {
      steer: back !== 0 ? back : Math.max(-1, Math.min(1, inp.move.x)),
      climb: inp.jumpHeld ? 1 : down ? (high < 8 ? -0.35 : -1) : 0,          // the flare: gentle over the last metres
      gas: inp.dashHeld ? 1 : inp.move.y > 0.2 ? 0.4 : 0, brake: inp.move.y < -0.3 ? 1 : 0, boostK: 0, bananas: 0,
    };
    const px = s.pos.x, pz = s.pos.z, feet = s.pos.y, was = s.speed;
    // a roof ahead is a wall, not a floor: the floor under the plane is only ground it is already above
    const floorAt = (x: number, z: number): number => { const g = env.world.groundY(x, z); return g === null ? -1e3 : g > feet + 0.45 ? g0 : g; };
    const touched = stepArcade(s, ctl, dt, this.tune, floorAt, PLANE.ceilingY, letDown ? 0 : Math.min(PLANE.skimM, Math.max(0.02, high)));
    // the air kept under it follows a rise in the ground (a kerb, a low roof, the sea's edge) as a climb, not a step
    const most = feet + Math.max(LIFT_STEP_M, Math.sin(Math.max(0, s.pitch)) * s.speed * dt + 1e-6);
    if (s.pos.y > most) s.pos.y = most;
    if (letDown && touched) s.speed = was;                                    // a landing is not a scrape
    if (this.blocked(env, s.pos.x, s.pos.z, Math.max(feet, s.pos.y))) {
      const xOk = !this.blocked(env, s.pos.x, pz, feet), zOk = !this.blocked(env, px, s.pos.z, feet);
      const nx = xOk ? 0 : -Math.sign(s.pos.x - px), nz = zOk && !xOk ? 0 : -Math.sign(s.pos.z - pz);
      if (!xOk || zOk) s.pos.x = px;
      if (!zOk || xOk) s.pos.z = pz;
      wallTurn(s, nx, nz, this.tune.wallScrub);
    }
    const g = env.world.groundY(s.pos.x, s.pos.z);
    if (letDown && g !== null && s.pos.y - g < 0.06) { s.pos.y = g; this.mode = 'roll'; this.landed = true; s.pitch = 0; }
  }

  /** Is any of the plane (the nose, both wings) inside something taller than its feet? */
  private blocked(env: StepEnv, x: number, z: number, feet: number): boolean {
    const fx = Math.sin(this.s.heading), fz = Math.cos(this.s.heading);
    for (const [f, w] of [[PLANE.nose, 0], [0, PLANE.halfSpan], [0, -PLANE.halfSpan]] as const) {
      const px = x + fx * f + fz * w, pz = z + fz * f - fx * w;
      if (env.world.edge?.(px, pz)) continue;                                // the sea and the hills: flown over (the floor lifts it)
      const g = env.world.groundY(px, pz);
      if (g !== null && g > feet + 0.45) return true;
    }
    return false;
  }

  /** A building in the way: the turn toward the side with more room, or 0. The wall rule below is for what this does not save. */
  private steerClear(env: StepEnv, feet: number): number {
    const s = this.s, reach = s.speed * PLANE.seeSec;
    const room = (yaw: number): number => {
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      for (let d = 4; d <= reach; d += 4) for (const w of [-PLANE.halfSpan, 0, PLANE.halfSpan]) {
        const x = s.pos.x + fx * d + fz * w, z = s.pos.z + fz * d - fx * w, g = env.world.groundY(x, z);
        if (g !== null && g > feet + 0.45 && !env.world.edge?.(x, z)) return d;
      }
      return Infinity;
    };
    if (room(s.heading) === Infinity) return 0;
    const l = room(s.heading - PLANE.lookRad), r = room(s.heading + PLANE.lookRad);
    return l === r ? (s.yawAt < 0 ? -1 : 1) : r > l ? 1 : -1;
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
