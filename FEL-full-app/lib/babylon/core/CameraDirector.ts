// CameraDirector v2.5 — REPLACES the M50 file. Fixes E26, found in the M63
// live sweep: in 1v1/3v3 the camera can bury itself in the baseline wall
// (frame full of flat wall paint) or dip under the court right after a
// rim-area shot.
//
// ROOT CAUSE (confirmed by reading VenueKit): the occlusion probe filters on
// `m.isPickable && m.checkCollisions`, but VenueKit builds the court ground
// with `checkCollisions = false` and the venue walls as plain planes with no
// collision flag at all. The probe has therefore NEVER been able to see a
// venue wall — which is also why the console showed zero `[FEL-FRAME]`
// warnings while the camera sat inside one. Two fixes, both cheap:
//   1. VENUE-SHELL AWARENESS — the probe now also accepts meshes whose names
//      match the venue shell (`venue_ground`, `wall_*`, ride-world floors),
//      regardless of their collision flag. Characters/props are still
//      excluded, so this cannot cause the camera to yank in on a player.
//   2. WORLD BOUNDS CLAMP — the camera's final position is clamped inside
//      the venue's own bounding box (with margin) and above its floor.
//      Bounds are derived automatically from the shell meshes on preset
//      change; `setBounds()` overrides, `invalidateBounds()` forces a
//      recompute after a venue swap (Court Carnival).
// Also caps the fitTwo separation pull-back, which could push the 'team'
// preset past the back wall on a full-court possession.
//
// CameraDirector v2.4 — REPLACES the M48 file. Adds 'overShoulder' for the
// Agent Waves rebuild (M50, KarateEndlessMode.ts): a true third-person
// over-the-shoulder framing — close, low pitch, offset laterally to one
// side of the player rather than centered, and it follows FACING rather
// than velocity or the nearest-enemy midpoint (fitTwo is off) so the camera
// stays locked behind you as you turn to face whichever enemy you're
// squared up on, the way third-person action games frame combat. Callers
// get this by passing a small facing-direction vector as the `velocity`
// argument to `update()` — see KarateEndlessMode.ts for the one-line
// convention; no signature change needed since `update()` already falls
// back to a velocity-derived back-vector when `fitTwo` is off.
//
// CameraDirector v2.3 — REPLACES the M42 file. Adds two presets for the
// basketball simulator rebuild (M48): 'hoops' (tight isolation framing for
// 1v1 — closer and lower than 'court', reads like a broadcast iso-cam) and
// 'team' (wide full-flow framing for 3v3 — pulls back and raises so all six
// bodies stay legible, with fitTwo watching the ball-handler vs the hoop the
// same way 'court'/'fight' already do). Everything else is byte-identical
// to M42's v2.2 occlusion/pitch-clamp/snapTo logic.
// CameraDirector v2.2 — REPLACES the M37 file. Fixes a regression the M37
// occlusion probe introduced: in tight venues (Shimogamo Dojo's walled room
// is the confirmed case — live audit shows the camera pressed flat against a
// wall panel, filling the entire frame with a blank texture) a single
// pull-in step can still land the camera closer to a wall than is readable,
// or on the wrong side of it. v2.2 adds a minimum safe distance, tries two
// alternate viewing angles before giving up, and falls back to a guaranteed-
// clear overhead framing rather than ever showing a wall at point-blank
// range. Everything else (chest targeting, pitch clamp, fitTwo, snapTo) is
// unchanged from v2 — this is a targeted occlusion-handling patch.

import { Axis, Ray, TargetCamera, Vector3 } from '@babylonjs/core';
import type { Scene, AbstractMesh } from '@babylonjs/core';
import { enforceStandoff } from './CameraStandoff';   // M69: last-guard standoff
import { reportDiag } from './diag';
import { INTRO, introLetterbox, introPose, orbitBlend, smoothstep, type IntroKind } from '../scene/broadcastShots';   // vis-foundation-2 A9.12
import { introCloseUp } from '../scene/presentationCams';   // lane/variety-presentation: the intro's close-up (knob pres.introCloseUp)
import { motionPolicy } from '../../a11y/reducedMotion';
import { feel } from '../../feel-panel/feel';
import { felHeroCamDecay, felHeroCamOn, felHeroCamProfile } from '../scene/felHeroCam';   // FEL Look slice 9 (look.felHeroCam, 0 = today)
import type { HighFrame } from './HighSidelineCam';
import { highCamParams, highGuard, HIGH_GUARD_SEC, highFits, highPose, highSideSpan, HIGH_CAM_EDGE, HIGH_CAM_PUSH_MPS, highStep, highWant, HIGH_CAM_CATCHUP, highPunchShare, KICKOFF_CAM_CLEAN, HIGH_CAM_PULL_MIN, HIGH_CAM_CLEAR_M, THREEVTHREE_CAM, HIGH_CAM_ROOM_ON, HIGH_CAM_LEAD_SEC, highEyeBox, leadPoints, teamCourt, teamFrame, type CourtFrame, type HighState, type P2, type P3 } from './HighSidelineCam';   // lane/hoops-cam: the 1v1 high sideline view

export type CamMode = 'follow' | 'fixed';

export interface FollowConfig {
  distance: number;
  height: number;
  minHeight: number;
  pitchFloorDeg: number;
  pitchCapDeg: number;
  targetHeight: number;
  lag: number;
  lookAhead: number;
  fitTwo?: boolean;
  /** lateral camera offset, world units — positive = camera sits to the
   *  player's right, framing them on the left third (classic third-person
   *  over-the-shoulder). 0/undefined = centered (every existing preset). */
  shoulderOffset?: number;
  /** LOCOMOTION Phase 4: how much the FOV widens at top speed, in radians.
   *  A camera whose FOV never moves reads as a diorama however good the animation is —
   *  speed is communicated by the frame opening up, not by the legs moving faster.
   *  Undefined = static FOV, which is every preset's behaviour before this. */
  fovGain?: number;
  /** Speed (m/s) at which fovGain is fully applied. */
  fovAtSpeed?: number;
}

/** The air cam's full offset (setAir(1)): metres further back, up, and round to the side for a three-quarter view. */
export const AIR_CAM = { back: 2.2, up: 1.3, side: 2.4 };
/** How fast the air cam's side swings over when a mode asks for the other side (per second; see setAir). */
export const AIR_SIDE_EASE = 3;

/**
 * The Hundred's gameplay camera, as a fraction farther than the shoulder (4.0 m) and crowd (6.4 m)
 * distances it shipped with. Owner 2026-10-01: zoom out a little, about 15–20% (1.18). Owner 2026-10-08, after playing that:
 * "camera is still wonky and needs to zoom out a little" — CAM-FIXES 2026-10-13: 1.18 -> 1.34 (shoulder 4.72 -> 5.36 m, crowd
 * 7.55 -> 8.58 m), with the crowd shot now continuous (HundredCamera) and pulled back further on a narrow screen. One constant, both shots.
 */
export const HUNDRED_CAM_PULL = 1.34;

export const FOLLOW_PRESETS: Record<string, FollowConfig> = {
  // SCORECARD VISUALS (2026-09-15): golf played on 'court', which is a fitTwo preset — with the PIN as the second subject
  // (up to 90 m away) the separation pull-back put the camera 12.5 m off a 1.8 m golfer, and the frame review could
  // barely find the player. A links shot is framed on the PLAYER, down the line: one subject, close, no pull-back.
  links:  { distance: 5.4, height: 2.0, minHeight: 1.4, pitchFloorDeg: 6,  pitchCapDeg: 18, targetHeight: 1.2,  lag: 0.10, lookAhead: 2.0 },
  court:  { distance: 8.0, height: 2.6, minHeight: 1.5, pitchFloorDeg: 6,  pitchCapDeg: 16, targetHeight: 1.35, lag: 0.10, lookAhead: 1.0, fitTwo: true, fovGain: 0.10, fovAtSpeed: 6.4 },
  runner: { distance: 7.5, height: 3.2, minHeight: 2.0, pitchFloorDeg: 10, pitchCapDeg: 22, targetHeight: 1.2,  lag: 0.08, lookAhead: 3.0 },
  board:  { distance: 6.5, height: 2.4, minHeight: 1.6, pitchFloorDeg: 10, pitchCapDeg: 24, targetHeight: 1.1,  lag: 0.12, lookAhead: 4.0 },
  // fight distance pulled in (5.2 → 4.2): the dojo's walled room is narrower
  // than a 5.2-unit pullback can safely clear from every player position.
  // VS fighter — a THREE-QUARTER view, not an over-the-back one.
  //
  // fitTwo puts the camera on the line BETWEEN the two fighters, which for a
  // chase cam is right and for a fighting game is exactly wrong: the near
  // fighter stands directly in front of the far one and hides them. The
  // baseline capture of Karate VS shows the red opponent almost entirely
  // occluded by the blue player.
  //
  // Soul Calibur and Naruto Storm — both named benchmarks — hold an off-axis
  // three-quarter view so both fighters AND the space between them stay
  // readable, because that space is the whole game. shoulderOffset swings the
  // camera off the axis while aim() keeps it pointed at the midpoint.
  fight:  { distance: 4.2, height: 1.9, minHeight: 1.4, pitchFloorDeg: 4,  pitchCapDeg: 12, targetHeight: 1.15, lag: 0.15, lookAhead: 0.3, fitTwo: true, shoulderOffset: 3.0 },
  // 1v1 isolation — tight and low, broadcast iso-cam framing on the
  // ball-handler vs the defender/hoop
  // NET SPORTS (2026-09-13). Tennis and volleyball ran on 'hoops' — a 6.2 m ISOLATION camera authored for
  // 1v1 basketball, where two bodies stand within arm's reach of each other. It was survivable while the net
  // player could not move; now that CourtFootwork lets them cover the full 14 m width, a lateral sprint
  // outran the frame and FrameGuard was auto-recentering mid-rally ("hero off-screen, off LEFT", measured
  // on a Joy-Con run). Further back and higher so both baselines read, and a shorter lag because the thing
  // being followed now accelerates sideways at 21 m/s².
  net:    { distance: 11.5, height: 4.6, minHeight: 3.0, pitchFloorDeg: 10, pitchCapDeg: 24, targetHeight: 1.3, lag: 0.08, lookAhead: 0.8, fitTwo: true, fovGain: 0.08, fovAtSpeed: 7.0 },
  hoops:  { distance: 6.2, height: 2.4, minHeight: 1.6, pitchFloorDeg: 6,  pitchCapDeg: 18, targetHeight: 1.3,  lag: 0.11, lookAhead: 1.2, fitTwo: true, fovGain: 0.10, fovAtSpeed: 6.4 },
  // 3v3 — wide enough that all six bodies stay legible, but NOT the old
  // full-court height. This was distance 11 / height 5.2, written for "full-court
  // flow"; 3v3 is a HALF-COURT game (clampToHalfCourt, one basket), so fitTwo
  // frames the ball-handler against a rim only a few metres away and pulls the
  // camera in to ~2.8 behind — while still holding 5.2 of height. That is a ~62
  // degree pitch, double this preset's own 30 degree cap, and it put the hero
  // below the bottom of frame: two [FEL-FRAME] hero-off-screen lines, reproducibly,
  // at every spawn. Lower and slightly closer keeps six bodies readable at an
  // angle the cap can actually honour.
  team:   { distance: 9.5,  height: 3.4, minHeight: 2.2, pitchFloorDeg: 12, pitchCapDeg: 28, targetHeight: 1.3,  lag: 0.09, lookAhead: 2.5, fitTwo: true },
  // third-person over-the-shoulder — close, low, offset to the right
  // shoulder, follows facing (fitTwo off — see file header)
  // lag 0.16 -> 0.3: this is the one preset that follows FACING rather than
  // velocity, and facing can swing 180 degrees in a moment. At 0.16 the camera
  // needed roughly a quarter-second to come round, and at a 3.1m radius with a
  // 9-degree pitch cap that is long enough to leave the fighter outside a
  // narrow frame -- which is what Karate Endless's intermittent [FEL-FRAME]
  // lines were. Third-person action cameras are near-rigid in yaw for this
  // exact reason; the softness belongs in position, not heading.
  overShoulder: { distance: 3.1, height: 1.65, minHeight: 1.2, pitchFloorDeg: 1, pitchCapDeg: 9, targetHeight: 1.45, lag: 0.3, lookAhead: 2.2, shoulderOffset: 0.55 },
  // the horde brawler when SURROUNDED (karate endless H8): pull back and up so
  // the crowd around you is the shot, then drop back over the shoulder
  crowd: { distance: 5.6, height: 3.0, minHeight: 2.0, pitchFloorDeg: 12, pitchCapDeg: 26, targetHeight: 1.2, lag: 0.16, lookAhead: 0.6 },
  // COMBAT-AI (2026-09-30): karate-only shoulder/crowd presets — pulled back so
  // attackers stay in frame without touching the shared overShoulder/crowd used
  // by Dance and other modes. fight-balance-tests: the 7.5 m disc plus this
  // pullback still clears the shrine mat's 12 m half-extent.
  // THE HUNDRED (owner 2026-10-01): one zoom-out on both shots. 1.18 is 18% farther
  // than the 4.0 m shoulder and 6.4 m crowd distances those presets were signed off at.
  fightShoulder: { distance: 4.0 * HUNDRED_CAM_PULL, height: 1.75, minHeight: 1.25, pitchFloorDeg: 2, pitchCapDeg: 11, targetHeight: 1.4, lag: 0.28, lookAhead: 2.4, shoulderOffset: 0.65 },
  fightCrowd: { distance: 6.4 * HUNDRED_CAM_PULL, height: 3.2, minHeight: 2.1, pitchFloorDeg: 12, pitchCapDeg: 26, targetHeight: 1.2, lag: 0.16, lookAhead: 0.7 },
  // DUNK CONTEST cinematic — NOT the live-play camera: lower, closer,
  // slower lag so the flight glides like a highlight reel; tighter pitch
  // cap keeps the rim in frame at apex without a hard tilt.
  contest: { distance: 5.6, height: 1.7, minHeight: 1.1, pitchFloorDeg: 4, pitchCapDeg: 12, targetHeight: 1.5, lag: 0.06, lookAhead: 0.6, fitTwo: true },
  // DUEL — side-on weapon-duel framing: wider lateral read than 'fight',
  // slightly raised so the 8-way disc spacing reads at a glance.
  duel: { distance: 5.4, height: 2.2, minHeight: 1.5, pitchFloorDeg: 8, pitchCapDeg: 16, targetHeight: 1.2, lag: 0.13, lookAhead: 0.5, fitTwo: true },
  // SNOW DESCENT — wider and higher than 'board', opens up for big airs;
  // longer lookAhead reads the fall line.
  // FLYER — Aero Aces as a kart-racer plane (2026-09-15): a close, low chase that sits a little above the toy plane so the
  // pilot in the open cockpit and the course ahead share the frame; enough look-ahead to read the next turn at 30 m/s.
  flyer: { distance: 13.5, height: 4.6, minHeight: 2.6, pitchFloorDeg: 6, pitchCapDeg: 24, targetHeight: 1.6, lag: 0.09, lookAhead: 9.0 },
  descent: { distance: 9.0, height: 3.6, minHeight: 2.2, pitchFloorDeg: 12, pitchCapDeg: 26, targetHeight: 1.2, lag: 0.08, lookAhead: 4.5 },
  // SURF — wave-following: low and close behind the rider so the face fills
  // frame; barrel treatment = tightest (set via pulse when in the tube).
  // ARENA-10PHASE P3 (2026-09-07): the wave is a 2.6 m ribbon now and the camera sits over the swell BACK behind the rider,
  // so it needs to clear the crest — was 5.2 / 1.5 (unused: the mode ran on 'board'); the mode rides this preset now.
  surf: { distance: 6.8, height: 3.1, minHeight: 2.0, pitchFloorDeg: 8, pitchCapDeg: 22, targetHeight: 1.0, lag: 0.12, lookAhead: 3.0 },
  // PRE-SNAP — high, wide, centered on the line of scrimmage: formations
  // and the coverage shell must be readable at a glance (the clarity beat).
  presnap: { distance: 10.5, height: 6.0, minHeight: 4.0, pitchFloorDeg: 22, pitchCapDeg: 34, targetHeight: 0.6, lag: 0.12, lookAhead: 0.4, fitTwo: true },
  // FOOTBALL LIVE — broadcast: behind the carrier, opens with field depth.
  gridiron: { distance: 8.4, height: 3.4, minHeight: 2.2, pitchFloorDeg: 10, pitchCapDeg: 22, targetHeight: 1.3, lag: 0.09, lookAhead: 3.2 },
  // ONSLAUGHT — horde readability: high and wide so surrounding enemies
  // stay in frame during crowd-control moments.
  onslaught: { distance: 9.5, height: 4.6, minHeight: 2.8, pitchFloorDeg: 18, pitchCapDeg: 30, targetHeight: 1.1, lag: 0.1, lookAhead: 1.6, fitTwo: true },
  // SOCCER BROADCAST — elevated sideline read; wide enough for off-ball
  // runs to register, tracks the ball with a long lookahead.
  soccer: { distance: 13.0, height: 6.4, minHeight: 4.0, pitchFloorDeg: 18, pitchCapDeg: 30, targetHeight: 0.8, lag: 0.08, lookAhead: 3.4, fitTwo: true },
  // BASEBALL DUEL — the pitcher/batter at-bat: behind the plate, reads the
  // pitch flight and the PCI.
  baseballDuel: { distance: 6.8, height: 2.0, minHeight: 1.4, pitchFloorDeg: 4, pitchCapDeg: 14, targetHeight: 1.0, lag: 0.1, lookAhead: 0.8, fitTwo: true },
  // BASEBALL FIELD — high + wide for a batted ball in play.
  baseballField: { distance: 14.0, height: 8.0, minHeight: 5.0, pitchFloorDeg: 24, pitchCapDeg: 38, targetHeight: 0.4, lag: 0.1, lookAhead: 2.0, fitTwo: true },
  // GOLF TEE — behind the golfer down the line: the hole must read.
  golfTee: { distance: 6.5, height: 2.4, minHeight: 1.6, pitchFloorDeg: 8, pitchCapDeg: 18, targetHeight: 1.2, lag: 0.1, lookAhead: 5.0, fitTwo: true },
  // GOLF GREEN — tight overhead-ish read for the putt.
  golfGreen: { distance: 4.2, height: 2.8, minHeight: 1.8, pitchFloorDeg: 20, pitchCapDeg: 32, targetHeight: 0.2, lag: 0.14, lookAhead: 0.4, fitTwo: true },
};

