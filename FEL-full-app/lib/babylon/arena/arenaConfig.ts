// PHYSICS ARENA — the switches and the new feel numbers (owner 2026-11-23: "Make there be a live physics play arena for the sport
// modes.- all the modes can be played physics based. And POV-"; docs/PHYSICS-ARENA-PLAN.md).
//
// Every number here is NEW (no shipped mode reads any of them), chosen on lane/physics-arena from the headless Havok runs in
// scripts/physics-arena-tests.ts, and registered on the feel panel (lib/feel-panel/knobs.ts, group "Physics arena"). Each is read
// through feel() at the point of use, never at module load. The switches restore today exactly at 0:
//   arena.on 0           no Physics Arena chip on Play (the arena page still answers its address)
//   arena.physicsHoops 0  the arena's basketball opens the shipped 1v1 (/play/onevone) instead of the physics game
//   cam.pov 0            SELECT / C in the arena is the camera director's own toggle, as in every other mode
// No existing mode reads this file.

import { feel } from '../../feel-panel/feel';
import { ARENA_XP_ON } from '@/lib/sessions/arenaScore';

// ── switches ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** The Physics Arena chip on the Play screen. 1 = shown (it ships on: a new place the owner asked for). */
export const ARENA_ON = 1;
/** The arena's basketball 1v1 plays on physics. 0 = the arena's hoops door opens the shipped 1v1 instead. */
export const ARENA_PHYSICS_HOOPS = 1;
/** POV (first person) on the camera button (SELECT / C) inside the arena. 0 = the director's own toggle. */
export const CAM_POV = 1;

// ── the simulation ────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Physics steps a second (a fixed step: the same inputs give the same game). 120 = two steps a 60 Hz frame. */
export const ARENA_STEP_HZ = 120;
/** At most this many steps in one frame (a slow frame drops simulated time instead of spiralling). */
export const ARENA_MAX_STEPS = 4;
/** Ball on the floor: the share of the speed kept by a bounce. 0.78 brings a ball dropped from 1.80 m (its bottom) back to 1.34 m
 *  (its top): the rule book asks 1.20 to 1.40 (scripts/physics-arena-tests.ts A). */
export const FLOOR_BOUNCE = 0.78;
/** Ball off the iron. Rims are stiff but damped. */
export const RIM_BOUNCE = 0.55;
/** Ball off the backboard glass. */
export const BOARD_BOUNCE = 0.62;
/** Ball off a body (a chest, an arm): bodies absorb. */
export const BODY_BOUNCE = 0.3;

// ── the shot ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** The shooter's jump: upward speed at take-off (m/s). 3.1 = about 0.49 m of rise, 0.32 s to the top. */
export const JUMP_VY = 3.1;
/** The launch angle the hand aims for (degrees above flat). */
export const SHOT_ARC_DEG = 52;
/** Backspin on a jump shot (turns a second). Havok turns it into a softer bounce off the iron and the glass. */
export const BACKSPIN_RPS = 2.2;
/** The share of the body's own upward or downward speed at the release that reaches the ball. Releasing on the way up adds,
 *  on the way down takes away: this is the timing. Chosen from the headless runs (the plan's bar: a good release makes clearly
 *  more than a bad one). */
export const BODY_CARRY = 0.3;
/** The share of the body's sideways drift at the release that the hand cancels (a shot on the move). */
export const RUN_COMPENSATE = 0.85;
/** The hand's own scatter, m/s per axis (one standard deviation). */
export const RELEASE_NOISE = 0.05;
/** Dunks and layups at the rim (phase 4): 1 = a fast run at the ring with the ball is a dunk (the hand jams the ball down through
 *  the ring; the iron decides), a close shot is a layup on a high soft arc. 0 = every shot is a jump shot (slice 1). */
