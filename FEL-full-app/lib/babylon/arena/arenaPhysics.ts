// PHYSICS ARENA — the shared physics core on Havok (docs/PHYSICS-ARENA-PLAN.md §2).
//
// One world per arena scene, on the app's single Havok bootstrap (core/Physics.ts initPhysics: the same WASM, the same plugin):
//   - a FIXED step (ARENA_STEP_HZ, 120 by default) run by the mode from its own update(), so a pause, a replay hold or a
//     hit-stop holds the simulation too (the scene's own per-render physics step is switched off), and the same inputs in the
//     same order give the same world (what the host-authoritative online mirror needs: the host simulates, the others draw);
//   - the ball: a Havok sphere with a basketball's mass and a hollow sphere's inertia, so spin is real (backspin softens a
//     bounce off the iron, a rolling ball keeps rolling);
//   - the hoop: the ring as capsules laid round the circle, the glass, the bracket and the pole, all static; the net as a drag
//     the ball feels while it is inside the cone;
//   - the players: upright capsules driven by velocity with an acceleration cap (contact costs momentum: core/ContactSystem's
//     drive, which this does not import because its bodies cannot take a collision filter);
//   - collision filters, so a handler's own body never fights the ball he is dribbling, while the other body always can.
// Every bounce is the materials' (restitution combined by MINIMUM: the ball is 1, each surface says how much it keeps).

import {
  PhysicsBody, PhysicsMotionType, PhysicsShapeBox, PhysicsShapeCapsule, PhysicsShapeContainer, PhysicsShapeSphere,
  PhysicsMaterialCombineMode, Quaternion, TransformNode, Vector3,
} from '@babylonjs/core';
import type { IPhysicsCollisionEvent, PhysicsMaterial, PhysicsShape, Scene, HavokPlugin, PhysicsEngine } from '@babylonjs/core';
import { initPhysics } from '../core/Physics';
import { ARENA_MAX_STEPS, BODY_BOUNCE, boardBounce, floorBounce, rimBounce, stepHz } from './arenaConfig';
import { ARENA_RIM, BALL_MASS, BALL_R, NET, RIM_TUBE_R, armBox, boardBox, bracketBox, inNet, netRadiusAt, poleBox, rimSegments, type P3 } from './hoopGeometry';
import { ARM, armChain, shoulderPoint } from './armChain';
import { GRASS } from '../core/SoccerBall';

const SPIN_TMP = new Vector3();

/** Collision layers. Player i is bit (PLAYER0 << i). */
export const LAYER = { STATIC: 1, BALL: 2, PLAYER0: 4 } as const;
export const playerBit = (i: number): number => LAYER.PLAYER0 << i;
const ALL_PLAYERS = 0xfffffffc;

export type Surface = 'floor' | 'rim' | 'board' | 'frame' | 'body' | 'post' | 'boards' | 'net';

/** What a ball is. The basketball is the default (every hoops mode); soccer (plan §9) is a size-5 ball whose air drag, Magnus curl,
 *  rolling resistance and spin bleed are the shipped core/SoccerBall.ts GRASS coefficients, applied as forces every step. */
export interface BallSpec { kind: 'basketball' | 'soccer'; r: number; mass: number; restitution: number; friction: number }
export const BASKETBALL_SPEC: BallSpec = { kind: 'basketball', r: BALL_R, mass: BALL_MASS, restitution: 1, friction: 0.75 };
export const SOCCER_SPEC: BallSpec = { kind: 'soccer', r: GRASS.radius, mass: GRASS.mass, restitution: GRASS.restitution, friction: 0.6 };
/** A drag volume a ball slows in (a soccer goal's net): inside(p) and the share of speed it takes a second. */
export interface NetVolume { inside: (p: Readonly<P3>) => boolean; dragPerSec: number }
/** Two bodies meeting (knockdowns and fouls read these): the closing speed along the contact normal from the velocities they were
 *  driven at before the step, and which of the two was moving into the other faster. */
export interface BodyContact { a: string; b: string; closingSpeed: number; attacker: string; victim: string; attackerSpeed: number; /** Met at an arm (arena.physicsArms), not torso to torso. */ limb?: boolean;
  /** The victim's own speed AWAY from the attacker (m/s, along the line from the attacker to him; > 0: he was hit from behind, < 0: he
   *  was coming at the attacker). Read by the loose-ball rule (arena.looseBallFair). */
  victimAway?: number }
export interface BallContact { surface: Surface; impulse: number; playerId?: string; /** Which ball (its index in `balls`). */ ball: number; /** A physics hand (arena.physicsHands), not the body. */ hand?: boolean; /** An arm (arena.physicsArms): a forearm or an upper arm. */ arm?: boolean }