export const FIXED_PRESETS: Record<string, { offset: Vector3; targetHeight: number }> = {
  swing: { offset: new Vector3(0.9, 2.1, -4.2), targetHeight: 1.2 },
  flight: { offset: new Vector3(0, 1.6, -3.0), targetHeight: 0.6 },
  /** penalty's keeper round: high behind the SPOT, the keeper (you) facing the camera at the goal so the dive is in frame.
   *  Behind the goal the shot sat inside the stand, then on the baked goal's net, then above the stand with the keeper hidden
   *  under the baked goal box (measured 2026-09-06). */
  keeper: { offset: new Vector3(0, 3.4, -7.5), targetHeight: 1.0 },
};

/** Camera may never end up closer to the subject than this, in ANY venue —
 *  below this range a wall/prop fills the frame illegibly. */
// R-stick look (Dunk play tip 2026-09-07): orbit rate, cap, the target's pitch nudge, the return spring.
// DUNK-LOOK-F04 (2026-09-07): the shipped feel (2.2 rad/s integrated from zero, spring 4/s, plus the contest preset's
// own follow lag — 0.06/frame × the 0.8 settle bias ≈ 0.35 s time constant) was measurable by a probe holding 0.83
// deflection for 700 ms (+48°) and INVISIBLE to a human thumb on the overlay: a 20–30 px flick over ~0.4 s at half
// deflection integrated ~12° of orbit that the lag then ate and the spring undid before the eye landed on it (live
// /try grade: F04 FAIL). 5c51846 raised the rates (4.8 / return 1.6) — a flick then peaked +50° but the camera was
// still crawling back +6° two seconds after the release. This is the finished feel, no axis flipped: a deflection is
// worth an orbit AT ONCE (LOOK_YAW_SNAP × x, slewed in at LOOK_SNAP_RATE) and only then keeps turning at LOOK_YAW_RATE;
// a released stick HOLDS its orbit for LOOK_HOLD so the eye lands on it, then a decisive return spring; and while the
// look is live the follow lag runs at its catch-up bias (followLag) so the camera answers the stick, not the lag. A
// full pad push still caps at LOOK_YAW_MAX and every release springs back to the mode's own composition.
const LOOK_DEADZONE = 0.12, LOOK_YAW_RATE = 3.6, LOOK_YAW_MAX = Math.PI * 0.7, LOOK_PITCH_RATE = 2.4, LOOK_PITCH_MAX = 1.0, LOOK_RETURN = 3;
const LOOK_YAW_SNAP = 0.6, LOOK_PITCH_SNAP = 0.45, LOOK_SNAP_RATE = 14, LOOK_HOLD = 0.25;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
/** Rotate a ground-plane direction about +Y (x' = x·cos − z·sin, z' = x·sin + z·cos). The follow `back` vector is
 *  rotated by −lookYaw: measured on the dunk runway (2026-09-07), that is the sign that raises camera.rotation.y —
 *  the view yaws RIGHT on a right push, the camera swinging round the subject's left. */
function rotateY(v: Vector3, rad: number): Vector3 {
  const c = Math.cos(rad), s = Math.sin(rad);
  return new Vector3(v.x * c - v.z * s, 0, v.x * s + v.z * c);
}

/** Share of lookAhead a vertical velocity component may claim (see aim()). */
const VERTICAL_LEAD_SHARE = 0.25;

/** GAMEPLAY-CLEAN P2 #10 (2026-11-03): THE LOOK-AHEAD EASES. aim() rebuilt the lead from the velocity's DIRECTION every frame, at full
 *  length from 0.1 m/s up — so a rider stopping, an ollie (the flat part of a near-vertical velocity), a bail or a turnaround swung the
 *  look-target across up to two lead lengths in ONE frame. The rig read those as view cuts nobody asked for (skateboard 17–20° in a
 *  frame, freerun 19°, dunk duel 31°: scratchpad camCutEx). The lead now eases toward its target over CAM_LEAD_EASE_SEC (feel knob
 *  `camera.leadEaseSec`) and grows with the ground speed up to CAM_LEAD_FULL_MPS (`camera.leadFullMps`); a cut (snapTo) still lands
 *  at once. TUNED (new) — steady running above 1 m/s keeps the same lead as before; what changes is how fast it may swing. */
export const CAM_LEAD_EASE_SEC = 0.2;
/** lane/venice-arrival (owner 2026-12-01: Venice "loses the player on arrival"): the follow takes its bearing from the subject's GROUND
 *  speed. It took it from the full speed and flattened it afterwards, so a jump on the spot (all its speed in y) gave a bearing of zero:
 *  the camera's seat went straight above the player, the follow eased the eye in, and the pitch cap pulled it down to the chest
 *  (improve-audit's phone runs, 2 of 2 Venice arrivals: the eye 0.03 m and 0.69 m from the chest mid-jump). 1 = ground speed (the fix,
 *  ON: a ground speed over FOLLOW_VEL_MIN takes exactly the bearing it took before); 0 = the full speed, as before. */
export const CAM_FLAT_FOLLOW_BEARING = 1;
/** lane/travel: the open worlds' share for `keepInView`. [TUNE] */
export const OPEN_WORLD_IN_VIEW = 0.55;
export const CAM_LEAD_FULL_MPS = 1.0;
/** (new, lane/move-feel 2026-11-12) 0 = the game before 2026-11-17: 1v1 and 3v3 keep the RAW look-ahead (ModeHarness leaves `leadEase` off for the hoops
 *  lanes' modes), so a hoops start, stop, cut or reversal swings the look-target in one frame — the 'turn whip' of the play camera. 1 = the
 *  eased look-ahead every other follow mode has had since gameplay-clean P2 #10 (its own two knobs, `camera.leadEaseSec` and
 *  `camera.leadFullMps`). Read live (knob `hoops.camLeadEase`) on the modes ModeHarness names (`leadEaseHoopsKnob`). */
export const HOOPS_CAM_LEAD_EASE = 1;   // TUNED 0 → 1 (owner 2026-11-17: "turn all six on now"; 0 restores the raw lead)
/** How much of the frustum half-height an objective may pull the target by. */
const OBJECTIVE_BIAS_SHARE = 0.6;

const MIN_SAFE_DISTANCE = 1.8;
/**
 * Distance below which a shot is not worth taking, even though it is "safe".
 *
 * MIN_SAFE_DISTANCE is the absolute floor -- the camera is never nearer than
 * this. But safe and legible are different numbers: at 1.9m from a subject the
 * near plane and the subject's own body between them leave nothing framed, and
 * a narrow (portrait) FOV loses them entirely. Karate Endless produced this
 * every time the player backed into an arena CORNER: the probe hit the wall
 * behind them, pulled in to ~1.94m, cleared the safety floor, and framed a
 * hero the guard reported as behind the camera. The elevated fallback below is
 * the better shot in that situation and was only being reached when the
 * absolute floor failed.
 */
const FRAMING_MIN_DISTANCE = 2.6;
/**
 * Speed below which the follow direction is HELD rather than re-derived from
 * velocity (m/s).
 *
 * This was `lengthSquared() > 0.01` -- a speed of 0.1 m/s, which is standing
 * still. A settled character still jitters above that, so the direction flipped
 * frame to frame, and each flip teleports the desired camera position to the
 * opposite side of the subject (two full follow distances, ~13m on the board
 * preset). The camera then lerps across the gap and passes straight THROUGH the
 * character, who lands inside the near plane on the way past. That is what the
 * mobile skate playtest kept catching: rider parked at his spawn, camera 0.7-1.3m
 * away, sometimes in front and sometimes behind, projected depth outside [0,1].
 * Below this threshold the else-branch keeps the camera where it already is,
 * which is the stable answer for a subject that is not going anywhere.
 *
 * CONTRACT FOR FACING-FOLLOWERS: the 'overShoulder' preset follows FACING, and
 * its callers pass a facing direction through this same `velocity` argument
 * (KarateEndlessMode passes facingVec(), a sin/cos UNIT vector). Length 1.0
 * clears this floor by design. A caller that scales its facing vector below
 * this would silently stop being followed -- pass it normalised.
 */