export const ARENA_DUNKS = 1;
/** The dunk's take-off speed (m/s): 4.3 = about 0.94 m up, so the hand (2.45 m standing reach) gets the ball over the ring. */
export const DUNK_JUMP_VY = 4.3;
/** Physics hands (owner 2026-11-24: "hands first, behind their own knob, OFF until measured"): each body gets two kinematic hand
 *  bodies that move to where the hands are (the dribble, the set point, a contest held high, a reach), so a hand that meets the ball
 *  moves it by contact: a block or a poke is the physics'. 0 = OFF: the capsules and the impulse poke, as before. ON (owner 2026-12-01: "Turn on, then
 *  add arms"). */
export const ARENA_PHYSICS_HANDS = 1;
/** Physics arms (owner 2026-12-01, physics hands: "Turn on, then add arms"; armChain.ts, arenaPhysics.ArenaArms): each body's
 *  two hands are joined to its shoulders by an upper arm and a forearm (kinematic capsules on two-bone IK), so the ball meets the arm,
 *  not only the palm (a block off a forearm, a dribble knocked loose by an arm). Needs arena.physicsHands (the arms end at the physics
 *  hands). The hoops 1v1 and 3v3 (the soccer keepers keep their gloves alone).
 *    1 = the arms also meet the other bodies (a body met arm first; the referee reads it as the pair's contact, never a knockdown);
 *    2 = the arms touch the ball only;
 *    0 = the hands alone (as before).
 *  OFF (lane arena-calls, measured over ~380 possessions a side, scripts/probes/arena-calls/arms-rates.ts): 1 doubles the 1v1's fouls
 *  (9.6 -> 18.6 a hundred possessions, blocking fouls 2 -> 49), multiplies its knockdowns by five (1.6 -> 8.5) and the 3v3's steals by
 *  five (5.0 -> 24.8): the kinematic arms shove the bodies they meet. 2 keeps the fouls and steals where they were (1v1 10.5 / 6.8,
 *  3v3 steals 6.7) and adds blocks by contact (1v1 1.1 -> 4.7): the owner's feel test first.
 *  2 (owner 2026-12-01, round 2, physics arms: "Ball-only arms (2)"; was 0). */
export const ARENA_PHYSICS_ARMS = 2;
/** A loose ball on the floor can be gathered (lane arena-calls phase 4, the coordinator 2026-12-01: a bug fix, ON): a ball rolling or
 *  bouncing low (its bottom under 0.3 m off the feet's floor) within a hand's reach of the feet (0.55 m, the catch's own reach) is
 *  his, as a ball at the chest is. Before it, the catch needed the ball 0.3 m up or within 0.62 m of the chest, so a ball rolling on the
 *  floor was nobody's: the play chased it out of bounds. The hoops 1v1 and 3v3 (the 3-point contest has no loose ball: each ball
 *  comes off a rack). The one who just lost it waits the poke's grace (0.35 s) as at the chest. 0 = the catch as before. */
export const ARENA_FLOOR_GATHER = 1;
/** A fair loose-ball foul (lane arena-calls phase 4, the coordinator 2026-12-01; arenaContact.ts): a loose-ball foul needs the runner's
 *  own speed at the foul speed AND a set player gone through or a player hit from behind; two players both going at the ball is a
 *  scramble. 0 = the closing speed alone (a jog at a loose ball into a body coming the other way was whistled). */
export const ARENA_LOOSE_BALL_FAIR = 1;
export const looseBallFairOn = (): boolean => feel('arena.looseBallFair', ARENA_LOOSE_BALL_FAIR) >= 0.5;
/** Knockdowns (owner 2026-11-24: "Bodies can be knocked over ... behind knobs, and the shipping bar applies"): a body run into hard
 *  enough goes down for DOWN_SEC (the borrowed knockdown, floor and get-up clips over its capsule), drops the ball and takes no part
 *  until it is up. 0 = OFF: bodies only push (as before). ON (owner 2026-12-01, fouls and knockdowns: "Both on"). */