const mat = (restitution: number, friction: number): PhysicsMaterial => ({
  restitution, friction, staticFriction: friction,
  restitutionCombine: PhysicsMaterialCombineMode.MINIMUM, frictionCombine: PhysicsMaterialCombineMode.MINIMUM,
});

const v3 = (p: P3): Vector3 => new Vector3(p.x, p.y, p.z);

function filter(shape: PhysicsShape, member: number, collide: number): void {
  shape.filterMembershipMask = member;
  shape.filterCollideMask = collide;
}

export class ArenaBall {
  readonly body: PhysicsBody;
  readonly shape: PhysicsShapeSphere;
  /** Being carried to a point (a hold, a set point): gravity off, the velocity steered there each step. */
  private holdAt: Vector3 | null = null;
  private ignoreMask = 0;
  private ignoreUntil = 0;
  private readonly tmp = new Vector3();
  constructor(readonly node: TransformNode, private world: ArenaPhysics, readonly spec: BallSpec = BASKETBALL_SPEC) {
    this.body = new PhysicsBody(node, PhysicsMotionType.DYNAMIC, false, node.getScene());
    this.shape = new PhysicsShapeSphere(Vector3.Zero(), spec.r, node.getScene());
    this.shape.material = mat(spec.restitution, spec.friction);
    filter(this.shape, LAYER.BALL, LAYER.STATIC | ALL_PLAYERS);
    this.body.shape = this.shape;
    // a hollow sphere: I = 2/3 m r^2 (Havok's default would be a solid ball of water's density, 12 times the mass)
    const I = (2 / 3) * spec.mass * spec.r * spec.r;
    this.body.setMassProperties({ mass: spec.mass, inertia: new Vector3(I, I, I) });
    // no air drag: a real ball loses about a tenth of a metre a second squared at shooting speed, and a shooter's hand allows for it
    // without thinking; the aim solve here does not, so drag would only make every shot short
    this.body.setLinearDamping(0);
    this.body.setAngularDamping(0.05);
    this.body.setCollisionCallbackEnabled(true);
  }
  get pos(): Vector3 { return this.node.position; }
  vel(out = new Vector3()): Vector3 { this.body.getLinearVelocityToRef(out); return out; }
  spin(out = new Vector3()): Vector3 { this.body.getAngularVelocityToRef(out); return out; }
  get held(): boolean { return this.holdAt !== null; }
  /** Carry the ball to `p` (world): it is steered there each step, still solid to everything it is not told to ignore. */
  hold(p: Readonly<P3>): void {
    if (!this.holdAt) { this.holdAt = new Vector3(); this.body.setGravityFactor(0); }
    this.holdAt.set(p.x, p.y, p.z);
  }
  /** Let go with this velocity and spin (a shot, a pass, a push). */
  launch(vel: Readonly<P3>, spin: Readonly<P3> = { x: 0, y: 0, z: 0 }): void {
    this.holdAt = null;
    this.body.setGravityFactor(1);
    this.body.setLinearVelocity(this.tmp.set(vel.x, vel.y, vel.z));
    this.body.setAngularVelocity(new Vector3(spin.x, spin.y, spin.z));
  }
  /** Drop a hold without a throw (the ball falls from where it is). */
  free(): void { this.launch(this.vel()); }
  /** This player's body passes through the ball (his own dribble, his own release) for `sec` seconds; 0 = until changed. */
  ignore(playerMask: number, sec = 0): void {
    this.ignoreMask = playerMask;
    this.ignoreUntil = sec > 0 ? this.world.time + sec : Infinity;
    filter(this.shape, LAYER.BALL, (LAYER.STATIC | ALL_PLAYERS) & ~playerMask);
  }
  /** Solid to every body again. */
  collideAll(): void { if (this.ignoreMask) { this.ignoreMask = 0; filter(this.shape, LAYER.BALL, LAYER.STATIC | ALL_PLAYERS); } }
  get ignoring(): number { return this.ignoreMask; }
  /** Put the ball somewhere, still (a reset). */
  teleport(p: Readonly<P3>): void {
    this.holdAt = null;
    this.body.setGravityFactor(1);
    this.node.position.set(p.x, p.y, p.z);
    this.body.setLinearVelocity(Vector3.Zero());
    this.body.setAngularVelocity(Vector3.Zero());
    this.world.pushTransform(this.body);
  }
  /** @internal one fixed step's hand on the ball (hold steering, the net's drag, the ignore timer). */
  preStep(h: number): void {
    if (this.ignoreMask && this.world.time >= this.ignoreUntil) this.collideAll();
    if (this.holdAt) {
      const p = this.node.position;
      const k = 1 / h;
      const vx = (this.holdAt.x - p.x) * k, vy = (this.holdAt.y - p.y) * k, vz = (this.holdAt.z - p.z) * k;
      const s = Math.hypot(vx, vy, vz), cap = 14;   // a hand moves a ball fast, not instantly across the court
      const f = s > cap ? cap / s : 1;
      this.body.setLinearVelocity(this.tmp.set(vx * f, vy * f, vz * f));
      this.body.setAngularVelocity(Vector3.Zero());
      return;
    }
    if (this.spec.kind === 'soccer') { this.soccerForces(h); return; }
    const p = this.node.position;
    const below = ARENA_RIM.y - p.y;
    if (below > 0 && below < NET.h && !inNet(p)) {
      // the net from outside: a ball against the cords cannot pass into the cone under the ring (a short ball that slides off
      // the front of the iron drops in front of the net, it does not slip in under the ring)
      const rx = p.x - ARENA_RIM.x, rz = p.z - ARENA_RIM.z, rr = Math.hypot(rx, rz);
      if (rr > 1e-4 && rr < netRadiusAt(p.y) + BALL_R) {
        const v = this.vel(this.tmp);
        const inward = -(v.x * rx + v.z * rz) / rr;
        if (inward > 0) this.body.setLinearVelocity(v.set(v.x + (inward * rx) / rr * 1.3, v.y, v.z + (inward * rz) / rr * 1.3));
      }
    }
    if (inNet(p)) {
      // the net: the cords take the ball's sideways speed and some of its fall (a swish slows and drops, it does not stop), and
      // the cone's wall turns an outward ball back in (a ball does not leave a net through its side)
      const v = this.vel(this.tmp);
      const kh = Math.exp(-NET.dragPerSec * h), kv = Math.exp(-NET.dragPerSec * 0.2 * h);
      let vx = v.x * kh, vz = v.z * kh;
      const rx = p.x - ARENA_RIM.x, rz = p.z - ARENA_RIM.z, rr = Math.hypot(rx, rz);
      if (rr > 1e-4) {
        const out = (vx * rx + vz * rz) / rr;
        if (out > 0 && rr > netRadiusAt(p.y) - BALL_R) { vx -= (out * rx) / rr; vz -= (out * rz) / rr; }
      }
      this.body.setLinearVelocity(v.set(vx, v.y * kv, vz));
    }
  }
  /** A soccer ball's step (core/SoccerBall.ts GRASS: its own coefficients, on Havok's real velocity and spin in rad/s): in the air
   *  quadratic drag and Magnus (spin x velocity: side spin curls, topspin dips) and the spin bleeding off; on the ground the rolling
   *  resistance (a rolling ball slows and stops); inside a goal's net its drag. */
  private soccerForces(h: number): void {
    const p = this.node.position, v = this.vel(this.tmp), w = this.spin(SPIN_TMP);
    const onGround = p.y < this.spec.r + 0.012 && Math.abs(v.y) < 0.6;
    const sp = v.length();
    if (!onGround && sp > 1e-4) {
      const k = GRASS.dragK * sp, m = GRASS.magnusK;
      const mx = (w.y * v.z - w.z * v.y) * m, my = (w.z * v.x - w.x * v.z) * m, mz = (w.x * v.y - w.y * v.x) * m;
      v.set(v.x + (-k * v.x + mx) * h, v.y + (-k * v.y + my) * h, v.z + (-k * v.z + mz) * h);
      this.body.setAngularVelocity(w.scaleInPlace(Math.exp(-0.35 * h)));
    } else if (onGround) {
      const flat = Math.hypot(v.x, v.z);
      if (flat > 1e-4) { const dec = Math.min(flat, GRASS.grassFriction * h); v.x -= (v.x / flat) * dec; v.z -= (v.z / flat) * dec; }
    }
    for (const n of this.world.nets) {
      if (!n.inside(p)) continue;
      const kk = Math.exp(-n.dragPerSec * h);
      v.set(v.x * kk, v.y * (0.5 + 0.5 * kk), v.z * kk);
    }
    this.body.setLinearVelocity(v);
  }
}