/** POLISH: the follow's orbit rate cap (rad/s) — ~0.29 m/frame at 8 m, a pan; the fitTwo bearing flip under the rim was 0.9 m/frame. */
export const MAX_BEARING_RATE = 2.2;
/**
 * CAM-2 (2026-10-21): the possession FLIP — an orbit round the subject on the ground plane, not a cut. Owner, Oct 20: "2k high is more
 * my feel"; PM call: the flip is a short orbit. FLIP_SEC is UNMEASURED-TUNE (the 2K flip has not been frame-counted) — ESTIMATE [TUNE] —
 * see CAM-2K-HIGH-SPEC. It is the shortest orbit that turns a full 180° without passing MAX_BEARING_RATE in any frame: π / 2.2 ≈ 1.43 s
 * at full rate, plus FLIP_EASE_SEC for the ease in and the ease out (peak rate π / (1.6 − 0.15) ≈ 2.17 rad/s).
 */
export const FLIP_SEC = 1.6;
/** CAM-2: the flip's ease in and ease out (s) — ESTIMATE [TUNE] — see CAM-2K-HIGH-SPEC. */
export const FLIP_EASE_SEC = 0.15;
/**
 * Off-by-default switches (feel knobs, lib/feel-panel/knobs.ts), rebuilt 2026-11-20: the modes ask for the CAM-2 flip and the
 * CAM-4 air hold only when these read on. 0 (the default) keeps the camera exactly as on main: a role change cuts / chases,
 * and a dunk's flight is followed as before.
 */
export const CAM_FLIP_ON = 1;
export const CAM_DUNK_HOLD_ON = 1;
export function camFlipOn(): boolean { return feel('hoops.camFlipOn', CAM_FLIP_ON) >= 0.5; }
export function camDunkHoldOn(): boolean { return feel('hoops.camDunkHoldOn', CAM_DUNK_HOLD_ON) >= 0.5; }
/** A trapezoid orbit: share of the swing done at u (0..1) with an ease of r (share of the time) at each end. */
function flipShare(u: number, r: number): number {
  const k = clamp(u, 0, 1), e = clamp(r, 1e-3, 0.5), v = 1 / (1 - e);
  if (k < e) return (v * k * k) / (2 * e);
  if (k > 1 - e) return 1 - (v * (1 - k) * (1 - k)) / (2 * e);
  return v * (k - e / 2);
}
const FOLLOW_VEL_MIN = 0.8;
/** Clearance kept between the camera and whatever occludes it. */
const OCCLUSION_MARGIN = 0.6;
/** Meshes that form the venue shell. These block the camera even when they
 *  carry no collision flag (VenueKit builds them without one — the E26 bug).
 *  Deliberately excludes characters, balls, props and the M61 backdrop. */
const VENUE_SHELL = /^(venue_ground|venue_box|wall_|park_floor|piste|water|shore|mc_ring|mc_pit)/i;
/** lane/hoops-cam: what never blocks the high view's eye (the sky and the floor it looks across, bodies' gear, the ball, birds, rings). */
// Whole words only for the short ones: `rim` matched every glTF `…_primitive…` mesh (the palms), so neither guard saw a palm (rig, 2026-11-21).
const HIGH_NEVER_BLOCKS = /sky|dome|backdrop|horizon|ground|floor|court(?!side)|water|ocean|\bsea\b|fog|gull|bird|shadow|decal|glow|cloud|(?:^|[^a-z])(?:ball|ring|rim|net|lines?|paint)(?:[^a-z]|$)/i;
/** lane/hoops-cam: a prop's box the high view's eye stays out of — props only (a box no wider than this, m), with this much room (m). */
const HIGH_PROP_BOX_M = 25, HIGH_BOX_ROOM_M = 0.3, HIGH_BOX_GATHER_M = 2;
/** lane/hoops-cam: a hero who moves further than this in one frame was put there (a reset), not run there: the high view treats it as one. */
const HIGH_TELEPORT_M = 2;
/** lane/hoops-cam: the high view's clear-view ray runs every this many frames (its answer is kept in between). */
const HIGH_CLEAR_EVERY = 6;
/** How far inside the venue bounds the camera must stay. */
const BOUNDS_MARGIN = 1.2;

export interface CamBounds {
  minX: number; maxX: number; minZ: number; maxZ: number; minY: number;
  /**
   * The ground under (x, z), for a venue with relief (the mountain kart loops): the camera stays a body's height over
   * it, so a chase camera behind a kart on a switchback never drops under the leg of road above it.
   */
  groundAt?: (x: number, z: number) => number;
}

export class CameraDirector {
  public mode: CamMode = 'follow';
  private cfg: FollowConfig;
  private fixedPos: Vector3 | null = null;
  private fixedTargetHeight = 1.2;
  public suspended = false;
  private bounds: CamBounds | null = null;
  private boundsExplicit = false;
  private boundsTried = false;
  // ── Phase 8: reaction beats ──
  private beatT = 0; private beatDur = 0; private beatStrength = 0;

  /** Reaction beat: a quick ease-out push-in on the subject (dunk flush,
   *  posterize, big judge total). strength 0..1, duration seconds. */
  pulse(strength: number, durationSec = 0.45): void {
    this.beatT = durationSec;
    this.beatDur = durationSec;
    this.beatStrength = Math.max(0, Math.min(1, strength));
    this.heroContact();
  }

  // ── FEL Look slice 9 (look.felHeroCam): presentation-only takeoff FOV punch and contact micro shake. Inert while the knob is 0. ──
  private heroPunchAt = -1; private heroShakeAt = -1; private heroFovApplied = 0; private heroShakeOff = new Vector3(0, 0, 0);
  private heroOn(): boolean { return felHeroCamOn((this.scene.metadata as { felModeId?: string } | null)?.felModeId); }
  private heroNow(): number { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }
  private heroContact(): void {
    if (!this.heroOn() || felHeroCamProfile(!motionPolicy().shake).shakeMs <= 0) return;
    this.heroShakeAt = this.heroNow();
  }
  private heroTakeoff(): void {
    if (!this.heroOn() || felHeroCamProfile(!motionPolicy().shake).fovPunchMs <= 0) return;
    this.heroPunchAt = this.heroNow();
  }
  /** Adds the damped punch and shake on top of the frame's finished pose; both undo themselves (FOV by delta, shake at the next frame's start). */
  private applyHeroCam(): void {
    const reduced = !motionPolicy().shake, prof = felHeroCamProfile(reduced), now = this.heroNow();
    const punch = this.heroPunchAt >= 0 ? prof.fovPunchDeg * (Math.PI / 180) * felHeroCamDecay(now - this.heroPunchAt, prof.fovPunchMs) : 0;
    this.camera.fov += punch - this.heroFovApplied;
    this.heroFovApplied = punch;
    const k = this.heroShakeAt >= 0 ? felHeroCamDecay(now - this.heroShakeAt, prof.shakeMs) : 0;
    if (k > 0) {
      const a = prof.shakeAmplitude * k, t = now * 0.09;
      this.heroShakeOff.set(Math.sin(t * 7.1) * a, Math.cos(t * 5.3) * a, Math.sin(t * 3.7) * a);
      this.camera.position.addInPlace(this.heroShakeOff);
    }
  }

  // ── AIR CAM (TRICK POSE, 2026-09-15: "the animations need to be recognizable on sight") ──
  // A board trick happens UNDER the rider: from the ride camera's low, straight-behind seat the body hides the deck, so a
  // kickflip, a shuv and a melon all photographed as the same back view. THPS pulls the camera up, back and round to a
  // three-quarter view the moment the wheels leave the ground. `setAir(1)` asks for that framing, `setAir(0)` releases it;
  // the director eases both ways so a small kerb hop never whips the view.
  private airWant = 0; private airK = 0;
  /** IMPROVE (2026-10-06, skate item 20): which side the three-quarter swing goes — +1 the camera's right (every caller
   *  before this), −1 its left. Skate's wall ride asks for the wall's OPEN side: on the street wall the right-hand swing
   *  could put the camera on the wall side, looking through it. Eased, so a change of side swings round, never cuts. */
  private airSideWant = 1; private airSide = 1;
  setAir(k01: number, side = 1): void { if (k01 > 0 && this.airWant <= 0) this.heroTakeoff(); this.airWant = Math.max(0, Math.min(1, k01)); this.airSideWant = side < 0 ? -1 : 1; }
  get air01(): number { return this.airK; }

  /** Current beat scale on the follow distance (1 = no beat). */
  get beatScale(): number {
    if (this.beatT <= 0 || this.beatDur <= 0) return 1;
    const k = this.beatT / this.beatDur;                 // 1→0 over the beat
    return 1 - 0.32 * this.beatStrength * k * k;         // ease-out push-in
  }

  // ── R-stick LOOK (Dunk play tip 2026-09-07) ──
  // The pad has always emitted the R stick and TouchOverlay draws a LOOK stick on every mode, but no mode ever read it
  // and the director had no orbit. `look()` turns the stick into an orbit offset around the subject (yaw, radians) and
  // a pitch nudge on the look target (metres); both ease back to zero when the stick centres, so a released look
  // returns to the mode's own composition. Modes that never call it are untouched (offsets stay 0).
  private lookYaw = 0; private lookPitch = 0;
  private lookHold = 0;                           // seconds a released stick's orbit is still held before the spring
  /** One axis of the look: a deflection snaps toward its own orbit (`snap × v`) and, once there, keeps turning at
   *  `rate`; below the deadzone the offset holds for LOOK_HOLD, then eases back to 0. `sign` = +1 yaw (x right →
   *  orbit right), −1 pitch (y down → target down). */
  private lookAxis(cur: number, v: number, sign: number, snap: number, rate: number, max: number, step: number): number {
    if (Math.abs(v) > LOOK_DEADZONE) {
      const floor = sign * v * snap;
      const snapped = cur + (floor - cur) * Math.min(1, LOOK_SNAP_RATE * step);   // toward the deflection's own orbit (an asymptote — never past it)
      const turned = clamp(cur + sign * v * rate * step, -max, max);            // keep turning at the rate
      return floor > 0 ? Math.max(snapped, turned) : Math.min(snapped, turned); // whichever is further along the push
    }
    if (this.lookHold > 0) return cur;
    return cur - cur * Math.min(1, LOOK_RETURN * step);
  }
  /** Feed the R stick each frame (x right, y down as the bus emits it). Zero input holds briefly, then decays the offsets. */
  look(x: number, y: number, dt: number): void {
    const step = Math.min(1, Math.max(0, dt));
    const held = Math.abs(x) > LOOK_DEADZONE || Math.abs(y) > LOOK_DEADZONE;
    this.lookHold = held ? LOOK_HOLD : Math.max(0, this.lookHold - step);
    this.lookYaw = this.lookAxis(this.lookYaw, x, 1, LOOK_YAW_SNAP, LOOK_YAW_RATE, LOOK_YAW_MAX, step);
    this.lookPitch = this.lookAxis(this.lookPitch, y, -1, LOOK_PITCH_SNAP, LOOK_PITCH_RATE, LOOK_PITCH_MAX, step);
  }
  /** The current look orbit (radians) — 0 when the stick is centred and settled. */
  get lookYawRad(): number { return this.lookYaw; }
  /** True while the stick is held or its orbit is still settling — the follow lag runs at catch-up so the eye sees it. */
  private get lookLive(): boolean { return this.rearView || this.lookHold > 0 || Math.abs(this.lookYaw) > 0.02 || Math.abs(this.lookPitch) > 0.02; }
  /** LOOK BACK (racing pass, 2026-09-23): held L3 turns the follow camera round to face back down the course — Mario
   *  Kart's look-behind, the Free Run brief's "L3 rear view". A flag, not an orbit: it is on for exactly as long as the
   *  button is held, it overrides the R-stick look while it is, and letting go returns to whatever the look was. */
  public rearView = false;
  private rearWas = false;
  /** Drop the look at once — a mode's hard cut (the dunk's takeoff → rimCamCut) must not inherit a half-decayed orbit. */
  resetLook(): void { this.lookYaw = 0; this.lookPitch = 0; this.lookHold = 0; }
  // ── MODE-STICK-FACE family (2026-09-07): a camera-relative stick whose basis LATCHES while the stick is held ──
  // A camera that follows the subject's FACING or VELOCITY (overShoulder, runner) swings behind a turn within a few
  // frames; re-deriving "right" from the live camera every frame then turns a held stick-right into a pirouette on the
  // spot (measured on Karate Endless with the live basis: 0.26 m of net travel per second of stick-right, the yaw
  // wrapping through ±180°). The basis is taken the frame the stick leaves the deadzone and kept until it centres, so a
  // push runs STRAIGHT in the direction that was screen-right at the push while the camera swings in behind. Cameras
  // anchored on an objective (the fight and hoops presets: fitTwo on the rival / rim) should keep the live basis —
  // there "right" orbiting the rival IS the wanted feel.
  // …BUT A LATCH THE PLAYER CANNOT REFRESH READS AS INVERTED CONTROLS (owner, 2026-09-19: "the movement controls on
  // karate endless are inverted"). Hold forward and orbit with the R stick: the basis stays frozen at the push while the
  // camera swings past it, so within about a second the hero is running AT the viewer on a forward push. Measured on the
  // live mode — travel-vs-camera went 0.94 → −0.41 while UP was held and the R stick turned the camera.
  // The fix keeps both properties: the latch still resists the camera swinging itself in behind a turn (that is what
  // stops a held stick-right becoming a pirouette), and `steering` re-takes the basis on the frames the PLAYER is
  // turning the camera, so what is on screen is always what the stick means.
  private latchF: Vector3 | null = null; private latchR: Vector3 | null = null;
  /** The L stick (x right, y down as the bus emits it) as a unit-scaled WORLD wish on the ground plane.
   *  `steering` = the player is moving the camera this frame (R stick out of its deadzone): re-take the basis. */
  stickWorldLatched(x: number, y: number, deadzone = 0.15, steering = false): Vector3 {
    if (Math.hypot(x, y) < deadzone) { this.latchF = null; this.latchR = null; return Vector3.Zero(); }
    if (steering || !this.latchF || !this.latchR) { this.latchF = this.forwardFlat(); this.latchR = this.rightFlat(); }
    return this.latchF.scale(-y).addInPlace(this.latchR.scale(x));
  }
  /** The camera's forward on the ground plane (unit; falls back to −Z when the camera looks straight down). */
  forwardFlat(): Vector3 {
    const d = this.camera.getDirection(Axis.Z); d.y = 0;
    return d.lengthSquared() < 1e-6 ? new Vector3(0, 0, -1) : d.normalize();
  }
  /** The camera's right on the ground plane (unit) — screen-right in world space. */
  rightFlat(): Vector3 {
    const d = this.camera.getDirection(Axis.X); d.y = 0;
    return d.lengthSquared() < 1e-6 ? new Vector3(-1, 0, 0) : d.normalize();
  }
  /** IMPROVE (2026-10-06, 1v1 #14): forwardFlat into `out` — the same vector, nothing built (a per-frame stick mapping read two new
   *  vectors a frame through forwardFlat / rightFlat). */
  forwardFlatToRef(out: Vector3): Vector3 {
    this.camera.getDirectionToRef(Axis.Z, out); out.y = 0;
    return out.lengthSquared() < 1e-6 ? out.set(0, 0, -1) : out.normalize();
  }
  /** IMPROVE (2026-10-06, 1v1 #14): rightFlat into `out`. */
  rightFlatToRef(out: Vector3): Vector3 {
    this.camera.getDirectionToRef(Axis.X, out); out.y = 0;
    return out.lengthSquared() < 1e-6 ? out.set(-1, 0, 0) : out.normalize();
  }

