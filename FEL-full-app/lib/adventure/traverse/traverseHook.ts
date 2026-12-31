/**
 * THE TRAVERSAL KIT ON THE ADVENTURE'S MOVEMENT (quality pass 12): the pure model (traverseModel.ts) handed the host's player.
 *
 * The movement system asks this before the player's own step (`pre`) and straight after its air move (`air`); see
 * adventure/movement TraverseHook. What this does, with the inputs the open world already has (the stick, JUMP, DASH):
 *
 *   on the ground, JUMP pressed
 *     with a charge held (standing still, DASH held; kept a beat after DASH is let go)  → the super-jump          traverse.superJump
 *     running at a low, thin obstacle                                                    → a vault                 traverse.vault
 *     facing a ledge within a standing reach                                             → a climb                 traverse.climb
 *     otherwise                                                                          → the sim's own jump, untouched
 *   in the air, flying or steering into a ledge within the hands' reach                  → caught and climbed      traverse.climb
 *   on the city's board (city.vehicles) with traverse.hoverBoard                         → it floats; DASH is a boost; off a ledge
 *                                                                                           it glides (a capped sink)
 *   in the air, with any of the four on                                                   → the solid rule (model.clampAir)
 *
 * It writes only what the movement system writes (pos, vel, facingYaw, grounded, state through enterState) and the system's own
 * BodyState. Pure: no Babylon, no DOM, no clock, no Math.random.
 */

import type { AdventureActor, MoveInput } from '@/lib/babylon/adventure/contracts';
import type { TraverseHook } from '@/lib/babylon/adventure/movement';
import type { BodyState, StepEnv } from '@/lib/babylon/adventure/movement/body';
import type { Wish } from '@/lib/babylon/adventure/movement/input';
import { integrateAir } from '@/lib/babylon/adventure/movement/air';
import { stepGround } from '@/lib/babylon/adventure/movement/ground';
import { enterState } from '@/lib/babylon/adventure/movement/state';
import {
  clampAir, glideVy, newTraverseState, planClimb, planVault, stepCharge, stepHover, stepMove, superLaunchSpeed, superReady,
  type TraverseState, type TraverseWorld,
} from './traverseModel';
import type { TraverseTune } from './traverseTune';
// quality wave 10 (ledger pass 12): the wall-run and the wall-jump, traverse.wallRun (0)
// quality wave 14: the grapple, traverse.grapple (0)
import { newGrappleState, planGrapple, stepGrapple, stepGrappleWait, type GrappleState, type GrappleTune } from './traverseGrapple';
import { newWallRunState, planWallRun, stepWallRun, wallJump, wallRunLanded, type WallRunState, type WallRunTune } from './traverseWallRun';

export interface TraverseKitOpts {
  world: TraverseWorld;
  tune: TraverseTune;
  /** The player is on the board the hover board is made of (the city's board ride). Default: never. */
  hoverAsk?: () => boolean;
  /** False: the kit stands aside (inside a room). Default: always on. */
  enabled?: () => boolean;
  /** The wall-run's numbers when traverse.wallRun is on; absent or null = no wall-run (the kit as pass 12 built it). */
  wallRun?: WallRunTune | null;
  /** The grapple's numbers when traverse.grapple is on; absent or null = no grapple. */
  grapple?: GrappleTune | null;
  /** lane/switch-on-world: the hook's press where the place throws the LOCK press away (the hub: `walkOnly`), so that one button never also locks on. Asked once a step; true = pressed. */
  hookAsk?: () => boolean;
}

export interface TraverseKit extends TraverseHook {
  readonly state: Readonly<TraverseState>;
  readonly tune: TraverseTune;
  /** How many air steps the solid rule stopped (tests, the probe seam). */
  readonly airStops: number;
  /** The wall-run's state (all at rest when it is off). */
  readonly wallRun: Readonly<WallRunState>;
  /** The grapple's state (at rest when it is off). */
  readonly grapple: Readonly<GrappleState>;
  /** lane/switch-on-world: a press now would hook on to something (the page's button). Changes nothing. */
  hookReach(a: AdventureActor): boolean;
  reset(): void;
}