export interface PlayerOpts { mass?: number; radius?: number; height?: number }

export class ArenaPlayer {
  readonly body: PhysicsBody;
  readonly bit: number;
  readonly radius: number;
  readonly height: number;
  private readonly tmp = new Vector3();
  constructor(readonly id: string, readonly node: TransformNode, index: number, private world: ArenaPhysics, opts: PlayerOpts = {}) {
    const scene = node.getScene();
    this.radius = opts.radius ?? 0.3;
    this.height = opts.height ?? 1.92;
    this.bit = playerBit(index);
    this.body = new PhysicsBody(node, PhysicsMotionType.DYNAMIC, false, scene);
    const shape = new PhysicsShapeCapsule(new Vector3(0, this.radius, 0), new Vector3(0, this.height - this.radius, 0), this.radius, scene);
    // the body's surface: the ball keeps BODY_BOUNCE off it (the ball's own material is 1, combined by MINIMUM); against the floor
    // the floor's bounce would win, so a landing body is kept from hopping by its own drive (feet on the floor: drive() zeroes a
    // small upward speed below)
    shape.material = mat(BODY_BOUNCE, 0.15);
    filter(shape, this.bit, LAYER.STATIC | LAYER.BALL | (ALL_PLAYERS & ~this.bit));
    this.body.shape = shape;
    this.body.setMassProperties({ mass: opts.mass ?? 90, inertia: new Vector3(0, 0, 0) });   // upright: contact never tips a body
    this.body.setAngularDamping(99);
    this.body.setLinearDamping(0);   // drive() owns the planar speed; a jump is plain ballistics, so its top is where the maths says
    this.body.setCollisionCallbackEnabled(true);
  }
  get pos(): Vector3 { return this.node.position; }
  vel(out = new Vector3()): Vector3 { this.body.getLinearVelocityToRef(out); return out; }
  /** This body's velocity at the start of the step (a contact's closing speed is read from it: ContactSystem's rule). */
  readonly lastVel = new Vector3();
  /** On the floor (feet within 3 cm and not rising). */
  get grounded(): boolean {
    if (this.jumping && this.world.time - this.jumpAt > 0.1) this.jumping = false;
    return this.node.position.y < 0.03 && this.vel(this.tmp).y < 0.6;
  }
  /** Steer the planar velocity toward `wish` with an acceleration cap (m/s²): a blocked drive bleeds into the solver. */
  drive(wishX: number, wishZ: number, h: number, accelCap = 30): void {
    const cur = this.vel(this.tmp);
    if (this.node.position.y < 0.03 && cur.y > 0 && cur.y < 1.2 && !this.jumping) cur.y = 0;   // a landing does not bounce a body
    const dx = wishX - cur.x, dz = wishZ - cur.z;
    const d = Math.hypot(dx, dz), maxDV = accelCap * h;
    const k = d > maxDV ? maxDV / d : 1;
    this.body.setLinearVelocity(cur.set(cur.x + dx * k, cur.y, cur.z + dz * k));
  }
  /** Set on a jump until the body is clearly up (so the landing clamp in drive() never eats the take-off). */
  private jumping = false;
  private jumpAt = 0;
  /** Leave the floor at `vy`; `run` replaces the planar speed (a dunk's take-off, arenaMove.dunkRun). */
  jump(vy: number, run?: { x: number; z: number }): void {
    this.jumping = true; this.jumpAt = this.world.time;
    const cur = this.vel(this.tmp);
    this.body.setLinearVelocity(cur.set(run ? run.x : cur.x, vy, run ? run.z : cur.z));
  }
  teleport(p: Readonly<P3>): void {
    this.node.position.set(p.x, p.y, p.z);
    this.body.setLinearVelocity(Vector3.Zero());
    this.world.pushTransform(this.body);
  }
}