  constructor(
    private scene: Scene,
    private camera: TargetCamera,
    preset: keyof typeof FOLLOW_PRESETS = 'court',
  ) {
    this.cfg = FOLLOW_PRESETS[preset] ?? FOLLOW_PRESETS.court;
  }

  /**
   * BROADCAST CUT (HIT-CAM). 0 = the mode's own preset, 1 = a broadcast framing: higher,
   * further back, looking further downfield so the player reads the gap before contact.
   *
   * The decision of WHEN to cut is not this class's business — lib/feel/football-cam.ts
   * owns that (converge count -> fire -> hold -> cooldown) and is unit-tested on its own.
   * This is only the framing half, so any mode with a "something big is about to happen"
   * signal can drive it without re-deriving a camera.
   */
  public broadcast = 0;
  /** GAMEPLAY-CLEAN P2 #10: ease the look-ahead (ModeHarness turns it off for the modes their own lanes hold). */
  public leadEase = true;
  /** lane/move-feel: where `leadEase` is off, the knob `hoops.camLeadEase` may turn it on (ModeHarness sets this for 1v1 / 3v3). */
  public leadEaseHoopsKnob = false;
  /** lane/travel: the open worlds only (0 = off, every other mode). While the camera is still swinging round behind a turn, the look-ahead points
   *  sideways, and on an upright phone (22 degrees across) that put the player out of the picture for a second. The look-target may stand
   *  this share of the half-width aside of the player, no more; running with the camera behind you it changes nothing. */
  public keepInView = 0;
  private leadSm: Vector3 | null = null;
  private leadRear = false;

  /** The active preset, blended toward the broadcast framing by `broadcast`, with the mode's tuneFollow overlay on top. */
  private effCfg(): FollowConfig {
    const b = Math.max(0, Math.min(1, this.broadcast));
    const blended = b <= 0 ? this.cfg : {
      ...this.cfg,
      distance: this.cfg.distance + 4.0 * b,
      height: this.cfg.height + 6.0 * b,
      minHeight: this.cfg.minHeight + 4.0 * b,
      lookAhead: this.cfg.lookAhead + 6.0 * b,
      pitchCapDeg: this.cfg.pitchCapDeg + 10 * b,
    };
    return this.tune ? { ...blended, ...this.tune } : blended;
  }

  setPreset(preset: keyof typeof FOLLOW_PRESETS): void {
    this.cfg = FOLLOW_PRESETS[preset] ?? this.cfg;
    this.mode = 'follow';
    this.invalidateBounds();          // a preset change usually means a new venue
  }

  /**
   * PER-MODE FOLLOW TUNING (10-phase pass, 2026-10-02): an overlay on the active preset so a mode can own
   * its chase camera in its own config (racing/kartTune, racing/aeroTune) instead of editing a preset
   * shared with every other mode. Only the fields given are overlaid — the rest stay the preset's — and
   * it composes with the broadcast blend (the blend applies to the preset, the overlay on top). Pass
   * `null` to drop the overlay. Survives setPreset, so re-apply after a preset change if the new preset
   * should NOT carry it.
   */
  private tune: Partial<Pick<FollowConfig, 'distance' | 'height' | 'lag' | 'lookAhead' | 'pitchCapDeg' | 'pitchFloorDeg'>> | null = null;
  tuneFollow(t: Partial<Pick<FollowConfig, 'distance' | 'height' | 'lag' | 'lookAhead' | 'pitchCapDeg' | 'pitchFloorDeg'>> | null): void {   // CAM-FIXES: + the pitch window (Karate Endless's continuous crowd shot)
    this.tune = t ? { ...t } : null;
  }

  /** Explicit venue bounds — overrides auto-derivation. */
  setBounds(b: CamBounds | null): void {
    this.bounds = b;
    this.boundsExplicit = b !== null;
    this.boundsTried = true;
  }

  /**
   * CAM-FIXES (2026-10-13): WIDEN the camera's roaming box without replacing it. `mountVenue` hands the director an EXPLICIT box
   * (setBounds), and an explicit box ignores invalidateBounds() — so a mode that adds an invisible venue_box_* mesh to
   * make room for its camera (3-Point's corner racks) got nothing from it in the real mount: only the unit test, which never calls
   * setBounds, saw the box. This unions `b` into whatever box is in force (derived or explicit; the Y floor stays) and keeps
   * the result explicit, so the next invalidateBounds (a preset change) cannot throw it away.
   */
  extendBounds(b: Pick<CamBounds, 'minX' | 'maxX' | 'minZ' | 'maxZ'>): void {
    if (!this.boundsTried) this.deriveBounds();
    const cur = this.bounds;
    this.bounds = cur
      ? { ...cur, minX: Math.min(cur.minX, b.minX), maxX: Math.max(cur.maxX, b.maxX), minZ: Math.min(cur.minZ, b.minZ), maxZ: Math.max(cur.maxZ, b.maxZ) }
      : { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ, minY: 0 };
    this.boundsExplicit = true;
    this.boundsTried = true;
  }

  /** Force a re-derive on the next frame (call after swapping venues). */
  invalidateBounds(): void {
    if (this.boundsExplicit) return;
    this.bounds = null;
    this.boundsTried = false;
  }

  /** Derive bounds from the venue shell meshes present in the scene. */
  private deriveBounds(): void {
    this.boundsTried = true;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, minY = Infinity;
    let found = 0;
    for (const m of this.scene.meshes) {
      if (!m.name || !VENUE_SHELL.test(m.name)) continue;
      const info = m.getBoundingInfo?.();
      if (!info) continue;
      const bb = info.boundingBox;
      minX = Math.min(minX, bb.minimumWorld.x); maxX = Math.max(maxX, bb.maximumWorld.x);
      minZ = Math.min(minZ, bb.minimumWorld.z); maxZ = Math.max(maxZ, bb.maximumWorld.z);
      minY = Math.min(minY, bb.minimumWorld.y);
      found++;
    }
    if (found === 0 || !isFinite(minX)) { this.bounds = null; return; }
    this.bounds = { minX, maxX, minZ, maxZ, minY };
  }

  /** lane/improve-camera phase 8: the high view's clamp with the court's room — `box` across the ground (already shrunk by its margin),
   *  the venue's floor as clampToBounds keeps it. */
  private clampHigh(pos: Vector3, box: { minX: number; maxX: number; minZ: number; maxZ: number }): Vector3 {
    pos.x = Math.max(box.minX, Math.min(box.maxX, pos.x));
    pos.z = Math.max(box.minZ, Math.min(box.maxZ, pos.z));
    const b = this.bounds;
    if (b) { pos.y = Math.max(b.minY + 0.8, pos.y); if (b.groundAt) pos.y = Math.max(b.groundAt(pos.x, pos.z) + 1.6, pos.y); }
    return pos;
  }

  /** Keep the camera inside the venue and above its floor. */
  private clampToBounds(pos: Vector3): Vector3 {
    if (!this.boundsTried) this.deriveBounds();
    const b = this.bounds;
    if (!b) return pos;
    const m = BOUNDS_MARGIN;
    // only clamp when the venue is actually bigger than the margins (a tiny
    // or mis-derived box must never crush the camera onto the subject)
    if (b.maxX - b.minX > m * 3) pos.x = Math.max(b.minX + m, Math.min(b.maxX - m, pos.x));
    if (b.maxZ - b.minZ > m * 3) pos.z = Math.max(b.minZ + m, Math.min(b.maxZ - m, pos.z));
    pos.y = Math.max(b.minY + 0.8, pos.y);
    if (b.groundAt) pos.y = Math.max(b.groundAt(pos.x, pos.z) + 1.6, pos.y);
    return pos;
  }

  /** snap: place the camera AT the fixed spot now. The default eases
   *  (Lerp 0.1/frame), which is right for a framing change mid-play but wrong
   *  for a broadcast CUT — derby's return from the ball-flight follow cam
   *  spent ~2s easing home with the batter off-frame (its last FEL-FRAME
   *  warnings). snapTo() can't reproduce a fixed preset's offset — it
   *  computes its own behind-vector — so the cut has to happen here. */
  setFixed(position: Vector3, targetHeight = 1.2, snap = false): void {
    this.mode = 'fixed';
    this.fixedPos = position.clone();
    this.fixedTargetHeight = targetHeight;
    if (snap) this.camera.position.copyFrom(position);
  }

  /** SELECT-button debug toggle between follow and fixed framing (ModeHarness). lane/hoops-cam: where a mode has armed the high view
   *  (1v1, `hoops.oneVOneCam` 1), SELECT / C is the player's camera switch instead — the high view ↔ the follow camera, for this run. */
  toggle(): void {
    if (this.mode === 'follow' && this.highArmed()) { this.highUserOff = !this.highUserOff; return; }
    this.mode = this.mode === 'follow' ? 'fixed' : 'follow';
  }