export const ARENA_KNOCKDOWNS = 1;
/** Fouls (the same answer): a foul-speed contact is whistled by the shared referee's rules (core/Ref.ts: the charge needs a set
 *  defender, a defender running through the handler is a blocking foul, contact on a shooter is a shooting foul whose attempt plays
 *  out, contact on a loose ball goes to the fouled side). The arena has no free throws: a foul is the ball at the check. 0 = OFF.
 *  ON (owner 2026-12-01: "Both on"). */
export const ARENA_FOULS = 1;
/** The speed (m/s, along the contact) of the body running in that knocks the other down: a sprint (6.0) does, a jog (4.4) does not,
 *  even two jogs meeting head-on. A body in the air goes down at KNOCK_AIR_SHARE of it (nothing to brace on). */
export const KNOCK_MPS = 5.0;
export const KNOCK_AIR_SHARE = 0.72;
/** How long a knocked-down body stays out (s): the fall, the floor and the get-up (karate_get_up is the last 0.45 s). */
export const DOWN_SEC = 1.3;
/** Soccer in the arena (plan §9, owner 2026-11-24: "The next sport after 3v3: SOCCER"): the Soccer tab on /play/arena. 0 = no
 *  tab (the arena as before; the shipped soccer, /play/soccer, is never touched). */
export const ARENA_SOCCER = 1;   // ON: measured (plan §9): the physics bar met, the phone cost under the arena 1v1's row
/** Soccer 3v3 with keepers (plan §9 slice 2): the Soccer tab opens it instead of the 1v1. 0 = the 1v1 (slice 1, as shipped). */
export const ARENA_SOCCER_3V3 = 0;   // OFF: the owner's feel test first (the AI's goal rate and the keeper: plan §9 slice 2)
/** The soccer 3v3 on a tab of its own (PASS-3, gameplay audit 2026-12-02, soccer P1: "Enable Arena Soccer 3v3 behind a knob, off by
 *  default"; arenaSports.ts): a "Soccer 3v3" tab after the Soccer tab, so the 1v1 and the 3v3 can both be played (arena.soccer3v3
 *  swaps what the Soccer tab plays instead). Needs arena.soccer. Its games are not posted yet. 0 = no such tab (the arena as before). */
export const ARENA_SOCCER_3V3_TAB = 0;   // OFF: the owner's feel test first, as arena.soccer3v3
/** Soccer's floor past the boards (the coordinator, slice 2: "fill the dark-floor gap past the boards"): a matte apron in the
 *  outside colour out to the horizon. 0 = the pitch's own 3 m margin and the sky below it (slice 1's look exactly). */
export const ARENA_SOCCER_APRON = 1;   // ON: the owner's palette call, 2026-12-01 ("Turn it on"); it fills the void, darkens the low sunset (plan §9)
/** The arena's set (look pass 2026-11-24, LOOK-PASS-AUDIT finding 12, arenaSet.ts): the shipped streetball cage, lamp poles and
 *  benches round the court, and an apron to the horizon. 0 = the court alone (the look before 2026-12-01 exactly). ON (owner 2026-12-01:
 *  "Turn it on"). */
export const ARENA_SET_V1 = 1;
/** The middle distance (2026-12-17, venuePropSets 'arena-court' / 'arena-pitch'): textured palms and market tents between the walls and
 *  the horizon, in every arena sport. 0 = empty ground out to the horizon (the look before 2026-12-17 exactly). */
export const ARENA_SURROUND_V1 = 1;
/** The depth pass, phase 7 (docs/DEPTH-PASS-AUDIT.md finding 5, arenaHorizon.ts): a horizon past the walls in all four sports, from
 *  a shipped baked backdrop (1 the stadium, 2 the coast and its far city, 3 the clifftop links), the ground running out to it, both under
 *  the mood's aerial haze. 0 = nothing past the walls (the look before 2026-12-01 exactly). Which picture is the owner's call:
 *  3, the clifftop links (owner 2026-12-01, round 2, arena horizon: "Links (cliffs and palms)"; was 0). */