/** A body's two physics hands (owner 2026-11-24, `arena.physicsHands`, OFF until measured): kinematic spheres moved toward their
 *  targets each step at a hand's top speed, so the ball they meet is pushed by contact (a block, a poke). They carry their player's
 *  collision bit, so a ball told to ignore a player (his own dribble, his own release) ignores his hands too, and they touch the
 *  ball only (never a body). */
export class ArenaHands {
  readonly left: PhysicsBody;
  readonly right: PhysicsBody;
  private readonly at = [new Vector3(), new Vector3()];
  private readonly want = [new Vector3(), new Vector3()];
  private placed = false;
  /** `radius`: a hand sphere's (HAND_R by default; a keeper's gloved hand is bigger: soccer, plan §9). `maxMps`: a reach's top speed
   *  (HAND_MAX_MPS by default; a keeper's dive is slower than a guard's swipe). */
  constructor(readonly player: ArenaPlayer, world: ArenaPhysics, radius = HAND_R, private readonly maxMps = HAND_MAX_MPS) {
    const scene = player.node.getScene();
    const mk = (side: string): PhysicsBody => {
      const node = new TransformNode(`arena_hand_${player.id}_${side}`, scene);
      node.position.copyFrom(player.node.position);
      const body = new PhysicsBody(node, PhysicsMotionType.ANIMATED, false, scene);
      const shape = new PhysicsShapeSphere(Vector3.Zero(), radius, scene);
      shape.material = mat(BODY_BOUNCE, 0.6);
      filter(shape, player.bit, LAYER.BALL);
      body.shape = shape;
      body.setCollisionCallbackEnabled(true);
      return body;
    };
    this.left = mk('l'); this.right = mk('r');
    world.registerHand(this.left, player); world.registerHand(this.right, player);
  }
  private fast = false;
  /** The body's facing (the arms' shoulders turn with it; arena.physicsArms). */
  yaw = 0;
  /** The arms joining these hands to the shoulders (arena.physicsArms), when on. */
  arms: ArenaArms | null = null;
  /** Where hand `i` (0 left, 1 right) is now (after the last step's move). */
  handAt(i: 0 | 1): Readonly<Vector3> { return this.at[i]; }
  /** Where the hands should be (world). Applied on the next step. `fast`: a swipe (a reach) at a hand's top speed; otherwise the
   *  hands move at a carrying pace (a guard's hands turning with his body are not paddles). `yaw`: the body's facing, for the arms. */
  target(l: Readonly<P3>, r: Readonly<P3>, fast = false, yaw?: number): void {
    this.fast = fast;
    if (yaw !== undefined) this.yaw = yaw;
    this.want[0].set(l.x, l.y, l.z); this.want[1].set(r.x, r.y, r.z);
    if (!this.placed) { this.at[0].copyFrom(this.want[0]); this.at[1].copyFrom(this.want[1]); this.placed = true; }
  }
  /** @internal move toward the targets at a hand's top speed (a teleport across the court would swat the ball). */
  preStep(h: number): void {
    const bodies = [this.left, this.right];
    for (let i = 0; i < 2; i++) {
      const a = this.at[i], w = this.want[i];
      const dx = w.x - a.x, dy = w.y - a.y, dz = w.z - a.z, d = Math.hypot(dx, dy, dz), max = (this.fast ? this.maxMps : HAND_CARRY_MPS) * h;
      const k = d > max ? max / d : 1;
      a.set(a.x + dx * k, a.y + dy * k, a.z + dz * k);
      bodies[i].setTargetTransform(a, Quaternion.Identity());
    }
  }
}