  // ── HIGH SIDELINE (lane/hoops-cam, owner 2026-11-21: "When it's stationary like 2k high camera angle it's easier") ──
  // A mode arms it with the court it frames and a callback for the play; while it is on, the follow below never runs: the camera
  // trucks (never turns) after the play, critically damped (core/HighSidelineCam.ts). `on()` is the mode's knob (re-read every
  // frame); SELECT / C turns it off and on again for the run. Disarmed (null), or with the knob at 0, every line below is skipped
  // and the follow camera is the one that shipped.
  private high: { court: CourtFrame; on: () => boolean; frame: () => HighFrame } | null = null;
  private highUserOff = false;
  private highWas = false;
  private highS: HighState | null = null;
  private highClearCap: number | null = null;
  private highLast: { x: number; z: number } | null = null;
  private highClearAge = 0;
  /** phase 8: the view was armed for a team game (setTeamHighView): the clear-view guard reads the court's own dressing as the court. */
  private highTeam = false;
  /** phase 8: the fit's points last frame (the lead's velocity) and the reused list the lead points go in. */
  private highPrev: P3[] = [];
  private highLeadOut: P3[] = [];
  /** The lens the high view set last frame (phase 8: the fit may widen it); null until its first frame. */
  private highLens: number | null = null;
  /** lane/switch-on-2: how far the eye has gone up to look over the ball handler (0 with the ball, 1 guarding). */
  private highGuardS = 0;
  /** Arm (or with null, disarm) the high view. */
  setHighView(v: { court: CourtFrame; on: () => boolean; frame: () => HighFrame } | null): void {
    this.highTeam = false; this.highGuardS = 0;
    this.high = v; this.highS = null; this.highClearCap = null; this.highLast = null; this.highLens = null; this.highPrev = [];
  }
  /** lane/improve-camera (phase 8, 2026-11-22): arm the high view for 3v3 — the same view as 1v1's, framing every body (`bodies()` lists
   *  the hero first; `at` reads one's floor spot) and the rim, behind `hoops.threeVThreeCam` (ships 0: the follow camera exactly as it shipped, the owner's feel
   *  call). One call from the mode's load, before its first snapTo; SELECT / C switches to the follow and back for the run, as in 1v1. */
  setTeamHighView<B>(rim: P3, bodies: () => readonly B[], at: (b: B) => { x: number; z: number }): void {
    this.setHighView({ court: teamCourt(rim), on: () => feel('hoops.threeVThreeCam', THREEVTHREE_CAM) >= 0.5, frame: teamFrame(rim, bodies, at) });
    this.highTeam = true;
  }
  private highArmed(): boolean { return this.high !== null && this.high.on(); }
  /** The high view is the play camera right now. */
  get highActive(): boolean { return this.highArmed() && !this.highUserOff; }
  /** The largest pull (≤ `pull`) at which nothing solid stands between the look target and the eye: one ray from the target out to
   *  the eye, against every visible, solid, non-body mesh (the follow's probe sees only the venue shell; a palm's crown or a tree is
   *  not one). Bodies, the ball, the sky, the floor and birds never block. */
  private highClear(pose: { eye: P3; target: P3 }, pull: number): number {
    const t = new Vector3(pose.target.x, pose.target.y, pose.target.z);
    const d = new Vector3(pose.eye.x - t.x, pose.eye.y - t.y, pose.eye.z - t.z);
    const len = d.length();
    if (len < 0.5) return pull;
    const solid = (m: AbstractMesh): boolean => m.isEnabled() && m.isVisible && m.visibility > 0.25 && !m.skeleton && m.getTotalVertices() > 0
      && !HIGH_NEVER_BLOCKS.test(m.name);
    const round = (m: AbstractMesh): boolean => { const bb = m.getBoundingInfo().boundingBox, a = bb.minimumWorld, b = bb.maximumWorld;
      return t.x > a.x && t.x < b.x && t.y > a.y && t.y < b.y && t.z > a.z && t.z < b.z; };
    const hit = this.scene.pickWithRay(new Ray(t, d.scale(1 / len), len + HIGH_CAM_CLEAR_M), (m: AbstractMesh) =>
      solid(m) && m.getBoundingInfo().boundingSphere.radiusWorld > 0.25 && !(this.highTeam && round(m)));
    let cap = pull;
    if (hit?.hit && hit.distance !== undefined) cap = Math.max(HIGH_CAM_PULL_MIN, Math.min(pull, pull * (Math.max(0, hit.distance - HIGH_CAM_CLEAR_M) / len)));
    // …and the props near the view are kept (highInside): the eye is never INSIDE a prop's box — a palm's crown is sparse fronds, so
    // the ray can pass between them while the eye sits among them (measured on an upright phone at Venice, defending, backed off
    // ~1.5×). Props only (a box under HIGH_PROP_BOX_M across): a merged row of posts or a venue shell spans the whole court and says
    // nothing about where the eye is. Gathered round the whole line out to the eye, with room for the truck until the next refresh.
    const m = HIGH_BOX_GATHER_M;
    const lo = { x: Math.min(t.x, pose.eye.x) - m, y: Math.min(t.y, pose.eye.y) - m, z: Math.min(t.z, pose.eye.z) - m };
    const hi = { x: Math.max(t.x, pose.eye.x) + m, y: Math.max(t.y, pose.eye.y) + m, z: Math.max(t.z, pose.eye.z) + m };
    this.highBoxes.length = 0;
    for (const mesh of this.scene.meshes) {
      if (!solid(mesh)) continue;
      const bb = mesh.getBoundingInfo().boundingBox, a = bb.minimumWorld, b2 = bb.maximumWorld;
      if (b2.x - a.x > HIGH_PROP_BOX_M || b2.z - a.z > HIGH_PROP_BOX_M || b2.y - a.y > HIGH_PROP_BOX_M) continue;
      if (b2.x < lo.x || a.x > hi.x || b2.y < lo.y || a.y > hi.y || b2.z < lo.z || a.z > hi.z) continue;
      // lane/improve-camera phase 8 (the team view): a box round the look target itself is the court's own dressing — 3v3's cage frame
      // and its ring of light masts (pole_stb_masts, 21 × 6.6 × 21 m, eye and court both inside it), not a prop the eye could stand in:
      // read as one, it held the eye down at HIGH_CAM_PULL_MIN all game (rig, 2026-11-23). 1v1's guard is unchanged.
      if (this.highTeam && t.x > a.x && t.x < b2.x && t.y > a.y && t.y < b2.y && t.z > a.z && t.z < b2.z) continue;
      this.highBoxes.push({ a: a.clone(), b: b2.clone() });
    }
    return cap;
  }
  /** lane/hoops-cam: the props near the high view (highClear keeps them), and whether an eye is inside one, with HIGH_BOX_ROOM_M of room. */
  private highBoxes: Array<{ a: Vector3; b: Vector3 }> = [];
  private highInside(e: P3): boolean {
    const r = HIGH_BOX_ROOM_M;
    return this.highBoxes.some(({ a, b }) => e.x > a.x - r && e.x < b.x + r && e.y > a.y - r && e.y < b.y + r && e.z > a.z - r && e.z < b.z + r);
  }
  /** The high view's frame: where the eye and the look target are this frame (`snap` = land on the want, no truck). */
  private updateHigh(snap: boolean | 'reset'): void {
    const h = this.high!;
    const eng = this.scene.getEngine();
    const dt = Math.min(0.1, eng.getDeltaTime() / 1000);
    const aspect = Math.max(0.2, eng.getRenderWidth() / Math.max(1, eng.getRenderHeight()));
    // lane/cam-impact: the 1v1 view's upright preset (`hoops.highCamUprightPreset`, ships 0 = exactly as before); never the team view
    const p0 = highCamParams(this.highTeam ? undefined : aspect, this.highTeam ? aspect : undefined);
    if (this.baseFov === null) this.baseFov = this.camera.fov;
    const fr = h.frame(), own = Math.min(fr.own ?? 2, fr.must.length);
    this.highGuardS = snap === true ? (fr.guard ? 1 : 0) : Math.max(0, Math.min(1, this.highGuardS + ((fr.guard ? 1 : -1) * dt) / HIGH_GUARD_SEC));
    const p = highGuard(p0, aspect, this.highGuardS);
    // a body that TELEPORTED (a possession reset the mode made without a snapTo: the hero more than HIGH_TELEPORT_M in one frame) is
    // a reset too — measured on an upright phone: the hero sat off screen for a few frames while the capped push slid over
    const m0 = fr.must[0];
    if (!snap && m0 && this.highLast && Math.hypot(m0.x - this.highLast.x, m0.z - this.highLast.z) > HIGH_TELEPORT_M) snap = 'reset';
    if (m0) this.highLast = { x: m0.x, z: m0.z };
    if (!this.boundsTried) this.deriveBounds();
    const bx = this.bounds, m = BOUNDS_MARGIN;
    const venueBox = bx && bx.maxX - bx.minX > m * 3 && bx.maxZ - bx.minZ > m * 3 ? { minX: bx.minX + m, maxX: bx.maxX - m, minZ: bx.minZ + m, maxZ: bx.maxZ - m } : null;
    // lane/improve-camera phase 8: the court's room (`hoops.highCamRoomOn`; 0 = the venue's box exactly as before)
    const roomOn = feel('hoops.highCamRoomOn', HIGH_CAM_ROOM_ON) >= 0.5;
    const box = highEyeBox(venueBox, h.court, roomOn, m);
    // phase 8: the fit also keeps where the bodies will be HIGH_CAM_LEAD_SEC ahead (`hoops.highCamLeadSec`; 0 = as before). A cut or a
    // reset starts the history again (a teleport is not a run).
    if (snap) this.highPrev.length = 0;
    const fitPts = leadPoints(fr.must, this.highPrev, snap ? 0 : dt, feel('hoops.highCamLeadSec', HIGH_CAM_LEAD_SEC), this.highLeadOut);
    let want = highWant(h.court, p, fr.play, fitPts, this.baseFov, aspect, box);
    // the clear view: the want never puts scenery (a palm's crown, a tree, a pole, a wall) between the eye and its look target; the
    // eye comes in along the look instead, through the same damped truck. One ray, at the full back-away, every HIGH_CLEAR_EVERY frames
    // (the truck moves centimetres in between, inside the HIGH_CAM_CLEAR_M room): its answer caps the pull for every frame until the next.
    // The ray is cast from where the view IS (the truck's state; the want on a cut), never from the want: a cap read at the want
    // moved the want (the refit below), which moved the cap — measured on an upright phone at the check-up, the truck jumped 3 m and
    // back in three frames.
    if (snap || this.highClearCap === null || ++this.highClearAge >= HIGH_CLEAR_EVERY) {
      this.highClearAge = 0;
      const top = Math.max(1, p.pullMax), at = snap || !this.highS ? want : this.highS;
      this.highClearCap = this.highClear(highPose(h.court, p, { x: at.x, z: at.z, pull: top }), top);
    }
    // a back-away the scenery will not allow: fit again inside it (it lets the rim go before it lets a player go)
    if (want.pull > this.highClearCap + 1e-6) want = highWant(h.court, { ...p, pullMax: Math.max(1, this.highClearCap) }, fr.play, fitPts, this.baseFov, aspect, box);
    want.pull = Math.min(want.pull, this.highClearCap);
    while (want.pull > HIGH_CAM_PULL_MIN && this.highInside(highPose(h.court, p, want).eye)) want.pull = Math.max(HIGH_CAM_PULL_MIN, want.pull - 0.05);   // in along the look, out of a prop
    // a reset (snapTo) glides when the new spots are still on screen from here, and cuts when they are not; in play, the truck
    // catches up faster while a point is off its spot
    const fitsNow = !!this.highS && highFits(h.court, p, this.highS, fr.must, this.baseFov, aspect);
    if (snap === 'reset' && fitsNow) snap = false;
    const behind = !!this.highS && (this.highS.pull > this.highClearCap + 1e-3 || this.highInside(highPose(h.court, p, this.highS).eye));   // still backing in from scenery
    this.highS = snap || !this.highS ? { ...want, vx: 0, vz: 0, vp: 0, vzm: 0 } : highStep(this.highS, want, dt, p.panSec * (fitsNow && !behind ? 1 : HIGH_CAM_CATCHUP));
    // the lens: the authored one, widened only by the fit (lane/improve-camera phase 8, `hoops.highCamZoomMax`; 1 = never) through the
    // truck's spring. A widened follow lens (fovGain) eases back to it, a cut lands on it.
    const lens = this.baseFov * (this.highS.zoom ?? 1);
    if (this.highLens === null || Math.abs(lens - this.highLens) < 1e-12) {
      // the lens holds still (always, at zoomMax 1): the line exactly as hoops-cam shipped it
      if (snap) this.camera.fov = lens; else if (Math.abs(this.camera.fov - lens) > 1e-4) this.camera.fov += (lens - this.camera.fov) * 0.1;
    } else {
      // the lens moves: it moves the camera with it, and whatever was left of a follow lens's ease keeps easing out on top
      const rest = this.camera.fov - this.highLens;
      this.camera.fov = snap ? lens : lens + (Math.abs(rest) > 1e-4 ? rest * 0.9 : rest);
    }
    this.highLens = lens;
    // THE EDGE PUSH: the hero (the first two points: feet, head) is never left past the frame's edge by the soft truck's lag; the
    // truck slides with him from there (as fast as he runs, so it is a slide, not a jump), and its rate keeps the push
    if (!snap && fr.must.length >= 2) {
      const hero = fr.must.slice(0, own), fov0 = (this.baseFov ?? this.camera.fov) * (this.highS.zoom ?? 1), st = this.highS;
      const span = (q: number): [number, number] => highSideSpan(h.court, p, st.z, q, hero, fov0, aspect, HIGH_CAM_EDGE, box);
      let [lo, hi] = span(this.highS.pull);
      // where the venue's box leaves no side truck that holds him at this distance, the push comes in along the look as well (a closer
      // eye has more room to slide inside the box), at the same capped speed
      if (lo > hi) {
        let q = this.highS.pull;
        while (q > HIGH_CAM_PULL_MIN && lo > hi) { q = Math.max(HIGH_CAM_PULL_MIN, q - 0.05); [lo, hi] = span(q); }
        if (lo <= hi) {
          const unit = Math.hypot(p.dist, p.height - p.targetY) || 1, capPull = (HIGH_CAM_PUSH_MPS * dt) / unit;
          this.highS.pull = Math.max(q, this.highS.pull - capPull); this.highS.vp = Math.min(this.highS.vp, 0);
          [lo, hi] = span(this.highS.pull);
          if (lo > hi) [lo, hi] = span(q);
        }
      }
      if (lo <= hi && (this.highS.x < lo || this.highS.x > hi)) {
        // at most HIGH_CAM_PUSH_MPS (faster than a sprint, so a running hero is held; a hero left far outside by a reset is slid to,
        // never jumped to — measured: an uncapped push moved the view 1.8 m in one frame on an upright phone and carried that speed)
        const want = Math.max(lo, Math.min(hi, this.highS.x)), cap = HIGH_CAM_PUSH_MPS * dt;
        const x = this.highS.x + Math.max(-cap, Math.min(cap, want - this.highS.x)), rate = dt > 0 ? (x - this.highS.x) / dt : 0;
        this.highS.x = x;
        this.highS.vx = rate > 0 ? Math.max(this.highS.vx, rate) : Math.min(this.highS.vx, rate);
      }
    }
    // (a view still backing in from behind scenery does so at the catch-up rate above, never in a jump)
    const pose = highPose(h.court, p, this.highS);
    // a camera punch (pulse): a short push along the look, a share of the follow's
    let push = (1 - this.beatScale) * highPunchShare(this.highTeam, !motionPolicy().travel);   // lane/cam-impact: + `hoops.highCamPunchBoost` in 1v1
    const eye = new Vector3(pose.eye.x, pose.eye.y, pose.eye.z), target = new Vector3(pose.target.x, pose.target.y, pose.target.z);
    // …and never so close that the own player leaves the picture (a point with a reach: 1v1 from behind the play)
    if (push > 0 && fr.must[0]?.r) {
      const hero = fr.must.slice(0, own), lens0 = (this.baseFov ?? this.camera.fov) * (this.highS.zoom ?? 1), at = this.highS;
      const holds = (s: number): boolean => { const [l, r] = highSideSpan(h.court, p, at.z, at.pull * (1 - s), hero, lens0, aspect, HIGH_CAM_EDGE); return at.x >= l - 1e-6 && at.x <= r + 1e-6; };
      for (let i = 0; i < 6 && push > 0.01 && !holds(push); i++) push *= 0.6;
      if (!holds(push)) push = 0;
    }
    if (push > 0) eye.addInPlace(target.subtract(eye).scaleInPlace(push));
    // the venue box (as every play camera): a clamp moves the look target with the eye, so the view still never turns. With the court's
    // room on (phase 8) the eye keeps to the widened box the fit used, and to the venue's floor as every play camera does.
    const clamped = roomOn && box && venueBox ? this.clampHigh(eye.clone(), box) : this.clampToBounds(eye.clone());
    target.addInPlace(clamped.subtract(eye));
    this.camera.position.copyFrom(clamped);
    this.camera.setTarget(target);
  }