export const ARENA_HORIZON_V1 = 3;
/** The depth pass, phase 7: a see-through glass backboard with a painted frame and square, soccer goal nets as a real lattice,
 *  grass grain on the pitch and a grain on the court. 0 = the pale slab, the pale net panels, the flat floors (the look before
 *  2026-12-01 exactly). ON (owner 2026-12-01, round 2, glass backboard, cord nets, grass grain: "Turn it on"; was 0). */
export const ARENA_MATERIALS_V1 = 1;
/** POV only: how much of a look away from the rim the shot forgives (1 = always at the rim, 0 = exactly where you look). */
export const AIM_ASSIST = 0.8;

// ── the POV camera ────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Eye height above the feet (m) when no head bone is found. */
export const POV_EYE_M = 1.72;
/** Horizontal field of view in POV (degrees). The vertical one follows the screen's shape, clamped 50 to 90. */
export const POV_FOV_DEG = 82;
/** Head-bob height (m). 0 = off (the default: a moving horizon is what makes first person sickening). */
export const POV_BOB_M = 0;
/** How fast the right stick turns the view (degrees a second at full tilt). */
export const POV_LOOK_DEG_S = 150;

/** Knob reads (one Map.get at most; safe per frame). */
export const arenaOn = (): boolean => feel('arena.on', ARENA_ON) >= 0.5;
export const physicsHoopsOn = (): boolean => feel('arena.physicsHoops', ARENA_PHYSICS_HOOPS) >= 0.5;
export const povOn = (): boolean => feel('cam.pov', CAM_POV) >= 0.5;
export const stepHz = (): number => feel('arena.stepHz', ARENA_STEP_HZ);
export const floorBounce = (): number => feel('arena.floorBounce', FLOOR_BOUNCE);
export const rimBounce = (): number => feel('arena.rimBounce', RIM_BOUNCE);
export const boardBounce = (): number => feel('arena.boardBounce', BOARD_BOUNCE);
export const jumpVy = (): number => feel('arena.jumpVy', JUMP_VY);
export const shotArcDeg = (): number => feel('arena.shotArcDeg', SHOT_ARC_DEG);
export const backspinRps = (): number => feel('arena.backspinRps', BACKSPIN_RPS);
export const bodyCarry = (): number => feel('arena.bodyCarry', BODY_CARRY);
export const runCompensate = (): number => feel('arena.runCompensate', RUN_COMPENSATE);
export const releaseNoise = (): number => feel('arena.releaseNoise', RELEASE_NOISE);
export const aimAssist = (): number => feel('arena.aimAssist', AIM_ASSIST);
export const physicsHandsOn = (): boolean => feel('arena.physicsHands', ARENA_PHYSICS_HANDS) >= 0.5;
/** The arms' setting: 0 none, 1 the ball and the bodies, 2 the ball only. Mounted only on physics hands (they end at them). */
export const physicsArmsMode = (): 0 | 1 | 2 => {
  if (!physicsHandsOn()) return 0;
  const v = Math.round(feel('arena.physicsArms', ARENA_PHYSICS_ARMS));
  return v === 1 ? 1 : v === 2 ? 2 : 0;
};
export const dunksOn = (): boolean => feel('arena.dunks', ARENA_DUNKS) >= 0.5;
export const dunkJumpVy = (): number => feel('arena.dunkJumpVy', DUNK_JUMP_VY);
/** The arena's games post a run when they end (XP and progress; owner 2026-11-24). Its default is the server's switch
 *  (lib/sessions/arenaScore.ts ARENA_XP_ON: with it off the three session keys have no score rules). 0 = a practice court. */
export const xpOn = (): boolean => feel('arena.xpOn', ARENA_XP_ON) >= 0.5;
export const arenaSoccerOn = (): boolean => feel('arena.soccer', ARENA_SOCCER) >= 0.5;
export const arenaSoccer3v3On = (): boolean => feel('arena.soccer3v3', ARENA_SOCCER_3V3) >= 0.5;
export const arenaSoccer3v3TabOn = (): boolean => feel('arena.soccer3v3Tab', ARENA_SOCCER_3V3_TAB) >= 0.5;
export const arenaSoccerApronOn = (): boolean => feel('arena.soccerApron', ARENA_SOCCER_APRON) >= 0.5;
/** The soccer 3v3's bodies at a phone's cost (bodyLod.ts; the phone tier only): a body more than 14 m from the camera draws no ink
 *  contour (about a pixel there), and only the player's man and the 3 bodies nearest the ball cast the sun's shadow (every body keeps
 *  its contact shadow). 0 = every body inked and casting, as before. */