/** A body's two arms (owner 2026-12-01, physics hands: "Turn on, then add arms"; `arena.physicsArms`): each arm two kinematic
 *  capsules (the upper arm and the forearm, armChain.ARM) laid every step along the chain from the shoulder (riding the body, turning
 *  with its facing) to the physics hand's own position, the elbow by two-bone IK. So the ball and the other bodies meet the arm, not
 *  only the palm. They carry their player's bit (a ball told to ignore him ignores his arms) and touch the ball and the OTHER bodies
 *  (never the floor, never his own body): an arm meeting a body is reported as that pair's body contact (the same referee reads it).
 *  With `bodies` false (arena.physicsArms 2) they touch the ball only.
 *  No meshes: nothing is drawn (the drawn arms are the character's own clips). */
export class ArenaArms {
  /** [left upper, left fore, right upper, right fore]. */
  readonly bones: PhysicsBody[] = [];
  private readonly pos = new Vector3();
  private readonly rot = new Quaternion();
  private readonly dir = new Vector3();
  /** `bodies`: the arms also meet the other bodies (arena.physicsArms 1); false: the ball only (2). */
  constructor(readonly hands: ArenaHands, world: ArenaPhysics, readonly bodies = true) {
    const player = hands.player, scene = player.node.getScene();
    for (const side of ['l', 'r']) {
      for (const [bone, len, r] of [['upper', ARM.upper, ARM.upperR], ['fore', ARM.fore, ARM.foreR]] as const) {
        const node = new TransformNode(`arena_limb_${player.id}_${side}_${bone}`, scene);
        node.position.copyFrom(player.node.position);
        node.rotationQuaternion = Quaternion.Identity();
        const body = new PhysicsBody(node, PhysicsMotionType.ANIMATED, false, scene);
        const shape = new PhysicsShapeCapsule(Vector3.Zero(), new Vector3(0, len, 0), r, scene);
        shape.material = mat(BODY_BOUNCE, 0.6);
        filter(shape, player.bit, bodies ? LAYER.BALL | (ALL_PLAYERS & ~player.bit) : LAYER.BALL);
        body.shape = shape;
        body.setCollisionCallbackEnabled(true);
        world.registerArm(body, player);
        this.bones.push(body);
      }
    }
  }
  /** @internal after the hands have moved: lay the two chains. */
  preStep(): void {
    const feet = this.hands.player.node.position, yaw = this.hands.yaw;
    for (let k = 0; k < 2; k++) {
      const side: 1 | -1 = k === 0 ? -1 : 1, h = this.hands.handAt(k as 0 | 1);
      const c = armChain(shoulderPoint(feet, yaw, side), h, yaw, side);
      this.lay(this.bones[k * 2], c.shoulder, c.elbow);
      this.lay(this.bones[k * 2 + 1], c.elbow, c.hand);
    }
  }
  private lay(body: PhysicsBody, a: Readonly<P3>, b: Readonly<P3>): void {
    this.dir.set(b.x - a.x, b.y - a.y, b.z - a.z);
    const L = this.dir.length();
    if (L > 1e-6) this.dir.scaleInPlace(1 / L); else this.dir.set(0, 1, 0);
    Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, this.dir, this.rot);
    this.pos.set(a.x, a.y, a.z);
    body.setTargetTransform(this.pos, this.rot);
  }
}