  setFixedBehind(subject: Vector3, facingYaw: number, preset: keyof typeof FIXED_PRESETS = 'swing', snap = false): void {
    const p = FIXED_PRESETS[preset];
    const sin = Math.sin(facingYaw), cos = Math.cos(facingYaw);
    const off = new Vector3(
      p.offset.x * cos + p.offset.z * sin,
      p.offset.y,
      -p.offset.x * sin + p.offset.z * cos,
    );
    this.setFixed(subject.add(off), p.targetHeight, snap);
    // A snapped fixed camera must also AIM now: the target is otherwise only
    // refreshed inside update(), and a mode that never calls update on a fixed
    // shot (carnival's Hot Shot, the keeper round before its fix) kept the
    // previous shot's aim for several frames — hero off-screen, measured 3x.
    if (snap) this.camera.setTarget(subject.add(new Vector3(0, p.targetHeight, 0)));
  }

  // ── POSSESSION FLIP (CAM-2, 2026-10-21) ──
  // A role change (offense <-> defense) puts the follow's wanted seat on the other side of the subject. snapTo cut there; the
  // follow alone chased the half-turn at whatever the lag's fraction gave it. `flip()` makes it one deliberate orbit: one way
  // round (the bearing never turns back), on a FLIP_SEC schedule, never faster than MAX_BEARING_RATE in any frame. Radius and
  // height ride the same schedule (not the follow lag, whose catch-up closed a 4 m radius gap at 0.7 m in the first frame), so
  // the camera's path is one continuous spiral.
  private flipState: { t: number; dur: number; sign: number; done: number; share: number } | null = null;
  /** An orbit is running. */
  get flipping(): boolean { return this.flipState !== null; }

  // ── DUNK AIR HOLD (CAM-4, 2026-10-22, CAM-2K-HIGH-SPEC) ──
  // From takeoff to feet-down a hoops dunk keeps ONE framing. The fitTwo bearing runs from the rim through the dunker, and the
  // flight carries the dunker to the iron and drops them under it, so that bearing swung with the drop: measured headless on
  // `hoops` and `team`, any takeoff off the rim's centre line turned the camera 35–41° round the dunker during the flight. A
  // possession flip asked mid-flight would have started its orbit in the air too. `holdAir(true)` keeps the camera's bearing on
  // the dunker where it was at takeoff and pauses any flip, asked before or during the flight, until `holdAir(false)` (feet-down).
  // Distance, height and aim keep their normal follow, so the rim, the ball and the hands stay framed. Framing only: no new
  // feel number (ESTIMATE [TUNE] — see CAM-2K-HIGH-SPEC; the hold adds no distance, height or timing value).
  private airHold = false;
  private airBack: Vector3 | null = null;
  private flipOnLand: number | null = null;
  /** Hold the dunk's framing (true at takeoff) or let it go (false at feet-down; a deferred flip starts then). */
  holdAir(on: boolean): void { this.airHold = on; if (!on) this.airBack = null; }
  /** The dunk's air hold is on. */
  get airHeld(): boolean { return this.airHold; }
  /** A flip was asked during the air hold and starts at feet-down. */
  get flipPending(): boolean { return this.flipOnLand !== null; }
  /**
   * Orbit to the new framing instead of cutting. Falls back to snapTo (and returns false) when the camera is within the framing
   * minimum of the subject on the ground — the bodies moved under it, so there is no seat to orbit from.
   */
  flip(subject: Vector3, objective: Vector3 | null, durationS = FLIP_SEC): boolean {
    if (this.airHold) { this.flipOnLand = durationS; return true; }   // CAM-4: no flip in the air — it waits for feet-down
    const r = Math.hypot(this.camera.position.x - subject.x, this.camera.position.z - subject.z);
    if (this.mode !== 'follow' || r < FRAMING_MIN_DISTANCE || !(durationS > 0)) { this.snapTo(subject, objective); return false; }
    this.flipState = { t: 0, dur: durationS, sign: 0, done: 0, share: 0 };
    return true;
  }

  snapTo(subject: Vector3, objective: Vector3 | null): void {
    this.flipState = null;   // a cut ends any orbit
    this.flipOnLand = null; this.airBack = null;   // CAM-4: …and any orbit waiting for feet-down; a held bearing is re-taken from the cut
    if (this.highActive && this.mode === 'follow') {   // lane/hoops-cam: the high view's court never changes, so a reset GLIDES (the
      // truck's spring) once the view is up, unless the new spots are off screen from where it is; its first frame (or the switch from
      // the follow) lands on the want at once
      const cut = !this.highWas || !this.highS; this.highWas = true; this.updateHigh(cut ? true : 'reset');
      if (this.intro) this.intro.play = { pos: this.camera.position.clone(), target: this.camera.getTarget().clone(), fov: this.camera.fov };
      return;
    }
    const cfg = this.effCfg();
    const back = objective
      ? subject.subtract(objective).normalize()
      : new Vector3(0, 0, 1);
    back.y = 0;
    if (back.lengthSquared() < 0.01) back.set(0, 0, 1); else back.normalize();
    // POLISH (2026-09-17): land where update() would SETTLE. The snap used the bare preset distance while the follow
    // adds the two-body separation (fitTwo) and floors the height at minHeight — so every snap was followed by a
    // 4–8 m chase at ~60 m/s for six to ten frames (measured on every possession reset in 1v1, 3v3 and the dunk
    // contest's resolve): a whip, not a cut.
    const separation = cfg.fitTwo && objective ? Vector3.Distance(subject, objective) : 0;
    const dist = (cfg.distance + Math.min(4.5, Math.max(0, separation - 3) * 0.55)) * this.beatScale;
    let desired = subject.add(back.scale(dist)).add(new Vector3(0, cfg.height, 0));
    desired.y = Math.max(desired.y, subject.y + cfg.minHeight);
    if (cfg.shoulderOffset) desired = desired.add(this.rightOf(back).scale(cfg.shoulderOffset));
    this.camera.position = enforceStandoff(subject, this.clampToBounds(this.resolveOcclusion(subject, desired))).pos;
    this.aim(subject, objective);
    // an intro on screen keeps running, but the play camera it hands back to is the snapped one (A9.12)
    if (this.intro) this.intro.play = { pos: this.camera.position.clone(), target: this.camera.getTarget().clone(), fov: this.camera.fov };
  }

  /** perpendicular-right of a flattened direction vector */
  private rightOf(dir: Vector3): Vector3 {
    return new Vector3(-dir.z, 0, dir.x);
  }

  /** The FOV the camera was authored with, captured once. Dynamic FOV is expressed as a
   *  delta from this so repeated updates cannot drift the lens wider every frame. */
  private baseFov: number | null = null;
  /** CAM-FIXES (2026-10-13): a mode that owns its lens (Karate Endless opens it on a narrow screen) sets the authored FOV here, so the
   *  dynamic-FOV restore above eases toward the NEW lens instead of fighting it back to the old one. A cut, not an ease: a rotate or a
   *  resize is one. */
  setBaseFov(fov: number): void { this.baseFov = fov; this.camera.fov = fov; }

  // ── BROADCAST INTRO (vis-foundation-2 A9.12, 2026-10-13) ──
  // A televised game opens on the venue: a high crane that comes down toward the player, a cut to a low shot on the player
  // (the walk-in), then the game camera. `establish()` arms that for the start of play. THE PLAY CAMERA IS NOT TOUCHED: it
  // keeps running underneath on its own state (its position is put back before every follow step and taken again after),
  // so when the intro ends — or a press skips it — the frame is exactly where the follow would have had it. Cinematic
  // framing only; FOLLOW_PRESETS and every follow number are unchanged. Reduced motion (travel off): no intro at all.
  private intro: { kind: IntroKind; t: number; back: Vector3 | null; play: { pos: Vector3; target: Vector3; fov: number } | null; skip: number; last: { pos: Vector3; target: Vector3; fov: number } | null; face?: { x: number; y: number; z: number } | null } | null = null;
  /** lane/variety-presentation: where the player faces (ground direction), for the intro close-up; the harness sets it. Null = unknown. */
  introFace: (() => { x: number; y: number; z: number } | null) | null = null;
  /** Arm the intro for the next update(). False (nothing armed) under reduced motion. */
  establish(kind: IntroKind = 'walkIn'): boolean {
    if (!motionPolicy().travel) return false;
    this.intro = { kind, t: 0, back: null, play: null, skip: -1, last: null };
    return true;
  }
  /** An intro is on screen. */
  get inIntro(): boolean { return this.intro !== null; }
  /** lane/variety-presentation: where the intro is (its kind, seconds in, and seconds into a skip or −1), null when none runs — the
   *  harness reads it for the close-up's depth of field and grade. Read-only. */
  get introClock(): { kind: IntroKind; t: number; skip: number } | null {
    const it = this.intro;
    return it ? { kind: it.kind, t: it.t, skip: it.skip } : null;
  }
  /** How closed the letterbox should be for the intro (0..1) — the harness's Letterbox reads it. */
  get cinematic01(): number {
    const it = this.intro;
    if (!it) return 0;
    const k = introLetterbox(it.kind, it.t);
    return it.skip >= 0 ? k * (1 - smoothstep(it.skip / INTRO.skipSec)) : k;
  }
  /** A press during the intro: ease into the play camera now (INTRO.skipSec, round the player — never through them). */
  skipIntro(): void { if (this.intro && this.intro.skip < 0) this.intro.skip = 0; }
  /** Drop the intro on the spot (a reset, a cut the mode makes itself); the camera is left where the play camera wants it. */
  endIntro(): void {
    const it = this.intro; this.intro = null;
    if (it?.play) { this.camera.position.copyFrom(it.play.pos); this.camera.setTarget(it.play.target); this.camera.fov = it.play.fov; }
  }

  update(subject: Vector3, velocity: Vector3, objective: Vector3 | null): void {
    if (this.heroShakeOff.x || this.heroShakeOff.y || this.heroShakeOff.z) { this.camera.position.subtractInPlace(this.heroShakeOff); this.heroShakeOff.set(0, 0, 0); }
    const it = this.intro;
    if (!it || this.suspended) { this.updatePlay(subject, velocity, objective); return; }
    // the play camera runs underneath, on its own state
    if (it.play) { this.camera.position.copyFrom(it.play.pos); this.camera.setTarget(it.play.target); this.camera.fov = it.play.fov; }
    else { const b = this.camera.position.subtract(subject); b.y = 0; it.back = b.lengthSquared() > 1e-4 ? b.normalize() : new Vector3(0, 0, -1); }
    this.updatePlay(subject, velocity, objective);
    const play = { pos: this.camera.position.clone(), target: this.playTarget(subject), fov: this.camera.fov };
    it.play = play;
    const dt = Math.min(0.1, this.scene.getEngine().getDeltaTime() / 1000);
    it.t += dt;
    // lane/variety-presentation: the close-up (0 = the shot as before) films the side the player faces, read once as the player shot starts
    if (it.t >= INTRO.craneSec && it.face === undefined) { try { it.face = this.introFace?.() ?? null; } catch { it.face = null; } }
    const pose = introPose(it.kind, it.t, subject, it.back ?? new Vector3(0, 0, -1), introCloseUp((this.scene.metadata as { felModeId?: string } | null)?.felModeId ?? ''), it.face ?? null);
    if (pose === 'play') { this.intro = null; return; }   // the follow just wrote the frame: a clean cut to play
    let pos = new Vector3(pose.pos.x, pose.pos.y, pose.pos.z);
    const target = new Vector3(pose.target.x, pose.target.y, pose.target.z);
    // the crane stays inside the venue; the player shot stays out of the walls (the play camera's own guards)
    pos = it.t < INTRO.craneSec ? this.clampToBounds(pos) : this.clampToBounds(this.resolveOcclusion(subject, pos));
    let fov = pose.fov ?? play.fov;
    let tgt = target;
    if (it.skip >= 0) {
      if (!it.last) it.last = { pos: pos.clone(), target: tgt.clone(), fov };
      it.skip += dt;
      const k = smoothstep(it.skip / INTRO.skipSec);
      if (k >= 1) { this.intro = null; return; }
      // lane/cam-impact (`hoops.kickoffCamClean` 2): the hoops HIGH view is a fixed seat 12 m off, a quarter turn or more round the player
      // from the crane — an orbit there turns fast for the whole hand-over. At 2 it CUTS to it on the press instead (a cut reads as
      // editing, and the hero is on screen on both sides of it); the letterbox still opens over INTRO.skipSec. At 1 (and for the follow)
      // the orbit eases to the play camera's real look (playTarget).
      if (this.highActive && this.mode === 'follow' && feel('hoops.kickoffCamClean', KICKOFF_CAM_CLEAN) >= 1.5) { pos = play.pos.clone(); tgt = play.target.clone(); fov = play.fov; }
      else {
        const o = orbitBlend(it.last.pos, play.pos, subject, k);
        pos = new Vector3(o.x, o.y, o.z);
        tgt = Vector3.Lerp(it.last.target, play.target, k);
        fov = it.last.fov + (play.fov - it.last.fov) * k;
      }
    }
    this.camera.position.copyFrom(pos);
    this.camera.setTarget(tgt);
    this.camera.fov = fov;
  }