/** The stick has to mean it for a move to aim along it. */
const AIM_MAG = 0.2;

export function createTraverseKit(o: TraverseKitOpts): TraverseKit {
  const s = newTraverseState();
  const t = o.tune, world = o.world;
  const prev = { x: 0, y: 0, z: 0 };
  const dir = { x: 0, z: 1 };
  let airStops = 0;
  const WR = o.wallRun ?? null;
  const wr = newWallRunState();
  const G = o.grapple ?? null;
  const gs = newGrappleState();
  const anyOn = t.climb || t.vault || t.superJump || t.hoverBoard || !!WR || !!G;
  /** The air's own reading of a face: anything more than the air step above the feet (the ground's is the sim's step). */
  const tAir: TraverseTune = { ...t, stepUp: t.airStepM };

  /** The way a move aims: the stick when it means it, else (in the air) the way the body flies, else the way it faces. */
  const aim = (a: AdventureActor, w: Wish, air: boolean): void => {
    if (w.mag > AIM_MAG) { dir.x = w.x / w.mag; dir.z = w.z / w.mag; return; }
    const sp = Math.hypot(a.vel.x, a.vel.z);
    if (air && sp > 0.5) { dir.x = a.vel.x / sp; dir.z = a.vel.z / sp; return; }
    dir.x = Math.sin(a.facingYaw); dir.z = Math.cos(a.facingYaw);
  };

  /** A move begins: the body leaves the sim's own states for the length of it. */
  const begin = (a: AdventureActor, b: BodyState, env: StepEnv): void => {
    a.grounded = false;
    a.facingYaw = s.yaw;
    b.rising = false; b.spinning = false; b.skidding = false; b.launched = false;
    b.airDashT = 0; b.jumpBuffer = 0; b.coyote = Infinity;
    s.charge = 0; s.grace = 0; s.superAir = false;
    enterState(a, 'air', env.bus);
  };

  /** A move ends: exactly on the ground at its far end, or (the ground gone from under it) in the air to fall. */
  const finish = (a: AdventureActor, b: BodyState, env: StepEnv, wasVault: boolean): void => {
    const gy = world.groundY(a.pos.x, a.pos.z);
    if (gy === null || Math.abs(gy - a.pos.y) > t.stepUp) { a.vel.x = 0; a.vel.y = 0; a.vel.z = 0; b.speed = 0; return; }
    a.pos.y = gy;
    const sp = wasVault ? s.pace : 0;
    a.vel.x = Math.sin(s.yaw) * sp; a.vel.y = 0; a.vel.z = Math.cos(s.yaw) * sp;
    a.grounded = true;
    a.facingYaw = s.yaw;
    b.speed = sp; b.heading = s.yaw;
    b.coyote = 0; b.airDashes = 1; b.airDashT = 0;
    b.landedAt = env.tSec; b.landedMps = 0;
    enterState(a, 'ground', env.bus);
  };

  const tryOut = newGrappleState();
  const kit: TraverseKit = {
    hookReach(a) {
      if (!G || gs.on || gs.cd > 0 || s.move !== 'none' || s.hover || wr.on || (a.state !== 'ground' && a.state !== 'air') || (o.enabled && !o.enabled())) return false;
      tryOut.on = false; tryOut.cd = 0;
      const air = !(a.grounded && a.state === 'ground');
      const ok = planGrapple(world, air ? { ...G, stepUp: t.airStepM } : G, a.pos, Math.sin(a.facingYaw), Math.cos(a.facingYaw), tryOut);
      return ok;
    },
    get state() { return s; },
    tune: t,
    get airStops() { return airStops; },
    get wallRun() { return wr; },
    get grapple() { return gs; },
    reset(): void { Object.assign(s, newTraverseState()); Object.assign(wr, newWallRunState(), { runs: wr.runs, wallJumps: wr.wallJumps }); Object.assign(gs, newGrappleState(), { grapples: gs.grapples }); },

    pre(a: AdventureActor, b: BodyState, inp: MoveInput, w: Wish, env: StepEnv, dt: number, groundTop: number | undefined): boolean {
      prev.x = a.pos.x; prev.y = a.pos.y; prev.z = a.pos.z;
      if (!anyOn || a.kind !== 'player') return false;
      if ((a.state !== 'ground' && a.state !== 'air') || (o.enabled && !o.enabled())) {
        if (s.move !== 'none' || s.charge > 0 || s.hover || wr.on || wr.used || gs.on) kit.reset();
        return false;
      }

      // a climb or a vault under way: the body is the move's until it ends
      if (s.move !== 'none') {
        const wasVault = s.move === 'vault';
        a.facingYaw = s.yaw;
        if (a.state !== 'air') enterState(a, 'air', env.bus);
        a.grounded = false;
        if (stepMove(s, t, a.pos, a.vel, dt)) finish(a, b, env, wasVault);
        return true;
      }

      // the grapple (traverse.grapple): under way, the body is the line's until it stands on the top
      if (G) {
        if (gs.on) {
          a.facingYaw = gs.yaw;
          if (a.state !== 'air') enterState(a, 'air', env.bus);
          a.grounded = false;
          if (stepGrapple(gs, G, a.pos, a.vel, dt)) {
            const gy = world.groundY(a.pos.x, a.pos.z);
            a.vel.x = 0; a.vel.y = 0; a.vel.z = 0; b.speed = 0;
            if (gy !== null && Math.abs(gy - a.pos.y) <= t.stepUp) {
              a.pos.y = gy; a.grounded = true; b.heading = gs.yaw;
              b.coyote = 0; b.airDashes = 1; b.airDashT = 0; b.landedAt = env.tSec; b.landedMps = 0;
              enterState(a, 'ground', env.bus);
            }
          }
          return true;
        }
        stepGrappleWait(gs, dt);
        // a LOCK press (nothing to lock on to in the open world): from the ground or the air, never on the board, in a charge, on a
        // wall or in the sim's own homing dash
        if ((o.hookAsk?.() || inp.lock) && !s.hover && !wr.on && !b.homingId && s.charge <= 0) {
          const air = !(a.grounded && a.state === 'ground');
          aim(a, w, air);
          if (planGrapple(world, air ? { ...G, stepUp: t.airStepM } : G, a.pos, dir.x, dir.z, gs)) {
            a.grounded = false; a.facingYaw = gs.yaw;
            b.rising = false; b.spinning = false; b.skidding = false; b.launched = false;
            b.airDashT = 0; b.jumpBuffer = 0; b.coyote = Infinity;
            s.charge = 0; s.grace = 0; s.superAir = false;
            if (WR) wallRunLanded(wr);
            enterState(a, 'air', env.bus);
            stepGrapple(gs, G, a.pos, a.vel, dt);
            return true;
          }
        }
      }

      const onGround = a.grounded && a.state === 'ground';
      if (onGround) s.superAir = false;

      // the wall-run (traverse.wallRun): under way, the body is the run's until it ends; JUMP leaves the wall
      if (WR) {
        if (onGround) wallRunLanded(wr);
        else if (wr.on) {
          if (inp.jump) {
            wallJump(WR, wr, a.vel);
            a.facingYaw = wr.yaw; a.grounded = false;
            b.rising = false; b.spinning = false; b.launched = false; b.skidding = false; b.jumpBuffer = 0; b.coyote = Infinity;
            integrateAir(a, b, inp, w, env, dt);
            kit.air(a, b, env);
            return true;
          }
          if (stepWallRun(world, WR, wr, a.pos, a.vel, dt, w.mag > AIM_MAG)) { a.facingYaw = wr.yaw; a.grounded = false; return true; }
          // ended: the sim's own air step takes it from here, with the run's velocity
        }
      }
      const boostWas = s.boostT;
      const mult = stepHover(s, t, !!o.hoverAsk && o.hoverAsk(), onGround, inp.dash, dt);
      stepCharge(s, t, inp.dashHeld, w.mag === 0 && b.speed <= t.superStillMps, onGround, dt);

      if (onGround) {
        if (inp.jump && !s.hover) {
          if (superReady(s, t)) {
            // the super-jump: the sim's ground jump at a charged speed, with no cut on letting go and no spin. It spends the air
            // dash (the sim's dash would add about 2.6 m to a 5 m jump: the knob's height is the height).
            a.vel.y = superLaunchSpeed(t, s.charge) * Math.sqrt(b.feel.hang);
            a.grounded = false;
            b.coyote = Infinity; b.jumpBuffer = 0; b.rising = false; b.spinning = false; b.launched = false; b.skidding = false;
            b.jumpedAt = env.tSec; b.airDashes = 0;
            s.charge = 0; s.grace = 0; s.superAir = true; s.superJumps++;
            enterState(a, 'air', env.bus);
            integrateAir(a, b, inp, w, env, dt);
            kit.air(a, b, env);
            return true;
          }
          aim(a, w, false);
          if (t.vault && planVault(world, t, a.pos, dir.x, dir.z, b.speed, s)) { begin(a, b, env); stepMove(s, t, a.pos, a.vel, dt); return true; }
          if (t.climb && planClimb(world, t, a.pos, dir.x, dir.z, t.groundReachM, t.climbGroundM, s)) { begin(a, b, env); stepMove(s, t, a.pos, a.vel, dt); return true; }
          return false;   // the sim's own jump
        }
        if (s.hover && !inp.jump) {
          // the board: the run's own ground step at the ride's pace (× the boost), nothing else changed. A boost starts with the
          // speed stepped up by the same share, never past the boosted top.
          const top = groundTop !== undefined ? groundTop * mult : undefined;
          if (s.boostT > boostWas) b.speed = top !== undefined ? Math.max(b.speed, Math.min(top, b.speed * mult)) : b.speed * mult;
          stepGround(a, b, inp, w, env, dt, top);
          return true;
        }
        return false;
      }

      // in the air: a ledge within the hands' reach is caught (never during the sim's own homing dash)
      if (t.climb && !b.homingId && !s.hover) {
        aim(a, w, true);
        if (planClimb(world, tAir, a.pos, dir.x, dir.z, t.airReachM, t.grabReachM, s)) { begin(a, b, env); stepMove(s, t, a.pos, a.vel, dt); return true; }
      }
      // in the air, moving fast beside a tall face with the stick held: the wall-run (after the climb: a ledge in reach is caught first)
      if (WR && !b.homingId && !s.hover && w.mag > AIM_MAG && planWallRun(world, WR, a.pos, a.vel, wr)) {
        a.facingYaw = wr.yaw; a.grounded = false;
        b.rising = false; b.spinning = false; b.launched = false; b.airDashT = 0; b.jumpBuffer = 0;
        if (stepWallRun(world, WR, wr, a.pos, a.vel, dt, true)) return true;
      }
      return false;
    },

    air(a: AdventureActor, _b: BodyState, _env: StepEnv): void {
      if (!anyOn || a.kind !== 'player' || (o.enabled && !o.enabled())) return;
      a.vel.y = glideVy(s, t, a.vel.y);
      // quality wave 10, a pass 12 defect found by the wall-run's tests: a fast fall's last air step carries the feet under the
      // floor it began over (11 m/s is 0.18 m a step), and this is called before the sim lands the body. The solid rule read the
      // body's OWN floor as a face in the way and stopped it dead, so a jump pressed on landing (which takes off again in the same
      // step, from the air's velocity) lost all its run: measured, 15.7 m/s to 0. A body cannot be under the floor it was over:
      // the sweep is made with the feet held at that floor, and the height is put back (the solid rule never changes it).
      const gp = world.groundY(prev.x, prev.z);
      // Only with the wall-run on: pass 12's own kit is left exactly as it was built (its fuzz test pins its stop count).
      if (WR && gp !== null && prev.y >= gp && a.pos.y < gp) {
        const y = a.pos.y;
        a.pos.y = gp;
        if (clampAir(world, tAir, prev, a.pos, a.vel)) airStops++;
        a.pos.y = y;
        return;
      }
      if (clampAir(world, tAir, prev, a.pos, a.vel)) airStops++;
    },
  };
  return kit;
}