/** A hand: a 7 cm sphere (a palm and fingers round a ball), moving at most 12 m/s (a fast swipe). */
export const HAND_R = 0.07;
export const HAND_MAX_MPS = 12;
/** …and at most 5 m/s when not swiping. */
export const HAND_CARRY_MPS = 5;

export interface ArenaStepStats { steps: number; ms: number }

export class ArenaPhysics {
  /** The first ball (a game has one; the 3-point contest has several in the air at once: `balls`). */
  ball!: ArenaBall;
  readonly balls: ArenaBall[] = [];
  readonly players: ArenaPlayer[] = [];
  /** Simulated seconds. */
  time = 0;
  /** The last frame's steps and their cost (ms): the plan's phone budget reads it. */
  readonly stats: ArenaStepStats = { steps: 0, ms: 0 };
  /** Every ball contact since the last drain (for sound, the HUD's "off the glass", and the tests). */
  private contacts: BallContact[] = [];
  private acc = 0;
  private teleports: PhysicsBody[] = [];
  private surfaceOf = new Map<PhysicsBody, Surface>();
  private playerOf = new Map<PhysicsBody, ArenaPlayer>();
  private ballOf = new Map<PhysicsBody, number>();
  private handOf = new Map<PhysicsBody, ArenaPlayer>();
  private armOf = new Map<PhysicsBody, ArenaPlayer>();
  private hands: ArenaHands[] = [];
  private arms: ArenaArms[] = [];
  /** Drag volumes the soccer ball slows in (the goals' nets). */
  readonly nets: NetVolume[] = [];
  private disposers: Array<() => void> = [];
  private engine!: PhysicsEngine;

  private constructor(readonly scene: Scene, readonly plugin: HavokPlugin) {}

  /** Build the world: Havok on this scene (the shared bootstrap), the floor, the hoop and the ball. */
  static async create(scene: Scene, opts: { hoop?: boolean; ballNode?: TransformNode; ball?: BallSpec } = {}): Promise<ArenaPhysics> {
    const handle = await initPhysics(scene);
    const w = new ArenaPhysics(scene, handle.plugin);
    w.engine = scene.getPhysicsEngine() as unknown as PhysicsEngine;
    // the mode steps the world (fixed step, held by a pause); the scene must not also step it once per render
    scene.physicsEnabled = false;
    // the bootstrap's own thin ground: the floor's material and layer, so the ball bounces the same on it
    handle.ground.shape.material = mat(floorBounce(), 0.6);
    filter(handle.ground.shape, LAYER.STATIC, LAYER.BALL | ALL_PLAYERS);
    w.surfaceOf.set(handle.ground.body, 'floor');
    // a thick floor under it: nothing tunnels through a metre of slab
    w.staticBox('arena_floor', { x: 0, y: -0.5, z: 4 }, { x: 30, y: 0.5, z: 30 }, mat(floorBounce(), 0.6), 'floor');
    if (opts.hoop !== false) w.buildHoop();
    const ballNode = opts.ballNode ?? new TransformNode('arena_ball_body', scene);   // the drawn ball can be the body's node
    ballNode.position.set(0, 1, 6);
    w.ball = w.addBall(ballNode, opts.ball);
    const obs = handle.plugin.onCollisionObservable.add((e: IPhysicsCollisionEvent) => w.onCollision(e));
    w.disposers.push(() => handle.plugin.onCollisionObservable.remove(obs));
    return w;
  }