  /**
   * lane/cam-impact (owner card 2026-12-03: "make the kickoff camera clean"): where the play camera that was just written is LOOKING.
   * `TargetCamera.getTarget()` is the target of the last RENDERED frame (Babylon refreshes it in the view matrix), not the one setTarget
   * just wrote, so the intro's hand-over eased toward its own previous frame: the 1v1 high view's kickoff kept the crane's look, put the
   * hero off the right edge for 20 frames and then snapped 36° in one frame when the intro ended (CONSOLE-1V1-AUDIT #9). With
   * `hoops.kickoffCamClean` on and a hoops high view armed (1v1, 3v3), the target is rebuilt from the rotation setTarget wrote, at the
   * subject's distance (the high view itself cuts on the skip, above; this keeps the follow's orbit honest when SELECT has switched to
   * it); 0, or any other mode, = the stale read exactly as before.
   */
  private playTarget(subject: Vector3): Vector3 {
    // (an ArcRotateCamera's getTarget() is the target it holds, fresh: only a TargetCamera — the game's, lookStack — reads stale)
    if (!this.high || !(feel('hoops.kickoffCamClean', KICKOFF_CAM_CLEAN) >= 0.5) || this.camera.getClassName() === 'ArcRotateCamera') return this.camera.getTarget().clone();
    const r = this.camera.rotation, cx = Math.cos(r.x);
    const fwd = new Vector3(Math.sin(r.y) * cx, -Math.sin(r.x), Math.cos(r.y) * cx);   // left-handed, as setTarget's LookAtLH
    const d = Math.max(1, Vector3.Distance(this.camera.position, subject));
    return this.camera.position.add(fwd.scaleInPlace(d));
  }

  /** The play camera (the follow / fixed framing every mode was tuned on). `update` wraps it for the intro. */
  private updatePlay(subject: Vector3, velocity: Vector3, objective: Vector3 | null): void {
    if (this.suspended) return;
    this.beatT = Math.max(0, this.beatT - this.scene.getEngine().getDeltaTime() / 1000);

    if (this.mode === 'fixed' && this.fixedPos) {
      this.camera.position = Vector3.Lerp(this.camera.position, this.fixedPos, 0.1);
      const t = objective
        ? Vector3.Lerp(subject.add(new Vector3(0, this.fixedTargetHeight, 0)), objective, 0.4)
        : subject.add(new Vector3(0, this.fixedTargetHeight, 0));
      this.camera.setTarget(t);
      return;
    }

    // lane/hoops-cam: the high view, when it is on. Switching between it and the follow is a CUT both ways (never a chase across)
    if (this.high) {
      const on = this.highActive;
      if (on) { const cut = !this.highWas; this.highWas = true; this.updateHigh(cut); return; }
      if (this.highWas) { this.highWas = false; this.highS = null; this.snapTo(subject, objective); return; }
    }

    // CAM-4: feet-down — the flip asked in the air starts now, from this frame's subject and objective
    if (this.flipOnLand !== null && !this.airHold) { const d = this.flipOnLand; this.flipOnLand = null; this.flip(subject, objective, d); }
    const cfg = this.effCfg();
    let back: Vector3;
    if (cfg.fitTwo && objective) {
      back = subject.subtract(objective);
      back.y = 0;
      if (back.lengthSquared() < 0.01) back.set(0, 0, 1); else back.normalize();
    } else if ((feel('camera.flatFollowBearing', CAM_FLAT_FOLLOW_BEARING) >= 0.5 ? velocity.x * velocity.x + velocity.z * velocity.z : velocity.lengthSquared()) > FOLLOW_VEL_MIN * FOLLOW_VEL_MIN) {
      back = velocity.normalizeToNew().scaleInPlace(-1);
      back.y = 0; back.normalize();
    } else {
      back = this.camera.position.subtract(subject);
      back.y = 0;
      if (back.lengthSquared() < 0.01) back.set(0, 0, 1); else back.normalize();
    }

    const yaw = this.rearView ? Math.PI : this.lookYaw;   // LOOK BACK overrides the R-stick orbit while L3 is held
    if (yaw !== 0) back = rotateY(back, -yaw);   // R-stick orbit around the subject (measured: −yaw turns the view right)
    if (this.airHold) {   // CAM-4: the takeoff's bearing, held to feet-down (taken from where the camera IS, so the hold itself moves nothing)
      if (!this.airBack) {
        const b = this.camera.position.subtract(subject); b.y = 0;
        this.airBack = b.lengthSquared() > 1e-4 ? b.normalize() : back.clone();
      }
      back = this.airBack.clone();
    }

    const separation = cfg.fitTwo && objective ? Vector3.Distance(subject, objective) : 0;
    // E26: cap the separation pull-back — uncapped, a full-court 3v3
    // possession pushed the 'team' preset clean through the back wall.
    const stepAir = Math.min(0.1, this.scene.getEngine().getDeltaTime() / 1000);
    this.airK += (this.airWant - this.airK) * Math.min(1, (this.airWant > this.airK ? 5 : 2.5) * stepAir);
    const dist = (cfg.distance + Math.min(4.5, Math.max(0, separation - 3) * 0.55) + AIR_CAM.back * this.airK) * this.beatScale;

    let desired = subject.add(back.scale(dist)).add(new Vector3(0, cfg.height + AIR_CAM.up * this.airK, 0));
    desired.y = Math.max(desired.y, subject.y + cfg.minHeight);
    if (cfg.shoulderOffset) desired = desired.add(this.rightOf(back).scale(cfg.shoulderOffset));
    this.airSide += (this.airSideWant - this.airSide) * Math.min(1, AIR_SIDE_EASE * stepAir);
    if (this.airK > 0.001) desired = desired.add(this.rightOf(back).scale(AIR_CAM.side * this.airK * this.airSide));

    // M69: enforceStandoff is the FINAL link in the chain — nothing can undo the
    // safe distance after it (fixes the karate dojo camera collapsing onto the hero).
    const finalPos = enforceStandoff(subject, this.clampToBounds(this.resolveOcclusion(subject, desired, back))).pos;
    // The standoff was enforced on the TARGET and then thrown away by the lerp.
    // At lag 0.08-0.12 the camera only ever travels a fraction of the way there,
    // so a subject accelerating hard away from a standing start leaves the
    // ACTUAL camera far closer than MIN_SAFE_DISTANCE even though the target it
    // is chasing is not. Measured on a phone viewport during a skate launch:
    // camera 0.74m behind the rider and 1.67m up, against a 1.8m minimum. A
    // wide desktop FOV still holds the rider at that range and a portrait one
    // does not, which is why this only ever showed up in the mobile playtest.
    // Re-enforce on the RESULT, so the guarantee is about where the camera IS.
    // ORBIT toward the target, do not lerp at it.
    //
    // A follow camera moving to a new side of its subject describes an ARC.
    // Lerping the position walks the CHORD instead, and a chord passes closer
    // to the subject than either endpoint -- at the 'overShoulder' preset's
    // 2.5m radius it passes through the player. Karate Endless produced this
    // whenever the fighter turned on the spot in an arena corner: the camera is
    // facing-derived, so a turn swings the target right around them, and the
    // straight-line catch-up cut the corner across the fighter's own body.
    // Measured there: desired 2.57m, occlusion 2.57m, bounds 2.57m, final
    // 2.57m -- nothing in the pipeline was pulling the camera in, the
    // interpolation was steering it through the subject.
    //
    // Interpolating the DIRECTION and the RADIUS separately holds the camera
    // out at its follow distance for the whole swing.
    // HORIZONTALLY. The arc problem is a yaw problem: preserving the full 3D
    // radius fights vertical convergence, because a subject who is rising (a
    // ramp, an ollie) needs the camera to climb to its preset height while the
    // radius wants to hold it where it was. Skate caught that immediately --
    // the camera sat at y 2.23 against a minHeight floor of 2.86 and the rider
    // went off the TOP of the frame. Orbit the ground plane, lerp the height.
    const curX = this.camera.position.x - subject.x, curZ = this.camera.position.z - subject.z;
    const tgtX = finalPos.x - subject.x, tgtZ = finalPos.z - subject.z;
    const curR = Math.hypot(curX, curZ), tgtR = Math.hypot(tgtX, tgtZ);
    // Phase 6: cfg.lag was a per-frame fraction, so a 30 fps phone lagged twice as far as a 60 fps
    // desktop. Normalise to frame time, then bias it — catching up (the subject pulling away, a cut
    // still settling) runs faster than settling in, which is what a broadcast operator does.
    const lag = this.followLag(cfg.lag, Vector3.Distance(finalPos, this.camera.position), tgtR > curR + 0.3 || this.lookLive);   // a live R look is a catch-up, never a settle (DUNK-LOOK-F04)
    let next: Vector3;
    const fl = this.airHold ? null : this.flipState;   // CAM-4: an orbit under way pauses in the air (its clock too) and resumes at feet-down
    if (fl && curR > 0.01 && tgtR > 0.01) {
      // CAM-2 FLIP: the bearing runs the orbit's schedule, one way round; the remaining turn is re-read each frame (the subject
      // keeps moving), so the schedule tracks the live seat and still lands on it. Taken before the lag's direction lerp, which
      // at an exact half-turn averages two opposite bearings to nothing and would walk the chord through the subject.
      const cx = curX / curR, cz = curZ / curR, tx = tgtX / tgtR, tz = tgtZ / tgtR;
      const frameDt = Math.min(0.1, this.scene.getEngine().getDeltaTime() / 1000);
      const raw = Math.atan2(cx * tz - cz * tx, cx * tx + cz * tz);
      if (fl.sign === 0) fl.sign = raw < 0 ? -1 : 1;
      let left = fl.sign * raw;
      if (left < -0.5) left += Math.PI * 2;   // the seat is still ahead, the way this orbit turns
      left = Math.max(0, left);                // a hair past it: arrived
      fl.t += frameDt;
      const want = (fl.done + left) * flipShare(fl.t / fl.dur, FLIP_EASE_SEC / fl.dur);
      const step = clamp(want - fl.done, 0, Math.min(left, MAX_BEARING_RATE * frameDt));
      fl.done += step;
      const a = fl.sign * step, ca = Math.cos(a), sa = Math.sin(a);
      // radius and height: this frame's share of what is left of the schedule
      const share = flipShare(fl.t / fl.dur, FLIP_EASE_SEC / fl.dur);
      const k = fl.share >= 1 ? 1 : clamp((share - fl.share) / (1 - fl.share), 0, 1);
      fl.share = share;
      const r = curR + (tgtR - curR) * k;
      next = new Vector3(
        subject.x + (cx * ca - cz * sa) * r,
        this.camera.position.y + (finalPos.y - this.camera.position.y) * k,
        subject.z + (cx * sa + cz * ca) * r,
      );
      if ((fl.t >= fl.dur && left - step < 0.01) || fl.t > fl.dur * 2) this.flipState = null;   // landed (or overdue: the follow's own slew takes over)
    } else if (curR > 0.01 && tgtR > 0.01) {
      let dx = (curX / curR) + ((tgtX / tgtR) - (curX / curR)) * lag;
      let dz = (curZ / curR) + ((tgtZ / tgtR) - (curZ / curR)) * lag;
      const dLen = Math.hypot(dx, dz);
      if (dLen > 1e-3) {
        dx /= dLen; dz /= dLen;
        // POLISH (2026-09-17): the bearing SLEWS. The lag is a fraction of the remaining swing, so a handler cutting
        // across the rim (the fitTwo bearing flips through 180° in a few frames) orbited the camera at 8 m radius by
        // 0.6–0.9 m per frame — measured as a 'cut' on every drive. A rate cap on the orbit (MAX_BEARING_RATE rad/s)
        // keeps the follow a pan; the position lerp underneath is untouched.
        const cx = curX / curR, cz = curZ / curR;
        const swing = Math.atan2(cx * dz - cz * dx, cx * dx + cz * dz);
        const maxSwing = MAX_BEARING_RATE * Math.min(0.1, this.scene.getEngine().getDeltaTime() / 1000);
        if (Math.abs(swing) > maxSwing) { const a = Math.sign(swing) * maxSwing; const ca = Math.cos(a), sa = Math.sin(a); dx = cx * ca - cz * sa; dz = cx * sa + cz * ca; }
        const r = curR + (tgtR - curR) * lag;
        next = new Vector3(
          subject.x + dx * r,
          this.camera.position.y + (finalPos.y - this.camera.position.y) * lag,
          subject.z + dz * r,
        );
      } else {
        next = Vector3.Lerp(this.camera.position, finalPos, lag);
      }
    } else {
      next = Vector3.Lerp(this.camera.position, finalPos, lag);
    }
    // LOOK BACK is a CUT, both ways (measured: through the slewed orbit the kart's camera had turned 38° a second after L3
    // went down — a look-behind has to be there the frame you ask, as Mario Kart's is)
    if (this.rearView !== this.rearWas) { next = finalPos.clone(); this.rearWas = this.rearView; }
    // the ground floor is enforced on the RESULT too: the clamp above floors the target, and the lerp toward a target
    // over a ridge walks the eased camera THROUGH the ridge (measured on the summit's switchbacks: the frame was the
    // sky dome's trees seen from under the snow)
    const ground = this.bounds?.groundAt;
    if (ground) next.y = Math.max(next.y, ground(next.x, next.z) + 1.6);
    this.camera.position = enforceStandoff(subject, next).pos;
    this.aim(subject, objective, velocity);
  }