export const ARENA_BODY_LOD = 0;
export const arenaBodyLodOn = (): boolean => feel('arena.bodyLod', ARENA_BODY_LOD) >= 0.5;
/** A team-colour ring at every body's feet in the arena's 3v3s (teamRings.ts): the kits cannot say whose side a body is on.
 *  0 = no rings, as before. ON (owner 2026-12-01: "Turn it on"). */
export const ARENA_TEAM_RINGS = 1;
export const arenaTeamRingsOn = (): boolean => feel('arena.teamRings', ARENA_TEAM_RINGS) >= 0.5;
export const arenaSetOn = (): boolean => feel('arena.setV1', ARENA_SET_V1) >= 0.5;
/** Which horizon stands past the walls (0 none, 1..3 a picture; see ARENA_HORIZON_V1). */
export const arenaSurroundOn = (): boolean => feel('arena.surroundV1', ARENA_SURROUND_V1) >= 0.5;
export const arenaHorizonPick = (): number => Math.round(feel('arena.horizonV1', ARENA_HORIZON_V1));
export const arenaMaterialsOn = (): boolean => feel('arena.materialsV1', ARENA_MATERIALS_V1) >= 0.5;
/** A check that never comes back (owner-calls-2, 2026-12-01, a bug fix found when the arms shipped at 2): in the 3v3, a check pass
 *  knocked loose (by an arm or a hand in its path) left the game in the check with a loose ball nobody may gather, so it rolled off
 *  the floor and the game stood still for good (1 of 10 reseeded 3-minute games at arms 2; every game at arms 1). A loose ball this
 *  long (s) after the check was set is checked again from the same side. 0 = never (the game stuck, as before). */
export const CHECK_RESET_SEC = 4;
export const checkResetSec = (): number => feel('arena.checkResetSec', CHECK_RESET_SEC);
export const floorGatherOn = (): boolean => feel('arena.floorGather', ARENA_FLOOR_GATHER) >= 0.5;
/** The floor gather: the ball's centre at most this over the feet's floor (m: the old catch's lower bound, so the two rules meet with
 *  no gap) and within this of the feet across the floor (m: the old catch's own hand reach). Both are the catch's existing numbers. */
export const FLOOR_GATHER_Y = 0.3, FLOOR_GATHER_R = 0.55;
export const knockdownsOn = (): boolean => feel('arena.knockdowns', ARENA_KNOCKDOWNS) >= 0.5;
export const foulsOn = (): boolean => feel('arena.fouls', ARENA_FOULS) >= 0.5;
export const knockMps = (): number => feel('arena.knockMps', KNOCK_MPS);
export const downSec = (): number => feel('arena.downSec', DOWN_SEC);
export const povEyeM = (): number => feel('cam.povEyeM', POV_EYE_M);
export const povFovDeg = (): number => feel('cam.povFovDeg', POV_FOV_DEG);
export const povBobM = (): number => feel('cam.povBobM', POV_BOB_M);
export const povLookDegS = (): number => feel('cam.povLookDegS', POV_LOOK_DEG_S);

/** Where the arena lives, and the shipped 1v1 the hoops door falls back to with arena.physicsHoops 0. */
export const ARENA_HREF = '/play/arena';
export const SHIPPED_ONEVONE_HREF = '/play/onevone';
/** The arena's basketball: the physics game, or (arena.physicsHoops 0) the shipped 1v1. */
export function arenaHoopsHref(): string { return physicsHoopsOn() ? `${ARENA_HREF}?sport=hoops` : SHIPPED_ONEVONE_HREF; }