  private staticBox(name: string, centre: P3, half: P3, m: PhysicsMaterial, surface: Surface): PhysicsBody {
    const node = new TransformNode(name, this.scene);
    node.position.set(centre.x, centre.y, centre.z);
    const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, this.scene);
    const shape = new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), new Vector3(half.x * 2, half.y * 2, half.z * 2), this.scene);
    shape.material = m;
    filter(shape, LAYER.STATIC, LAYER.BALL | ALL_PLAYERS);
    body.shape = shape;
    this.surfaceOf.set(body, surface);
    return body;
  }

  /** A static box (a board, a goal's back wall): this bounce and grip, read as `surface` in the contacts. */
  addStaticBox(name: string, centre: P3, half: P3, restitution: number, friction: number, surface: Surface): PhysicsBody {
    return this.staticBox(name, centre, half, mat(restitution, friction), surface);
  }

  /** Static capsules as one body (a goal frame: two posts and the bar). */
  addStaticCapsules(name: string, segs: ReadonlyArray<{ a: P3; b: P3 }>, r: number, restitution: number, friction: number, surface: Surface): PhysicsBody {
    const node = new TransformNode(name, this.scene);
    const body = new PhysicsBody(node, PhysicsMotionType.STATIC, false, this.scene);
    const c = new PhysicsShapeContainer(this.scene);
    const m = mat(restitution, friction);
    for (const sg of segs) {
      const cap = new PhysicsShapeCapsule(v3(sg.a), v3(sg.b), r, this.scene);
      cap.material = m;
      filter(cap, LAYER.STATIC, LAYER.BALL | ALL_PLAYERS);
      c.addChild(cap);
    }
    c.material = m;
    filter(c, LAYER.STATIC, LAYER.BALL | ALL_PLAYERS);
    body.shape = c;
    this.surfaceOf.set(body, surface);
    return body;
  }

  private buildHoop(): void {
    const rimNode = new TransformNode('arena_rim_body', this.scene);
    const body = new PhysicsBody(rimNode, PhysicsMotionType.STATIC, false, this.scene);
    const ring = new PhysicsShapeContainer(this.scene);
    const iron = mat(rimBounce(), 0.5);
    for (const [a, b] of rimSegments()) {
      const seg = new PhysicsShapeCapsule(v3(a), v3(b), RIM_TUBE_R, this.scene);
      seg.material = iron;
      filter(seg, LAYER.STATIC, LAYER.BALL | ALL_PLAYERS);
      ring.addChild(seg);
    }
    ring.material = iron;
    filter(ring, LAYER.STATIC, LAYER.BALL | ALL_PLAYERS);
    body.shape = ring;
    this.surfaceOf.set(body, 'rim');
    const b = boardBox(), br = bracketBox(), p = poleBox();
    this.staticBox('arena_board_body', b.centre, b.half, mat(boardBounce(), 0.35), 'board');
    this.staticBox('arena_bracket_body', br.centre, br.half, mat(rimBounce(), 0.5), 'rim');
    this.staticBox('arena_pole_body', p.centre, p.half, mat(0.4, 0.5), 'frame');
    const arm = armBox();
    this.staticBox('arena_arm_body', arm.centre, arm.half, mat(0.4, 0.5), 'frame');
  }

  /** Another ball in the same world (the 3-point contest's racks). Its node is the drawn ball. */
  addBall(node: TransformNode, spec?: BallSpec): ArenaBall {
    const b = new ArenaBall(node, this, spec);
    this.ballOf.set(b.body, this.balls.length);
    this.balls.push(b);
    return b;
  }

  /** Two physics hands for a player (arena.physicsHands). */
  addHands(player: ArenaPlayer, radius?: number, maxMps?: number): ArenaHands {
    const h = new ArenaHands(player, this, radius, maxMps);
    this.hands.push(h);
    return h;
  }
  /** @internal */
  registerHand(body: PhysicsBody, player: ArenaPlayer): void { this.handOf.set(body, player); }
  /** Two arms joining these hands to the shoulders (arena.physicsArms). `bodies` false: they touch the ball only. */
  addArms(hands: ArenaHands, bodies = true): ArenaArms {
    const a = new ArenaArms(hands, this, bodies);
    hands.arms = a;
    this.arms.push(a);
    return a;
  }
  /** @internal */
  registerArm(body: PhysicsBody, player: ArenaPlayer): void { this.armOf.set(body, player); }

  addPlayer(id: string, node: TransformNode, opts: PlayerOpts = {}): ArenaPlayer {
    const pl = new ArenaPlayer(id, node, this.players.length, this, opts);
    this.players.push(pl);
    this.playerOf.set(pl.body, pl);
    return pl;
  }

  /** @internal a node moved by hand reaches its body on the next step. */
  pushTransform(body: PhysicsBody): void { body.disablePreStep = false; this.teleports.push(body); }

  /**
   * Advance by the frame's dt in fixed steps. `beforeStep(h)` runs before each step (inputs → velocities), `afterStep(h)` after
   * (the hoop sensor sweeps the ball's step). Returns the steps taken; a frame that would need more than ARENA_MAX_STEPS drops the
   * rest (a slow phone frame slows the game a little instead of stalling it).
   */
  step(dt: number, beforeStep?: (h: number) => void, afterStep?: (h: number) => void): number {
    const hz = Math.max(30, Math.min(480, stepHz()));
    const h = 1 / hz;
    this.acc += Math.max(0, Math.min(0.25, dt));
    let n = 0;
    const t0 = performance.now();
    while (this.acc >= h - 1e-9 && n < ARENA_MAX_STEPS) {
      for (const p of this.players) p.vel(p.lastVel);   // the speeds the bodies meet at (a contact's closing speed)
      beforeStep?.(h);
      for (const b of this.balls) b.preStep(h);
      for (const hd of this.hands) hd.preStep(h);
      for (const am of this.arms) am.preStep();
      this.engine._step(h);
      if (this.teleports.length) { for (const b of this.teleports) b.disablePreStep = true; this.teleports.length = 0; }
      this.time += h;
      afterStep?.(h);
      this.acc -= h;
      n++;
    }
    if (n === ARENA_MAX_STEPS) this.acc = 0;
    this.stats.steps = n;
    this.stats.ms = performance.now() - t0;
    return n;
  }

  private bodyContactQ: BodyContact[] = [];
  private pairCooldown = new Map<string, number>();
  /** Body-on-body contacts since the last drain (one per pair at most every 0.3 s of simulated time). */
  drainBodyContacts(): BodyContact[] { const out = this.bodyContactQ; this.bodyContactQ = []; return out; }

  private onBodyCollision(pa: ArenaPlayer, pb: ArenaPlayer, e: IPhysicsCollisionEvent, limb = false): void {
    // an arm's meeting has its own cooldown, so the torsos meeting a moment later is still read (a knockdown is the torsos')
    const key = (pa.id < pb.id ? `${pa.id}|${pb.id}` : `${pb.id}|${pa.id}`) + (limb ? '|arm' : '');
    if ((this.pairCooldown.get(key) ?? -1) > this.time) return;
    const n = e.normal ?? Vector3.Up();
    const va = pa.lastVel, vb = pb.lastVel;
    const closing = Math.abs((va.x - vb.x) * n.x + (va.z - vb.z) * n.z);
    if (closing < 1.2) return;
    this.pairCooldown.set(key, this.time + 0.3);
    const aAlong = Math.abs(va.x * n.x + va.z * n.z), bAlong = Math.abs(vb.x * n.x + vb.z * n.z);
    const att = aAlong >= bAlong ? pa : pb, vic = att === pa ? pb : pa;
    const dx = vic.pos.x - att.pos.x, dz = vic.pos.z - att.pos.z, dl = Math.hypot(dx, dz) || 1;
    const victimAway = (vic.lastVel.x * dx + vic.lastVel.z * dz) / dl;
    if (this.bodyContactQ.length < 32) this.bodyContactQ.push({ a: pa.id, b: pb.id, closingSpeed: closing, attacker: att.id, victim: vic.id, attackerSpeed: Math.max(aAlong, bAlong), victimAway, ...(limb ? { limb: true } : {}) });
  }

  private onCollision(e: IPhysicsCollisionEvent): void {
    const pa = this.playerOf.get(e.collider), pb = this.playerOf.get(e.collidedAgainst);
    if (pa && pb) { this.onBodyCollision(pa, pb, e); return; }
    // an arm meeting another body: that pair's body contact, read at the bodies' own speeds (the same referee; one pair cooldown)
    const aa = this.armOf.get(e.collider), ab = this.armOf.get(e.collidedAgainst);
    if (aa && pb && aa !== pb) { this.onBodyCollision(aa, pb, e, true); return; }
    if (ab && pa && ab !== pa) { this.onBodyCollision(pa, ab, e, true); return; }
    if (aa || ab) { if (!this.ballOf.has(e.collider) && !this.ballOf.has(e.collidedAgainst)) return; }
    const bi = this.ballOf.get(e.collider) ?? this.ballOf.get(e.collidedAgainst);
    if (bi === undefined) return;
    const ballBody = this.balls[bi].body;
    const other = e.collider === ballBody ? e.collidedAgainst : e.collider;
    if (this.ballOf.has(other)) return;   // ball on ball: not a surface the rules read
    const hand = this.handOf.get(other), arm = this.armOf.get(other);
    const pl = this.playerOf.get(other) ?? hand ?? arm;
    const surface: Surface | undefined = pl ? 'body' : this.surfaceOf.get(other);
    if (!surface) return;
    if (this.contacts.length < 64) this.contacts.push({ surface, impulse: e.impulse ?? 0, playerId: pl?.id, ball: bi, hand: !!hand, ...(arm ? { arm: true } : {}) });
  }

  drainContacts(): BallContact[] { const out = this.contacts; this.contacts = []; return out; }

  dispose(): void {
    for (const d of this.disposers) d();
    this.disposers.length = 0;
    this.scene.physicsEnabled = true;
  }
}
