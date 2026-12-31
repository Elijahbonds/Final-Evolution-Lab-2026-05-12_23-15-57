// basketballTree — Mode 1 Phase 5: the basketball animation blend tree.
//
// One decision function, one wiring class. Every basketball state a live
// 1v1/3v3 player can be in maps to a clip + loop mode + fade time, so the
// blend tree reads the GAME (dribble/drive/gather/release/contact/defend),
// not just "run vs idle". All clip names resolve through clipResolver —
// the tree can never request a clip that doesn't exist (the test suite
// proves it against the live registry).
//
// FootPlant: plant-and-cut contact lock. When CourtMovement reports a
// plant, we capture the lead foot's world position and pin it with a
// two-bone IK controller for the plant window (~0.18s) while the body
// rotates around it — no foot-skate through the cut. Court is flat, so
// this is the whole IK scope for Mode 1 (deliberate).

import { Vector3 } from '@babylonjs/core';
import type { Mesh, Observer, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { plantLeg, claimLeg, legFadedOut, releaseLeg } from './FootPlanting';
import type { CharacterAnimator } from './CharacterAnimator';
import { rateFor, StrideRateFilter, strideRef } from '../core/StrideMatch';
import { boneNode, findBone } from './boneLookup';
import { holdable, KNEE_POLE_MEMORY_M, kneeSide, kneeSideOn, legReachOn } from './legSink';   // lane/motion-dunks
import { moveFadeSec } from '../core/HandleSystem';   // F4: one turbo crossover fade, the same number doMove uses
import { MOVE_LEGS_BEAT, type MoveLegs } from './moveLegs';   // H2: the legs keep running under a handle move
import { feel } from '../../feel-panel/feel';   // AF-11: the anim.holdLast knob (default off); hoops-p04: the plant lock's release fade
import { protectClip, protectDribbles, restTempoFor } from './RestDribble';   // lane/h3-handler (#312 port): the dribble at rest
import { setsOff, transitionFor, transitionRuleOn } from './hoopsTransitions';   // hoops-p04: one blend + minimum-hold rule for every clip change
import { BACKPEDAL_REVERSED_TRAVEL_DEG, HIP_STEER_MAX_DEG, LOOP_TRAVEL_DEG, type HipSteer } from './hipSteer';   // hoops-p05: the pelvis turns toward the travel

// ── Blend tree ─────────────────────────────────────────────────────────────
export type BasketballAnimState =
  | 'idle_dribble' | 'speed_dribble' | 'walk_dribble' | 'sprint_dribble' | 'crossover' | 'crossover_right' | 'protect'   // DRIBBLE GEARS (2026-09-17): walk / jog / sprint loops
  | 'drive' | 'run' | 'gather' | 'shot_release' | 'layup' | 'dunk'   // ANIM CLEAN-UP (2026-09-18): 'run' is the ball-less run; 'drive' is the sprint WITH the ball
  | 'contact_stagger' | 'defend_slide' | 'defend_slide_right' | 'defend_idle' | 'box_out'
  | 'defend_backpedal' | 'closeout' | 'defend_slide_hard' | 'defend_slide_hard_right'   // DEFENSE-LOOK (2026-09-17): the retreat, the closeout, the sat-down slide
  | 'defend_run' | 'defend_run_right'   // H2c: the crossover step — lateral faster than a slide can step
  | 'watch'
  | 'floor'
  | 'carry_slide' | 'carry_slide_right' | 'carry_back'   // THE CRAB WALK FIX (2026-09-19): travelling off the facing
  | 'celebrate' | 'dejected';

export interface AnimTreeInput {
  speed01: number;
  /**
   * The body's PLANAR SPEED in m/s, for stride matching (StrideMatch).
   *
   * speed01 is normalised and cannot drive a stride: a clip has to be paced against real ground speed or the feet
   * and the floor disagree. Optional, so a mode that has not been wired yet simply keeps the old fixed cadence.
   */
  speedMps?: number;
  crossover: boolean;
  /** WHICH WAY the ball went. The clip was hardwired to `bball_crossover_left`, so a crossover to the RIGHT — half
   *  of them — played the left-handed clip and the body went the opposite way to the ball. Optional and defaulting
   *  to left, exactly like `slideDir` below, so a mode that has not been wired yet behaves as it always did. */
  crossoverDir?: 'left' | 'right';
  /** MOVE PACE: the playback rate for the tree's own crossover state (the turbo's 1.35×); the beats take it in their opts. */
  moveRate?: number;
  nearestDefender: number;
  hasBall: boolean;
  shooting: boolean;
  dunking: boolean;
  driving: boolean;          // sprinting toward the hoop with the ball
  defending: boolean;        // possession === defense
  bracing: boolean;          // box-out held
  staggered: boolean;        // contact/ankle-break stun active
  /** ONEVONE-DEFENSE-LOGIC: which way the defender is sliding (body frame) — picks the slide clip. Default left. */
  slideDir?: 'left' | 'right';
  /**
   * THE CRAB WALK (owner, 2026-09-19: "the movement in the 1v1 mode… looked choppy and crab walky on both sides").
   *
   * Where the body is TRAVELLING relative to where it is FACING, in radians, 0 = straight ahead. A ball-handler
   * sizing up slides sideways while squared to the rim — correct basketball — but every dribble loop in this tree is
   * a FORWARD clip, so the feet ran forward while the body went sideways. Measured on the live 1v1 with a pre-boot
   * pad: a forward push holds facing-vs-travel at 1.00, a lateral push sits at −0.13 with 71% of frames sideways.
   * Optional: a mode that does not pass it behaves exactly as before.
   */
  travelOffRad?: number;
  /** lane/hoops-steps-2: a rival or a mate WITHOUT the ball while his side attacks (`hoops.slideStepsOne`): he watches the ball and runs to his spot, so at
   *  a run his travel picks the loop as a defender's does; slower than a crossover step he is as before. Only with travelOffRad. */
  offBall?: boolean;
  /** DEFENSE-LOOK (2026-09-17): moving AWAY from the man while facing him (beaten, dropping back) — the backpedal. */
  retreat?: boolean;
  /** Closing the last two metres on a catch — chop steps under a high hand. */
  closeout?: boolean;
  /** H2c ("stepping defensive slides"; owner 2026-10-14: don't cap the defender's 4.2 m/s, author stepping clips instead): travelling
   *  SIDEWAYS faster than a slide can step (defendRunFor) — the crossover step. Optional: a mode that does not pass it slides as before. */
  defendRun?: boolean;
  /** H2c ("a sprinting chop-step close-out"): running AT the man from beyond the chop range (approachFor) — the sprint, then the closeout's
   *  chop. It played a lateral slide loop while the body ran forward: a crab walk. */
  approach?: boolean;
  /** Sitting down on him (L2 / an AI on the ball inside two metres) — the hard slide. */
  intense?: boolean;
  /**
   * IMPROVE (2026-10-06, 1v1 #9): this frame's dt (s), for the stride-rate smoothing. The filter was stepped with a fixed 1/60, so its
   * catch-up ran at half speed at 30 fps and double at 120 Hz. Optional: a mode that does not pass it keeps the 1/60 step exactly.
   */
  dtSec?: number;
  /** On the floor (a posterized body) — held until the mode lifts it. */
  floored?: boolean;
  celebrating?: boolean;
  dejected?: boolean;
  /** HOOPS MOTION phase 4b (plan §3.5, U4): the athlete's hand the ball is in (the carry's, its destination during a move). 'left' plays the
   *  dribble loops' `_left` twins (hoopsHand.leftDribbleTwins: the right-hand loops mirrored at spawn) where the rig has them. Default
   *  right: a mode that does not pass it plays the loops it always did. */
  ballHand?: 'left' | 'right';
  /** HOOPS MOTION phase 4b: a handle move's renderer owns the ball (HandleMotion; carry.move) — the tree never chooses its own crossover
   *  state then (one source for a move's beat). */
  moveActive?: boolean;
  /** hoops-p05: off the floor (a block jump's flight) — the stepping legs under a defensive beat stand down while this is true. Optional:
   *  a mode that does not pass it is always on the floor. */
  airborne?: boolean;
}

export interface AnimChoice { state: BasketballAnimState; clip: string; loop: boolean; fadeSec: number }

const CLIP_FOR: Record<BasketballAnimState, { clip: string; loop: boolean; fadeSec: number }> = {
  idle_dribble:    { clip: 'bball_dribble_idle', loop: true, fadeSec: 0.18 },
  speed_dribble:   { clip: 'bball_dribble_jog', loop: true, fadeSec: 0.14 },    // DRIBBLE GEARS: the jog (78_10), paced by the jog reference
  walk_dribble:    { clip: 'bball_dribble_walk', loop: true, fadeSec: 0.16 },   // the walking dribble (06_01) — a slowed run used to play here
  sprint_dribble:  { clip: 'bball_dribble_run', loop: true, fadeSec: 0.12 },    // the sprint (78_06), its own pace
  crossover:       { clip: 'bball_crossover_left', loop: false, fadeSec: 0.12 },   // H1 H-05
  crossover_right: { clip: 'bball_crossover_right', loop: false, fadeSec: 0.12 },
  protect:         { clip: 'bball_defend_stance', loop: true, fadeSec: 0.2 },
  // ANIM CLEAN-UP (owner, 2026-09-18: "fix the off arm while running"). The DRIVE — a sprint at the rim with the ball —
  // played the plain run: both arms pumping while the ball-carry IK dragged the ball arm back to the bounce beside the
  // hip, so the off arm swung like a sprinter's and the ball arm stuck out behind. The dribbling sprint capture (78_06)
  // already carries a ball: the off arm rides low and balanced, the ball arm's cadence matches the bounce.
  drive:           { clip: 'bball_dribble_run', loop: true, fadeSec: 0.12 },
  // HOOPS MOTION phase 3b: A BALL-LESS RUNNER RUNS. `run_forward` resolves on a hoops rig to `bball_mc_drive` — the DRIBBLING sprint
  // (78_06, the ball arm low and pumping the bounce) — so every mate and foe off the ball dribbled air (B:ai_3v3_offball 5/5). `run`
  // resolves to the real run, `bball_mc_run` (78_12), which was built and never asked for. basketballRun.test holds it: no state a
  // ball-less body can be in plays a dribbling clip.
  run:             { clip: 'run', loop: true, fadeSec: 0.1 },
  gather:          { clip: 'dunk_charge_gather', loop: true, fadeSec: 0.08 },
  shot_release:    { clip: 'bball_shoot_jumper', loop: true, fadeSec: 0.06 },
  layup:           { clip: 'bball_layup_gather', loop: false, fadeSec: 0.08 },
  dunk:            { clip: 'dunk_launch', loop: false, fadeSec: 0.06 },
  contact_stagger: { clip: 'bball_contact_react', loop: false, fadeSec: 0.08 },   // 2026-09-17: a basketball bump, not the fighter's flinch (arms behind the back)
  defend_slide:    { clip: 'bball_defend_slide_left', loop: true, fadeSec: 0.16 },
  defend_slide_right: { clip: 'bball_defend_slide_right', loop: true, fadeSec: 0.16 },
  defend_idle:     { clip: 'bball_defend_stance', loop: true, fadeSec: 0.2 },
  box_out:         { clip: 'bball_defend_stance', loop: true, fadeSec: 0.12 },
  // DEFENSE-LOOK (2026-09-17). A defender who is BEATEN drops back with his chest still on the man (the backpedal — a
  // slide loop played backwards was what he did before, which reads as a man moonwalking); a defender CLOSING OUT on a
  // catch chops his feet under a high hand instead of running at the shooter with his arms down; and INTENSE D (L2, or
  // an AI sitting on the ball) slides sat down — the hard slide capture — not the ordinary stance loop.
  defend_backpedal: { clip: 'bball_defend_backpedal', loop: true, fadeSec: 0.14 },
  // …and the same three reads for a body that still has the ball. These are the shared lateral loops; the carry rig
  // owns the ball hand independently, so the ball stays in the palm through them.
  // H2d (plan §4.19): the carrier's own lateral and backward DRIBBLES (CMU 06_09 / 06_06 — opponent-clips.json); they played the generic
  // strafe and the defender's backpedal, with no ball arm. A rig without the captures plays those still (CARRY_LEGACY, owned()).
  carry_slide:       { clip: 'bball_dribble_side_left', loop: true, fadeSec: 0.14 },
  carry_slide_right: { clip: 'bball_dribble_side_right', loop: true, fadeSec: 0.14 },
  carry_back:        { clip: 'bball_dribble_back', loop: true, fadeSec: 0.16 },
  closeout:        { clip: 'bball_closeout', loop: true, fadeSec: 0.12 },
  defend_slide_hard: { clip: 'bball_defend_slide_hard_left', loop: true, fadeSec: 0.14 },
  defend_slide_hard_right: { clip: 'bball_defend_slide_hard_right', loop: true, fadeSec: 0.14 },
  defend_run:       { clip: 'bball_def_cross_run_left', loop: true, fadeSec: 0.12 },    // H2c: the crossover step (authored; DEF_RUN_STRIDE_MPS)
  defend_run_right: { clip: 'bball_def_cross_run_right', loop: true, fadeSec: 0.12 },
  // BIOMECH-HOOPS-WAVE1 (2026-09-08): a body with no ball that is NOT defending (the shooter watching his arc, the rival
  // after his release) stands and watches — it used to drop into the defensive slide stance (G5: the follow-through's
  // silhouette died into a crouch the moment the hold released).
  watch:           { clip: 'bball_idle_stand', loop: true, fadeSec: 0.2 },   // HOOPS MOTION phase 3b (review): idle_stand keys no leg — its knees were the last clip's (21–95°)
  floor:           { clip: 'karate_floor_hold', loop: true, fadeSec: 0.12 },
  celebrate:       { clip: 'bball_score_celebrate', loop: false, fadeSec: 0.26 },   // POLISH: the arms-up first key popped a wrist 0.7 m out of a stance at 0.15
  dejected:        { clip: 'football_tackled_fall', loop: false, fadeSec: 0.2 },
};

/** The single decision: game context in, clip choice out. Pure. `from` is the loop the body is in (the tree's state), `retreatRun`
 *  whether this rig plays the turn-and-run pair and `steered` whether the body wears the hip steer (the hero): only the defence route
 *  reads them (hoops.stepRouteOn; off, they are never read). */
export function chooseBasketballClip(i: AnimTreeInput, from?: BasketballAnimState | null, retreatRun = false, steered = false): AnimChoice {
  let state: BasketballAnimState;
  const routed = stepRouteOn(steered) ? routeDefence(i, from ?? null, retreatRun) : null;   // hoops-step-route: the defence loop by the travel (null = as before)
  if (i.floored) state = 'floor';
  else if (i.staggered) state = 'contact_stagger';
  else if (i.dunking) state = 'dunk';
  else if (i.shooting) state = 'shot_release';
  else if (i.celebrating) state = 'celebrate';
  else if (i.dejected) state = 'dejected';
  else if (routed) state = routed;
  else if (i.defending) {
    state = i.bracing ? 'box_out'
      : i.closeout ? 'closeout'
      : i.approach ? 'run'   // H2c: the sprint at him, before the chop
      : i.speed01 > 0.2
        ? (i.retreat ? 'defend_backpedal'
          : i.defendRun ? (i.slideDir === 'right' ? 'defend_run_right' : 'defend_run')   // H2c: past a slide's reach, the crossover step
          : i.intense ? (i.slideDir === 'right' ? 'defend_slide_hard_right' : 'defend_slide_hard')
          : (i.slideDir === 'right' ? 'defend_slide_right' : 'defend_slide'))
        : 'defend_idle';
  } else if (i.crossover && i.hasBall && !i.moveActive) state = i.crossoverDir === 'right' ? 'crossover_right' : 'crossover';   // HOOPS MOTION phase 3b: a crossover is a ball move — a ball-less body never plays one (phase 4b: nor while HandleMotion renders one)
  // TRAVELLING OFF THE FACING: slide, do not run. Only above a real walking pace and never inside a drive, so a
  // size-up reads as a size-up and a drive still reads as a drive.
  else if (lateralState(i)) state = lateralState(i)!;
  else if (i.driving && i.hasBall) state = 'drive';
  else if (i.speed01 > 0.15) state = i.hasBall ? (i.speed01 < 0.42 ? 'walk_dribble' : i.speed01 > 0.74 ? 'sprint_dribble' : 'speed_dribble') : 'run';   // DRIBBLE GEARS: the loop follows the gear (walk 1.6 / jog 4.2 / sprint 6.4 m/s of 6.4)
  else if (i.nearestDefender < 1.4 && i.hasBall) state = 'protect';
  else state = i.hasBall ? 'idle_dribble' : 'watch';
  const pick = CLIP_FOR[state];
  return { state, ...pick, clip: i.ballHand === 'left' && twinsLeft(state) ? leftTwinOf(clipOf(CROSS_TWIN[state] ?? state)) : clipOf(state) };
}
/** lane/h3-handler (#312 port, anim/RestDribble): a state's own clip — the protect's is RestDribble's (the idle dribble; the defender's
 *  stance with `hoops.protectDribbleOn` 0) — and whether it has a `_left` twin (a dribbling protect does, like every dribble loop). */
const clipOf = (st: BasketballAnimState): string => (st === 'protect' ? protectClip(CLIP_FOR.idle_dribble.clip, CLIP_FOR.protect.clip) : st === 'closeout' && closeoutStepOn() ? CLOSEOUT_STEP_CLIP : CLIP_FOR[st].clip);
/** hoops-p05b: THE CLOSEOUT STEPS. `bball_closeout` swings its legs in place (about 0.9 m/s at the rate cap) while the closeout fires only at
 *  2.9 m/s and up: every closeout skated. `bball_closeout_step` (anim/authored/basketball buildCloseoutStep) is the same picture on chop
 *  steps paced to the closeout's stride reference (3.6 m/s at rate 1). Knob `hoops.closeoutStepOn` (1); 0 = the old clip exactly. A rig
 *  without it plays the old one (owned()). */
export const CLOSEOUT_STEP_ON = 1;
export const CLOSEOUT_STEP_CLIP = 'bball_closeout_step';
function closeoutStepOn(): boolean { return feel('hoops.closeoutStepOn', CLOSEOUT_STEP_ON) >= 0.5; }
/** hoops-p05b: A RUN AND THE STEPPING CLOSEOUT CROSSFADE IN STEP. The closeout started at its first frame (the right foot touching down)
 *  wherever the run it cut was in its stride: through the fade the two clips had the legs in opposite stances, and the blend swept the
 *  legs (3v3 seed 7, the hero's run into the closeout: leg pops at 741–809 °/s on frames 80 and 85, the two pops the switches added).
 *  Each loop listed here says where in it the RIGHT foot touches down (a phase of the clip; measured on the hero rig with the slide bench,
 *  `--clips --dump run`: bball_mc_run's right foot lands at 0.87–0.90 and is planted to 0.24); a loop change between two listed loops
 *  starts the new one at the same point of the stride. Knob `hoops.loopInStepOn` (1); 0 = the new loop starts at its first frame. */
export const LOOP_IN_STEP_ON = 1;
export const RIGHT_STRIKE_PHASE: Readonly<Record<string, number>> = { bball_mc_run: 0.88, [CLOSEOUT_STEP_CLIP]: 0 };
/** The phase the loop `toClip` starts at so its stride carries on from `fromClip` at `fromPhase` (pure); undefined = not listed. */
export function inStepPhase(fromClip: string | null | undefined, fromPhase: number | null | undefined, toClip: string): number | undefined {
  if (!fromClip || fromClip === toClip || fromPhase == null || !Number.isFinite(fromPhase)) return undefined;
  const a = RIGHT_STRIKE_PHASE[fromClip], b = RIGHT_STRIKE_PHASE[toClip];
  if (a === undefined || b === undefined) return undefined;
  return (((fromPhase - a + b) % 1) + 1) % 1;
}
function loopInStepOn(): boolean { return feel('hoops.loopInStepOn', LOOP_IN_STEP_ON) >= 0.5; }
const twinsLeft = (st: BasketballAnimState): boolean => LEFT_TWIN_STATES.has(st) || (st === 'protect' && protectDribbles());
/** …and the two rest states share that loop: a change between them carries it on and only eases the tempo (RestDribble.restTempoFor). */
const REST_LOOP_STATES: ReadonlySet<BasketballAnimState> = new Set<BasketballAnimState>(['idle_dribble', 'protect']);
/** H2d: a LATERAL loop's left-hand twin is the mirror of the OTHER side's clip — a mirror flips the travel with the hand (the side dribble
 *  that steps left with the right hand, mirrored, steps right with the left hand). The forward and backward loops twin themselves. */
const CROSS_TWIN: Partial<Record<BasketballAnimState, BasketballAnimState>> = { carry_slide: 'carry_slide_right', carry_slide_right: 'carry_slide' };
/** H2d: what a carrier state plays on a rig that has neither its capture nor a twin of it (the strafes and the backpedal it always played). */
const CARRY_LEGACY: Partial<Record<BasketballAnimState, string>> = { carry_slide: 'strafe_left', carry_slide_right: 'strafe_right', carry_back: 'bball_defend_backpedal' };
/** HOOPS MOTION phase 4b (plan §3.5, U4): the dribble loops that have a `_left` twin — the loops a ball hand dribbles in. H2d (plan §4.19):
 *  the carrier's side and back dribbles join them (the side ones twin across, CROSS_TWIN); protect's stance has no ball arm. */
export const LEFT_TWIN_STATES: ReadonlySet<BasketballAnimState> = new Set<BasketballAnimState>(['idle_dribble', 'walk_dribble', 'speed_dribble', 'sprint_dribble', 'drive', 'carry_slide', 'carry_slide_right', 'carry_back']);
/** A dribble loop's left-hand twin (the name hoopsHand.leftDribbleTwins registers it under). */
export const leftTwinOf = (clip: string): string => `${clip}_left`;

/** LATERAL / BACKWARD travel, or null when the body is going where it is pointed. The window is deliberately wide
 *  (past 50° off the nose) so the facing slew's own catch-up does not flicker the loop on every turn. */
function lateralState(i: AnimTreeInput): BasketballAnimState | null {
  const off = i.travelOffRad;
  if (off === undefined || i.speed01 <= 0.2) return null;
  if (i.driving && i.hasBall) return null;              // a drive is a drive: the body turns and goes
  const wrapped = ((off + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  const a = Math.abs(wrapped);
  if (a > (3 * Math.PI) / 4) return 'carry_back';       // backpedalling out of pressure
  if (a < (5 * Math.PI) / 18) return null;              // inside 50°: the forward loop still reads
  return wrapped > 0 ? 'carry_slide_right' : 'carry_slide';
}

/** A one-shot state that ran out must not re-fire while the input still names it: the input with that trigger cleared. */
function withoutTrigger(i: AnimTreeInput, state: BasketballAnimState): AnimTreeInput {
  switch (state) {
    case 'contact_stagger': return { ...i, staggered: false };
    case 'crossover': case 'crossover_right': return { ...i, crossover: false };
    case 'layup': return { ...i, shooting: false };
    case 'dunk': return { ...i, dunking: false };
    case 'celebrate': return { ...i, celebrating: false };
    case 'dejected': return { ...i, dejected: false };
    default: return i;
  }
}
/**
 * hoops-p05 (owner 2026-11-10, "the hero's slide: fix it — stepping legs under the reach and block beats"): THE LEGS KEEP STEPPING UNDER
 * A DEFENSIVE BEAT. The steal reach, the block reach and the held hand-up are whole-body clips whose feet stand still; the mode plays
 * them over a body that is still sliding or running (the rig, 1v1 seed 7: the root 6–10 cm a frame under them, both feet carried along,
 * no foot planted). While one of them plays on a body that is MOVING ON THE FLOOR, its legs are the defensive loop the tree would be
 * in (the slide, the backpedal, the crossover run, the run), stride-matched, through the same legs layer the handle moves use
 * (anim/moveLegs: by speed, none under LEGS_ON_MPS, all from LEGS_FULL_MPS — the layer's own numbers, unchanged). Unlike a handle move
 * the loop is not locked for the beat: a hand-up held through a change of direction follows it, crossfading over the defence loops'
 * own fade (hoopsTransitions), after the tree's own dwell. Off the floor (AnimTreeInput.airborne) the clip's legs are the jump's.
 * Knob `hoops.defenseLegsOn` (1); 0 = the beat's own standing legs, as before.
 */
export const DEFENSE_LEGS_ON = 1;
export const DEFENSE_LEGS_BEAT = /^bball_(steal_reach|block_reach|hand_up)$/;
export function defenseLegsOn(): boolean { return feel('hoops.defenseLegsOn', DEFENSE_LEGS_ON) >= 0.5; }

/**
 * hoops-p05: THE BACKPEDAL STEPS BACKWARD. The captured backpedal (bball_mc_defend_backpedal, CMU 78_24 "DefensiveStraightNoStop") is a
 * low defensive run going FORWARD: on the hero rig its low foot sweeps back under the body (0 → −0.29 m in z over its stance) and comes
 * forward in the air, chest and pelvis square to the front (scripts/probes/hoops-gap/slide-bench.mts `--clips --dump defend_backpedal`).
 * Played while the body retreats it is a moonwalk: the stance foot slides at the body's speed PLUS the stride's (bench: p90 9–15 cm a
 * frame at 3.5–5.5 m/s; it is the retreat a defender spends a drive in). Played in REVERSE the same foot plants and the body backs off
 * over it. The stride reference is the capture's own (3.31 m/s), unchanged. Knob `hoops.backpedalReverseOn` (1); 0 = forward, as before.
 * Only on a rig that carries the capture (the authored fallback is not touched).
 */
export const BACKPEDAL_REVERSE_ON = 1;

/** hoops-gap (lane/hoops-gap, 2026-11-23; HOOPS-GAP-PLAN §6b): THE STEPPING DEFENCE, READY FOR THE OWNER'S CLIPS. The defensive slides
 *  skate (slide bench: 4–10 cm a frame at 1.5–2.5 m/s, the bar 3), and the fix is new clips — an art job. This wires them by NAME: with
 *  `hoops.steppingDefenceOn` on, a state whose new clip the rig owns (as `bball_mc_<name>` from the capture pipeline, or `bball_<name>`
 *  authored) plays it, paced against the stride the clip list asks for; a clip the rig does not own falls back to today's clip, exactly.
 *  The beaten diagonal (a retreat whose travel is more than STEP_RETREAT_MIN_DEG off the chest, faster than STEP_RETREAT_ENTER_MPS) plays
 *  the turn-and-run pair inside the backpedal's state. Knob off (the default) = today exactly, whatever the rig owns. */
export const STEPPING_DEFENCE_ON = 0;
/** THE DEFENCE'S FEET, BY MODE (owner 2026-12-25: "On in 1v1 only"). The stepping clips and the route measured better in 1v1 play (the AI
 *  defender's planted foot 2.08 / 9.52 → 1.14 / 7.91 cm a frame, p50 / p90) and no better in 3v3, so the two global knobs stay 0 and the 1v1
 *  turns both on for itself: `hoops.defFeet1v1On` (1; 0 = the 1v1 as before, exactly). OneVOneMode sets this while it runs and clears it when
 *  it ends; every other mode leaves it false. It is the stepping clips plus the route at level 1 (AI defenders; the hero is left out). */
export const DEF_FEET_1V1_ON = 1;
let modeDefFeet = false;
export function setModeDefenceFeet(on: boolean): void { modeDefFeet = on; }
export function modeDefenceFeet(): boolean { return modeDefFeet; }
/** EVERY DEFENDER STEPS THE WAY HE GOES (lane/hoops-steps, 2026-12-30). The stepping clips and the route pick the nearest loop; what is left between
 *  that loop's travel and the body's is the hips' to turn (anim/hipSteer), and only the hero wore that, on two loops. Without it the closeout's
 *  chop slides 6–17 cm a frame from 35 deg off the chest, the crossover step 11 at 65 (slide-bench, NOSTEER); with it 0.1–0.2. So with
 *  `hoops.slideStepsOne` on, in the modes that ask for it (1v1, 3v3), every rival and every mate plays the stepping clips, takes the loop of his travel,
 *  turns his hips on every stepping loop and keeps stepping under a raised hand. The hero gets the stepping clips only (in 1v1 he has them): routed and
 *  turned on every loop HIS feet read no better in play (1v1, same path: frames over 3 cm 15 -> 17 %). Feet only: no speed, range or timing. 0 = as before. */
export const SLIDE_STEPS_ONE = 1;   // on since lane/hoops-steps-2 (2026-12-31); it was 0
/** …and a loop that steps further off his travel than the hips can turn is left after this long (s), not after the dwell's 0.22. New number. */
export const WRONG_WAY_HOLD_SEC = 0.08;
let modeSlideSteps = false;
/** The mode's word (1v1 and 3v3 set it when they load and clear it when they end); no other mode can be reached by the knob. */
export function setModeSlideSteps(on: boolean): void { modeSlideSteps = on; }
export function slideStepsOn(): boolean { return modeSlideSteps && feel('hoops.slideStepsOne', SLIDE_STEPS_ONE) >= 0.5; }
export function steppingDefenceOn(): boolean { return modeDefFeet || slideStepsOn() || feel('hoops.steppingDefenceOn', STEPPING_DEFENCE_ON) >= 0.5; }
/** The §6b names (without the `bball_` / `bball_mc_` prefix), by the state they replace, and the stride (m/s at rate 1) each is made at. */
export const STEP_CLIPS: Readonly<Partial<Record<BasketballAnimState, { name: string; strideMps: number }>>> = {
  defend_slide: { name: 'defend_slide_left_v2', strideMps: 2.4 },
  defend_slide_right: { name: 'defend_slide_right_v2', strideMps: 2.4 },
  defend_slide_hard: { name: 'defend_slide_hard_left_v2', strideMps: 2.5 },
  defend_slide_hard_right: { name: 'defend_slide_hard_right_v2', strideMps: 2.5 },
};
/** The turn-and-run pair (§6b #5–#6) for the beaten diagonal, and its stride; it travels STEP_RETREAT_TRAVEL_DEG off the chest. */
export const STEP_RETREAT_CLIPS = { left: 'def_retreat_run_left', right: 'def_retreat_run_right' } as const;
export const STEP_RETREAT_STRIDE_MPS = 4.0, STEP_RETREAT_TRAVEL_DEG = 135;
/** The diagonal: travel this far off the chest (degrees; 180 is straight back) … and faster than ENTER (in) / EXIT (out) m/s. */
export const STEP_RETREAT_MIN_DEG = 100, STEP_RETREAT_MAX_DEG = 160, STEP_RETREAT_ENTER_MPS = 2.6, STEP_RETREAT_EXIT_MPS = 2.2;
/**
 * hoops-step-route (2026-12-25; owner: "defenders' feet skate"): THE DEFENCE LOOP FOLLOWS THE TRAVEL. The choice above picks a defender's
 * loop from the mode's flags, and those are about THE MAN, not the chest: `retreat` is "moving away from him", `approach` "running at him
 * from beyond 2.6 m", `closeout` (the AI's) "his job is a closeout inside 2.4 m" — and anything else that moves is the LATERAL slide. So a
 * help defender jogging forward to a spot slid sideways, a closeout job backing off chopped forward steps, and the slide played on every
 * diagonal. Measured in play (scripts/probes/hoops-gap/def-feet-ext.mjs, the AI defenders, 3 seeds of 1v1 + 2 of 3v3, by possession):
 * the lateral slide under forward travel 303 planted frames at p50 4.0 / p90 13 cm a frame, the closeout step under backward-diagonal
 * travel 98 at 4.1 / 16.8, against the same slide under sideways travel 1.2 / 10.5.
 *
 * With `hoops.stepRouteOn` on (1 = the AI defenders, 2 = the hero too: stepRouteOn below), a MOVING defender whose travel the mode reports (travelOffRad) takes the loop whose feet go that way:
 *   · within ROUTE_FWD_DEG of the chest: the run (above ROUTE_RUN_ENTER_MPS; out below EXIT), or the closeout's chop when the mode asks;
 *   · past ROUTE_BACK_DEG: the backpedal (the stepping-defence turn-and-run inside it, when `hoops.steppingDefenceOn` has the pair);
 *   · between: the lateral loops, the SIDE from the travel — the crossover step when the mode says the slide is out of reach
 *     (defendRunFor: DEF_RUN_ENTER / EXIT, unchanged) or his whole speed is past the same two numbers, the sat-down slide when
 *     intense, else the slide.
 * A sector line moves ROUTE_HYST_DEG toward the loop he is in (a wobbling travel does not flap; the tree's dwell holds the rest).
 * Returns null — the choice as before — for a body not defending, standing (speed01 <= 0.2), with no travel or speed reported,
 * creeping forward under the run's speed, or boxing out under it (a box-out that TRAVELS takes the travel's loop: in play the AI's
 * `boxing` stays up through its 3–5 m/s chase to the board, the seal stance sliding at 4–7 cm a frame).
 *
 * THE LINES ARE MEASURED (the slide bench, an AI defender's layers, the v2 clips: `NOSTEER=1 TOP=3.6 slide-bench.mts --state <loop>
 * --dirs a0,a15,…`; planted-foot p50 / p90 cm a frame at 2.5 m/s): the slide reads 0.0 / 0.0–0.1 from 60 to 120 deg and 0.0 / 5.5–7.5 at
 * 45 and 135, 0.0 / 11.8 at 30 and 150; the run 0.0 / 2.5–5.4 at 0–30 and 3.2 / 7.4 at 45; the backpedal 0.0 / 1.4–1.9 at 135–150 on
 * the right, 2.2–3.1 / 5.8–8.7 on the left (the reversed capture travels 145 deg to the right of the chest, not 180), 5.3 at 0–30.
 * So the forward line sits between 30 and 45 and the backward line between 120 and 135. The run's speed: forward at 1.0 / 1.5 m/s the
 * run reads 0.0 / 2.0 and 0.0 / 0.0, the slide 1.3 / 6.7 and 2.0 / 10.1. (New numbers, all six; behind the knob.)
 */
export const STEP_ROUTE_ON = 0;
/** 0 = off; 1 = the defenders WITHOUT the hip steer (the AI: mates and rivals); 2 = every defender, the hero too. The hero is left out
 *  at 1 because in play the route made HIS feet worse (the bot hero on defence, 5 seeds of 1v1: planted-foot p50 / p90 0.30 / 5.72 cm a
 *  frame before, 0.67–0.96 / 7.1–7.8 routed): his pelvis already turns toward his travel (anim/hipSteer), his closeout's chop steps
 *  forgive a diagonal, and a person's stick changes the travel faster than a loop can change. `steered` = this body wears the steer. */
export function stepRouteOn(steered = false): boolean { const v = Math.max(slideStepsOn() || modeDefFeet ? 1 : 0, feel('hoops.stepRouteOn', STEP_ROUTE_ON)); return v >= 1.5 || (v >= 0.5 && !steered); }
export const ROUTE_FWD_DEG = 38, ROUTE_BACK_DEG = 128, ROUTE_HYST_DEG = 6;
/** …and the backward line where the turn-and-run pair plays (the rig owns it, `hoops.steppingDefenceOn`, at its speed). The same bench,
 *  3 / 4 m/s: the pair reads 0.0 / 0.0–1.1 from 112 to 150 deg and 0.0 / 7.5–19 at 105 (the crossover step there: 0.0 / 0.2–0.3). */
export const ROUTE_RETREAT_DEG = 114;
export const ROUTE_RUN_ENTER_MPS = 1.2, ROUTE_RUN_EXIT_MPS = 0.9;
const ROUTE_SIDE: ReadonlySet<BasketballAnimState> = new Set<BasketballAnimState>(['defend_slide', 'defend_slide_right', 'defend_slide_hard', 'defend_slide_hard_right', 'defend_run', 'defend_run_right']);
/** The travel off the chest in degrees, −180..180 (+ = body-right). */
const travelDeg = (offRad: number): number => ((offRad * 180 / Math.PI) % 360 + 540) % 360 - 180;
/** The defence loop for this travel, or null = the choice as before. Pure; `from` is the loop he is in (the hysteresis). */
export function routeDefence(i: AnimTreeInput, from: BasketballAnimState | null, retreatRun = false): BasketballAnimState | null {
  const off = i.travelOffRad, sp = i.speedMps;
  const away = !i.defending && !!i.offBall && !i.hasBall;   // lane/hoops-steps-2
  if (!(i.defending || away) || off === undefined || sp === undefined || !Number.isFinite(off) || !(i.speed01 > 0.2)) return null;
  // a box-out is a stance: it holds only while he is not really travelling (in play the AI's `boxing` stays up through a 3–5 m/s chase
  // to the board: the seal stance, feet still, at 4 cm a frame and more). Into a loop above the run's ENTER, back to the stance below EXIT.
  if (i.bracing && !(sp > (from && from !== 'box_out' ? ROUTE_RUN_EXIT_MPS : ROUTE_RUN_ENTER_MPS))) return null;
  const signed = travelDeg(off), deg = Math.abs(signed);
  const wasFwd = from === 'run' || from === 'closeout', wasBack = from === 'defend_backpedal', wasSide = !!from && ROUTE_SIDE.has(from);
  if (deg < ROUTE_FWD_DEG + (wasFwd ? ROUTE_HYST_DEG : wasSide ? -ROUTE_HYST_DEG : 0)) {
    if (away) return 'run';
    if (i.closeout) return 'closeout';
    // lane/hoops-steps: setting off forward he is under the run's speed for a few frames; null there gave him the lateral slide, and the dwell kept him
    // in it at 2.4 m/s (3v3, seeds 7 and 11: the slide's own planted frames travel 20–23 deg off the chest). With the switch on, forward is the run.
    return (slideStepsOn() && !i.bracing) || sp > (from === 'run' ? ROUTE_RUN_EXIT_MPS : ROUTE_RUN_ENTER_MPS) ? 'run' : null;
  }
  // lane/hoops-steps-2: he ran forwards on the spot of his travel, whatever its way (3v3: 90 to 170 deg off his chest at 3.5–4 m/s, 61 % of the planted frames over 3 cm)
  if (away && !(sp > (from && (ROUTE_SIDE.has(from) || from === 'defend_backpedal') ? DEF_RUN_EXIT_MPS : DEF_RUN_ENTER_MPS))) return 'run';
  // the backward line: the turn-and-run pair travels 135 deg off the chest, so where the rig plays it (and he is at its speed) the
  // line comes forward to ROUTE_RETREAT_DEG
  const backDeg = retreatRun && sp > (wasBack ? STEP_RETREAT_EXIT_MPS : STEP_RETREAT_ENTER_MPS) ? ROUTE_RETREAT_DEG : ROUTE_BACK_DEG;
  if (deg > backDeg + (wasBack ? -ROUTE_HYST_DEG : wasSide ? ROUTE_HYST_DEG : 0)) return 'defend_backpedal';
  const right = signed > 0;
  // the slide's speed band: past it, the crossover step. The mode's flag reads the SIDEWAYS part of the travel against DEF_RUN_ENTER /
  // EXIT; inside the cone the whole speed is read against the same two numbers (a 50-degree travel at 4 m/s is 3.1 m/s sideways: the
  // mode's flag would leave the slide stepping at 1.7x its stride). In play, the AI defenders with it / without it: 1v1 planted-foot
  // p50 / p90 1.25 / 8.42 against 1.45 / 9.31 cm a frame, 3v3 1.60 / 9.40 against 2.00 / 10.31.
  const wasRun = from === 'defend_run' || from === 'defend_run_right';
  if (away || i.defendRun || sp > (wasRun ? DEF_RUN_EXIT_MPS : DEF_RUN_ENTER_MPS)) return right ? 'defend_run_right' : 'defend_run';
  if (i.intense) return right ? 'defend_slide_hard_right' : 'defend_slide_hard';
  return right ? 'defend_slide_right' : 'defend_slide';
}
/** The clip this rig owns under `name`, capture first; null = none. */
export function ownedStepClip(names: ReadonlySet<string> | undefined, name: string): string | null {
  if (!names) return null;
  if (names.has(`bball_mc_${name}`)) return `bball_mc_${name}`;
  if (names.has(`bball_${name}`)) return `bball_${name}`;
  return null;
}

/** States that may cut a beat in flight. */
const PRIORITY = new Set<BasketballAnimState>(['floor', 'contact_stagger', 'dunk']);

/** AF-11 (ANIM-FEEL-SPEC 2026-10-28): feel knob `anim.holdLast` default — 0 = off (both states loop, exactly as before), 1 = on. */
export const ANIM_HOLD_LAST_ON = 0;
/** AF-11: the states that, with the knob on, play their clip ONCE and hold its last frame while the state lasts (no wrap: the
 *  jumpshot's wrap jumped 173° with a 4 cm hips pop — ANIM-CLIP-AUDIT:48). The clip table
 *  (CLIP_FOR) is untouched: the knob changes how these rows PLAY, not what they are. */
// DEFERRED TO AF-11b: 'gather' is NOT in this set — chooseBasketballClip has no path to the 'gather' state, so the tree never
// plays it, and 1v1's gather telegraph runs through foeAnimTree.hold(SPORT_CLIP.dunkChargeGather) (OneVOneMode.ts:2317), which this
// knob does not touch. Only the shot holds today.
export const HOLD_LAST_STATES: ReadonlySet<BasketballAnimState> = new Set<BasketballAnimState>(['shot_release']);
/** AF-11: is the hold-last-frame knob on? */
export function holdLastOn(): boolean { return feel('anim.holdLast', ANIM_HOLD_LAST_ON) >= 0.5; }

export interface TreeBeatOpts { fadeSec?: number; speedRatio?: number; /** hoops-p04: start this far into the clip (a shot paced from its rise). */ from01?: number; onSettle?: () => void; /** Sit in this loop after the beat until the mode calls release() (a knockdown → the floor). */ settleTo?: { clip: string; fadeSec?: number; speedRatio?: number };
  /** BIOMECH-HOOPS-WAVE1: HOLD the beat's last frame when it runs out (an aerial clip in a flight — the dunk contest's
   *  playAir) until the mode's next beat / release(): the 0.35 s launch used to run out mid-air and settle into the run
   *  loop, the arms crossfading down through a T at the jam. */
  holdEnd?: boolean;
  /** AF-11 (internal): a HOLD_LAST state's clip — on its end it freezes on the last frame and the tree keeps the state (no settle). */
  holdState?: boolean }
export interface TreeHoldOpts { fadeSec?: number; speedRatio?: number; /** hoops-p04: start this far into the clip (a jumper held from its rise, its load skipped). */ from01?: number }

/**
 * The ONE owner of a basketball body (ONEVONE-DEFENSE-LOGIC, 2026-09-07 — the boards' / combat's discipline). The mode
 * feeds update() every frame and never calls animator.play:
 *   - loops are deduped per state (no per-frame restart);
 *   - a NON-loop state the tree chooses (crossover, stagger, layup, dunk, celebrate) plays ONCE with the tree's own
 *     onEnd and settles into the loop the input asks for at that moment — it used to run out and leave the body
 *     frozen in its last pose (Babylon stops the group) until the state changed;
 *   - beat(clip) is a mode-owned one-shot (block reach, steal reach, hit react, knockdown → floor) that settles the
 *     same way; hold(clip) is a mode-owned loop (the meter-paced jumpshot, the gather telegraph) until release();
 *   - a cut beat's end callback is ignored (token) — Babylon raises the end observable from stop().
 */
export class BasketballAnimTree {
  private current: BasketballAnimState | null = null;
  private last: AnimTreeInput | null = null;
  private override: { kind: 'beat' | 'hold'; clip: string; state: BasketballAnimState | null; holdState?: boolean } | null = null;
  private token = 0;
  private settledState: BasketballAnimState | null = null;
  /** The stride rate for the loop that is running, smoothed so a cadence never stutters. */
  private strideFilter = new StrideRateFilter();
  private strideClip: string | null = null;
  /** lane/h3-handler (#312 port): the loop the tree itself last played, while it is still the one playing (a beat / hold / reset clears it). */
  private loopPlaying: string | null = null;
  constructor(private animator: Pick<CharacterAnimator, 'play' | 'setPlaybackScale'> & Partial<Pick<CharacterAnimator, 'freezeAtEnd' | 'currentGroup'>>) {}
  /** H2 (moveLegs): the body's legs layer, and whether the beat in flight runs it (a handle move's beat, MOVE_LEGS_BEAT). */
  private legs: MoveLegs | null = null;
  private legsBeat = false;
  /** hoops-p05: the beat in flight is a DEFENSIVE one (DEFENSE_LEGS_BEAT): its loop is free to change, and holds count. */
  private legsFree = false;
  /** hoops-p05: the loop the legs are in under a defensive beat, and since when (the same dwell a loop change gets in update()). */
  private legsLoop: { state: BasketballAnimState; clip: string; since: number } | null = null;
  attachLegs(legs: MoveLegs): void { this.legs = legs; }
  /** hoops-p05: the body's pelvis steer (anim/hipSteer), driven with the loop the legs are in and the travel the mode reports. */
  private steer: HipSteer | null = null;
  attachSteer(steer: HipSteer): void { this.steer = steer; this.steerAi = false; }
  /** lane/hoops-steps: a rival's or a mate's hips. Worn only while `hoops.slideStepsOne` is on: off, his tree is the unsteered one it was. */
  attachAiSteer(steer: HipSteer): void { this.steer = steer; this.steerAi = true; }
  private steerAi = false;
  /** …and the legs under his raised hand: without this layer both his feet hung 5 cm up and slid at his own speed (1v1 seed 104: 26 frames at
   *  2–5 m/s). Only the defensive beats, and only while the switch is on; his ball moves keep the legs they had. */
  attachAiLegs(legs: MoveLegs): void { this.legs = legs; this.legsAi = true; }
  private legsAi = false;
  private get steered(): boolean { return !!this.steer && (!this.steerAi || slideStepsOn()); }
  private get isHero(): boolean { return !!this.steer && !this.steerAi; }
  /** hoops-p05: +1, or −1 for a loop this rig plays in reverse (BACKPEDAL_REVERSE_ON). */
  private strideSign(state: BasketballAnimState | null): 1 | -1 {
    if (state && this.stepClip.has(state)) return 1;   // hoops-gap: a stepping-defence clip plays forward
    return state === 'defend_backpedal' && feel('hoops.backpedalReverseOn', BACKPEDAL_REVERSE_ON) >= 0.5
      && !!(this.animator as { clipNames?: Set<string> }).clipNames?.has('bball_mc_defend_backpedal') ? -1 : 1;
  }
  private stepSteer(input: AnimTreeInput): void {
    const s = this.steer; if (!s) return;
    // the loop the legs are in: the tree's own; under a defensive beat, the legs layer's; under any other beat or off the floor, none
    const guarding = input.defending || (!!input.offBall && !input.hasBall && slideStepsOn());
    const st = !guarding || input.airborne || !this.steered ? null : this.override ? (this.legsFree && this.legsLoop && this.legs?.live ? this.legsLoop.state : null) : this.current;
    // a beat with its own legs on defence (not a defensive beat stepping a loop): the turn holds, never unwinds under it (hipSteer.hold)
    const hold = guarding && !input.airborne && !!this.override && !(this.legsFree && this.legs?.live);
    const retreatDeg = st === 'defend_backpedal' ? this.stepRetreatDeg : null;   // hoops-gap: the turn-and-run's own travel
    s.drive({ state: st, hold: hold && this.steered, ...(this.steerAi && slideStepsOn() ? { all: true } : {}), ...(retreatDeg !== null ? { loopDeg: retreatDeg } : st === 'defend_backpedal' && this.strideSign(st) < 0 ? { loopDeg: BACKPEDAL_REVERSED_TRAVEL_DEG } : {}), travelOffRad: input.travelOffRad, speedMps: input.speedMps ?? 0, dtSec: input.dtSec ?? 1 / 60 });
  }
  /** H2: drive the legs layer for this frame — under a move beat, the loop the body would be in and its stride rate; after it, fading. */
  private stepLegs(input: AnimTreeInput): void {
    const l = this.legs; if (!l) return;
    const dtSec = input.dtSec ?? 1 / 60, speedMps = input.speedMps ?? 0;
    if (this.legsBeat && this.legsFree && this.override) {
      // hoops-p05: a defensive beat or hold — the loop the body would be in NOW (it may change under the beat, after the dwell)
      // hoops-step-route: …and the STEPPING clip the tree plays for it. This asked only for the table's clip, so with
      // `hoops.steppingDefenceOn` on the legs under a hand-up played the OLD slide paced at the NEW clip's stride (`ref` below already
      // reads the stepping strides): basketballTree.route.test. stepping() is the knob's own gate: off, it returns the choice untouched.
      const was = this.legsLoop;
      let c = this.stepping(this.owned(chooseBasketballClip({ ...input, crossover: false, moveActive: true }, was?.state ?? this.current, this.retreatRunOwned(), this.isHero)), input);
      const now = typeof performance !== 'undefined' ? performance.now() / 1000 : 0;
      const tr = transitionFor(was?.state ?? null, c.state, c.loop, c.fadeSec);
      if (was && c.state !== was.state && c.loop) {
        const holdSec = transitionRuleOn() ? tr.holdSec : this.sameGroup(was.state, c.state) ? BasketballAnimTree.DWELL_SEC : 0;
        if (now - was.since < holdSec) c = { ...c, state: was.state, clip: was.clip };   // the dwell: the loop it is in stays
      }
      const rate = c.loop ? rateFor(c.state, speedMps, this.ref) : null;
      const on = c.loop && rate !== null && !input.airborne;
      if (on && (!was || was.state !== c.state || was.clip !== c.clip)) this.legsLoop = { state: c.state, clip: c.clip, since: now };
      l.drive({ loopClip: on ? c.clip : null, rate: rate ?? 1, speedMps, dtSec, free: true, fadeSec: tr.fadeSec, ...(this.strideSign(c.state) < 0 ? { reverse: true } : {}) });
    } else if (this.legsBeat && !this.legsFree && this.override?.kind === 'beat') {
      const c = this.owned(chooseBasketballClip({ ...input, crossover: false, moveActive: true }, this.current, this.retreatRunOwned(), this.isHero));
      const rate = c.loop ? rateFor(c.state, speedMps, this.ref) : null;
      l.drive({ loopClip: c.loop && rate !== null ? c.clip : null, rate: rate ?? 1, speedMps, dtSec });
    } else if (l.live) {
      this.legsLoop = null;   // (hoops-p05) no defensive beat in flight: the next one seeds afresh
      const st = this.current ?? 'speed_dribble';
      l.end({ rate: rateFor(st, speedMps, this.ref) ?? 1, speedMps, dtSec });
    } else this.legsLoop = null;
  }
  /** hoops-p05: a defensive beat starts. Out of a loop, the legs layer is seeded from that loop (its stride phase; the dwell counts from
   *  the tree's own last change). Out of another defensive beat (a reach thrown under a held hand-up) the legs are already stepping:
   *  they carry on in the loop they are in. */
  private beginDefenseLegs(): void {
    const l = this.legs; if (!l) return;
    if (l.live && this.legsLoop) return;
    l.begin(this.strideClip, true);
    this.legsLoop = this.current && this.strideClip ? { state: this.current, clip: this.strideClip, since: this.stateSince } : null;
  }
  /** The stride references for THIS rig: a body running the CMU loops paces against their stride, not the authored one. */
  private get ref() {
    const r = strideRef(!!(this.animator as { clipNames?: Set<string> }).clipNames?.has('bball_mc_run'));
    if (!this.stepClip.size) return r;
    // hoops-gap: a state on a stepping-defence clip paces against that clip's own stride (and the default rate ceiling)
    const byState = { ...(r.byState ?? {}) }; const rateMax = { ...(r.rateMaxByState ?? {}) };
    for (const [st, mps] of this.stepClip) { byState[st] = mps; delete rateMax[st]; }
    return { ...r, byState, rateMaxByState: rateMax };
  }
  /** hoops-gap: the states playing a stepping-defence clip now, and the stride each is paced at; the turn-and-run's travel (deg) or null. */
  private readonly stepClip = new Map<BasketballAnimState, number>();
  private stepRetreatDeg: number | null = null;
  /** hoops-step-route: this rig plays the turn-and-run pair (the knob on, both clips owned) — the route's backward line reads it. */
  private retreatRunOwned(): boolean {
    if (!steppingDefenceOn()) return false;
    const names = (this.animator as { clipNames?: Set<string> }).clipNames;
    return !!ownedStepClip(names, STEP_RETREAT_CLIPS.left) && !!ownedStepClip(names, STEP_RETREAT_CLIPS.right);
  }
  /** hoops-gap: swap in the owner's stepping-defence clip for this choice, when the knob is on and the rig owns it (else the choice). */
  private stepping(c: AnimChoice, input: AnimTreeInput | null): AnimChoice {
    const names = (this.animator as { clipNames?: Set<string> }).clipNames;
    if (!steppingDefenceOn()) { this.stepClip.clear(); this.stepRetreatDeg = null; return c; }
    const row = STEP_CLIPS[c.state];
    if (row) { const clip = ownedStepClip(names, row.name); if (clip) { this.stepClip.set(c.state, row.strideMps); return { ...c, clip }; } this.stepClip.delete(c.state); return c; }
    if (c.state === 'defend_backpedal' && input) {
      const off = input.travelOffRad, sp = input.speedMps ?? 0;
      const deg = off === undefined ? 180 : Math.abs(((off * 180 / Math.PI) % 360 + 540) % 360 - 180);
      const inRun = this.stepRetreatDeg !== null;
      const hyst = inRun && stepRouteOn(this.isHero) ? ROUTE_HYST_DEG : 0;   // hoops-step-route: in the run, the band's edges hold a little longer (off: the edges as before)
      const diag = deg >= STEP_RETREAT_MIN_DEG - hyst && deg <= STEP_RETREAT_MAX_DEG + hyst && sp > (inRun ? STEP_RETREAT_EXIT_MPS : STEP_RETREAT_ENTER_MPS);
      const side: 'left' | 'right' = (off ?? 0) < 0 ? 'left' : 'right';
      const clip = diag ? ownedStepClip(names, STEP_RETREAT_CLIPS[side]) : null;
      if (clip) { this.stepClip.set('defend_backpedal', STEP_RETREAT_STRIDE_MPS); this.stepRetreatDeg = side === 'left' ? -STEP_RETREAT_TRAVEL_DEG : STEP_RETREAT_TRAVEL_DEG; return { ...c, clip }; }
    }
    if (c.state === 'defend_backpedal') { this.stepClip.delete('defend_backpedal'); this.stepRetreatDeg = null; }
    return c;
  }

  /** POLISH (2026-09-17): a loop state DWELLS. The choice is pure and per frame, so a defender whose reads sat on a
   *  threshold flipped closeout ↔ slide ↔ backpedal every other frame (measured: 20 flip-flops in six 3v3 possessions,
   *  each one a 0.12 s crossfade restarted), and a handler flickered protect ↔ idle at 1.4 m. A sibling loop now has
   *  to be asked for DWELL_SEC before it replaces the running one; the one-shots (a shot, a dunk, a stagger) still cut in
   *  at once, and so does leaving the group (defending → not). */
  private stateSince = 0;
  private static readonly DWELL_SEC = 0.22;
  private static readonly DWELL_GROUPS: ReadonlyArray<ReadonlySet<BasketballAnimState>> = [
    new Set(['defend_idle', 'defend_slide', 'defend_slide_right', 'defend_slide_hard', 'defend_slide_hard_right', 'defend_backpedal', 'closeout', 'box_out', 'defend_run', 'defend_run_right', 'run']),   // (H2c: the crossover step and the sprint at him dwell with the slides)
    new Set(['idle_dribble', 'protect', 'speed_dribble', 'walk_dribble', 'sprint_dribble', 'drive', 'run', 'watch']),
  ];
  private sameGroup(a: BasketballAnimState | null, b: BasketballAnimState): boolean {
    return !!a && BasketballAnimTree.DWELL_GROUPS.some((g) => g.has(a) && g.has(b));
  }
  /** A `_left` twin this rig does not have plays the loop it twins (never the resolver's fallback). */
  private owned(c: AnimChoice): AnimChoice {
    const names = (this.animator as { clipNames?: Set<string> }).clipNames;
    let twinned = c.clip.endsWith('_left') && twinsLeft(c.state) && names && !names.has(c.clip) ? { ...c, clip: clipOf(c.state) } : c;
    if (twinned.clip === CLOSEOUT_STEP_CLIP && names && !names.has(CLOSEOUT_STEP_CLIP)) twinned = { ...twinned, clip: CLIP_FOR.closeout.clip };   // (hoops-p05b) a rig without the stepping closeout
    // H2d: a carrier state whose capture this rig does not have (its name resolves to `bball_mc_…`) plays what it always played
    const legacy = CARRY_LEGACY[twinned.state];
    if (legacy && names && !names.has(twinned.clip) && !names.has(twinned.clip.replace(/^bball_/, 'bball_mc_'))) return { ...twinned, clip: legacy };
    return twinned;
  }
  /** lane/hoops-steps: is the loop he is in stepping further off his travel than the hips can turn? Then the dwell only keeps his feet skating. */
  private wrongWay(i: AnimTreeInput): boolean {
    if (!this.steerAi || !slideStepsOn() || !(i.defending || i.offBall) || i.travelOffRad === undefined || !this.current) return false;
    const loop = this.current === 'defend_backpedal' ? this.stepRetreatDeg ?? 180 : LOOP_TRAVEL_DEG[this.current]; if (loop === undefined) return false;
    return Math.abs(travelDeg(i.travelOffRad - loop * Math.PI / 180)) > HIP_STEER_MAX_DEG;
  }
  update(input: AnimTreeInput): BasketballAnimState {
    this.last = input;
    this.stepLegs(input);
    this.stepSteer(input);
    const raw = this.stepping(this.owned(chooseBasketballClip(input, this.current, this.retreatRunOwned(), this.isHero)), input);   // hoops-gap: the stepping-defence clips, by name   // hoops-step-route: + the loop he is in
    if (this.settledState && raw.state !== this.settledState) this.settledState = null;
    const c = this.settledState ? this.stepping(this.owned(chooseBasketballClip(withoutTrigger(input, this.settledState), this.current, this.retreatRunOwned(), this.isHero)), input) : raw;
    if (this.override) {
      // a mode-owned hold is never interrupted; a beat yields only to a priority state
      const yields = this.override.kind === 'beat' && PRIORITY.has(c.state) && c.state !== this.override.state;
      // AF-11 EXCEPTION: a hold-last beat (knob on) leaves on the frame its state changes, as the loop it replaces did
      const holdExit = this.override.kind === 'beat' && this.override.holdState === true && c.state !== this.override.state;
      if (!yields && !holdExit) return this.override.state ?? this.current ?? c.state;
    }
    const now = typeof performance !== 'undefined' ? performance.now() / 1000 : 0;
    // hoops-p04: THE RULE (anim/hoopsTransitions) — the fade floor and the minimum hold for this pair; off, the release's dwell exactly
    const tr = transitionFor(this.current, c.state, c.loop, c.fadeSec);
    let holdSec = transitionRuleOn() ? tr.holdSec : c.loop && this.sameGroup(this.current, c.state) ? BasketballAnimTree.DWELL_SEC : 0;
    if (holdSec > WRONG_WAY_HOLD_SEC && this.wrongWay(input)) holdSec = WRONG_WAY_HOLD_SEC;
    if (c.state !== this.current && c.loop && holdSec > 0 && now - this.stateSince < holdSec && !setsOff(this.current, c.state, input.speedMps)) return this.current!;   // the dwell   // ANIM-WIRING: never on a man already on his way
    // (phase 4b) the same loop state in the other hand is its twin: replayed with the state's own fade
    const handChanged = c.state === this.current && c.loop && !!this.strideClip && c.clip !== this.strideClip;
    if (c.state !== this.current || handChanged) {
      const was = this.current;
      this.current = c.state; this.stateSince = now;
      if (HOLD_LAST_STATES.has(c.state) && holdLastOn()) {
        // AF-11 (knob on): play the clip once and hold its last frame while the state lasts — see playBeat's holdState
        this.strideClip = null;
        this.playBeat(c.clip, { fadeSec: c.fadeSec, speedRatio: 1, holdState: true }, c.state);
      } else if (c.loop) {
        this.token++; this.override = null;
        // adopt the new state's stride rate rather than sliding from the old one
        const r0 = rateFor(c.state, input.speedMps ?? 0, this.ref) ?? restTempoFor(c.state);   // lane/h3-handler (#312 port): the dribble's tempo at rest
        // lane/h3-handler (#312 port): idle ↔ protect playing the same loop carry it on — only the tempo eases (a replay at another speed
        // restarted it from its first frame)
        const carryOn = !handChanged && !!was && REST_LOOP_STATES.has(was) && REST_LOOP_STATES.has(c.state) && this.loopPlaying === c.clip;
        this.strideClip = c.loop ? c.clip : null;
        if (r0 !== null && !carryOn) this.strideFilter.set(r0);
        // H2 (moveLegs): out of a handle move, the loop picks up at the stride phase the legs layer carried through it
        let phase01 = this.legs?.live ? this.legs.phaseFor(c.clip) : undefined;   // (the other hand's twin: half a stride on)
        // hoops-p05b: …and a run into the stepping closeout (and back) picks up in step (RIGHT_STRIKE_PHASE)
        if (phase01 === undefined && !carryOn && loopInStepOn()) {
          const og = this.animator.currentGroup ?? null; const f = (og as unknown as { animatables?: { masterFrame?: number }[] } | null)?.animatables?.[0]?.masterFrame;
          if (og && og.isPlaying && Number.isFinite(f) && og.to > og.from) phase01 = inStepPhase(og.name, ((f as number) - og.from) / (og.to - og.from), c.clip);
        }
        if (!carryOn) {
          const sign = this.strideSign(c.state);
          const g = this.animator.play(c.clip, { loop: true, fadeSec: tr.fadeSec, speedRatio: (r0 ?? 1) * sign, ...(phase01 !== undefined ? { phase01 } : {}) });   // hoops-p04: the rule's fade   // hoops-p05: a reversed loop starts from its end
          // hoops-p05: …and a reversed loop picks up at the legs layer's phase too (the animator applies phase01 to a forward loop only)
          if (g && sign < 0 && phase01 !== undefined && phase01 > 0 && g.to > g.from) g.goToFrame(g.from + Math.min(0.999, phase01) * (g.to - g.from));
        }
        this.loopPlaying = c.clip;
      } else { this.strideClip = null; const isMove = c.state === 'crossover' || c.state === 'crossover_right'; this.playBeat(c.clip, { fadeSec: isMove && (input.moveRate ?? 1) > 1 ? moveFadeSec(true) : c.fadeSec, speedRatio: isMove ? input.moveRate ?? 1 : 1 }, c.state); }   // MOVE PACE   // (playBeat floors the fade: the rule)
    }
    // STRIDE MATCHING, every frame. The loop is only (re)played on a STATE CHANGE — which is what keeps it stable —
    // so the rate has to be set on the RUNNING animation instead, or a per-frame play() would restart the clip every
    // frame. Only locomotion states have a rate; a shot or a knockdown returns null and is left alone.
    if (this.strideClip && !this.override) {
      const want = (input.speedMps !== undefined ? rateFor(c.state, input.speedMps, this.ref) : null) ?? restTempoFor(c.state);   // (#312 port: the tempo at rest)
      if (want !== null) this.animator.setPlaybackScale(this.strideClip, this.strideSign(c.state) * this.strideFilter.step(want, input.dtSec ?? 1 / 60));   // IMPROVE (2026-10-06) #9: the real frame's dt when the mode passes it   // hoops-p05: a reversed loop keeps its sign
    }
    return c.state;
  }

  /** A mode-owned one-shot. Settles into the tree's choice (or `settleTo`) on its natural end. */
  beat(clip: string, opts: TreeBeatOpts = {}): void { this.playBeat(clip, opts, null); }

  /** A mode-owned loop the tree never interrupts — until release(). */
  hold(clip: string, opts: TreeHoldOpts = {}): void {
    this.token++; this.loopPlaying = null;
    // hoops-p05: a defensive hold (the hand-up) on a moving body keeps the loop's legs under it (DEFENSE_LEGS_BEAT); any other hold none
    this.legsFree = !!this.legs && (!this.legsAi || slideStepsOn()) && defenseLegsOn() && DEFENSE_LEGS_BEAT.test(clip);
    this.legsBeat = this.legsFree;
    if (this.legsFree) this.beginDefenseLegs();
    this.override = { kind: 'hold', clip, state: null };
    this.current = null;
    this.animator.play(clip, { loop: true, fadeSec: transitionFor(null, null, false, opts.fadeSec ?? 0.12).fadeSec, speedRatio: opts.speedRatio ?? 1, ...(opts.from01 ? { from01: opts.from01 } : {}) });   // hoops-p04: the rule's floor; a hold may start at its rise
  }

  /** End a beat / hold now and settle into the tree's choice. */
  release(): void {
    if (!this.override) return;
    this.token++;
    this.override = null; this.current = null;
    if (this.last) this.update(this.last);
  }

  /** End a HOLD now (a beat in flight is left to settle on its own — a steal's reach plays out through the reset). */
  releaseHold(): void { if (this.override?.kind === 'hold') this.release(); }

  /** A beat or hold is in flight. */
  get busy(): boolean { return this.override !== null; }
  /** The clip the mode owns right now, if any. */
  get held(): string | null { return this.override?.clip ?? null; }
  get state(): BasketballAnimState | null { return this.override?.state ?? this.current; }

  reset(): void { this.token++; this.override = null; this.current = null; this.settledState = null; this.loopPlaying = null; }

  private playBeat(clip: string, opts: TreeBeatOpts, state: BasketballAnimState | null): void {
    const tok = ++this.token; this.loopPlaying = null;
    // H2 (moveLegs): a handle move's beat on a moving body runs the legs layer, seeded from the loop it cuts (its stride phase)
    this.legsFree = !!this.legs && (!this.legsAi || slideStepsOn()) && defenseLegsOn() && DEFENSE_LEGS_BEAT.test(clip);   // hoops-p05: the defensive beats
    this.legsBeat = !!this.legs && ((!this.legsAi && MOVE_LEGS_BEAT.test(clip)) || this.legsFree);
    if (this.legsFree) this.beginDefenseLegs();
    else if (this.legsBeat) this.legs!.begin(this.strideClip);
    this.override = { kind: 'beat', clip, state, ...(opts.holdState ? { holdState: true } : {}) };
    this.animator.play(clip, {
      loop: false, fadeSec: transitionFor(this.current, state, false, opts.fadeSec ?? 0.1).fadeSec, speedRatio: opts.speedRatio ?? 1, restart: true,   // POLISH: 0.08 → 0.10 — the reach and hand-up beats out of a stance popped a wrist 1 m in a frame   // hoops-p04: the rule's floor (a press is not delayed: the clip starts now)
      ...(opts.from01 ? { from01: opts.from01 } : {}),   // hoops-p04: a shot paced from its rise
      onEnd: () => {
        if (this.token !== tok) return;   // cut by a newer beat / hold / release / reset
        // ANIM CLEAN-UP (2026-09-18): the ended beat is parked on its last frame so whatever follows FADES from it — an
        // ended group is stopped, and a settle from a stopped group is a one-frame snap (0.6–0.9 m hand jumps, measured)
        this.animator.freezeAtEnd?.(clip);
        if (opts.holdEnd) { opts.onSettle?.(); return; }
        // AF-11: a hold-last state stays on its frozen last frame — the tree keeps the state, so the next update plays nothing until
        // the state changes, and that state's clip fades out of the frozen pose
        if (opts.holdState) { this.override = null; this.current = state; return; }   // the pose holds where the clip left it; the override stands until the next beat / release
        this.override = null; this.current = null;
        if (state) this.settledState = state;
        opts.onSettle?.();
        if (opts.settleTo) this.hold(opts.settleTo.clip, opts.settleTo);
        else if (this.last) this.update(this.last);
      },
    });
  }
}

// ── Foot plant (two-bone IK contact lock) ──────────────────────────────────
export const PLANT_LOCK_SEC = 0.18;
/** hoops-p04: the plant lock's release fade (s): the pin slides back to the clip's ankle over this instead of in one frame. 0 = the old
 *  one-frame release. Knob `hoops.plantReleaseFadeSec`. */
export const PLANT_RELEASE_FADE_SEC = 0.12;
const plantReleaseFadeSec = (): number => feel('hoops.plantReleaseFadeSec', PLANT_RELEASE_FADE_SEC);

export class FootPlant {
  // 2026-09-03: BoneIKController wrote bone matrices that this linked-node rig
  // decomposed into non-uniform scale (measured 0.94/0.85/0.91 — the Closet
  // "explosion"). The pin is now the node-space two-bone solver, applied in
  // onAfterAnimationsObservable so the clip's own leg pose is what gets pinned
  // (the harness updates modes BEFORE the clips evaluate).
  private lock: { foot: 'Left' | 'Right'; pin: Vector3; left: number; hip: TransformNode; knee: TransformNode; ankle: TransformNode; fadeLeft: number | null } | null = null;
  /**
   * IMPROVE (2026-10-06, 1v1 #17): ONE after-animations observer for the body's life, gated on the lock. Every plant-and-cut added
   * an observer and every release removed it (a list splice a cut, both bodies). It is added on the FIRST plant — where every
   * plant's observer used to be added: after everything the mode mounted at load (the posture layer, the carries) — and stays
   * there; dispose() takes it.
   */
  private obs: Observer<Scene> | null = null;
  private readonly target = new Vector3();

  constructor(private skeleton: Skeleton, private mesh: Mesh) {}

  private pinLeg = (): void => {
    const l = this.lock;
    if (!l) return;
    l.ankle.computeWorldMatrix(true);
    const a = l.ankle.getAbsolutePosition();
    // hoops-p04: THE PIN LETS GO OVER A FADE. The lock used to end in one frame — the leg jumped from the pin back to the clip's own
    // ankle (the rig read the hero's thigh at 8–10 000 °/s on such frames): the target now slides from the pin to the clip's ankle
    const w = l.fadeLeft === null ? 1 : Math.max(0, l.fadeLeft) / Math.max(1e-3, plantReleaseFadeSec());
    this.target.set(a.x + (l.pin.x - a.x) * w, a.y, a.z + (l.pin.z - a.z) * w);   // the clip keeps its height
    if (kneeSideOn(this.mesh.getScene()) || legReachOn(this.mesh.getScene())) {   // lane/motion-dunks: only as far as the leg reaches, and with the leg's own knee
      l.hip.computeWorldMatrix(true); l.knee.computeWorldMatrix(true); l.ankle.computeWorldMatrix(true); const h = l.hip.getAbsolutePosition(), k = l.knee.getAbsolutePosition(), an = l.ankle.getAbsolutePosition(), u = holdable(h, an, l.pin, w, Vector3.Distance(h, k) + Vector3.Distance(k, an));
      this.target.set(an.x + (l.pin.x - an.x) * u, an.y, an.z + (l.pin.z - an.z) * u); if (u < w && w > 0 && legReachOn(this.mesh.getScene())) { const c = u / w; l.pin.set(an.x + (l.pin.x - an.x) * c, l.pin.y, an.z + (l.pin.z - an.z) * c); }   // lane/motion-3v3-3: a pin he has run past comes along with the foot, so the fade starts from the foot and not from a spot far behind it (the knee went from 28 to 85 degrees in the fade's last frame)
      if (u < 1e-3) return;
      const own = kneeSide(h, k, an, this.target); if (own.length() > KNEE_POLE_MEMORY_M) { plantLeg(l.hip, l.knee, l.ankle, this.target, own.normalize()); return; }
    }
    plantLeg(l.hip, l.knee, l.ankle, this.target, this.mesh.forward);
  };

  /** Which foot is planted (the one currently lower/forward) — captured at
   *  plant start so the cut rotates around a fixed contact point. The factory
   *  argument is kept for callers; no scene node is needed any more. */
  plant(_sceneFootTarget?: (name: string) => TransformNode): void {
    if (this.lock && this.lock.fadeLeft === null) return;
    if (this.lock) this.release();   // hoops-p04: a new plant during a release fade takes the foot afresh
    const lf = findBone(this.skeleton, 'LeftFoot');
    const rf = findBone(this.skeleton, 'RightFoot');
    if (!lf || !rf) return;
    const ly = lf.getTransformNode()?.getAbsolutePosition().y ?? 0;
    const ry = rf.getTransformNode()?.getAbsolutePosition().y ?? 0;
    const side = ly <= ry ? 'Left' : 'Right';
    const hip = findBone(this.skeleton, `${side}UpLeg`)?.getTransformNode();
    const knee = findBone(this.skeleton, `${side}Leg`)?.getTransformNode();
    const ankle = (side === 'Left' ? lf : rf).getTransformNode();
    if (!hip || !knee || !ankle) return;
    ankle.computeWorldMatrix(true);
    const pin = ankle.getAbsolutePosition().clone();
    this.obs ??= this.mesh.getScene().onAfterAnimationsObservable.add(this.pinLeg);   // IMPROVE (2026-10-06) #17: once, then gated on the lock
    this.lock = { foot: side, pin, left: PLANT_LOCK_SEC, hip, knee, ankle, fadeLeft: null };
    claimLeg(this.skeleton, side, pin);   // HOOPS MOTION phase 3d (S30): the one writer of this leg until release() — FootPlanting stands off
  }

  /** Advance the lock window; the pin itself runs after animations. */
  update(dt: number): void {
    if (!this.lock) return;
    this.lock.left -= dt;
    // hoops-p04: the window over, the pin FADES (plantReleaseFadeSec) and then lets go; a fade of 0 lets go at once, as before
    if (this.lock.left <= 0 && this.lock.fadeLeft === null) { const f = plantReleaseFadeSec(); if (f <= 0) { this.release(); return; } this.lock.fadeLeft = f; return; }
    if (this.lock.fadeLeft !== null) { this.lock.fadeLeft -= dt; if (this.lock.fadeLeft <= 0) { legFadedOut(this.skeleton, this.lock.foot); this.release(); } }
  }

  release(): void {
    if (!this.lock) return;
    releaseLeg(this.skeleton, this.lock.foot);   // S30: FootPlanting takes the foot over from the lock's pin
    this.lock = null;   // IMPROVE (2026-10-06) #17: the observer stays, idle until the next plant
  }

  get active(): boolean { return this.lock !== null; }
  /** Which foot is held (tests). */
  get debugFoot(): 'Left' | 'Right' | null { return this.lock?.foot ?? null; }
  dispose(): void {
    this.release();
    if (this.obs) { this.mesh.getScene().onAfterAnimationsObservable.remove(this.obs); this.obs = null; }
  }
}

/** ANIM-WIRING (2026-12-28): TAKING THE CHARGE IS A BODY. The held button stopped the defender dead and the ref read him as planted, and he
 *  stood in the slide's stance: the one posture the driver has to see was not drawn. The set screen's shape (a wide base, the arms in) for as
 *  long as he is planted; a hand-up, a reach or a stumble in flight keeps the body, and only this hold is let go here. */
export const CHARGE_SET_CLIP = 'bball_screen_set';
export function chargeBody(tree: Pick<BasketballAnimTree, 'busy' | 'held' | 'hold' | 'releaseHold'>, planted: boolean): void {
  if (planted) { if (!tree.busy) tree.hold(CHARGE_SET_CLIP, { fadeSec: 0.14 }); }
  else if (tree.held === CHARGE_SET_CLIP) tree.releaseHold();
}

/** DEFENSE-LOOK (2026-09-17): is this body moving AWAY from the man it faces? (planar; a standing body is not retreating) */
export function retreatFor(pos: { x: number; z: number }, vel: { x: number; z: number }, man: { x: number; z: number } | null): boolean {
  if (!man) return false;
  const sp = Math.hypot(vel.x, vel.z); if (sp < 0.4) return false;
  const dx = man.x - pos.x, dz = man.z - pos.z; const dl = Math.hypot(dx, dz); if (dl < 1e-3) return false;
  return (vel.x * dx + vel.z * dz) / (sp * dl) < -0.45;
}
/** …and is it closing the last stretch ON the man (a closeout: fast, toward him, inside 2.6 m)? */
export function closeoutFor(pos: { x: number; z: number }, vel: { x: number; z: number }, man: { x: number; z: number } | null, speed01: number): boolean {
  if (!man || speed01 < 0.45) return false;
  const dx = man.x - pos.x, dz = man.z - pos.z; const dl = Math.hypot(dx, dz); if (dl < 0.9 || dl > 2.6) return false;
  const sp = Math.hypot(vel.x, vel.z); if (sp < 0.4) return false;
  return (vel.x * dx + vel.z * dz) / (sp * dl) > 0.6;
}

/** H2c: the crossover step's lateral speeds (m/s): in above ENTER, out below EXIT (a body on the line does not flip every frame; the
 *  tree's dwell holds the rest). FEEL NUMBERS (new, flagged): 2.8 is where the slower slide capture (78_30 right, 1.70 m/s) needs
 *  1.65× its real cadence — the fastest a slide still reads as a slide (the owner's "choppy / crab walky" was the slides at their caps). */
export const DEF_RUN_ENTER_MPS = 2.8, DEF_RUN_EXIT_MPS = 2.4;
/** H2c: is this defender travelling SIDEWAYS (off his facing) faster than a slide can step? `state` is his tree's current state (the
 *  hysteresis: already in the crossover step, he stays in it down to EXIT). Backwards travel is the backpedal's, not this. */
export function defendRunFor(yaw: number, vel: { x: number; z: number }, state: string | null | undefined): boolean {
  const lat = Math.abs(vel.x * Math.cos(yaw) - vel.z * Math.sin(yaw));
  const fwd = vel.x * Math.sin(yaw) + vel.z * Math.cos(yaw);
  if (fwd < -0.6 * lat) return false;
  return lat > (state === 'defend_run' || state === 'defend_run_right' ? DEF_RUN_EXIT_MPS : DEF_RUN_ENTER_MPS);
}
/** H2c: the chop's reach — beyond this a defender running at his man SPRINTS (the run); inside it closeoutFor chops (0.9–2.6 m). In at
 *  APPROACH_MIN_MPS and 0.7 of his line; already running, out only below APPROACH_EXIT_MPS or off 0.5 of it (the AI's speed wobbles ±0.5 m/s
 *  round 2 m/s on a chase — measured on the first H2c reel: run ↔ slide every 0.23 s, the tree's dwell, without it). */
export const APPROACH_MIN_M = 2.6, APPROACH_MIN_MPS = 1.8, APPROACH_EXIT_MPS = 1.2;
/** H2c: is this defender running AT his man from beyond the chop range? `state` is his tree's current state (the hysteresis). */
export function approachFor(pos: { x: number; z: number }, vel: { x: number; z: number }, man: { x: number; z: number } | null, state?: string | null): boolean {
  if (!man) return false;
  const dx = man.x - pos.x, dz = man.z - pos.z; const dl = Math.hypot(dx, dz); if (dl <= APPROACH_MIN_M) return false;
  const running = state === 'run';
  const sp = Math.hypot(vel.x, vel.z); if (sp < (running ? APPROACH_EXIT_MPS : APPROACH_MIN_MPS)) return false;
  return (vel.x * dx + vel.z * dz) / (sp * dl) > (running ? 0.5 : 0.7);
}

/** The state table, read-only — for the stride-matching drift test (StrideMatch.test): a looping state that walks must be matched. */
export function basketballClipTable(): Readonly<Record<BasketballAnimState, Readonly<{ clip: string; loop: boolean; fadeSec: number }>>> { return CLIP_FOR; }