  /**
   * Cast subject→desired; if blocked closer than MIN_SAFE_DISTANCE, retry at
   * ±50° around the subject before falling back to a guaranteed-clear
   * overhead shot. The camera NEVER returns a position that presents a wall
   * at point-blank range — worst case is an elevated but legible framing.
   */
  /** Frame-time-normalised follow lag with an asymmetric bias (phase 6). `perFrame` is the preset's
   *  60 fps fraction; `gap` the metres between the camera and where it wants to be. */
  private followLag(perFrame: number, gap: number, retreating: boolean): number {
    const dt = Math.min(0.1, this.scene.getEngine().getDeltaTime() / 1000);
    const base = 1 - Math.pow(1 - perFrame, dt * 60);
    const catchUp = retreating || gap > 1.5;
    return Math.min(1, base * (catchUp ? 1.6 : 0.8));
  }

  private resolveOcclusion(subject: Vector3, desired: Vector3, back?: Vector3): Vector3 {
    const eye = subject.add(new Vector3(0, 1.2, 0));
    const probe = (candidate: Vector3): { pos: Vector3; clearance: number } => {
      const toCam = candidate.subtract(subject);
      const dist = toCam.length();
      if (dist < 0.001) return { pos: candidate, clearance: 0 };
      const dir = toCam.scale(1 / dist);
      const ray = new Ray(eye, dir, dist);
      // E26 FIX: venue walls/floors carry no collision flag in VenueKit, so
      // the old `checkCollisions`-only filter made them invisible to this
      // probe. Accept the venue shell by name as well.
      const hit = this.scene.pickWithRay(ray, (m: AbstractMesh) =>
        m.isPickable && (m.checkCollisions || VENUE_SHELL.test(m.name)));
      if (!hit?.hit || !hit.pickedPoint) return { pos: candidate, clearance: dist };
      const hitDist = Vector3.Distance(eye, hit.pickedPoint);
      const clearDist = Math.max(MIN_SAFE_DISTANCE, hitDist - OCCLUSION_MARGIN);
      return { pos: subject.add(dir.scale(clearDist)).add(new Vector3(0, candidate.y - subject.y, 0)), clearance: clearDist };
    };

    let best = probe(desired);
    if (best.clearance >= MIN_SAFE_DISTANCE + 0.4) {
      // Phase 6 whiskers: two short side probes. If one side is closing in and the other is open,
      // lean 8° toward the open side now, so the hard ±50° swing below is rarely needed.
      const d0 = back ?? desired.subtract(subject).normalizeToNew(); const len = desired.subtract(subject).length();
      const whisker = (deg: number) => { const r = (deg * Math.PI) / 180; const v = new Vector3(d0.x * Math.cos(r) - d0.z * Math.sin(r), 0, d0.x * Math.sin(r) + d0.z * Math.cos(r)); return probe(subject.add(v.scale(len)).add(new Vector3(0, desired.y - subject.y, 0))); };
      const wl = whisker(18), wr = whisker(-18);
      const blockedL = wl.clearance < len * 0.7, blockedR = wr.clearance < len * 0.7;
      if (blockedL !== blockedR) { const lean = whisker(blockedL ? -8 : 8); if (lean.clearance >= best.clearance - 0.01) return lean.pos; }
      return best.pos;
    }

    // occluded close — try two alternate azimuths around the subject
    const dir0 = back ?? desired.subtract(subject).normalizeToNew();
    for (const deg of [50, -50]) {
      const rad = (deg * Math.PI) / 180;
      const rotated = new Vector3(
        dir0.x * Math.cos(rad) - dir0.z * Math.sin(rad), 0,
        dir0.x * Math.sin(rad) + dir0.z * Math.cos(rad),
      );
      const alt = subject.add(rotated.scale(desired.subtract(subject).length())).add(new Vector3(0, desired.y - subject.y, 0));
      const candidate = probe(alt);
      if (candidate.clearance > best.clearance) best = candidate;
      if (best.clearance >= MIN_SAFE_DISTANCE + 0.4) return best.pos;
    }

    // Still boxed in — guaranteed-clear overhead fallback (never a wall). Tested
    // against the FRAMING minimum, not the safety floor: a shot that clears the
    // floor but frames nothing is the failure this is here to avoid.
    if (best.clearance < FRAMING_MIN_DISTANCE) {
      // A designed degradation, not a fault: the overhead shot IS the clear
      // shot. Tagged FEL-CAM (the gauntlet counts it apart from frame-guard
      // hits) and said once per 3 s — carnival's shuffled venues could box a
      // subject in for a few frames and log it five times per capture.
      const now = performance.now();
      if (now - this.lastBoxedInLogAt > 3000) {
        this.lastBoxedInLogAt = now;
        reportDiag('cam', 'boxed in on all probed angles — overhead fallback');
        console.info('[FEL-CAM] boxed in on all probed angles — overhead fallback');
      }
      return subject.add(new Vector3(0.001, MIN_SAFE_DISTANCE + 1.6, 0.001));
    }
    return best.pos;
  }

  private lastBoxedInLogAt = -Infinity;

  private aim(subject: Vector3, objective: Vector3 | null, velocity?: Vector3): void {
    const cfg = this.effCfg();
    const chest = subject.add(new Vector3(0, cfg.targetHeight, 0));

    // Lead the subject along the GROUND direction of travel. This used the raw
    // velocity, which puts the ENTIRE vertical component into the lead: on a
    // downhill the look-target is dragged below the rider and the camera
    // pitches clean past them. That is where every [FEL-FRAME] line in the
    // skate run came from -- the warnings tracked the drop precisely (hero Y
    // 1.89 -> 1.32 -> 0.13 as the camera aimed further and further under him).
    // A little vertical lead is still wanted, so you can see what you are
    // dropping into; it is just not worth a full metre-for-metre share.
    let ahead = chest;
    const easeLead = (this.leadEase || (this.leadEaseHoopsKnob && feel('hoops.camLeadEase', HOOPS_CAM_LEAD_EASE) > 0)) && velocity !== undefined;   // lane/move-feel: + the hoops knob
    if (velocity && velocity.lengthSquared() > 0.01) {
      const dir = velocity.normalizeToNew();
      const flat = new Vector3(dir.x, 0, dir.z);
      if (flat.lengthSquared() > 1e-4) flat.normalize();
      // Boxed-in guard (measured 2026-09-02, 1v1 corner): when the venue
      // clamp leaves the camera almost on top of the hero, a full lead puts
      // the look-target a metre past him and the frame loses him off the
      // bottom. Fade the lead to zero as horizontal separation collapses
      // below the framing minimum — up close, look AT him.
      const sep = Math.hypot(this.camera.position.x - subject.x, this.camera.position.z - subject.z);
      const leadScale = Math.max(0, Math.min(1, (sep - 1.0) / (FRAMING_MIN_DISTANCE - 1.0)));
      // LOOK BACK: the lead points past the subject, down the course behind them — what the look-back is FOR
      const groundK = easeLead ? Math.min(1, Math.hypot(velocity.x, velocity.z) / Math.max(0.05, feel('camera.leadFullMps', CAM_LEAD_FULL_MPS))) : 1;
      const lead = cfg.lookAhead * leadScale * groundK * (this.rearView ? -1 : 1);
      ahead = chest
        .add(flat.scale(lead))
        .add(new Vector3(0, dir.y * lead * VERTICAL_LEAD_SHARE, 0));
    }
    if (easeLead) {
      // P2 #10: the lead (ahead − chest) eases; a cut (snapTo: no velocity) resets it, a LOOK BACK is a cut both ways
      const want = ahead.subtract(chest);
      const tau = feel('camera.leadEaseSec', CAM_LEAD_EASE_SEC);
      if (!this.leadSm || tau <= 0 || this.rearView !== this.leadRear) this.leadSm = want;
      else this.leadSm.addInPlace(want.subtractInPlace(this.leadSm).scaleInPlace(1 - Math.exp(-Math.min(0.1, this.scene.getEngine().getDeltaTime() / 1000) / tau)));
      this.leadRear = this.rearView;
      ahead = chest.add(this.leadSm);
    } else if (velocity === undefined) {
      this.leadSm = null;
    }

    if (this.keepInView > 0) {
      const dx = chest.x - this.camera.position.x, dz = chest.z - this.camera.position.z, d = Math.hypot(dx, dz);
      if (d > 0.5) {
        const ux = dx / d, uz = dz / d, lx = ahead.x - chest.x, lz = ahead.z - chest.z;
        const along = lx * ux + lz * uz, side = lx * -uz + lz * ux;
        const half = Math.tan(this.camera.fov / 2) * this.scene.getEngine().getAspectRatio(this.camera);
        const most = this.keepInView * half * Math.max(0.5, d + along);
        if (Math.abs(side) > most) { const s = Math.sign(side) * most; ahead = new Vector3(chest.x + ux * along - uz * s, ahead.y, chest.z + uz * along + ux * s); }
      }
    }

    let target = ahead;
    if (objective) {
      target = Vector3.Lerp(ahead, objective.add(new Vector3(0, cfg.targetHeight * 0.5, 0)), cfg.fitTwo ? 0.5 : 0.35);
      // An objective BIASES the framing; it must never replace the subject.
      // Unleashed, this lerp is fine for a rim 5m away and ruinous for surf's
      // wave lip tens of metres down the line -- 35% of that distance walks the
      // look-target off the surfer, which is what the surf capture kept
      // reporting. Cap the displacement to what provably stays in frame: the
      // frustum half-height at the subject's own distance, times a margin.
      const reach = Vector3.Distance(this.camera.position, chest);
      const maxOff = Math.max(1.2, reach * Math.tan(this.camera.fov / 2) * OBJECTIVE_BIAS_SHARE);
      const off = target.subtract(ahead);
      if (off.length() > maxOff) target = ahead.add(off.normalize().scale(maxOff));
    }
    if (this.lookPitch !== 0) target = target.add(new Vector3(0, this.lookPitch, 0));   // R-stick pitch nudge
    this.camera.setTarget(target);

    const flat = Vector3.Distance(
      new Vector3(this.camera.position.x, 0, this.camera.position.z),
      new Vector3(target.x, 0, target.z),
    );
    const pitch = Math.atan2(this.camera.position.y - target.y, Math.max(flat, 0.001));
    const floor = (cfg.pitchFloorDeg * Math.PI) / 180;
    const cap = (cfg.pitchCapDeg * Math.PI) / 180;
    if (pitch < floor) this.camera.position.y = target.y + Math.tan(floor) * flat;
    if (pitch > cap) this.camera.position.y = target.y + Math.tan(cap) * flat;
    if (pitch < floor || pitch > cap) this.camera.setTarget(target);

    this.applyDynamicFov(velocity);
    if (this.heroPunchAt >= 0 || this.heroShakeAt >= 0 || this.heroFovApplied) this.applyHeroCam();
  }

  /**
   * LOCOMOTION Phase 4 — FOV widens with speed.
   *
   * A lens that never moves reads as a diorama however good the animation underneath it is:
   * speed is communicated by the frame opening up, not by legs cycling faster. This eases
   * toward a target derived from the CURRENT speed rather than setting it outright, so a
   * collision or a hit-stop cannot snap the lens, and it is expressed as a delta from the
   * FOV the camera was authored with so repeated frames cannot drift it permanently wider.
   *
   * Opt-in per preset: a config without `fovGain` behaves exactly as before.
   */
  private applyDynamicFov(velocity: Vector3 | undefined): void {
    const cfg = this.effCfg();
    if (this.baseFov === null) this.baseFov = this.camera.fov;
    if (!cfg.fovGain) {
      // a preset that does not opt in must not be left holding a widened lens from a
      // previous preset that did
      if (Math.abs(this.camera.fov - this.baseFov) > 1e-4) {
        this.camera.fov += (this.baseFov - this.camera.fov) * 0.1;
      }
      return;
    }
    const speed = velocity ? Math.hypot(velocity.x, velocity.z) : 0;
    const at = cfg.fovAtSpeed && cfg.fovAtSpeed > 0 ? cfg.fovAtSpeed : 8;
    const t = Math.max(0, Math.min(1, speed / at));
    // ease-out: most of the widening arrives early, so the first strides read as acceleration
    const eased = 1 - (1 - t) * (1 - t);
    const want = this.baseFov + cfg.fovGain * eased;
    this.camera.fov += (want - this.camera.fov) * 0.08;
  }
}
