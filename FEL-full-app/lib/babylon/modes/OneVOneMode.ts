import { shouldSwatStartLiveBoard } from '../hoops/swatLiveBoard';
import { resolveContactReaction, mountContactReactVaried, type ContactReactMountHandle } from '../hoops/contactReactVaried';
import { mountRimNetFeel, type RimNetFeelHandle } from '../hoops/rimNetFeel';
import { mountHandChangeSmooth, type HandChangeSmoothHandle } from '../anim/handChangeSmooth';
import { selectVisualBodyNode, createVisualFootSlideClamper, createVisualReleaseBlender, type VisualFootSlideClamper, type VisualReleaseBlender } from '../hoops/shotBodyFeel';
import type { RimPlayKind } from '../core/RimPlay';
import { phase6AudioAllowed } from '../audio/phase6/phase6Guard';
import { PlantWeightSynth, plantWeightOn, resolveCourtSurface } from '../audio/phase6/plantWeightSfx';
import { CUT_SQUEAK_IDLE, cutSqueaksOn, playCutSqueak, tickCutSqueak, type CutSqueakState } from '../audio/phase6/cutSqueakSfx';
import { mapRimPlayToAudio, playRimNetOutcome, rimNetSfxOn } from '../audio/phase6/rimNetSfx';
// OneVOneMode v3 — REPLACES the M52 file. The comprehensive upgrade: 1v1
// becomes a full TWO-WAY game with a real ball. Everything from v2 is kept
// (momentum, make-it-take-it, ankle-breakers, body collision, shot variety,
// FIRST TO 11) and four systems land on top:
//   THE BALL FLIES — every jump shot arcs from the release hand to the rim
//     (ShotArc): makes drop through the net, misses clang off the iron and
//     bounce live for the rebound race. No more teleporting results.
//   DRIVE DUNKS — attack the rim at speed with turbo in the tank and the
//     shot button THROWS IT DOWN instead of raising a meter. Do it through
//     a defender parked in the lane and it's a POSTERIZE attempt: flush it
//     and they're on the floor ("POSTERIZED!"), big momentum; get stuffed
//     by the contest and it's a live-ball miss.
//   TURBO — sprint is a resource (drains/regens, re-arms at 25%). Gates
//     dunks so they're earned. HUD shows the tank.
//   REAL DEFENSE — lose the ball (miss + their rebound, a strip, their make
//     under make-it-take-it) and the rival CHECKS UP at the top and DRIVES;
//     you defend. Stay in front and they have to sidestep (the ball crosses
//     over — poke STEAL on it); hold them in front and they pull up from
//     range; time a BLOCK jump (A) on their gather to erase the shot. Your
//     positioning drives their make% exactly like theirs drives yours.
//
// BIOMECH-HOOPS-WAVE1 (2026-09-08) — the dunk contest's body control, ported (SPEC-BIOMECH-HOOPS-WAVE1 G1–G6):
//   G1 facing — a defender's chest stays ON the handler through the slide (both bodies faced their TRAVEL while the slide
//       clip moved them sideways: a sideways-shuffling run); the shooter squares to the rim through the meter, the dunker
//       through the flight (both kept the last dribble heading); every turn is a slew (Biomech.slewYaw), never a snap.
//   G2/G5 — the shared Posture Poses layer (anim/PostureLayer, the dunk's) on BOTH bodies: thoracic / clavicles / head /
//       feet per hoops window (core/HoopsPosture), the chest aimed at the rim (offense) or the handler (defense), the eyes
//       on the iron / the ball; the follow-through is an authored beat held until the arc resolves (the hold used to
//       release 420 ms in and drop into the defensive stance mid-arc); a make celebrates; feet-down after a dunk is the
//       land crouch.
//   G3/G6 — the drive dunk's slam resolves at the IRON (k 0.55 of the flight, the hand at the rim), the make flushes the
//       ball through the net and the miss clanks off the front; it used to release the ball on the feet-down frame from
//       a hand at hip height and leave it floating there until the reset.
//   G4 — a block jump outside the gather says so (JUMPED EARLY), the way the whiffed reach already did.
//
// HOOPS-MOVE-KIT-A (2026-09-08) — the owner's eye: "is the 1-dribble pull-up natural? does a contested drive dunk feel body
// contact? real layups?" (SPEC-HOOPS-MOVE-KIT M1–M3, the pure rules in core/HoopsMoves):
//   M1 the player's shot had NO GATHER — the squeeze stopped the feet on the frame (driveBody skipped while `shooting`) and
//      the jumpshot rose from wherever the body was, at whatever speed (the teleport shot). Now a moving squeeze is a
//      PULL-UP: the plant bleeds the speed over 0.2–0.34 s (≤ 1 m of travel) on the authored gather clip, the ball into both
//      hands, then the rise; a set body rises at once; contested with the stick pulled off the rim it is a STEP-BACK (the
//      rival's own). The meter runs THROUGH the gather (ShotMeter.start(…, gatherSec)): the green is the clip's release frame.
//   M2 the drive dunk's contest was a make% rolled at the squeeze and a scripted parabola THROUGH the defender. Now the
//      contest is a BODY in the flight path (contestDrive): the bump fires where the flying root meets him — hit-stop micro,
//      thud, the flight clock slows (the velocity kill), he is shoved or (a made poster) put on the floor RIGHT THERE; a set
//      body squarely in the lane is a harder finish than a late one. A foul-speed hit on the airborne body (the ContactSystem
//      now knows who is airborne) is an AND-ONE on a make / the ball back on a miss — it used to reset the possession mid-flight.
//   M3 a layup METERED ON THE JUMPSHOT and finished on the dunk launch clip (a two-arm sweep through a T); a floater was a
//      jumper. Now a layup is gathered on the side the drive comes from (left / right authored finishes, the ball in that
//      hand), paced so the top of the hop is the green, a real hop to feet-down; the floater is its own clip on the soft arc.
//
// HOOPS-MOVE-KIT-A amendment (2026-09-08) — the DEFENSE contest package (core/HoopsDefense, D1–D3). The owner: "defense
// must block dunks, shots and layups; strip the ball easier during body collisions; contest without jumping."
//   D1 BLOCK — the rival never blocked anything and never dunked (nothing to swat). Now the AI puts a hand up on my load
//      (aiHandsUp) or jumps to block timed to my green, and blocks a layup / jumper / dunk at the release by aiBlockChance
//      (a hand up inside range, more when set); the ball is knocked LOOSE from my hand (BLOCKED! / SWATTED AT THE RIM!). The
//      rival DUNKS a lane he has beaten (a blow-by: AttackerBrain 'dunk') — a real flight I can SWAT with a timed jump inside
//      range while he is in the air (jumpSwats: REJECTED AT THE RIM!), or take a poster on if he makes it through me.
//   D2 STRIP — a hard body contact opens a 0.4 s window in which the ball is loose in the hands: my poke connects inside it
//      whatever the crossover read says (bumpExposure), and a set AI defender I run into strips me on his roll (aiBumpStrips).
//      A strip knocks the ball LOOSE from the palm (stripBall / the loose ball) — it used to warp the possession to the check.
//   D3 CONTEST NO-JUMP — X HELD is a grounded hand-up (bball_hand_up, verticality): inside 1.6 m facing the shooter it adds
//      contest (groundContest) to the rival's release, and the AI's hand-up adds it to mine; the contest now bites the make
//      chance itself (contestedPct — it used to narrow only the meter) and a strong one ALTERS the release (a higher arc).
//
// ONEVONE-DEFENSE-LOGIC (2026-09-07) — the owner's eye: "we can't play defense, the logic is kinda off, the animations
// need work". Measured on /dev/mode/onevone with a fake pad driving the deny point (scripts/probes/_onevone-defense-probe.mts):
//   (1) the rival's possession was a 2.2 s TIMER (x = sin(t) weave, z lerped to the rim) that ignored the defender — in
//       front of the drive 30–63 % of the frames, the rival still released 0.77–0.86 m from the rim every time; there was
//       no gather, so a block cue never existed (0 A presses on cue in 8 possessions); the poke was a timer read too
//       (exposure = |cos(2.1 t)|) and was 1.0 at t = 0 — a strip was answered by a counter-strip 0.10 s later, 4 of 4;
//   (2) after that steal the ball WARPED BACK TO THE RIVAL: the rival's live dribble (foeCarry) deactivated a frame after
//       the hand-off and, seeing the ball un-parented and un-released, re-attached it to the rival's palm — the
//       "PICKED THEIR POCKET!" banner was followed by "STRIPPED" 1.3 s later and the ball spent that second at
//       (3, 2.6, −2); their miss was ALWAYS "YOUR BOARD" (the race only ran on my possession); their make handed ME the
//       ball (loser's ball, not make-it-take-it); the defence watchdog of the previous possession fired into the next one
//       and forced a release 1.1 s in; the loose ball only stepped on my possession; every foul-speed contact on defence
//       was "FOUL ON YOU" because ContactEvent.a was always the first body added;
//   (3) three owners played the hero's rig (the tree, the A-press jump chain to idle_stand, the shot / dunk plays) and
//       two the rival's (the per-frame run / idle play cut every hit react to a frame; the jumpshot's onEnd chain);
//       the hero's steal had no reach, the block was jump_up → idle_stand, the defensive slide always went left.
// Now: AttackerBrain (BasketballCore) drives the rival — check, drive, sidestep when contained, gather telegraph, blow-by
// on a whiff / an early jump, pull-up when held in front; BasketballAnimTree is the ONE owner of both bodies (beats /
// holds, cut callbacks ignored); giveBall() hands the ball over with both carries off; possessionToken guards every
// timer; make-it-take-it both ways; the board is a race on both ends; the loose ball always steps.

import { defenceHintShown } from '@/lib/ui/defenceHint';   // lane/fel-quality-phase1 T1.9c (hud.shortDefenceHint, ships 0)
import { nerve, standingOf } from '../core/Nerve';
import { PressBuffer } from '../hoops/response/pressBuffer';
import { dunkGatherOn, dunkGatherDone } from '../hoops/response/dunkGather';   // hoops-gather: the drive dunk gathers, then goes up
import { escapeReadOn, escapeLateSec, stepBackRead } from '../hoops/response/escapeRead';   // hoops-gather G3: escapes read the defenders
import { pumpHoldSec, pumpHolding, pumpEndsDribbleOn } from '../hoops/response/pumpHold';   // hoops-gather: the pump keeps the ball while its clip plays   // hoops-p01: the shot press waits out the move (was gameFeel's InputBuffer)
import { tickScuff, scuffPuffScale, scuffVolume, SCUFF_IDLE, type ScuffState } from '../core/ScuffFx';
import { MeshBuilder, Quaternion, TransformNode as BABYLON_TransformNode, Vector3 } from '@babylonjs/core';
import { dressBall } from '../visual/meshyProps';
import type { AbstractMesh, TransformNode } from '@babylonjs/core';
import { type SpawnedCharacter } from '../core/CharacterLibrary';
import { CharacterPipeline } from '../core/characterPipeline';   // suite pass: the sanctioned spawn paths (identity for the player, roster variety for the rival)
import { tintGarmentSlot, SLOT_KEYS, applyProportions } from '../core/playerIdentity';   // …and the rival's jersey (hoops-builder: + the drawn playing height)
import { playBallWorld, playFrameWorld } from '../core/playFramePoint';   // hoops-builder: the ball on a hero drawn at his playing height, read on the standard frame
import { TODAY_RUN, loadRatedTuning, ratedLog, ratedLookScale, ratedSpeedScale, ratedGreenStart, ratedGreenRelease, ratedFinishContest, ratedStealRange, ratedBlocker, ratedRelease, ratedManRead, type RatedRun } from '../hoops/ratedPlay';   // hoops-builder phase B: the hero's ratings (TODAY_TUNING in a rating-free run)
import { neverBindPose } from '../anim/importSanitizer';
import { installSafePlay, SPORT_CLIP } from '../anim/clipRegistry';
import { VenueKit } from '../visual/VenueKit';
import { applyOceanCourt } from '../visual/CourtSurface';
import { mountVenue, type VenueHandle } from '../core/NexusVenue';  // M74
import { BallSim } from '../core/BallPhysics';
import { FreeThrowLine, ftBody, ftIdleInput, FT_STILL } from '../core/FreeThrowLine';   // hoops-shot-content: free throws (the line's own scene half)
import { BankLook, riseClipFor } from '../hoops/shotLooks';
import type { GatherKind } from '../core/HoopsMoves';   // hoops-shot-content: the step-back's release, the bank's look
import { resolveRim, forcedMissProfile } from '../core/RimPhysics';              // the miss meets the iron it earned
import { rimDecides, type RimVerdict } from '../core/RimDecides';   // THE RIM DECIDES (Phase 7): the ring's geometry answers the shot
import { planRimPlay, forcedMakeProfile, maybeAirball, rimPlaySuffix, type RimPlay } from '../core/RimPlay';   // RIM PLAY (2026-09-18): the ball's time on the iron
import { inStance, stanceWish } from '../core/DefensiveStance';   // the slide was cosmetic until now
import { judge, rule, isGoaltending, isGoaltendTouch, paintClock, THREE_SECOND_LIMIT, possessionAfterScore, type ScoringFormat } from '../core/Ref';   // the rules live in the handbook, not in here
import { RIM_HEIGHT_M } from '../core/courtDims';
import {
  CHAIN_IDLE, BASELINE_HANDLE, MOVES_UNLOCKED_GATE, doubleMoveOf, moveDisplayName, pushChain, tickChain, tightness, moveFromContext, gathersIntoShot, moveRate, moveFadeSec,
  resolveHandleMove, SHAKE_RANGE, OFF_THE_HEAD_RANGE, offTheHeadOdds, offTheHeadLoose,
  ANKLE_STUMBLE_CLIP, ANKLE_SLIP_CLIP, ANKLE_BITE,   // (phase 4b: moveClip / flickClip / moveImpulse are the renderer's — anim/handleMotion)
  // bodyRight lives in HoopsMoves with the rest of the body-frame helpers
  type ChainState, type HandleMove,
  hasMove, MOVE_HANDLE, type MoveOutcome,   // the stick's snatchback is gated on the same rating doMove gates on
} from '../core/HandleSystem';   // Street chains x 2K brakes, gated on the handle the PRQ scan earned
import {
  THREAT_IDLE, inTripleThreat, isJabInput, jabBiteOdds, canJab, throwJab, tickThreat, jabBurst, JAB_RANGE,
  type ThreatState,
} from '../core/TripleThreat';   // the stance the half-court game starts from
import {
  dunkKindFor, isContactDunk, posterPlant, posterFall, contactBanner, contactHitStopMs, POSTER_RELEASE_K, apexRead, APEX_RECHECK_K, apexRecheckOn,
} from '../core/ContactDunk';   // dunked ON, not dunked beside
import { ballVsBodies, resolvePickup, bobbleVelocity, boardOutcome, ballOutOfPlay, HOOPS_BALL_BOUNDS, type BodyRef } from '../core/LooseBall';   // and somebody has to go and get it
import { isTipInEligible, tipInMakeChance } from '../core/TipIn';   // HOOPS-10PHASE-2 phase 8: the tip-in
import { attachBallToHand, dunkBallAt, gatherBallToHand, polishDribbleHand, releaseBall } from '../anim/ballRig';
import { dunkMissVelocity, dunkVerdict } from '../core/RimForAll';   // lane/hoops-shot-core: dunks on the rim (clankOffRim retired here)
import { rightHandHoops, rightHandBall, hoopsHand, leftDribbleTwins } from '../anim/hoopsHand';   // HOOPS MOTION phase 3: right-handed on screen
import { requestMove, sizeUpMoveOf, moveSideFor, type HandleHost } from '../anim/handleMotion';   // HOOPS MOTION phase 4b: one renderer for the handle moves
import { findBone } from '../anim/boneLookup';
import { sideAwayFrom, sideOfVector } from '../anim/athleteSide';               // HOOPS MOTION phase 3: the one visual-side helper (phase 4b: a crossing move's side is its end hand's; the bite's is still sideAwayFrom's)
import { mountRimReach, rimReachWeight, type RimReachHandle } from '../anim/rimReach';   // HAND AND RIM (owner, 2026-09-18): the ball hand meets the iron on a game dunk
import { isFinishStyle, planDropStep, planShimmyFade, stickAtRim01, POST_DROP_STICK_MIN, SHIMMY_CONTEST_CUT } from '../core/HoopsMoves';
import { startFlush, stepFlush, type FlushState } from '../core/RimFlush';   // DUNK-FANATIC (2026-09-17): the contest's flush — over the lip, down the axis, out of the net — on the game's dunks
import { RIM_RADIUS } from '../core/RimPhysics';
import { mountPostureLayer, type PostureLayer } from '../anim/PostureLayer';   // BIOMECH-HOOPS-WAVE1: the dunk's Posture Poses, shared
import { mountMotionLayers, type MotionMount } from '../anim/motionLayers';   // HOOPS MOTION phase 3c: the dunk pass's motion layers on both bodies
import { BodyMotion, dynamicPose } from '../core/DynamicPosture';   // the body answers its MOTION, not just its state
import { hoopsPose, HOOPS_INPUT_IDLE, RELEASE_SEC, LAND_SEC, CELEBRATE_SEC, type HoopsPostureInput, type ShotWindow } from '../core/HoopsPosture';
import { slewYaw, yawTo, playFacing, DRIVE_DUNK, driveDunkY } from '../core/Biomech';
// HOOPS KINETIC (owner brief 2026-09-18): the parry-vault, the momentum drift and its ankle-breaker, the footstool board, the drive-by steal.
import { PARRY, parryVaultRead, vaultAt, DRIFT, driftRead, ankleBreak, FOOTSTOOL, footstoolRead, DRIVE_BY, driveByRead } from '../core/HoopsKinetic';
import { FLICK_RETRACT_SEC, StickHandleReader, flickDiagMin, stickMoveFor, ownedStickMove, bufferLive, PAUSE_MAX_SEC, SLIDE_MIN_SPACE_M, pausinWanted, sizeUpClip, sizeUpClipFor, STEPBACK_WINDOW_SEC, type StickGesture } from '../core/StickHandle';
import { PressLatencyProbe, pressDevice, pressTable, type PressChannel } from '../core/PressLatency';   // CO-3: the dev-only press→start probe
import type { HoopsDunk } from '../core/HoopsDunks';   // STICK HANDLE (2026-09-17): the right stick is the dribble stick on the floor (2K17 vocabulary)
import { driveDunkKFor, handForward, handShiftTarget, stepShift, driveDunkPos, hangWanted, hangMayCome, RIM_HANG, rimProtectorJump, rimProtectorSwats, RIM_PROTECT, chestRide, VICTIM_SLIDE, slideStep, type ShowtimeJudge } from '../core/DriveFlight';   // DUNK-FANATIC (2026-09-17): at the iron by the resolve, the rim hang, the rim protector, the chest ride
import { PlayerSlot, LocalInputSource, AISource } from '../core/PlayerSlot';
import { BodyControlSource, MergedControlSource, COURT_BODY } from '@/lib/move/bodyControlSource';   // HOOPS BODY (2026-10-07): 1v1 by body
import { attachNetplay, type NetplayHandle } from '../../net/attach';   // opt-in: ?net=<room>, same shape as ?agent=1
import type { PlayHooks } from '../../net/play';   // lane/online-play: one shared game
import { SideBySide, sideBySideRequested } from '@/lib/hoops/sideBySide';   // lane/hoops-online: two players, one screen (?sbs=1)
import { HumanAttacker } from '@/lib/hoops/humanAttacker';   // lane/hoops-online: P2's offence through the rival's decision seam
import type { Intent } from '../core/PlayerSlot';
import { AgentControlSource } from '../core/AgentControlSource';  // M69: intent play under ?agent=1
import { agentBridge } from '../core/AgentBridge';
import {
  DribbleController, ShotMeter, DefenderBrain, contestLevel, clampToHalfCourt, isThree,
  resolveBodyCollision, classifyShot, ANKLE_BREAK_STUN_SEC,
  TurboMeter, ShotArc, checkDriveDunk, checkBlock, BLOCK_RANGE, DUNK_PCT,
  STEAL_EXPOSURE_MIN, AttackerBrain, RIVAL_DRIVE_SPEED, DUNK_RANGE, rivalShotPct, distXZ, HAND_UP_SEC,
  SHOT_QUALITY_PCT, type ShotQuality, type ShotContext, type PostShot, type ShotStyle, BODY_STANDOFF, type RivalShotLook, GATHER_SEC } from '../core/BasketballCore';
import { DribbleStateMachine, syncedShotSpeed } from '../core/BallHandling';   // (hoops-shot-content: the release frame of the clip that plays is read in hoops/shotLooks.riseClipFor)
import { refuse } from '../core/Refusal';   // MECHANICS PASS: a press that cannot act is answered
import { ContactSystem, HARD_CONTACT_SPEED, FOUL_CLOSING_SPEED } from '../core/ContactSystem';
import { HardHitDebounce } from './hardHitDebounce';
import { pickHoopsDunk, dunkSpeedRatio, PAUSIN_DUNK, POWER as DUNK_POWER, TOMAHAWK as DUNK_TOMAHAWK, STANDING as DUNK_TWO_HAND } from '../core/HoopsDunks';
import { pickEntry, entryPace, entryFade, maxEntryBefore, shotEntryMatchOn } from '../anim/entryMatch';   // lane/game-shots: a shot clip entered where it matches the body (hoops.shotEntryMatch)
import { selectShot, shotSelectOn, contestSideK, frontCosOf, contestBiteFactor, shotTypeGreen, RunUp, runUpFamily, type Side as ShotSide } from '../hoops/shotSelect';   // lane/game-shots: shots fit the moment (group "Hoops · shots")
import { comboDunkOn, comboDunkThen, comboDunkPick, gatherEnd } from '../core/ComboFinish';   // hoops-gather G4: the euro / the hop into a dunk
import { trickFromFlick, trickWindow, judgeFlick, STICK_TRICK, CONTACT_TRICK_BONUS } from '../core/DunkTrickStick';
import {   // HOOPS-MOVE-KIT-A (2026-09-08): the gather, the finish kit, the drive contest
  planGather, gatherWish, gatherLabel, gatherTravel, stickBack01, STEPBACK_STICK_BACK_MIN, type GatherPlan,
  pickLayupSide, planFinish, finishHopY, finishStride, FINISH_LABEL, FINISH_RELEASE_KEY_SEC, type FinishPlan, type FinishStyle,
  contestDrive, bumpShove, BUMP_SLOW, BUMP_SLOW_SEC, type DriveContest } from '../core/HoopsMoves';
import {   // HOOPS-MOVE-KIT-B (2026-09-08): the post kit — M4 the fade, M5 the hook, M6 the spin
  canPostUp, postYaw, postWish, postFadeAway, POST_FADE_STICK_MIN, fadeDrift,
  pickHookSide, hookShield,
  planSpin, spinYaw, spinPos, spinOffContact, postSpinSide, SPIN_ARM_SEC, SPIN_BEAT_K, SPIN_EXIT_SPEED, SPIN_STUN_SEC, SPIN_TRIGGER_RANGE, SPIN_COOLDOWN_SEC, type SpinPlan,
} from '../core/HoopsMoves';
import {   // HOOPS-MOVE-KIT-B wave 2 (2026-09-08): M7 the running hook, M8 the pump + step-through, M9 the pivot,
  // M10 the floater over length, M11 the reverse, M12 the glass, M13 the hop step, M14 the euro
  runningHook, HOOK_ON_ME, isPumpFake, planStepThrough, PUMP_MAX_SEC, STEP_THROUGH_SEC, PUMP_BITE_RANGE, PUMP_BITE_CHANCE, PUMP_BITE_STUN,
  pivotFrom, planPivot, pivotFreeFoot, PIVOT_MAX_SPEED,
  rimProtected, isReverseFinish, reverseSide,
  inBankBand, bankPoint, BANK_PCT_BONUS,
  planHopStep, HOP_RANGE, planEuro, euroSell, euroAvailable,
} from '../core/HoopsMoves';
import {   // HOOPS-MOVE-KIT-A amendment (D1–D3): the defense contest package
  aiBlockChance, bumpExposure, aiBumpStrips, jumpSwats, contestedPct, fatiguePct, alteredApex, aiHandsUp, facingCos,
  AI_BLOCK_JUMP_CHANCE, AI_BLOCK_RANGE,
  contestTag, contestTier, aiShotRead,   // HOOPS-DEPTH S5
  BUMP_STRIP_WINDOW_SEC,   // lane/hoops-def-tell: the AI reach's exposure
  AI_BUMP_STRIP_CHANCE, aiBumpStripChance, bumpStripCooldownMs,   // OV75-1: the bump strip per opponent tier
  SWAT_K_FROM, SWAT_K_TO, HAND_UP_FACING_COS,   // hoops-p02: the swat's flight window, the bump strip's square-up (the hand reads)
  HAND_UP_RANGE,   // lane/ai-defender: the late read's reach
} from '../core/HoopsDefense';
import { AiReachTell, aiReachTellOn, aiReachGate, aiReachStunSec, AI_REACH_COOLDOWN_SEC, type ReachOutcome } from '../core/ReachTell';   // lane/hoops-def-tell (#273 T-A): the AI reach shows before it resolves
import { bodySepOn, capsuleRadius1v1, separateBodies } from '../core/BodySeparation';   // lane/hoops-def-tell (#273 T-C): body separation
import { BOX_OUT_RANGE } from '../core/HoopsOffball';   // HOOPS-MOVE-KIT-A O2: the rival boxes me out on my shot
import { boardBounceOn, boardPick } from '../hoops/rebound';   // hoops-p06 (1v1/3v3 phase 6): the bounce decides the board race, not a die
import { MomentumBus } from '../core/MomentumBus';
import { PlayerStateMachine } from '../core/PlayerStateMachine';   // HOOPS-10PHASE-2 phase 4: the explicit idle/dribble/gather/shoot/pass/dunk/land state, published read-only
import { BasketballAnimTree, chargeBody, FootPlant } from '../anim/basketballTree';
import { MoveLegs } from '../anim/moveLegs';   // H2: the legs keep running under a handle move
import { HipSteer } from '../anim/hipSteer';   // hoops-p05: on defence the hero's pelvis turns toward his travel (the chest stays on the man)
import { MoveDip } from '../anim/moveDip';   // hoops-dip
import { LocoAccent, accentState } from '../anim/locoAccent';   // hoops-dip movement pass
import { HandlerRest } from './handlerRest';   // lane/h3-handler (#312 port): the eyes on the defender, the protect's turn / sink / guard
import { JumperRise } from '../core/JumperHop';   // lane/h3-handler (#314 port): the jump shot's hop timed to the release, the hang
import { FootGlide } from '../anim/footGlide';   // hoops-dip movement pass
import { mountAnimPolish, type AnimPolishHandle } from '../anim/animPolish';   // lane/anim-polish (owner 2026-12-07)
import { mountMovingNet, type MovingNetHandle } from '../hoops/courtPhysical';   // lane/hoops-anim: the moving net
import { mountPopGuard, type PopGuardHandle } from '../anim/hoopsAnimFix';   // lane/hoops-anim: the pop guard
import { DrawnFacing } from '../core/DrawnFacing';   // hoops-dip movement pass
import { AiMover, AI_SPRINT_X } from '../core/AiMovement';
import { aiDefenderTier, aiRecoverOn, aiRecoverBurstX, aiRecoverLeadSec, aiCutoffLeadSec, aiBlockLeanM, aiChaseJumpOn, aiChaseMinLeadSec, aiHabitReadOn, chaseJumpAtSec, HabitBook, habitKey, readsHabit, type DefenderRecovery } from '../hoops/aiDefender';   // lane/ai-defender: the 1v1 rival who defends
import { stepStrongHand, STRONG_HAND_IDLE, STRONG_HAND_RETURNS, type StrongHandState } from '../core/StrongHand';   // H2d (plan §3.8)
import { PlayerGuardHand, ComboFlow, comboBanner, leftMoveTwins, spinClipFor } from './hoopsFlow';   // hoops-moves (owner 10-20): the outside hand when guarded, the combo window, the left-hand spin
import { hopOnDoubleTap, tapReleaseHeld, skipAvailable, skipAwaySide, planSkipGather, hopThen, hopReleaseOnButtonUp, hopAutoReleaseNow, HOP_AUTO_QUALITY, type DoubleTapRead, type HopRelease } from '../core/FinishFootwork';   // H2e: the double-tap hop, the skip gather
import { familyFromStick, FAMILY_PICK_K, CONTEST_TRICK, contestTricksOn, trickPctFor, putbackDunkOn, PUTBACK_DUNK } from '../core/GameDunks';   // H2e: more dunks
import { retreatFrom, shadeToward, lungeFor, lungesOn, standUpOn, reactionWish, stepReaction, reactClip, readBeatMs, type DefReaction, type DefReadGeometry } from '../core/DefenderReact';   // H2c: the rival reads the fakes   // HOOPS MOTION phase 3b: the rival moves with the hero's weight (accel 26 / decel 34), sprint honoured
import { mountBallCarry, type BallCarry } from '../anim/ballCarry';
import { rightHandDunks, dunkHandPass } from '../anim/dunkHand';   // DUNK MOTION phase 11: right-handed game dunks
import { SoundKit } from '../audio/SoundKit';
import { glassKissSound, driftSound } from '../audio/hoopsSfx';   // hoops-items: the backboard kiss, the drift's squeak, the quiet throw
import { ModeMic } from '../audio/mic/ModeMic';   // THE MIC (2026-09-24): the court's MC, the sidekick, the crowd and the rival, on the mic
import { dunkStingers } from '../audio/mic/names';
import { HOOPERS } from '../audio/mic/cast';
import type { MicEvent } from '../audio/mic/MicDirector';
import { EffectsKit, applyTrail, type TrailLevel } from '../visual/EffectsKit';
import { steadyPass } from '../anim/steadyPass';
import { retreatFor, closeoutFor, defendRunFor, approachFor, stepRouteOn, setModeDefenceFeet, DEF_FEET_1V1_ON, setModeSlideSteps, slideStepsOn } from '../anim/basketballTree';
import { applyInertialBlend } from '../anim/inertialize';   // AF-1: inertial clip transitions, behind the anim.inertial knob (default off)
/** H2c (dev log): the defender states the stepping pass added or re-routed. */
const H2C_STEP_STATES: ReadonlySet<string> = new Set(['defend_run', 'defend_run_right', 'run', 'closeout']);   // DEFENSE-LOOK (2026-09-17)
import { EvoCourt, readFormPick, formedRun } from '../hoops/evoCourt';   // lane/hoops-powers: the forms, the evolutions and the rule card (one court a run)
import { readRuleCardsPick } from '../hoops/ruleCards';
import { evoMomentum, evoSpeed, POWERS } from '../hoops/evolutions';
import { mountPlayerRing, type PlayerRingHandle } from '../visual/PlayerRing';   // PLAYER RING (2026-09-17): stamina at the feet, the creator glyph over the head
import { readPlayerIcon } from '../visual/playerIcon';
import { netExitVelocity, netExitKindOf, netExitMph, type NetExitKind } from '../core/NetExit';   // NET EXIT (2026-09-17)
import { flyFromHere, jabStillOn } from '../hoops/standDunk';   // lane/rig-dunk-release (hoops.standDunkHolds)
import { slamLipPace, slamPlayBall, slamReach } from '../hoops/slamOver';   // lane/hoops-p4-fix
import { dunkNetMps, holdSlamBounce, madeBallExit, slamLeftNet } from '../hoops/madeBallWay';   // lane/rig-bar-drop: a dunked ball passes the body under the ring (hoops.madeBallClear)
import { SHOWTIME_FLUSH_K, SHOWTIME_GOOD_K, showtimeAsked, pickShowtime, judgeShowtime, showtimeMeterT, posterRide, SHOWTIME_FLIGHT_MS, SHOWTIME_HANG_FROM, SHOWTIME_HANG_TO, SHOWTIME_HANG_SCALE, SHOWTIME_DEADLINE_K, SHOWTIME_PCT } from '../core/ShowtimeDunk';   // SHOWTIME (2026-09-17)
import type { ParticleSystem } from '@babylonjs/core';   // suite pass: the hot hand's shot trails (the dunk contest's ball trail, on the game)
import { mountHandleFx, type HandleFx } from '../court/mount/handleFx';   // hoops-defense-fx (2026-10-20): the handle's squeak, slap, rumble, punch and ooh
import { mountHoopsCourt, type HoopsCourt } from '../court/mount/hoopsCourt';   // vis-hoops-court (2026-10-14): the broadcast, the scuffs and the dusk
import { replaySkipOn } from '../core/replaySkip';   // hoops-flow (owner 2026-11-12): any press skips the replay (knob hoops.replaySkipOn)
import { HoopJuice } from '../visual/HoopJuice';   // A+ P0: the hoop answers the make (shared with Dunk; Meshy never scaled)
import { mountShotMeter3D, type ShotMeter3DHandle } from '../visual/ShotMeter3D';   // THE SHOT METER (owner, 2026-09-18): the 2K bar beside the shooter's head
import { assertSpawned } from '../core/FrameGuard';
import type { ModeContext, ModeDefinition, HudValue, BodyView } from '../core/ModeHarness';
import type { BodyEvent } from '@/lib/pose/BodyReader';
import type { FelInput } from '../core/InputBus';
import { DUNK_CONFIG as SHARED_CFG } from './modeConfigs';
import { distanceGreenFactor, perfectHud, releaseGradeLabel } from '../core/ShotWindow';   // lane/hoops-shot-core
import { PlayerShotClock, playerShotClockSec } from '../core/ShotClock';   // lane/hoops-shot-core
import { runTier, profileFor } from '../core/Difficulty';   // IMPROVE (2026-10-06) #2 + QA #259/#262: the OPPONENT pick, PRO on a staked / head-to-head run (every mode reads runTier)
import { ReactiveDefender } from '../hoops/reaction';   // lane/hoops-round2 HOP-02: the rival defender reacts late by tier (420 / 220 / 120 ms)
import { aiReactMs } from '../hoops/reaction';   // hoops-p02: the AI's block jump is never before it could have read my shot
import { RivalKit, rivalKitOn, KIT_RENDER, type KitMove } from '../hoops/rivalOffense';   // hoops-p03 (1v1/3v3 phase 3): the rival's move kit and reads
import { jumperPace, finishPace, jumperFromRiseOn } from '../hoops/releaseTiming';   // hoops-p04: the rival's shot leaves on the clip's release; the hero's rise skips the load
import { riseStartOf, variantFor } from '../anim/opponentMotion';   // hoops-p04; hoops-p05: the capture a loop really plays (the defensive beats' legs)
import { blockDiceOn, meetsRelease, releaseFrom, handOnBall, deflect, aiBlockJumpAtSec, aiBlockLeadSec, type Blocker, type P3 } from '../hoops/blocks';   // hoops-p02 (1v1/3v3 phase 2): the hand meets the ball, for everyone
import { closingSpeed } from '../hoops/contest';   // hoops-p02: one contest model for every shooter
import { shotReport } from '../hoops/shotReport';   // PASS-1: one shot report — every release site's contest read goes through it
import { skillShotOn, aiSharedShotOn, greenScaleFor, moveReadOn, readTheMan, manReadFrom, pressFloored, gatherCloseoutOn, isJumpShot, type ManRead } from '../hoops/rulebook';   // hoops-p09: one rulebook (shots, moves, the closeout, the press floor)
import { bigPlay, resetBigPlays, type BigPlayKind } from '../core/bigPlay';   // lane/cam-impact: slow-mo + a phone buzz on the biggest plays (hoops.bigPlaySlowMo)
import { slowScale } from '../core/gameFeel';   // lane/cam-impact: the big play's slow beat reaches the dunk flights' real-time clock too
import { warmCourtShaders } from '../hoops/shaderWarm';   // lane/cam-impact: the court's shaders compiled at load, not mid-play (perf.hoopsShaderWarm)
import { heroSkillVerdict, rimFromRelease, aiRelease, missShapeFor } from '../core/SharedShot';   // hoops-p09: one shot model for every shooter
import { rivalChaseTarget, ChaseAround } from '../hoops/boardChase';   // hoops-play: the 1v1 rival goes and gets a loose ball (3v3's rule)   // (+ improve-hoops-2 4b: round a body in his line)
import { makeBeatHoldsShot, spinCutNow } from '../hoops/oneRule';   // lane/improve-hoops-2 phase 4: the make beat holds the shot; the spin's shot rule
import { stealDiceOn, aiStripLands, myStripHandOk, myBumpOpens } from '../hoops/steals';   // hoops-p02: the AI's strip is a hand on the ball; hoops-play: mine too
import { Whistle } from '../hoops/whistle';   // lane/rig-bar-whistle: from the whistle to the hand-over nothing starts, and nobody loses the ball in the air
import { flightYaw } from '../hoops/dunkTurn';   // lane/rig-bar-turn: a dunker keeps looking the way he took off (hoops.dunkNoTurn)
import { HandCheckPlay } from '../hoops/handCheck';   // lane/hoops-round2 HOP-04: hand-checks, too many = a foul
import { mountContactPoses } from '../hoops/contactPoses';   // lane/hoops-round2 HOP-04: forearm on hip, arm bar, chest in (drawn only)
import type { AmbientHandle } from '../visual/EffectsKit';
import { StickFrame } from '../core/StickFrame';   // lane/move-feel-2: a held stick keeps its court frame
import { retreatScreenOn } from '../core/HoopsStick';   // lane/touch-2k: "right runs right" (the backpedal read by screen direction)
import { uprightCalloutSpot } from '../ui/uprightCallout';
import { DriftPress } from '../ui/threesDeck';   // lane/touch-fix-1: the L2 press a drift used does not plant (the 3v3's own rule)
import { oneVOneDeckFor, deckContextOn } from '../ui/touch2k';   // lane/touch-2k: the touch deck's labels follow the play
import { feel } from '../../feel-panel/feel';   // lane/hoops-cam: the camera knob
import { ONEVONE_CAM, cam2kHighOn, HIGH_OWN_REACH_M, HIGH_OWN_BALL_M, type CourtFrame, type HighFrame, type P3 as HighP3, type P2 } from '../core/HighSidelineCam';   // lane/hoops-cam: the high sideline view
import type { CameraDirector } from '../core/CameraDirector';
import { loadMarks } from '../core/loadMarks';   // lane/improve-hoops phase 3: the load's stages (logging only)
import {   // IMPROVE (2026-10-06) #1 #2 #3 #4 #10: the pure rules (onevoneRules.test)
  ONEVONE_TIER, attackerPatience, winRule, gameWinner, onePointAway, winBy2Requested, readWinBy2Pick, type WinRule,
  hintFor, hintSwap, pushPip, emptyBox, hintDeviceFor, type HintDevice,
} from './onevoneRules';
import { camFlipOn, camDunkHoldOn } from '../core/CameraDirector';   // CAM-2 / CAM-4 switches, off by default
import { perfLiveSource } from '@/lib/performance-grade/live';   // lane/perf-grade: the Performance Grade's live tally (read by the HUD chip and the end card)

/** Exported so hoop-alignment-tests can check it against the venue's hoop. */
export const RIM = new Vector3(0, RIM_HEIGHT_M, -0.6);
/** The rim's point on the floor — what a drive's range is measured against (see the checkDriveDunk call). */
const RIM_FLOOR = new Vector3(RIM.x, 0, RIM.z);
/** HOOPS-MOVE-KIT-B M12: the backboard hangs behind the ring and faces the court (+z) — the square's own direction. */
const BOARD_NORMAL = new Vector3(0, 0, 1);
const TARGET_SCORE = 11;
/** lane/hoops-powers: the game's base target — the rule card can move it; the closure's own `TARGET_SCORE` is this run's, set at the tip. */
const BASE_TARGET = TARGET_SCORE;
/**
 * Score and you keep it — classic 1-on-1, both ways.
 *
 * DECLARED alongside 3v3's `alternating` (FIBA 3x3), because the two modes answering the most basic
 * question in a half-court game differently used to be an accident of where each one happened to call
 * `startDefense` / `opponentPossession`, rather than a decision. The ref answers it now.
 */
const FORMAT: ScoringFormat = 'make_it_take_it';
// FORMAT FIX: scoring used to be "1pt inside a 4.2-unit paint radius, 2pts
// anywhere past it, no matter how far" — a made shot was never worth 3, and
// a layup was worth LESS than a jumper, which is backwards from every real
// basketball convention (NBA 2K's stated benchmark included). Paint and
// mid-range shots are both a normal 2, and only shots beyond a real
// 3-point arc distance score 3 — reachable inside the mode's half-court
// movement bounds (clampToHalfCourt goes out to depth 14.5, width 7.2).
// The arc is NOT a circle. This was a flat 6.7m radius — the same mistake 3PT
// shipped as its D1 and 3v3 repeated, all three independently, because the real
// line lived inside ThreePointMode instead of the shared basketball core. It is
// 6.71m in the corners and 7.24m at the top, and that gap is the shot selection.
// isThree() answers it per angle.
/** Metres of rebound advantage for holding BOX OUT — worth a body length. */
/** How long the spin's exit keeps your feet set for a shot. Short: it is a reward for the move, not a
 *  free permanent gather. */
const SPIN_GATHER_SEC = 0.45;

/** The paint, as a floor radius from the ring — the ref's three-second clock runs inside it.
 *  A real key is ~4.9 m deep and 4.9 m wide measured from the baseline, so the ring sits well inside it;
 *  2.6 m was tighter than any actual lane and a defender's body denies that ground anyway (measured: a
 *  handler walking at the ring was held at 3.19 m and never entered). 3.6 m is the honest half-court key. */
const PAINT_RADIUS = 3.6;
const BOX_OUT_EDGE = 1.6;
/** How much a board is decided by the bounce rather than by position. */
const REBOUND_JITTER = 2.6;
/** My possession: I take it back to the top, the rival sets 3 m in. */
// QA P1-07 (2026-09-27): the rival set up at x 0, dead in line behind the ball handler from the camera at his back, so the
// first frame read as one body with two heads. He sets 0.9 m off the line (still 3 m in, between the ball and the rim).
const MY_SPAWN = new Vector3(0, 0, 5), FOE_SPAWN = new Vector3(0.9, 0, 2);
/** Their possession: the CHECK. The rival checks up beyond the arc (top 7.24 m → z 6.64); I set 2 m inside him. */
const CHECK_FOE = new Vector3(0, 0, 9.2), CHECK_ME = new Vector3(0, 0, 7.2);
/** A poke's reach. Body collision holds two players ~1.1 m apart; 1.2 sat ON the standoff and flickered. */
/** The lines themselves — the same box clampToHalfCourt holds bodies inside. */
const COURT_HALF_WIDTH = 7.2, COURT_DEPTH = 14.5;
/** lane/hoops-cam (owner 2026-11-21): the half court the high sideline view frames — the rim, the long axis out to the half-court
 *  line (+z), and the sideline the eye stands off (+x). HighSidelineCam.test.ts carries a copy (COURT). */
export const ONEVONE_CAM_COURT: CourtFrame = { rimX: RIM.x, rimZ: RIM.z, axisX: 0, axisZ: 1, side: 1 };
/** How close to the line counts as ON it (the clamp parks you exactly there, so this is a touch of slack). */
const OOB_EPSILON = 0.08;
/** …and how long you have to keep pushing at it before it is a call, so a bump into the line is not a turnover. */
const OOB_GRACE_SEC = 0.35;
const STEAL_RANGE = 1.6;
/** How long the feet have to be planted before a charge can be drawn — a charge is arriving early, not colliding. */
/** A reach that ARRIVES on the handler at this speed is a foul; slower than this it is a whiff at thin air. */
const REACH_FOUL_SPEED = 1.6;
const CHARGE_SET_SEC = 0.18;
/**
 * Inside this of a planted defender is CONTACT; past it he went round you.
 *
 * Anchored to BODY_STANDOFF rather than picked: two bodies cannot be closer than 1.10 m (resolveBodyCollision
 * pushes them apart at radius*2), so the old 1.15 asked for a gap the physics forbids — measured live, a plant
 * held for 7.7 s never saw the driver inside 1.30 m and no charge was ever drawn. "He arrived at the body you
 * planted" is a chest-to-chest arrival at the standoff, plus room for the frame he arrives on.
 */
const CHARGE_RANGE = BODY_STANDOFF + 0.5;
const REACH_COOLDOWN_SEC = 0.4;          // a reach is a commitment, not a mash
const REACH_WHIFF_STUN_SEC = 0.45;       // a whiffed reach costs your feet
const JUMP_SEC = 0.75;                   // the contest jump's clock (physics lands the body)
const STANDING_GATHER_MS = 220;          // DEFENSE-LOOK: the two-foot squat before a standing dunk's flight
const JUMP_VY = 3.0;                     // m/s — ~0.46 m apex, 0.6 s of air
const JUMPER_HOP_APEX = 0.30;            // DEFENSE-LOOK: a jump shot leaves the floor — the root rides this arc through the rise and lands after the release
/** BIOMECH-HOOPS-WAVE1: the facing slew (rad/s) — a turn, never a snap; the shooter / dunker eases onto the rim at this rate. */
const FACE_RATE = 10, FACE_RIM_RATE = 6;
/** A defender inside this range of the handler keeps his chest on him (beyond it he runs to his spot, facing the travel). */
const DEFEND_FACE_RANGE = 6;
// IMPROVE (2026-10-06) #1: the always-on wall of controls (HINT_OFFENCE / HINT_DEFENCE, ~1,100 characters re-sent every possession and
// drawn by nobody — the host never rendered `hint`) is gone. The hint is ONE line for the state the player is in (onevoneRules hintFor,
// tickHint below), and the full lists (CONTROLS_OFFENCE / CONTROLS_DEFENCE) are on the pause screen. The SPRINT-to-DUNK / ease-off-to-
// LAY-IT-IN choice the old line carried is the near-rim line.

type Possession = 'mine' | 'defense';
/** Their possession: the check, the drive (incl. sidestep / blow-by / gather), the shot in the air, over. */
type DefensePhase = 'check' | 'drive' | 'shot' | 'over';

export const OneVOneMode: ModeDefinition = (() => {
  // THE SQUEEZE THAT ARRIVED MID-ANIMATION (2026-09-20). The shot gate reads `actionHeld`, which exists only while
  // the button is down: press SQUARE during a spin, a dunk or a running jumper and the gate refuses on that frame,
  // and by the time the body is free the press has been released and forgotten. Holding works; TAPPING does not, and
  // tapping is what people do. Same fault the combat pass measured in StrikeController — a press with nowhere to
  // wait — and the fix is one this codebase already owns: gameFeel's InputBuffer.
  //
  // 400 ms rather than the class default of 140, for the reason the strike queue is 400: the wait has to outlive the
  // thing it waits for. A spin or a dunk approach runs several hundred milliseconds, and a window that expires first
  // only ever serves presses that were nearly free anyway.
  // hoops-p01 (measured): a flat 400 ms died inside a spin (a tap 0.1 s in waits ~0.55 s) — the buffer now lives through the lock, then
  // 220 ms after it clears (BUFFER_AFTER_CLEAR_MS, the right stick's rule; hoops/response/pressBuffer)
  const shotBuffer = new PressBuffer();
  let me: SpawnedCharacter, foe: SpawnedCharacter, ball: AbstractMesh, ballSim: BallSim;
  let onevoneVenue: VenueHandle | null = null;  // M74
  let meSlot: PlayerSlot, foeSlot: PlayerSlot, localSource: LocalInputSource;
  // CO-3 (HOOPS-CONTROLS-OPT): press→start per action and device, dev only — read it with __FEL_DEV__.hoopsLatency or scene.metadata.hoopsLatency
  const latency = process.env.NODE_ENV === 'development' ? new PressLatencyProbe() : null;
  function latStart(channel: PressChannel, action: string): void {
    const s = latency?.start(channel, action, performance.now());
    if (s) console.info(`[1V1-LAT] ${s.action} ${s.device} ${s.frames} frames ${s.ms.toFixed(0)} ms`);
  }
  let bodyCtl: BodyControlSource | null = null;   // HOOPS BODY: the body's half of the hero's source (merged with the pad's)
  /** Null unless ?net=<room> and NEXT_PUBLIC_NETD_URL are both present. */
  let net: NetplayHandle | null = null;
  /** lane/hoops-online SIDE BY SIDE: null unless ?sbs=1 (lib/hoops/sideBySide). P2 drives the rival: his defence off his own buttons,
   *  his offence through `sbsAttacker` (the AttackerBrain's delegate seam). */
  let sbs: SideBySide | null = null;
  let sbsAttacker: HumanAttacker | null = null;
  /** Two humans on the court right now (Side by Side, P2 seated, the game tipped off). */
  const h2h = (): boolean => !!sbs?.headToHead;
  /** lane/online-play: what the shared game (lib/net/play.ts) needs from this mode. */
  const netHooks: PlayHooks = {
    cast: () => (me && foe && ball ? { bodies: [me.root, foe.root], loose: [ball] } : null),
    localIntent: (dt) => { meSlot?.poll(dt); return meSlot.intent; },
    takeOver: (score, _why, _hud, ctx) => {   // my ball now (theirs went over, or their page left): the check-up, with the score as it stands
      myScore = score.mine; foeScore = score.theirs;
      ctx.setHud({ score: myScore, foeScore });
      resetPositions();
    },
    scores: () => ({ mine: myScore, theirs: foeScore }),
  };
  let meDribble: DribbleController;
  let meDribbleSM: DribbleStateMachine;
  let steadyOff: (() => void) | null = null;   // lane/hoops-steps-2 (anim/steadyPass)
  let meAnimTree: BasketballAnimTree, foeAnimTree: BasketballAnimTree;
  let meFootPlant: FootPlant;
  let foeFootPlant: FootPlant | null = null; let foeWasPlanting = false;   // HOOPS MOTION phase 3b: the rival's plant-and-cut pins a foot too
  let meCarry: BallCarry | null = null, foeCarry: BallCarry | null = null;   // live dribble (ball off the palm)
  const meRunUp = new RunUp();   // lane/game-shots: metres of run-up at pace (dunks by run-up)
  /** lane/game-shots: the squeeze's situation for hoops/shotSelect (plain numbers off the bodies). */
  const shotSituation = (defenderPos: Vector3 | null, contest: number, mx: number, my: number) => ({
    shooter: me.root.position, rimFloor: RIM_FLOOR, courtOut: BOARD_NORMAL, vel: meDribble.vel, defender: defenderPos, contest,
    stick: { x: mx, z: -my }, ballHand: (meCarry?.active && meCarry.hand === 'Left' ? 'left' : 'right') as ShotSide,
  });
  /** lane/game-shots: where a shot clip is entered (anim/entryMatch) — a clip whose KEY (seconds into it at speed 1) must land `keySec`
   *  after the start; `keepShare` of the clip before the key is never skipped — and the crossfade it gets. null = the knob off (from the
   *  first key at 0.06 s, as before); speedRatio null = from the first key at the caller's own pace. */
  let finishEntrySr = 0;   // a finish entered late runs faster to its release key, then this pace again (its landing on feet-down)
  const shotEntry = (clip: string, keyInClipSec: number | null, keySec: number, keepShare: number): { from01: number; speedRatio: number | null; fadeSec: number } | null => {
    if (!shotEntryMatchOn()) return null;
    const g = me.animator.groupFor(clip); const lenSec = me.animator.durationOf(clip) ?? 0;
    if (!g || !(lenSec > 0) || !(keySec > 0)) return null;
    const key = keyInClipSec ?? lenSec;
    const cur = me.animator.currentGroup;
    const prev = cur && cur !== g ? { group: cur, frame: me.animator.currentFrame, step: ((cur.targetedAnimations[0]?.animation.framePerSecond ?? 60) / 60) * Math.abs(cur.speedRatio || 1) } : null;
    const pick = pickEntry(g, maxEntryBefore(lenSec, key, keepShare), prev);
    console.info(`[1V1-ENTRY] ${clip} from ${pick.from01.toFixed(2)} pose ${pick.cost0.toFixed(1)} -> ${pick.cost.toFixed(1)} deg (${pick.bones} bones) fade ${entryFade(pick.cost).toFixed(3)} s`);
    return { from01: pick.from01, speedRatio: pick.from01 > 0 ? entryPace(lenSec, key, keySec, pick.from01) : null, fadeSec: entryFade(pick.cost) };
  };
  let meReach: RimReachHandle | null = null, foeReach: RimReachHandle | null = null;   // HAND AND RIM: the dunk's hand onto the ring
  let wasPlanting = false;
  const p6PlantSynth = new PlantWeightSynth();
  let p6CutState: CutSqueakState = { ...CUT_SQUEAK_IDLE };
  let p6Location: string | undefined = undefined;
  let p6MyStreak = 0;
  let shotMeter: ShotMeter;
  let turbo: TurboMeter;
  // MECHANICS PASS (2026-09-15): TURBO (RT) was silent half the time — held while standing still or with an empty tank, the
  // body simply did not sprint. The press edge is answered with why.
  let sprintWas = false;
  function answerSprint(ctx: ModeContext, sprint: boolean, moving: boolean): void {
    if (sprint && !sprintWas) {
      // (sprint is the stick pushed past 0.85 — PlayerSlot — so the edge is a full push, not a button; only the empty tank needs words)
      if (turbo.t01 < 0.05) refuse(ctx, 'TURBO EMPTY');
      else if (!moving) refuse(ctx, 'TURBO NEEDS A DIRECTION');
    }
    sprintWas = sprint;
  }
  let arc: ShotArc;
  let arcPoints = 0, arcLabel = '';
  let myJumperQuality: ShotQuality = 'good';   // HOOPS-10PHASE-2 phase 9: 3v3 keeps arcQuality past the release so a
  // perfect splash reads bigger than a good one at the hoop; 1v1 threw the release's own grade away the instant the
  // ball left the hand. Stored here so the make can ask for it, same as 3v3 already does.
  let myScore = 0, foeScore = 0, momentum = 0;
  let shotTrail: ParticleSystem | null = null; let shotTrailLevel: TrailLevel = 'off';   // suite pass: the hot hand's shot trail
  let mbus = new MomentumBus();               // Phase 6: shared Game-Breaker
  /** HOOPS-10PHASE-2 phase 4: the explicit state machine, fed from the SAME booleans below every frame (idle,
   *  dribble, gather, shoot, pass [never fires in 1v1 — no teammate to pass to], dunk, land). Publish-only: the
   *  mode's own booleans stay the single source of truth for behaviour; this names what they already mean. */
  const myStateMachine = new PlayerStateMachine();
  /** Report a highlight and mirror the bus into the HUD momentum meter. */
  function swing(kind: Parameters<MomentumBus['report']>[0]['kind']): void {
    if (kind === 'miss' || kind === 'turnover') micDry++;   // THE MIC: counted before the report, so a fall to cold knows it was earned
    mbus.report({ kind });
    momentum = Math.round(mbus.score01 * 100);
    // lane/hoops-powers: the hero's highlight plays charge the evolutions (a turnover is the rival's steal, a miss his stop)
    if (kind === 'steal') { evoC.play('me', 'steal'); evoC.knock('foe'); }
    else if (kind === 'block') { evoC.play('me', 'block'); evoC.knock('foe'); }
    else if (kind === 'turnover') { evoC.play('foe', 'steal'); evoC.knock('me'); }
    else if (kind === 'miss') evoC.play('foe', 'stop');
  }
  // lane/hoops-powers: THE FORMS, THE EVOLUTIONS AND THE RULE CARD (hoops/evoCourt) — the 3v3's court, one on one: dealt at load, re-dealt
  // at the tip on the same seed; every read returns the game before when the run has none.
  let evoC: EvoCourt = EvoCourt.off('1v1');
  let evoSeedRun: number | undefined;
  let evoRingHex = '', evoTrail = false, evoGreenNow = 1;
  // lane/hoops-powers: this run's target, shadowing the module's base on purpose (the arena guards pin the base)
  let TARGET_SCORE = BASE_TARGET;
  const evoMul = (): number => evoMomentum(mbus.multiplier(), evoC.active('me'));
  let evoCardSaid = false;   // the booth has read this game's rule card
  function evoStart(): void {
    evoCardSaid = false;
    const search = typeof window !== 'undefined' ? window.location.search : '';
    evoC = new EvoCourt({ mode: '1v1', tier: runTier(), search, heroForm: readFormPick(), heroRatings: ratedBase.athlete?.ratings ?? null, heroPosition: ratedBase.athlete?.position ?? null, cardsPicked: readRuleCardsPick(), seed: evoSeedRun });
    evoSeedRun = evoC.seed;
    rated = formedRun(ratedBase, evoC.heroForm, search);
    const q = Number(new URLSearchParams(search).get('handle'));
    if (!(Number.isFinite(q) && q > 0)) handle = rated.tuning.handle;   // the form's Handle lean (?handle= still wins)
    TARGET_SCORE = evoC.target(BASE_TARGET); winCond = winRule(TARGET_SCORE, winCond.winBy2);
    evoRingHex = ''; ring?.setTint?.(null);
    hud({ target: TARGET_SCORE, ...(evoC.hud(true) ?? {}) });
    console.info(`[1V1-EVO] form ${evoC.heroForm} card ${evoC.card?.id ?? 'none'} to ${TARGET_SCORE} evolutions ${evoC.on ? 'on' : 'off'} seed ${evoC.seed}`);
  }
  function evoFrame(ctx: ModeContext, dt: number): void {
    if (evoC.card && !evoCardSaid && mic) { evoCardSaid = true; mic.pbp({ kind: 'rule.card', card: evoC.card.id }); }   // the booth reads the card once
    if (!evoC.on) return;
    if (meSlot?.intent.evolve && !ended) {
      if (evoC.evolve('me')) { SoundKit.play('crowdCheer', { volume: 0.6 }); ctx.camDirector.pulse(0.6, 0.4); ctx.feel?.impact?.(0.35); }
      else if (!evoC.active('me')) refuse(ctx, 'EVOLUTION NOT CHARGED');
    }
    if (h2h()) {   // lane/hoops-online SIDE BY SIDE: P2 drives the rival — his own L3 evolves him, never the AI's read
      evoC.seatHuman('foe');
      if (foeSlot?.intent.evolve && !ended && evoC.evolve('foe')) { SoundKit.play('crowdCheer', { volume: 0.5 }); ctx.camDirector.pulse(0.5, 0.35); }
    }
    const evs = evoC.tick(dt, { offTeam: ended ? null : possession === 'mine' ? 0 : 1, score: [myScore, foeScore], target: TARGET_SCORE, carrier: null, roll: Math.random, streakTier: mbus.tier });
    for (const e of evs) { const line = evoC.banner(e); if (line) bannerFlash(ctx, line, e.kind === 'evolve' ? 1300 : 1000); console.info(`[1V1-EVO] ${e.kind} ${e.id} ${e.power}${e.counter ? ` (${e.counter})` : ''}`); { const pe = evoC.pbpOf(e); if (pe) mic?.pbp(pe); } }   // the booth (lane/hoops-sound's hook)
    const hex = evoC.colorOf('me') ?? '';
    if (hex !== evoRingHex) { evoRingHex = hex; ring?.setTint?.(hex || null); }
    const h = evoC.hud(); if (h) putHud(ctx, h);
  }
  /** The rival's evolution on his release: my guard (MIRROR SKIN, TITAN SHELL), his finish (× FAST TWITCH / TITAN SHELL) and his hand
   *  (APEX SIGHT; his form) as a factor on the mistake. All 1 / + 0 off. */
  function evoRival(style: string, contest: number): { contest: number; mistakeK: number } {
    if (!evoC.on) return { contest, mistakeK: 1 };
    const md = distXZ(me.root.position, foe.root.position), fc = frontCosOf(foe.root.position, RIM_FLOOR, me.root.position);
    const g = evoC.guardAdd([{ id: 'me', distToShooter: md, distToRim: distXZ(me.root.position, RIM_FLOOR) }]);
    if (g.pulledOut) evoC.countered('me', POWERS.titanShell.counterName);
    let c = Math.min(1, contest + g.add), mk = 1;
    if (style === 'layup') {
      const f = evoC.finishK('foe', distXZ(foe.root.position, RIM_FLOOR), { dist: md, frontCos: fc, speed: Math.hypot(meDribble.vel.x, meDribble.vel.z) });
      c = Math.max(0, Math.min(1, c * f.k)); if (f.walled) evoC.countered('foe', POWERS.fastTwitch.counterName);
    } else {
      const r = evoC.aiMistake('foe', 1, c, fc); mk = r.m; if (r.blinded) evoC.countered('foe', POWERS.apexSight.counterName);
    }
    return { contest: c, mistakeK: mk };
  }
  let possession: Possession = 'mine';
  /** Bumped on every possession change — every timer that changes possession checks it (a stale watchdog used to force
   *  the NEXT possession's release 1.1 s in). */
  let possessionToken = 0;
  /** lane/improve-hoops-2 phase 4a: the possession my last make belongs to (hoops/oneRule makeBeatHoldsShot) — while it is still the
   *  live one, the make beat runs and no shot starts. -1: no make beat. Any possession change (the check-up) ends it. */
  let makeBeatToken = -1;
  /** lane/improve-hoops-2 phase 4b: the rival's board chase steps round a body that blocks it (hoops/boardChase ChaseAround). */
  const chaseAround = new ChaseAround();
  const shotClock = new PlayerShotClock(() => playerShotClockSec('1v1', runTier()), (v) => hud({ shotClock: v }));   // lane/hoops-shot-core: ELITE's 12 s shot clock (core/ShotClock)
  let carrying = true, shooting = false, dunking = false;
  const hardHitGate = new HardHitDebounce();   // OV75-2: one contact reaction per bump (per ordered pair)
  /** The ball is live on the floor (a miss, a block) — BallSim owns it, whoever's possession it is. */
  let loose = false;
  /** What the shot earned, recorded at the RELEASE so the iron can answer it when the arc arrives. */
  let shotMiss: { quality01: number; short: number; lateral: number } | null = null;
  /** A live board: the ball is off the iron and nobody has secured it. Bodies must go and get it. */
  let board: { age: number; contestedCalled: boolean; shooter: 'mine' | 'defense' } | null = null;
  /** Seconds I have been standing in the paint with the ball — the ref's three-second clock. */
  let paintSec = 0;
  /** The ball's height last frame, so the ref can tell a ball on the way UP from one on the way DOWN. */
  let prevBallY = 0;
  /** One goaltending call per shot — the test is true for many frames of one falling ball. */
  let goaltendCalled = false;
  let paintWarned = false;   // dev-only: the warning logs once per trip into the paint
  let ended = false;
  // ── IMPROVE (2026-10-06): the onevone items of docs/IMPROVEMENTS-2026-10-05.md that need state ──
  /** #6 #13: the MODE's clock (update() does not run while the game is paused) and the beats queued on it — every possession reset,
   *  banner clear and follow-up that was a wall-clock setTimeout (they fired behind the pause card, and after dispose into disposed
   *  bodies). dispose() empties the queue. */
  let modeClock = 0, bannerUntil = 0;
  const timers: { at: number; fn: () => void }[] = [];
  /** #5: the dunk flights, stepped from update() (they flew on onBeforeRender, through a pause), and their clock: real ms since the
   *  last update — a gap past FLIGHT_GAP_MS (the pause, a stall) counts as one frame of the game's dt. */
  let meFlightTick: ((realMs: number) => void) | null = null, foeFlightTick: ((realMs: number) => void) | null = null;
  let lastUpdateMs = -1;
  const FLIGHT_GAP_MS = 250;
  /** #11: what the host was last told for the keys this mode writes every frame (see putHud). */
  const hudMemo = new Map<string, HudValue>();
  /** #1: the hint shown, since when (mode clock), and in whose possession. */
  let hintShown = '', hintAt = 0, hintPossession: Possession | null = null;
  /** #2: the OPPONENT pick's knobs for this run (PRO until load reads it). */
  let knobs = ONEVONE_TIER.pro;
  /** OV75-1: the bump strip's odds and cooldown for this run's opponent tier — read with `knobs`, once per run, never per frame. */
  let bumpStripChance = AI_BUMP_STRIP_CHANCE, bumpStripCooldown = 2500;
  /** #3: the win condition (first to 11 unless the player picked win-by-2 on the READY screen — onevoneRules.winBy2Requested). */
  let winCond: WinRule = winRule(TARGET_SCORE, false);
  /** #10: the last five graded releases (onevoneRules.pushPip), and #4: my box score for the end card. */
  let pips = '';
  let box = emptyBox();
  /** lane/perf-grade: the grade's own tally (release timing; the run's clock), never in the posted stats. */
  const perfT = { timed: 0, greens: 0, t0: 0 };
  let perfDrop: (() => void) | null = null;
  /** #7 #12 #20: the venue's ambient (the gulls), disposed with the mode. */
  let ambient: AmbientHandle | null = null;
  let foeStunSec = 0;
  /** The rival is on the floor (posterized) — held there by the tree until the stun ends. */
  let foeFloored = false;
  let lookX = 0, lookY = 0;   // R stick → camera look (MODE-STICK-FACE family, 2026-09-07)
  const rStick = new StickHandleReader(); let stickGestures: StickGesture[] = []; let pausedDribble = false; let pausedAt = 0; let stickLockClearAt: number | null = null; let keyBus: { keyRStick: boolean } | null = null;   // H1 H-03/H-04/H-19
  let lastStickMoveAt = -Infinity, sizeUpN = 0, stepbackWindow = 0;   // THE 2K PRO STICK (2026-09-18)
  // HOOPS-10PHASE-2 phase 5: the size-up chain's OWN eaten-press fault — the shot button had exactly this bug
  // (see shotBuffer above) and the fix is the same tool. A flick thrown mid-gather/mid-finish/mid-spin used
  // to just vanish (stickGestures cleared with nothing read); now the last one is held long enough to outlive a
  // short lock, so a size-up chain or an escape thrown a beat early still lands instead of reading as a drop.
  const STICK_MOVE_BUFFER_MS = 220;
  let bufferedGesture: StickGesture | null = null, bufferedGestureAt = -Infinity;
  let postStick = { x: 0, y: 0 }; let stickShot: { side: 'left' | 'right'; shimmy: boolean; started: boolean; shimmied: boolean } | null = null; let shimmyLeft = 0;   // POST HOOK (2K20): in the post the R stick up-left / up-right IS the hook (R2: the shimmy first)   // STICK HANDLE: the dribble stick on the floor
  let currentShot: ShotContext | null = null;
  /** Contest level at shot start — kept so the RESULT banner can say why. */
  let shotContest = 0;
  /** Contest level on the RIVAL's release — so their makes grade your D. */
  let defContest = 0;
  let earlyJumpBannerAt = 0;   // HOOPS-TO-75: debounce the early-jump callout
  /** Defender's closing speed toward the handler (m/s) — a SET defender
   *  doesn't bite on a hesi; only one running at you does. */
  let foeClosingSpeed = 0;
  /** Decaying memory of that closing speed — a defender who JUST sprinted at
   *  you is on their heels for about a second after they arrive. That's the
   *  real 2K bite window: measured live, a press closes in ~0.35s and a pure
   *  "currently closing" test expired before a human (or driver) could pull
   *  the stick. */
  let foeCloseMemory = 0;
  // defense phase state
  let defPhase: DefensePhase = 'over';
  const attacker = new AttackerBrain();
  /** Push the scoreboard into the rival's shot selection. Called wherever a possession starts. */
  // hoops-p03: the rival's MOVE KIT for the tier this run plays (hoops/rivalOffense) — kept across possessions (his memory of what worked
  // on me), rebuilt only when the tier or the knob changes; `hoops.rivalKitOn` 0 = the release's script
  let kitTier: string | null = null;
  const kitTheAttacker = (): void => {
    if (h2h() && sbsAttacker) { if (attacker.kit !== sbsAttacker) { attacker.kit = sbsAttacker; kitTier = 'p2'; } return; }   // lane/hoops-online: P2 attacks
    const want = rivalKitOn() ? runTier() : null; if (want === kitTier) return; kitTier = want; attacker.kit = want ? new RivalKit(want) : null; };
  const nerveTheAttacker = (): void => { attacker.patience = attackerPatience(nerve(rivalStanding()).aggression, knobs); };   // IMPROVE (2026-10-06) #2: × the tier (PRO ×1: the old 1 / max(0.5, aggression))
  let gatherShown = false, stepbackShown = false;
  let riseShown = false;   // hoops-p04: the gather already played his shot's rise (the release beats the follow-through)
  let myJumpAge = Infinity;
  let dunkLabel = '';            // which dunk the drive earned (HoopsDunks) — the banner names it when it lands
  let oobSec = 0;                // how long the carrier has been ON the line, still pushing at it
  let takingCharge = false;      // Circle held on defence — planted, waiting to wear it
  let chargeSetSec = 0;          // how long the feet have been down (a charge is arriving early, not colliding)                 // seconds since my contest jump left the floor
  let meStunSec = 0;                        // whiffed reach costs you your feet
  // HOOPS KINETIC state: LT (the drift modifier), the drift cooldown, the footstool's reach window, the parry vault in flight,
  // my velocity on defense (estimated off the root: the dribble controller only runs my body on offense), the counters
  let ltHeld = false, driftCool = 0, footstoolUntil = 0, vault: { from: Vector3; dir: Vector3; t: number } | null = null;
  const mePrevPos = new Vector3(), meVelEst = new Vector3();
  const kin = { drifts: 0, ankles: 0, parries: 0, footstools: 0, driveBys: 0 };
  const driftPress = new DriftPress();   // lane/touch-fix-1
  const turnDegLog = (v: Vector3, mx: number, my: number): string => { const a = Math.hypot(v.x, v.z), b = Math.hypot(mx, my); return a < 1e-3 || b < 1e-3 ? '0' : ((Math.acos(Math.max(-1, Math.min(1, (v.x * mx + v.z * my) / (a * b)))) * 180) / Math.PI).toFixed(0); };
  function parryVault(ctx: ModeContext): void {
    reachCooldown = REACH_COOLDOWN_SEC; myJumpAge = 0;
    const dir = foe.root.position.subtract(me.root.position); dir.y = 0; dir.normalize();
    vault = { from: me.root.position.clone(), dir, t: 0 };
    meAnimTree.beat('bball_block_reach');
    foeStunSec = PARRY.stunSec; foeAnimTree.beat('bball_contact_react', { fadeSec: 0.08 });
    attacker.noteStolen(); swing('steal'); foeCarry?.update(0, 0, false);
    const from = ballWorld().clone(); releaseBall(ball);
    launchLoose(from, dir.scale(2.2).add(new Vector3(0, 1.2, 0)));   // ahead of the vault: where I land
    defPhase = 'over'; kin.parries++; box.steals++;   // IMPROVE (2026-10-06) #4
    bannerFlash(ctx, 'PARRY-VAULT — STRIPPED!'); SoundKit.play('impact', { pitch: 1.5, volume: 0.5 }); ctx.juice.hitStop(50); ctx.juice.flash('#ffffff', 60); ctx.feel?.impact?.(0.4);
    micSteal();
    console.info('[1V1-KIN] parry-vault');
    later(750, () => resetPositions());
  }
  function driveBySteal(ctx: ModeContext): void {
    reachCooldown = REACH_COOLDOWN_SEC;
    foeStunSec = DRIVE_BY.stunSec; foeAnimTree.beat('bball_contact_react', { fadeSec: 0.08 });
    meAnimTree.beat('bball_steal_reach', { fadeSec: 0.1 });
    attacker.noteStolen(); swing('steal'); foeCarry?.update(0, 0, false);
    const from = ballWorld().clone(); releaseBall(ball);
    const along = meVelEst.clone(); along.y = 0; if (along.lengthSquared() < 1e-3) along.set(0, 0, 1); along.normalize();
    launchLoose(from, along.scale(DRIVE_BY.knockM).add(new Vector3(0, 1.0, 0)));   // knocked down my line, not his
    defPhase = 'over'; kin.driveBys++; box.steals++;   // IMPROVE (2026-10-06) #4
    bannerFlash(ctx, 'DRIVE-BY STEAL!'); SoundKit.play('impact', { pitch: 1.3, volume: 0.45 }); ctx.juice.hitStop(40); ctx.feel?.impact?.(0.35);
    micSteal();
    console.info('[1V1-KIN] drive-by steal');
    later(750, () => resetPositions());
  }
  let reachCooldown = 0;
  /** The shot trigger's last state — the gather sound fires on the way down, once. */
  let contact: ContactSystem | null = null;      // Phase 4: Havok bodies when ready
  // THE SHOT METER (owner, 2026-09-18): the world bar beside the shooter's head + the HUD's green window, fed by the
  // same ShotMeter numbers the release is graded by
  let meter3d: ShotMeter3DHandle | null = null; let hudGreen = '';
  const bankLook = new BankLook();   // hoops-shot-content: the angled set, the glance and the follow-through of a called-glass shot
  let ftLine: FreeThrowLine | null = null;   // hoops-shot-content: the free-throw line — a foul site's continuation runs after the trip
  const ftAfter = (...a: Parameters<FreeThrowLine['after']>): void => { if (ftLine) ftLine.after(...a); else a[2](); };
  let meterJump = false;   // hoops-p09: the meter running is a jump shot's (the closeout on the gather reads it)
  const meterStart = (contest: number, style?: Parameters<ShotMeter['start']>[1], gather?: number): void => {
    contest = ratedFinishContest(contest, style ?? 'jumper', rated.tuning);   // hoops-builder: the Finishing rating (a finish's contest; 1 at 50)
    shotMeter.start(contest, style ?? 'jumper', gather ?? 0); shotMeter.narrowBy(distanceGreenFactor(distXZ(me.root.position, RIM_FLOOR), style ?? 'jumper'));   // lane/hoops-shot-core: distance narrows the green (ShotWindow)
    meterJump = isJumpShot(style ?? 'jumper');   // hoops-p09: the AI closes out on a jump shot's gather
    ratedGreenStart(shotMeter, style ?? 'jumper', rated.tuning);   // hoops-builder: the Shooting rating's green (jump shots; 1 at 50)
    shotMeter.narrowBy(greenScaleFor(style ?? 'jumper', contest));   // hoops-p09: the jump shots' green scale and a finish's contest narrowing (hoops/rulebook; hoops.jumpGreenScale 1 / hoops.skillShotOn 0 = today)
    shotMeter.narrowBy(shotTypeGreen(currentShot && currentShot.style === (style ?? 'jumper') ? currentShot : null) * contestBiteFactor(isJumpShot(style ?? 'jumper'), contest));
    evoGreenNow = 1;   // lane/hoops-powers: APEX SIGHT (1 off; blinded by a man in front)
    if (evoC.on && isJumpShot(style ?? 'jumper')) { const g = evoC.greenK('me', contest, frontCosOf(me.root.position, RIM_FLOOR, foe.root.position)); if (g.blinded) evoC.countered('me', POWERS.apexSight.counterName); evoGreenNow = g.k; shotMeter.widenBy(g.k); }   // lane/game-shots: a harder shot of its style, a contested jump shot (hoops.shotOddsOn 0 = 1)
    hudGreen = `${shotMeter.greenCenter01.toFixed(3)},${shotMeter.greenHalfWidth01.toFixed(3)}`; hud({ shotMeterPerfect: perfectHud(shotMeter.greenHalfWidth01) });   // lane/hoops-shot-core: the PERFECT band on the HUD bar
    meter3d?.begin({ center: shotMeter.greenCenter01, half: shotMeter.greenHalfWidth01 });
  };
  const meterRelease = (): ReturnType<ShotMeter['release']> => { const q = shotMeter.release(); meter3d?.end(q); return q; };
  let dummyFoe = false;   // DEV ?dummy=1 — see the defend block
  let handleFx: HandleFx | null = null;          // hoops-defense-fx: listens to my carry and the meter (hoops/handleFx)
  let hoopsFx: HoopsCourt | null = null;         // vis-hoops-court: the intro hold, the dead-ball replay, the court's scuffs and its dusk (court/hoopsCourt)
  let hoopJuice: HoopJuice | null = null;        // A+ P0 CONTACT-lite: rim spring / net squash / hoop flash on a make
  let movingNet: MovingNetHandle | null = null;   // lane/hoops-anim: the moving net (courtPhysical)
  let rimNetFeel: RimNetFeelHandle | null = null;   // phase4 #23
  const meFootClamper: VisualFootSlideClamper = createVisualFootSlideClamper();   // phase4 #24
  const ballReleaseBlender: VisualReleaseBlender = createVisualReleaseBlender();   // phase4 #24 R4-Q-4
  let activeRimPlayKind: RimPlayKind = 'rattle_in';
  let meHandSmooth: HandChangeSmoothHandle | null = null, foeHandSmooth: HandChangeSmoothHandle | null = null;   // phase4 #19
  let meContactReact: ContactReactMountHandle | null = null, foeContactReact: ContactReactMountHandle | null = null;   // phase4 #20
  let popGuard: PopGuardHandle | null = null;   // lane/hoops-anim: the pop guard (anim/hoopsAnimFix), after the polish
  let contactLatch = false;                      // A+ P0: the dunk's ONE punch per attempt — never re-fired by the banner or the stun
  let hud: ModeContext['setHud'] = () => {};
  // THE MIC (owner, 2026-09-24: "add a MC announcer on the mic at the events so it has better commentary and audio"): the
  // court's MC calls the run — the welcome, the check, the buckets, the stops, the ankles, the whistles, game point and the
  // winner — the sidekick answers the big ones, the stands shout, and the rival (a court regular's voice) talks back now and
  // then. Calls only: nothing here waits on a voice, moves a clock or touches a score.
  let mic: ModeMic | null = null, micOpened = false, micFiller = false, micStands: string | null = null, micLiveAt: number | null = null;
  /** My buckets since his last one (the run call); my empty trips since my last bucket (the cold call); game point, said once a side. */
  let micRun = 0, micDry = 0;
  const micPoint = { us: false, them: false };
  /** When each momentum call was last made (a meter that bobs across a line is not news twice in a row). */
  const micTierAt: Record<string, number> = {};
  /** When the mode last handed the booth a call (the rival's check and the filler wait for a quiet booth), and when each
   *  moment was last called (the MAP's per-moment cooldown for the calls that can come every few seconds: the check, a bite). */
  let micSaidAt = -Infinity;
  const micCool: Record<string, number> = {};
  // ── BIOMECH-HOOPS-WAVE1 (2026-09-08): the Posture Poses layer per body, and the hoops windows it reads ──
  let mePosture: { layer: PostureLayer; dispose(): void } | null = null, foePosture: { layer: PostureLayer; dispose(): void } | null = null;
  let meLayers: MotionMount | null = null, foeLayers: MotionMount | null = null;   // HOOPS MOTION phase 3c
  const meBio: HoopsPostureInput = { ...HOOPS_INPUT_IDLE }, foeBio: HoopsPostureInput = { ...HOOPS_INPUT_IDLE };
  let meShotWin: ShotWindow = 'none', meShotSec = 0, foeShotWin: ShotWindow = 'none', foeShotSec = 0;   // load (the meter / the gather) → release → follow (until the arc resolves)
  let meLandSec = 0, meCelebrateSec = 0, meSpeed01 = 0, foeSpeed01 = 0;
  let meIntensity01 = 0, meGear = 'stop';   // DRIBBLE PACE: how hard the body is working (the posture's exertion) and the gear (logged on change)
  let scuff: ScuffState = { ...SCUFF_IDLE };
  let dunkFlight: { k: number; made: boolean | null } | null = null;                 // the drive dunk's flight clock (the posture windows ride it)
  let dunkFlush: { releasePos: Vector3; since: number; kind: NetExitKind; hung?: boolean; st?: FlushState } | null = null;               // the make's ball through the iron (G6)
  // ── HOOPS-MOVE-KIT-A ──
  let gather: { plan: GatherPlan; t: number } | null = null;                         // M1: the jumper's gather before the rise (the body still moves)
  // HOOPS-MOVE-KIT-B: the post kit's live state — the seal I hold (M4–M6's path) and the pivot in flight (M6)
  let posting = false;
  let spin: { plan: SpinPlan; t: number; beat: boolean } | null = null;
  let spinCooldown = 0, spinArmed = 0;   // M6: a body I meet ARMS the spin; the stick swung across throws it
  /** The handle drives the vocabulary, the chain window and how tight the ball rides (HandleSystem).
   *  PRQ is not plumbed into the modes yet, so this is the baseline scan; `?handle=` overrides it so the
   *  max-handle behaviour can actually be driven and proved rather than only unit-tested. */
  let handle = BASELINE_HANDLE;
  /** hoops-builder (owner 2026-11-12): the hero's ratings for this run — TODAY_RUN (today's numbers, exactly) until loaded, in a rating-free
   *  run, for a guest and with hoops.ratingsOn 0. `heroDrawnScaled`: his body is drawn at his playing height, so his ball is read on the
   *  standard frame (playFrameWorld) and the drawn size changes no outcome (REACH-FREEZE). */
  let rated: RatedRun = { ...TODAY_RUN }; let heroDrawnScaled = false;
  let ratedBase: RatedRun = { ...TODAY_RUN };   // lane/hoops-powers: the run before the form's lean
  /** What just happened in my hands, and how long ago — a chain, not a sequence of separate presses. */
  let chain: ChainState = { ...CHAIN_IDLE };
  /** Phase 4: the chain as it stood before the last stick flick, and when — a sweep resolving inside FLICK_RETRACT_SEC of it
   *  retracts that flick (a rotation's entry sample crosses the flick ring before the 140° accumulates; measured +3–5 per run). */
  let chainBeforeFlick: ChainState | null = null, flickAt = -Infinity, flickMove = '';
  /** Seconds left of the spin's gather window: a shot pressed inside it skips the load and rises at once. */
  let spinGather = 0;
  /** TRIPLE THREAT: the jab's clocks and how many lies he has already seen this possession. */
  let threat: ThreatState = { ...THREAT_IDLE };
  /** How long the stick has been pushed, and how hard — a TAP is a jab, a LEAN is a drive. */
  let stickHeld = 0, stickPeak = 0;
  /** The jab's burst is an impulse on the first step out of the stance, never a per-frame multiplier. */
  let burstArmed = false;
  /** Was I in the stance when this push STARTED? The jab is judged on that, not on the release frame. */
  let jabEligible = false;
  /** A body planted chest-to-chest for a contact dunk, waiting to go down at the flush. */
  let posterVictim: { kind: ReturnType<typeof dunkKindFor>; released: boolean; plant?: Vector3; fall?: Vector3; reacted?: boolean } | null = null;
  let victimSlide: { dir: Vector3; left: number; mps?: number } | null = null;   // DUNK-FANATIC: the released victim slides clear of my landing   // SHOWTIME: the plant and the fall line, so he rides the flight
  let showtimePress = false, showtimeCam = false;
  let camSnapPending = false;   // POLISH: a reset asks the camera to cut, not chase
  let camFlipPending = false;   // CAM-2: a ROLE change (offense <-> defense) asks for the flip — an orbit to the new side, not a cut
  let ring: PlayerRingHandle | null = null;   // PLAYER RING: who you are, and how much turbo is left   // SHOWTIME: SQUARE in the air (raw, so a pad, a key and a probe all reach it), and whether the side camera is on
  let spinClip = 'bball_spin';           // M9: the same machinery turns a PIVOT (a shorter sweep, no travel)
  let dunkGather: { kind: 'dunk' | 'poster' | 'standing'; t: number; at: number } | null = null;   // hoops-gather: a drive dunk's gather before its take-off
  let deadDribble = false;              // hoops-gather (owner 2026-11-17): a pump ended the dribble — shoot, step through, or nothing
  let pumpHoldFor = 0;                  // hoops-gather: seconds of the pump window the pump holds the ball (its clip)
  let pumpWindow = 0;                    // M8: seconds left in which a squeeze is a STEP-THROUGH (he bit the fake)
  let banked: Vector3 | null = null;     // M12: the glass point this release is routed through
  let finish: { plan: FinishPlan; t: number; released: boolean } | null = null;
  let riseHop: JumperRise | null = null;   // DEFENSE-LOOK: the jump shot's hop (the finishes had theirs; the jumper shot flat-footed — measured from the side, feet on the floor at the release)      // M3: a layup / floater in flight (the stride, the hop, the finish clip)
  let driveContest: DriveContest | null = null;                                      // M2: the body in the dunk's path
  let finishFoul = false;                                                            // M2: fouled in the air on a dunk / a finish — and-one on a make, the ball back on a miss
  const foeVelLast = new Vector3();                                                  // the defender's velocity this frame (the contest reads set vs moving)
  /** HOOPS MOTION phase 3b: the rival's movement — his slide at 3.6 m/s (sprint 1.2×) and his drive's own wish, on the hero's accel 26 /
   *  decel 34 (it was unit steer × 3.6 in one frame: 216 m/s²). */
  const foeMover = new AiMover(3.6);
  let squeezeAt = -1, squeezeHeldWas = false; const squeezeVel = new Vector3();   // H2e: the last squeeze (its time and velocity), for the double tap
  let tapRelease: ReturnType<typeof meterRelease> | 'pump' | null = null;   // H2e: the first press's quick release, held while the hop is still on
  let hopRelease: HopRelease = null;   // the double-tapped hop's finish: 'armed' from the second press, 'auto' once that press came up during the hop (decisions 17-19)
  const tapRead = (): DoubleTapRead => ({ sinceSqueezeSec: performance.now() / 1000 - squeezeAt, gatherSec: !shooting ? 0 : finish ? finish.t : gather ? gather.t : Infinity,
    speed: Math.hypot(squeezeVel.x, squeezeVel.z), rimDist: distXZ(me.root.position, RIM_FLOOR), hopAlready: gather?.plan.kind === 'hop', dunking });
  const meRest = new HandlerRest();   // lane/h3-handler (#312 port, modes/handlerRest)
  const guardHand = new PlayerGuardHand(), meFlow = new ComboFlow();   // hoops-moves (owner 10-20): my outside hand when guarded (core/GuardHand), my combo window (anim/comboFlow)
  let strongHand: StrongHandState = STRONG_HAND_IDLE, strongBacks = 0;   // H2d (§3.8): the strong-hand return's clock and its count (reported, never a move)
  let foeReact: DefReaction | null = null;   // H2c: the rival's read of a fake — his mover takes the step (core/DefenderReact)
  let lastFoeStepState = '';   // H2c (dev log): the rival's last tree state, for the stepping states' lines
  const devContacts: { t: number; severity: string; closing: number; attacker: string; victim: string; attackerSpeed: number }[] = [];   // dev: the last Havok contact events (probes)
  // ── the DEFENSE contest package (D1–D3) ──
  let bumpAge = Infinity;                       // D2: seconds since the last hard body contact with the handler (the strip window)
  // lane/hoops-def-tell (#273 T-A): the AI's reach shows (the tell) before it resolves; one reach per AI_REACH_COOLDOWN_SEC
  const foeStealReach = new AiReachTell();
  let foeReachCooldown = 0;
  let meBumpAge = Infinity;   // seconds since a body contact on my carrier (the AI reach's exposure)
  let meHandUp = false, foeHandUp = false, foeHandUpLeft = 0;
  let aiReadPending = false;   // HOOPS-DEPTH S5: the AI has not had its read on this shot yet (it was out of range at the gather)   // D3: the grounded hand-up contests (mine held on X; the AI's on my load)
  let foeBlockJumpAge = Infinity, foeBlockAt = -1;               // D1: the AI's contest jump (timed to my green: seconds into the meter)
  let meFloored = false;                        // D1: posterized BY the rival — on the floor until the stun ends
  let foeDunkFlight: { k: number; made: boolean | null } | null = null;   // D1: the rival's dunk in the air (the posture windows ride it)
  let defenseLuck: number | null = null;        // dev: force the AI's block / strip / hand-up rolls (1 = always, 0 = never)
  const roll = (): number => defenseLuck ?? Math.random();   // dev: the roll VALUE forced (0 = every chance lands, 0.99 = none)
  /** Where the RIVAL stands, for Nerve. Lateness reads off whoever is closer to 11 — at 10-2 it is nearly over. */
  const rivalStanding = () =>
    standingOf(foeScore, myScore, TARGET_SCORE, Math.min(1, Math.max(myScore, foeScore) / TARGET_SCORE));
  let foeBrain: DefenderBrain | null = null;     // O2/O3: the rival's brain (his job / box-out readouts)
  const handChecks = new HandCheckPlay<SpawnedCharacter>();   // lane/hoops-round2 HOP-04: his hand on me, mine on him
  let contactPoses: { dispose(): void } | null = null;         // lane/hoops-round2 HOP-04: the contact poses' layer (mounted last)
  let mePolish: AnimPolishHandle | null = null, foePolish: AnimPolishHandle | null = null;   // lane/anim-polish: the drawn pose's last word (anim/animPolish)
  let foeLens: ReactiveDefender | null = null;   // lane/hoops-round2 HOP-02: that brain, perceiving me and the ball reactMs late
  let lastFoeJob = '';
  // lane/ai-defender: the recovery path he is on (for the log), and the player's moves the habit read looks back over (the game long)
  let lastRecoverKind: 'cutoff' | 'trail' | null = null;
  const habits = new HabitBook();
  let habitReadNow = false;   // this move was read off my habit (doMove's reaction)
  let spinSide: 'left' | 'right' | null = null;   // the spin's side, for its habit key
  /** lane/ai-defender: the rival brain's recovery and cut-off lead this frame (hoops/aiDefender); null = today's brain (every knob off). */
  const rivalRecovery = (): DefenderRecovery | null => {
    if (!aiDefenderTier(runTier())) return null;   // ROOKIE: the rival before (hoops.aiRecoverRookie)
    const recover = aiRecoverOn(runTier()), cutoffLeadSec = aiCutoffLeadSec();
    if (!recover && !(cutoffLeadSec > 0)) return null;
    return { recover, leadSec: aiRecoverLeadSec(), sprintMps: foeMover.runMps * AI_SPRINT_X * aiRecoverBurstX(), cutoffLeadSec };
  };
  let foeSealing = false;                       // mirrors the brain's seal so the board can read it as real position
  let lastBumpStripAt = 0;                       // D2: one bump-strip roll per bumpStripCooldown (2500 ms at PRO/ELITE)
  const ballWorld = (): Vector3 => (heroDrawnScaled ? playFrameWorld(ball) : ball.getAbsolutePosition());   // hoops-builder: standard frame when drawn scaled
  /** The ball as a block reads it in a dunk: where it is, or with hoops.slamReach on (a dunk drawn higher) where it would be without it, so nothing is harder to block. */
  const dunkBall = (): Vector3 => playBallWorld(ball, heroDrawnScaled);
  // hoops-p02: the two bodies as the block test sees them (hoops/blocks): planar root, the contest jump's age, the hands up
  const meBlocker = (): Blocker => ratedBlocker({ x: me.root.position.x, z: me.root.position.z, jumpAge: myJumpAge, handsUp: meHandUp }, rated.tuning);   // hoops-builder: Defense + height reach
  const foeBlocker = (handsUp = foeHandUp, lean = false): Blocker => ({ x: foe.root.position.x, z: foe.root.position.z, jumpAge: foeBlockJumpAge, handsUp, ...(lean && aiBlockLeanM() > 0 && aiDefenderTier(runTier()) ? { leanM: aiBlockLeanM() } : {}) });   // lane/ai-defender: `lean` — his block jump at my release leans toward the ball (hoops.aiBlockLeanM)
  const v3 = (p: P3): Vector3 => new Vector3(p.x, p.y, p.z);
  /** The layer's feed: the window's stance and feet, the chest on the rim (offense) or the handler (defense), the eyes on the
   *  iron (offense) or the ball (defense). */
  // DYNAMIC POSTURE. hoopsPose returns the authored stance for the window; the motion tracker says how hard the
  // body is living in it. Before this a drive at a walk and a drive at a sprint were byte-identical, and a hard
  // cut looked exactly like running straight because every authored stance is pitch-only. One tracker per body,
  // because the acceleration has to be resolved in THAT body's frame to tell a brake from a turn.
  const meMotion = new BodyMotion();
  const foeMotion = new BodyMotion();
  const feedFor = (bio: HoopsPostureInput, aim: Vector3, eyes: Vector3, motion: BodyMotion, exertion: number, airborne: boolean) => {
    const { window, pose, legs } = hoopsPose(bio);
    return { pose: dynamicPose(pose, motion.signals(bio.speed01, exertion, airborne), window), legs, aim, eyes, window };
  };
  /** Face a body the play's way, slewed: the objective inside range, else the travel, else the heading. */
  const facePlay = (root: TransformNode, vel: Vector3, objective: Vector3 | null, range: number, dt: number, rate = FACE_RATE): number => {
    const yaw = slewYaw(root.rotation.y, playFacing(root.position, vel, objective, range, root.rotation.y), rate, dt);
    face(root, yaw); return yaw;
  };

  // IMPROVE (2026-10-06) #14 #15: the per-frame scratch — every one is filled and read inside one call or one frame's branch
  const _camF = new Vector3(), _camR = new Vector3(), _camRelOut: [number, number] = [0, 0];
  const stickFrame = new StickFrame();   // lane/move-feel-2: "stick right runs a straight line while held"
  // lane/touch-2k (owner card v14 #1): the move stick that moved last was the touch deck's (PressLatency.pressDevice reads the DOM event
  // that carried it); the backpedal is read by screen direction for it (HoopsStick.retreatScreenOn), the pad and the keys too since
  // lane/padright (owner 2026-12-05, "Yes, every device": hoops.retreatScreenReadPad 1; at 0 the pad and the keys as before)
  let stickTouch = false;
  const _screenBack = { x: 0, z: 1 };
  // lane/hoops-cam: what the high sideline view frames — the play (the midpoint of the two bodies) and the points that must stay in
  // frame, in priority order: the hero's feet and head, the rival's feet and head, then the rim. Kept objects, filled per frame.
  let highDir: CameraDirector | null = null;
  const _highPlay: P2 = { x: 0, z: 0 }, _highRim: HighP3 = { x: RIM.x, y: RIM.y, z: RIM.z };
  const _highBody: HighP3[] = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 1.9, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 1.9, z: 0 }];
  const _highMust: readonly HighP3[] = [..._highBody, _highRim];
  // lane/switch-on-2: his ball while he has it stands right after him in the list, so it stays in the picture as he does
  const _highBall: HighP3 = { x: 0, y: 1, z: 0, r: HIGH_OWN_BALL_M }, _highMustBall: readonly HighP3[] = [_highBody[0], _highBody[1], _highBall, _highBody[2], _highBody[3], _highRim];
  const _highOut: HighFrame = { play: _highPlay, must: _highMust, own: 2, guard: false };
  const highFrame = (): HighFrame => {
    const a = me.root.position, b = foe.root.position;
    _highBody[0].x = _highBody[1].x = a.x; _highBody[0].z = _highBody[1].z = a.z;
    _highBody[2].x = _highBody[3].x = b.x; _highBody[2].z = _highBody[3].z = b.z;
    _highPlay.x = (a.x + b.x) / 2; _highPlay.z = (a.z + b.z) / 2;
    const behind = cam2kHighOn(), mine = behind && possession === 'mine' && !loose && !arc.active;
    _highBody[0].r = _highBody[1].r = behind ? HIGH_OWN_REACH_M : undefined;
    if (mine) { const w = ballWorld(); _highBall.x = w.x; _highBall.y = w.y; _highBall.z = w.z; }
    _highOut.must = mine ? _highMustBall : _highMust; _highOut.own = mine ? 3 : 2; _highOut.guard = behind && possession !== 'mine';
    return _highOut;
  };
  /** lane/cam-impact: a big play (core/bigPlay: the slow beat, the phone buzz). Not in online play: the other page's player cannot end
   *  the beat with a press of his own, so a shared game never slows on one side's say. */
  const bigPlayHere = (ctx: ModeContext, kind: BigPlayKind): void => { if (!net) bigPlay(ctx, kind); };
  const _driveV = new Vector3(), _driveBack = new Vector3();
  const _foeVel = new Vector3(), _toMe = new Vector3(), _past = new Vector3(), _look = new Vector3(), _head = new Vector3();
  /** The point the world shot meter hangs beside: 1.72 m over a root (a kept vector — ShotMeter3D copies it). */
  const headOf = (root: TransformNode): Vector3 => _head.set(root.position.x, root.position.y + 1.72, root.position.z);
  /** MODE-STICK-FACE (2026-09-07): the stick is CAMERA-relative. The hoops camera sits behind the offence looking at the
   *  rim (−z) and Babylon is left-handed, so a raw +x intent ran to SCREEN-LEFT (the dunk runway's bug, measured here
   *  too: stick-right Δscreen −2.4 m). Up = the camera's flat forward, right = screen right, handed back to the
   *  dribble in its own stick space (+Y = −Z). AI intents never pass through here. */
  /** lane/hoops-online SIDE BY SIDE: P2's stick on the court through the same camera as P1's (no held frame: that is P1's). World x/z. */
  const _p2F = new Vector3(), _p2R = new Vector3();
  function camWorld(ctx: ModeContext, mx: number, my: number): { x: number; z: number } {
    const f = ctx.camDirector.forwardFlatToRef(_p2F), r = ctx.camDirector.rightFlatToRef(_p2R);
    return { x: f.x * my + r.x * mx, z: f.z * my + r.z * mx };
  }
  function camRel(ctx: ModeContext, mx: number, my: number): [number, number] {
    // IMPROVE (2026-10-06) #14: the camera's flat axes into two kept vectors and the answer into a kept pair (it was four new
    // vectors and an array a frame); callers destructure it on the spot
    const f = ctx.camDirector.forwardFlatToRef(_camF), r = ctx.camDirector.rightFlatToRef(_camR);
    stickFrame.read(f, r, Math.hypot(mx, my));   // lane/move-feel-2 (owner 2026-11-17): a held stick keeps its court frame (hoops.stickFrameHold)
    _camRelOut[0] = f.x * my + r.x * mx; _camRelOut[1] = -(f.z * my + r.z * mx);
    return _camRelOut;
  }
  /** Face a root by yaw. The Havok contact body writes root.rotationQuaternion every step, so an Euler yaw alone was
   *  IGNORED — the hero faced his spawn direction for the whole game (measured: facing·travel 0.2 on a strafe). With
   *  the body's pre-step enabled (ContactSystem), the quaternion written here is what the body — and the eye — keeps. */
  function face(root: TransformNode, yaw: number): void {
    root.rotation.y = yaw;
    if (root.rotationQuaternion) Quaternion.RotationYawPitchRollToRef(yaw, 0, 0, root.rotationQuaternion);
  }
  /** Where a body is TRAVELLING relative to where it is FACING (radians, 0 = straight ahead), or undefined when it is
   *  barely moving. The anim tree turns this into a slide / backpedal loop instead of running the feet forward through
   *  a sideways push — the crab walk (owner, 2026-09-19). */
  function travelOff(yaw: number, vel: Vector3): number | undefined {
    if (vel.x * vel.x + vel.z * vel.z < 0.36) return undefined;   // under 0.6 m/s the loop is idle anyway
    const d = Math.atan2(vel.x, vel.z) - yaw;
    return ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  }
  /** HOOPS MOTION phase 3b: the rival's plant-and-cut pins a foot (the hero's FootPlant, on the rising edge of his mover's plant), and
   *  the pin's window runs down every frame. */
  /** The rival's mover takes the velocity he really had (AiMover.observe). A PHYSICS body moves once a render, in the physics step, so
   *  it is observed once per frame id: under ?qaSpeed=N the sub-updates 2..N read no travel and set him to 0 (3b review: 0.43 m/s at
   *  qaSpeed=4). Without the contact system the root moves here, in every update. */
  function observeFoe(ctx: ModeContext, dt: number): void {
    foeMover.observe(foe.root.position, dt, contact?.isReady ? ctx.scene.getFrameId() : undefined);
  }
  function plantFoe(planting: boolean, dt: number): void {
    if (planting && !foeWasPlanting) foeFootPlant?.plant();
    foeWasPlanting = planting;
    foeFootPlant?.update(dt);
  }
  /** (3b review) A branch that skips the mover lets the pin go (the play is over: nothing runs the window down). */
  function unplantFoe(): void { foeFootPlant?.release(); foeWasPlanting = false; }
  /** Body-right for a yaw (measured, MODE-STICK-FACE): which way a slide goes in the body frame. */
  function slideDirFor(yaw: number, vel: Vector3): 'left' | 'right' {
    return vel.x * Math.cos(yaw) - vel.z * Math.sin(yaw) > 0.3 ? 'right' : 'left';
  }
  function driveBody(id: string, root: TransformNode, vel: Vector3, dt: number): void {
    if (contact?.isReady) {
      // soft court bounds: kill the outward velocity component at the edge
      const p = root.position;
      const v = _driveV.copyFrom(vel);   // IMPROVE (2026-10-06) #14: a kept vector (contact.drive reads it on the spot), not a clone a body a frame
      if ((p.x > 7.2 && v.x > 0) || (p.x < -7.2 && v.x < 0)) v.x = 0;
      if ((p.z > 14.5 && v.z > 0) || (p.z < 0.5 && v.z < 0)) v.z = 0;
      contact.drive(id, v, dt);
      // The velocity kill is soft on purpose, but an impulse (dunk flight,
      // steal knock-back, body contact) can still carry a body past the
      // baseline — measured 2026-09-02: hero at z −1.4 behind the rim, camera
      // clamped into the corner on top of him. Beyond a hand's width out,
      // put the body back on the line. Inside the box physics is untouched.
      // The dunk flight lands at RIM.z + 0.5 (z −0.1), legitimately behind the
      // z 0.5 line, and the flight itself writes the root directly — so the
      // near line is the RIM PLANE, not the play line, and nothing fires
      // mid-dunk.
      const OUT = 0.15, BEHIND_RIM = 0.5 - RIM.z;   // fires only past z −0.6
      if (!dunking && (p.x > 7.2 + OUT || p.x < -7.2 - OUT || p.z > 14.5 + OUT || p.z < 0.5 - BEHIND_RIM)) {
        const back = _driveBack.copyFrom(p);   // IMPROVE (2026-10-06) #14 (contact.teleport copies it)
        if (!onevoneVenue?.constrain(back)) clampToHalfCourt(back, 7.2, 14.5);   // phase 3: navmesh first, box when no map
        contact.teleport(id, back);
      }
    } else {
      root.position.addInPlaceFromFloats(vel.x * dt, vel.y * dt, vel.z * dt);   // IMPROVE (2026-10-06) #14: in place
      if (!onevoneVenue?.constrain(root.position)) clampToHalfCourt(root.position, 7.2, 14.5);
    }
  }
  function place(id: 'me' | 'foe', root: TransformNode, pos: Vector3, yaw: number): void {
    if (contact?.isReady) contact.teleport(id, pos); else root.position.copyFrom(pos);
    face(root, yaw);
  }
  /** The ONE hand-off. Both live dribbles go off FIRST with the ball marked released, so neither hands it back to its
   *  own palm on the way out (the warp-back bug above); then the ball rides the new owner's hand. */
  function giveBall(to: 'me' | 'foe'): void {
    (ball.metadata ??= {}).felReleased = true;
    meCarry?.update(0, 0, false); foeCarry?.update(0, 0, false);
    // HOOPS MOTION phase 3: A NEW POSSESSION STARTS IN THE RIGHT HAND. The carry's side survived the possession (S29): a
    // crossover's left hand was the next check's hand. Reset, then the ball into the hand drawn on the athlete's right — a gather
    // when it is within reach (a steal's pick-up), straight in on a check (a reset moves it metres).
    const carry = to === 'me' ? meCarry : foeCarry;
    carry?.reset();
    const body = to === 'me' ? me : foe;
    gatherBallToHand(ball, body.skeleton, carry?.handBone ?? hoopsHand(body));
    loose = false;
  }
  /** RIM PLAY (2026-09-18): the ball's time on the iron, planned at the release from what the shot earned — a make rattles,
   *  rolls or drops clean; a miss goes in and out, rolls off, kicks off the back, comes off the glass, or airballs. */
  /** THE RIM DECIDES (Phase 7): the meter and the contest set the make RATE (pct); the ring's geometry decides THIS shot —
   *  one error drawn so that P(made) == pct, and the dwell planned from that same error, so the scoreboard and the iron
   *  cannot disagree. Finishes at the rim (dunks, layups, put-backs) keep their own resolution: a layup is a placement,
   *  not a shot at the ring. */
  /** The shooter's position seen from the rim, flat (RimPlay's `toShooter`). */
  function flatFrom(shooterPos: Vector3): Vector3 { const v = shooterPos.subtract(RIM); v.y = 0; return v; }
  function rimVerdictFor(shooterPos: Vector3, pct: number, q01: number, short: number, lateral: number): RimVerdict {
    const toShooter = shooterPos.subtract(RIM); toShooter.y = 0;
    const v = rimDecides(RIM, toShooter, pct, q01, { short, lateral });   // dice-off: only the knobs' off paths call it in 1v1 (hoops.skillShotOn 0, hoops.aiSharedShotOn 0)
    console.info(`[1V1-RIM] ring ${v.made ? 'YES' : 'no'} radial ${v.radial.toFixed(3)} m at pct ${pct.toFixed(2)}`);
    console.info(`[1V1-RIM] plan ${v.play.kind}${v.play.duration ? ` ${v.play.duration.toFixed(2)} s` : ''}`);
    return v;
  }
  function rimPlayFor(shooterPos: Vector3, made: boolean, q01: number, short: number, lateral: number): RimPlay {
    const toShooter = shooterPos.subtract(RIM); toShooter.y = 0;
    const prof = made ? forcedMakeProfile(q01, { short, lateral }) : maybeAirball(forcedMissProfile(q01, { short, lateral }), q01);
    const play = planRimPlay(RIM, toShooter, prof, made);
    console.info(`[1V1-RIM] plan ${play.kind}${play.duration ? ` ${play.duration.toFixed(2)} s` : ''}`);
    return play;
  }
  /** …and the touches while it is there: the iron's rattle and the ring's spring, the glass's thud. */
  function rimTouches(): void {
    let bounceIdx = 0;
    for (const t of arc.takeTouches()) {
      if (rimNetSfxOn() && phase6AudioAllowed('onevone')) {
        const g = SoundKit.phase6Graph();
        if (g) {
          const out = mapRimPlayToAudio(arc.play?.kind ?? (t.on === 'glass' ? 'glass_out' : 'front_iron'), t.on);
          if (out) playRimNetOutcome(g.ctx, g.sfx, out, { strength01: t.strength01, bounceIndex: bounceIdx++, dedupKey: `1v1:${t.on}` });
        }
        if (t.on !== 'glass') { hoopJuice?.graze(); shotClock.rimTouch(); }
        continue;
      }
      if (t.on === 'glass') { const gk = glassKissSound(); SoundKit.play(gk.name, gk.opts); rimNetFeel?.apply('backboard'); console.info(`[1V1-RIM] glass kiss`); }   // hoops-items + phase4 #23
      else { const rn = rimNetFeel?.apply(activeRimPlayKind) ?? null; if (!rn || rn.allowIronSound) SoundKit.play('rattle', { volume: rn ? rn.ironRingVolume : 0.18 + t.strength01 * 0.22, ...(rn ? { pitch: rn.ironRingPitch } : {}) }); hoopJuice?.graze(); shotClock.rimTouch(); }   // lane/hoops-shot-core + phase4 #23
    }
  }
  /** The ball leaves a hand for the floor: BallSim owns it until someone picks it up. */
  function launchLoose(from: Vector3, vel: Vector3): void {
    ballSim.launch(from, vel);
    loose = true;
  }

  const cfg = { heroUrl: SHARED_CFG.heroUrl };

  /** MY possession: I take it back to the top. (Also the reset after my make: make-it-take-it.) */
  function resetPositions(): void {
    if (hoopsFx?.deadBall(() => resetPositions())) return;   // vis-hoops-court: a replay of the possession's best moment first
    possessionToken++;
    const roleChange = possession === 'defense';   // CAM-2: defense -> offense flips the camera; a make-it-take-it reset still cuts
    possession = 'mine'; carrying = true; shooting = false; dunking = false; defPhase = 'over';
    currentShot = null; myJumpAge = Infinity; meStunSec = 0; reachCooldown = 0; goaltendCalled = false; paintSec = 0;
    threat = { ...THREAT_IDLE }; stickHeld = 0; stickPeak = 0; burstArmed = false; jabEligible = false; spinGather = 0; posterVictim = null; victimSlide = null; foeReact = null; strongHand = STRONG_HAND_IDLE; tapRelease = null; hopRelease = null; foeStealReach.reset();   // #273: a showing reach ends with the possession
    meMotion.reset(); foeMotion.reset(); foeMover.stop(); foeFootPlant?.release(); meLayers?.reset(); foeLayers?.reset();   // a check-up moves bodies metres in a frame; that is not acceleration (nor a drag, nor a lean)
    foeBrain?.chaseBall(null);   // hoops-play: a new possession ends any board chase
    arc.active = false;
    meShotWin = 'none'; foeShotWin = 'none'; dunkFlight = null; dunkFlush = null; meLandSec = 0; meCelebrateSec = 0;   // BIOMECH-HOOPS-WAVE1
    if (gather || finish || spin || posting) meAnimTree.release();   // HOOPS-MOVE-KIT-A/B: a held gather / finish / seal / pivot is lifted with the possession
    shotBuffer.clear();   // a squeeze from the last possession is not a shot on this one
    meFootClamper.reset(); ballReleaseBlender.reset(); gather = null; finish = null; spin = null; posting = false; spinCooldown = 0; spinArmed = 0; stickGestures = []; bufferedGesture = null; rStick.reset(); stickShot = null; shimmyLeft = 0; if (pausedDribble) { pausedDribble = false; meDribble.pause(false); } pumpWindow = 0; endDeadDribble(); banked = null; driveContest = null; finishFoul = false; contact?.setAirborne('me', false);
    clearDefense();
    place('me', me.root, MY_SPAWN, Math.PI);
    place('foe', foe.root, dummyFoe ? new Vector3(5.5, 0, 6) : FOE_SPAWN, 0);   // DEV ?dummy=1: he stands off in the corner
    if (!contact?.isReady) me.root.position.y = 0;
    meDribble.setFacing(Math.PI);           // reset means facing the rim again
    giveBall('me');
    meAnimTree.releaseHold();                // a reach / a layup finish in flight plays out; only a held shot is lifted
    if (!foeFloored) foeAnimTree.releaseHold();
    hud({ shotType: '', shotMeterT: 0 });   // IMPROVE (2026-10-06) #1: the hint follows the state (tickHint)
    camSnapPending = true;   // POLISH: the bodies moved metres — the camera CUTS to them on the next frame (it used to chase at ~60 m/s for ten frames, measured)
    if (roleChange && camFlipOn()) { camSnapPending = false; camFlipPending = true; }   // CAM-2: …unless the role changed: then it ORBITS round to behind the new offense (flip() still cuts if the camera has no seat to orbit from)
  }

  /** POLISH (2026-09-17): banners race one channel — the latest flash owns the clear, so an older flash never wipes a newer banner.
   *  IMPROVE (2026-10-06) #6: the clear is an expiry on the MODE's clock (tickClock), not a setTimeout — a banner flashed just before
   *  a pause is still up after it, and nothing fires into a disposed mode. */
  function bannerFlash(ctx: ModeContext, text: string, ms = 800): void {
    ctx.setHud({ banner: text });
    bannerUntil = modeClock + ms / 1000;
  }
  /** IMPROVE (2026-10-06) #6 #13: a beat on the mode's clock — it holds while the game is paused and dies with the mode. */
  function after(sec: number, fn: () => void): void { timers.push({ at: modeClock + sec, fn }); }
  /** …advanced once per update(): due beats in the order they fell due, then the banner's expiry. */
  function tickClock(ctx: ModeContext, dt: number): void {
    modeClock += dt;
    for (let i = 0; i < timers.length;) {
      if (timers[i].at <= modeClock) { const t = timers.splice(i, 1)[0]; t.fn(); } else i++;
    }
    if (bannerUntil > 0 && modeClock >= bannerUntil) { bannerUntil = 0; ctx.setHud({ banner: '' }); }
  }
  /** IMPROVE (2026-10-06) #11: THE HUD KEYS WRITTEN EVERY FRAME REACH THE HOST ONLY WHEN THEY CHANGE. turbo, the meter and the player
   *  state went out every frame, and the host merges every write into React state (a re-render a frame for an unchanged number) —
   *  3v3 already compares its synergy first. Every write of these keys goes through here, a reset's `shotMeterT: 0` included, so the
   *  memo can never disagree with what the host was last told; any other key passes straight through. */
  const HUD_ON_CHANGE = new Set(['turbo', 'shotMeterT', 'shotMeterGreen', 'playerState', 'hint', 'shotPips', 'deck', 'deckRev']);   // lane/touch-2k: + the deck's context
  function putHud(ctx: ModeContext, u: Record<string, HudValue>): void {
    let out: Record<string, HudValue> | null = null;
    for (const k in u) {
      const v = u[k];
      if (HUD_ON_CHANGE.has(k)) { if (hudMemo.has(k) && hudMemo.get(k) === v) continue; hudMemo.set(k, v); }
      (out ??= {})[k] = v;
    }
    if (out) ctx.setHud(out);
  }
  /** CO-7: the hint's device — a seated pad, else a coarse pointer (the touch deck), else the keyboard (onevoneRules.hintDeviceFor). */
  function cueDevice(ctx: ModeContext): HintDevice {
    try { return hintDeviceFor(ctx.input.pads().length, typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches); } catch { return 'pad'; }
  }
  /** IMPROVE (2026-10-06) #1: ONE LINE FOR THE STATE YOU ARE IN (onevoneRules.hintFor), held HINT_DWELL_SEC so a body hovering on a
   *  threshold does not flick it; a new possession or an urgent line (the ref's warning, a shot's beat, the block cue) swaps at once. */
  function tickHint(ctx: ModeContext): void {
    const brace = !!meSlot.intent.brace;
    const want = hintFor({
      possession, loose, shooting, dunking, showtime: showtimeCam, posting, carrying,
      set: carrying && meSpeed01 < 0.1, nearRim: distXZ(me.root.position, RIM_FLOOR) < DUNK_RANGE,
      paintWarn: possession === 'mine' && paintSec > THREE_SECOND_LIMIT - 1,
      defPhase, gathering: possession === 'defense' && attacker.phase === 'gather',
      // CO-7 (K3 K4): with the brace or the post held, the line says what the right stick is now, in this device's words
      brace, device: carrying && (posting || brace) ? cueDevice(ctx) : undefined,
    });
    const turned = hintPossession !== possession;
    if (!hintSwap(hintShown, want, modeClock - hintAt, turned)) return;
    hintShown = want; hintAt = modeClock; hintPossession = possession;
    putHud(ctx, { hint: defenceHintShown(want) });   // T1.9c (hud.shortDefenceHint, 0 = the line untouched)
  }

  function checkGameOver(ctx: ModeContext): boolean {
    // IMPROVE (2026-10-06) #3: a win-by-2 run asks the rule (onevoneRules.gameWinner); first to 11 is the two lines below, unchanged
    if (winCond.winBy2) {
      const w = gameWinner(myScore, foeScore, winCond);
      if (!w) return false;
      ended = true; micFinal(w === 'me'); SoundKit.play('whistle');
      if (w === 'me') ctx.end('WIN', myScore, { foeScore, momentum, ...box }); else ctx.end('LOSS', myScore, { foeScore, ...box });
      return true;
    }
    // IMPROVE (2026-10-06) #4: the box score rides the end stats (lib/proofLine prints it on the end card)
    if (myScore >= TARGET_SCORE) { ended = true; micFinal(true); SoundKit.play('whistle'); ctx.end('WIN', myScore, { foeScore, momentum, ...box }); return true; }
    if (foeScore >= TARGET_SCORE) { ended = true; micFinal(false); SoundKit.play('whistle'); ctx.end('LOSS', myScore, { foeScore, ...box }); return true; }
    return false;
  }

  // ── THE MIC ──────────────────────────────────────────────────────────────────────────────────────────────────────
  /** Every frame: the mic's clock, the welcome on the first live frame, the stands chanting DEFENSE while he has the ball. */
  function micTick(ctx: ModeContext): void {
    if (!mic) return;
    mic.update();
    mic.score(myScore, foeScore, TARGET_SCORE);   // lane/hoops-sound: the booth and the court music read the score (ModeMic.score)
    const live = ctx.phase() === 'playing';
    if (!micOpened && live) {
      // there is no 3-2-1: the ball is live on this frame, so the welcome rides the first possession — once the voices are in
      // (a big call waits only 1.5 s for them), and not at all if they arrive after the run is under way
      micLiveAt ??= performance.now();
      if (mic.ready) {
        micOpened = true;
        micSay({ moment: 'intro.court', priority: 2, crowd: { moment: 'crowd.hype', n: 2 } });
        mic.then({ moment: 'game.intro.ones', priority: 2 });
      } else if (performance.now() - micLiveAt > 6000) micOpened = true;
    }
    // a one-on-one has no dead ball to fill, so colour waits for a real lull: the filler is armed only once the mode has handed
    // the booth nothing for 6 s, and the director then waits its own 7-12 s of quiet (ModeMic.setFiller has no interval of
    // its own; left on all run, banter came every 7-12 s of live dribbling)
    const lull = live && performance.now() - micSaidAt > 6000;
    if (lull !== micFiller) { micFiller = lull; mic.setFiller(lull ? ['filler.banter', 'filler.crowd'] : null); }
    const stands = !live ? null : possession === 'defense' ? 'crowd.defense' : 'crowd.idle';
    if (stands !== micStands) { micStands = stands; mic.setCrowdIdle(stands); }
  }
  /** A bucket, called — then the run or game point (once a side), and the rival's word when it was his. The winning bucket is
   *  not called here: checkGameOver calls the result before ctx.end, in the same frame. */
  function micBucket(side: 'us' | 'them', ev: MicEvent, after: MicEvent[] = []): void {
    if (side === 'us') { micRun++; micDry = 0; } else micRun = 0;
    if (!mic || gameWinner(myScore, foeScore, winCond)) return;   // IMPROVE (2026-10-06) #3: the rule says when it is over (first to 11: either at 11)
    micSay(ev);
    for (const a of after) mic.then(a);
    const point = side === 'us' ? onePointAway(myScore, foeScore, winCond) : onePointAway(foeScore, myScore, winCond);   // one bucket (any two) wins it
    if (point && !micPoint[side]) {
      micPoint[side] = true;
      mic.then({ moment: 'game.point', tags: [`side:${side}`], priority: 2, crowd: side === 'us' ? { moment: 'crowd.hype', n: 2 } : undefined });
    } else if (side === 'us' && micRun >= 3 && micRun % 2 === 1) mic.then({ moment: 'game.run', priority: 2, crowd: { moment: 'crowd.hype', n: 1 } });
    // HOOPS-TO-75 WA-25: trash on a bucket was bleeding into the loss card — never on a game-ending make
    if (side === 'them' && foeScore < TARGET_SCORE - 2 && Math.random() < 0.4) mic.then({ who: 'foe', moment: 'player.trash.score' });
  }
  /** The result, before ctx.end: the harness stops updating in that frame, so only what starts now is heard — it plays on
   *  under the end card (the host stays mounted behind it). */
  function micFinal(won: boolean): void {
    if (!mic) return;
    mic.score(myScore, foeScore, TARGET_SCORE);   // lane/hoops-sound: the final score, before the result is called
    mic.hush();
    mic.say({ moment: won ? 'game.win' : 'game.loss', priority: 3, crowd: { moment: won ? 'crowd.erupt' : 'crowd.groan', n: won ? 3 : 2 } });
  }
  /** Every call the mode makes goes through here: the booth's last-call stamp, and — for a moment that can come every few
   *  seconds — the MAP's per-moment cooldown (`coolSec`): inside it the booth lets the moment go and only the stands react. */
  function micSay(ev: MicEvent, coolSec = 0): void {
    if (!mic) return;
    const t = performance.now();
    if (coolSec > 0 && t - (micCool[ev.moment] ?? -Infinity) < coolSec * 1000) { if (ev.crowd) mic.crowd(ev.crowd.moment, ev.crowd.n); return; }
    micCool[ev.moment] = t;
    if (!ev.who) micSaidAt = t;
    mic.say(ev);
  }
  /** A whistle: the ref made the call (the banner says which); the booth reacts to it. */
  function micWhistle(crowd?: MicEvent['crowd']): void { micSay({ moment: 'game.foul', priority: 1, crowd }); }
  function micSteal(): void { micSay({ moment: 'game.steal', priority: 2, crowd: { moment: 'crowd.ooh', n: 2 } }); }
  /** He bit (the pump, the hesi, the jab, the shimmy): live play, so one short line or nothing — and not on every fake of a
   *  possession (a hesi, a jab and a pump can all bite inside a few seconds). */
  function micBite(): void { micSay({ moment: 'game.bite', priority: 1, crowd: { moment: 'crowd.ooh', n: 1 } }, 8); }
  /** I lost it (stripped, off the head): the MC, and now and then the man who took it (`byHim` false: I fumbled it off his
   *  head, he took nothing — his stop line would be a lie). */
  function micStolen(byHim = true): void {
    micSay({ moment: 'game.stolen', priority: 1, crowd: { moment: 'crowd.ooh', n: 1 } });
    if (byHim && Math.random() < 0.4) mic?.then({ who: 'foe', moment: 'player.trash.stop' });
  }
  /** Broken ankles: the biggest call there is short of a poster — floored gets the sidekick and the whole building. A plain
   *  shake is the common one (a chained handle can shake him every few seconds), so it keeps the MAP's 6 s cooldown. */
  function micAnkles(size: 'down' | 'big' | 'shook'): void {
    if (size !== 'shook') box.ankles++;   // IMPROVE (2026-10-06) #4: every broken ankle is called here (a plain shake is not one)
    if (!mic) return;
    if (size === 'shook') { micSay({ moment: 'game.ankles', priority: 2, crowd: { moment: 'crowd.ooh', n: 2 } }, 6); return; }
    micSay({ moment: 'game.ankles', priority: 3, side: size === 'down' ? 0.6 : 0.35, crowd: { moment: 'crowd.erupt', n: size === 'down' ? 3 : 2 } });
    if (size === 'down' && Math.random() < 0.4) mic.then({ who: 'foe', moment: 'player.beaten' });   // he has the floor to say it from
  }
  /** The momentum meter's tiers: a RISE is heating up / hot / on fire; a fall to cold only after an empty trip (the meter
   *  cools on its own after every good stretch, and that is not a slump). After the play's own call, never over it. */
  function micTier(tier: string, prev: string): void {
    if (!mic) return;
    const rank: Record<string, number> = { cold: 0, warming: 1, hot: 2, on_fire: 3 };
    const up = (rank[tier] ?? 0) > (rank[prev] ?? 0);
    const moment = up ? (tier === 'on_fire' ? 'momentum.fire' : tier === 'hot' ? 'momentum.hot' : tier === 'warming' ? 'momentum.warming' : null)
      : tier === 'cold' && micDry > 0 ? 'momentum.cold' : null;
    const t = performance.now() / 1000;
    if (!moment || t - (micTierAt[moment] ?? -Infinity) < 20) return;
    micTierAt[moment] = t;
    const fire = moment === 'momentum.fire';
    mic.then({ moment, priority: fire ? 2 : 1, side: fire ? 0.5 : moment === 'momentum.hot' ? 0 : 0.2, crowd: fire ? { moment: 'crowd.erupt', n: 2 } : undefined });
  }

  /** A possession-changing timer: only fires if the possession it was scheduled in is still the live one. IMPROVE (2026-10-06) #6
   *  #13: on the mode's clock (after) — it waits out a pause, and dispose ends it (ended, the token bumped, the queue emptied). */
  /** #2 #3 / NB-1: the OPPONENT pick and the win rule as they stand now — read at load AND again at TAP TO START (onPlay). */
  function readRules(): { knobs: typeof knobs; winCond: WinRule } {
    return {
      knobs: ONEVONE_TIER[runTier()] ?? ONEVONE_TIER.pro,
      winCond: winRule(TARGET_SCORE, typeof window !== 'undefined' && winBy2Requested(window.location.search, { picked: readWinBy2Pick(), dev: process.env.NODE_ENV === 'development' })),
    };
  }

  /** THE WHISTLE STOPS THE PLAY (hoops/whistle, hoops.whistleStopsPlay): the call's hand-over, once everyone is down. */
  const whistle = new Whistle(() => possessionToken);
  function handOver(ms: number, against: 'me' | 'foe', go: () => void): void {
    whistle.handOver(ms, against, later, () => dunking || shooting || !!finish || !!foeDunkFlight || arc.active, go);
    if (whistle.dead) { dunkGather = null; shotBuffer.clear(); }
  }
  function later(ms: number, fn: () => void): void {
    const tok = possessionToken;
    after(ms / 1000, () => { if (!ended && possessionToken === tok) fn(); });
  }

  return {
    modeId: 'onevone', mood: 'goldenHour', camPreset: 'hoops',
    intro: 'walkIn', replay: true, replayCast: () => ({ bodies: [me.root, foe.root], loose: [ball] }),   // vis-hoops-court: the broadcast opens and replays the possession's best moment
    replaySkipAny: replaySkipOn,   // hoops-flow (owner 2026-11-12): any press — a flick, a trigger, a tap — skips the replay and the ball comes back
    // HOOPS BODY (2026-10-07): the body plays 1v1 through the hero's ControlSource; its claimed events land here
    body: COURT_BODY,
    onBody: (_ctx: ModeContext, ev: BodyEvent, view: BodyView): boolean => bodyCtl?.see(ev, view) ?? false,
    // NB-1 (HONEST-START): load() ran at page load, before the start screen's OPPONENT / WIN BY 2 picks — this run plays the pick
    onPlay(ctx: ModeContext) {
      if (myScore !== 0 || foeScore !== 0) return;   // only before the first bucket
      perfT.t0 = performance.now();   // lane/perf-grade: the grade's clock starts with play
      foeLens?.setTier(runTier());   // lane/hoops-round2 HOP-02: the pick's reaction delay
      evoStart(); putHud(ctx, { winBy2: winCond.winBy2 });   // lane/hoops-powers: the READY screen's form, card switch and tier (the load's seed)
      const r = readRules();
      if (r.knobs === knobs && r.winCond.winBy2 === winCond.winBy2) return;
      knobs = r.knobs; winCond = r.winCond;
      bumpStripChance = aiBumpStripChance(runTier()); bumpStripCooldown = bumpStripCooldownMs(runTier());   // OV75-1
      foeBrain?.setAggression(knobs.defenderAggression);
      nerveTheAttacker();
      putHud(ctx, { winBy2: winCond.winBy2 });
      console.info(`[1V1-RULES] at start: opponent ${runTier()} (poke ${knobs.defenderAggression}, drive ×${knobs.attackerAggression}) · ${winCond.winBy2 ? `win by 2, cap ${winCond.cap}` : `first to ${winCond.target}`} · bump strip ${bumpStripChance}`);
    },

    async load(ctx: ModeContext) {
      resetBigPlays();   // lane/cam-impact
      // ONE BUS PER MOUNT, OWNED BY THE HARNESS. This mode built its own, which worked and was
      // INAUDIBLE: the crowd swell and the tier sting are bound to the harness's bus, and there was
      // exactly one onTierChange subscriber in the game. Same reports, same weights, now heard.
      mbus = ctx.momentum;
      hud = (u) => putHud(ctx, u);   // IMPROVE (2026-10-06) #11: through the on-change memo
      p6Location = ctx.location; p6MyStreak = 0;
      onevoneVenue = mountVenue(ctx, 'basketball_h2h', { keepGameplayCamera: true, location: ctx.location });
      if (!onevoneVenue) { VenueKit.buildCourt(ctx.scene, 'venice'); applyOceanCourt(ctx.scene, 'venice'); }
      const lm = loadMarks(); lm.mark('venue');   // lane/improve-hoops phase 3: the load's stages (logging only)
      me = await CharacterPipeline.spawnPlayer(ctx.scene, cfg.heroUrl, { position: MY_SPAWN.clone(), yawRad: Math.PI, startClip: SPORT_CLIP.idle });
      // hoops-builder phase B: the hero's ratings, and his body drawn at his playing height (casual runs; the standard frame otherwise)
      rated = await loadRatedTuning(ctx.scene.metadata); ratedBase = rated; evoSeedRun = undefined; heroDrawnScaled = ratedLookScale(rated) !== 1;
      if (heroDrawnScaled) applyProportions(me, { heightScale: ratedLookScale(rated), buildScale: 1 });
      console.info(`[1V1-RATED] ${ratedLog(rated)}`); lm.mark('body.hero');
      ring?.dispose(); ring = mountPlayerRing(ctx.scene, me.root, { color: '#22d3ee', icon: readPlayerIcon() });   // PLAYER RING
      me.secondary?.setLookTarget(() => bankLook.target() ?? ball?.position ?? null);    // Phase 2: eyes on the ball (hoops-shot-content: on the glass through a called bank)
      neverBindPose(me.animator, SPORT_CLIP.idle); installSafePlay(me.animator, 'onevone-me');
      ctx.groundLock?.track(me.root, me.skeleton);
      foe = await CharacterPipeline.spawnNpc(ctx.scene, cfg.heroUrl, { position: FOE_SPAWN.clone(), tint: '#ff2d78', startClip: SPORT_CLIP.idle });
      lm.mark('body.foe');
      tintGarmentSlot(foe, SLOT_KEYS.jersey, '#ff2d78');   // suite pass: the rival wears the rival's colour (the tint alone was only a roster seed)
      foe.secondary?.setLookTarget(() => ball?.position ?? null);
      neverBindPose(foe.animator, SPORT_CLIP.idle); installSafePlay(foe.animator, 'onevone-foe');
      ctx.groundLock?.track(foe.root, foe.skeleton);
      applyInertialBlend(me.animator); applyInertialBlend(foe.animator);   // AF-1: off (the knob's default) leaves both bodies linear
      // DUNK MOTION phase 11 (owner: right-handed "every dunk, every body"): both players' dunk family onto the right hand
      console.info(`[DUNK-HAND] 1v1 right-handed dunks: ${rightHandDunks(me.animator, me.skeleton)} / ${rightHandDunks(foe.animator, foe.skeleton)} clips mirrored`);
      // HOOPS MOTION phase 3 (owner round 2: right-handed everywhere): the whole bball_* family too, captures included (built by
      // installOpponentMotion at spawn) — a clip's side is now the side the athlete is drawn doing it on
      console.info(`[HOOPS-HAND] 1v1 right-handed hoops: ${rightHandHoops(me.animator, me.skeleton)} / ${rightHandHoops(foe.animator, foe.skeleton)} clips mirrored`);
      // HOOPS MOTION phase 4b (U4): the dribble loops in the LEFT hand — runtime mirrors of the right-handed loops, for the tree's ballHand
      console.info(`[HOOPS-HAND] 1v1 left-hand dribble loops: ${leftDribbleTwins(me.animator, me.skeleton).length} / ${leftDribbleTwins(foe.animator, foe.skeleton).length}`);
      leftMoveTwins(me.animator, me.skeleton);   // hoops-moves (owner 10-20): the spin's left-hand body (anim/leftMoveTwins)
      onevoneVenue?.hidePlaceholders();  // M74
      lm.mark('clips');

      ball = MeshBuilder.CreateSphere('ball', { diameter: 0.24 }, ctx.scene);
      void dressBall(ball, 'basketball');   // Meshy ball skin rides the physics sphere (visual only)
      // IMPROVE (2026-10-06) #20: the hot hand's trail is STOPPED while it is off (applyTrail 'off' left it running at rate 0)
      shotTrail?.dispose(); shotTrail = EffectsKit.ballTrail(ctx.scene, ball); shotTrail.stop(); shotTrailLevel = 'off';
      ballSim = new BallSim(ball, 0.12);
      rightHandBall(ball);   // HOOPS MOTION phase 3: rig LeftHand is the right hand on screen — its palm is the right's mirror
      attachBallToHand(ball, me.skeleton, hoopsHand(me));
      ambient?.dispose(); ambient = EffectsKit.ambient(ctx.scene, 'venice');   // IMPROVE (2026-10-06) #12: kept, so dispose can take it
      // IMPROVE (2026-10-06) #7: the second, untracked ballTrail is gone — it emitted 'soft' forever, so the ball streaked on every
      // possession and the hot hand's trail (momentum ≥ 70) meant nothing; it was never disposed either (#12)
      handleFx?.dispose(); handleFx = mountHandleFx(ctx, { carry: () => (possession === 'mine' ? meCarry : null) });   // hoops-defense-fx
      hoopsFx?.dispose(); hoopsFx = mountHoopsCourt(ctx, { kind: 'onevone', rim: RIM, bodies: () => [me?.root, foe?.root], final: () => ended, progress: () => Math.max(myScore, foeScore) / TARGET_SCORE });
      hoopJuice?.dispose(); hoopJuice = new HoopJuice(ctx.scene, RIM);   // A+ P0: juice-only ring + net, material clones — no meshy_hoop_* transform is touched
      movingNet?.dispose(); movingNet = mountMovingNet(ctx.scene, RIM, () => ball, (ctx.scene.metadata as { felTier?: string } | null)?.felTier === 'mobile');   // lane/hoops-anim: the net moves (hoops.movingNet)
      rimNetFeel?.dispose(); rimNetFeel = mountRimNetFeel(ctx.scene, RIM);   // phase4 #23
      meter3d?.dispose(); meter3d = mountShotMeter3D(ctx.scene);
      // THE MIC: the court's MC (by ctx.location) and the rival in a court regular's voice; the banks load in the background
      mic?.dispose(); mic = new ModeMic(ctx, { groups: ['game', 'names'], court: ctx.location, players: { foe: HOOPERS[0] } });
      micOpened = false; micFiller = false; micStands = null; micLiveAt = null; micRun = 0; micDry = 0; micPoint.us = false; micPoint.them = false;
      micSaidAt = -Infinity; for (const k of Object.keys(micTierAt)) delete micTierAt[k]; for (const k of Object.keys(micCool)) delete micCool[k];   // the mode is one closure for every run: a rematch starts with no cooldowns
      // IMPROVE (2026-10-06): a rematch starts clean — the clock and its queue (#6), no flight (#5), the HUD memo (#11), the hint (#1),
      // the pips (#10), the box (#4); the OPPONENT pick (#2) and the win rule (#3) are read for this run
      modeClock = 0; bannerUntil = 0; timers.length = 0; lastUpdateMs = -1; meFlightTick = null; foeFlightTick = null;
      ctx.camDirector.holdAir(false);   // CAM-4: no flight, so no dunk framing held over from the last run
      hudMemo.clear(); hintShown = ''; hintAt = 0; hintPossession = null; pips = ''; box = emptyBox();
      perfT.timed = 0; perfT.greens = 0; perfT.t0 = performance.now();   // lane/perf-grade
      knobs = ONEVONE_TIER[runTier()] ?? ONEVONE_TIER.pro;
      bumpStripChance = aiBumpStripChance(runTier()); bumpStripCooldown = bumpStripCooldownMs(runTier());   // OV75-1
      winCond = winRule(TARGET_SCORE, typeof window !== 'undefined' && winBy2Requested(window.location.search, { picked: readWinBy2Pick(), dev: process.env.NODE_ENV === 'development' }));
      console.info(`[1V1-RULES] opponent ${runTier()} (poke ${knobs.defenderAggression}, drive ×${knobs.attackerAggression}) · ${winCond.winBy2 ? `win by 2, cap ${winCond.cap}` : `first to ${winCond.target}`} · bump strip ${bumpStripChance}`);
      if (typeof window !== 'undefined') {
        handle = rated.tuning.handle;   // hoops-builder: the Handle rating (BASELINE_HANDLE at 50); ?handle= below still wins
        const q = Number(new URLSearchParams(window.location.search).get('handle'));
        if (Number.isFinite(q) && q > 0) { handle = Math.max(0, Math.min(100, q)); console.info(`[1V1-HANDLE] handle ${handle} (override)`); }
        evoStart();   // lane/hoops-powers: the court dealt at load (the tip re-deals it with the READY picks)
      if (process.env.NODE_ENV === 'development') { const dev = (window as unknown as { __FEL_DEV__?: { hoopsEvo?: unknown } }).__FEL_DEV__; if (dev) dev.hoopsEvo = () => evoC; }   // the evidence rig's seam (dev only)
        dummyFoe = process.env.NODE_ENV === 'development' && new URLSearchParams(window.location.search).get('dummy') === '1';
        if (dummyFoe) console.info('[1V1-DEV] dummy defender: the rival stands still');
      }
      if (process.env.NODE_ENV === 'development') { const dev = (window as unknown as { __FEL_DEV__?: { hoopJuiceUsed?: unknown } }).__FEL_DEV__; if (dev) dev.hoopJuiceUsed = hoopJuice.used; }
      SoundKit.startAmbient('stadium');

      localSource = new LocalInputSource();
      // M69: when driven by an agent (?agent=1), the hero slot reads from the
      // AgentControlSource instead of local input. Human play is untouched.
      const agentCtl = agentBridge() ? new AgentControlSource() : null;
      if (agentCtl) {
        ctx.agent.control = agentCtl;
        ctx.agent.getScore = () => myScore;
      }
      // HOOPS BODY (2026-10-07, Mirror & coaching Phase 7): the body's reads merged into the pad's (lib/move/bodyControlSource) —
      // with no body in frame the merge IS the pad's Intent, field for field, so button play is unchanged
      bodyCtl = new BodyControlSource({ role: () => (possession === 'mine' ? 'offense' : 'defense'), view: () => ctx.body?.() ?? null, meter: () => shotMeter ?? null, hand: () => meCarry?.handAfterMove ?? 'Right', emit: (e) => OneVOneMode.onInput(ctx, e) });
      meSlot = new PlayerSlot('me', agentCtl ?? new MergedControlSource(localSource, bodyCtl), true);
      // NETPLAY (2026-09-12): with ?net=<room> the opponent is driven by a remote player instead
      // of the DefenderBrain. Exactly the ?agent=1 precedent above — one source swap, and with no
      // flag present nothing is constructed and nothing connects.
      net = attachNetplay('onevone');
      // lane/online-play: the rival's slot is the other human while one is in the room, the AI otherwise (a seat nobody took, a
      // player who left) — so the AI source is built either way (lib/net/attach.ts seatSource)
      const foeAi = !net || net.play.enabled ? new AISource(foe.root.position, {
        // getAbsolutePosition, NOT .position: while the ball rides a hand it
        // is PARENTED to the hand bone and .position is a palm-local offset
        // (~origin). Fed that, the defender's deny point collapsed onto the
        // rim — measured live: the "defender" parked at (0, 0.3) and never
        // marked anyone, in every game this mode has ever played.
        ball: () => ball.getAbsolutePosition(), hoop: () => RIM, allies: () => [], foes: () => [me.root.position],
      }, (foeLens = new ReactiveDefender(foeBrain = new DefenderBrain(knobs.defenderAggression, null, roll)))) : null;   // IMPROVE (2026-10-06) #2: the tier's poke (PRO 0.7, as always)
      foeSlot = net && !net.play.enabled
        ? new PlayerSlot('foe', net.sourceFor('foe'), false)   // net.mirrorOn 0: the wire alone, exactly as before
        : new PlayerSlot('foe', net ? net.seatSource('foe', foeAi) : foeAi!, false);
      // lane/hoops-online SIDE BY SIDE: P2's pad (or the keyboard) drives the rival, read through P1's camera (one screen, one frame of
      // reference); the AI drives him until P2 sits and tips off — and always when nobody does
      sbs?.dispose(); sbs = null; sbsAttacker = null;
      if (!net && foeAi && typeof window !== 'undefined' && sideBySideRequested(window.location.search)) {
        const seats = new SideBySide(ctx.input);
        sbs = seats;
        seats.onChange = () => putHud(ctx, seats.hud());
        seats.attach();
        putHud(ctx, seats.hud());
        const ai = foeAi;
        const p2 = (dt: number): Intent => { const i = seats.p2Source.poll(dt); const w = camWorld(ctx, i.moveX, i.moveY); return { ...i, moveX: w.x, moveY: -w.z }; };
        foeSlot = new PlayerSlot('foe', { poll: (dt) => (seats.headToHead ? p2(dt) : ai.poll(dt)) }, false);
        // P2's stick is already on the court (p2 above), so his attacker's world is the mover's own: +moveY = −z
        sbsAttacker = new HumanAttacker(() => foeSlot.intent, (mx, my) => ({ x: mx, z: -my }));
        console.info('[1V1-SBS] side by side: the join card is up');
      }
      foeLens?.setTier(runTier());   // lane/hoops-round2 HOP-02: the brain sees through the reaction lens (the tier's delay)

      lm.mark('court.fx');
      // Phase 4: Havok contact bodies. If the physics wasm is unavailable
      // the mode falls back to the kinematic path unchanged.
      try {
        contact = new ContactSystem();
        await contact.init(ctx.scene);
        const capsule = capsuleRadius1v1();   // #273 T-C: 0.55 (× 2 = BODY_STANDOFF) with the separation on, the default 0.38 off
        contact.addBody('me', me.root, { radius: capsule });
        contact.addBody('foe', foe.root, { radius: capsule });
      } catch (e) {
        console.warn('[1v1] physics unavailable, kinematic fallback:', e);
        contact = null;
      }
      lm.mark('physics');

      meDribble = new DribbleController();
      meDribble.setFacing(Math.PI);           // spawned facing the rim (yaw π)
      meDribbleSM = new DribbleStateMachine();
      void meDribbleSM;
      meAnimTree = new BasketballAnimTree(me.animator);
      MoveDip.for(ctx.scene, me.skeleton, me.root, (n) => me.animator.groupFor(n));   // hoops-dip (owner 10-20; BEFORE MoveLegs: both insert first, so the pass runs moveLegs → the dip → the foot planter): the body sinks into the crossover / momentum cross / behind-the-back (anim/moveDip)
      meAnimTree.attachSteer(HipSteer.for(ctx.scene, me.skeleton, me.root));   // hoops-p05 (owner 2026-11-10, the hero's slide): insert-first and BEFORE MoveLegs is built, so the pass runs moveLegs (the loop's pelvis under a reach) → the steer → the dip
      meAnimTree.attachLegs(MoveLegs.for(ctx.scene, me.skeleton, (n) => me.animator.groupFor(n), (n) => variantFor(n, me.animator.clipNames)));   // H2: the legs keep running under a handle move (hoops-p05: + the name the animator really plays, for the defensive beats' loop)
      foeAnimTree = new BasketballAnimTree(foe.animator);
      steadyOff?.(); steadyOff = steadyPass(ctx.scene);   // lane/hoops-steps-2: a clip that ends on one body no longer freezes the other for a frame (anim.steadyPassOn)
      setModeSlideSteps(true); if (slideStepsOn()) { foeAnimTree.attachAiSteer(HipSteer.for(ctx.scene, foe.skeleton, foe.root)); foeAnimTree.attachAiLegs(MoveLegs.for(ctx.scene, foe.skeleton, (n) => foe.animator.groupFor(n), (n) => variantFor(n, foe.animator.clipNames))); }   // lane/hoops-steps: the rival's hips turn with his travel too, and his legs step under a raised hand (built in the hero's order)
      meFootPlant = new FootPlant(me.skeleton, me.meshes[0] as never);
      foeFootPlant = new FootPlant(foe.skeleton, foe.meshes[0] as never);   // HOOPS MOTION phase 3b: every body plants
      // BIOMECH-HOOPS-WAVE1: the Posture Poses layer on both bodies — mounted BEFORE the carries (observer order = add
      // order: the dribble arm must solve against the posed shoulders). The layer owns the eyes; the secondary head-look
      // is stood down (it looked at ball.position — a palm-LOCAL offset while carried, i.e. the world origin).
      me.secondary?.setLookTarget(() => null); foe.secondary?.setLookTarget(() => null);
      // IMPROVE (2026-10-06) #8: `net?.dispose(); net = null` stood here — it closed the socket the rival's slot had just been built
      // from (and every net.tick after it was a no-op), so ?net= hung up during load. It is in dispose(), where its comment said it was.
      mePosture?.dispose(); foePosture?.dispose();
      // DEV `?pp=0` (HOOPS-DEPTH S7): no Posture Poses layer on either body — the foot-plant probe's A/B for what the layer does to the feet
      const ppOff = process.env.NODE_ENV === 'development' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('pp') === '0';
      if (ppOff) console.info('[1V1-DEV] posture layer OFF (?pp=0)');
      if (!ppOff) mePosture = mountPostureLayer(ctx.scene, me.skeleton, me.root, () => meRest.dress(feedFor(meBio, possession === 'mine' ? RIM : foe.root.position, possession === 'mine' ? RIM : ballWorld(), meMotion, Math.max(1 - turbo.t01, meIntensity01 * 0.7), myJumpAge !== Infinity || dunking)), '1V1-PP');   // (+ h3-handler: meRest.dress) DRIBBLE PACE: a sprint LOOKS like work
      LocoAccent.for(ctx.scene, me.skeleton, me.root, () => accentState(meAnimTree)); meRest.mount(ctx.scene, me.skeleton, me.root);   // (+ h3-handler: the protect's sink, same slot)   // hoops-dip movement pass: the decel step and the push-off drawn on the body (anim/locoAccent; after the posture, before the carry)
      if (!ppOff) foePosture = mountPostureLayer(ctx.scene, foe.skeleton, foe.root, () => feedFor(foeBio, possession === 'mine' ? me.root.position : RIM, possession === 'mine' ? ballWorld() : RIM, foeMotion, 0, foeBlockJumpAge !== Infinity || !!foeDunkFlight), '1V1-PP-FOE');
      // HOOPS MOTION phase 3c: THE MOTION LAYERS (anim/motionLayers — the dunk pass's, lifted out of DunkMode) on both bodies: the limb drag
      // insert-first (the legs only in the air, the ball arm left on its clip around a release), the side lean right after the posture
      // layer (before the carries, whose reach solves against the leaned shoulders), and — after every arm writer below — the hinge
      meLayers?.dispose(); foeLayers?.dispose();
      meLayers = mountMotionLayers({ scene: ctx.scene, skeleton: me.skeleton, root: me.root, ball, hinge: false });
      foeLayers = mountMotionLayers({ scene: ctx.scene, skeleton: foe.skeleton, root: foe.root, ball, hinge: false });
      meCarry?.dispose(); foeCarry?.dispose();
      meCarry = mountBallCarry({ scene: ctx.scene, ball, root: me.root, skeleton: me.skeleton, hoops: true });     // HOOPS MOTION phase 3: the hoops carry
      foeCarry = mountBallCarry({ scene: ctx.scene, ball, root: foe.root, skeleton: foe.skeleton, hoops: true, idleStride: false });   // IMPROVE (2026-10-06) #16: no stride clock while he is not dribbling
      meReach?.dispose(); foeReach?.dispose();
      meReach = mountRimReach({ scene: ctx.scene, skeleton: me.skeleton, root: me.root, ball, rim: RIM, ringR: RIM_RADIUS, court: BOARD_NORMAL, others: () => [foe.root] });
      foeReach = mountRimReach({ scene: ctx.scene, skeleton: foe.skeleton, root: foe.root, ball, rim: RIM, ringR: RIM_RADIUS, court: BOARD_NORMAL, others: () => [me.root] });
      meLayers.mountHinge(); foeLayers.mountHinge();   // HOOPS MOTION phase 3c: the hinged arm LAST — after the carries and the rim reaches
      meHandSmooth?.dispose(); foeHandSmooth?.dispose();
      meHandSmooth = mountHandChangeSmooth({ scene: ctx.scene, skeleton: me.skeleton, readCarry: () => (meCarry ? { active: meCarry.active, hand: meCarry.hand === 'Left' ? 'Left' : 'Right', speedMps: meVelEst.length(), timeSec: performance.now() / 1000 } : null) });
      foeHandSmooth = mountHandChangeSmooth({ scene: ctx.scene, skeleton: foe.skeleton, readCarry: () => (foeCarry ? { active: foeCarry.active, hand: foeCarry.hand === 'Left' ? 'Left' : 'Right', speedMps: foeVelLast.length(), timeSec: performance.now() / 1000 } : null) });
      meContactReact?.dispose(); foeContactReact?.dispose();
      meContactReact = mountContactReactVaried({ scene: ctx.scene, skeleton: me.skeleton });
      foeContactReact = mountContactReactVaried({ scene: ctx.scene, skeleton: foe.skeleton });
      contactPoses?.dispose(); handChecks.reset(); contactPoses = mountContactPoses(ctx.scene, () => handChecks.pairs);   // lane/hoops-round2 HOP-04: after the hinge (drawn only, put back after the draw)
      // HOOPS MOTION phase 4b (U21): a handle move's contact hands are the carry's reach over the clip's own keys — the drag skips them
      { const mc = meCarry, fc = foeCarry; meLayers.setContactHands(() => mc?.move?.contactRig ?? []); foeLayers.setContactHands(() => fc?.move?.contactRig ?? []); }
      for (const b of [me, foe]) { DrawnFacing.for(ctx.scene, b.root); FootGlide.for(ctx.scene, b.skeleton, b.root); }   // hoops-dip movement pass: no one-frame facing snap is DRAWN (core/DrawnFacing: the game keeps the movement's); no foot skates over the floor (anim/footGlide; last on the pass)
      mePolish?.dispose(); foePolish?.dispose();   // lane/anim-polish: the last word on each body's drawn pose (anim/animPolish: planted feet, the head on the man / the loose ball, the hands on the ball; drawn only, put back after the draw)
      mePolish = mountAnimPolish({ scene: ctx.scene, skeleton: me.skeleton, root: me.root, ball, tag: 'me', role: () => (possession === 'mine' ? 'carrier' : 'defender'), man: () => foe.root.position, ballLoose: () => loose || arc.active, onBall: () => possession === 'mine' && !arc.active, dribbleHand: () => polishDribbleHand(me.skeleton, meCarry?.active ? (meCarry.crossing ? 'both' : meCarry.handBone) : null) });
      foePolish = mountAnimPolish({ scene: ctx.scene, skeleton: foe.skeleton, root: foe.root, ball, tag: 'foe', role: () => (possession === 'mine' ? 'defender' : 'carrier'), man: () => me.root.position, ballLoose: () => loose || arc.active, onBall: () => possession !== 'mine' && !arc.active, dribbleHand: () => polishDribbleHand(foe.skeleton, foeCarry?.active ? (foeCarry.crossing ? 'both' : foeCarry.handBone) : null) });
      popGuard?.dispose(); popGuard = mountPopGuard(ctx.scene, [me, foe], () => ball);   // lane/hoops-anim: the drawn pose's pops eased (anim.popGuard), mounted after the polish
      shotMeter = new ShotMeter();
      ftLine?.dispose(); ftLine = new FreeThrowLine({ scene: ctx.scene, ball, rim: RIM, rimFloor: RIM_FLOOR, out: BOARD_NORMAL, tag: '1V1', meter3d: () => meter3d,   // hoops-shot-content
        shooter: () => ftBody(me, meAnimTree, meCarry), others: () => [ftBody(foe, foeAnimTree, foeCarry)], held: () => meSlot.intent.actionHeld > 0.02,
        place: (b, p, yaw) => place(b.root === me.root ? 'me' : 'foe', b.root, p, yaw), tickBodies: (dt, loop) => { if (loop) meAnimTree.update(ftIdleInput(dt, true)); foeAnimTree.update(ftIdleInput(dt, false)); },
        hud: (u) => putHud(ctx, u), banner: (t, ms) => bannerFlash(ctx, t, ms), score: (n) => { myScore += n; ctx.setHud({ score: myScore }); return checkGameOver(ctx); },
        camera: (_dt, snap) => (snap ? ctx.camDirector.snapTo(me.root.position, RIM) : ctx.camDirector.update(me.root.position, FT_STILL, RIM)) });
      turbo = new TurboMeter();
      arc = new ShotArc();
      myScore = 0; foeScore = 0; momentum = 0; ended = false; foeStunSec = 0; foeFloored = false; loose = false;
      ctx.heroRef.current = me.root;
      ctx.objectiveRef.current = RIM;
      mbus.reset();
      mbus.onTierChange((tier, prev) => {
        if (tier === 'on_fire') { bannerFlash(ctx, "YOU'RE ON FIRE!", 1100); SoundKit.play('crowdCheer', { volume: 0.7 }); }
        else if (tier === 'hot') bannerFlash(ctx, 'HEATING UP…', 800);
        else if (tier === 'cold') bannerFlash(ctx, 'GONE COLD', 700);
        micTier(tier, prev);   // THE MIC
      });
      // lane/hoops-cam (owner 2026-11-21): the HIGH SIDELINE view is the 1v1 play camera (`hoops.oneVOneCam` 1; 0 = the follow, as
      // shipped; SELECT / C switches for the run). It frames the midpoint of the two bodies, and keeps both and the rim in frame.
      highDir = ctx.camDirector;
      ctx.camDirector.setHighView({ court: ONEVONE_CAM_COURT, on: () => feel('hoops.oneVOneCam', ONEVONE_CAM) >= 0.5, frame: highFrame });
      ctx.camDirector.snapTo(me.root.position, RIM);
      ctx.juice.calloutSpot = () => uprightCalloutSpot(ctx.scene.getEngine().getRenderingCanvas());   // lane/touch-fix-1: on an upright phone the message lay over the top button
      assertSpawned(ctx.scene, { hero: me.root, minWorldMeshes: 6, modeId: 'onevone' });
      lm.mark('rigs');
      resetPositions();
      { const w = await warmCourtShaders(ctx.scene); if (w) { lm.mark('warm'); console.info(`[1V1-LOAD] shader warm: ${w.meshes} meshes, ${w.ready ? 'all ready' : 'capped'}`); } }   // lane/cam-impact
      putHud(ctx, { score: myScore, foeScore, target: TARGET_SCORE, momentum: 0, turbo: 100, winBy2: winCond.winBy2, shotPips: '' });   // IMPROVE (2026-10-06) #3 #10 #11
      // lane/perf-grade: the live tally — the box, the release timing and the run's score and clock, read about once a second by the HUD chip
      perfDrop?.(); perfDrop = perfLiveSource('hoops1v1', () => ({ foeScore, ...box, perfTimed: perfT.timed, perfGreens: perfT.greens, perfScore: myScore, perfOpp: foeScore, perfTarget: TARGET_SCORE, perfSec: (performance.now() - perfT.t0) / 1000 }));
      // lane/perf-grade: the grade rig's seam (dev only) — play to n instead of the run's target, so a played rig run reaches the real
      // ending (checkGameOver, ctx.end) inside one hold of the shared lock
      if (process.env.NODE_ENV === 'development') (ctx.scene.metadata ??= {}).perfGrade = { playTo: (n: number) => { TARGET_SCORE = n; winCond = winRule(n, false); putHud(ctx, { target: n }); } };
      // dev probes (ONEVONE-DEFENSE-LOGIC): the possession machine, readable without the HUD
      if (process.env.NODE_ENV === 'development') {
        (ctx.scene.metadata ??= {}).onevone = { possession: () => possession, defPhase: () => defPhase, attackPhase: () => attacker.phase, foeRoot: foe.root, myJumpAge: () => myJumpAge, block: () => contestJump(ctx), driveSpeed: () => foeVelLast.length(), takingCharge: () => takingCharge, flightK: () => dunkFlight?.k ?? -1, contacts: () => devContacts.slice(), luck: (v: number | null) => { defenseLuck = v; }, bumpAge: () => bumpAge, handUp: () => ({ me: meHandUp, foe: foeHandUp }), animState: () => ({ me: meAnimTree.state, meHeld: meAnimTree.held ?? '' }), carry: () => ({ mine: possession === 'mine' && carrying, active: !!meCarry?.active, side: meCarry?.side ?? '', hand: meCarry?.hand ?? '' }), /* HOOPS MOTION phase 3: the hand each live dribble is on (the athlete's, as drawn) — the probe's deliberate off-hand frames */ carryHands: () => { const o: Record<string, string> = {}; if (meCarry?.active) o.me = meCarry.hand[0]; if (foeCarry?.active) o.foe = foeCarry.hand[0]; return o; }, ended: () => ended, kinetic: () => ({ ...kin, ltHeld, cuts: meDribble.cuts, vault: !!vault, dist: distXZ(me.root.position, foe.root.position), closing: (() => { const d = foe.root.position.subtract(me.root.position); d.y = 0; const l = d.length(); return l > 1e-3 ? -(foeVelLast.x * d.x + foeVelLast.z * d.z) / l : 0; })(), loose, meSpeed: meVelEst.length() }), post: () => ({ posting, spinning: !!spin, brace: !!meSlot.intent.brace, can: canPostUp(me.root.position, RIM_FLOOR, foeStunSec > 0 || foeFloored ? null : foe.root.position), carrying, shooting, finish: !!finish, gather: !!gather, foeStun: foeStunSec, armed: spinArmed, pump: pumpWindow, glass: !!banked, held: meAnimTree.held ?? '' }), foeJob: () => (foeBrain?.boxing ? 'boxout' : foeBrain?.job ?? ''), foeBoxing: () => !!foeBrain?.boxing, defend: () => { if (!ended && possession === 'mine') startDefense(ctx, 'PROBE — DEFEND!'); }, offense: () => { if (!ended) resetPositions(); }, standing: () => { /* DEFENSE-LOOK probe geometry: me a stride in front of the rim with the ball, the rival stunned, the tank full — the standing dunk's set-up */ if (ended) return false; if (possession !== 'mine') resetPositions(); foeStunSec = 1.6; me.root.position.set(RIM_FLOOR.x + 0.35, 0, RIM_FLOOR.z + 1.15); meDribble.vel.set(0, 0, 0); meDribble.setFacing(yawTo(me.root.position, RIM_FLOOR)); turbo.t01 = 1; console.info('[1V1-CONTACT] probe standing geometry set'); return true; }, poster: () => { if (ended) return false; /* A poster needs three things at once: my possession, a run-up, and a defender ON HIS FEET inside 1.5 m    between me and the ring. A driver cannot arrange that — bumping him on the way in keeps him STUNNED,    and 1v1 passes a null defender while he is stunned, so contestDrive returns its no-defender sentinel    (t NaN lateral NaN) and the contact dunk can never be read. This seam sets the geometry up exactly    once, the same way defend()/offense() exist so a probe can reach either possession deterministically. */ if (possession !== 'mine') resetPositions(); foeStunSec = 0; foeFloored = false; posterVictim = null; victimSlide = null; const toRim = RIM_FLOOR.subtract(me.root.position); toRim.y = 0; if (toRim.lengthSquared() < 1e-4) return false; toRim.normalize(); /* far enough out for a real run-up: the dribble controller integrates its own velocity from the stick    and discards a direct write, so the drive-dunk speed minimum is only met by actually accelerating. */ me.root.position.set(RIM_FLOOR.x - toRim.x * 5.2, 0, RIM_FLOOR.z - toRim.z * 5.2); foe.root.position.set(RIM_FLOOR.x - toRim.x * 1.3, 0, RIM_FLOOR.z - toRim.z * 1.3); face(foe.root, yawTo(foe.root.position, me.root.position)); meDribble.setFacing(yawTo(me.root.position, RIM_FLOOR)); meDribble.vel.copyFrom(toRim.scale(6.2)); turbo.t01 = 1; console.info('[1V1-CONTACT] probe poster geometry set'); return true; } };   // BIOMECH-HOOPS-WAVE1: `defend()` / `offense()` let a probe reach either possession deterministically
        const dev = (window as unknown as { __FEL_DEV__?: { hoopsPosture?: unknown } }).__FEL_DEV__;
        if (dev) dev.hoopsPosture = { me: () => mePosture?.layer.get() ?? null, foe: () => foePosture?.layer.get() ?? null, bio: () => ({ me: { ...meBio }, foe: { ...foeBio } }) };   // BIOMECH-HOOPS-WAVE1 probes
        latency?.reset();   // CO-3: the probe's API, beside the posture seams
        const latApi = { stats: () => latency?.stats() ?? {}, samples: () => latency?.samples() ?? [], table: (minN = 20) => pressTable(latency?.stats() ?? {}, minN), reset: () => latency?.reset() };
        (ctx.scene.metadata ??= {}).hoopsLatency = latApi; if (dev) (dev as { hoopsLatency?: unknown }).hoopsLatency = latApi;
      }
    },

    onInput(ctx: ModeContext, e: FelInput) {
      SoundKit.unlock();
      localSource.feed(e);
      latency?.feed(e, pressDevice((globalThis as { event?: unknown }).event, ctx.input.gamepadActive, e.src), performance.now());   // CO-3
      if (e.t === 'stick' && e.side === 'L') stickTouch = pressDevice((globalThis as { event?: unknown }).event, ctx.input.gamepadActive, e.src) === 'touch';   // lane/touch-2k
      if (net?.play.drawing) return;   // lane/online-play: the other page runs this possession — my presses ride my slot to it
      if (e.t === 'stick' && e.side === 'R') {   // MODE-STICK-FACE: R stick → the director's look orbit — except on the floor with the ball, where it is the DRIBBLE STICK (2K)
        if (posting && carrying && !shooting && !dunking) {   // POST HOOK (2K20): with the post held the stick is the SHOT stick
          postStick = { x: e.x, y: e.y };
          if (!stickShot && e.y < -0.5 && Math.abs(e.x) > 0.3) { stickShot = { side: e.x > 0 ? 'right' : 'left', shimmy: !!meSlot.intent.sprint, started: false, shimmied: false }; shimmyLeft = stickShot.shimmy ? 0.22 : 0; }
          rStick.reset(); lookX = 0; lookY = 0;
        } else {
        const onFloor = carrying && possession === 'mine' && !shooting && !dunking;   // H1 H-04: handling, not just "free" — a busy-frame gesture is BUFFERED, not reset
        if (onFloor) { rStick.diagMin = flickDiagMin(pressDevice((globalThis as { event?: unknown }).event, ctx.input.gamepadActive, e.src) === 'touch'); stickGestures.push(...rStick.feed(e.x, e.y, performance.now() / 1000)); lookX = 0; lookY = 0; }   // lane/flick-slices: a touch flick reads equal 45° slices (touch.flickEqualSlices); a pad and the keys keep DIAG_MIN
        else { rStick.reset(); lookX = e.x; lookY = e.y; }
        }
      }
      if (e.t === 'trigger' && e.side === 'L') ltHeld = e.value > 0.5;   // HOOPS KINETIC: LT is the drift modifier
      // HOOPS KINETIC: the FOOTSTOOL — a jump on a loose ball with the rival between me and it goes off his shoulders
      if (e.t === 'button' && e.btn === 'Y' && e.pressed && loose && myJumpAge === Infinity && meStunSec === 0 && !meFloored && footstoolRead(me.root.position, foe.root.position, ballSim.pos)) {
        footstoolUntil = performance.now() + FOOTSTOOL.holdSec * 1000; myJumpAge = 0; kin.footstools++;
        meAnimTree.beat('bball_block_reach'); if (contact?.isReady) contact.hop('me', FOOTSTOOL.hopVy);
        bannerFlash(ctx, 'FOOTSTOOL!', 600); SoundKit.play('whoosh', { pitch: 1.3, volume: 0.4 }); ctx.feel?.impact?.(0.2);
        console.info('[1V1-KIN] footstool'); return;
      }
      // HOOPS KINETIC: the poke on defense is a PARRY-VAULT when the driver is arriving, a DRIVE-BY when I am running beside him
      if (e.t === 'button' && e.btn === 'X' && e.pressed && possession === 'defense' && meStunSec === 0 && reachCooldown === 0 && !vault && !meFloored && !foeFloored && defPhase !== 'over') {
        const d = foe.root.position.subtract(me.root.position); d.y = 0; const dist = d.length();
        const closing = dist > 1e-3 ? -(foeVelLast.x * d.x + foeVelLast.z * d.z) / dist : 0;
        if (parryVaultRead(dist, closing, attacker.phase)) { parryVault(ctx); return; }
        if (driveByRead({ x: meVelEst.x, z: meVelEst.z }, me.root.position, foe.root.position)) { driveBySteal(ctx); return; }
      }
      if (dunking && e.t === 'button' && e.btn === 'X' && e.pressed) showtimePress = true;   // SHOWTIME: the timed flush
      // BLOCK / contest jump on defense: A leaves the floor. The BODY of it now lives in contestJump(), because the
      // same press also has to be reachable from the slot — see that function.
      if (e.t === 'button' && e.btn === 'Y' && e.pressed && contestJump(ctx)) {   // Triangle = BLOCK (2K map)
        /* jumped */
      } else if (e.t === 'button' && e.pressed && e.btn === 'L1') {
        // PHONE CONTROLS (rc8 check): BOX OUT / the planted foot is a held STANCE, and a tap of it had no answer unless a
        // rebound happened to be live. The stance going down is heard and named, once per press.
        SoundKit.play('uiTick', { pitch: 0.75, volume: 0.35 });
        ctx.juice.callout(possession === 'mine' ? 'FOOT PLANTED' : 'BOXING OUT', '#cbd5e1', 380);
      } else if (e.t === 'button' && e.pressed && (e.btn === 'Y' || e.btn === 'X')) {
        // MECHANICS PASS (2026-09-15): BLOCK and STEAL are defense verbs, and on offense (or mid-jump, or stunned) they did
        // nothing and said nothing — 41 % of deliberate presses on the run-2 probe. Each is answered with why.
        // 2K map: Triangle blocks, Square steals — and Square is the SHOT on offence, so only the block is refused there.
        if (possession !== 'defense') { if (e.btn === 'Y') refuse(ctx, 'BLOCK IS FOR DEFENSE'); }
        else if (meStunSec > 0) refuse(ctx, 'STUNNED');
        else if (e.btn === 'Y' && myJumpAge !== Infinity) refuse(ctx, 'ALREADY UP');
        else if (e.btn === 'X' && reachCooldown > 0) refuse(ctx, 'RECOVERING');
        // SCORECARD CONTROLS (2026-09-15): a steal thrown from out of range reached for nothing and said nothing (5 of 7
        // presses silent in the rc11 capture) — the reach is a commitment, so the distance is the answer
        else if (e.btn === 'X' && Vector3.Distance(me.root.position, foe.root.position) > 1.7) refuse(ctx, 'TOO FAR TO REACH');
      } else if (e.t === 'button' && e.pressed && e.btn === 'B' && possession === 'mine') {
        refuse(ctx, 'NO TEAMMATE TO SCREEN');   // Circle calls a screen in 3v3; one-on-one there is nobody to call
      } else if (e.t === 'button' && e.pressed && e.btn === 'B') {
        // HOOPS-DEPTH phase 3 (2026-09-23): TAKE THE CHARGE is a hold read in update (takingCharge) — the press itself said
        // nothing until a drive arrived, so a defender planting with nobody coming heard a dead button (mechanics probe:
        // B silent 2/7). The plant is announced on the press; a body that cannot plant says why.
        if (meStunSec > 0) refuse(ctx, 'STUNNED');
        else if (meFloored) refuse(ctx, 'ON THE FLOOR');
        else if (myJumpAge !== Infinity) refuse(ctx, 'IN THE AIR');
        else { SoundKit.play('uiTick', { pitch: 0.8, volume: 0.3 }); ctx.juice.callout('PLANTED — TAKE THE CHARGE', '#cbd5e1', 420); }
      }
      // The SHOT's gather is heard as SQUARE goes down (the meter it starts is a number, which reads as nothing).
      // There is no "SHOOT ON OFFENSE" refusal on this button any more: under the 2K map Square is the STEAL when
      // you do not have the ball, so refusing it on defence would have refused every poke in the game.
      if (e.t === 'button' && e.btn === 'X' && e.pressed && possession === 'mine') SoundKit.play('uiTick', { pitch: 0.7, volume: 0.3 });
    },

    update(ctx: ModeContext, dt: number) {
      latency?.tick();   // CO-3: one mode frame
      if (!ctx.input.keyRStick) { ctx.input.keyRStick = true; keyBus = ctx.input; }   // H1 H-19: the keyboard R stick is on in hoops
      if (net && net.play.frame(ctx, dt, netHooks)) return;   // lane/online-play: the other page runs this possession — this one draws it
      if (sbs && sbs.step === 'join') sbs.go(false);   // lane/hoops-online: the card's START was tapped before the seats tipped off
      meter3d?.update(dt); if (!shooting && !dunking && meter3d?.visible()) meter3d.end(null);   // a shot that ended without a release (a block, a strip) drops the bar
      if (ended) return;
      // IMPROVE (2026-10-06) #6: the mode's clock — the beats that fell due (a reset, a check, a banner's clear) before anything reads
      // the possession, as the setTimeouts they were fired between frames
      tickClock(ctx, dt);
      chargeBody(meAnimTree, takingCharge && possession === 'defense' && !!meSlot.intent.takeCharge);   // ANIM-WIRING: planted for the charge, and it shows
      // lane/touch-2k (owner card v14 #7): the touch deck's context — its labels follow the play (basketball-babylon maps it, touch2k.ts)
      // lane/touch-fix-1: GLASS stays through the shot, because the glass is read when the shot is let go (a pad holds R1 there). A drift
      // used POST UP's press: `deckRev` lets the toggle go.
      if (deckContextOn()) putHud(ctx, { deckRev: kin.drifts, deck: oneVOneDeckFor({ mine: possession === 'mine', board: !!board || loose, glass: possession === 'mine' && carrying && !dunking && inBankBand(me.root.position, RIM_FLOOR, BOARD_NORMAL) }) });
      // IMPROVE (2026-10-06) #5: the dunk flights, on real ms since the last update (a pause is a gap: one frame of dt, not a landing)
      { const nowMs = performance.now(), gap = lastUpdateMs < 0 ? 0 : nowMs - lastUpdateMs; lastUpdateMs = nowMs;
        const stepMs = Math.min(50, gap > 0 && gap <= FLIGHT_GAP_MS ? gap : dt * 1000) * slowScale(nowMs);   // lane/cam-impact: 1 unless a big play's slow beat runs
        meFlightTick?.(stepMs); foeFlightTick?.(stepMs); }
      if (ended) return;
      micTick(ctx);
      if (hoopsFx?.holdIntro(me.root.position, RIM)) return;   // vis-hoops-court: the broadcast intro holds the first possession
      if (shotClock.tick(dt, { token: possessionToken, ours: possession === 'mine', live: possession === 'mine' && carrying && !loose && !shooting && !dunking && !gather && !finish && !ftLine?.active })) { shotClockViolation(ctx); return; }   // lane/hoops-shot-core: ELITE's shot clock (hoops-shot-content: stopped at the line)
      // the harness cools the shared meter on real time now -- a second update() here decayed it twice as fast
      // this exact curve is now MomentumFx.crowdLevel, applied by the harness for every mode --
      // it was extracted FROM here because this is the mode people have actually played
      meSlot.poll(dt);
      driftPress.mayPlant(!!meSlot.intent.brace, true);   // lane/touch-fix-1: read every frame, so a press let go off the ball is forgotten
      // hoops-p09: THE CLOSEOUT ON THE GATHER — once his tier's reaction has passed inside my jump-shot meter, the on-ball brain steps up
      if (foeBrain) foeBrain.closeOnGather = gatherCloseoutOn() && possession === 'mine' && meterJump && shotMeter.active && shotMeter.t * shotMeter.durationSec >= aiReactMs(runTier()) / 1000;
      // lane/ai-defender: the rival's recovery path and cut-off lead (hoops/aiDefender), read each frame (the knobs can move); null = today
      foeMover.speedScale = evoC.speedK('foe') * (possession === 'mine' ? evoC.slideK('foe') : 1);   // (lane/hoops-powers: FAST TWITCH, MIRROR SKIN's slide, the form; 1 off) the recovery burst is set below, on my possession only, while he recovers
      setModeDefenceFeet(feel('hoops.defFeet1v1On', DEF_FEET_1V1_ON) >= 0.5);   // owner 2026-12-25: the stepping defence and its route, on in 1v1 only (read each frame: the knob can move)
      if (foeBrain) foeBrain.recovery = rivalRecovery();
      foeSlot.poll(dt);
      if (h2h()) sbsDefence(ctx);   // lane/hoops-online: P2's hand up and his block jump are his own buttons, never the AI's reads
      if (ftLine?.active) { ftLine.update(dt); return; }   // hoops-shot-content: a dead ball at the line — live play waits for the trip
      // HOOPS KINETIC: my velocity off the root (defense has no dribble controller under me), the vault's arc, the drift cooldown
      if (dt > 1e-4) { meVelEst.copyFrom(me.root.position).subtractInPlace(mePrevPos).scaleInPlace(1 / dt); mePrevPos.copyFrom(me.root.position); }
      driftCool = Math.max(0, driftCool - dt);
      if (vault) { vault.t += dt; const u = Math.min(1, vault.t / PARRY.sec); const q = vaultAt(vault.from, vault.dir, u); me.root.position.set(q.x, q.y, q.z); meDribble.vel.set(0, 0, 0); if (u >= 1) vault = null; }
      // NETPLAY: publish this player's intent at the tick rate (the session throttles; calling it
      // every rendered frame is correct and cheap). No-op when ?net= was absent.
      net?.tick(meSlot.intent);
      foeStunSec = Math.max(0, foeStunSec - dt);
      reachCooldown = Math.max(0, reachCooldown - dt);
      { // lane/hoops-round2 HOP-04 (owner 10-20: "hand-checks (too many = foul)"): the on-ball defender's forearm on the handler's hip (hoops/handCheck)
        const mine = possession === 'mine' && carrying && !loose && !shooting && !dunking && !gather && !finish && foeStunSec === 0 && !foeFloored;
        const theirs = possession === 'defense' && defPhase === 'drive' && meStunSec === 0 && !meFloored && myJumpAge === Infinity;
        const hc = mine ? meCarry : theirs ? foeCarry : null;
        const foul = handChecks.step(dt, { who: mine ? 'ai' : theirs ? 'me' : null, handler: mine ? me : theirs ? foe : null, defender: mine ? foe : theirs ? me : null, gap: distXZ(me.root.position, foe.root.position), ballRig: hc && hc.active && !hc.move ? hc.side : null, token: possessionToken });
        if (foul) { handCheckFoul(ctx, foul); return; }
      }
      // the contest jump's clock; the kinematic fallback flies the root itself (physics lands the Havok body)
      if (myJumpAge !== Infinity) {
        myJumpAge += dt;
        if (!contact?.isReady) me.root.position.y = Math.max(0, Math.sin(Math.min(1, myJumpAge / JUMP_SEC) * Math.PI) * 0.46);
        if (myJumpAge >= JUMP_SEC) { myJumpAge = Infinity; if (!contact?.isReady) me.root.position.y = 0; }
      }
      // DEFENSE-LOOK: the jump shot's hop — the same arc the finishes ride (finishHopY), on the jumper's own clock
      if (riseHop && !finish && !dunking) {
        const rf = riseHop.step(dt, meShotWin === 'load'); me.root.position.y = rf.y; contact?.holdHeight('me');   // lane/h3-handler (#314 port, core/JumperHop): the load on the floor, the apex at the release
        if (rf.clipScale !== null) me.animator.setPlaybackScale('jumpshot', rf.clipScale);   // (#314 port) a late release HANGS at the set point instead of looping
        if (rf.land) { riseHop = null; me.root.position.y = 0; meAnimTree.beat('bball_land_absorb', { fadeSec: 0.08 }); }   // HOOPS-DEPTH S4: feet-down is an absorb, not the loop
      } else if (riseHop) riseHop = null;
      // a posterized rival gets up when the stun ends (the tree held the floor)
      if (foeFloored && foeStunSec === 0) { foeFloored = false; foeAnimTree.beat('karate_get_up'); }
      if (meFloored && meStunSec === 0) { meFloored = false; meAnimTree.beat('karate_get_up'); }   // D1: posterized by the rival, back up
      bumpAge += dt;   // D2: the strip window's clock
      meBumpAge += dt; foeReachCooldown = Math.max(0, foeReachCooldown - dt);   // #273 T-A
      if (foeBlockJumpAge !== Infinity) { foeBlockJumpAge += dt; if (foeBlockJumpAge >= JUMP_SEC) foeBlockJumpAge = Infinity; }   // D1: the AI's contest jump
      if (victimSlide) { const step = slideStep(victimSlide.left, dt, victimSlide.mps ?? undefined); foe.root.position.addInPlace(victimSlide.dir.scale(step)); victimSlide.left -= step; if (victimSlide.left <= 1e-4) victimSlide = null; }   // DUNK-FANATIC
      if (foeHandUp) { foeHandUpLeft -= dt; if (foeHandUpLeft <= 0) { foeHandUp = false; foeAnimTree.releaseHold(); } }

      // ── the ball in flight (either end's shot) ──
      // THE HOT HAND'S TRAIL (suite pass): my shot streaks when the momentum meter is up — the dunk contest's ball trail, on the game
      // IMPROVE (2026-10-06) #20: off = stop() (the live particles die out as they did at rate 0, then the system stops animating)
      evoFrame(ctx, dt);   // lane/hoops-powers
      if (shotTrail) { const evoHex = arc.active && possession === 'mine' ? evoC.colorOf('me') : null; const want: TrailLevel = evoHex ? 'hang' : arc.active && momentum >= 70 ? 'hang' : 'off'; if (want !== shotTrailLevel || !!evoHex !== evoTrail) { shotTrailLevel = want; evoTrail = !!evoHex; if (want === 'off') shotTrail.stop(); else { applyTrail(shotTrail, want); shotTrail.start(); } if (evoHex && want !== 'off') applyTrail(shotTrail, want, evoHex); } }   // lane/hoops-powers: an evolved shot streaks in its power's colour
      if (arc.active) {
        const res = arc.step(dt, ball.position, ball);
        ballReleaseBlender.applyToDrawnBall(dt, ball.position);
        rimTouches();   // RIM PLAY: the iron answers every touch of the dwell
        // O2: the seal ends with the ball — but on a MISS the ball is not done, it is live off the iron, and a
        // seal that releases the instant the arc resolves is a seal that never contests the thing it exists for.
        // It now holds until somebody actually comes down with it (liveBoard clears it).
        if (res === 'made') { foeBrain?.boxOut(null); foeSealing = false; }
        if (res === 'made') {
          SoundKit.play('score', { pitch: 1 });
          if (rimNetSfxOn() && phase6AudioAllowed('onevone')) {
            const g = SoundKit.phase6Graph();
            if (g) playRimNetOutcome(g.ctx, g.sfx, 'swish', { strength01: 0.85, dedupKey: '1v1:swish' });
          } else {
            SoundKit.play('swish', { volume: 0.7 });   // through the net, which is not an impact at all
          }
          EffectsKit.burst(ctx.scene, RIM, 'net');
          { const nk = netExitKindOf(arc.shotStyle); const v = netExitVelocity(nk); launchLoose(ball.position.clone(), new Vector3(v.x, v.y, v.z)); console.info(`[1V1-NET] ${nk} exit ${netExitMph(nk)} mph`); }   // NET EXIT: the swish leaves with the shot's own pace, a layup drops
          if (whistle.waves(possession === 'mine' ? 'me' : 'foe')) {   // the shot was up when the whistle blew: it goes in, and does not count
            meShotWin = 'none'; foeShotWin = 'none'; bannerFlash(ctx, 'NO BASKET', 900); console.info('[1V1-REF] no basket: the whistle came first');
          } else if (possession === 'mine') {
            whistle.basket(); myScore += evoC.points(arcPoints); evoC.play('me', arcPoints === 3 ? 'three' : 'make');   // lane/hoops-powers
            p6MyStreak += 1;
            SoundKit.setPhase6CrowdContext({ runStreak: p6MyStreak, closeFinish: Math.max(myScore, foeScore) >= TARGET_SCORE - 2 && Math.abs(myScore - foeScore) <= 2 });
            SoundKit.triggerPhase6BigPlay(arcPoints === 3 ? 0.9 : 0.65);
            box.fgm++; if (arcPoints === 3) box.threes++;   // IMPROVE (2026-10-06) #4
            swing('big_make');
            meShotWin = 'none'; meCelebrateSec = CELEBRATE_SEC; meAnimTree.beat('bball_score_celebrate', { fadeSec: 0.26 });   // BIOMECH-HOOPS-WAVE1 G5: the make's end pose
            // A+ P0 CONTACT-lite, the soft sibling: a jumper drops through with a small feel hit and a short shake —
            // no hit-stop latch, no flash, no slam thud (that is the dunk's). The hoop still answers the make.
            ctx.feel.impact(0.4);
            ctx.juice.shake(0.06, 100);
            hoopJuice?.punch(true);   // escalates over a rattle's graze
            rimNetFeel?.apply(activeRimPlayKind ?? 'swish');   // phase4 #23: swish / make net impulse
            // HOOPS-10PHASE-2 phase 9: PARITY THE OTHER WAY (again) — 3v3 already pulses the camera on a perfect
            // release or a three; 1v1 had no equivalent, so an identical splash read as a bigger moment in one
            // mode than the other for no stated reason.
            if (arcPoints === 3 || myJumperQuality === 'perfect') {
              SoundKit.play('crowdCheer', { volume: arcPoints === 3 ? 0.6 : 0.4 });
              ctx.camDirector.pulse(arcPoints === 3 ? 0.85 : 0.5, 0.5);
            }
            console.info(`[1V1-JUICE] jumper make${arc.play ? ` (${arc.play.kind})` : ''}`);
            // the WHY was named at release (GREEN/EARLY/LATE + contest); the
            // resolution just confirms the result and the points
            // PARITY THE OTHER WAY: 3v3 already asks the ref for this one and 1v1 asserted its own banner. It is
            // the same rule; only one of them should be writing it down.
            const andOne = finishFoul ? judge('and_one', { offense: 'me', shooter: 'me', fouled: 'me' }) : null;
            ctx.setHud({ score: myScore, momentum, banner: andOne ? `${arcLabel} +${arcPoints} — ${andOne.banner}` : `${arcLabel} +${arcPoints}${rimPlaySuffix(arc.play)}` });   // HOOPS-MOVE-KIT-A M2: fouled on the finish; RIM PLAY: "— RATTLES IN"
            if (andOne) { finishFoul = false; SoundKit.play('crowdCheer', { volume: 0.5 }); console.info(`[1V1-REF] ${andOne.id} → ${andOne.ball} (${andOne.shots} shot)`); }
            carrying = true;
            if (makeBeatHoldsShot()) makeBeatToken = possessionToken;   // lane/improve-hoops-2 phase 4a: the make beat holds the shot until the check-up
            // THE MIC: the bucket as it drops — the and-one, the three, a finish at the rim, or the two (a hook or a fade is a two)
            const atRim = isFinishStyle(arc.shotStyle) && arc.shotStyle !== 'hook' && arc.shotStyle !== 'fadeaway';
            micBucket('us', andOne ? { moment: 'game.andone', priority: 2, crowd: { moment: 'crowd.erupt', n: 2 } }
              : arcPoints === 3 ? { moment: 'game.three', priority: 1, crowd: { moment: 'crowd.cheer', n: 2 } }
              : atRim ? { moment: 'game.layup', priority: 1, crowd: { moment: 'crowd.cheer', n: 1 } }
              : { moment: 'game.make', priority: 1, side: 0.15, crowd: { moment: 'crowd.cheer', n: 1 } });
            if (checkGameOver(ctx)) return;
            later(700, () => { ctx.setHud({ banner: '' }); ftAfter(andOne, false, () => resetPositions()); });   // hoops-shot-content: an and-one shoots its one first   // make it, take it
          } else {
            whistle.basket(); foeScore += evoC.points(arcPoints); evoC.play('foe', arcPoints === 3 ? 'three' : 'make');   // lane/hoops-powers
            p6MyStreak = 0;
            SoundKit.setPhase6CrowdContext({ runStreak: 0, closeFinish: Math.max(myScore, foeScore) >= TARGET_SCORE - 2 && Math.abs(myScore - foeScore) <= 2 });
            foeShotWin = 'none';
            SoundKit.play('crowdGroan', { volume: 0.4 });
            // your defence is graded on their makes too — a wide-open look
            // you gave them should READ as your mistake
            ctx.setHud({
              foeScore,
              banner: defContest >= 0.5 ? 'THEY SCORE — THROUGH YOUR CONTEST'
                : defContest <= 0.15 ? 'THEY SCORE — LEFT WIDE OPEN' : 'THEY SCORE',
            });
            micBucket('them', { moment: 'game.rival.make', priority: 1, crowd: { moment: 'crowd.groan', n: 1 } });   // THE MIC
            if (checkGameOver(ctx)) return;
            // MAKE IT, TAKE IT — both ways. This handed ME the ball after their make (loser's ball).
            // The format decides; `possessionAfterScore` is the one place that answers it.
            const after = possessionAfterScore(FORMAT, 'foe');
            later(900, () => {
              ctx.setHud({ banner: '' });
              if (after === 'foe') startDefense(ctx, 'MAKE IT, TAKE IT — DEFEND!');
              else resetPositions();
            });
          }
        } else if (res === 'missed') {
          SoundKit.play('miss');
          meShotWin = 'none'; foeShotWin = 'none';   // BIOMECH-HOOPS-WAVE1: the follow-through ends when the arc does
          // THE MISS IS THE FEEDBACK — it used to be `new Vector3((Math.random()-0.5)*3, 2.5, 1.5+Math.random())`,
          // so the ball never touched the ring and every miss looked identical. Now the iron answers the shot
          // that was actually taken: EARLY is short off the front and comes BACK at the shooter, LATE is long
          // off the back and runs AWAY, a contest pushes it short. That is how a shooter reads their stroke.
          const shooterPos = possession === 'mine' ? me.root.position : foe.root.position;
          const toShooter = shooterPos.subtract(RIM); toShooter.y = 0;
          // RIM PLAY (2026-09-18): the flight ended ON the iron and the dwell already showed the miss (in and out, a roll
          // off, the glass) — the ball leaves from wherever the dwell left it, with the play's exit. No play (a bank): the
          // deflection is resolved here as before.
          const play = arc.play;
          const rim = play
            ? { kind: play.hit, contact: ball.position.clone(), outVel: play.exitVel.clone(), made: false, label: play.label }
            : resolveRim(RIM, toShooter, forcedMissProfile(
              shotMiss?.quality01 ?? 0.45,
              { short: shotMiss?.short ?? 0.4, lateral: shotMiss?.lateral ?? 0 },
            ), 0.06);
          shotMiss = null;
          launchLoose(rim.contact, rim.outVel);
          if (!play) { SoundKit.play('rattle', { volume: 0.34 }); hoopJuice?.punch(); }   // a play's touches already rang the iron
          else if (play.kind === 'airball') SoundKit.play('crowdGroan', { volume: 0.3 });
          if (possession === 'mine') bannerFlash(ctx, rim.label, 850);
          else if (possession === 'defense') {
            bannerFlash(ctx, defContest >= 0.45 ? 'STOP! — YOUR CONTEST' : 'STOP!', 850);
            micSay({ moment: 'game.steal', priority: 1, crowd: { moment: 'crowd.cheer', n: 1 } }, 4);
          }
          // THE MIC: an airball always hears it from the stands; a plain miss only sometimes gets the booth (a miss a trip is not news)
          if (possession === 'mine' && !finishFoul) {
            if (play?.kind === 'airball') micSay({ moment: 'game.airball', priority: 2, crowd: { moment: 'crowd.heckle', n: 2 } });
            else if (Math.random() < 0.35) micSay({ moment: 'game.miss', priority: 1, crowd: { moment: 'crowd.groan', n: 1 } });
          }
          console.info(`[1V1-RIM] ${rim.kind} — ${rim.label}`);
          // HOOPS-MOVE-KIT-A M2: fouled in the air on a finish that missed — the ball back, no board race
          if (finishFoul && possession === 'mine') {
            finishFoul = false;
            const call = judge('shooting_foul', { offense: 'me', shooter: 'me', fouled: 'me' });
            console.info(`[1V1-REF] ${call.id} on a miss → ${call.ball}`);
            bannerFlash(ctx, `${call.banner} — ${call.ball === 'me' ? 'BALL BACK' : 'THEIR BALL'}`, 1000);
            micWhistle();
            later(900, () => ftAfter(call, arcPoints === 3, () => (call.ball === 'me' ? resetPositions() : startDefense(ctx, 'THEIR BALL — DEFEND!'))));
            return;
          }
          // THE BOARD IS A CONTEST, and BOX OUT is how you win it — on BOTH ends.
          //
          // This was a bare distance comparison, which made it deterministic —
          // and since you shoot after driving, you are essentially always the
          // closer body. Measured: with EVERY shot deliberately missed, the
          // banner read "YOUR BOARD" every single time and the opponent never
          // got a possession at all. And on THEIR miss it was "YOUR BOARD"
          // unconditionally: the race only ran on my possession.
          //
          // Distance still names the favourite. Boxing out is worth a real body
          // length on top of it — which is the whole point of a verb the mode
          // tells you to hold — and a little randomness keeps a board from being
          // decided before the ball leaves the rim.
          // and now the ball is LIVE. boardRace compared two distances, added a box-out bonus and rolled a
          // die — the ball's real position was read once and it was never in play, so there was nothing to
          // chase. The board is now decided by bodies actually reaching the ball (liveBoard below);
          // boardRace survives only as the stall guard if nobody comes down with it.
          board = { age: 0, contestedCalled: false, shooter: possession };
        }
      } else if (loose && ball.parent) {
        // HOOPS MOTION phase 3: A BALL IN A HAND IS NOT LOOSE. A putback's hand took the ball off the rim without the loose flag clearing,
        // and the sim went on writing its world points into the hand-local ball — 2.5–4.9 m frames on the poster and spin dunk takes
        // (base2 3.1–4.6 m on the same takes)
        loose = false; ballSim.stop(); foeBrain?.chaseBall(null);   // (hoops-play: nobody chases a ball in a hand)
      } else if (loose) {   // DUNK-FANATIC: the loose ball keeps stepping through a rim hang / a swat mid-flight (it froze in the net until feet-down)
        ballSim.step(dt); holdSlamBounce(ballSim);
        if (board) liveBoard(ctx, dt);
      }

      // ── THE REF, per frame ──────────────────────────────────────────────────────────────────────
      // THREE SECONDS: an offensive body may not camp in the paint. Without it the strongest strategy in
      // a half-court game is to stand under the ring and wait, which is why the rule exists in basketball.
      // The clock resets the instant I leave, so cutting through is free — it is camping that is called.
      if (possession === 'mine' && carrying && !dunking && !ended) {
        paintSec = paintClock(paintSec, distXZ(me.root.position, RIM_FLOOR) < PAINT_RADIUS, dt);
        if (paintSec === 0) paintWarned = false;
        if (paintSec >= THREE_SECOND_LIMIT && !whistle.dead && !whistle.scored) {
          paintSec = 0;
          const call = judge('three_seconds', { offense: 'me' });
          console.info(`[1V1-REF] ${call.id} → ${call.ball}`);
          if (call.whistle) SoundKit.play('whistle');
          swing('turnover');
          ctx.setHud({ momentum });
          bannerFlash(ctx, `${call.banner} — THEIR BALL`, 1000);
          micWhistle();   // THE MIC
          handOver(900, 'me', () => startDefense(ctx, 'CHECK UP — DEFEND!'));
        } else if (paintSec > THREE_SECOND_LIMIT - 1) {
          // the ref warns before he calls it: IMPROVE (2026-10-06) #1 — the hint's paintWarn line (tickHint), which outranks the dribble's
          if (process.env.NODE_ENV === 'development' && !paintWarned) {
            paintWarned = true;
            console.info(`[1V1-REF] paint clock ${paintSec.toFixed(2)}s — warning`);
          }
        }
      } else { paintSec = 0; paintWarned = false; }

      // GOALTENDING: a ball touched on its way DOWN counts. The existing block fires at the RELEASE,
      // which is a clean block on the way up; this is the other case — a late contest jump that reaches
      // a ball already falling toward the ring. Swatting that away used to be free, which made a
      // mistimed jump strictly better than a well-timed one.
      const ballVelY = dt > 1e-5 ? (ball.position.y - prevBallY) / dt : 0;
      prevBallY = ball.position.y;
      if (arc.active && possession === 'defense' && myJumpAge !== Infinity && !goaltendCalled
          && distXZ(me.root.position, RIM_FLOOR) < 1.5
          && isGoaltendTouch(blockDiceOn() || handOnBall(meBlocker(), ball.position), ballVelY, ball.position.y, RIM.y)) {   // hoops-p02: only after a TOUCH
        goaltendCalled = true;
        const call = judge('goaltending', { offense: 'foe', shooter: 'foe' });
        console.info(`[1V1-REF] ${call.id} (ball y ${ball.position.y.toFixed(2)} falling ${ballVelY.toFixed(1)}) → ${call.ball}`);
        if (call.whistle) SoundKit.play('whistle');
        arc.active = false;
        whistle.basket(); foeScore += evoC.points(arcPoints || 2);   // lane/hoops-powers: the card's price
        ctx.setHud({ foeScore, banner: call.banner });
        micBucket('them', { moment: 'game.foul', priority: 1, crowd: { moment: 'crowd.groan', n: 1 } });   // THE MIC: the whistle, and the basket counts for him
        later(900, () => { ctx.setHud({ banner: '' }); if (!checkGameOver(ctx)) resetPositions(); });
      }
      // BIOMECH-HOOPS-WAVE1 G6: the drive dunk's make flushes THROUGH the iron from the release, then drops out of the net
      // HOOPS MOTION phase 3: a flush only moves a FREE ball — once a hand has it again (a second finish off the make) the flush is over;
      // it went on writing its world points into the hand-local ball (measured: 1.4–4.4 m frames, the poster and spin dunk takes)
      if (dunkFlush && ball.parent) dunkFlush = null;
      if (dunkFlush) {
        dunkFlush.since += dt;
        // DUNK-FANATIC: the ball goes OVER the lip and DOWN through the ring (RimFlush), never carried in flat from a metre out
        // (measured: every game dunk's ball reached rim height 1.0 m in front of the ring, then slid in)
        if (!dunkFlush.st) { dunkFlush.st = startFlush(dunkFlush.releasePos, RIM, RIM_RADIUS, 0.12, dunkNetMps(dunkFlush.kind), dunkNetMps(dunkFlush.kind), slamLipPace()); ballReleaseBlender.begin('dunk', dunkFlush.releasePos, 0.72, 0.55, 0.34); ballReleaseBlender.follow(ctx.scene, ball, [me, foe]); }
        const st = stepFlush(dunkFlush.st, RIM, RIM_RADIUS, 0.12, dt); ball.position.set(st.pos.x, st.pos.y, st.pos.z);
        ballReleaseBlender.applyToDrawnBall(dt, ball.position);
        if (st.phase === 'free') { const v = madeBallExit(dunkFlush.kind, RIM, [me, foe], !!dunkFlush.hung); launchLoose(ball.position.clone(), new Vector3(v.x, v.y, v.z)); slamLeftNet(ballSim, dunkFlush.kind); console.info(`[1V1-NET] ${dunkFlush.kind} exit ${netExitMph(dunkFlush.kind)} mph`); dunkFlush = null; }
      }

      // ══ MY POSSESSION ══
      if (possession === 'mine') {
        const intent = meSlot.intent;
        const moving = Math.hypot(intent.moveX, intent.moveY) > 0.1;
        const sprintOk = turbo.gate(dt, intent.sprint, moving);
        putHud(ctx, { turbo: Math.round(turbo.t01 * 100) }); ring?.set(turbo.t01);   // IMPROVE (2026-10-06) #11: on change
        answerSprint(ctx, intent.sprint, moving);
        // Stick-space is normalised in LocalInputSource — see PlayerSlot.
        const [mx, my] = camRel(ctx, intent.moveX, intent.moveY);
        // HOOPS KINETIC: the MOMENTUM DRIFT — LT on the turbo turns a hard cut into a slide that keeps the speed; a defender in
        // front of the old line inside reach is left on the wrong foot
        // camRel hands back [x, −z] (the controller's stick space), so the world wish is { x: mx, z: −my } — read against the velocity as such
        if (driftCool <= 0 && carrying && !shooting && !dunking && !finish && !gather && !spin && !posting && driftRead(ltHeld, sprintOk, meDribble.vel, { x: mx, z: -my })) {
          const before = meDribble.vel.clone();
          meDribble.drift(mx, -my); driftCool = DRIFT.cooldownSec; kin.drifts++; driftPress.drifted();   // the cut takes WORLD z (the stick hands −z)
          ctx.juice.callout('DRIFT', '#22d3ee', 380); { const ds = driftSound(); SoundKit.play(ds.name, ds.opts); }   /* hoops-items: a squeak (hoops.driftSqueakOn) */ EffectsKit.burst(ctx.scene, me.root.position.clone(), 'dust');
          console.info(`[1V1-KIN] drift ${turnDegLog(before, mx, -my)}° at ${before.length().toFixed(1)} m/s`);
          if (foeStunSec === 0 && !foeFloored && ankleBreak(me.root.position, before, foe.root.position)) {
            foeStunSec = DRIFT.stunSec; foeAnimTree.beat('bball_contact_react', { fadeSec: 0.08 }); kin.ankles++;
            bannerFlash(ctx, 'ANKLES!', 700); SoundKit.play('crowdCheer', { volume: 0.45 }); ctx.juice.hitStop(45); ctx.feel?.impact?.(0.3); ctx.momentum.report({ kind: 'clean_hit', weight: 14 });
            micAnkles('big');   // THE MIC
            console.info('[1V1-KIN] ankle-breaker');
          }
        }
        // HOOPS MOTION phase 3 (review): the crossover's side is read against the facing BEFORE the cut — cutTo turns the facing onto the
        // cut and face() below writes it, after which the cut has no lateral part left (the side was float noise: a coin flip, measured)
        const yawBeforeCut = me.root.rotation.y;
        meDribble.speedScale = ratedSpeedScale(rated.tuning, false) * evoSpeed(evoC.speedK('me'), 1);   // (lane/hoops-powers: FAST TWITCH)   // hoops-builder: the Speed rating (1 at 50)
        // lane/touch-2k (owner card v14 #1, "right runs right"): screen-down is the camera's flat forward reversed — the same axes camRel
        // just read the stick through (the held frame while the stick is held)
        if (retreatScreenOn(stickTouch)) { _screenBack.x = -_camF.x; _screenBack.z = -_camF.z; meDribble.screenBack = _screenBack; } else meDribble.screenBack = null;
        const drib = meDribble.update(dt, mx, my, sprintOk);
        meRunUp.update(Math.hypot(meDribble.vel.x, meDribble.vel.z), dt);   // lane/game-shots: the run-up the dunk reads
        meSpeed01 = drib.speed01;
        meIntensity01 = drib.intensity01; if (drib.gear !== meGear) { console.info(`[1V1-PACE] gear ${meGear} → ${drib.gear} at ${meDribble.vel.length().toFixed(1)} m/s`); meGear = drib.gear; }
        if (drib.paceChange) { SoundKit.play('whoosh', { pitch: 1.25, volume: 0.4 }); ctx.camDirector.pulse(0.2, 0.3); console.info('[1V1-PACE] change of pace — the press inside the gear-down window'); }
        const defPos = foeStunSec > 0 || foeFloored ? null : foe.root.position;   // HOOPS-MOVE-KIT-B: the body the post / the spin read
        if (shooting) {   // BIOMECH-HOOPS-WAVE1 G1: the shooter squares to the rim through the meter (he kept the last dribble heading)
          const yaw = slewYaw(me.root.rotation.y, yawTo(me.root.position, RIM) + bankLook.setYaw(me.root.position, RIM, RIM_FLOOR, BOARD_NORMAL, meSlot.intent.glass), FACE_RIM_RATE, dt); face(me.root, yaw); meDribble.setFacing(yaw);   // hoops-shot-content: + the angled set off the glass
        }
        // HOOPS-MOVE-KIT-A M1: the GATHER moves the body — the pull-up's plant bleeds the speed to zero, the step-back goes
        // away from the rim — then the rise starts (the meter has been running since the squeeze)
        if (gather) {
          gather.t += dt;
          driveBody('me', me.root, gatherWish(gather.plan, gather.t), dt);
          if (gather.t >= gather.plan.sec) {
            const plan = gather.plan; gather = null;
            // HOOPS-MOVE-KIT-B wave 2: the footwork gathers (step-through / hop / euro) end IN a finish, where the feet land
            if (plan.dunk) { shooting = false; shotMeter.active = false; putHud(ctx, { shotMeterT: 0 }); console.info(`[1V1-MOVE] ${plan.kind} into the dunk: ${plan.dunk.label}`); startDunk(ctx, defPos && distXZ(me.root.position, defPos) < 1.5 ? 'poster' : 'dunk', plan.dunk); }   // hoops-gather G4
            else if (plan.then && plan.then !== 'rise') { startFinish(ctx, plan.then, shotContest, defPos, plan.side, plan.sec); if (plan.glass) banked = bankPoint(me.root.position, RIM, BOARD_NORMAL); }   // H2e: the skip gather lays it off the high glass
            else beginRise(plan.kind);   // hoops-shot-content: the step-back rises on its own release
          }
        }
        if (finish) stepFinish(dt);   // M3: the finish's stride and hop (before and after the release, to feet-down)
        // HOOPS-MOVE-KIT-B: M6 the pivot owns the body while it turns; otherwise M4–M6's path — L1/LT held with a body to
        // back down is a POST-UP (the back to the basket, a slow back-down, the stick across = a quick spin out of it)
        chain = tickChain(chain, dt, handle);   // the chain expires on its own; a late press starts a new one
        spinGather = Math.max(0, spinGather - dt);
        threat = tickThreat(threat, dt);

        // ── TRIPLE THREAT ─────────────────────────────────────────────────────────────────────────
        // Standing still with the ball is not idle, it is THREATENING: shoot, drive and the footwork that
        // sells either are all live, and the JAB is how you find out which one he is guessing. The same
        // stick direction is both the lie and the truth — a TAP jabs, a LEAN drives — which is why the jab
        // cannot have its own button without losing the thing that makes it work.
        const stickMag = Math.hypot(mx, my);
        const handsBusy = shooting || dunking || !!finish || !!gather || !!spin;
        const threatening = inTripleThreat({
          carrying, speed01: drib.speed01, busy: handsBusy, posting,
        });
        if (stickMag > 0.45) {
          // LATCH the stance at the START of the push. Evaluating it at the release was wrong: the tap
          // itself moves the body past the stance's speed limit, so by the time the stick came back to
          // centre the read was always "driving" and no jab ever fired (measured: 0 jabs in 80 s).
          if (stickHeld === 0) jabEligible = threatening;
          stickHeld += dt; stickPeak = Math.max(stickPeak, stickMag);
        }
        else {
          if (jabEligible && stickHeld > 0 && isJabInput(stickHeld, stickPeak) && jabStillOn(handsBusy) && canJab(threat)) {
            const dist = distXZ(me.root.position, foe.root.position);
            const live = foeStunSec === 0 && !foeFloored;
            let odds = 0, bought = false;
            // HOOPS MOTION phase 4b: the jab through the renderer — its decision is the threat's own (custom: jabBiteOdds / throwJab / roll,
            // unchanged, on this frame), the clip is today's (bball_hesi — 4e authors the jab's own), the ball a pound in the same hand
            requestMove(meHost(), {
              move: 'jab', clip: 'bball_jab', turbo: !!meSlot.intent.sprint,   // the sharpest authored weight-shift: the jab (MOVE PACE: snaps on the turbo)
              decide: { kind: 'custom', run: () => {
                odds = live ? jabBiteOdds({
                  defenderDist: dist,
                  defenderClosing: foeVelLast.length() > 1.4,
                  defenderSet: foeVelLast.length() < 0.6,
                  handle,
                  shownThisPossession: threat.shown,
                }) : 0;
                // hoops-p09: he bites the jab when he is coming at you or off balance, and only the first two a possession (he learns); no roll
                const jabRead = moveReadOn() ? readTheMan(foeManRead(null)) : null;
                bought = jabRead ? live && dist <= JAB_RANGE && threat.shown < 2 && jabRead.beat
                  : live && roll() < odds;   // dice-off: hoops.moveReadOn 0
                threat = throwJab(threat, bought);
                burstArmed = bought;
              } },
            });
            SoundKit.play('whoosh', { pitch: 1.25, volume: 0.28 });
            if (bought) {
              const rr = retreatFrom(defGeo());   // H2c: he gives up ~0.3 m (a drop step) under the stun
              foeStunSec = Math.max(foeStunSec, 0.3);
              if (rr) defReact(rr); else foeAnimTree.beat('bball_contact_react', { fadeSec: 0.07 });
              ctx.feel?.impact?.(0.2);
              bannerFlash(ctx, 'BIT THE JAB — GO!', 600);
              micBite();   // THE MIC
            } else if (threat.shown >= 3) bannerFlash(ctx, 'NOT BUYING IT', 550);
            console.info(`[1V1-THREAT] jab #${threat.shown} odds ${odds.toFixed(2)} bought ${bought}`);
          }
          stickHeld = 0; stickPeak = 0; jabEligible = false;
        }
        // the advantage is ONE impulse on the first step out of the stance, not a per-frame multiplier
        // (scaling the velocity every frame would compound into a teleport)
        if (burstArmed && threat.advantage > 0 && drib.speed01 > 0.3) {
          meDribble.vel.scaleInPlace(jabBurst(threat));
          burstArmed = false;
          console.info('[1V1-THREAT] jab burst spent');
        }
        spinCooldown = Math.max(0, spinCooldown - dt); stepbackWindow = Math.max(0, stepbackWindow - dt);
        spinArmed = Math.max(0, spinArmed - dt);
        if (spin) {
          stepSpin(ctx, dt);
          // HOOPS MOTION phase 4b (U19): the spin's pull is a path on the carry — ticked through the turn while it runs; once it has been
          // caught the ball is parked in that hand until the spin hands the drive back (the carry was never ticked in a spin before)
          // (only while the spin is still on after this step: the frame it ends, the dribble block below ticks the carry — never twice)
          if (spin && meCarry?.move) meCarry.update(dt, drib.speed01, carrying && !shooting && !dunking);
          else if (spin && meCarry?.active) meCarry.update(0, 0, false);
        }
        else if (updatePost(ctx, dt, mx, my, defPos)) { /* the seal owns the stick */ }
        else if (spinArmed > 0 && spinCooldown <= 0 && carrying && !shooting && !dunking && !finish && !gather) {
          // M6: off the body I just met, on the swing ACROSS MY PATH — read against the travel, not the body's yaw, which
          // lags the stick through a turn (a diagonal drive read as a full swing for the few frames the chest was catching
          // up, and spun on its own: measured on the KIT-A layup scenario)
          const heading = meDribble.vel.lengthSquared() > 1 ? Math.atan2(meDribble.vel.x, meDribble.vel.z) : me.root.rotation.y;
          const side = postSpinSide(mx, -my, heading);
          if (side) { spinArmed = 0; startSpin(ctx, defPos, side); }
        }
        if (!shooting && !dunking && !spin) {
          if (!finish && !posting) { driveBody('me', me.root, meDribble.vel, dt); face(me.root, drib.facingRad); }
          const nearestDef = foeStunSec > 0 ? Infinity : Vector3.Distance(me.root.position, foe.root.position);
          meAnimTree.update({
            dtSec: dt,   // IMPROVE (2026-10-06) #9: the stride smoothing on this frame's dt (it assumed 60 fps)
            // STRIDE MATCHING needs real ground speed: speed01 is normalised and cannot pace a stride
            speedMps: Math.hypot(meDribble.vel.x, meDribble.vel.z),
            // HOOPS MOTION phase 3d (S2): ONE SOURCE FOR A LEFT-STICK CROSSOVER'S BEAT — the move picker below (moveFromContext → doMove, which
            // always resolves an owned move: the crossover is its floor). The tree's own crossover state played a beat here first, and doMove's
            // cut it in the same frame: two plays in one frame, the loop the first was fading from stopped dead under the second (MAP S2)
            speed01: drib.speed01, crossover: false, crossoverDir: mx >= 0 ? 'right' : 'left', moveRate: moveRate(sprintOk), nearestDefender: nearestDef,
            ballHand: meCarry?.hand === 'Left' ? 'left' : 'right', moveActive: !!meCarry?.move,   // HOOPS MOTION phase 4b: the loops in the ball's hand
            hasBall: carrying && !loose, shooting, dunking,   // (3b review) make-it-take-it sets `carrying` while the ball is still in the net: 24 dribble frames on a make's exit
            driving: sprintOk && drib.speed01 > 0.6   // IMPROVE (2026-10-06) #15: the dot toward the rim, without a new vector
              && meDribble.vel.x * (RIM.x - me.root.position.x) + meDribble.vel.y * (RIM.y - me.root.position.y) + meDribble.vel.z * (RIM.z - me.root.position.z) > 0,
            defending: false, bracing: false, staggered: false,
            travelOffRad: travelOff(me.root.rotation.y, meDribble.vel),
          });
          // plant-and-cut contact lock: pin the plant foot with IK
          if (drib.planting && !wasPlanting) {
            meFootPlant.plant((n) => new BABYLON_TransformNode(n, ctx.scene));
            if (plantWeightOn() && phase6AudioAllowed('onevone')) {
              const g = SoundKit.phase6Graph();
              if (g) p6PlantSynth.play(g.ctx, g.sfx, { surface: resolveCourtSurface(p6Location), grade: 'good', speed01: meSpeed01, kind: 'plant', actorId: '1v1-me' });
            }
          }
          wasPlanting = drib.planting;
          meFootPlant.update(dt);
          // the ball leaves the palm while I carry; a crossover swaps hands
          // STICK HANDLE: pausin' holds the ball out. HOOPS MOTION phase 4b (U19): …unless a move's path has it (PAUSIN's `hold` segment)
          meCarry?.update(dt, drib.speed01, carrying && !shooting && !dunking && !finish && !(pausedDribble && !meCarry?.move) && !pumpHolding(pumpWindow, pumpHoldFor, STEP_THROUGH_SEC) && !deadDribble && !dunkGather);   // hoops-gather: the pump keeps the ball (and ends the dribble)
          if (STRONG_HAND_RETURNS) { // hoops-handle (owner 10-17): off — the ball stays in the hand a move left it in. H2d (plan §3.8, Q8): the ball goes back to the strong hand on a stop / after 1.2 s in the left — a quiet crossing, not a move
            const sh = stepStrongHand(strongHand, dt, { hand: meCarry?.handAfterMove === 'Left' ? 'left' : 'right', speed01: drib.speed01, moveActive: !!meCarry?.move,
              dribbling: !!meCarry?.active && carrying && possession === 'mine' && !shooting && !dunking && !finish && !gather && !spin && !pausedDribble,
              defenderDist: foeStunSec === 0 && !foeFloored ? distXZ(me.root.position, foe.root.position) : Infinity });
            strongHand = sh.state;
            if (sh.back && meCarry?.runMove('crossover', { pace: 1 })) { strongBacks++; console.info(`[1V1-HANDLE] strong hand back (${sh.back}) #${strongBacks}`); }
          }
          guardHand.step(dt, meCarry, me.root, foeStunSec === 0 && !foeFloored ? foe.root.position : null, !!meCarry?.active && carrying && possession === 'mine' && !shooting && !dunking && !finish && !gather && !spin && !pausedDribble && !posting, '1V1'); comboBanner(meFlow, (t, ms) => bannerFlash(ctx, t, ms), '1V1');   // hoops-moves (owner 10-20): the outside hand when guarded; the combo window's label
          // (the left-stick crossover's ball goes with its move now: doMove below, the cut's side as the reversal's end side — plan §3.4)
        // STICK HANDLE (2K17, owner 2026-09-17): the right stick's gestures become moves while the ball is on the floor — a
        // side flick at pace is the MOMENTUM CROSS (a wide cut that keeps the run; chained, the spam escalates), a down
        // flick the MOMENTUM BEHIND THE BACK (slow: the hesi), a hold is PAUSIN' (frozen, the ball out, the release explodes),
        // a half-circle sweep the STEEZO ROLL (the wrap rolled into the spin). In the air the same stick is the trick stick.
        // HOOPS-10PHASE-2 phase 5: a buffered gesture gets first crack at THIS frame's window, same as any live one —
        // it is replayed through the exact same loop below, so every gate (handle locks, chains, escape timing) still runs.
        if (shooting || dunking || finish || gather || spin) stickLockClearAt = null; else if (stickLockClearAt === null) stickLockClearAt = performance.now();   // H1 H-04
        if (carrying && possession === 'mine') stickGestures.push(...rStick.tick(performance.now() / 1000));   // H1 H-03: a still thumb still reaches the hold clock
        if (pausedDribble && (!(carrying && possession === 'mine') || shooting || dunking || performance.now() / 1000 - pausedAt > PAUSE_MAX_SEC)) { pausedDribble = false; meDribble.pause(false); meAnimTree.releaseHold(); if (carrying && !shooting && !dunking) meCarry?.runMove('pausin_release'); console.info("[1V1-STICK] PAUSIN' let go quietly"); }
        if (bufferedGesture && !shooting && !dunking && !finish && !gather && !spin && bufferLive(bufferedGestureAt, stickLockClearAt, performance.now())) {
          stickGestures.unshift(bufferedGesture); bufferedGesture = null;
        } else if (bufferedGesture && !bufferLive(bufferedGestureAt, stickLockClearAt, performance.now())) bufferedGesture = null;   // H-04: the buffer survives the lock, then 220 ms
        if (stickGestures.length && carrying && !shooting && !dunking && !finish && !gather && !spin) {
          const foeDistS = distXZ(me.root.position, foe.root.position); const foeLiveS = foeStunSec === 0 && !foeFloored;
          for (const g of stickGestures) {
            if (g.kind === 'release') { if (pausedDribble) { pausedDribble = false; meDribble.pause(false); meAnimTree.releaseHold(); meCarry?.runMove('pausin_release'); SoundKit.play('whoosh', { pitch: 1.3, volume: 0.4 }); console.info('[1V1-STICK] release — the explode out of the pause'); } continue; }
            if (deadDribble) continue;   // hoops-gather: no dribble move with a dead dribble
            if (g.kind === 'hold') {   // H1 H-03: PAUSIN' — frozen, the ball out; R2 held means you are going, not pausing
              if (!pausedDribble && !meSlot.intent.sprint) { pausedDribble = true; pausedAt = performance.now() / 1000; meDribble.pause(true); meAnimTree.hold(`bball_pausin_${meCarry?.handAfterMove === 'Left' ? 'left' : 'right'}`, { fadeSec: moveFadeSec(false) }); meCarry?.runMove('pausin');   /* H2b (plan §4.18): its own hold, the ball held out on its path */ console.info("[1V1-STICK] PAUSIN'"); }
              continue;
            }
            const pick0 = stickMoveFor(g, { speed01: drib.speed01, pressured: foeDistS < 2.0 && foeLiveS, crowded: foeDistS < SLIDE_MIN_SPACE_M && foeLiveS, sprint: sprintOk, hand: meCarry?.handAfterMove ?? 'Right', escape: !!meSlot.intent.sprint, brace: !!meSlot.intent.brace, sinceMoveSec: performance.now() / 1000 - lastStickMoveAt });
            // THE GATE IS THE UPGRADE. The snatchback is a rating-{MOVE_HANDLE.snatch_back} move in HandleSystem and the stick must not
            // hand it to a baseline handle for free — that would undo the one reason a PRQ upgrade is worth paying for. Refused by
            // NAME (locked moves are named, never hidden) and the plain step-back plays instead, which is what the flick is without R2.
            const own0 = pick0 ? ownedStickMove(pick0.move, MOVES_UNLOCKED_GATE) : null;   // H2: every move unlocked until H9   // H1 H-02: every gated move falls back, never a dead stick
            const locked = !!own0 && own0.locked;
            if (locked) refuse(ctx, `${moveDisplayName(pick0!.move)} NEEDS HANDLE ${own0!.need} — YOURS ${handle}`);   // H2d (Q7): the generic name, never a player's
            const pick = locked ? { move: own0!.move, side: pick0!.side } : pick0;
            if (!pick) continue;
            latStart(g.kind === 'flick' ? 'rflick' : 'rstick', pick.move === 'hesi' ? 'hesi' : g.kind);   // CO-3: the move starts on this frame
            if (pick.move !== 'size_up') lastStickMoveAt = performance.now() / 1000;   // a size-up is rhythm, not the move the aggressive BTB chains off
            console.info(`[1V1-STICK] ${g.kind}${'dir8' in g ? ' ' + g.dir8 : ''} (ball ${(meCarry?.handAfterMove ?? 'Right')[0]}) → ${pick.move}${pick.side ? ' ' + pick.side : ''} at ${meDribble.vel.length().toFixed(1)} m/s`);
            // THE 2K PRO STICK (2026-09-18): the size-up (a package animation in place, no travel), the L2 step-back dribble
            // (a hop off the rim that arms the step-back jumper), the L2 spin — none of them a chain move
            if (pick.move === 'size_up') {
              // HOOPS MOTION phase 4b: the size-up plays its move's clip AND its ball in place — no decision, no impulse, no link (today's early
              // `continue`); the between step crosses, so its clip is named for the side the ball ends on (one value, S31)
              const suClip = sizeUpClipFor(sizeUpN++, pick.side ?? 'right', MOVES_UNLOCKED_GATE);   // H2: the whole cycle, unlocked
              const su = requestMove(meHost(), { move: sizeUpMoveOf(suClip), hint: pick.side ?? undefined, decide: { kind: 'none' }, fadeSec: moveFadeSec(sprintOk), speedRatio: 1 });
              console.info(`[1V1-HANDLE] size-up ${su.clip ?? suClip} (handle ${handle})`); SoundKit.play('whoosh', { pitch: 1.5, volume: 0.25 });
              if (sizeUpMoveOf(suClip) === 'yoyo') defReact(shadeToward(defGeo(), su.endHand));   // H2c: he shades the yoyo's ball side (the size-up's other steps read nothing)
              continue;
            }
            if (pick.move === 'stepback') {
              // A LINK, NOT A SIDE EFFECT (Phase 4): the step-back takes its place in the chain like any other move, so a step-back
              // into a cross reads as a combo and the tier is real. It is rated 0 — the gate is what you chain into it.
              // HOOPS MOTION phase 4b: through the renderer — a link with no read (chainOnly), its own clip, no path (the carry bounces through
              // the hop), no impulse (the hop is the controller's)
              requestMove(meHost(), { move: 'stepback', decide: { kind: 'chainOnly', run: () => { chain = resolveHandleMove('stepback', chain, handle, { present: false, closing: false, set: true, within: false }, roll, MOVES_UNLOCKED_GATE).chain; } }, clip: 'bball_stepback_gather', fadeSec: moveFadeSec(sprintOk), speedRatio: 1, path: false });
              console.info(`[1V1-HANDLE] link stepback (chain ${chain.length}, handle ${handle})`);
              const toRimS = RIM_FLOOR.subtract(me.root.position); toRimS.y = 0;
              meDribble.stepBack(toRimS.x, toRimS.z, sprintOk); stepbackWindow = STEPBACK_WINDOW_SEC;
              SoundKit.play('whoosh', { pitch: 0.9, volume: 0.35 }); ctx.feel?.impact?.(0.1);
              // hoops-gather G3: THE HOP-BACK READS HIM — a man on his heels (giving ground) or off balance is late by
              // escapeLateSec, so the hop's travel is the space; a set man mirrors it, as before (hoops.escapeReadOn 0: no read at all)
              if (escapeReadOn() && foeStunSec <= 0 && !foeFloored && distXZ(me.root.position, foe.root.position) < SHAKE_RANGE) {
                const v = stepBackRead(foeManRead(null));
                if (v.beat) foeStunSec = Math.max(foeStunSec, escapeLateSec());
                console.info(`[1V1-HANDLE] escape stepback: ${v.beat ? `he bit (${v.why}), late ${escapeLateSec().toFixed(2)} s` : 'he is set, he stays with it'}`);
              }
              continue;
            }
            if (pick.move === 'snatchback') {
              // The snatchback is a real move in the vocabulary (snatch_back, 80) and it LINKS — and, thrown deep against a closing
              // man, it can break ankles like anything else at its price. The stepback hop + the cross below is its body.
              // HOOPS MOTION phase 4b: its own read (custom, on the input frame as today), then the render — the ball crosses on the snatchback's
              // path in the hop (the switchHand toggle is gone: plan §4.13)
              const snr = requestMove(meHost(), {
                move: 'snatch_back', fadeSec: moveFadeSec(sprintOk), speedRatio: 1,   // H2b (plan §4.13): its own v2 clip (MOVE_CLIP), not the step-back's gather
                decide: { kind: 'custom', run: () => {
                  const sno = resolveHandleMove('snatch_back', chain, handle, { present: foeStunSec <= 0 && !foeFloored, closing: foeVelLast.length() > 1.4, set: false, within: distXZ(me.root.position, foe.root.position) < SHAKE_RANGE, man: foeManRead(null) }, roll, MOVES_UNLOCKED_GATE);   // hoops-p09: a step back off the man beats him when he is coming at you
                  chain = sno.chain;
                  console.info(`[1V1-HANDLE] move snatch_back (chain ${chain.length}, handle ${handle}, ${sno.tier})`);
                  reactToBreak(ctx, sno, pick.side ?? 'right');
                } },
              });
              console.info(`[1V1-HANDLE] snatch_back → ${snr.clip ?? 'no clip'} ball ${snr.startHand}→${snr.endHand}`);   // H2b: the clip that really played (it named bball_snatch_back, a clip the move did not play)
              // THE SNATCHBACK (2K: step-back with R2, steezo's staple): the hop off the rim AND the ball to the other hand
              // in the same beat — the cross is what makes it an escape rather than a set-up for the jumper
              const toRimS = RIM_FLOOR.subtract(me.root.position); toRimS.y = 0;
              meDribble.stepBack(toRimS.x, toRimS.z, true); stepbackWindow = STEPBACK_WINDOW_SEC;
              SoundKit.play('whoosh', { pitch: 1.05, volume: 0.4 }); ctx.feel?.impact?.(0.14);
              continue;
            }
            if (pick.move === 'spin') {
              if (chainBeforeFlick && performance.now() / 1000 - flickAt < FLICK_RETRACT_SEC) { chain = chainBeforeFlick; console.info(`[1V1-HANDLE] retract ${flickMove} — the rotation's entry flick`); }
              chainBeforeFlick = null;
              if (spinCooldown <= 0) startSpin(ctx, foeStunSec > 0 ? null : foe.root.position, pick.side ?? undefined); continue;
            }
            if (pick.move === 'momentum_cross') meDribble.momentumCross(pick.side ?? 'right', sprintOk);
            else if (pick.move === 'momentum_btb') meDribble.momentumBtb(pick.side ?? 'right', sprintOk);
            else if (pick.move === 'hesi') meDribble.hesitate();
            else if (pick.move === 'steezo_roll') {
              if (sprintOk && turbo.t01 >= 0.08 && distXZ(me.root.position, RIM_FLOOR) <= 6.5) {
                // THE DROP STEP (owner): the sweep with the turbo takes one hard momentum step at the rim first — the body is PULLED
                // toward the iron — and 0.26 s later, inside range, the spin becomes the takeoff (PAUSIN'); out of range it is the roll
                const toRimD = RIM_FLOOR.subtract(me.root.position); toRimD.y = 0; toRimD.normalize(); const sideD = pick.side ?? 'right';
                meDribble.dropStep(toRimD.x, toRimD.z, sprintOk); doMove(ctx, 'momentum_cross', sideD); SoundKit.play('whoosh', { pitch: 1.2, volume: 0.45 });
                console.info(`[1V1-STICK] drop step toward the rim at ${meDribble.vel.length().toFixed(1)} m/s (${distXZ(me.root.position, RIM_FLOOR).toFixed(1)} m out)`);
                later(260, () => {
                  if (!(carrying) || shooting || dunking || spin || finish) return;
                  if (pausinWanted({ sprint: true, dist: distXZ(me.root.position, RIM_FLOOR), speed: meDribble.vel.length(), turbo01: Math.max(turbo.t01, 0.1) })) { console.info("[1V1-STICK] PAUSIN' — the spin thrown into the takeoff"); startDunk(ctx, distXZ(me.root.position, foe.root.position) < 2.2 && foeStunSec === 0 && !foeFloored ? 'poster' : 'dunk', PAUSIN_DUNK); }
                  else { meDribble.momentumBtb(sideD, true); later(180, () => { if ((carrying) && !spin && !shooting && !dunking) { spinCooldown = 0; startSpin(ctx, foeStunSec > 0 ? null : foe.root.position, sideD); } }); }
                });
                continue;
              }
              meDribble.momentumBtb(pick.side ?? 'right', sprintOk); const sideS = pick.side ?? undefined; later(180, () => { if (carrying && !spin && !shooting && !dunking) { spinCooldown = 0; startSpin(ctx, foeStunSec > 0 ? null : foe.root.position, sideS); } }); }
            if (g.kind === 'flick') { chainBeforeFlick = chain; flickAt = performance.now() / 1000; flickMove = pick.move; }
            if (pick.move === 'btb_slide') {   // H2 THE BTB SLIDE (owner 2026-10-16): the behind-the-back's decision and chain, its own clip and hop
              if (doMove(ctx, 'behind_back', pick.side ?? undefined, false, undefined, 'slide')) { SoundKit.play('whoosh', { pitch: 1.2, volume: 0.4 }); ctx.feel?.impact?.(0.1); }
              continue;
            }
            if (doMove(ctx, pick.move, pick.side ?? undefined)) {SoundKit.play('whoosh', { pitch: pick.move === 'momentum_cross' ? 1.45 : 1.3, volume: 0.4 }); ctx.feel?.impact?.(0.1); }   // H1: no whoosh for a refused move
          }
          stickGestures = [];
        } else if (stickGestures.length) {
          // BUFFERED, NOT EATEN: hold the newest real move gesture (not a bare hold/release, which resolve to no
          // move at all — see stickMoveFor) so it gets the replay above once the lock clears, same window as the
          // shot button's own fix for the identical fault.
          const last = [...stickGestures].reverse().find((g) => g.kind === 'flick' || g.kind === 'sweep');
          if (last) { bufferedGesture = last; bufferedGestureAt = performance.now(); }
          stickGestures = [];
        }
          if (drib.crossover && !finish && !posting) {
            SoundKit.play('whoosh', { pitch: 1.4, volume: 0.4 });
            ctx.feel?.impact?.(0.1);
            // A crossover is a CHAIN LINK now, not an isolated event. The old read was a single
            // checkAnkleBreak on one move, so depth could not matter and a spammed crossover was as
            // dangerous as a real sequence. Chain depth is the skill, and the chain cannot repeat a move.
            //
            // WHICH move the flick becomes is read off the situation (moveFromContext), not off a new
            // button: the vocabulary had eight moves and two bindings, so measured in a probe every chain
            // was depth 1 forever and the hard ankle break was unreachable in play. A low handle still
            // only ever gets the basics out of the same input.
            const toRim = RIM_FLOOR.subtract(me.root.position); toRim.y = 0;
            const foeDist = distXZ(me.root.position, foe.root.position);
            const foeLive = foeStunSec === 0 && !foeFloored;
            // HOOPS MOTION phase 4b (plan §3.4, U10/S31): the cut's side — read against the facing BEFORE the cut (3a review) — is the
            // reversal's END side: the clip's side and the ball's destination are one value now (a crossing pick crosses to it, or plays its
            // same-hand twin when the ball is there already; a same-hand pick keeps the hand)
            const cutSide = sideOfVector(yawBeforeCut, { x: mx, z: -my });
            doMove(ctx, moveFromContext({
              speed01: drib.speed01,
              retreating: Vector3.Dot(meDribble.vel, toRim) < -0.2,
              pressured: foeDist < 2.0 && foeLive,
              last: chain.last,
              // the two reads the deep vocabulary needs: without them `shammgod` and `off_the_head` are
              // priced moves that no situation can ever produce
              chainLength: chain.length,
              inHisChest: foeLive && foeDist < OFF_THE_HEAD_RANGE,
            }, MOVES_UNLOCKED_GATE), undefined, true, cutSide);   // H2: the read picks from every move (unlocked until H9)   // (3d review: a flick — off the head's body is the crossover)
          }
          // HESITATION — the pullback plant. You spent your momentum; if the
          // defender was CLOSING on you, they bite and you own the next beat
          // (the controller's explode-out window is already armed). A set
          // defender standing off does NOT bite — that's the read.
          if (drib.hesitation && !finish && !posting) {
            doMove(ctx, 'hesi');   // the pull-back is a link: hesi into cross is the oldest combo there is
            turbo.t01 = Math.max(0, turbo.t01 - 0.05);
            SoundKit.play('whoosh', { pitch: 0.8, volume: 0.3 });
            putHud(ctx, { turbo: Math.round(turbo.t01 * 100) }); ring?.set(turbo.t01);
            // 2.4m: the defender's settle point on a stationary handler is
            // ~2m out (deny lever 0.35), so 1.9m put the bite permanently
            // one step out of reach — measured live, it could never trigger.
            const inRange = Vector3.Distance(me.root.position, foe.root.position) < 2.4;
            if (foeStunSec === 0 && inRange && foeCloseMemory > 0.8) {
              foeStunSec = 0.45;
              SoundKit.play('impact', { pitch: 1.1, volume: 0.35 });
              ctx.feel?.impact?.(0.2);
              if (foeReact?.kind !== 'standup') foeAnimTree.beat('bball_def_standup', { fadeSec: 0.06 });   // H2c: he STANDS UP (it played the contact react); doMove's hesi may have started it this frame
              bannerFlash(ctx, 'BIT ON THE HESI!');
              micBite();   // THE MIC
            } else {
              bannerFlash(ctx, 'HESI…', 500);
            }
          }
        }

        // the rival defends: the DefenderBrain's deny point, the press, the strip roll
        const foeIntent = foeSlot.intent;
        // DEV: `?dummy=1` — a defender who stands and does nothing, so a probe can frame an uncontested layup / jumper /
        // dunk for the animation eye (every layup play the lab drove became a contested pull-up)
        if (dummyFoe) { foeIntent.moveX = 0; foeIntent.moveY = 0; foeIntent.steal = false; foeIntent.contest = false; foeIntent.action = false; foeIntent.sprint = false; }
        // HOOPS MOTION phase 3b: the brain's intent is a wish; the mover gives the velocity the body has (a stagger stands him still, as before)
        // H2c: a reaction (core/DefenderReact) owns his feet for its beat — through the mover, under a stun too (the jab's retreat)
        const foeReacting = !!foeReact && !foeFloored;
        // lane/ai-defender: beaten, he sprints his recovery path with a burst (hoops.aiRecoverBurstX; his own legs, the mover's limits)
        if (foeBrain?.recoveryKind && !dummyFoe) foeMover.speedScale = aiRecoverBurstX() * evoC.speedK('foe') * evoC.slideK('foe');
        if ((foeBrain?.recoveryKind ?? null) !== lastRecoverKind) { lastRecoverKind = foeBrain?.recoveryKind ?? null; if (lastRecoverKind) console.info(`[1V1-DEF] recover ${lastRecoverKind} at ${distXZ(foe.root.position, me.root.position).toFixed(2)} m`); }
        if (foeStunSec > 0 && !foeReacting) foeMover.stop(); else observeFoe(ctx, dt);   // (the physics step and the contacts moved him last frame: he carries the speed he really had)
        const foeMove = foeReacting ? foeMover.track(dt, reactionWish(foeReact!)) : foeMover.stepIntent(dt, foeStunSec > 0 ? { moveX: 0, moveY: 0 } : foeIntent);
        const foeVel = _foeVel.copyFrom(foeMove.vel);   // IMPROVE (2026-10-06) #15: a kept copy (nothing below calls the mover again this frame)
        plantFoe(foeMove.planting, dt);
        foeVelLast.copyFrom(foeVel);   // HOOPS-MOVE-KIT-A M2: the drive contest reads set vs moving
        // the posture trackers: each body's acceleration resolved in its OWN frame (a brake and a turn are the
        // same world-space number otherwise)
        meMotion.update(meDribble.vel.x, meDribble.vel.z, me.root.rotation.y, dt);
        foeMotion.update(foeVel.x, foeVel.z, foe.root.rotation.y, dt);
        if (foeStunSec === 0 || foeReacting) {
          // closing speed toward the handler feeds the hesi bite read
          const toMe = me.root.position.subtractToRef(foe.root.position, _toMe); toMe.y = 0;   // IMPROVE (2026-10-06) #15
          foeClosingSpeed = toMe.lengthSquared() > 1e-4
            ? Math.max(0, Vector3.Dot(foeVel, toMe.normalize()))
            : 0;
          foeCloseMemory = Math.max(foeClosingSpeed, foeCloseMemory - dt * 2.5);
          driveBody('foe', foe.root, foeVel, dt);
          // BIOMECH-HOOPS-WAVE1 G1: a defender's chest stays ON the handler through the slide (he used to face his travel —
          // a sideways-shuffling run); beyond range he runs to his spot facing the travel; every turn a slew
          facePlay(foe.root, foeVel, foeStunSec > 0 && !foeReacting ? null : me.root.position, DEFEND_FACE_RANGE, dt);   // H2c: a reaction keeps his chest on me (a drop step is not a turn and run)
        }
        if (foeReacting) foeReact = stepReaction(foeReact!, dt, foeVel);   // H2c
        foeSpeed01 = Math.min(1, foeVel.length() / 3.6);
        if (foeBrain && foeBrain.job !== lastFoeJob) { lastFoeJob = foeBrain.job; console.info(`[1V1-DEF] rival job ${lastFoeJob}`); }   // DEFENSE-LOOK: the lab reads the closeout / recover
        foeAnimTree.update({
          dtSec: dt,   // IMPROVE (2026-10-06) #9: the stride smoothing on this frame's dt (it assumed 60 fps)
          speedMps: Math.hypot(foeVel.x, foeVel.z),
          speed01: Math.min(1, foeVel.length() / 3.6), crossover: false, nearestDefender: Infinity,
          hasBall: false, shooting: false, dunking: false, driving: false,
          defending: true, bracing: !!foeBrain?.boxing, staggered: false, slideDir: slideDirFor(foe.root.rotation.y, foeVel),   // O2: the seal stance while boxing
          retreat: retreatFor(foe.root.position, foeVel, me.root.position), closeout: (foeBrain?.job === 'closeout' && distXZ(foe.root.position, me.root.position) < 2.4) || closeoutFor(foe.root.position, foeVel, me.root.position, Math.min(1, foeVel.length() / 3.6)),   // H2c: the chop wherever he runs the last 2.6 m at me
          defendRun: defendRunFor(foe.root.rotation.y, foeVel, foeAnimTree.state), approach: approachFor(foe.root.position, foeVel, me.root.position, foeAnimTree.state),   // H2c: the crossover step; the sprint at me before the chop
          intense: foeBrain?.job === 'onball' && distXZ(foe.root.position, me.root.position) < 2.0,   // DEFENSE-LOOK
          ...(stepRouteOn() ? { travelOffRad: travelOff(foe.root.rotation.y, foeVel) } : {}),   // hoops-step-route: the rival's travel against his chest, for the defence route (knob off: not passed, as before)
        });
        if (process.env.NODE_ENV === 'development') { const st = foeAnimTree.state ?? ''; if (st !== lastFoeStepState && (H2C_STEP_STATES.has(st) || H2C_STEP_STATES.has(lastFoeStepState))) console.info(`[1V1-DEF] rival steps ${lastFoeStepState || '-'} → ${st} at ${foeVel.length().toFixed(1)} m/s`); lastFoeStepState = st; }   // H2c: the lab reads the crossover step / the sprint / the chop
        // same standoff fix as the defensive poke: bodies rest ~1.1m apart
        // HOOPS-MOVE-KIT-B: a SEALED post man cannot be poked from behind — the body is between him and the ball, which is
        // what the seal is for (the ball is held out on the ball side). Front the post (get on my chest side) and the poke
        // is live again; a bump strip roll always is.
        const sealed = posting && facingCos(me.root.rotation.y, me.root.position, foe.root.position) < 0.2;
        // OUT OF BOUNDS OFF THE CARRIER — a rule that did not exist. `clampToHalfCourt` keeps every body inside
        // the lines, so dribbling into the sideline was an invisible wall you slid along for free: the one way to
        // lose the ball by leaving the floor was a LOOSE ball on a rebound. The clamp still holds the body (a
        // player half off the court looks broken), but the line is now a line — carry into it and the ref calls it.
        if (carrying && !shooting && !dunking && !finish && possession === 'mine') {
          const p = me.root.position;
          const outX = Math.abs(p.x) >= COURT_HALF_WIDTH - OOB_EPSILON;
          const outZ = p.z >= COURT_DEPTH - OOB_EPSILON;
          const pushingOut = (outX && Math.sign(mx) === Math.sign(p.x) && Math.abs(mx) > 0.3) || (outZ && my > 0.3);
          oobSec = outX || outZ ? oobSec + dt : 0;
          if (pushingOut && oobSec >= OOB_GRACE_SEC && !whistle.scored) {
            oobSec = 0;
            const call = judge('out_of_bounds', { offense: 'me', shooter: 'me' });
            if (call.whistle) SoundKit.play('whistle');
            meCarry?.update(0, 0, false);
            console.info(`[1V1-REF] ${call.id} off the carrier at x ${p.x.toFixed(2)} z ${p.z.toFixed(2)} → ${call.ball}`);
            bannerFlash(ctx, `${call.banner} — ${call.ball === 'me' ? 'YOUR BALL' : 'THEIR BALL'}`, 900);
            micWhistle();   // THE MIC
            if (call.ball === 'me') resetPositions(); else startDefense(ctx, `${call.banner} — DEFEND!`);
            return;
          }
        } else oobSec = 0;
        // ANIM CLEAN-UP (2026-09-18): `!loose` — a make sets carrying for make-it-take-it while the ball is still coming out
        // of the net, and the AI stole THAT ball: "JUMPER +2" then "STRIPPED!" inside 200 ms, the celebrate cut, the ball
        // popping 2.4 m (measured by the lab's smoothness recorder)
        // lane/hoops-def-tell (#273 T-A): the reach SHOWS for AI_REACH_TELL_SEC before it resolves (aiReach below); the knob's off
        // is the release's one-roll strip, kept exactly
        if (aiReachTellOn()) { if (aiReach(ctx, dt, foeIntent.steal, sealed)) return; }
        else if (foeStunSec === 0 && carrying && !loose && !shooting && !dunking && !finish && !gather && !sealed && foeIntent.steal && Vector3.Distance(me.root.position, foe.root.position) < 1.6) {
          stripBall(ctx, 'STRIPPED!');   // D2: the ball goes LOOSE from the hand (it used to warp both bodies to the check)
          return;
        }
        // D1: the AI's contest jump, timed to my green
        if (shooting && foeBlockAt >= 0 && shotMeter.t * shotMeter.durationSec >= foeBlockAt) {
          foeBlockAt = -1; foeBlockJumpAge = 0; foeHandUp = false;
          foeAnimTree.beat('bball_block_reach');
          if (contact?.isReady) contact.hop('foe', JUMP_VY);
          console.info('[1V1-DEF] ai block jump');
        }

        const touching = separate(dt);   // #273 T-C: the one capped separation (both paths); the no-Havok spin-arming reads it
        if (!contact?.isReady && touching && meDribble.vel.lengthSquared() > 9) {
          SoundKit.play('impact', { pitch: 1.1, volume: 0.15 });
          // HOOPS-MOVE-KIT-B M6 (no-Havok path): I met his body at speed with the ball — the spin is ARMED (the swing of
          // the stick across throws it). Never with the shot trigger already down: a squeeze is a committed shot.
          if (carrying && !shooting && !dunking && !finish && !gather && !spin && spinCooldown <= 0 && intent.actionHeld <= 0.02
            && spinOffContact(meDribble.vel, me.root.position, me.root.rotation.y, defPos)) spinArmed = SPIN_ARM_SEC;
        }

        // shot start — drive context first: a hot drive DUNKS instead of metering
        if (stickShot && !stickShot.started) {   // POST HOOK: the shimmy beat before the hook; a tap let go before the shot is nothing
          if (stickShot.shimmy && !stickShot.shimmied) { stickShot.shimmied = true; meAnimTree.beat('bball_shimmy_quick', { fadeSec: 0.05, speedRatio: 1 }); SoundKit.play('whoosh', { pitch: 1.1, volume: 0.3 });   /* H2b (plan §4.23): its own 0.22 s sell, not the hesi at 1.5× */ if (foeStunSec === 0 && !foeFloored && distXZ(me.root.position, foe.root.position) < 2.0 && roll() < 0.45) { foeStunSec = 0.4; foeAnimTree.beat('bball_contact_react', { fadeSec: 0.06 }); bannerFlash(ctx, 'SHIMMY — BIT!', 600); micBite(); } }   // THE MIC: the bite
          shimmyLeft = Math.max(0, shimmyLeft - dt);
          if (Math.hypot(postStick.x, postStick.y) < 0.35 && shimmyLeft <= 0) stickShot = null;
        }
        // a squeeze made while the body is committed WAITS instead of vanishing
        shotBuffer.tick(!!(shooting || dunking || spin), performance.now());   // hoops-p01: the lock the buffered squeeze waits out
        shotBuffer.hold(carrying && meSlot.intent.actionHeld > 0.02, !!(shooting || dunking || spin), performance.now());   // hoops-gather: a press made DURING the lock (the one that started it is not buffered through its own pump)
        if (spin && spinCutNow(spin.t, spin.plan.sec, shotBuffer.pending, spinClip.startsWith('bball_pivot'))) cutSpin();   // improve-hoops-2 4d (knob hoops.spinShotCutsHalf, off): from its half, the shot cuts the spin
        if (!whistle.dead)   // lane/rig-bar-whistle: a second tap after the whistle does not cut a shot in the air for a hop that may not start
        { // H2e (owner 2026-10-16): THE HOP STEP ON A DOUBLE TAP — a second Square inside HOP_TAP_SEC of the first, on a drive, turns the
          // gather that press started (or the pump its quick release made) into the hop step (core/FinishFootwork)
          const held = meSlot.intent.actionHeld > 0.02, edge = held && !squeezeHeldWas; squeezeHeldWas = held;
          if (edge && carrying && !dunking && !posting && makeBeatToken !== possessionToken && hopOnDoubleTap(tapRead())) {
            if (finish) { meFootClamper.reset(); finish = null; contact?.setAirborne('me', false); me.root.position.y = 0; }
            gather = null; shooting = false; tapRelease = null;   // the held release is the hop's now: the second press is its meter
            if (startFootwork(ctx, mx, my, foeFloored ? null : foe.root.position, { hopVel: squeezeVel.clone() })) { squeezeAt = -1; hopRelease = 'armed'; console.info('[1V1-MOVE] hop step on the double tap'); }
          }
        }
        if (whistle.dead) shotBuffer.clear();   // lane/rig-bar-whistle: no shot and no dunk starts, and no press waits for the next possession
        else
        if (!shooting && !dunking && !spin && carrying && (meSlot.intent.actionHeld > 0.02 || shotBuffer.consume() || (posting && stickShot !== null && !stickShot.started && shimmyLeft <= 0)) && !dunkGather && makeBeatToken !== possessionToken) {   // POST HOOK (2K20): the stick starts it too   // (phase 4a: never in the make beat)
          const defenderPos = foeStunSec > 0 ? null : foe.root.position;
          if (!stickShot || meSlot.intent.actionHeld > 0.02) latStart('shoot', 'shoot');   // CO-3 (the post hook off the stick is no Square press)
          squeezeAt = performance.now() / 1000; squeezeVel.copyFrom(meDribble.vel); tapRelease = null; hopRelease = null;   // H2e: the double tap reads this press
          // A+ P0: the gate measures a 3-D distance and the rim sits 3.05 m up — against RIM itself a floor-bound body can
          // NEVER be inside DUNK_RANGE (2.8 m), so the drive dunk had never fired in play (measured: every squeeze at speed
          // inside 2.6 m of the rim metered a jumper). The range is a floor distance; judge it against the rim's floor point.
          // HOOPS-MOVE-KIT-B M4/M5: with my back to the basket the squeeze is the POST's own shot — the stick pulled off
          // the rim asks for the FADEAWAY, anything else is the JUMP HOOK. (A sealed body is never fast enough to dunk.)
          const toRimNow = RIM_FLOOR.subtract(me.root.position); toRimNow.y = 0; toRimNow.normalize();
          const post: PostShot = posting ? (stickShot ? 'hook' : stickBack01(mx, -my, toRimNow) >= POST_FADE_STICK_MIN ? 'fade' : 'hook') : 'none';   // POST HOOK: the stick up-side is the hook, always
          // THE DUNK IS THE SPRINT FINISH, AND THE LAYUP IS THE ONE OFF THE GAS — which is what this gate was always
          // meant to say and did not. It was handed `turbo.t01`, the TANK, so "attacking the rim with turbo" was
          // satisfied by anyone who simply had fuel: at DUNK_MIN_TURBO 0.25 a player who has never once pressed sprint
          // sits at a full 1.0, and DUNK_MIN_SPEED 3.4 is half of the 6.4 top speed — a jog. So EVERY drive that
          // arrived at the rim converted to a dunk, and the layup, which is the highest-percentage shot in
          // classifyShot (pctMod 1.18) and carries the whole finish system behind it (pickLayupSide, the euro, the
          // step-through, the reverse), could not be reached in normal play at all. Measured on the lab: four drives
          // at full stick, four possessions with no shot meter and no `[1V1-MOVE] finish` in the log; the same drive
          // with the stick eased to 0.45 produced a finish on the first attempt.
          //
          // `sprintOk` is the turbo gate's own answer for this frame — sprint HELD, moving, and fuel in the tank — so
          // the read becomes the one the player can feel: hold it in and go up strong, ease off it and lay it in.
          const kind = posting ? 'none' : checkDriveDunk(me.root.position, meDribble.vel, RIM_FLOOR, sprintOk ? turbo.t01 : 0, defenderPos);
          if (kind !== 'none') {   // hoops-gather (owner 2026-11-17): gather, then go up — the press is the gather (the pick-up), the take-off when the ball is in the hands
            if (dunkGatherOn() && meCarry?.pickUp() === 'reading') { dunkGather = { kind, t: 0, at: performance.now() }; console.info('[1V1-MOVE] dunk gather: the last dribble into the hands'); }
            else startDunk(ctx, kind);
          }
          // the FOOTWORK reads the body even when he is frozen: a defender who has just BITTEN a pump is exactly the man you
          // step through, and passing null there killed every step-through the fake had earned (measured: 0 of 1).
          else if (startFootwork(ctx, mx, my, foeFloored ? null : foe.root.position)) { /* M8 / M13 / M14 — and the post's own footwork (2026-09-18) */ }
          else {
            shooting = true;
            banked = null;   // M12: each release calls its own glass
            // G6: the live dribble is PARKED — the ball comes back to the palm for the meter and leaves the HAND at the release
            // (the carry's deactivate sat inside the !shooting guard, so the ball stayed at its last bounce point on the floor
            // through the whole meter and the arc started from there — measured ball–hand 1.56 m in the load)
            if (meCarry) meCarry.pickUp(hoopsHand(me));   // hoops-gather G1: the carry's pick-up (reads the bounce behind hoops.pickupReadOn; off = the update(0, 0, false) + gather it replaced)
            else gatherToShootingHand();   // HOOPS MOTION phase 4b (U14): the jumper gathers in the RIGHT hand, whichever the dribble was in
            let contest = contestLevel(me.root.position, defenderPos);
            shotContest = contest;
            currentShot = classifyShot(me.root.position, meDribble.vel, RIM, contest, posting ? post : faceUpRead(defenderPos));
            if (stepbackWindow > 0) currentShot = { style: 'jumper', label: 'STEP-BACK', pctMod: 0.92, drift: 'none' };   // the step-back dribble's squeeze is the step-back jumper, wherever the hop landed
            // lane/game-shots: THE PICK — the situation names the shot (a runner, a face-up fade, the layup by its angle, the hand away
            // from him); hoops.shotSelectOn 0 = classifyShot's pick exactly
            let pickHand: ShotSide | undefined;
            if (!posting && !stickShot && shotSelectOn()) {
              const toRimG = RIM_FLOOR.subtract(me.root.position); toRimG.y = 0; toRimG.normalize();
              const gk = currentShot.style === 'jumper' ? planGather(meDribble.vel, me.root.position, RIM_FLOOR, contest, Math.max(stickBack01(mx, -my, toRimG), stepbackWindow > 0 ? 1 : 0)).kind : null;
              const ch = selectShot(shotSituation(defenderPos, contest, mx, my), currentShot, gk === 'stepback' || gk === 'pullup' || gk === 'set' ? gk : null);
              if (ch.pick !== 'today') { currentShot = ch.shot; pickHand = ch.hand; console.info(`[1V1-SHOT] pick ${ch.pick} ${ch.shot.label}${ch.hand ? ' ' + ch.hand : ''} (${ch.why})`); }
            }
            // lane/game-shots: a JUMP SHOT reads where he stands — a man beside or behind you contests it less (a finish keeps his full
            // contest: a trailing man still reaches for a layup); hoops.shotOddsOn 0 = 1
            if (defenderPos && isJumpShot(currentShot.style)) { contest *= contestSideK(frontCosOf(me.root.position, RIM_FLOOR, defenderPos)); shotContest = contest; }
            console.info(`[1V1-SHOT] gather ${currentShot.style} rim ${distXZ(me.root.position, RIM_FLOOR).toFixed(2)} speed ${Math.hypot(meDribble.vel.x, meDribble.vel.z).toFixed(1)} contest ${contest.toFixed(2)}`);
            // HOOPS-MOVE-KIT-A: a layup / floater is a FINISH (M3); a jumper GATHERS first (M1) — a set body rises at once.
            // HOOPS-MOVE-KIT-B: the hook (M5) and the fadeaway (M4) are finishes too — their own clip, their own hop.
            // THE DANGLING ELSE (found 2026-09-18 by the lab's eye): `if (finish) startFinish(); if (stickShot) {…} else startRise()` —
            // the else belonged to the STICK check, so every finish without a stick shot ALSO started the pull-up rise on the
            // same frame: the gather clip and the jumpshot hold played over every layup, and the "layup" the eye saw was a
            // pull-up (measured: `finish fingerRoll` and `gather pullup` logged 0 ms apart)
            if (isFinishStyle(currentShot.style)) startFinish(ctx, currentShot.style, stickShot?.shimmy ? contest * 0.55 : contest, defenderPos, stickShot?.side ?? pickHand);
            else startRise(ctx, contest, mx, my);
            if (stickShot) { stickShot.started = true; console.info(`[1V1-STICK] post hook ${stickShot.side}${stickShot.shimmy ? ' (shimmy)' : ''}`); }
            aiContestLoad(ctx);   // D1/D3: the AI puts a hand up on the load, or times a block jump to the green
          }
        }
        if (shooting) {
          if (aiReadPending) aiContestLoad(ctx, false);   // HOOPS-DEPTH S5: the closeout that arrives during the shot gets its read
          const t = shotMeter.update(dt);
          putHud(ctx, { shotMeterT: t, shotMeterGreen: hudGreen });   // IMPROVE (2026-10-06) #11: the green goes once a shot
          meter3d?.set(t, headOf(me.root));   // IMPROVE (2026-10-06) #15: one scratch point, not a new one a frame
          // HOOPS-MOVE-KIT-B M8: let go this early and it is a PUMP FAKE, not a 0.35-pct brick — and he can bite it
          // THE POST PUMP (2026-09-18): the post's shots are FINISHES (a hook, a fade), and the pump only read on a rise — so
          // a quick release out of the seal was an EARLY hook, never a fake. Let go inside the pump window before the hop
          // has really left and the hook / fade is cancelled into the pump; the step-through / up-and-under follows.
          const postPump = !!finish && (finish.plan.style === 'hook' || finish.plan.style === 'fadeaway') && finish.t < PUMP_MAX_SEC;
          const pumpNow = isPumpFake(t * shotMeter.durationSec) && (!finish || postPump);
          const doPump = (): void => { if (finish) { meFootClamper.reset(); finish = null; me.root.position.y = 0; contact?.setAirborne('me', false); meAnimTree.release(); } pumpFake(ctx, defPos); };
          // the double-tapped hop (owner 2026-10-16, decisions 17-19): its second press up DURING the hop is a tap — that button-up is no
          // pump and no early release; the finish releases itself, untimed ('held'), at its own release key (the green centre). Held past
          // the hop, the player times it on the meter as ever
          if (meSlot.intent.action && hopRelease === 'armed') { hopRelease = hopReleaseOnButtonUp(hopRelease, gather?.plan.kind === 'hop'); if (hopRelease === 'auto') console.info('[1V1-MOVE] hop tapped: the finish releases itself'); }
          if (hopRelease === 'auto') { if (hopAutoReleaseNow(hopRelease, t, shotMeter.greenCenter01)) { hopRelease = null; shotMeter.release(); meter3d?.end(HOP_AUTO_QUALITY); stickShot = null; releaseJumper(ctx, HOP_AUTO_QUALITY); console.info(`[1V1-MOVE] hop finish released itself at t ${t.toFixed(2)} (untimed)`); } }
          // H2e: a double tap's FIRST release is held while a second press could still make the hop (core/FinishFootwork), then sent as taken
          else if (meSlot.intent.action && !tapRelease && !posting && tapReleaseHeld(tapRead())) { tapRelease = pumpNow ? 'pump' : meterRelease(); console.info('[1V1-MOVE] tap release held for the double tap'); }
          else if (tapRelease) { if (!tapReleaseHeld(tapRead())) { const r = tapRelease; tapRelease = null; if (r === 'pump') doPump(); else { stickShot = null; releaseJumper(ctx, r); } } }
          else if (meSlot.intent.action && pumpNow) doPump();
          else if (meSlot.intent.action || t >= 1 || (stickShot?.started && Math.hypot(postStick.x, postStick.y) < 0.35)) { stickShot = null; releaseJumper(ctx, meterRelease()); }   // POST HOOK: the stick let go = the release
        }
        pumpWindow = Math.max(0, pumpWindow - dt);
        if (deadDribble && (!carrying || possession !== 'mine')) endDeadDribble();
        if (dunkGather) {   // hoops-gather: the gather is in (or it waited its longest): plant and go up
          dunkGather.t += dt;
          if (!carrying || possession !== 'mine') dunkGather = null;
          else if (dunkGatherDone(!!meCarry?.pickingUp, dunkGather.t)) { const g = dunkGather; dunkGather = null; meCarry?.settlePickUp(); console.info(`[1V1-MOVE] dunk gather in: up ${Math.round(g.t * 1000)} ms after the press`); startDunk(ctx, g.kind); }
        }

        // …but NOT while you are in the air on a dunk: the right stick is the TRICK stick then, and a flick that
        // threw a windmill must not also swing the camera 90° off the rim at the moment you want to watch it.
        if (!dunking) ctx.camDirector.look(lookX, lookY, dt);
        if (camSnapPending) { camSnapPending = false; ctx.camDirector.snapTo(me.root.position, RIM); }
        if (camFlipPending) { camFlipPending = false; ctx.camDirector.flip(me.root.position, RIM); }   // CAM-2
        ctx.camDirector.update(me.root.position, meDribble.vel, RIM);
      }

      // ── Phase 4: contact events (fouls/hard contact) from Havok ──
      if (contact?.isReady) {
        for (const c of contact.drainContacts()) {
          if (process.env.NODE_ENV === 'development') { devContacts.push({ t: performance.now(), severity: c.severity, closing: c.closingSpeed, attacker: c.attacker, victim: c.victim, attackerSpeed: c.attackerSpeed }); if (devContacts.length > 40) devContacts.shift(); }
          if (c.severity === 'foul' && whistle.scored) hardHit(ctx, c.attacker, c.victim, c.closingSpeed);   // lane/rig-bar-dead: a basket ends the play: the bodies still meet, nobody whistles
          else if (c.severity === 'foul') {
            // A SCRAMBLE IS NOT A POSSESSION. Every branch below asks whose ball it is, so a foul-speed collision
            // while the ball is LOOSE — the one moment neither team is on offence — had nowhere to land and was
            // dropped. `loose_ball_foul` has been in the handbook the whole time, awarding it to whoever was
            // fouled, which is exactly the case the possession-shaped branches cannot express.
            if (loose && !dunking && c.closingSpeed >= FOUL_CLOSING_SPEED) {
              const victim: 'me' | 'foe' = c.victim === 'me' ? 'me' : 'foe';
              const call = judge('loose_ball_foul', { offense: possession === 'mine' ? 'me' : 'foe', fouled: victim });
              if (call.whistle) SoundKit.play('whistle');
              console.info(`[1V1-REF] ${call.id} ${c.closingSpeed.toFixed(1)} m/s on ${victim} → ${call.ball}`);
              bannerFlash(ctx, `${call.banner} — ${call.ball === 'me' ? 'YOUR BALL' : 'THEIR BALL'}`, 900);
              micWhistle();   // THE MIC
              board = null; ballSim.stop(); loose = false;
              if (call.ball === 'me') resetPositions(); else startDefense(ctx, `${call.banner} — DEFEND!`);
              return;
            }
            // THE CHARGE, ON THE COLLISION CHANNEL. Every branch in this drain was `possession === 'mine'`, so on
            // DEFENCE every contact the physics reported was dropped on the floor — which is why a planted defender
            // could be run through at 5.0 m/s and nothing was called. A charge IS a collision; polling the distance
            // from the update loop could never be as good, because the driver steers around a spot and arrives at a
            // body. The distance read below stays as a fallback for the no-Havok path.
            if (possession === 'defense' && takingCharge && c.attacker === 'foe' && c.victim === 'me'
              && c.attackerSpeed >= FOUL_CLOSING_SPEED && chargeSetSec >= CHARGE_SET_SEC && defPhase !== 'over') {
              SoundKit.play('whistle');
              swing('steal');
              ctx.setHud({ momentum });
              EffectsKit.burst(ctx.scene, me.root.position.add(new Vector3(0, 1.0, 0)), 'dust');
              ctx.feel?.impact?.(0.45);
              meAnimTree.beat('bball_contact_react', { fadeSec: 0.06 });
              foeAnimTree.beat('bball_contact_react', { fadeSec: 0.06 });
                // THE REF OWNS THE CONSEQUENCE. This asserted "YOUR BALL" itself, which is the exact thing Ref.ts
              // exists to stop — a rule living in two places will disagree after the next tuning pass. The mode
              // reports the fact (a foul-speed body arrived at a SET defender) and carries out the call.
              const call = judge('charge', { offense: 'foe', fouled: 'me' });
              bannerFlash(ctx, `${call.banner} — ${call.ball === 'me' ? 'YOUR BALL' : 'THEIR BALL'}!`, 1100);
              micWhistle({ moment: 'crowd.cheer', n: 2 });   // THE MIC: he took the charge — the stands are with him
              console.info(`[1V1-REF] ${call.id} at ${c.attackerSpeed.toFixed(1)} m/s (set ${chargeSetSec.toFixed(2)}s) → ${call.ball}`);
              defPhase = 'over';
              handOver(800, call.ball === 'me' ? 'foe' : 'me', () => (call.ball === 'me' ? resetPositions() : startDefense(ctx, 'THEIR BALL — DEFEND!')));
            } else if (possession === 'mine' && (dunking || finish) && c.victim === 'me') {
              // HOOPS-MOVE-KIT-A M2: fouled IN THE AIR — the attempt plays out (it used to reset the possession mid-flight, with
              // the flight observer still flying the body): a make is an AND-ONE, a miss is the ball back
              // FOULED IN THE AIR. Which call this IS depends on whether it goes in, so the ref is asked when the
              // attempt resolves (the and-one below) — this is the whistle and the flag, not the ruling.
              if (!finishFoul) { finishFoul = true; SoundKit.play('whistle'); bannerFlash(ctx, rule('shooting_foul').call, 400); console.info(`[1V1-REF] foul in the air (${c.closingSpeed.toFixed(1)} m/s) — and-one pending on the attempt`); }
            } else if (possession === 'mine' && !shooting && !dunking && !finish && carrying && c.attacker === 'me' && c.attackerSpeed >= FOUL_CLOSING_SPEED && foeVelLast.length() < 1.0 && foeStunSec === 0 && !whistle.dead) {
              // HOOPS-MOVE-KIT-A M2: a sprint THROUGH a set defender is a CHARGE (a foul-speed contact on offense was never
              // read — the handler ran through bodies for free); a moving defender who gets hit is just beaten (below)
              SoundKit.play('whistle');
              swing('turnover');
              ctx.setHud({ momentum });
              const call = judge('charge', { offense: 'me', fouled: 'foe' });
              bannerFlash(ctx, `${call.banner} — ${call.ball === 'me' ? 'YOUR BALL' : 'THEIR BALL'}`, 1000);
              micWhistle();   // THE MIC
              console.info(`[1V1-REF] ${call.id} ${c.closingSpeed.toFixed(1)} m/s into a set body → ${call.ball}`);
              handOver(900, call.ball === 'me' ? 'foe' : 'me', () => (call.ball === 'me' ? resetPositions() : startDefense(ctx, 'CHECK UP — DEFEND!')));
            } else if (possession === 'mine' && !shooting && !dunking && !finish && carrying && c.attacker === 'foe' && c.victim === 'me' && c.attackerSpeed >= FOUL_CLOSING_SPEED) {
              // M2: a defender running THROUGH the handler at foul speed — the ball back
              SoundKit.play('whistle');
              const call = judge('blocking_foul', { offense: 'me', fouled: 'me' });   // the charge's mirror
              bannerFlash(ctx, `${call.banner} — ${call.ball === 'me' ? 'BALL BACK' : 'THEIR BALL'}`, 1000);
              micWhistle();   // THE MIC
              console.info(`[1V1-REF] ${call.id} ${c.closingSpeed.toFixed(1)} m/s by the defender → ${call.ball}`);
              if (call.ball === 'me') resetPositions(); else startDefense(ctx, 'THEIR BALL — DEFEND!');
            } else if (possession === 'mine' && (c.attacker === 'me' || c.attacker === 'foe') && !shooting && !dunking && !finish) {
              hardHit(ctx, c.attacker, c.victim, c.closingSpeed);   // a foul-speed collision with a MOVING defender: a hard hit, no whistle
            } else if (possession === 'mine' && shooting && c.victim === 'me') {
              SoundKit.play('whistle');
              mbus.report({ kind: 'big_make', weight: 8 }); momentum = Math.round(mbus.score01 * 100);
              ctx.setHud({ momentum });
              const call = judge('shooting_foul', { offense: 'me', fouled: 'me', shooter: 'me' });
              bannerFlash(ctx, `${call.banner} — ${call.ball === 'me' ? 'BALL BACK' : 'THEIR BALL'}`, 1000);
              micWhistle();   // THE MIC
              console.info(`[1V1-REF] ${call.id} → ${call.ball} (${call.shots} shots in the book)`);
              ftAfter(call, isThree(me.root.position, RIM), () => { if (call.ball === 'me') resetPositions(); else startDefense(ctx, 'THEIR BALL — DEFEND!'); });   // hoops-shot-content: the line first
            } else if (possession === 'defense' && defPhase !== 'over' && c.attacker === 'me' && c.attackerSpeed >= FOUL_CLOSING_SPEED) {
              // I ran through them: their ball again, checked up
              SoundKit.play('whistle');
              mbus.report({ kind: 'turnover', weight: -10 }); momentum = Math.round(mbus.score01 * 100);
              ctx.setHud({ momentum });
              bannerFlash(ctx, 'FOUL ON YOU — THEIR BALL', 900);
              micWhistle();   // THE MIC
              console.info('[1V1-REF] offensive foul: ran through the defender → foe');   // the one possession change the lab could not see (Phase 4)
              defPhase = 'over';
              handOver(900, 'me', () => startDefense(ctx, 'CHECK UP — DEFEND!'));
            } else if (possession === 'defense' && defPhase !== 'over' && c.attacker === 'foe' && meDribble.vel.length() < 1.0) {
              // they ran through a SET defender: the charge (a moving defender who gets hit is just beaten)
              SoundKit.play('whistle');
              swing('steal');   // I DREW it: my ball (it reported turnover, a stop by me that dropped my meter; the charge above reports steal)
              ctx.setHud({ momentum });
              bannerFlash(ctx, 'CHARGE — YOUR BALL', 1000);
              micWhistle({ moment: 'crowd.cheer', n: 2 });   // THE MIC
              defPhase = 'over';
              handOver(900, 'foe', () => resetPositions());
            }
          } else if (c.severity === 'hard') {
            hardHit(ctx, c.attacker, c.victim, c.closingSpeed);
          }
          // D2: any hard / foul contact with the handler opens the strip window — mine on defense (the poke connects inside it),
          // the AI's on my possession (a set defender I bump strips on his roll)
          if (c.severity !== 'bump') {
            if (possession === 'mine' && carrying) meBumpAge = 0;   // #273 T-A: a contact on my carrier exposes the ball to the AI reach
            if (possession === 'defense' && (defPhase === 'check' || defPhase === 'drive') && myBumpOpens(c.attacker === 'foe')) bumpAge = 0;   // hoops-play: he ran into me (knob hoops.myStripHandOn; off = any contact)
            else if (c.severity === 'hard' && possession === 'mine' && carrying && !shooting && !dunking && !finish && !gather && foeStunSec === 0 && !foeFloored
              && c.attacker === 'me' && c.attackerSpeed >= 4.0 && performance.now() - lastBumpStripAt > bumpStripCooldown) {
              lastBumpStripAt = performance.now();   // I barrelled into him: one roll per collision, never on a defender bumping ME
              const facing = facingCos(foe.root.rotation.y, foe.root.position, me.root.position);
              // hoops-p02: on the bump his hand still has to GET to the ball (hoops/steals: reach and my body's shield; the palm loose)
              // OV75-1: the dice path rolls this run's tier odds (bumpStripChance); both paths wait bumpStripCooldown between rolls
              const bumpStrip = stealDiceOn() ? aiBumpStrips(foeVelLast.length() < 1.0, facing, roll, bumpStripChance)
                : foeVelLast.length() < 1.0 && facing >= HAND_UP_FACING_COS && aiStripLands(foe.root.position, me.root.position, ballWorld(), true).lands;
              if (bumpStrip) { stripBall(ctx, 'STRIPPED ON THE BUMP!'); return; }
            }
            // HOOPS-MOVE-KIT-B M6: he did not take it — a drive that MEETS a body still in front of it ARMS the spin
            if (possession === 'mine' && carrying && !shooting && !dunking && !finish && !gather && !spin && spinCooldown <= 0
              && meSlot.intent.actionHeld <= 0.02   // a committed squeeze is a shot, never a pivot
              && (c.attacker === 'me' || c.victim === 'me')
              && spinOffContact(meDribble.vel, me.root.position, me.root.rotation.y, foeStunSec > 0 || foeFloored ? null : foe.root.position)) {
              spinArmed = SPIN_ARM_SEC;
            }
          }
        }
      }

      // ══ THEIR POSSESSION — you defend ══
      if (possession === 'defense') {
        meStunSec = Math.max(0, meStunSec - dt);
        // I move freely on D (turbo still gates sprint) — unless a whiffed
        // reach took my feet. That's the price of a bad gamble.
        const intent = meSlot.intent;
        const moving = Math.hypot(intent.moveX, intent.moveY) > 0.1;
        const sprintOk = turbo.gate(dt, intent.sprint, moving);
        putHud(ctx, { turbo: Math.round(turbo.t01 * 100) }); ring?.set(turbo.t01);   // IMPROVE (2026-10-06) #11: on change
        answerSprint(ctx, intent.sprint, moving);
        // Stick-space is normalised in LocalInputSource — see PlayerSlot.
        const [mxRaw, myRaw] = camRel(ctx, intent.moveX, intent.moveY);
        // THE STANCE COSTS AND PAYS (DefensiveStance). The slide clips were already playing here and did
        // nothing to the body — a crouched defender covered ground exactly like an upright one. In a stance
        // you slide faster and go forward slower; upright it inverts, which is what makes a crossover work.
        const sitting = !!intent.intense;   // L2 HELD — 2K's intense D: sit down on him deliberately
        // the latch comes BEFORE the movement, because planting your feet has to actually take them away from you
        takingCharge = !!intent.takeCharge && meStunSec === 0 && !meFloored && myJumpAge === Infinity && defPhase !== 'over';
        const engagedStance = inStance({
          onDefense: true,
          distToMan: distXZ(me.root.position, foe.root.position),
          speed01: meSpeed01,   // last frame's push: the stance reads what the body is already doing
          disabled: meStunSec > 0 || meFloored,
          intense: sitting,
        });
        const scaled = stanceWish(new Vector3(mxRaw, 0, myRaw), me.root.rotation.y, engagedStance, sitting);
        const mx = scaled.x, my = scaled.z;
        meDribble.speedScale = ratedSpeedScale(rated.tuning, true) * evoC.slideK('me');   // (lane/hoops-powers: MIRROR SKIN)   // hoops-builder: Speed × the Defense rating's slide (1 at 50)
        meDribble.screenBack = null;   // lane/touch-2k: the screen read is the ball handler's; the defence keeps the facing rule
        const drib = meStunSec > 0 || takingCharge   // planted: a charge is taken standing still, or it is a block
          ? meDribble.update(dt, 0, 0, false)
          : meDribble.update(dt, mx, my, sprintOk);
        meSpeed01 = drib.speed01;
        driveBody('me', me.root, meDribble.vel, dt);
        // BIOMECH-HOOPS-WAVE1 G1: on defense the chest stays on the handler (the slide clips move the body sideways; facing
        // the travel read as a sideways-shuffling run, measured facing·travel 1.0 on every slide); the dribble layer is told
        // so a pull-back away from him stays a back-pedal with the chest on him
        const defYaw = facePlay(me.root, meDribble.vel, foe.root.position, DEFEND_FACE_RANGE, dt);
        meDribble.setFacing(defYaw);
        contact?.brace('me', intent.brace ?? false);
        meAnimTree.update({
          dtSec: dt,   // IMPROVE (2026-10-06) #9: the stride smoothing on this frame's dt (it assumed 60 fps)
          speedMps: Math.hypot(meDribble.vel.x, meDribble.vel.z),
          speed01: drib.speed01, crossover: false, nearestDefender: Infinity,
          hasBall: false, shooting: false, dunking: false, driving: false,
          defending: true, bracing: intent.brace ?? false, staggered: false, slideDir: slideDirFor(defYaw, meDribble.vel),
          retreat: retreatFor(me.root.position, meDribble.vel, foe.root.position), closeout: closeoutFor(me.root.position, meDribble.vel, foe.root.position, drib.speed01), intense: sitting,   // DEFENSE-LOOK
          defendRun: defendRunFor(defYaw, meDribble.vel, meAnimTree.state), approach: approachFor(me.root.position, meDribble.vel, foe.root.position, meAnimTree.state),   // H2c
          travelOffRad: travelOff(defYaw, meDribble.vel), airborne: myJumpAge !== Infinity,   // hoops-p05: the hip steer's travel; the stepping legs under a reach stand down in a block jump's flight (a defending tree never reads travelOffRad for its clip)
        });
        const dist = Vector3.Distance(me.root.position, foe.root.position);
        // D3: X HELD = the grounded hand-up (verticality) — a hold the tree never interrupts; re-held after a reach beat
        // …and the JUMP is the same read, one line down: the slot carries it now, so a pad, a phone, a network peer
        // and the agent bridge all reach the block through one wire (PlayerSlot.Intent.jump).
        if (intent.jump) contestJump(ctx);
        // TAKE THE CHARGE (Circle held). The charge was a one-way call: sprint through a SET defender on MY
        // possession and it was an offensive foul, but with the ball the other way the rival drove through a
        // standing player for free — there was no way to plant and nothing read it if you had. Holding it stops you
        // dead (that is the price: you are not sliding any more, and if he goes round you he is gone), and a
        // foul-speed body arriving inside a stride of a planted defender is their turnover.
        if (takingCharge) {
          chargeSetSec += dt;
          const closing = foeVelLast.length();
          if (!whistle.scored && chargeSetSec >= CHARGE_SET_SEC && distXZ(me.root.position, foe.root.position) <= CHARGE_RANGE && closing >= FOUL_CLOSING_SPEED) {
            SoundKit.play('whistle');
            swing('steal');
            ctx.setHud({ momentum });
            EffectsKit.burst(ctx.scene, me.root.position.add(new Vector3(0, 1.0, 0)), 'dust');
            ctx.feel?.impact?.(0.45);
            meAnimTree.beat('bball_contact_react', { fadeSec: 0.06 });
            foeAnimTree.beat('bball_contact_react', { fadeSec: 0.06 });
            const call = judge('charge', { offense: 'foe', fouled: 'me' });   // the ref, not the mode — see above
            bannerFlash(ctx, `${call.banner} — ${call.ball === 'me' ? 'YOUR BALL' : 'THEIR BALL'}!`, 1100);
            micWhistle({ moment: 'crowd.cheer', n: 2 });   // THE MIC: he took the charge — the stands are with him
            console.info(`[1V1-REF] ${call.id} at ${closing.toFixed(1)} m/s (set ${chargeSetSec.toFixed(2)}s) → ${call.ball}`);
            defPhase = 'over';
            handOver(800, call.ball === 'me' ? 'foe' : 'me', () => (call.ball === 'me' ? resetPositions() : startDefense(ctx, 'THEIR BALL — DEFEND!')));
          }
        } else chargeSetSec = 0;
        const wantHandUp = !!intent.contest && myJumpAge === Infinity && meStunSec === 0 && !meFloored && defPhase !== 'over';
        if (wantHandUp !== meHandUp) { meHandUp = wantHandUp; if (meHandUp) console.info('[1V1-DEF] hand up (me)'); else meAnimTree.releaseHold(); }
        if (meHandUp && !meAnimTree.busy) meAnimTree.hold('bball_hand_up', { fadeSec: 0.14 });

        if (defPhase === 'check' || defPhase === 'drive') {
          // the rival attacks — reading ME: contained → sidestep, open → drive, held → pull-up, a jump at nothing → blow-by
          const dec = attacker.decide(dt, foe.root.position, me.root.position, RIM_FLOOR, { defenderAirborne: myJumpAge !== Infinity && myJumpAge < 0.6 });
          if (defPhase === 'check' && dec.phase !== 'check') defPhase = 'drive';
          // HOOPS MOTION phase 3b: his wish, reached at the hero's accel / decel — the body, the tree and the carry read the velocity he has
          observeFoe(ctx, dt);
          const foeMoveO = foeMover.track(dt, dec.wish); const foeW = foeMoveO.vel;
          plantFoe(foeMoveO.planting, dt);
          const sp = foeW.length();
          foeSpeed01 = Math.min(1, sp / RIVAL_DRIVE_SPEED);
          if (dec.phase === 'gather' || dec.phase === 'stepback') { if (foeShotWin === 'none') foeShotWin = 'load'; }   // BIOMECH-HOOPS-WAVE1: the telegraph is the load
          driveBody('foe', foe.root, foeW, dt);
          foeVelLast.copyFrom(foeW);   // …on THEIR possession too: the charge and every set-vs-moving read below
                                           // were looking at a vector only ever written while I had the ball, so a
                                           // driver measured 0.0 m/s all the way to the rim (probe: driver peak 0.0).
          // a driver faces the rim through a sidestep (a crossover, not a run sideways); a blow-by runs its line
          face(foe.root, dec.backToRim ? Math.atan2(foe.root.position.x - RIM.x, foe.root.position.z - RIM.z) : dec.phase === 'blowby' && sp > 0.5 ? Math.atan2(dec.wish.x, dec.wish.z) : Math.atan2(RIM.x - foe.root.position.x, RIM.z - foe.root.position.z));   // hoops-p03: the post-up backs him down
          // the gather / step-back are mode-owned beats — the tree's loop choice must not race them (a 'protect'
          // stance played on the gather's first frame popped the hand 0.45 m)
          if (dec.action) rivalKitBeat(dec.action, dec.moveSide ?? null);   // hoops-p03: the kit's move (its clip) and the action's log line
          if (dec.phase !== 'gather' && dec.phase !== 'stepback' && dec.phase !== 'post') foeAnimTree.update({
            dtSec: dt,   // IMPROVE (2026-10-06) #9: the stride smoothing on this frame's dt (it assumed 60 fps)
            speedMps: sp,
            speed01: Math.min(1, sp / RIVAL_DRIVE_SPEED), crossover: false, nearestDefender: dist,
            hasBall: true, shooting: false, dunking: false, driving: dec.phase === 'blowby',
            defending: false, bracing: false, staggered: false,
            travelOffRad: travelOff(foe.root.rotation.y, foeW),
            ballHand: foeCarry?.hand === 'Left' ? 'left' : 'right',   // HOOPS MOTION phase 4b: his loops in his ball hand
          });
          if (dec.phase === 'stepback' && !stepbackShown) { stepbackShown = true; foeAnimTree.beat('bball_stepback_rival', { fadeSec: 0.08 }); }   // H2c (plan §4.21): his own 0.30 s step-back (it played the hesi)
          if (dec.crossover) {
            // the ball SWITCHES hands — the read. A same-hand shuffle (dec.step without a crossover) keeps the dribble loop.
            // HOOPS MOTION phase 4c: HIS crossover keeps the CAPTURE (06_13) it played through opponentMotion's swap until 4f routes him through
            // HandleMotion (plan §4.20). The v2 authored crossover is keyed on the hero's ball PATH, and his ball is held (4b review F4), so
            // its hands would reach for a ball that is not there; the capture no longer stands in for bball_crossover_* (it plays by its own
            // name), so he names it — the authored clip only on a rig that did not build the capture.
            const cap = `bball_mc_crossover_${dec.crossover === 'left' ? 'left' : 'right'}`;
            // H2a: HIS BALL CROSSES AGAIN (4f's §4.20, pulled forward). 4c held it until 4f, which never ran — the probe's ai_1v1_cross read
            // the ball cross 6/10 at finish-release and 0/10 on the rebased p4. Through the renderer now: no decision, no impulse, no chain
            // (his move is AttackerBrain's), the crossover's path on his carry, his capture's clip; a crossover to the hand the ball is
            // already in moves no ball (toSide's old rule).
            // HOOPS-CROSS-FIXUP-2 (owner 2026-10-20): "the hand the ball is in" is its DESTINATION — handAfterMove. Since TWO-HAND-CROSS-1
            // `hand` is the start hand until the catch, so a crossover decided mid-move, toward the hand the ball is already heading to,
            // read as a crossing and queued a second one behind it (the ball crossed back: a phantom double cross).
            const crosses = !!foeCarry && (foeCarry.handAfterMove === 'Left' ? 'left' : 'right') !== dec.crossover;
            requestMove(foeHost(), { move: 'crossover', hint: dec.crossover, decide: { kind: 'none' }, clip: foe.animator.clipNames.has(cap) ? cap : dec.crossover === 'left' ? 'bball_crossover_left' : 'bball_crossover_right', fadeSec: 0.12, speedRatio: 1, path: crosses ? undefined : false });
            // (4b review F4) HIS BALL STAYS IN HIS HAND UNTIL 4f routes him through HandleMotion (plan §4.20: a path timed inside his poke
            // window). 4b ran the hero's crossover path here (toSide → runMove): the ledger's L1 (his crossover's foot slide p90, the mean of
            // the attempts, ≤ 13.78 cm) read 15.61 | 15.04 against base 12.54 | 13.73; with his ball held it reads 13.0 | 13.05, and
            // attempts 2–6 replay base's own take for take — the path changed the plays sampled (pooled over every planted frame
            // 12.98 | 13.06 with it, 12.97 | 12.25 without, base 12.71 | 13.55: p4/4c/review/f4-rival.txt). assumption: "the old
            // behaviour" is no crossing path — phase 3's floor-point lerp is gone (it crossed his ball in 7/10 | 2/10 at base; now 0/10).
            // (The call was foeCarry?.toSide(dec.crossover).)
            SoundKit.play('whoosh', { pitch: 1.3, volume: 0.3 });
          }
          if (dec.phase === 'gather') {
            // THE TELEGRAPH: the ball comes back to the palm and the body loads for GATHER_SEC — the block cue
            if (!gatherShown) {
              gatherShown = true;
              foeCarry?.update(0, 0, false);
              // HOOPS MOTION phase 3: his finish and his jumper are right-handed clips — a crossover may have left the ball in his left
              // hand, so it is handed to the right as he gathers (a gather, palm to palm), never shot out of the wrong one
              if (!(ball.metadata as { felReleased?: boolean } | undefined)?.felReleased) gatherBallToHand(ball, foe.skeleton, hoopsHand(foe));
              // hoops-p04: a JUMPER's gather plays the shot itself, paced so its release key lands on the release (hoops/releaseTiming) — it
              // held the dunk's charge gather and started the jumpshot AT the release, so the ball left at the clip's first frame, arms down
              const plan = dec.shotPlan ?? (distXZ(foe.root.position, RIM_FLOOR) < 2.2 ? 'layup' : 'jumper');
              const pace = plan === 'jumper' ? (dec.look === 'floater' ? finishPace('floater', GATHER_SEC) : dec.look === 'fade' ? finishPace('fadeaway', GATHER_SEC) : jumperPace(foe.animator, GATHER_SEC)) : null;
              if (pace) { riseShown = true; foeAnimTree.beat(dec.look === 'floater' ? 'bball_floater' : dec.look === 'fade' ? 'bball_fadeaway' : 'jumpshot', { fadeSec: 0.08, holdEnd: true, speedRatio: pace.speedRatio, from01: pace.from01 }); }
              else if (distXZ(foe.root.position, RIM_FLOOR) < 2.2) foeAnimTree.beat('bball_layup_gather');
              else foeAnimTree.hold(SPORT_CLIP.dunkChargeGather, { fadeSec: 0.08 });
              SoundKit.play('whoosh', { pitch: 0.9, volume: 0.25 });
            }
          } else {
            foeCarry?.update(dt, Math.max(0.3, Math.min(1, sp / RIVAL_DRIVE_SPEED)), true);   // the live dribble (the check is an idle dribble)
          }

          // STEAL poke: a read, not a dice roll. The rival's crossover / weave EXPOSES the ball — poke while it crosses
          // over and it's yours; reach while they're protecting it (or gathering) and you're off your feet while they go by.
          if (intent.steal && reachCooldown === 0 && meStunSec === 0) {
            reachCooldown = REACH_COOLDOWN_SEC;
            meAnimTree.beat('bball_steal_reach', { fadeSec: 0.14 });
            // D2: inside the bump window the ball is loose in his hands — the poke connects whatever the crossover read says
            const exposure = bumpExposure(dec.exposure, bumpAge);
            // hoops-play: and my hand can get to his ball — the AI's own strip rule (hoops/steals myStripHandOk; knob hoops.myStripHandOn, 0 = the read alone)
            const handOk = myStripHandOk(me.root.position, foe.root.position, ballWorld(), bumpAge <= BUMP_STRIP_WINDOW_SEC);
            { const hr = aiStripLands(me.root.position, foe.root.position, ballWorld(), bumpAge <= BUMP_STRIP_WINDOW_SEC); console.info(`[1V1-DEF] my poke: phase ${dec.phase} exposure ${dec.exposure.toFixed(2)} bumpAge ${bumpAge === Infinity ? 'none' : bumpAge.toFixed(2)} dist ${dist.toFixed(2)} hand reach ${hr.reach.toFixed(2)} clear ${hr.clear.toFixed(2)} ball y ${hr.ballY.toFixed(2)} → ${hr.lands ? 'on the ball' : 'no hand'}${handOk ? '' : ' (refused)'}`); }   // hoops-play: the rig reads every poke
            if (dist < ratedStealRange(STEAL_RANGE, rated.tuning) * evoC.pokeK('me') && (dec.exposure >= STEAL_EXPOSURE_MIN || exposure >= STEAL_EXPOSURE_MIN) && dec.phase !== 'gather' && dec.phase !== 'check' && handOk) {
              const onBump = bumpAge <= 0.4 && dec.exposure < STEAL_EXPOSURE_MIN;
              SoundKit.play('impact', { pitch: 1.3, volume: 0.4 });
              swing('steal'); box.steals++;   // IMPROVE (2026-10-06) #4
              attacker.noteStolen();   // the rival learns: fewer crossovers in front of this defender
              ctx.setHud({ momentum });
              // the ball is knocked LOOSE toward me (no warp into a palm); the possession follows after it settles
              foeCarry?.update(0, 0, false);
              const from = ballWorld().clone(); releaseBall(ball);
              const toMe = me.root.position.subtract(foe.root.position); toMe.y = 0; toMe.normalize();
              launchLoose(from, toMe.scale(1.8).add(new Vector3(0, 1.0, 0)));
              defPhase = 'over';
              foeAnimTree.beat('bball_contact_react', { fadeSec: 0.08 });
              bannerFlash(ctx, onBump ? 'STRIPPED ON THE BUMP!' : 'PICKED THEIR POCKET!');
              micSteal();   // THE MIC
              console.info(`[1V1-DEF] strip by me ${onBump ? 'on the bump' : 'on the crossover'} exposure ${exposure.toFixed(2)} bumpAge ${bumpAge.toFixed(2)}`);
              later(750, () => resetPositions());
              return;
            }
            meStunSec = REACH_WHIFF_STUN_SEC;
            if (dist < 2.4) attacker.blowBy();
            SoundKit.play('whoosh', { pitch: 0.7, volume: 0.3 });
            // A REACH THROUGH THE BODY IS A FOUL — `reach_in` has been in the handbook the whole time with nothing
            // calling it. Only when you actually arrive on him at speed; a reach at thin air is a whiff, and keeps
            // the answer it always had.
            if (dist <= BODY_STANDOFF + 0.25 && meDribble.vel.length() >= REACH_FOUL_SPEED && !whistle.scored) {
              const call = judge('reach_in', { offense: 'foe', fouled: 'foe' });
              if (call.whistle) SoundKit.play('whistle');
              console.info(`[1V1-REF] ${call.id} at ${dist.toFixed(2)} m → ${call.ball}`);
              bannerFlash(ctx, `${call.banner} — ${call.ball === 'me' ? 'YOUR BALL' : 'THEIR BALL'}`, 900);
              micWhistle();   // THE MIC
              defPhase = 'over';
              handOver(700, call.ball === 'me' ? 'foe' : 'me', () => (call.ball === 'me' ? resetPositions() : startDefense(ctx, 'THEIR BALL — DEFEND!')));
              return;
            }
            bannerFlash(ctx, 'REACH — THEY GO BY', 700);
          }

          if (dec.shot === 'dunk') foeDunk(ctx); else if (dec.shot) releaseRival(ctx, dec.shot, dec.look ?? null);   // D1: the beaten lane is a DUNK — swat it   // hoops-p03: a floater / hook / fade looks like one
        } else if (defPhase === 'shot') {
          // the shot is up: the rival crashes the board when the ball is loose, else holds the follow-through / a stance
          const wish = new Vector3(0, 0, 0);
          if (loose) {
            const toBall = ball.position.subtract(foe.root.position); toBall.y = 0;
            if (toBall.length() > 0.7) wish.copyFrom(toBall.normalize().scale(3.0));
          }
          observeFoe(ctx, dt);
          // lane/hoops-online SIDE BY SIDE: P2 runs his own board — his stick through his slot, the same intentWish the chase uses (his
          // brain is stood down in a two-player game, so the AI's chase below never fires then; off Side by Side this line is inert)
          if (h2h()) { const w = foeMover.intentWish(foeSlot.intent); wish.set(w.x, 0, w.z); }
          // hoops-play (hoops/boardChase, knob hoops.rivalChaseBoardOn): a live board off his own miss — his brain's chase (3v3's rule, set in
          // liveBoard) runs him to the ball through his slot's intent, as on my possession; else the crash as before
          const chasing = !!board && loose && !!foeBrain?.chasing;
          if (chasing) { const w = foeMover.intentWish(foeSlot.intent); wish.set(w.x, 0, w.z); }   // (track toward it = his stepIntent; he faces where he runs)
          const foeCrashSt = foeMover.track(dt, wish); const foeCrash = foeCrashSt.vel;   // HOOPS MOTION phase 3b: the crash at the hero's accel / decel
          plantFoe(foeCrashSt.planting, dt);   // (3b review) the pin's window runs down here too — a pin from his defence was held through the crash
          driveBody('foe', foe.root, foeCrash, dt);
          foeSpeed01 = Math.min(1, foeCrash.length() / 3.6);
          if (wish.lengthSquared() > 0.05) face(foe.root, slewYaw(foe.root.rotation.y, Math.atan2(wish.x, wish.z), FACE_RATE, dt));
          foeAnimTree.update({
            dtSec: dt,   // IMPROVE (2026-10-06) #9: the stride smoothing on this frame's dt (it assumed 60 fps)
            speedMps: foeCrash.length(),   // (the stride match had no speed here: the crash ran at the fixed cadence)
            speed01: Math.min(1, foeCrash.length() / 3.6), crossover: false, nearestDefender: Infinity,
            hasBall: false, shooting: false, dunking: false, driving: false,
            defending: false, bracing: false, staggered: false,
            travelOffRad: travelOff(foe.root.rotation.y, foeCrash),
          });
        } else if (defPhase === 'over') unplantFoe();   // (3b review) the play is over: nothing runs his pin's window down here

        separate(dt);   // #273 T-C: the one capped separation (both paths; the release's instant push with the knob off)

        // Ship Pass 6: a two-point fit on a foe within arm's reach put the camera inside a body (sweep frame 2026-09-05);
        // frame a point 1.5 m past the rival toward the rim — never inside a body, and the check at the top is on screen
        // (a rim frame put the rival behind the camera at the check).
        // IMPROVE (2026-10-06) #15: two kept vectors (the director reads the point on the spot, as it reads the live root below)
        const past = RIM_FLOOR.subtractToRef(foe.root.position, _past); past.y = 0;
        const look = past.lengthSquared() > 1e-4 ? _look.copyFrom(past.normalize()).scaleInPlace(1.5).addInPlace(foe.root.position) : foe.root.position;
        // …but NOT while you are in the air on a dunk: the right stick is the TRICK stick then, and a flick that
        // threw a windmill must not also swing the camera 90° off the rim at the moment you want to watch it.
        if (!dunking) ctx.camDirector.look(lookX, lookY, dt);
        if (camSnapPending) { camSnapPending = false; ctx.camDirector.snapTo(me.root.position, look); }
        if (camFlipPending) { camFlipPending = false; ctx.camDirector.flip(me.root.position, look); }   // CAM-2
        ctx.camDirector.update(me.root.position, meDribble.vel, look);
      }

      // THE FLOOR ANSWERS A HARD STOP. Dust existed and ten modes called it — for knockdowns, tackles and
      // landings, never for STOPPING, which is the most violent thing a body does on a court on purpose.
      //
      // Two placement decisions:
      //   · DECELERATION, not a per-frame speed drop. The same cut has to puff at 30 fps and at 144, and a
      //     frame delta scales with the frame — see ScuffFx.
      //   · ONCE PER FRAME, not inside the possession branch. `meDribble` drives the body on offense AND on
      //     defense (two update() call sites), and a tick that only ran on offense would carry a stale
      //     prevSpeed across the turnover and puff for a stop that happened a possession ago. A defensive
      //     slide stopping dead is the squeak you most want anyway.
      {
        const grounded = myJumpAge === Infinity && !meFloored;
        const sc = tickScuff(scuff, Math.hypot(meDribble.vel.x, meDribble.vel.z), dt, grounded);
        scuff = sc.state;
        if (sc.strength > 0) {
          EffectsKit.burst(ctx.scene, me.root.position, 'dust', scuffPuffScale(sc.strength));   // IMPROVE (2026-10-06) #18: burst is pooled (EffectsKit) and copies the point itself
          if (!(cutSqueaksOn() && phase6AudioAllowed('onevone'))) {
            SoundKit.play('squeak', { volume: scuffVolume(sc.strength), pitch: 0.92 + sc.strength * 0.2 });
          }
        }
        if (cutSqueaksOn() && phase6AudioAllowed('onevone')) {
          const cut = tickCutSqueak(p6CutState, meDribble.vel.x, meDribble.vel.z, dt, grounded);
          p6CutState = cut.state;
          if (cut.strength > 0 && cut.kind !== 'none') {
            const g = SoundKit.phase6Graph();
            if (g) playCutSqueak(g.ctx, g.sfx, cut.strength, cut.kind, p6CutState.lastVariation);
          }
        }
      }

      // ── BIOMECH-HOOPS-WAVE1: this frame's hoops windows for the Posture Poses layer (read in after-animations) ──
      meLandSec = Math.max(0, meLandSec - dt); meCelebrateSec = Math.max(0, meCelebrateSec - dt);
      // HOOPS-10PHASE-2 phase 4: the explicit state, once per frame (not inside the possession branch, same
      // reasoning as the scuff tick above — a stale read across a turnover is exactly the kind of pop this exists
      // to prevent). `moving` reads meSpeed01 (already the body's own speed01 from CourtMovement/DribbleController).
      putHud(ctx, { playerState: myStateMachine.update({   // IMPROVE (2026-10-06) #11: updated every frame, published on change
        hasBall: possession === 'mine' && carrying, moving: meSpeed01 > 0.05, gathering: !!gather,
        shooting, dunking, passing: false /* 1v1 has no teammate to pass to */, landing: meLandSec > 0,
      }).state });
      if (meShotWin === 'release') { meShotSec += dt; if (meShotSec >= RELEASE_SEC) meShotWin = 'follow'; }
      if (foeShotWin === 'release') { foeShotSec += dt; if (foeShotSec >= RELEASE_SEC) foeShotWin = 'follow'; }
      if (foeShotWin !== 'none' && possession === 'defense' && defPhase === 'over' && !arc.active) foeShotWin = 'none';
      const foeDist = Vector3.Distance(me.root.position, foe.root.position);
      Object.assign(meBio, {
        role: possession === 'mine' ? 'offense' : 'defense', hasBall: possession === 'mine' && carrying, speed01: meSpeed01,
        nearestDefender: foeStunSec > 0 ? Infinity : foeDist, shot: meShotWin, flight: dunkFlight, landed: meLandSec > 0, celebrate: meCelebrateSec > 0,
        reaching: meAnimTree.held === 'bball_steal_reach' || meAnimTree.held === 'bball_block_reach' || meHandUp, staggered: meStunSec > 0 && !meFloored && possession === 'defense', floored: meFloored,
        posting, spinning: !!spin,   // HOOPS-MOVE-KIT-B: the seal turns the chest AWAY from the rim; the pivot owns it through the turn
        hesi: meDribble.hanging,     // H2b (plan §4.8): the hitch's posture through the hang
      } satisfies HoopsPostureInput);
      meRest.step({ bio: meBio, self: me.root.position, ball: ballWorld(), rim: RIM, defender: foeStunSec > 0 || foeFloored ? null : foe.root.position, carry: meCarry, dt });   // lane/h3-handler (#312 port)
      Object.assign(foeBio, {
        role: possession === 'mine' ? 'defense' : 'offense', hasBall: possession === 'defense' && defPhase !== 'shot' && defPhase !== 'over' && !loose, speed01: foeSpeed01,
        nearestDefender: possession === 'defense' ? foeDist : Infinity, shot: foeShotWin, flight: foeDunkFlight, landed: false, celebrate: false,
        reaching: foeAnimTree.held === 'bball_steal_reach' || foeAnimTree.held === 'bball_block_reach' || foeHandUp, staggered: foeStunSec > 0 && !foeFloored, floored: foeFloored,
      } satisfies HoopsPostureInput);
      tickHint(ctx);   // IMPROVE (2026-10-06) #1: one line for the state this frame left the player in
    },

    dispose() {
      steadyOff?.(); steadyOff = null;
      setModeSlideSteps(false); setModeDefenceFeet(false);   // the 1v1's own defence feet end with it (hoops.defFeet1v1On)
      if (keyBus) keyBus.keyRStick = false;
      perfDrop?.(); perfDrop = null;   // lane/perf-grade
      highDir?.setHighView(null); highDir = null;   // lane/hoops-cam
      // IMPROVE (2026-10-06) #13: the mode is over for everything it deferred — no queued beat, no flight, no banner clear runs into
      // the bodies disposed below (later() checks `ended` and the token; the queue is emptied besides)
      ended = true; possessionToken++; timers.length = 0; bannerUntil = 0; meFlightTick = null; foeFlightTick = null;
      ambient?.dispose(); ambient = null;   // IMPROVE (2026-10-06) #12: the gulls' planes, material and observers
      net?.dispose(); net = null;   // IMPROVE (2026-10-06) #8: NETPLAY says bye here, with the rest of teardown (load used to hang up)
      meFootPlant?.dispose(); foeFootPlant?.dispose(); foeFootPlant = null;
      mePosture?.dispose(); foePosture?.dispose(); mePosture = null; foePosture = null;   // BIOMECH-HOOPS-WAVE1
      meCarry?.dispose(); foeCarry?.dispose(); meCarry = null; foeCarry = null;
      contactPoses?.dispose(); contactPoses = null;   // lane/hoops-round2 HOP-04
      mePolish?.dispose(); foePolish?.dispose(); mePolish = foePolish = null;   // lane/anim-polish
      meReach?.dispose(); foeReach?.dispose(); meReach = null; foeReach = null;
      meLayers?.dispose(); foeLayers?.dispose(); meLayers = null; foeLayers = null;   // HOOPS MOTION phase 3c
      contact?.dispose(); contact = null;
      shotTrail?.dispose(); shotTrail = null;
      ring?.dispose(); ring = null;
      me?.dispose(); foe?.dispose(); ball?.dispose();
      meSlot?.dispose(); foeSlot?.dispose();
      sbs?.dispose(); sbs = null; sbsAttacker = null;   // lane/hoops-online: the bus back to one player
      SoundKit.stopAmbient();
      hoopsFx?.dispose(); hoopsFx = null;
      handleFx?.dispose(); handleFx = null;   // hoops-defense-fx
      hoopJuice?.dispose(); hoopJuice = null;        // A+ P0: restores any hoop material the punch swapped
      movingNet?.dispose(); movingNet = null;   // lane/hoops-anim
      rimNetFeel?.dispose(); rimNetFeel = null;
      meFootClamper.dispose();
      ballReleaseBlender.dispose();
      meHandSmooth?.dispose(); meHandSmooth = null; foeHandSmooth?.dispose(); foeHandSmooth = null;
      meContactReact?.dispose(); meContactReact = null; foeContactReact?.dispose(); foeContactReact = null;
      popGuard?.dispose(); popGuard = null;   // lane/hoops-anim
      meter3d?.dispose(); meter3d = null;
      ftLine?.dispose(); ftLine = null;   // hoops-shot-content
      mic?.dispose(); mic = null;   // THE MIC stops with the mode
      onevoneVenue?.dispose(); onevoneVenue = null;  // M74
    },
  };

  /**
   * LEAVE THE FLOOR TO CONTEST. Returns true if the jump actually happened.
   *
   * One body, two callers, and that is the whole point. It was inline in `onInput` reading the raw button stream,
   * which meant the block was the ONE defensive verb that did not travel the slot — the slide, the stance, the
   * box-out, the hand-up and the poke all read `meSlot.intent`. Invisible on a pad, because the pad feeds both
   * paths; fatal to anything else, because this mode builds its slot as `agentCtl ?? localSource` and therefore
   * bypasses local input entirely under the agent bridge. Measured before this existed: five defensive
   * possessions, five buckets conceded, zero stops.
   *
   * Calling it twice in a frame is harmless — the `myJumpAge === Infinity` gate is the latch.
   */
  function contestJump(ctx: ModeContext): boolean {
    if (possession !== 'defense' || myJumpAge !== Infinity || meStunSec > 0 || defPhase === 'over') return false;
    myJumpAge = 0;
    meAnimTree.beat('bball_block_reach');
    latStart('block', 'block');   // CO-3
    if (contact?.isReady) contact.hop('me', JUMP_VY);
    SoundKit.play('whoosh', { pitch: 1.2, volume: 0.35 });
    // BIOMECH-HOOPS-WAVE1 G4: a jump outside the gather is a wasted one — say so (the whiffed reach already does)
    if (attacker.phase !== 'gather') {
      const now = performance.now();
      if (now - earlyJumpBannerAt > 1800) { earlyJumpBannerAt = now; bannerFlash(ctx, 'JUMPED EARLY — WAIT FOR THE GATHER', 600); }
    }
    return true;
  }

  /** lane/hoops-shot-core: ELITE's shot clock ran out on my ball — the Ref's call, and their check (the out-of-bounds path's shape). */
  function shotClockViolation(ctx: ModeContext): void {
    const call = judge('shot_clock', { offense: 'me' });
    if (call.whistle) SoundKit.play('whistle');
    meCarry?.update(0, 0, false);
    console.info(`[1V1-REF] ${call.id} → ${call.ball}`);
    micWhistle();
    startDefense(ctx, `${call.banner} — DEFEND!`);
  }

  /** THEIR possession: the check. The rival checks up beyond the arc, I set inside him, the drive starts after
   *  CHECK_HOLD_SEC. No timer decides the release — the AttackerBrain reads my body. */
  function startDefense(ctx: ModeContext, banner: string): void {
    if (hoopsFx?.deadBall(() => startDefense(ctx, banner))) return;   // vis-hoops-court: a replay of the possession's best moment first
    possessionToken++;
    // lane/online-play: online, THEIR ball is the other human's possession — their page runs it (the AI attacks only when nobody is there)
    if (net?.play.handOff({ mine: myScore, theirs: foeScore }, banner)) { possession = 'defense'; carrying = false; shooting = false; dunking = false; return; }
    if (possession === 'mine' && camFlipOn()) { camSnapPending = false; camFlipPending = true; }   // CAM-2: offense -> defense — the camera orbits round to behind you, looking at the new ball handler
    possession = 'defense'; carrying = false; shooting = false; dunking = false; currentShot = null;
    defPhase = 'check'; kitTheAttacker(); attacker.reset(); nerveTheAttacker(); gatherShown = false; riseShown = false; stepbackShown = false; goaltendCalled = false; paintSec = 0;
    threat = { ...THREAT_IDLE }; stickHeld = 0; stickPeak = 0; burstArmed = false; jabEligible = false; spinGather = 0; posterVictim = null; victimSlide = null; foeReact = null; strongHand = STRONG_HAND_IDLE; tapRelease = null; hopRelease = null; foeStealReach.reset();   // #273: a showing reach ends with the possession
    meMotion.reset(); foeMotion.reset(); foeMover.stop(); foeFootPlant?.release(); meLayers?.reset(); foeLayers?.reset();   // a check-up moves bodies metres in a frame; that is not acceleration (nor a drag, nor a lean)
    foeBrain?.chaseBall(null);   // hoops-play: a new possession ends any board chase
    myJumpAge = Infinity; meStunSec = 0; reachCooldown = 0; defContest = 0;
    arc.active = false;
    meShotWin = 'none'; foeShotWin = 'none'; dunkFlight = null; dunkFlush = null; meLandSec = 0; meCelebrateSec = 0;   // BIOMECH-HOOPS-WAVE1
    if (gather || finish || spin || posting) meAnimTree.release();   // HOOPS-MOVE-KIT-A/B: a held gather / finish / seal / pivot is lifted with the possession
    meFootClamper.reset(); ballReleaseBlender.reset(); gather = null; finish = null; spin = null; posting = false; spinCooldown = 0; spinArmed = 0; stickGestures = []; bufferedGesture = null; rStick.reset(); stickShot = null; shimmyLeft = 0; if (pausedDribble) { pausedDribble = false; meDribble.pause(false); } pumpWindow = 0; endDeadDribble(); banked = null; driveContest = null; finishFoul = false; contact?.setAirborne('me', false);
    clearDefense();
    place('foe', foe.root, CHECK_FOE, Math.PI);
    place('me', me.root, CHECK_ME, 0);
    if (!contact?.isReady) me.root.position.y = 0;
    meDribble.setFacing(0);                  // set facing the rival
    foeStunSec = 0;
    if (foeFloored) { foeFloored = false; foeAnimTree.beat('karate_get_up'); }
    else foeAnimTree.releaseHold();
    meAnimTree.releaseHold();
    giveBall('foe');
    bannerFlash(ctx, banner, 1000);
    putHud(ctx, { shotType: '', shotMeterT: 0 });   // IMPROVE (2026-10-06) #1 #11: the hint follows the state (tickHint)
    // THE MIC: check ball (half a second of check dribble before the drive) — the MC calls it, or now and then the rival
    // checks it himself; never both, the drive comes too soon for two lines. Most checks follow a call (the whistle, the steal,
    // his make — an out-of-bounds or a loose-ball foul calls startDefense in the whistle's own frame), so: the MC's check only
    // into a free booth (priority 0 — an equal-priority call queued it up to 1.4 s, into his drive), the rival's only once the
    // booth has been quiet a beat (his channel is not the booth's: he talked straight over the MC), and not every possession
    if (performance.now() - micSaidAt > 2500 && Math.random() < 0.35) micSay({ who: 'foe', moment: 'player.check' }, 12);
    else micSay({ moment: 'game.check', priority: 0 }, 12);
  }

  /** The rival's release: block check, contest (+ a hand up), the make roll, the arc. */
  /** hoops-p03: the kit's move on his body — the handle renderer (no decision, no impulse: the kit moves him), the post-up's hold — and one
   *  log line per action (the rig's variety read). */
  function rivalKitBeat(action: string, side: 'left' | 'right' | null): void {
    console.info(`[1V1-AI] rival action ${action}${side ? ` ${side}` : ''}`);
    if (action === 'post_up') { foeAnimTree.hold('bball_post_up', { fadeSec: 0.12 }); return; }
    const mv = (KIT_RENDER as Readonly<Record<string, string | null>>)[action as KitMove] ?? null;
    if (!mv || mv === 'crossover') return;   // the crossover keeps its own render (dec.crossover, above)
    requestMove(foeHost(), { move: mv as 'hesi', hint: side ?? undefined, decide: { kind: 'none' }, clip: mv === 'spin' ? 'bball_spin' : undefined, fadeSec: 0.12, speedRatio: 1, path: mv === 'behind_back' ? undefined : false });
  }
  function releaseRival(ctx: ModeContext, style: 'layup' | 'jumper', look: RivalShotLook = null): void {
    defPhase = 'shot'; gatherShown = false;
    foeShotWin = 'release'; foeShotSec = 0;   // BIOMECH-HOOPS-WAVE1: release → follow-through until the arc resolves
    foeCarry?.update(0, 0, false);
    releaseBall(ball);
    // a jumper rises out of the gather hold; a layup leaves the hand at the top of the layup gather beat, which plays out
    // (a jumpshot cut in over it popped the hand 0.37 m)
    if (style === 'jumper' && riseShown) { riseShown = false; foeAnimTree.beat('bball_follow_through', { fadeSec: 0.2 }); }   // hoops-p04: the rise played from the gather; this is the release
    else if (style === 'jumper') foeAnimTree.beat(look === 'floater' ? 'bball_floater' : look === 'fade' ? 'bball_fadeaway' : 'jumpshot', { fadeSec: 0.1, onSettle: () => { if (defPhase === 'shot') foeAnimTree.beat('bball_follow_through', { fadeSec: 0.2 }); } });   // BIOMECH-HOOPS-WAVE1 G5: the rival holds his follow-through too   // hoops-p03: the floater / the fade
    else if (look === 'hook') foeAnimTree.beat('bball_hook', { fadeSec: 0.1 });   // hoops-p03: the post's hook (a layup's odds)
    // BLOCK check — a timed jump in range erases it. A jumper needs the blocker INSIDE the step-back (1.2 m — from further
    // out a hand up is a contest, below); a layup at the rim can be chased down from BLOCK_RANGE.
    const blockRange = style === 'jumper' ? 1.2 : BLOCK_RANGE;
    // distXZ, not Vector3.Distance: a blocker is in the AIR by definition here, and counting his height as distance
    // from the shooter is what made a well-timed jumper block fail (see checkBlock).
    // hoops-p02: MY HAND MEETS HIS BALL (hoops/blocks) — the ball's own arc over its first frames against my reach on my jump; the old
    // window ("jumped ≤ 0.4 s ago, within range") stays behind hoops.blockDiceOn
    const myRead = blockDiceOn() ? null : meetsRelease(meBlocker(), releaseFrom(ballWorld(), 0, style), RIM, style);   // from where it leaves his hand (blocks.releaseFrom)
    if (myRead) console.info(`[1V1-DEF] my block read on his ${style}: ${myRead.hit ? 'HIT' : 'miss'} gap ${myRead.gap.toFixed(2)} at ${myRead.t.toFixed(2)} s ball y ${myRead.at.y.toFixed(2)} reach ${myRead.reachTop.toFixed(2)} dist ${distXZ(me.root.position, foe.root.position).toFixed(2)} jumpAge ${myJumpAge === Infinity ? 'none' : myJumpAge.toFixed(2)}`);
    if (myRead ? myRead.hit : checkBlock(me.root.position, foe.root.position, myJumpAge) && distXZ(me.root.position, foe.root.position) <= blockRange) {
      SoundKit.play('impact', { pitch: 0.7, volume: 0.6 });
      SoundKit.play('crowdCheer', { volume: 0.6 });
      ctx.feel?.impact?.(0.5);
      EffectsKit.burst(ctx.scene, ball.position.clone(), 'sparks');
      swing('block'); box.blocks++;   // IMPROVE (2026-10-06) #4
      launchLoose(ball.getAbsolutePosition(), myRead ? v3(deflect(meBlocker(), myRead.at, myRead.t)) : new Vector3((Math.random() - 0.5) * 4, 2, 3));   // hoops-p02: where my hand hit it
      ctx.setHud({ momentum });
      bannerFlash(ctx, 'REJECTED!', 900);
      micSay({ moment: 'game.block', priority: 2, side: 0.4, crowd: { moment: 'crowd.ooh', n: 2 } });   // THE MIC
      defPhase = 'over';
      later(1000, () => resetPositions());
      return;
    }
    // no block — my contest (distance + a hand up) and their range set the make%
    // D3: a grounded hand-up inside range facing him counts (verticality) on top of the distance and a contest jump
    // HOOPS-TO-75 WA-14: planar distance + a gather-window jump — 3D distance was capping contest ~0.30 in the air
    const distDef = distXZ(foe.root.position, me.root.position);
    // hoops-p02: ONE CONTEST MODEL (hoops/contest) — the same read my jumper gets; the old sum behind hoops.oneContestOn
    // PASS-1: both reads now live in hoops/shotReport ('oneRivalRelease'), moved verbatim — the same numbers
    const rep = shotReport({ site: 'oneRivalRelease', body: { dist: distDef, facingCos: facingCos(me.root.rotation.y, me.root.position, foe.root.position), handUp: meHandUp, jumpAge: myJumpAge, closeMps: closingSpeed(me.root.position, meVelEst, foe.root.position), sideK: style === 'jumper' && look !== 'floater' ? contestSideK(frontCosOf(foe.root.position, RIM_FLOOR, me.root.position)) : undefined },   // lane/game-shots: his jump shot's sideK (1 with hoops.shotOddsOn 0)
      ground: { dist: distXZ(me.root.position, foe.root.position), facingCos: facingCos(me.root.rotation.y, me.root.position, foe.root.position), handUp: meHandUp }, gather: attacker.phase === 'gather' });
    const one = rep.parts;
    const handShown = rep.handShown;
    const evoR = evoRival(style, rep.contest);   // lane/hoops-powers: his evolution, my guard
    const contest = evoR.contest;
    defContest = contest;
    const range = distXZ(foe.root.position, RIM_FLOOR);
    // THE RIVAL FEELS THE SCORE NOW. His make chance came straight off range and contest, so he shot the
    // same at 0-0 as down 2-10 with the game gone.
    //
    // THE INVARIANT HAS TO HOLD IN THE GAME, NOT JUST IN THE MODULE. Applying nerve's `edge` upward here
    // would have made a trailing rival shoot BETTER for free, which is the exact trap Nerve exists to
    // refuse. So the two halves are split where they honestly belong: `aggression` drives
    // AttackerBrain.patience (a rival who is behind FORCES the look -- he pulls up out of a contain
    // sooner), and `mistake` DIVIDES the make chance, because a forced shot is a worse shot. Down big and
    // late he shoots more often and makes fewer, which is what chasing a game looks like.
    const nrv = nerve(rivalStanding());
    shotMiss = {
      quality01: Math.max(0.15, 0.85 - contest * 0.5 - Math.max(0, range - 6) * 0.05),
      short: contest * 0.8 + Math.max(0, range - 7) * 0.12,
      lateral: (Math.random() - 0.5) * 0.9,
    };
    // Phase 8: the rival banks from the wing — inside the square's band, a third of his jumpers go off the glass, with the bank's edge
    const rivalBank = style !== 'layup' && inBankBand(foe.root.position, RIM_FLOOR, BOARD_NORMAL) && roll() < 0.34 ? bankPoint(foe.root.position, RIM, BOARD_NORMAL) : null;
    if (rivalBank) console.info('[1V1-RIM] rival calls glass');
    // hoops-p09 ONE RULEBOOK: he releases on MY meter with his tier's hand (core/SharedShot aiRelease) — the same grade, the same rule
    // (skill: inside the green; or the same rate table under hoops.skillShotOn 0); his own table behind hoops.aiSharedShotOn 0
    const rStyle: ShotStyle = style === 'layup' ? (look === 'hook' ? 'hook' : 'layup') : look === 'floater' ? 'floater' : look === 'fade' ? 'fadeaway' : 'jumper';
    const rRel = aiSharedShotOn() ? aiRelease({ who: runTier(), style: rStyle, contest, distM: range, mistake: nrv.mistake * evoR.mistakeK, banked: !!rivalBank, odds: '1v1' }, roll) : null;
    if (rRel) { const ms = missShapeFor(rRel.quality, contest); shotMiss.quality01 = ms.quality01; shotMiss.short = ms.short; console.info(`[1V1-RIM] rival release ${rStyle} ${rRel.quality} ${(rRel.offsetSec * 1000).toFixed(0)} ms off, green ±${(rRel.halfSec * 1000).toFixed(0)} ms (${runTier()} hand)`); }
    const rivalVerdict = rRel && skillShotOn() ? rimFromRelease(RIM, flatFrom(foe.root.position), rRel.verdict.made, rRel.verdict.closeness, shotMiss.quality01, { short: shotMiss.short, lateral: shotMiss.lateral })
      : rRel ? rimVerdictFor(foe.root.position, rRel.ratePct, shotMiss.quality01, shotMiss.short, shotMiss.lateral)   // dice-off: hoops.skillShotOn 0
      : rimVerdictFor(foe.root.position, Math.min(0.98, rivalShotPct(range, contest, style) / Math.max(0.5, nrv.mistake * evoR.mistakeK) + (rivalBank ? BANK_PCT_BONUS : 0)), shotMiss.quality01, shotMiss.short, shotMiss.lateral);   // dice-off: hoops.aiSharedShotOn 0
    const made = rivalVerdict.made;
    if (!made) evoC.play('me', 'stop');   // lane/hoops-powers: my stop
    arcPoints = style === 'layup' ? 2 : isThree(foe.root.position, RIM) ? 3 : 2;
    console.info(`[1V1-RIM] rival shot ${made ? 'IN' : 'out'} (${arcPoints})`);   // hoops-p09: the rival's verdict on one line (the probes count it)
    // The RIVAL's miss has to be readable too. Measured with a probe: every rim contact in a 150 s run
    // came back "front — SHORT", because only the hero's release recorded a profile and the AI fell
    // through to the default short bias — so the iron answered identically every single time, which is
    // the exact failure the rim work existed to fix. His miss now comes off the contest and the range:
    // a hand in his face or a shot past his limit is short off the front, an open look sprays.
    activeRimPlayKind = rivalVerdict.play.kind;
    ballReleaseBlender.begin(style === 'layup' ? 'layup' : 'jumper', ball.getAbsolutePosition(), 0.6, 0.55, 0.25); ballReleaseBlender.follow(ctx.scene, ball, [foe]);
    arc.start(ball.getAbsolutePosition(), RIM, made, style, alteredApex(contest), rivalBank, rivalVerdict.play);   // a strong contest ALTERS the release; RIM PLAY
    console.info(`[1V1-DEF] rival release ${style} contest ${contest.toFixed(2)} handUp ${handShown} pct ${rivalShotPct(range, contest, style).toFixed(2)}${one ? ` parts d ${one.dist.toFixed(2)} h ${one.hand.toFixed(2)} j ${one.jump.toFixed(2)} c ${one.closeout.toFixed(2)} old ${rep.oldContest.toFixed(2)}` : ''}`);
    // the read at the release, before the arc lands — same as the hero's GREEN / CONTESTED tags
    // HOOPS-DEPTH S5: the rival's release is read on the same five tiers as mine, with the number my contest charged him
    { const t = contestTier(contest); bannerFlash(ctx, t.tier === 'wideOpen' ? 'WIDE OPEN…' : t.tier === 'open' ? 'OPEN LOOK' : `${t.label} ${t.pct}%${handShown ? ' — HAND UP!' : ''}`, 500); }
  }

  function startDunk(ctx: ModeContext, kind: 'dunk' | 'poster' | 'standing', force?: HoopsDunk): void {   // STICK HANDLE: pausin' forces its 360
    if (whistle.dead) return;   // lane/rig-bar-whistle
    dunking = true; shooting = false; contactLatch = false; finishFoul = false;   // A+ P0: a fresh attempt gets one punch
    if (plantWeightOn() && phase6AudioAllowed('onevone')) {
      const g = SoundKit.phase6Graph();
      if (g) p6PlantSynth.play(g.ctx, g.sfx, { surface: resolveCourtSurface(p6Location), grade: kind === 'poster' ? 'perfect' : 'good', speed01: Math.max(0.6, meSpeed01), kind: 'takeoff', actorId: '1v1-me' });
    }
    box.fga++;   // IMPROVE (2026-10-06) #4
    meShotWin = 'none'; dunkFlush = null; let resolved = false, released = false; dunkFlight = { k: 0, made: null };
    let trickThrown = false;                       // one trick per flight: the stick is a commitment, not a masher
    let familyPicked = !!force, trickArmed = true;   // H2e: the family by the stick at the takeoff; the trick stick waits for the stick to come home after it
    turbo.t01 = Math.max(0, turbo.t01 - 0.3);           // dunks spend fuel
    const from = me.root.position.clone();
    const landing = new Vector3(RIM.x, 0, RIM.z + DRIVE_DUNK.landAheadZ);
    // HOOPS-MOVE-KIT-A M2: the contest is a BODY in the flight's path — where the bump lands, how square he is, whether he is
    // set; the make chance follows the body (a set wall on a poster: 0.62; a late, moving one: nearer the open 0.78)
    const defenderPos = foeStunSec > 0 || dummyFoe ? null : foe.root.position;
    const c = contestDrive(from, landing, defenderPos, defenderPos ? foeVelLast : null, kind === 'standing' ? 'dunk' : kind);
    if (c.bumpK !== null) c.bumpK = driveDunkKFor(c.bumpK, from, RIM, landing, DRIVE_DUNK.resolveK);   // DUNK-FANATIC: the bump on the flight's clock (the eased approach reaches his spot early)
    driveContest = c;
    // H2e: on a breakaway with the game going my way the trick stick throws the dunk contest's four (core/GameDunks)
    const contestTricks = contestTricksOn({ contested: c.contested, nearestDefenderM: defenderPos ? distXZ(from, defenderPos) : Infinity, momentum01: mbus.score01 });
    // SHOWTIME (owner, 2026-09-17): R2 in, the right stick held BACK on an open lane — or any contact dunk — and the
    // dunk contest's vocabulary comes to the game: a long flight with a slow hang, a side camera, and a flush you TIME.
    const showtime = showtimeAsked(kind, lookY);
    const flightTotal = showtime ? SHOWTIME_FLIGHT_MS : DRIVE_DUNK.flightMs;
    let showtimeK: number | null = null; showtimePress = false;
    // OFF THE BACKBOARD. The off-glass throw existed only in the dunk contest (DunkLob.glassLobVelocity) even
    // though 1v1 already has the square's geometry — BOARD_NORMAL, bankPoint, inBankBand and the glass button
    // that routes a bank SHOT. So the one thing missing was routing a DUNK through it. Hold the glass button
    // into the takeoff from the bank band and the ball is thrown off the square and caught at the iron: a
    // self-pass, which is what an off-the-backboard dunk actually is.
    const glassDunk = !!meSlot.intent.glass && inBankBand(me.root.position, RIM_FLOOR, BOARD_NORMAL)
      ? bankPoint(me.root.position, RIM, BOARD_NORMAL)
      : null;
    if (glassDunk) { releaseBall(ball); bannerFlash(ctx, 'OFF THE GLASS!', 700); console.info('[1V1-GLASS] off-the-backboard dunk armed'); }
    console.info(`[1V1-CONTACT] drive contest ${kind} contested ${c.contested} t ${c.t.toFixed(2)} lateral ${c.lateral.toFixed(2)} set ${c.set} pct ${c.pct.toFixed(2)}`);
    const dunkV = dunkVerdict(RIM, from, c.pct, c.contested ? 1 : 0); let made = dunkV.made;   // lane/hoops-shot-core: the RING decides the dunk (RimForAll), the rate kept — was `Math.random() < pct`
    let swatted = false;
    // DUNK-FANATIC (2026-09-17): the rim hang (a poster / a timed flush holds the body on the iron) and the RIM PROTECTOR —
    // the AI never left the floor against a dunk (a hand up, a roll at the bump); now a defender inside range jumps to MEET
    // me, timed into the flight, and at the meeting he either swats it or gets dunked on (the poster ride)
    let showtimeJudge: ShowtimeJudge | null = null, hangLeft = 0, hangOn = false;
    const protectorK0 = defenderPos && foeBlockJumpAge === Infinity && !h2h() ? rimProtectorJump({ dist: Math.min(distXZ(foe.root.position, RIM_FLOOR), c.contested ? c.lateral + 0.3 : Infinity), set: c.contested ? c.set : Math.hypot(foeVelLast.x, foeVelLast.z) < 1.0, stunned: foeStunSec > 0 || foeFloored, kind: kind === 'poster' ? 'poster' : 'dunk', roll }) : null;
    // hoops-p02: in the hand read his jump is TIMED (the middle of the old random window, his average), not a second roll — whether he
    // jumps at all is still his read; the swat is his hand on the ball
    const protectorK = protectorK0 === null || blockDiceOn() ? protectorK0 : (RIM_PROTECT.jumpKFrom + RIM_PROTECT.jumpKTo) / 2;
    let protectorUp = false, protectorMet = false;
    if (protectorK !== null) console.info(`[1V1-DEF] rim protector armed at k ${protectorK.toFixed(2)}`);
    // D1: the AI reads the takeoff — a hand up (or a live contest jump) in the lane can SWAT the dunk at the bump
    if (c.contested && defenderPos && !foeHandUp && foeBlockJumpAge === Infinity && !h2h() && aiHandsUp(distXZ(me.root.position, foe.root.position), facingCos(foe.root.rotation.y, foe.root.position, me.root.position), roll)) {
      foeHandUp = true; foeHandUpLeft = 1.2; foeAnimTree.hold('bball_hand_up', { fadeSec: 0.14 }); console.info('[1V1-DEF] ai hand up on the takeoff');
    }
    SoundKit.play('whoosh', { pitch: 0.85 });
    // BIOMECH-HOOPS-WAVE1 G6: the live dribble is PARKED first — the ball comes back to the palm and rides the hand through
    // the flight (it used to stay at the last bounce point on the floor while the body flew, measured ballY 0.85 through the
    // whole flight); the launch's last frame is HELD to feet-down (the 0.35 s clip ran out mid-air into the run loop)
    meCarry?.update(0, 0, false);
    const toDunkHand = dunkHandPass(ball, me.skeleton);   // DUNK MOTION phase 11: into the dunking hand over the take-off
    // WHICH DUNK THIS DRIVE EARNED (owner, 2026-09-16). Every dunk in this mode played `dunk_launch` — the same two
    // clips off a jog down the middle and off a full-speed baseline drive through a set body — while the whole
    // authored dunk vocabulary was ALREADY on the rig: ClipScope gives `onevone` the suites ['hoops', 'dunk'], so
    // the windmill, the tomahawk, the cradle, the double clutch, the 360 and the eastbay were registered and never
    // asked for. HoopsDunks reads what the drive already knows and picks; nothing here is newly authored.
    const toRimNow2 = RIM_FLOOR.subtract(from); toRimNow2.y = 0;
    const driveDir = meDribble.vel.clone(); driveDir.y = 0;
    const speedNow = driveDir.length();
    // how much of the approach is ACROSS the ring's face rather than at it — the angle the wind-up dunks want
    const lateral01 = speedNow > 0.1 && toRimNow2.lengthSquared() > 1e-4
      ? Math.min(1, Math.abs(driveDir.x * toRimNow2.normalize().z - driveDir.z * toRimNow2.x) / speedNow)
      : 0;
    let picked: HoopsDunk = force ?? (showtime ? pickShowtime({ roll, contact: kind === 'poster', momentum01: mbus.score01 }) : pickHoopsDunk({
      speed: speedNow,
      lateral01,
      contest01: c.contested ? Math.min(1, Math.max(0, 1 - Math.abs(c.lateral))) : 0,
      // A POSTER IS A SET BODY IN THE WAY, NOT MERELY A BODY NEARBY. checkDriveDunk says 'poster' for any defender
      // inside 1.5 m — and in a one-on-one the defender is ALWAYS near the rim when you drive it, so every drive
      // came back a poster, the picker's first branch won every time, and the vocabulary collapsed back to one
      // dunk: ten angled drives at 6.4 m/s with lateral 0.50 (a windmill by every other measure) all came out
      // TOMAHAWK. contestDrive already draws the distinction the animation needs — a body that is CONTESTED and
      // SET is one you go over; a late-sliding one is a shoulder you went through, and that is a windmill with
      // somebody in the frame.
      poster: kind === 'poster' && c.contested && c.set,
      momentum01: mbus.score01,
      roll,
      standing: kind === 'standing',
    }));
    // lane/game-shots: DUNKS BY RUN-UP — a clean straight dunk off a short gather is the two-hand flush, off a long run the one-foot
    // tomahawk (hoops.shotSelectOn 0 = the picker's own answer)
    if (!force && !showtime && kind === 'dunk' && shotSelectOn() && (picked === DUNK_POWER || picked === DUNK_TOMAHAWK)) {
      const fam = runUpFamily(meRunUp.metres, lateral01);
      const byRun = fam === 'two' ? DUNK_TWO_HAND : fam === 'long' ? DUNK_TOMAHAWK : picked;
      if (byRun !== picked) { console.info(`[1V1-SHOT] pick dunk ${byRun.label} (run-up ${meRunUp.metres.toFixed(1)} m, was ${picked.label})`); picked = byRun; }
    }
    dunkLabel = picked.label;
    // THE MIC: the name the call will carry (a trick landed in the air renames it), and the call decoded now so it lands on
    // feet-down; SHOWTIME's flush is timed, so the booth holds its breath through that flight (the stands still react)
    let micName = picked.label;
    mic?.expect({ moment: kind === 'poster' ? 'game.poster' : 'game.dunk', stinger: dunkStingers(picked.label) });
    if (showtime) mic?.hold(flightTotal / 1000 + 0.2);
    if (showtime) {   // the side camera: low, off the drive's flank, aimed at the iron
      const dir = RIM_FLOOR.subtract(from); dir.y = 0; if (dir.lengthSquared() < 1e-4) dir.set(0, 0, -1); dir.normalize();
      const right = new Vector3(dir.z, 0, -dir.x);
      ctx.camDirector.setFixed(RIM_FLOOR.add(right.scale(3.6)).add(dir.scale(-1.4)).add(new Vector3(0, 1.5, 0)), 1.7, true);
      showtimeCam = true;
      bannerFlash(ctx, kind === 'poster' ? 'SHOWTIME — OVER THE TOP · SQUARE AT THE RIM' : 'SHOWTIME — SQUARE AT THE RIM', 900);
      console.info(`[1V1-SHOWTIME] ${picked.label} (${picked.clip}) ${kind === 'poster' ? 'over a body' : 'open'} — time the flush`);
    }
    // THE STANDING DUNK GATHERS FIRST (DEFENSE-LOOK, 2026-09-17): a two-foot squat under the rim, then the flight.
    let gatherLeft = kind === 'standing' ? STANDING_GATHER_MS : 0;
    if (gatherLeft > 0) meAnimTree.beat('dunk_charge_gather', { fadeSec: 0.06 });
    else meAnimTree.beat(picked.clip, { holdEnd: true, speedRatio: dunkSpeedRatio(picked, flightTotal / 1000) });
    ctx.setHud({ shotType: picked.label });
    // THE METER ON A DUNK (owner, 2026-09-18: "make it trigger on layups and dunks"): the bar rides the flight clock —
    // showtime's green is the timed flush, a plain drive's green is the iron (the flush resolves there on its own)
    hudGreen = showtime ? `${(SHOWTIME_FLUSH_K / SHOWTIME_DEADLINE_K).toFixed(3)},${(SHOWTIME_GOOD_K / SHOWTIME_DEADLINE_K).toFixed(3)}` : `${DRIVE_DUNK.resolveK.toFixed(3)},0.050`; putHud(ctx, { shotMeterPerfect: '' });   // lane/hoops-shot-core: a dunk's bar has no perfect band
    meter3d?.begin(showtime ? { center: SHOWTIME_FLUSH_K / SHOWTIME_DEADLINE_K, half: SHOWTIME_GOOD_K / SHOWTIME_DEADLINE_K } : { center: DRIVE_DUNK.resolveK, half: 0.05 });
    if (picked.flashy) ctx.camDirector.pulse(0.35, 0.4);
    console.info(`[1V1-DUNK] ${picked.label} (${picked.clip}) speed ${speedNow.toFixed(1)} lateral ${lateral01.toFixed(2)} contest ${(c.contested ? 1 : 0)} momentum ${mbus.score01.toFixed(2)}`);
    contact?.setAirborne('me', true);
    if (camDunkHoldOn()) ctx.camDirector.holdAir(true);   // CAM-4: takeoff to feet-down is one framing — no orbit round the dunker, no flip in the air
    // the flight's own clock: real time, FROZEN for the bump's hit-stop and slowed for BUMP_SLOW_SEC after it (the velocity kill)
    const trickWin = trickWindow(c.bumpK);   // a CONTACT dunk's window rides the bump; a clean one is fixed
    let flightMs = 0, handShift = 0, bumped = false, freezeMs = 0, slowMs = 0, apexDone = false;
    // IMPROVE (2026-10-06) #5: THE FLIGHT IS STEPPED FROM update() (meFlightTick), on real ms between updates — it flew on
    // onBeforeRender, which runs while the game is paused, so a pause mid-dunk landed it (and scored it) behind the pause card.
    // Same clock otherwise (real time, its own freeze / slow / hang), so the harness's hit-stop does not freeze it twice.
    meFlightTick = (realMs: number): void => {
      const fdt = realMs / 1000;
      if (gatherLeft > 0) { gatherLeft -= realMs; if (gatherLeft <= 0) { flyFromHere(from, me.root.position); meAnimTree.beat(picked.clip, { holdEnd: true, speedRatio: dunkSpeedRatio(picked, flightTotal / 1000) }); } return; }   // the squat before the two-foot flight
      let scale = 1;
      if (freezeMs > 0) { freezeMs -= realMs; scale = 0; }
      else if (slowMs > 0) { slowMs -= realMs; scale = BUMP_SLOW; }
      else if (hangLeft > 0 && flightMs / flightTotal >= RIM_HANG.k) { hangLeft -= realMs; scale = 0; if (!hangOn) { hangOn = true; meReach?.settle(); meAnimTree.beat('dunk_score_hang', { fadeSec: 0.08, holdEnd: true }); hoopJuice?.hold(true); console.info(`[1V1-DUNK] rim hang ${hangLeft.toFixed(0)} ms`); } if (hangLeft <= 0) hoopJuice?.hold(false); }   // DUNK-FANATIC: the hang on the iron
      else if (showtime && flightMs / flightTotal >= SHOWTIME_HANG_FROM && flightMs / flightTotal <= SHOWTIME_HANG_TO) scale = SHOWTIME_HANG_SCALE;   // SHOWTIME: the hang
      if (scale === 1 && hangOn) scale = meReach?.fall() ?? 1;   // lane/rig-bar (anim.rigExtras): a body that hung by its hands comes down from higher
      flightMs += realMs * scale;
      toDunkHand(flightMs / 1000);
      const k = Math.min(1, flightMs / flightTotal);
      { if (ball.parent && k <= DRIVE_DUNK.resolveK) handShift = stepShift(handShift, handShiftTarget(handForward(from, RIM, me.root.position, slamPlayBall(ball)?.at ?? dunkBallAt(ball, hangMayCome(made, kind, showtime, picked.flashy))), k, DRIVE_DUNK.resolveK)); const p = driveDunkPos(from, RIM, { x: RIM.x, z: RIM.z + DRIVE_DUNK.landAheadZ }, k, DRIVE_DUNK.resolveK, handShift); me.root.position.x = p.x; me.root.position.z = p.z; }   // DUNK-FANATIC: the root is at the iron BY the resolve (the ball used to leave the hand 1 m in front of the ring)
      me.root.position.y = driveDunkY(k); contact?.holdHeight('me');   // lane/rig-bar (hoops.heldHeight): drawn at the height set here
      // BIOMECH-HOOPS-WAVE1 G1/G3: the chest eases onto the iron through the flight (it kept the drive's heading — a slam
      // from a body yawed 40° off the rim); the posture windows ride the flight clock (rise / hang / extend / jam / brace)
      face(me.root, slewYaw(me.root.rotation.y, flightYaw(from, me.root.position, RIM) + (picked.reverse ? Math.PI : 0), FACE_RIM_RATE * (picked.reverse ? 2 : 1), fdt));   // a REVERSE turns its back to the iron
      meReach?.fly(k, picked.reverse, hangMayCome(made, kind, showtime, picked.flashy));   // lane/rig-bar (anim.rigExtras): in front of the iron, facing it, and down where he hung
      dunkFlight = { k, made: resolved ? made : null };
      meter3d?.set(showtime ? showtimeMeterT(k) : k, headOf(me.root));
      meReach?.hang(hangLeft > 0, hangLeft);   // lane/rig-bar (anim.rigExtras)
      meReach?.set(rimReachWeight(k, DRIVE_DUNK.resolveK, swatted));   // HAND AND RIM: the ball hand onto the iron through the flush and the hang
      if (!showtime) putHud(ctx, { shotMeterT: k, shotMeterGreen: hudGreen });
      // THE TRICK STICK (owner, 2026-09-16). Once the feet leave, the right stick stops being the camera orbit and
      // becomes the trick stick: a flick asks for a trick and WHEN you threw it decides whether you get it. The
      // window rides the FLIGHT clock, so the hit-stop and the bump's slow motion — which stretch a dunk's real
      // duration by a third — cannot silently move the target.
      if (showtime) {
        putHud(ctx, { shotMeterT: showtimeMeterT(k), shotMeterGreen: hudGreen });
        if (showtimeK === null && (showtimePress || k >= SHOWTIME_DEADLINE_K)) {
          const j = showtimePress ? judgeShowtime(k) : 'none'; showtimePress = false; showtimeK = k; showtimeJudge = j;
          meter3d?.end(j === 'none' ? 'held' : j);
          made = roll() < pressFloored(SHOWTIME_PCT[j], SHOWTIME_PCT.none) * (kind === 'poster' ? Math.max(0.6, c.pct) : 1);   // hoops-p09: a mistimed flush never pays less than no press (hoops.pressFloorOn)
          if (j === 'perfect') { ctx.juice.hitStop(70); ctx.camDirector.pulse(0.7, 0.45); SoundKit.play('crowdCheer', { volume: 0.6 }); }
          bannerFlash(ctx, j === 'perfect' ? `${picked.label} — PERFECT!` : j === 'good' ? `${picked.label}!` : j === 'early' ? 'EARLY — OFF THE FRONT' : j === 'late' ? 'LATE — OFF THE BACK' : picked.label, 800);
          console.info(`[1V1-SHOWTIME] flush ${j} at k ${k.toFixed(2)} made ${made}`);
        }
      }
      // SHOWTIME: the victim RIDES the flight — bowled back along his fall line from the bump to the release, a little off the floor
      if (posterVictim && !posterVictim.released && posterVictim.plant && posterVictim.fall && c.bumpK !== null && k > c.bumpK) {
        const ride = posterRide(c.bumpK, POSTER_RELEASE_K, k);
        { const r = chestRide(posterVictim.plant, me.root.position, c.dir, ride.s); foe.root.position.x = r.x; foe.root.position.z = r.z; }   // DUNK-FANATIC: ON my chest, bowled back (the roots used to pass 0.33 m apart — inside him)
        if (!contact?.isReady) foe.root.position.y = ride.lift;
        if (!posterVictim.reacted && ride.s > 0.35) { posterVictim.reacted = true; foeAnimTree.beat('bball_contact_react', { fadeSec: 0.14, holdEnd: true }); }
      }
      // H2e (owner): THE FAMILY BY THE STICK — pushed at the takeoff (k < FAMILY_PICK_K), the right stick names the dunk, no timing:
      // up one hand, down two, right the windmill, left the cradle. A flick there used to be a trick thrown 'early' (a miss)
      if (!familyPicked && !showtime && k < FAMILY_PICK_K) {
        const fam = familyFromStick(lookX, lookY);
        if (fam) {
          familyPicked = true; trickArmed = false;
          if (fam.clip !== picked.clip) { picked = fam; dunkLabel = picked.label; micName = picked.label; meAnimTree.beat(picked.clip, { holdEnd: true, speedRatio: dunkSpeedRatio(picked, Math.max(0.2, (flightTotal - flightMs) / 1000)) }); ctx.setHud({ shotType: picked.label }); }
          console.info(`[1V1-DUNK] family by the stick: ${picked.label}`);
        }
      }
      if (!trickArmed && Math.hypot(lookX, lookY) < 0.3) trickArmed = true;   // the stick came home: the next push is a trick
      if (!trickThrown && !showtime && trickArmed) {
        const asked = trickFromFlick(lookX, lookY);
        if (asked) {
          trickThrown = true;
          const judge = judgeFlick(k, trickWin);
          const spec = (contestTricks ? CONTEST_TRICK : STICK_TRICK)[asked];   // H2e: a breakaway with momentum throws the contest's four
          meter3d?.end(judge === 'green' ? 'perfect' : judge === 'early' ? 'early' : 'late');
          if (judge === 'green') {
            const onTheBump = c.bumpK !== null;
            made = roll() < trickPctFor(c.pct, spec, judge) + (onTheBump ? CONTACT_TRICK_BONUS : 0);
            meAnimTree.beat(spec.clip, { holdEnd: true, speedRatio: dunkSpeedRatio({ clip: spec.clip, label: spec.label, sec: 0.7, flashy: true }, flightTotal / 1000) });
            ctx.setHud({ shotType: spec.label });
            micName = spec.label; mic?.crowd('crowd.ooh', 1);   // THE MIC: the stands gasp at the trick; the call will name it
            ctx.camDirector.pulse(0.4, 0.45);
            SoundKit.play('whoosh', { pitch: 1.3, volume: 0.45 });
            bannerFlash(ctx, onTheBump ? `${spec.label} ON 'EM!` : spec.label, 900);
          } else {
            // a trick you could not land is a decision with a price — that is what makes throwing one mean anything
            made = roll() < pressFloored(trickPctFor(c.pct, spec, judge), c.pct);   // hoops-p09: a mistimed trick never pays less than the plain dunk (hoops.pressFloorOn)
            bannerFlash(ctx, judge === 'early' ? 'TOO EARLY!' : 'TOO LATE!', 700);
          }
          resolved = true;
          console.info(`[1V1-DUNK] trick ${asked} ${judge} at k ${k.toFixed(2)} (window ${trickWin.from.toFixed(2)}-${trickWin.to.toFixed(2)}, bump ${c.bumpK === null ? 'none' : c.bumpK.toFixed(2)}) → ${made ? 'MADE' : 'MISSED'}`);
        }
      }
      // DUNK-FANATIC: the RIM PROTECTOR leaves the floor to meet me — a swat (REJECTED) or a body to go over (the poster ride)
      // `!bumped`: a body that just took the poster's bump (BODY BAG) does not get up to swat the same dunk — the lab caught
      // "BODY BAG!!!" → "MET AT THE RIM — REJECTED!" → "SWATTED" inside one flight
      if (protectorK !== null && !protectorUp && !bumped && k >= protectorK && foeStunSec === 0 && !foeFloored && distXZ(foe.root.position, me.root.position) <= RIM_PROTECT.range) {   // in range WHEN he leaves the floor
        protectorUp = true; foeBlockJumpAge = 0; foeHandUp = false; foeHandUpLeft = 0;
        foeAnimTree.beat('bball_block_reach'); if (contact?.isReady) contact.hop('foe', JUMP_VY);
        SoundKit.play('whoosh', { pitch: 1.15, volume: 0.35 });
        console.info(`[1V1-DEF] rim protector jumps at k ${k.toFixed(2)}`);
      }
      // hoops-p02: in the hand read the meeting is the first frame his hand is ON the ball (hoops/blocks), or his jump coming down
      // without it (beaten); the roll stays behind hoops.blockDiceOn
      const protMeet = !protectorUp || protectorMet || swatted || resolved || k < RIM_PROTECT.meetK ? 'none'
        : blockDiceOn() ? 'roll' : handOnBall(foeBlocker(true), dunkBall()) ? 'hit' : foeBlockJumpAge > RIM_PROTECT.jumpMaxAge ? 'miss' : 'wait';
      if (protMeet === 'roll' || protMeet === 'hit' || protMeet === 'miss') {
        protectorMet = true;
        const dist = Math.min(distXZ(foe.root.position, me.root.position), distXZ(foe.root.position, ballWorld()));
        if (protMeet === 'hit' || (protMeet === 'roll' && rimProtectorSwats({ k, jumpAge: foeBlockJumpAge, dist, set: c.contested ? c.set : true, strength01: c.contested ? c.strength01 : 0.7, roll }))) {
          swatted = true; made = false; carrying = false;
          const met = dunkBall().clone(), at = ballWorld().clone(); releaseBall(ball);
          const away = me.root.position.subtract(foe.root.position); away.y = 0; if (away.lengthSquared() < 1e-4) away.set(0, 0, 1); away.normalize();
          launchLoose(at, protMeet === 'hit' ? v3(deflect(foeBlocker(true), met)) : away.scale(3.0).add(new Vector3((Math.random() - 0.5) * 2, 1.6, 0)));   // hoops-p02: where his hand hit it
          ctx.juice.hitStop(60); ctx.juice.shake(0.12, 140); ctx.feel?.impact?.(0.5); EffectsKit.burst(ctx.scene, at, 'sparks');
          SoundKit.play('impact', { pitch: 0.7, volume: 0.7 }); SoundKit.play('crowdGroan', { volume: 0.6 });
          bannerFlash(ctx, 'MET AT THE RIM — REJECTED!', 1000);
          bigPlayHere(ctx, 'rimBlock');   // lane/cam-impact
          console.info(`[1V1-DEF] rim protector swat at k ${k.toFixed(2)} dist ${dist.toFixed(2)}`);
        } else {
          console.info(`[1V1-DEF] rim protector beaten at k ${k.toFixed(2)} dist ${dist.toFixed(2)}`);
          if ((c.bumpK === null || bumped) && dist <= 1.3 && !foeFloored) { foeStunSec = Math.max(foeStunSec, 1.0); foeAnimTree.beat('bball_contact_react', { fadeSec: 0.06, holdEnd: true }); bannerFlash(ctx, 'OVER THE TOP!', 700); }
        }
      }
      // BS-11: THE APEX RE-READ — nobody in the drive at the takeoff, but a body that got under the rim during the flight is
      // dunked ON, not beside: the contest is read again from the apex with where he is now, and the bump below takes it from here
      // (off by default: feel knob hoops.apexRecheckOn = 0 keeps the takeoff's read, as before)
      if (!apexDone && k >= APEX_RECHECK_K && apexRecheckOn()) {
        apexDone = true;
        const nowPos = foeStunSec > 0 || foeFloored || dummyFoe ? null : foe.root.position;
        const a = c.bumpK === null && !bumped && !swatted ? contestDrive(me.root.position, landing, nowPos, nowPos ? foeVelLast : null, kind === 'standing' ? 'dunk' : kind) : null;
        const read = a ? apexRead({ strength01: c.strength01, set: c.set, present: c.contested }, { strength01: a.strength01, set: a.set, present: a.contested }) : null;
        if (a && read) {
          c.contested = true; c.strength01 = read.strength01; c.set = read.set; c.t = a.t; c.lateral = a.lateral; c.bumpK = k;
          console.info(`[1V1-CONTACT] apex re-read ${dunkKindFor(read)} at k ${k.toFixed(2)} t ${a.t.toFixed(2)} lateral ${a.lateral.toFixed(2)} set ${a.set}`);
        }
      }
      // M2: the bodies meet — the bump
      if (!bumped && !swatted && c.bumpK !== null && k >= c.bumpK) {
        bumped = true; freezeMs = 45; slowMs = BUMP_SLOW_SEC * 1000;
        // D1: a hand up (or a contest jump) on a set body squarely in the lane can SWAT it — the ball knocked loose HERE
        const handUp = foeHandUp || foeBlockJumpAge <= HAND_UP_SEC;
        const swatChance = aiBlockChance('dunk', 0, handUp, c.set, c.strength01);
        // hoops-p02: at the bump his hand has to be ON the ball (hoops/blocks); the roll behind hoops.blockDiceOn
        const bumpHit = blockDiceOn() ? null : handOnBall(foeBlocker(handUp), dunkBall());
        if (bumpHit !== null) console.info(`[1V1-DEF] ai swat read at the bump: ${bumpHit ? 'HIT' : 'miss'} ball y ${dunkBall().y.toFixed(2)} handUp ${handUp} (old chance ${swatChance.toFixed(2)})`);
        if (bumpHit ?? (swatChance > 0 && roll() < swatChance)) {
          swatted = true; made = false; carrying = false;   // the ball is LOOSE — an active carry re-attached it to my palm at feet-down (a 3 m warp)
          const met = dunkBall().clone(), at = ballWorld().clone(); releaseBall(ball);
          launchLoose(at, bumpHit ? v3(deflect(foeBlocker(true), met)) : c.dir.scale(-2.2).add(new Vector3((Math.random() - 0.5) * 2, 1.3, 0)));
          SoundKit.play('impact', { pitch: 0.7, volume: 0.6 }); SoundKit.play('crowdGroan', { volume: 0.5 });
          ctx.feel?.impact?.(0.5); ctx.juice.shake(0.1, 120);
          foeAnimTree.beat('bball_block_reach', { fadeSec: 0.06 });
          bigPlayHere(ctx, 'rimBlock');   // lane/cam-impact: my dunk swatted at the body under the rim
          console.info(`[1V1-DEF] ai swat at the bump chance ${swatChance.toFixed(2)}`);
        } else driveBump(ctx, c, made && kind === 'poster', (1 - k) * flightTotal > 320);
      }
      // the victim goes down once the ball is past him — held through the rise, released at the FLUSH, so the
      // fall lands after the ball is through rather than at the moment of contact
      if (posterVictim && (k >= POSTER_RELEASE_K || (hangLeft > 0 && k >= RIM_HANG.k))) posterVictimRelease(ctx);   // DUNK-FANATIC: he goes down as the ball goes through, BEFORE the hang
      // the self-pass: out to the square on the way up, back to the iron to meet the hand
      if (glassDunk) {
        const g = Math.min(1, k / 0.55);
        if (k < 0.55) ball.position.copyFrom(Vector3.Lerp(from.add(new Vector3(0, 1.2, 0)), glassDunk, g));
        else ball.position.copyFrom(Vector3.Lerp(glassDunk, RIM, Math.min(1, (k - 0.55) / 0.35)));
      }
      // H2 leftovers: on `released`, not `resolved` — a thrown trick sets `resolved` (its make is decided), and this release keyed on it,
      // so after any trick the ball never left the hand: no flush through the net on a make, no clank and no board on a miss
      if (!released && !swatted && k >= DRIVE_DUNK.resolveK) {
        // G6: the slam resolves AT THE IRON — the ball leaves the hand at the rim; a make flushes through the net, a miss
        // clanks off the front (it used to let go on the feet-down frame, from a hand at hip height, and float there)
        const letGo = dunkBallAt(ball, hangMayCome(made, kind, showtime, picked.flashy)).clone();
        resolved = true; released = true;
        const releasePos = ball.getAbsolutePosition().clone(); releaseBall(ball); releasePos.copyFrom(letGo);   // lane/rig-bar: a body with fingers lets a plain dunk go where every other body does
        if (made) { dunkFlush = { releasePos, since: 0, kind: kind === 'poster' ? 'poster' : showtime ? 'showtime' : 'dunk' }; if (kind === 'poster') bigPlayHere(ctx, 'poster'); }   // lane/cam-impact: the flush on a body is a big play
        else { missClank(ctx); launchLoose(releasePos, dunkMissVelocity(dunkV, from, RIM)); }   // lane/hoops-shot-core: the miss bounces off the iron where the ring's error put it
        hangLeft = hangWanted(made, kind, showtimeJudge, picked.flashy); if (dunkFlush) dunkFlush.hung = hangLeft > 0;   // DUNK-FANATIC
        meter3d?.end(made ? 'good' : 'brick');   // (a timed flush / a trick already stamped its own verdict — end() keeps the first)
      }
      if (k < 1) return;
      meFlightTick = null;   // IMPROVE (2026-10-06) #5: feet-down — the flight is done
      dunking = false; dunkFlight = null; meLandSec = LAND_SEC; driveContest = null; meReach?.set(0);
      ctx.camDirector.holdAir(false);   // CAM-4: feet-down — a flip asked in the air starts now
      if (showtimeCam) { showtimeCam = false; ctx.camDirector.toggle(); ctx.camDirector.snapTo(me.root.position, RIM); }   // POLISH: a cut back, not a lerp from the side camera   // SHOWTIME: the follow camera comes back at feet-down
      putHud(ctx, { shotMeterT: 0 }); meter3d?.end('brick');   // a swat ends the flight with no verdict of its own
      contact?.setAirborne('me', false); if (slamReach()) contact?.drive('me', Vector3.Zero(), 1, 1000);   // hoops.slamReach: the run-up's speed ends at feet-down (it slid him 25 cm on, back under the ring; today the baseline stops him)
      meAnimTree.beat(SPORT_CLIP.dunkLandCrouch, { fadeSec: 0.08 });   // G5: feet-down is the land crouch, never an idle flash
      meDribble.setFacing(me.root.rotation.y);
      const fouled = finishFoul; finishFoul = false;
      mic?.release();   // THE MIC: feet-down — the booth may speak again
      if (made) {
        // A DUNK IS WORTH TWO. The comment above TARGET_SCORE records the
        // scoring scale being fixed from "1 inside the paint, 2 outside" to real
        // 2s and 3s — but only the JUMP SHOT path was updated. The dunk kept
        // awarding 1, so the best shot in basketball stayed worth half a jumper,
        // the exact bug that fix was written to remove. 3v3 had it too.
        whistle.basket(); myScore += evoC.points(2, true); evoC.play('me', 'dunk');   // lane/hoops-powers
        box.fgm++;   // IMPROVE (2026-10-06) #4
        const posterized = kind === 'poster';
        swing(posterized ? 'posterize' : 'highlight_dunk');
        ctx.camDirector.pulse(posterized ? 0.85 : 0.6, 0.5);
        SoundKit.play('score', { pitch: 0.9 });
        SoundKit.play('crowdCheer', { volume: posterized ? 0.8 : 0.5 });
        contactPunch(ctx);   // A+ P0: hit-stop + shake + flash + the ONE slam thud + HoopJuice (replaces the bare feel.impact, which was a second thud)
        EffectsKit.burst(ctx.scene, RIM, 'net');
        if (posterized && !foeFloored) {   // M2: a contested poster put him down AT THE BUMP; an uncontested one drops him here
          foeStunSec = 1.4; foeFloored = true;
          foeAnimTree.beat(SPORT_CLIP.karateKnockdown, { settleTo: { clip: 'karate_floor_hold' } });
      SoundKit.play('thud', { volume: 0.8 });   // a body hits the floor; a floor does not ring
          EffectsKit.burst(ctx.scene, foe.root.position.add(new Vector3(0, 0.3, 0)), 'dust');
        }
        ctx.setHud({ score: myScore, momentum });
        bannerFlash(ctx, fouled ? (posterized ? 'POSTERIZED — AND ONE!' : 'THROWN DOWN — AND ONE!') : posterized ? 'POSTERIZED!' : 'THROWN DOWN!', 1000);
        carrying = false;   // BIOMECH-HOOPS-WAVE1: the ball is in the net, not in the hand — the reset hands it back (an active carry would have snatched it out of the flush)
        // THE MIC: the dunk, called by its name — a poster is the biggest call in the run (and he has the floor to answer from)
        const after: MicEvent[] = [];
        if (fouled) after.push({ moment: 'game.andone', priority: 2 });
        if (posterized && Math.random() < 0.4) after.push({ who: 'foe', moment: 'player.beaten' });
        micBucket('us', { moment: posterized ? 'game.poster' : 'game.dunk', priority: posterized ? 3 : 2, stinger: dunkStingers(micName), side: posterized ? 0.6 : 0,
          crowd: { moment: posterized ? 'crowd.erupt' : 'crowd.cheer', n: posterized ? 3 : 2 } }, after);
        if (checkGameOver(ctx)) return;
        later(posterized ? 1500 : 900, () => ftAfter(fouled ? 'and_one' : null, false, () => resetPositions()));   // a posterized body gets up before it is moved
      } else {
        SoundKit.play('miss');
        SoundKit.play('crowdGroan', { volume: 0.4 });
        // the clank and the loose ball fired at the resolve (k 0.55), off the front of the iron — BIOMECH-HOOPS-WAVE1 G6
        if (fouled) { bannerFlash(ctx, 'FOULED AT THE RIM — BALL BACK', 1000); micWhistle(); later(900, () => ftAfter('shooting_foul', false, () => resetPositions())); }
        else if (swatted) {
          swing('turnover'); ctx.setHud({ momentum }); bannerFlash(ctx, 'SWATTED AT THE RIM!', 1000); if (shouldSwatStartLiveBoard(true)) { board = { age: 0, contestedCalled: false, shooter: 'mine' }; } else { later(900, () => boardRace(ctx)); }   // D1: the ball went loose at the bump — the board decides
          micSay({ moment: 'game.blocked', priority: 2, crowd: { moment: 'crowd.ooh', n: 2 } });   // THE MIC: sent back at the rim, and he may say so
          if (Math.random() < 0.4) mic?.then({ who: 'foe', moment: 'player.trash.stop' });
        }
        else {
          micSay({ moment: 'game.miss', priority: 1, crowd: { moment: 'crowd.groan', n: 1 } });   // THE MIC: a missed dunk is always news
          bannerFlash(ctx, kind === 'poster' ? 'STUFFED AT THE RIM!' : 'RATTLED OUT');
          later(900, () => startDefense(ctx, 'THEIR BALL — CHECK UP, DEFEND!'));
        }
      }
    };
  }

  // ── HOOPS-MOVE-KIT-A (2026-09-08): M1 the gather, M2 the bump, M3 the finish ────────────────────────────────────────
  /** M1: the jumper. A moving body GATHERS (the pull-up plant, or the step-back under a contest with the stick pulled off
   *  the rim) on the authored gather clip while the meter runs; a set body rises at once. */
  function startRise(ctx: ModeContext, contest: number, mx: number, my: number): void {
    const toRim = RIM_FLOOR.subtract(me.root.position); toRim.y = 0; toRim.normalize();
    const plan = planGather(meDribble.vel, me.root.position, RIM_FLOOR, contest, Math.max(stickBack01(mx, -my, toRim), stepbackWindow > 0 ? 1 : 0));   // a squeeze inside the step-back dribble's window is the step-back jumper
    // THE SPIN ALREADY GATHERED. Its exit squares you at the rim with your feet under you, so paying the
    // gather again is charging twice for footwork you have done — and it is what made the spin dead-end
    // into a separate shot input instead of flowing into one. Inside the spin's window the body rises at
    // once, which is the reward for the move.
    const gathered = spinGather > 0;
    if (gathered) {
      spinGather = 0;
      meterStart(contest, currentShot?.style ?? 'jumper', 0);
      gather = null;
      beginRise();
      ctx.setHud({ shotType: `${currentShot?.label ?? 'JUMPER'} — OFF THE SPIN` });
      console.info('[1V1-HANDLE] spin gather consumed — rising at once');
      return;
    }
    meterStart(contest, currentShot?.style ?? 'jumper', plan.sec);
    if (plan.sec > 0) {
      gather = { plan, t: 0 };
      meShotWin = 'gather'; meShotSec = 0;
      // A STEP-BACK IS NOT A PULL-UP. Every gather kind played the pull-up's clip, so a step-back — which the mode
      // drives BACKWARDS at STEPBACK_SPEED — was a body sliding away from the rim in a pull-up's planted pose,
      // with nothing pushing it. Each kind gets its own gather now.
      const gatherClip = plan.kind === 'stepback' ? 'bball_stepback_gather' : 'bball_pullup_gather';
      const clipSec = me.animator.durationOf(gatherClip) ?? 0.3;
      const ent = shotEntry(gatherClip, null, plan.sec, 0.5);   // lane/game-shots: entered where it matches (the gather still ends on the rise)
      meAnimTree.beat(gatherClip, { holdEnd: true, fadeSec: ent?.fadeSec ?? 0.06, speedRatio: ent?.speedRatio ?? clipSec / plan.sec, ...(ent?.speedRatio ? { from01: ent.from01 } : {}) });
      SoundKit.play('whoosh', { pitch: 1.0, volume: 0.2 });
      console.info(`[1V1-MOVE] gather ${plan.kind} ${plan.sec.toFixed(2)} s from ${plan.v0.length().toFixed(1)} m/s`);
    } else { gather = null; beginRise(); }
    ctx.setHud({ shotType: gatherLabel(plan.kind, currentShot?.label ?? 'JUMPER') });
  }
  /** The rise: the jumpshot HELD, paced so its release frame lands on the meter's green (ShotReleaseSync) — after the gather. */
  function beginRise(kind?: GatherKind): void {
    meShotWin = 'load'; meShotSec = 0;   // BIOMECH-HOOPS-WAVE1: the shot's posture clock
    const rc = riseClipFor(kind, me.animator);   // hoops-shot-content: a step-back rises on its own release (same green: paced on its own release key)
    const clipSec = me.animator.durationOf(rc.clip) ?? 1.0;
    const greenInRise01 = (shotMeter.greenCenter01 * shotMeter.durationSec - shotMeter.gatherSec) / shotMeter.riseSec;
    // hoops-p04 (routed from phase 1: the ball rose 14 frames after the press, riding the jumper's load dip): the rise is entered at the
    // clip's RISE (anim/opponentMotion CAPTURE_RISE_START_01, as the 3PT shooter's is) and paced from there, so the release still lands on
    // the green; `hoops.jumperFromRiseOn` 0 = the clip from its first frame, as before
    const rise01 = jumperFromRiseOn() ? Math.min(riseStartOf(me.animator, rc.clip, 0), rc.release01) : 0;
    const sync = syncedShotSpeed(clipSec, shotMeter.riseSec, greenInRise01, rc.release01 - rise01);
    riseHop = new JumperRise(shotMeter.riseSec, greenInRise01, JUMPER_HOP_APEX, sync);   // lane/h3-handler (#314 port): leave the floor after the load, the apex at the release
    meAnimTree.hold(rc.clip, { speedRatio: sync, fadeSec: 0.08, from01: rise01 });
  }
  /** M3: a layup / floater. The ball into the finishing hand (the side the drive comes from, or away from the defender),
   *  the finish clip paced so its release key (the top of the hop) is the green, the body strides the last step and hops. */
  function startFinish(ctx: ModeContext, style: FinishStyle, contest: number, defenderPos: Vector3 | null, sideIn?: 'left' | 'right', preSec = 0): void {
    // HOOPS-MOVE-KIT-B M5: a hook shoots with the hand AWAY from him (the off shoulder is the shield) — and that shield is
    // worth something before the ball even leaves: the contest that reaches the meter is cut.
    // Wave 2: `sideIn` is the hand the FOOTWORK ended on (the euro's crossing hand, the step-through's shoulder) and
    // `preSec` is the meter that footwork already spent — the clip is paced to what is LEFT before the green.
    const side = sideIn ?? (style === 'layup' ? pickLayupSide(me.root.position, RIM_FLOOR, me.root.rotation.y, defenderPos)
      : style === 'hook' ? pickHookSide(me.root.position, RIM_FLOOR, me.root.rotation.y, defenderPos)
      : style === 'reverse' ? reverseSide(me.root.position, RIM_FLOOR, me.root.rotation.y, meDribble.vel) : 'right');
    if (meCarry?.pickingUp) meCarry.pickUp(hoopsHand(me, side));   // hoops-gather G1: a pick-up still waiting for the bounce takes the finishing hand
    else { meCarry?.update(0, 0, false);
    gatherBallToHand(ball, me.skeleton, hoopsHand(me, side)); }   // HOOPS MOTION phase 3: the finishing hand AS DRAWN, gathered (was rig-named: the inside hand)
    if (preSec <= 0) meterStart(style === 'hook' ? hookShield(contest) : contest, style);   // a footwork gather already started it
    // M4: the fade's escape line — off the defender when he is on me, straight off the rim otherwise
    const plan = planFinish(style, side, shotMeter.durationSec, shotMeter.greenCenter01,
      // the DIRECTION of the fade reaches the body here: without it a "BASELINE FADE — LEFT" drifted straight
      // back like every other fade and the two shots were one shot with different HUD text
      style === 'fadeaway' ? postFadeAway(me.root.position, RIM_FLOOR, defenderPos, currentShot?.drift ?? 'none') : undefined, preSec);
    finish = { plan, t: 0, released: false };
    posting = false;
    meShotWin = style === 'fadeaway' ? 'fade' : style === 'hook' ? 'hook' : 'gather'; meShotSec = 0;
    if (style === 'reverse') banked = bankPoint(me.root.position, RIM, BOARD_NORMAL);   // M11/M12: a reverse is laid off the glass
    const entF = shotEntry(plan.clip, FINISH_RELEASE_KEY_SEC[style], plan.releaseSec, 0.5);   // lane/game-shots: the release key still on the green, the landing on feet-down
    finishEntrySr = entF?.speedRatio ? plan.speedRatio : 0;
    meAnimTree.beat(plan.clip, { holdEnd: true, fadeSec: entF?.fadeSec ?? 0.06, speedRatio: entF?.speedRatio ?? plan.speedRatio, ...(entF?.speedRatio ? { from01: entF.from01 } : {}) });
    contact?.setAirborne('me', true);
    SoundKit.play('whoosh', { pitch: 1.1, volume: 0.25 });
    ctx.setHud({ shotType: FINISH_LABEL[style][side] });
    console.info(`[1V1-MOVE] finish ${style} ${side} release ${plan.releaseSec.toFixed(2)} s hop ${plan.hopSec.toFixed(2)} s`);
  }
  /** The finish in flight: the stride to the rim until the release, the hop to feet-down, then the tree's loop. */
  function stepFinish(dt: number): void {
    if (!finish) return;
    finish.t += dt;
    if (finishEntrySr > 0 && finish.t >= finish.plan.releaseSec) { me.animator.setSpeed(finish.plan.clip, finishEntrySr); finishEntrySr = 0; }   // lane/game-shots: past the release key, the plan's own pace to feet-down
    const k = finish.t / finish.plan.hopSec;
    // HOOPS-MOVE-KIT-B M4: a fadeaway does not stride at the rim — it GIVES GROUND, ballistically, from the push-off to
    // feet-down (fadeDrift), which is the separation the shot exists to buy.
    const prevFootXZ = { x: me.root.position.x, z: me.root.position.z };
    driveBody('me', me.root, finish.plan.style === 'fadeaway' ? fadeDrift(finish.plan) : finishStride(finish.plan.style, me.root.position, RIM_FLOOR, finish.released), dt);
    const isPlanted = !finish.released && me.root.position.y <= 0.02 && k < 0.25;
    meFootClamper.apply(selectVisualBodyNode(me), prevFootXZ, { x: me.root.position.x, z: me.root.position.z }, me.root.rotation.y, isPlanted);
    me.root.position.y = finishHopY(finish.plan.style, k); contact?.holdHeight('me');   // lane/rig-bar (hoops.heldHeight): drawn at the height set here
    if (k < 1) return;
    me.root.position.y = 0;
    if (meShotWin === 'fade' || meShotWin === 'hook') { meShotWin = 'follow'; meShotSec = 0; }   // the lean / the sweep holds to feet-down, then the follow-through
    meFootClamper.reset();
    finish = null;
    contact?.setAirborne('me', false);
    meAnimTree.release();   // the landing key → the loop the game asks for
    meDribble.setFacing(me.root.rotation.y);
  }
  // ── HOOPS-MOVE-KIT-B wave 2 (2026-09-08): M7–M14 ──────────────────────────────────────────────────────────────────
  /** The FACE-UP read at the squeeze (M7 / M10 / M11): a drive across the rim finishes REVERSE off the glass, a body in
   *  the way in the paint is a RUNNING HOOK over him, a protected rim is a FLOATER over the length rather than a layup
   *  driven into a chest. 'none' leaves KIT-A's classifier exactly as it was. */
  function faceUpRead(defenderPos: Vector3 | null): PostShot {
    if (isReverseFinish(me.root.position, RIM_FLOOR, meDribble.vel)) return 'reverse';
    const onMe = defenderPos ? distXZ(me.root.position, defenderPos) : Infinity;
    // he is on my HIP: hook over him. He is waiting AT the rim: float it over him. Same read, two shots — and the order
    // matters (with the hook first it took every floater in the paint).
    if (onMe <= HOOK_ON_ME && runningHook(meDribble.vel, me.root.position, RIM_FLOOR, defenderPos)) return 'hook';
    // the floater over length only takes shots that were NOT layups: inside the layup band a drive still finishes at the
    // rim (KIT-A M3 — the contest and the block are what punish driving into a chest, not a silent style swap)
    if (distXZ(me.root.position, RIM_FLOOR) >= 2.2 && rimProtected(me.root.position, RIM_FLOOR, defenderPos)) return 'floater';
    return 'none';
  }
  /** M8 / M13 / M14: the FOOTWORK squeezes — a step-through inside the pump window, a euro when the stick sells a side
   *  against help, a hop step off an explosive gather. Each is a GatherPlan with real legs that ends IN a finish; the
   *  meter runs through the footwork exactly as it runs through the pull-up's plant. Returns whether one took the squeeze. */
  function startFootwork(ctx: ModeContext, mx: number, my: number, defenderPos: Vector3 | null, force?: { hopVel?: Vector3 }): boolean {   // H2e: `force.hopVel` — the double tap's hop, off the first press's drive
    if (whistle.dead) return false;   // lane/rig-bar-whistle
    const contest = contestLevel(me.root.position, defenderPos);
    const yaw = me.root.rotation.y;
    const dist = distXZ(me.root.position, RIM_FLOOR);
    let plan: GatherPlan | null = null;
    // THE POST GAME (owner, 2026-09-18). Out of the seal the squeeze reads the stick: pushed AT the rim it is the DROP STEP
    // (the baseline foot around him into a layup), pulled OFF the rim with R2 it is the SHIMMY FADE (the shoulders sell
    // both ways, then the fade); a pump-fake window still opens the step-through / up-and-under from the seal (the
    // footwork was gated off in the post entirely — the post had no up-and-under). The euro and the hop stay perimeter moves.
    if (force?.hopVel) plan = planHopStep(force.hopVel, me.root.position, RIM_FLOOR, hopThen(dist));   // H2e: the player asked for it
    else if (posting) {
      const toRimP = RIM_FLOOR.subtract(me.root.position); toRimP.y = 0; toRimP.normalize();
      if (stickAtRim01(mx, -my, toRimP) >= POST_DROP_STICK_MIN) plan = planDropStep(me.root.position, RIM_FLOOR, yaw, defenderPos);
      else if (meSlot.intent.sprint && stickBack01(mx, -my, toRimP) >= POST_FADE_STICK_MIN) plan = planShimmyFade(me.root.position, RIM_FLOOR);
      else if (pumpWindow > 0 && defenderPos && dist < 5.4) plan = planStepThrough(me.root.position, RIM_FLOOR, yaw, defenderPos);
      if (!plan) return false;
      posting = false;   // the seal ends in the move; the beat below replaces the held seal clip
    }
    else if (pumpWindow > 0 && defenderPos && dist < 5.4) plan = planStepThrough(me.root.position, RIM_FLOOR, yaw, defenderPos);   // M8
    else if (euroAvailable(meDribble.vel, me.root.position, RIM_FLOOR, defenderPos)) {                                        // M14
      const sell = euroSell(mx, -my, yawTo(me.root.position, RIM_FLOOR));   // H2 leftovers: read across the line to the rim, not the facing (the skip's own fix: the facing follows the stick, so a held sell read forward)
      let sellAt = sell;
      if (!sellAt && !force && shotSelectOn()) {   // lane/game-shots: off the wing with him ahead in the path, the game sells toward him and crosses away
        const today = classifyShot(me.root.position, meDribble.vel, RIM, contest);
        const ch = selectShot(shotSituation(defenderPos, contest, mx, my), today, null);
        if (ch.pick === 'euro' && ch.euroSell) { sellAt = ch.euroSell; console.info(`[1V1-SHOT] pick euro sell ${sellAt} (${ch.why})`); }
      }
      { const sell = sellAt; if (sell) plan = planEuro(me.root.position, RIM_FLOOR, yaw, sell, rimProtected(me.root.position, RIM_FLOOR, defenderPos) ? 'floater' : 'layup'); }   // the stick's sell, else the game's
    }
    // H2e (owner): THE SKIP GATHER — the stick held AWAY from him with no help in the lane (help: the euro above takes the same input)
    if (!plan && !posting && skipAvailable(meDribble.vel, me.root.position, RIM_FLOOR)) {
      const lineYaw = yawTo(me.root.position, RIM_FLOOR);   // read across the line to the rim: the body's facing follows the stick (~0.1 s), so a held push read off it turns forward
      const away = skipAwaySide(mx, -my, lineYaw, me.root.position, defenderPos);
      if (away) plan = planSkipGather(meDribble.vel, me.root.position, RIM_FLOOR, away, lineYaw);
    }
    // M13: the explosive two-foot gather. The face-up READS beat it — a body on my hip is a hook over him, a body sitting
    // at the rim is a floater over him, a drive across the rim is a reverse — because hopping into a chest is not a move.
    // With none of those on, an explosive squeeze is a HOP STEP. (Without this order the hop swallowed every driving
    // squeeze at full stick: 5 of 5 running-hook attempts; with the order inverted it never fired at all in 1v1, where
    // the on-ball defender is on the line the whole way.)
    const read = faceUpRead(defenderPos);
    const onMeNow = defenderPos ? distXZ(me.root.position, defenderPos) : Infinity;
    // lane/game-shots: a drive still attacking with a body ahead in the runner's band goes up as the RUNNER, not a hop into him
    const runnerAhead = !force?.hopVel && shotSelectOn() && selectShot(shotSituation(defenderPos, contest, mx, my), classifyShot(me.root.position, meDribble.vel, RIM, contest), 'pullup').pick === 'runner';
    const hopBeaten = read === 'reverse' || read === 'floater' || (read === 'hook' && onMeNow <= HOOK_ON_ME) || runnerAhead;
    // … and a stick pulled AWAY from the rim is asking for a STEP-BACK (KIT-A M1) or a FADE, never a hop: a hop step goes
    // forward by definition (measured: the KIT-A step-back scenario came out HOP STEP in 3v3).
    const toRimNow = new Vector3(RIM_FLOOR.x - me.root.position.x, 0, RIM_FLOOR.z - me.root.position.z).normalize();
    const pullingBack = stickBack01(mx, -my, toRimNow) >= STEPBACK_STICK_BACK_MIN;
    if (!plan && !hopBeaten && !pullingBack && meSlot.intent.sprint && dist < HOP_RANGE && meDribble.vel.length() > 2.0) {
      plan = planHopStep(meDribble.vel, me.root.position, RIM_FLOOR, dist < 2.8 ? 'layup' : 'rise');
    }
    if (!plan) return false;
    if ((plan.kind === 'euro' || plan.kind === 'hop') && comboDunkOn()) {   // hoops-gather G4: the turbo held, fast, the last plant in range — the footwork's dunk
      const end = gatherEnd(me.root.position, plan.legs), sp = Math.max(meDribble.vel.length(), force?.hopVel?.length() ?? 0), onMe = defenderPos ? distXZ(me.root.position, defenderPos) : Infinity;
      if (comboDunkThen({ sprint: !!meSlot.intent.sprint, turbo01: turbo.t01, speed: sp, rimDistAfter: Math.hypot(end.x - RIM_FLOOR.x, end.z - RIM_FLOOR.z) }))
        plan.dunk = comboDunkPick(plan.kind, { speed: sp, lateral01: 0, contest01: onMe < 1.5 ? 0.6 : 0, poster: false, momentum01: mbus.score01, roll });
    }
    shooting = true;
    shotContest = plan.kind === 'shimmy' ? contest * SHIMMY_CONTEST_CUT : contest;   // the shimmy sells: the contest that reaches the fade is cut
    pumpWindow = 0; endDeadDribble();   // hoops-gather: the step-through (or any footwork) is the dead dribble's own way on: the feet go
    if (meCarry) meCarry.pickUp(hoopsHand(me));   // hoops-gather G1: the carry's pick-up (reads the bounce behind hoops.pickupReadOn; off = the update(0, 0, false) + gather it replaced)
    else gatherToShootingHand();   // HOOPS MOTION phase 4b (U14): the footwork's gather is the right hand's too
    currentShot = plan.then === 'rise' ? classifyShot(me.root.position, meDribble.vel, RIM, contest) : { style: plan.then as ShotStyle, label: gatherLabel(plan.kind, 'FINISH'), pctMod: plan.then === 'floater' ? 1.0 : plan.then === 'fadeaway' ? 0.86 : 1.18, drift: 'none' };
    // ACROBATIC LAYUPS (2026-09-18): a hop that was going to RISE but classifies as a finish (the running layup band, the
    // scoop, the hang) ends IN that finish — it used to rise as a jumper under a "HANG & FINISH" label (measured)
    if (plan.then === 'rise' && isFinishStyle(currentShot.style)) plan.then = currentShot.style;
    meterStart(contest, currentShot.style, plan.sec);
    gather = { plan, t: 0 };
    if (plan.dunk) { shooting = false; dunking = true; shotMeter.active = false; putHud(ctx, { shotMeterT: 0 }); }   // hoops-gather G4: no shot to meter — the footwork runs to its take-off
    meShotWin = 'footwork'; meShotSec = 0;
    // THE EURO'S CLIP FOLLOWS THE SIDE IT SELLS. This picked by `plan.kind` alone, so a euro that sold LEFT still
    // played the sell-right shape and the body went one way while the move went the other. `plan.side` is the
    // CROSSING hand, so the sell is its opposite.
    const clip = plan.kind === 'stepthrough' ? 'bball_step_through'
      : plan.kind === 'hop' ? 'bball_hop_step'
      : plan.kind === 'shimmy' ? 'bball_shimmy'
      : plan.kind === 'dropstep' ? (plan.side === 'left' ? 'bball_drop_step_left' : 'bball_drop_step')
      : plan.kind === 'skip' ? `bball_skip_gather_${plan.side ?? 'right'}`   // H2e: the ball swung to the away side
      : plan.side === 'left' ? 'bball_euro_step' : 'bball_euro_step_left';
    const clipSec = me.animator.durationOf(clip) ?? plan.sec;
    const entW = shotEntry(clip, null, plan.sec, 0.6);   // lane/game-shots: the footwork entered where it matches (it still ends when its legs do)
    meAnimTree.beat(clip, { holdEnd: true, fadeSec: entW?.fadeSec ?? 0.06, speedRatio: entW?.speedRatio ?? clipSec / plan.sec, ...(entW?.speedRatio ? { from01: entW.from01 } : {}) });
    SoundKit.play('whoosh', { pitch: 1.15, volume: 0.3 });
    ctx.setHud({ shotType: gatherLabel(plan.kind, currentShot.label) });
    console.info(`[1V1-MOVE] footwork ${plan.kind} ${plan.sec.toFixed(2)} s → ${plan.then} ${plan.side ?? ''} travel ${gatherTravel(plan).toFixed(2)} m`);
    aiContestLoad(ctx);
    return true;
  }
  /** M8: the PUMP FAKE — the trigger came up before the meter had run PUMP_MAX_SEC. The ball goes back to the chest, the
   *  shot is off, and a contesting body inside range can LEAVE ITS FEET (he bit) — which opens the step-through window. */
  /** hoops-gather: the dead dribble ends with the possession (the ball left me) or a reset. */
  function endDeadDribble(): void { if (!deadDribble) return; deadDribble = false; meDribble.pause(false); meCarry?.setHold(0); }
  function pumpFake(ctx: ModeContext, defPos: Vector3 | null): void {
    shooting = false; gather = null; currentShot = null;
    shotMeter.active = false;
    meShotWin = 'pump'; meShotSec = 0;
    pumpWindow = STEP_THROUGH_SEC;
    pumpHoldFor = pumpHoldSec(me.animator.durationOf('bball_pump_fake')); if (pumpHoldFor > 0) meCarry?.settlePickUp();
    if (pumpEndsDribbleOn()) { deadDribble = true; meCarry?.settlePickUp(); meDribble.pause(true); meCarry?.setHold(1); console.info('[1V1-MOVE] the pump ended the dribble'); }   // hoops-gather (owner 2026-11-17)   // hoops-gather: the pump keeps the ball (a pick-up still reading is taken now)
    meAnimTree.beat('bball_pump_fake', { fadeSec: 0.06 });
    SoundKit.play('whoosh', { pitch: 1.3, volume: 0.25 });
    // hoops-p09: he leaves his feet when he is flying at you (closing out, or already in the air); a man sitting back does not bite. No roll
    const pumpRead = moveReadOn() ? readTheMan(foeManRead(null)) : null;
    const bit = !!defPos && foeStunSec === 0 && !foeFloored && distXZ(me.root.position, defPos) <= PUMP_BITE_RANGE
      && (pumpRead ? pumpRead.why === 'committed' || pumpRead.why === 'offBalance'
        : roll() < PUMP_BITE_CHANCE);   // dice-off: hoops.moveReadOn 0
    if (bit) {
      foeStunSec = PUMP_BITE_STUN;
      foeAnimTree.beat('bball_block_reach');
      if (contact?.isReady) contact.hop('foe', JUMP_VY);
      SoundKit.play('whoosh', { pitch: 0.9, volume: 0.4 });
    }
    putHud(ctx, { shotType: '', shotMeterT: 0 });
    bannerFlash(ctx, bit ? 'BIT THE PUMP!' : 'PUMP FAKE', 500);
    if (bit) micBite();   // THE MIC
    console.info(`[1V1-MOVE] pump fake bit ${bit}`);
  }

  // ── HOOPS-MOVE-KIT-B (2026-09-08): M4–M6's path (the seal) and M6 (the pivot) ──────────────────────────────────────
  /** The POST-UP: L1/LT held with a body to back down inside the post band seals him — the BACK to the basket (the chest
   *  turned away, slewed), the authored seal HELD, and the stick becomes a slow back-down / a shuffle along the lane
   *  (postWish) instead of a drive. Swing the stick ACROSS the body and it is a quick spin off his shoulder (M6). */
  function updatePost(ctx: ModeContext, dt: number, mx: number, my: number, defPos: Vector3 | null): boolean {
    // THE 2K PRO STICK: L2 over a step-back dribble is the MODIFIER, not the plant — the plant zeroed the hop every frame and
    // read the left stick as a pivot (measured: "stepback" then "reverse pivot" on the same L2 hold)
    if (stepbackWindow > 0) return false;
    const mayPlant = driftPress.mayPlant(!!meSlot.intent.brace, true);   // lane/touch-fix-1: the plant zeroed a drift's speed on its own frame
    const plant = mayPlant && !!meSlot.intent.brace && carrying && !shooting && !dunking && !finish && !gather;
    // HOOPS-MOVE-KIT-B M9: L1 is PLANT YOUR FOOT. With a body to back down inside the band it is the post seal (M4–M6);
    // anywhere else it is TRIPLE THREAT — the feet stop and the stick swung across turns you on the planted foot (a front
    // pivot opens to the stick; swung across AND back it is a reverse pivot, through your own back). No travel either way.
    const want = plant && canPostUp(me.root.position, RIM_FLOOR, defPos);
    if (plant && !want) {
      if (posting) { posting = false; meAnimTree.releaseHold(); }
      if (meDribble.vel.length() < PIVOT_MAX_SPEED && spinCooldown <= 0) {
        const pv = pivotFrom(mx, -my, me.root.rotation.y);
        if (pv) { startSpin(ctx, defPos, pv.side, pv); return true; }
      }
      meDribble.vel.scaleInPlace(0);   // the plant foot is down: a triple-threat body does not drift
      return true;
    }
    if (want && !posting) latStart('post', 'post');   // CO-3: the post-up hold starts this frame
    if (want !== posting) {
      posting = want;
      if (posting) { meAnimTree.hold('bball_post_up', { fadeSec: 0.12 }); SoundKit.play('whoosh', { pitch: 0.7, volume: 0.2 }); console.info('[1V1-MOVE] post up'); }
      else meAnimTree.releaseHold();
    }
    if (!posting) return false;
    // the stick swung across the body out of the seal is the QUICK SPIN (M6)
    // the quick spin is read against the LANE (the post's own facing), not the body's transient yaw: through the turn-around
    // into the seal the live yaw sweeps past perpendicular, and a stick held straight at the rim read as fully lateral
    // there — every back-down fired a spin one frame in (measured). And a seal that has not settled cannot spin out of
    // itself yet.
    const seal = postYaw(me.root.position, RIM_FLOOR);
    const settled = Math.abs(Math.atan2(Math.sin(me.root.rotation.y - seal), Math.cos(me.root.rotation.y - seal))) < 0.6;
    const side = postSpinSide(mx, -my, seal);
    if (settled && side && spinCooldown <= 0) { startSpin(ctx, defPos, side); return true; }
    const yaw = slewYaw(me.root.rotation.y, seal, FACE_RIM_RATE, dt);
    face(me.root, yaw); meDribble.setFacing(yaw);
    const toRim = RIM_FLOOR.subtract(me.root.position); toRim.y = 0; toRim.normalize();
    const wish = postWish(mx, -my, toRim);
    // the movement layer keeps ramping toward the stick while the seal holds it to a back-down — let go of L1 at full
    // stick and the stored 6 m/s would fire the body out of the post on the frame. The seal IS the velocity.
    meDribble.vel.copyFrom(wish);
    driveBody('me', me.root, wish, dt);
    return true;
  }
  /** M6: the SPIN. The foot plants on his side and the body swings a full turn around it (an eased, monotonic pivot — never
   *  a snap) while the root ARCS around that foot and carries out the far side on the exit line; the exit hands the drive
   *  its speed back, so the move ends IN a finish rather than in a standstill. */
  function startSpin(ctx: ModeContext, defPos: Vector3 | null, side?: 'left' | 'right', pivotRead?: { side: 'left' | 'right'; reverse: boolean }): void {
    if (spin || shooting || dunking || finish || gather) return;
    // M9: a PIVOT is the same machinery with a shorter sweep and NO travel — the planted foot never moves
    const plan = pivotRead ? planPivot(me.root.position, me.root.rotation.y, pivotRead.side, pivotRead.reverse)
      : planSpin(me.root.position, me.root.rotation.y, RIM_FLOOR, defPos, side);
    spin = { plan, t: 0, beat: !!pivotRead };   // a pivot has no shoulder-clear beat: nobody was beaten
    spinSide = side ?? null;   // lane/ai-defender: the spin's habit key
    // H2b (plan §4.16): the pivot plays its v2 at real speed, named by the FREE foot — planPivot keeps the pivot foot opposite the turn
    // on a front pivot (the turn's side steps) and on the turn's side on a reverse (the other foot steps). The capture that stood in for
    // bball_pivot ran 2.6× real with its own hip yaw on top of the root's turn.
    spinClip = pivotRead ? `bball_pivot_v2_${pivotFreeFoot(pivotRead.side, pivotRead.reverse)}` : spinClipFor(meCarry, me.animator);   // hoops-moves: the left-hand spin's own body
    spinCooldown = SPIN_COOLDOWN_SEC;
    if (posting) { posting = false; }
    // HOOPS MOTION phase 4b (plan §4.14, U7/U19): the SPIN's ball is its pull — the start hand palms it at the hips, lets it go on the exit
    // side, the other hand catches it (the hand change the decode asks for) — a path the carry plays through the turn (the spin branch
    // ticks it). It was parked (update(0, 0, false)) and gathered to the hand it was in. The PIVOT keeps its held ball (§4.16).
    const pulled = !pivotRead && requestMove(meHost(), { move: 'spin', decide: { kind: 'none' }, clip: null, path: 'spin' }).ball !== 'none';
    if (!pulled) {
      meCarry?.update(0, 0, false);   // the ball comes into the hands for the turn (the clip holds it at the chest)
      if (!ball.parent) gatherBallToHand(ball, me.skeleton, meCarry?.handBone ?? hoopsHand(me));
    }
    const clipSec = me.animator.durationOf(spinClip) ?? plan.sec;
    meAnimTree.beat(spinClip, { holdEnd: true, fadeSec: 0.06, speedRatio: clipSec / plan.sec });
    SoundKit.play('whoosh', { pitch: pivotRead ? 0.95 : 1.25, volume: pivotRead ? 0.2 : 0.35 });
    if (pivotRead) bannerFlash(ctx, pivotRead.reverse ? 'REVERSE PIVOT' : 'PIVOT', 400);
    console.info(`[1V1-MOVE] ${pivotRead ? (pivotRead.reverse ? 'reverse pivot' : 'front pivot') : 'spin'} ${plan.side} yaw ${plan.yaw0.toFixed(2)} sweep ${(plan.sweep * 180 / Math.PI).toFixed(0)}°`);
  }
  /** lane/improve-hoops-2 phase 4d (hoops/oneRule spinShotCutsHalf): a shot pressed in the spin's second half ends it where the body is —
   *  facing as it faces now, the exit's speed handed back as at the spin's own end — so the shot starts this frame. */
  function cutSpin(): void {
    if (!spin) return;
    const yaw = spinYaw(spin.plan, Math.min(spin.t, spin.plan.sec));
    face(me.root, yaw); meDribble.setFacing(yaw);
    meDribble.vel.copyFrom(spin.plan.exit.scale(SPIN_EXIT_SPEED));
    console.info(`[1V1-MOVE] spin cut by the shot at ${(spin.t / spin.plan.sec).toFixed(2)}`);
    spin = null;
    meAnimTree.release();
  }
  function stepSpin(ctx: ModeContext, dt: number): void {
    if (!spin) return;
    spin.t += dt;
    const t = Math.min(spin.t, spin.plan.sec);
    const target = spinPos(spin.plan, t);
    const to = new Vector3(target.x - me.root.position.x, 0, target.z - me.root.position.z);
    driveBody('me', me.root, dt > 1e-4 ? to.scale(1 / dt) : to, dt);   // the arc as a velocity: physics and the kinematic path agree
    face(me.root, spinYaw(spin.plan, t));
    if (!spin.beat && t >= spin.plan.sec * SPIN_BEAT_K) {
      spin.beat = true;
      ctx.feel?.impact?.(0.22); ctx.juice.shake(0.05, 90);
      SoundKit.play('whoosh', { pitch: 0.85, volume: 0.45 });
      const inReach = foeStunSec === 0 && !foeFloored && Vector3.Distance(me.root.position, foe.root.position) <= SPIN_TRIGGER_RANGE + 0.5;
      const key = habitKey('spin', spinSide);
      const beaten = inReach && !habitReadsKey(key);   // lane/ai-defender: a spin he has seen too often is read — he stays with it
      if (inReach) habits.note(key);
      if (beaten) { foeStunSec = SPIN_STUN_SEC; foeAnimTree.beat('bball_contact_react', { fadeSec: 0.06 }); }
      bannerFlash(ctx, beaten ? 'SPIN — BLOW BY!' : 'SPIN!', 500);
      console.info(`[1V1-MOVE] spin shoulder clear beaten ${beaten}`);
    }
    if (spin.t < spin.plan.sec) return;
    // H2b (plan §4.14): NO END SNAP — the body is where the planted sweep left it, and the step-out (≤ 135°) is the loop's own turn
    // toward the exit run below; a pivot (no step-out) lands on its exit as it always did
    const exitYaw = spin.plan.stepOut ? spinYaw(spin.plan, spin.plan.sec) : Math.atan2(spin.plan.exit.x, spin.plan.exit.z);
    face(me.root, exitYaw);
    meDribble.setFacing(exitYaw);
    if (spin.plan.stepOut) meDribble.turnTo(Math.atan2(spin.plan.exit.x, spin.plan.exit.z));   // H2b: the step-out, turned on the way out
    // M6 the spin comes out INTO the drive; M9 a pivot is a turn in place — it hands nothing back, the feet are still set
    meDribble.vel.copyFrom(spinClip === 'bball_pivot' ? new Vector3(0, 0, 0) : spin.plan.exit.scale(SPIN_EXIT_SPEED));
    spin = null;
    meAnimTree.release();
    // "SPIN MOVE GATHERS" — the spin used to DEAD-END here: it finished, spinCooldown armed, and the
    // player had to start a fresh shot input, which is the exact opposite of a chain. The exit is already
    // squared at the rim with the feet under me, so it flows straight into the gather: the spin becomes a
    // chain link that sets your feet rather than a move you recover from.
    if (gathersIntoShot('spin')) {
      chain = pushChain('spin', chain, handle);
      spinGather = SPIN_GATHER_SEC;
      console.info(`[1V1-HANDLE] spin gathers — chain ${chain.length}, window ${SPIN_GATHER_SEC}s`);
    }
  }

  /** M2: a hard hit on the floor READS on the body that took it (the solver already bleeds the runner's momentum) — never on
   *  a body the dunk's own bump is handling, never on a floored one, never on a body inside a held beat (the follow-through,
   *  a reach: a react cut the held follow-through, measured). */
  function hardHit(ctx: ModeContext, attacker: string, victim: string, closing: number): void {
    // OV75-2: a brush under the speed gate is silent, and the same pair is quiet for HARD_HIT_DEBOUNCE_MS after a hit
    if (dunking || closing < HARD_CONTACT_SPEED) return;
    if (!hardHitGate.accept(attacker, victim, performance.now())) return;
    SoundKit.play('impact', { pitch: 1.0, volume: 0.3 });
    ctx.feel?.impact?.(0.25);
    let react = false;
    const varied = resolveContactReaction(attacker === 'me' ? me.root.position : foe.root.position, victim === 'me' ? me.root.position : foe.root.position, victim === 'me' ? me.root.rotation.y : foe.root.rotation.y, closing, HARD_CONTACT_SPEED);
    const reactClip = varied ? varied.baseClip : 'bball_contact_react';
    if (victim === 'foe' && foeStunSec === 0 && !foeFloored && !foeAnimTree.busy) { foeAnimTree.beat(reactClip, { fadeSec: 0.06 }); foeContactReact?.trigger(varied); react = true; }
    else if (victim === 'me' && meStunSec === 0 && !shooting && !finish && !gather && meShotWin === 'none' && !meAnimTree.busy) { meAnimTree.beat(reactClip, { fadeSec: 0.06 }); meContactReact?.trigger(varied); react = true; }
    ctx.juice.shake(0.05, 80);
    console.info(`[1V1-CONTACT] hard ${attacker} → ${victim} ${closing.toFixed(1)} m/s react ${react}`);
  }
  /** M2: the bodies meet in the flight — hit-stop micro (the flight clock freezes with the clips), the thud, the shove or
   *  the knockdown. CONTACT you feel before the iron, not a make% number. */
  function driveBump(ctx: ModeContext, c: DriveContest, floorHim: boolean, banner: boolean): void {
    // WHAT KIND of dunk the contact makes this. The distinction decides whether the victim is pulled into
    // the animation at all: a late-sliding body is a shoulder you went THROUGH and dragging him under the
    // rim would read as a teleport, while a SET body is a man you went OVER.
    const kind = dunkKindFor({ strength01: c.strength01, set: c.set, present: true });
    ctx.juice.hitStop(contactHitStopMs(kind));
    ctx.juice.shake(kind === 'body_bag' ? 0.13 : 0.08, kind === 'body_bag' ? 150 : 110);
    ctx.feel.impact(kind === 'body_bag' ? 0.5 : 0.3);
    SoundKit.play('impact', { pitch: kind === 'body_bag' ? 0.82 : 0.95, volume: kind === 'body_bag' ? 0.7 : 0.55 });
    EffectsKit.burst(ctx.scene, foe.root.position.add(new Vector3(0, 1.0, 0)), 'dust');

    if (isContactDunk(kind) && !foeFloored) {
      // CHEST TO CHEST. bumpShove pushed him off the drive line, so by the flush he was somewhere else and
      // the slam landed beside a bystander — the one thing "chest to chest dunked on" is not. He is planted
      // BETWEEN me and the ring, squared at me, and held there through the flight; the fall comes at the
      // flush (posterVictim below), after the ball is through, which is the order those things happen in.
      const plant = posterPlant(RIM_FLOOR, me.root.position);
      if (contact?.isReady) contact.setAirborne('foe', false);
      foe.root.position.copyFrom(plant.spot);
      face(foe.root, plant.faceYaw);
      foeStunSec = Math.max(foeStunSec, 1.2);
      foeAnimTree.beat('bball_hand_up', { holdEnd: true, fadeSec: 0.05 });   // he is CONTESTING it, arms up
      posterVictim = { kind, released: false, plant: plant.spot.clone(), fall: posterFall(RIM_FLOOR, plant.spot, kind), reacted: false };   // SHOWTIME: and he rides the flight from here
      console.info(`[1V1-CONTACT] ${kind} — victim planted chest to chest at ${plant.spot.z.toFixed(2)}`);
    } else {
      const shove = bumpShove(c);
      if (floorHim) {
        foeStunSec = 1.4; foeFloored = true;
        foeAnimTree.beat(SPORT_CLIP.karateKnockdown, { settleTo: { clip: 'karate_floor_hold' } });
      SoundKit.play('thud', { volume: 0.8 });   // a body hits the floor; a floor does not ring
      } else if (!foeFloored) {
        foeStunSec = Math.max(foeStunSec, 0.35);
        foeAnimTree.beat('bball_contact_react', { fadeSec: 0.06 });
      }
      if (contact?.isReady) contact.shove('foe', shove); else foe.root.position.addInPlace(shove.scale(0.16));
      console.info(`[1V1-CONTACT] drive bump ${kind} strength ${c.strength01.toFixed(2)} set ${c.set} floor ${floorHim} shove ${shove.length().toFixed(1)}`);
    }
    if (banner) bannerFlash(ctx, contactBanner(kind), kind === 'body_bag' ? 1100 : 500);
  }

  /** The victim of a contact dunk goes down at the FLUSH, not at the bump — the ball is through first. */
  function posterVictimRelease(ctx: ModeContext): void {
    if (!posterVictim || posterVictim.released) return;
    posterVictim.released = true;
    const fall = posterFall(RIM_FLOOR, foe.root.position, posterVictim.kind);
    foeFloored = true;
    foeStunSec = posterVictim.kind === 'body_bag' ? 2.1 : 1.5;
    foeAnimTree.beat(SPORT_CLIP.karateKnockdown, { settleTo: { clip: 'karate_floor_hold' } });
      SoundKit.play('thud', { volume: 0.8 });   // a body hits the floor; a floor does not ring
    if (contact?.isReady) contact.shove('foe', fall); else foe.root.position.addInPlace(fall.scale(0.16));
    EffectsKit.burst(ctx.scene, foe.root.position.add(new Vector3(0, 0.3, 0)), 'dust');
    SoundKit.play('crowdCheer', { volume: 0.7 });
    console.info(`[1V1-CONTACT] ${posterVictim.kind} victim goes down, fall ${fall.length().toFixed(1)}`);
    posterVictim = null;
    victimSlide = fall.lengthSquared() > 1e-4 ? { dir: fall.clone().normalize(), left: VICTIM_SLIDE.dist } : null;   // DUNK-FANATIC: he goes down AND clears my landing
  }

  // ── A+ P0 CONTACT-lite (PM brief ONEVONE-A-PLUS-P0, 2026-09-06) ─────────────────────────────────────────────────
  // The dunk contest's CONTACT orchestra is the ceiling; 1v1 takes the lite cut: one make punch, one miss clank.
  // No hang slowMo (1v1 has no hang latch), no FOV gather, no land settle, no trail phases.
  /** The dunk make's flush frame: hit-stop, shake, white-gold flash, ONE slam thud, and the hoop answers. Latched once per attempt. */
  function contactPunch(ctx: ModeContext): void {
    if (contactLatch) return;
    contactLatch = true;
    ctx.juice.hitStop(70);
    ctx.juice.shake(0.12, 140);
    ctx.juice.flash('#fff6dd', 120);
    SoundKit.play('impact', { pitch: 0.7, volume: 0.8 });
    hoopJuice?.punch();
    console.info('[1V1-JUICE] dunk contact punch');
  }
  /** The dunk miss / stuff: a light metallic clank with a small feel hit — never the make's punch, never HoopJuice. */
  function missClank(ctx: ModeContext): void {
    hoopJuice?.graze();   // hoops detail pass: the miss rattles the iron and the net (no flash)
    ctx.feel.impact(0.4);
    SoundKit.play('impact', { pitch: 1.35, volume: 0.45 });
    console.info('[1V1-JUICE] dunk miss clank');
  }

  function releaseJumper(ctx: ModeContext, quality: ShotQuality): void {
    meCarry?.settlePickUp();   // hoops-gather G1: a pick-up still waiting for the bounce is taken before the ball leaves (no-op with it off)
    shooting = false;
    if (plantWeightOn() && phase6AudioAllowed('onevone')) {
      const g = SoundKit.phase6Graph();
      if (g) p6PlantSynth.play(g.ctx, g.sfx, { surface: resolveCourtSurface(ctx.location), grade: 'good', speed01: 0.65, kind: 'takeoff', actorId: '1v1-me' });
    }
    myJumperQuality = quality;   // HOOPS-10PHASE-2 phase 9: kept past the release for the make's own camera pulse
    box.fga++;   // IMPROVE (2026-10-06) #4: every release is an attempt (a blocked one too)
    perfT.timed++; if (quality === 'perfect' || quality === 'good') perfT.greens++;   // lane/perf-grade: a release inside the window is on time
    pips = pushPip(pips, quality); putHud(ctx, { shotPips: pips });   // IMPROVE (2026-10-06) #10: the timing bias, on the HUD
    const pctMod = currentShot?.pctMod ?? 1;
    // D3: the contest at the RELEASE (a hand up, a contest jump, the body) bites the make chance itself
    const foeDist = distXZ(me.root.position, foe.root.position);
    const foeFacing = facingCos(foe.root.rotation.y, foe.root.position, me.root.position);
    const foeUp = foeHandUp || foeBlockJumpAge <= HAND_UP_SEC;
    // hoops-p02: ONE CONTEST MODEL (hoops/contest) — the rival's release reads the same; the old sum behind hoops.oneContestOn
    // PASS-1: both reads now live in hoops/shotReport ('oneMyJumper'), moved verbatim — the same numbers
    const rep = shotReport({ site: 'oneMyJumper', shooter: me.root.position, defender: foeStunSec > 0 ? null : foe.root.position, out: foeStunSec > 0 || foeFloored,
      body: { dist: foeDist, facingCos: foeFacing, handUp: foeHandUp, jumpAge: foeBlockJumpAge, closeMps: closingSpeed(foe.root.position, foeVelLast, me.root.position), sideK: isJumpShot(currentShot?.style ?? 'jumper') ? contestSideK(frontCosOf(me.root.position, RIM_FLOOR, foe.root.position)) : undefined } });   // lane/game-shots: a jump shot's sideK (1 with hoops.shotOddsOn 0)
    shotContest = rep.contest;
    const oldContest = rep.oldContest;
    // HOOPS-MOVE-KIT-B M5: the shielding shoulder is between him and the ball — the hand that gets there is worth less
    if (currentShot?.style === 'hook') shotContest = hookShield(shotContest);
    shotContest = ratedFinishContest(shotContest, currentShot?.style ?? 'jumper', rated.tuning);   // hoops-builder: the Finishing rating (1 at 50)
    if (evoC.on && foeStunSec === 0 && !foeFloored) {   // lane/hoops-powers: his guard (MIRROR SKIN, TITAN SHELL, his form) and my FAST TWITCH / TITAN SHELL finish
      const fd = distXZ(foe.root.position, me.root.position), fc = frontCosOf(me.root.position, RIM_FLOOR, foe.root.position);
      const g = evoC.guardAdd([{ id: 'foe', distToShooter: fd, distToRim: distXZ(foe.root.position, RIM_FLOOR) }]);
      if (g.pulledOut) evoC.countered('foe', POWERS.titanShell.counterName);
      shotContest = Math.min(1, shotContest + g.add);
      if (!isJumpShot(currentShot?.style ?? 'jumper')) {
        const fk = evoC.finishK('me', distXZ(me.root.position, RIM_FLOOR), { dist: fd, frontCos: fc, speed: Math.hypot(foeVelLast.x, foeVelLast.z) });
        shotContest = Math.max(0, Math.min(1, shotContest * fk.k)); if (fk.walled) evoC.countered('me', POWERS.fastTwitch.counterName);
      }
    }
    // M12: CALLED GLASS — R1 held inside the band routes the ball through the square, and a bank from there is a real edge
    if (!banked && meSlot.intent.glass && inBankBand(me.root.position, RIM_FLOOR, BOARD_NORMAL)) banked = bankPoint(me.root.position, RIM, BOARD_NORMAL);
    if (banked) console.info(`[1V1-MOVE] called glass at ${banked.x.toFixed(2)}, ${banked.y.toFixed(2)}, ${banked.z.toFixed(2)}`);
    // HOOPS-10PHASE-2 phase 3: fatigue reads the same "how gassed" signal the posture layer already does (the turbo tank
    // run down) — not a new stat, just the make chance now listening to it too.
    const meFatigue01 = Math.max(0, 1 - turbo.t01);
    const pct = fatiguePct(contestedPct(SHOT_QUALITY_PCT[quality] * pctMod * mbus.multiplier(), shotContest), meFatigue01) + (banked ? BANK_PCT_BONUS : 0);
    arcPoints = isThree(me.root.position, RIM) ? 3 : 2;
    arcLabel = currentShot?.label ?? 'SHOT';
    shotMiss = {
      quality01: quality === 'perfect' ? 0.95 : quality === 'early' || quality === 'late' ? 0.55 : 0.2,
      short: (quality === 'early' ? 0.8 : quality === 'late' ? -0.8 : quality === 'brick' ? 0.3 : 0) + shotContest * 0.7,
      lateral: quality === 'brick' ? (Math.random() < 0.5 ? -0.7 : 0.7) : 0,
    };
    // hoops-p09 ONE RULEBOOK: the release decides (core/SharedShot) — inside the green it goes in, outside it misses, the contest at the
    // release and the distance narrow the green; the grade's rate and the ring's draw behind hoops.skillShotOn 0
    const skillV = skillShotOn() ? heroSkillVerdict(quality, shotMeter.offsetSec, { style: currentShot?.style ?? 'jumper', meterHalfSec: shotMeter.greenHalfSec, releaseContest: shotContest, distM: distXZ(me.root.position, RIM_FLOOR), gatherSec: shotMeter.gatherSec, fatigue01: meFatigue01, momentum: evoMul(), banked: !!banked, ratingGreen: ratedGreenRelease(currentShot?.style ?? 'jumper', rated.tuning) * evoGreenNow, shotGreen: shotTypeGreen(currentShot), odds: '1v1' }) : null;   // lane/game-shots: shotGreen / odds (1 with hoops.shotOddsOn 0)
    if (skillV) console.info(`[1V1-RIM] release ${skillV.why}: ${(shotMeter.offsetSec * 1000).toFixed(0)} ms off, green ±${(skillV.halfSec * 1000).toFixed(0)} ms → ${skillV.made ? 'IN' : 'out'}`);
    const verdict = skillV ? rimFromRelease(RIM, flatFrom(me.root.position), skillV.made, skillV.closeness, shotMiss.quality01, { short: shotMiss.short, lateral: shotMiss.lateral })
      : rimVerdictFor(me.root.position, Math.min(0.98, pct), shotMiss.quality01, shotMiss.short, shotMiss.lateral);   // dice-off: hoops.skillShotOn 0
    const made = verdict.made;
    // D1: the AI's block at the release — a hand up (or a jump) inside range; the ball is knocked LOOSE from the hand
    const blockChance = foeStunSec > 0 || foeFloored ? 0 : aiBlockChance(currentShot?.style ?? 'jumper', foeDist, foeUp, foeVelLast.length() < 1.0);
    // hoops-p02: HIS HAND MEETS MY BALL (hoops/blocks): my release's own arc against his reach on his timed jump — no roll. The old
    // chance is still computed and logged (what the dice would have charged this release), the roll behind hoops.blockDiceOn.
    const aiRead = blockDiceOn() || foeStunSec > 0 || foeFloored ? null : meetsRelease(foeBlocker(foeHandUp, true), ratedRelease(releaseFrom(ballWorld(), 0, currentShot?.style ?? 'jumper'), rated.tuning), RIM, currentShot?.style ?? 'jumper', alteredApex(shotContest));
    console.info(`[1V1-DEF] my release ${currentShot?.style} contest ${shotContest.toFixed(2)} fatigue ${meFatigue01.toFixed(2)} handUp ${foeHandUp} jump ${foeBlockJumpAge <= HAND_UP_SEC} block ${blockChance.toFixed(2)} rim ${distXZ(me.root.position, RIM_FLOOR).toFixed(2)} q ${quality} pct ${pct.toFixed(2)} made ${made} dist ${foeDist.toFixed(2)} oldContest ${oldContest.toFixed(2)} label ${(currentShot?.label ?? '').replace(/\s+/g, '_')} front ${frontCosOf(me.root.position, RIM_FLOOR, foe.root.position).toFixed(2)}${aiRead ? ` geo ${aiRead.hit ? 'HIT' : 'miss'} gap ${aiRead.gap.toFixed(2)} at ${aiRead.t.toFixed(2)} s ball y ${aiRead.at.y.toFixed(2)} reach ${aiRead.reachTop.toFixed(2)} jumpAge ${foeBlockJumpAge === Infinity ? 'none' : foeBlockJumpAge.toFixed(2)}` : ''}`);
    if (aiRead ? aiRead.hit : blockChance > 0 && roll() < blockChance) { blockedShot(ctx, aiRead ? v3(deflect(foeBlocker(foeHandUp, true), aiRead.at, aiRead.t)) : null); return; }
    releaseBall(ball);
    // BIOMECH-HOOPS-WAVE1: release → follow-through until the arc resolves. HOOPS-MOVE-KIT-B: a fade / a hook keeps its
    // OWN window to feet-down (the release stance would stand the lean back up mid-air, which is the shot).
    meShotWin = finish && (finish.plan.style === 'fadeaway' || finish.plan.style === 'hook')
      ? (finish.plan.style === 'fadeaway' ? 'fade' : 'hook') : 'release';
    meShotSec = 0;
    gather = null;   // HOOPS-MOVE-KIT-A M1: a release inside the gather is a rushed shot — the plant stops where it is
    // The jumpshot was HELD by the tree (meter-paced from shot start) up to its release frame (both arms overhead). The
    // authored FOLLOW-THROUGH takes it from there (its first key matches that frame, so the crossfade is a continuation):
    // the wrist snaps, the arms come down the front — and it is HELD as the end pose until the arc resolves (G5). The
    // timed release() it replaces dropped the body into the defensive stance 420 ms in, mid-arc.
    // HOOPS-MOVE-KIT-A M3: a layup / floater lets go FROM ITS OWN CLIP at the top of the hop and rides it to feet-down (it
    // used to cut to the dunk launch clip — a two-arm sweep through a T).
    if (finish) finish.released = true;
    else { const ft = bankLook.followThrough(quality, banked, me.root.position, me.root.rotation.y); meAnimTree.beat(ft, { fadeSec: 0.2 }); console.info(`[1V1-SHOT] follow-through ${meAnimTree.held ?? ft} (${quality})`); }   // hoops-shot-content: a green bank follows through to the glass   // HOOPS-DEPTH S6: an early / late release reads in the body before the rim
    putHud(ctx, { shotType: '', shotMeterT: 0 });
    // SHOT FEEDBACK — 2K tells you WHY at the moment of release, not after
    // the arc resolves. Quality word + contest tag: an early contested
    // fadeaway that rims out was legible as a bad shot before it landed.
    // Before this, only a perfect release said anything at all.
    // HOOPS-DEPTH S5: the contest is read on five tiers with the number it charged (contestTag), not CONTESTED / WIDE OPEN / nothing
    const tag = contestTag(shotContest) + (banked ? ' — OFF THE GLASS' : '');
    if (quality === 'perfect') {
      SoundKit.play('uiTick', { pitch: 1.5, volume: 0.4 });
      SoundKit.play('crowdCheer', { volume: 0.35 });
      ctx.feel?.impact?.(0.2);
      bannerFlash(ctx, `GREEN!${tag}`, 700);
      ctx.camDirector.pulse(0.3, 0.35);
    } else if (quality === 'early') {
      bannerFlash(ctx, `EARLY${tag}`, 700);
    } else if (quality === 'late') {
      bannerFlash(ctx, `LATE${tag}`, 700);
    } else if (quality === 'brick') {
      bannerFlash(ctx, `WAY LATE${tag}`, 800);
    } else { const g = releaseGradeLabel(quality, shotMeter.offsetSec, shotMeter.greenHalfSec); if (g) bannerFlash(ctx, `${g}${tag}`, 700); }   // lane/hoops-shot-core: SLIGHTLY EARLY / LATE (ms) — the grade's own words, odds unchanged
    if (!made) swing('miss');
    // What this shot earned, handed to the iron when the arc gets there. EARLY is rushed — short, off the
    // front. LATE is long, off the back. A brick sprays laterally. A hand in the face pushes it short on
    // top of whatever the timing did, which is why a contested miss comes back at you.
    carrying = false;
    activeRimPlayKind = verdict.play.kind;
    ballReleaseBlender.begin((currentShot?.style ?? 'jumper') === 'layup' ? 'layup' : 'jumper', ball.getAbsolutePosition(), 0.6, 0.55, 0.25); ballReleaseBlender.follow(ctx.scene, ball, [me]);
    arc.start(ball.getAbsolutePosition(), RIM, made, currentShot?.style ?? 'jumper', alteredApex(shotContest), banked, verdict.play);   // Phase 8: a bank rattles, rolls, or goes in and out like any shot — the glass is the route, not the verdict   // D3: a strong contest ALTERS the release; M12: the glass; RIM PLAY (a bank keeps its glass leg)
    // O2: the shot is up — the rival SEALS me (the box-out between me and the rim, his chest on me) until the ball comes down
    if (foeStunSec === 0 && !foeFloored && distXZ(foe.root.position, RIM_FLOOR) < BOX_OUT_RANGE) { foeBrain?.boxOut(me.root.position); foeSealing = true; console.info('[1V1-OFF] box out (the rival seals me)'); }
  }

  // ── HOOPS-MOVE-KIT-A amendment: the DEFENSE contest package (D1–D3) ────────────────────────────────────────────────
  function clearDefense(): void {
    bumpAge = Infinity; foeBlockJumpAge = Infinity; foeBlockAt = -1; foeDunkFlight = null;
    if (foeHandUp) { foeHandUp = false; foeAnimTree.releaseHold(); }
    if (meHandUp) { meHandUp = false; meAnimTree.releaseHold(); }
    contact?.setAirborne('foe', false);
  }
  /**
   * A MOVE HAPPENED — one door for every handle move, so the chain is always correct.
   *
   * Street Vol 2's signature is that moves chain: the second one starts before the first has finished,
   * and three together read as a highlight rather than three inputs. 2K's half is that none of it is
   * free — you must own the move, you must be inside the window, and you cannot repeat one.
   *
   * The ankles are decided HERE rather than at the crossover, because depth is the skill: a single
   * crossover should rarely break anyone and a three-deep chain at a real handle should look inevitable.
   */
  /** The defender's ankles, from any move's outcome — doMove's and the stick's alike (Phase 4). */
  function reactToBreak(ctx: ModeContext, outcome: MoveOutcome, moveDir: 'left' | 'right' = 'right', readMs = 0): void {   // H2c: `readMs` — the soft break's stumble beats when the ball crosses (readBeatMs)
    if (outcome.broke === 'none') return;
    const tier = outcome.tier;
    const odds = outcome.odds;

    swing('ankle_break');
    SoundKit.play('impact', { pitch: 0.8, volume: 0.5 });
    SoundKit.play('crowdCheer', { volume: 0.55 });
    EffectsKit.burst(ctx.scene, foe.root.position.add(new Vector3(0, 0.2, 0)), 'dust');
    ctx.setHud({ momentum });

    if (outcome.broke === 'hard') {
      // "ankle breakers" — he goes DOWN, and has to get up. The same floored state the poster dunk uses,
      // so there is one way a body ends up on this floor and one way it comes back.
      foeFloored = true;
      foeStunSec = ANKLE_BREAK_STUN_SEC * 1.8;
      // HE SLIPPED, HE WAS NOT PUNCHED. This played the poster dunk's karate knockdown — a man taking a blow —
      // for a defender whose feet went out from under him going for a ball that was not there. The slip is its
      // own clip now: the foot slides out, the hand reaches back for the floor, and he sits there watching you go.
      foeAnimTree.beat(ANKLE_SLIP_CLIP, { settleTo: { clip: 'karate_floor_hold' } });
      SoundKit.play('thud', { volume: 0.8 });   // a body hits the floor; a floor does not ring
      ctx.feel?.impact?.(0.55);
      ctx.juice.shake(0.09, 140);
      bannerFlash(ctx, 'ANKLES!', 1100);
      bigPlayHere(ctx, 'ankles');   // lane/cam-impact: the ankle-breaker that drops him
      micAnkles('down');   // THE MIC
      console.info(`[1V1-HANDLE] HARD ankle break, chain ${chain.length} handle ${handle}`);
    } else {
      foeStunSec = ANKLE_BREAK_STUN_SEC;
      { const stumble = (): void => { if (!foeFloored) foeAnimTree.beat(ANKLE_STUMBLE_CLIP); }; if (readMs > 16) later(readMs, stumble); else stumble(); }   // …and the softer one is a STUMBLE, not a hit react: he caught it, late (H2c, plan 4f: when the ball crosses, not on the input frame)
      // THE BITE (Phase 6): his feet went with the fake — the root lunges toward the side the ball LEFT, under the stumble
      { const f = meDribble.facing; const right = new Vector3(Math.cos(f), 0, -Math.sin(f)); const bite = right.scale(moveDir === 'right' ? -1 : 1);
        victimSlide = { dir: bite, left: ANKLE_BITE.dist, mps: ANKLE_BITE.mps }; console.info(`[1V1-HANDLE] bite ${moveDir === 'right' ? 'left' : 'right'} ${ANKLE_BITE.dist} m`); }
      ctx.feel?.impact?.(0.35);
      bannerFlash(ctx, tier === 'highlight' ? 'ANKLES!' : "SHOOK 'EM!");
      micAnkles(tier === 'highlight' ? 'big' : 'shook');   // THE MIC
      console.info(`[1V1-HANDLE] ankle break, chain ${chain.length} handle ${handle} odds ${odds.toFixed(2)}`);
    }
  }

  /** `flick`: a left-stick crossover's move (HOOPS MOTION phase 3d, S2 — this is its one beat source): a move with no clip of its own
   *  plays the crossover (flickClip), so the flick always moves the hands. */
  /** HOOPS MOTION phase 4b: this body as the handle renderer sees it (anim/handleMotion) — its carry, its tree's beat, its impulse (forward
   *  along the facing, lateral + toward the athlete's right). */
  /** H2a: the rival as the renderer sees him (his crossover's ball path) — his carry and his tree's beat; no impulse (AttackerBrain moves him). */
  function foeHost(): HandleHost { return { carry: foeCarry, beat: (clip, o) => foeAnimTree.beat(clip, o) }; }
  /** H2c: the geometry the rival's reads take (core/DefenderReact). */
  function defGeo(): DefReadGeometry { return { handler: me.root.position, handlerYaw: me.root.rotation.y, defender: foe.root.position, live: foeStunSec === 0 && !foeFloored }; }
  /** H2c: start the rival's reaction — his mover takes the step (the defence step below), his tree the beat. */
  function defReact(r: DefReaction | null): void {
    if (!r || foeFloored) return;
    foeReact = r;
    const clip = reactClip(r, sideOfVector(foe.root.rotation.y, r.dir));   // the lunge's side: the athlete's side he steps to
    if (clip) foeAnimTree.beat(clip, { fadeSec: 0.06 });
    console.info(`[1V1-DEF] react ${r.kind}${r.tune.dist > 0 ? ` ${r.tune.dist} m` : ''}${clip ? ` → ${clip}` : ''}`);
  }
  /** hoops-p09 (one rulebook): what he is doing at my press, in my frame — off balance (in his jump, or in his reach), coming at me,
   *  or moving across me — for a move's read (hoops/rulebook readTheMan). */
  /** lane/ai-defender: THE HABIT READ (hoops.aiHabitReadOn) — at Difficulty.tendencyLean's strength (ROOKIE 0, PRO 0.35, ELITE 0.75 ×
   *  how far over half of my last 6 moves this one is), he is SET for my favourite move: not beaten by it. A man off balance reads nothing. */
  function habitReadsKey(key: string): boolean {
    if (!aiHabitReadOn() || !aiDefenderTier(runTier())) return false;
    const lean = habits.lean(profileFor(runTier()), key);
    if (!readsHabit(lean, roll)) return false;
    console.info(`[1V1-DEF] habit read ${key} (lean ${lean.toFixed(2)} over ${habits.size} moves)`);
    return true;
  }
  function habitRead(man: ManRead, key: string): ManRead {
    if (man.offBalance || foeStunSec > 0 || foeFloored || distXZ(me.root.position, foe.root.position) >= SHAKE_RANGE || !habitReadsKey(key)) return man;
    habitReadNow = true;
    return { ...man, closingMps: 0, lateralMps: 0 };
  }
  function foeManRead(moveSide: 'left' | 'right' | null, habitMove?: string): ManRead {
    if (habitMove) return habitRead(foeManRead(moveSide), habitKey(habitMove, moveSide));   // lane/ai-defender: the habit read on a handle move
    return ratedManRead(manReadFrom(me.root.position, me.root.rotation.y, foe.root.position, foeVelLast, foeBlockJumpAge < JUMP_SEC || foeStealReach.showing, moveSide), rated.tuning);   // hoops-builder: the Handle rating's lean line
  }
  function meHost(): HandleHost {
    return {
      carry: meCarry, flow: meFlow,   // hoops-moves: the combo window (anim/comboFlow)
      beat: (clip, o) => meAnimTree.beat(clip, o),
      // HOOPS-TWO-HAND-CROSS (DR-3): the move REDIRECTS the travel (rotated toward its side, eased over CUT_BLEND_SEC) — it was added
      impulse: (forward, lateral) => { meDribble.redirect(forward, lateral, me.root.rotation.y); },
    };
  }
  /**
   * HOOPS MOTION phase 4b (U14, S6): a SHOT's or a FOOTWORK's gather takes the ball to the RIGHT hand as drawn (hoopsHand) — the palm-to-palm
   * gather, both hands onto it — whichever hand the dribble had it in. With real crossings the dribble is in the left hand half the time,
   * and the jumper gathered there (`meCarry?.handBone`: the carry's hand). A deliberate off-hand finish keeps startFinish's
   * hoopsHand(me, side); a ball that is someone else's (a steal on this frame) or already released is left alone.
   */
  function gatherToShootingHand(): void {
    if ((ball.metadata as { felReleased?: boolean } | undefined)?.felReleased) return;
    const p = ball.parent;
    if (p && p !== findBone(me.skeleton, 'LeftHand')?.getTransformNode() && p !== findBone(me.skeleton, 'RightHand')?.getTransformNode()) return;
    gatherBallToHand(ball, me.skeleton, hoopsHand(me));
  }
  /** `cutSide`: the left-stick reversal's (plan §3.4 — the ball's end side for a crossing pick, the same-hand twin when the ball is there). */
  function doMove(ctx: ModeContext, move: HandleMove, dirHint?: 'left' | 'right', flick = false, cutSide?: 'left' | 'right', variant?: 'slide'): boolean {   // H1: false when the handle refused it   // H2: `variant` 'slide' = the BTB slide   // STICK HANDLE: the stick's side wins over the defender read
    if (deadDribble) return false;   // hoops-gather (owner 2026-11-17): the pump ended the dribble
    // THE DECISION IS SHARED (HandleSystem.resolveHandleMove); what stays here is the RENDERING — this
    // mode's clips, banners and defender. 3v3 renders the same outcome its own way, so a tuning change to
    // the chain or the odds lands in both games instead of one.
    // HOOPS MOTION phase 4b: …and the rendering of the MOVE is one module for both modes (anim/handleMotion): the decision below runs first,
    // once, on this frame; then the clip, the ball's path (the carry's runMove — the ball crosses now: 3a measured it drawn on the right
    // 99–100 % of every R-stick handle) and the impulse, signed by the move (U18 — THE BODY GOES WITH THE BALL: it went away from him).
    const turboMove = !!meSlot.intent.sprint;   // MOVE PACE: on the turbo the move SNAPS (1.25× real — H2, was 1.35× — and a shorter fade)
    const lastMove = chain.last;   // H2: the double moves read the move before this one
    // lane/ai-defender: the side this move takes the body (the habit's key), read before the request — the decision can run after it
    const habitSide = moveSideFor(meHost(), { move, hint: dirHint, cutSide, path: move === 'steezo_roll' ? 'momentum_btb' : undefined }); habitReadNow = false;
    const r = requestMove(meHost(), {
      move, hint: dirHint, cutSide, flick, turbo: turboMove, impulse: variant !== 'slide',   // H2: the slide's body is its hop (below), not the impulse
      path: move === 'steezo_roll' ? 'momentum_btb' : undefined,   // the roll's wrap here; the spin that follows it (startSpin) is its pull back
      decide: { kind: 'resolve', run: () => resolveHandleMove(move, chain, handle, {
        present: foeStunSec <= 0 && !foeFloored,
        closing: foeVelLast.length() > 1.4 && facingCos(foe.root.rotation.y, foe.root.position, me.root.position) > 0,
        set: foeVelLast.length() < 0.6,
        within: distXZ(me.root.position, foe.root.position) < SHAKE_RANGE,
        man: foeManRead(moveSideFor(meHost(), { move, hint: dirHint, cutSide, path: move === 'steezo_roll' ? 'momentum_btb' : undefined }), move),   // hoops-p09: the read, not the roll   // lane/ai-defender: `move` — his read of my favourite move
      }, roll, MOVES_UNLOCKED_GATE) },   // H2: owned at the unlock gate, priced at the player's handle
      clipFor: variant === 'slide' ? (d) => `bball_btb_slide_${d}` : undefined,
    });
    if (!r.owned || !r.outcome) return false;        // not in my hands yet — the gate IS the upgrade
    const outcome = r.outcome;
    chain = outcome.chain;
    if (foeStunSec <= 0 && !foeFloored && possession === 'mine') habits.note(habitKey(move, habitSide));   // lane/ai-defender: the habit book (every move he could see, a repeat too)
    { const dbl = !outcome.restarted ? doubleMoveOf(lastMove, move) : null; if (dbl) { bannerFlash(ctx, dbl.label, 700); console.info(`[1V1-HANDLE] double move ${dbl.id} (${lastMove} → ${move}, chain ${chain.length})`); } }   // H2: the double moves
    if (variant === 'slide') {   // H2 THE BTB SLIDE: the body hops sideways the way the ball went, the chest kept on him (a space move)
      const toRimL = RIM_FLOOR.subtract(me.root.position); toRimL.y = 0;
      meDribble.slide(r.endHand, toRimL.x, toRimL.z, turboMove);
      console.info(`[1V1-HANDLE] btb slide ${r.endHand} at ${meDribble.vel.length().toFixed(1)} m/s`);
    }

    // THE MOVE ITSELF. Everything below renders what the move DID — the banner, the defender, the chain — and
    // nothing rendered the move: the tree's one crossover state (hardwired to `bball_crossover_left`) was the
    // body for all twelve of them. (Phase 4b: the side is the ball's END side — a crossing move's is the other hand, whatever the
    // defender read says; phase 3's `sideAwayFrom` named the clip and the ball went nowhere.)
    const moveDir: 'left' | 'right' = r.clipDir;
    // …but THE BITE keeps its phase-3 side (4b review F3): reactToBreak's ANKLE_BITE slide is gameplay, and plan §3.7 keeps it where it was —
    // the side the call site named, else away from him (sideAwayFrom), NOT the ball's end hand (that flipped the defender's lunge on a
    // reversal cut away from him and on every hesi / momentum cross with no side of its own)
    const biteDir: 'left' | 'right' = dirHint ?? sideAwayFrom(me.root.position, me.root.rotation.y, foe.root.position);
    console.info(`[1V1-HANDLE] move ${move} ${moveDir} → ${r.clip ?? 'mode-owned'} rate ${moveRate(turboMove).toFixed(2)} (chain ${chain.length}, handle ${handle})${r.twin ? ` (same-hand twin ${r.rendered})` : ''} ball ${r.ball} ${r.startHand[0].toUpperCase()}→${r.endHand[0].toUpperCase()}`);

    // OFF THE HEAD is the only move where the ball leaves your hands, so it resolves HERE rather than
    // through the ankle-break roll below. Everything else in this vocabulary is a decision about a chain;
    // this one is a decision about the ball, and it can lose it.
    if (move === 'off_the_head' && carrying && foeStunSec === 0 && !foeFloored) {
      const odds = offTheHeadOdds({
        handle,
        dist: distXZ(me.root.position, foe.root.position),
        facingCos: facingCos(foe.root.rotation.y, foe.root.position, me.root.position),
        defenderSpeed: foeVelLast.length(),
      });
      SoundKit.play('whoosh', { pitch: 1.35, volume: 0.4 });
      // hoops-p09: it comes off clean when the odds are on your side (≥ 0.5: in range, square to you, not moving fast), else it is lost
      const clean = moveReadOn() ? odds >= 0.5
        : odds > 0 && roll() < odds;   // dice-off: hoops.moveReadOn 0
      if (clean) {
        // off him and back to me: he is cooked, and the crowd knows
        foeStunSec = Math.max(foeStunSec, 0.8);
        foeAnimTree.beat('bball_contact_react');
        SoundKit.play('impact', { pitch: 1.2, volume: 0.55 });
        SoundKit.play('crowdCheer', { volume: 0.8 });
        EffectsKit.burst(ctx.scene, foe.root.position.add(new Vector3(0, 1.5, 0)), 'sparks');
        ctx.feel?.impact?.(0.5);
        ctx.juice.shake(0.1, 150);
        swing('ankle_break');
        bannerFlash(ctx, 'OFF THE HEAD!', 1100);
        micAnkles('big');   // THE MIC: off his head and back — the ankles call is the one that fits
        console.info(`[1V1-HANDLE] off the head — CLEAN (odds ${odds.toFixed(2)})`);
      } else {
        // it did not come back. The ball is loose BEHIND him, which is the worst place for you.
        const dir = offTheHeadLoose(me.root.position, foe.root.position);
        const from = ballWorld().clone();
        releaseBall(ball); carrying = false;
        launchLoose(from, new Vector3(dir.x * 5.5, 1.2, dir.z * 5.5));
        board = { age: 0, contestedCalled: false, shooter: 'mine' };
        SoundKit.play('miss');
        bannerFlash(ctx, 'OFF THE HEAD — LOST IT', 1000);
        micStolen(false);   // THE MIC: I lost it; he did not take it
        console.info(`[1V1-HANDLE] off the head — MISSED (odds ${odds.toFixed(2)})`);
      }
      return true;
    }

    if (outcome.restarted) {
      if (process.env.NODE_ENV === 'development') console.info(`[1V1-HANDLE] ${move} out of window — new chain`);
      return true;
    }
    // THE BODY GOES WHERE THE MOVE SAYS. One shot, never a per-frame scale (that compounds into a
    // teleport — same reason the jab burst is written the way it is). Phase 4b: applied by the renderer above (requestMove's impulse,
    // impulseFor — signed by the move, U18), where this block applied moveImpulse away from him.
    if (r.impulse) console.info(`[1V1-HANDLE] impulse ${move} forward ${r.impulse.forward.toFixed(1)} lateral ${r.impulse.lateral.toFixed(1)} (${r.impulse.lateral >= 0 ? 'right' : 'left'})`);
    const tier = outcome.tier;
    if (process.env.NODE_ENV === 'development') console.info(`[1V1-HANDLE] move ${move} chain ${chain.length} (${tier})`);
    if (tier !== 'single') {
      SoundKit.play('whoosh', { pitch: 1.1 + chain.length * 0.12, volume: 0.35 });
      ctx.feel?.impact?.(0.08 * chain.length);
    }
    reactToBreak(ctx, outcome, biteDir, r.ball === 'started' ? readBeatMs(meCarry?.move) : 0);
    // H2c (owner decision 3): the read that did NOT break him still moves him — a look and a small real effect (core/DefenderReact)
    if (outcome.broke === 'none') {
      if (habitReadNow) defReact(shadeToward(defGeo(), r.endHand));   // lane/ai-defender: he READ it — he slides with the ball, he does not bite
      else if (lungesOn(move)) defReact(lungeFor(defGeo(), move, biteDir));
      else if (move === 'yoyo') defReact(shadeToward(defGeo(), r.endHand));
      else if (move === 'hesi') defReact(standUpOn(defGeo(), foeCloseMemory));
    }
    return true;
  }

  /** The two bodies as the loose ball sees them: a jumper reaches higher, a floored body cannot reach at all. */
  function reboundBodies(): BodyRef[] {
    return [
      {
        id: 'me', pos: me.root.position, radius: 0.34,
        reachY: 2.15 + (myJumpAge !== Infinity ? 0.4 : 0) + (performance.now() < footstoolUntil ? FOOTSTOOL.reachAdd : 0),   // HOOPS KINETIC: the footstool's shoulders
        boxingOut: meSlot.intent.brace ?? false,
        unavailable: meFloored || meStunSec > 0,
      },
      {
        id: 'foe', pos: foe.root.position, radius: 0.34,
        reachY: 2.15 + (foeBlockJumpAge !== Infinity ? 0.4 : 0),
        boxingOut: foeSealing,
        unavailable: foeFloored || foeStunSec > 0,
      },
    ];
  }

  /**
   * THE LIVE BOARD — the ball is off the iron and in play, and whoever gets to it comes down with it.
   *
   * This is the difference between a rebound and a result. The ball bounces off bodies on its way
   * down, a seal is worth real position because the sealed body is physically further from the ball,
   * and a hot ball in traffic can squirt loose and keep the board alive. BRACE still matters — but it
   * matters by putting you where the ball is, not by adding to a roll.
   *
   * boardRace is kept as the stall guard: if the ball somehow settles untouched, the mode must still
   * hand out a possession rather than sit there.
   */
  function liveBoard(ctx: ModeContext, dt: number): void {
    if (!board) return;
    board.age += dt;
    // hoops-play: THE RIVAL GOES AND GETS IT (hoops/boardChase; 3v3's rule) — his chase outranks his seal; null when the knob is off
    foeBrain?.chaseBall(rivalChaseTarget(true, !foeFloored && foeStunSec <= 0, ballSim.pos));
    { const n0 = chaseAround.count; const w = chaseAround.next(dt, board.age, !!foeBrain?.chasing, foe.root.position, ballSim.pos, me.root.position); if (w) foeBrain?.chaseBall(new Vector3(w.x, 0, w.z)); if (chaseAround.count !== n0) console.info(`[1V1-BOARD] chase steps round a body (${chaseAround.count})`); }   // improve-hoops-2 4b (knob hoops.rivalChaseAroundBody): a body across his line, stepped round
    const bodies = reboundBodies();

    // the ball off a chest — a tip is a real event and the crowd should hear it
    const hit = ballVsBodies(ballSim.prevPos as Vector3, ballSim.pos, ballSim.vel, ballSim.radius, bodies);
    if (hit) {
      ballSim.vel.copyFrom(hit.outVel);
      ballSim.pos.copyFrom(hit.contact);
      ball.position.copyFrom(ballSim.pos);
      SoundKit.play('impact', { pitch: 1.1, volume: 0.25 });
      console.info(`[1V1-BOARD] tipped off ${hit.body.id}`);
    }

    // OUT OF PLAY — the REF calls it, reading the handbook. The mode reports the fact (the ball left the
    // floor, and who shot it) and carries out whatever comes back; it does not decide the consequence.
    if (ballOutOfPlay(ballSim.pos, HOOPS_BALL_BOUNDS)) {
      const call = judge('out_of_bounds', {
        offense: possession === 'mine' ? 'me' : 'foe',
        shooter: board.shooter === 'mine' ? 'me' : 'foe',
      });
      board = null; foeBrain?.boxOut(null); foeBrain?.chaseBall(null); foeSealing = false; ballSim.stop(); loose = false;
      console.info(`[1V1-REF] ${call.id} → ${call.ball}`);
      if (call.whistle) SoundKit.play('whistle');
      micWhistle();   // THE MIC
      if (call.ball === 'me') { bannerFlash(ctx, `${call.banner} — YOUR BALL`, 900); resetPositions(); }
      else startDefense(ctx, `${call.banner} — THEIR BALL, DEFEND!`);
      return;
    }

    const r = resolvePickup(ballSim.pos, ballSim.vel, bodies);
    if (r.contested && !board.contestedCalled) { board.contestedCalled = true; bannerFlash(ctx, 'CONTESTED BOARD!', 600); }

    if (r.winner && r.bobbled) {
      // secured but not cleanly — it squirts away and the board is still live
      ballSim.vel.copyFrom(bobbleVelocity(ballSim.vel));
      SoundKit.play('impact', { pitch: 1.3, volume: 0.2 });
      console.info(`[1V1-BOARD] bobbled by ${r.winner.id} — still live`);
      return;
    }

    if (r.winner) { awardBoard(ctx, r.winner.id === 'me' ? 'me' : 'foe', r.contested); return; }

    // stall guard: the ball has settled and nobody went and got it. The log names WHY — which body was
    // where, and whether it was even able to go — because "nobody came down with it" on its own tells
    // you nothing about whether the pursuit is broken or the bodies were legitimately beaten to it.
    if (board.age > 4) {
      const why = bodies.map((x) => {
        const d = Math.hypot(ballSim.pos.x - x.pos.x, ballSim.pos.z - x.pos.z);
        return `${x.id} d=${d.toFixed(2)}${x.unavailable ? ' UNAVAILABLE' : ''}${x.boxingOut ? ' sealing' : ''}`;
      }).join(' · ');
      console.info(`[1V1-BOARD] nobody came down with it (${why}) ball y=${ballSim.pos.y.toFixed(2)} — falling back to the race`);
      board = null; foeBrain?.chaseBall(null);
      boardRace(ctx);
    }
  }

  /**
   * Somebody came down with it.
   *
   * WHOSE miss it was decides what happens next, because those are two different basketball events.
   * Win the board off YOUR OWN miss and it is an offensive rebound: the play does not stop, nobody is
   * teleported to the check, and you can go straight back up — a PUTBACK. Win it off THEIR miss and
   * it is a change of possession, which in a half-court 1v1 means taking it back out.
   *
   * Resetting on every board was what made offensive rebounds worthless: the reward for winning one
   * was the same check-up you would have got for losing it.
   */
  function awardBoard(ctx: ModeContext, who: 'me' | 'foe', contested: boolean): void {
    const shooter = board?.shooter ?? possession;
    const sealed = who === 'me' ? (meSlot.intent.brace ?? false) : foeSealing;
    const ballAt = ballSim.pos.clone();
    board = null;
    foeBrain?.boxOut(null); foeBrain?.chaseBall(null); foeSealing = false;
    ballSim.stop(); loose = false;
    // shooter is the mode's possession wording ('mine' = me, 'defense' = the rival had it)
    const offensive = boardOutcome(who, shooter === 'mine' ? 'me' : 'foe') === 'putback';
    console.info(`[1V1-BOARD] ${who} secures it${contested ? ' (contested)' : ''}${offensive ? ' — OFFENSIVE, play on' : ''}`);

    // HOOPS-10PHASE-2 phase 8: THE TIP-IN. Caught right at/near the rim off your own miss, it goes straight back
    // up in one motion instead of the ordinary putback (which still hands the ball out for a normal
    // dribble/gather/shoot). A missed tip just falls through to the existing putback flow below, unchanged.
    // H2e (owner): THE PUTBACK DUNK — an offensive board at the iron goes straight back up as a slam: mine with R2 held, his half the time
    if (putbackDunkOn({ offensive, atIron: isTipInEligible(ballAt, RIM, true), who, sprintHeld: !!meSlot.intent.sprint, roll })) {
      if (who === 'me') { securePutback(ctx, contested); startDunk(ctx, 'standing', PUTBACK_DUNK); console.info('[1V1-BOARD] PUTBACK DUNK by me'); }
      else { foePutback(ctx, contested); foeDunk(ctx, PUTBACK_DUNK); console.info('[1V1-BOARD] PUTBACK DUNK by the rival'); }
      return;
    }
    if (offensive && isTipInEligible(ballAt, RIM, true)) {
      const contest = contestLevel(who === 'me' ? me.root.position : foe.root.position, who === 'me' ? foe.root.position : me.root.position);
      if (roll() < tipInMakeChance(contest)) {
        const v = netExitVelocity('layup');
        launchLoose(RIM.clone(), new Vector3(v.x, v.y, v.z));
        SoundKit.play('score');
        if (rimNetSfxOn() && phase6AudioAllowed('onevone')) {
          const g = SoundKit.phase6Graph();
          if (g) playRimNetOutcome(g.ctx, g.sfx, 'swish', { strength01: 0.7, dedupKey: '1v1:tipin-swish' });
        } else {
          SoundKit.play('swish', { volume: 0.6 });
        }
        EffectsKit.burst(ctx.scene, RIM, 'net');
        console.info(`[1V1-BOARD] TIP-IN by ${who} contest ${contest.toFixed(2)}`);
        if (who === 'me') {
          whistle.basket(); myScore += evoC.points(2); evoC.play('me', 'make');   // lane/hoops-powers
          box.fga++; box.fgm++;   // IMPROVE (2026-10-06) #4: a tip-in is a shot and a make
          meAnimTree.beat('bball_score_celebrate', { fadeSec: 0.2 });
          ctx.setHud({ score: myScore, momentum });
          bannerFlash(ctx, 'TIP IN!', 900);
          if (checkGameOver(ctx)) return;
          later(700, () => { ctx.setHud({ banner: '' }); resetPositions(); });   // make it, take it — same cadence as every other make
        } else {
          whistle.basket(); foeScore += evoC.points(2); evoC.play('foe', 'make');   // lane/hoops-powers
          foeAnimTree.beat('bball_score_celebrate', { fadeSec: 0.2 });
          ctx.setHud({ foeScore });
          bannerFlash(ctx, 'THEY TIP IT IN', 900);
          if (checkGameOver(ctx)) return;
          later(900, () => { ctx.setHud({ banner: '' }); startDefense(ctx, 'THEIR TIP-IN — DEFEND!'); });
        }
        return;
      }
    }

    if (offensive && who === 'me') { securePutback(ctx, contested); return; }
    if (offensive && who === 'foe') { foePutback(ctx, contested); return; }

    if (who === 'foe') startDefense(ctx, contested ? 'THEY RIP IT AWAY — DEFEND!' : 'THEIR BOARD — DEFEND!');
    else {
      bannerFlash(ctx, contested ? 'YOU RIP IT AWAY — YOUR BALL' : sealed ? 'BOXED OUT — YOUR BOARD' : 'YOUR BOARD');
      resetPositions();
    }
  }

  /** PUTBACK — my own board, my ball, right where I am. No teleport, no check, go straight back up. */
  function securePutback(ctx: ModeContext, contested: boolean): void {
    possessionToken++;
    possession = 'mine'; carrying = true; shooting = false; dunking = false; defPhase = 'over';
    currentShot = null; arc.active = false; myJumpAge = Infinity;
    meShotWin = 'none'; foeShotWin = 'none'; dunkFlight = null; dunkFlush = null;
    if (gather || finish || spin || posting) meAnimTree.release();
    meFootClamper.reset(); ballReleaseBlender.reset(); gather = null; finish = null; spin = null; posting = false; pumpWindow = 0; endDeadDribble(); banked = null; finishFoul = false;
    clearDefense();
    giveBall('me');
    meAnimTree.releaseHold();
    // the body keeps its feet and its heading — it is the same play, still going
    meDribble.setFacing(yawTo(me.root.position, RIM));
    swing('big_make');
    SoundKit.play('crowdCheer', { volume: 0.35 });
    bannerFlash(ctx, contested ? 'RIPS THE BOARD — PUT IT BACK!' : 'OFFENSIVE BOARD — PUT IT BACK!', 900);
    putHud(ctx, { shotType: '', shotMeterT: 0, momentum });   // IMPROVE (2026-10-06) #1 #11
  }

  /** Their offensive board: they keep the possession where they stand and can go straight back up at me. */
  function foePutback(ctx: ModeContext, contested: boolean): void {
    possessionToken++;
    possession = 'defense'; carrying = false; shooting = false; dunking = false; currentShot = null;
    // straight to 'drive', never 'check': they already have the ball at the rim, there is nothing to check up for
    defPhase = 'drive'; kitTheAttacker(); attacker.reset(); nerveTheAttacker(); gatherShown = false; riseShown = false; stepbackShown = false;
    myJumpAge = Infinity; meStunSec = 0; reachCooldown = 0; defContest = 0;
    arc.active = false; meShotWin = 'none'; foeShotWin = 'none';
    if (gather || finish || spin || posting) meAnimTree.release();
    meFootClamper.reset(); ballReleaseBlender.reset(); gather = null; finish = null; spin = null; posting = false; pumpWindow = 0; endDeadDribble(); banked = null; finishFoul = false;
    clearDefense();
    giveBall('foe');
    meAnimTree.releaseHold();
    if (!foeFloored) foeAnimTree.releaseHold();
    SoundKit.play('crowdGroan', { volume: 0.3 });
    bannerFlash(ctx, contested ? 'THEY RIP THE BOARD — CONTEST IT!' : 'THEIR OFFENSIVE BOARD — CONTEST IT!', 900);
    putHud(ctx, { shotType: '', shotMeterT: 0 });   // IMPROVE (2026-10-06) #1 #11: the hint follows the state (tickHint)
  }

  /** The board is a race (both ends): distance names the favourite, BOX OUT is worth a body length, the bounce jitters it. */
  function boardRace(ctx: ModeContext): void {
    const meD = Vector3.Distance(me.root.position, ball.position);
    const foeD = Vector3.Distance(foe.root.position, ball.position);
    const boxing = meSlot.intent.brace ?? false;
    // hoops-p06 (phase 6): no die — the ball's bounce spot, the seal and a jump that is up (hoops/rebound). Knob 0: the release's line, its draw included
    const edge = boardBounceOn()
      ? (boardPick([{ team: 'me', pos: me.root.position, boxing, jumpAge: myJumpAge }, { team: 'foe', pos: foe.root.position, boxing: false, jumpAge: foeBlockJumpAge }],
        loose ? ballSim.pos : ball.getAbsolutePosition(), loose ? ballSim.vel : Vector3.Zero(),
        { boxEdge: BOX_OUT_EDGE, jumpWindowSec: HAND_UP_SEC, shooter: possession === 'mine' ? 'me' : 'foe' }).team === 'me' ? 1 : 0)
      : (foeD - meD) + (boxing ? BOX_OUT_EDGE : 0) + (Math.random() - 0.5) * REBOUND_JITTER;
    if (edge <= 0) startDefense(ctx, possession === 'mine' ? 'THEIR BOARD — DEFEND!' : 'THEIR BOARD — DEFEND AGAIN!');
    else { bannerFlash(ctx, boxing ? 'BOXED OUT — YOUR BOARD' : 'YOUR BOARD'); resetPositions(); }
  }
  /** D2: the AI takes the ball — knocked LOOSE from my hand toward him, the reach on him, the possession follows once it
   *  settles (it used to warp both bodies to the check on the frame). */
  /** `shown`: the reach already showed (#273's tell) — no second beat. */
  function stripBall(ctx: ModeContext, banner: string, shown = false): void {
    if (whistle.dead) return;   // lane/rig-bar-whistle
    SoundKit.play('impact', { pitch: 1.2, volume: 0.35 });
    swing('turnover');
    ctx.setHud({ momentum });
    if (!shown) foeAnimTree.beat('bball_steal_reach', { fadeSec: 0.14 });
    meCarry?.update(0, 0, false);
    const from = ballWorld().clone(); releaseBall(ball);
    const toFoe = foe.root.position.subtract(me.root.position); toFoe.y = 0; toFoe.normalize();
    launchLoose(from, toFoe.scale(1.6).add(new Vector3(0, 1.2, 0)));
    carrying = false;
    bannerFlash(ctx, banner, 900);
    micStolen();   // THE MIC
    console.info(`[1V1-DEF] strip by the ai: ${banner}`);
    later(750, () => startDefense(ctx, 'CHECK UP — DEFEND!'));
  }
  /** lane/hoops-def-tell (#273 T-A): THE AI REACH, WITH A TELL. A steal intent in range starts a reach (one per cooldown, on the
   *  gate roll): the beat plays and it resolves after the tell (core/ReachTell) — move the ball in that window and it misses; a miss
   *  stuns him; a miss through my moving body is the reach-in foul. True when the play ended this frame (the caller returns). */
  function aiReach(ctx: ModeContext, dt: number, wantsSteal: boolean, sealed: boolean): boolean {
    const eligible = carrying && !loose && !shooting && !dunking && !finish && !gather && !sealed;
    const dist = distXZ(me.root.position, foe.root.position);
    const frame = {
      eligible: eligible && foeStunSec === 0 && !foeFloored, inRange: dist < STEAL_RANGE, moveMark: lastStickMoveAt, spinning: spin !== null,
      onHim: dist <= BODY_STANDOFF + 0.25, carrierSpeed: meDribble.vel.length(), foulSpeed: REACH_FOUL_SPEED, roll,
      // hoops-p02: the strip is his hand on my ball (hoops/steals aiStripLands) — reach, my body's shield, the ball off my palm
      handOnBall: stealDiceOn() ? undefined : aiStripLands(foe.root.position, me.root.position, ballWorld(), meBumpAge <= BUMP_STRIP_WINDOW_SEC).lands,
    };
    let out: ReachOutcome | null = null;
    if (foeStealReach.showing) out = foeStealReach.step(dt, frame);
    else if (foeStunSec === 0 && foeReachCooldown === 0 && eligible && wantsSteal && dist < STEAL_RANGE && roll() < aiReachGate()) {
      foeReachCooldown = AI_REACH_COOLDOWN_SEC;
      foeAnimTree.beat('bball_steal_reach', { fadeSec: 0.14 });
      console.info(`[1V1-DEF] ai reach tell at ${dist.toFixed(2)} m`);
      out = foeStealReach.start(meBumpAge <= BUMP_STRIP_WINDOW_SEC, frame);
    }
    if (!out) return false;
    { const sr = aiStripLands(foe.root.position, me.root.position, ballWorld(), meBumpAge <= BUMP_STRIP_WINDOW_SEC);
      console.info(`[1V1-DEF] ai reach resolve ${out} (strip read ${stealDiceOn() ? 'off — the roll' : sr.lands ? 'ON THE BALL' : 'no'} reach ${sr.reach.toFixed(2)} clear ${sr.clear.toFixed(2)} ball y ${sr.ballY.toFixed(2)})`); }
    if (out === 'strip') { stripBall(ctx, 'STRIPPED!', true); return true; }   // D2: the ball goes LOOSE from the hand
    if (out === 'whiff') { foeStunSec = Math.max(foeStunSec, aiReachStunSec()); return false; }
    if (whistle.scored) return false;   // lane/rig-bar-dead: a basket ends the play
    const call = judge('reach_in', { offense: 'me', fouled: 'me' });
    if (call.whistle) SoundKit.play('whistle');
    meCarry?.update(0, 0, false);
    console.info(`[1V1-REF] ${call.id} (their reach on me) → ${call.ball}`);
    bannerFlash(ctx, `${call.banner} — ${call.ball === 'me' ? 'YOUR BALL' : 'THEIR BALL'}`, 900);
    micWhistle();   // THE MIC
    if (call.ball === 'me') resetPositions(); else startDefense(ctx, `${call.banner} — DEFEND!`);
    return true;
  }
  /** lane/hoops-def-tell (#273 T-C): THE ONE BODY SEPARATION, both paths, once per update, never during a dunk (the flight and the
   *  poster ride are the dunk's). Kinematic: the capped push on the roots. Havok: the push as a separating velocity (shove) — never a
   *  teleport (it zeroes velocity: a stall and a pop). True when the bodies touch. With `hoops.bodySepOn` = 0: the release's instant
   *  push on the kinematic path, nothing on Havok — exactly as before. */
  /** lane/hoops-round2 HOP-04: too many hand-checks — the Ref's HAND-CHECK; the handler's side keeps the ball (core/Ref). */
  function handCheckFoul(ctx: ModeContext, by: 'ai' | 'me'): void {
    if (whistle.dead) return;   // lane/rig-bar-whistle
    if (whistle.scored) return;   // lane/rig-bar-dead: a basket ends the play
    const call = judge('hand_check', by === 'ai' ? { offense: 'me', fouled: 'me' } : { offense: 'foe', fouled: 'foe' });
    if (call.whistle) SoundKit.play('whistle');
    console.info(`[1V1-REF] ${call.id} (${by === 'ai' ? 'his hand on me' : 'my hand on him'}) → ${call.ball}`);
    bannerFlash(ctx, `${call.banner} — ${call.ball === 'me' ? 'YOUR BALL' : 'THEIR BALL'}`, 900);
    micWhistle();   // THE MIC
    if (by === 'me') defPhase = 'over';
    if (call.ball === 'me') resetPositions(); else startDefense(ctx, `${call.banner} — DEFEND!`);
  }
  function separate(dt: number): boolean {
    if (!bodySepOn()) return !contact?.isReady && resolveBodyCollision(me.root.position, foe.root.position);
    if (dunking || dt <= 1e-6) return false;
    const sep = separateBodies(me.root.position, foe.root.position, dt);
    if (!sep.touching) return false;
    if (contact?.isReady) { contact.shove('me', sep.pushA.scale(1 / dt)); contact.shove('foe', sep.pushB.scale(1 / dt)); }
    else {
      me.root.position.addInPlace(sep.pushA); foe.root.position.addInPlace(sep.pushB);
      if (possession === 'mine' && carrying && meDribble.vel.lengthSquared() > 9) meBumpAge = 0;   // #273 T-A: a no-Havok contact on my carrier
    }
    return true;
  }
  /** lane/hoops-online SIDE BY SIDE: P2 defending is P2's hands — Square held is the hand up (his contest, the hero's own D3 rule),
   *  Triangle is the block jump (the AI's jump, on his press). The AI's brain is stood down for the game (its stale reads — the
   *  recovery burst, the box-out — must not move a human's body). */
  function sbsDefence(ctx: ModeContext): void {
    if (foeBrain) { foeBrain = null; foeLens = null; }
    const i = foeSlot.intent;
    const can = foeStunSec === 0 && !foeFloored && !foeDunkFlight;
    const want = possession === 'mine' && can && !!i.contest && foeBlockJumpAge === Infinity;
    if (want !== foeHandUp) {
      foeHandUp = want; foeHandUpLeft = want ? 60 : 0;
      if (want) foeAnimTree.hold('bball_hand_up', { fadeSec: 0.14 }); else foeAnimTree.releaseHold();
    }
    if (i.jump && can && foeBlockJumpAge === Infinity) {
      foeBlockJumpAge = 0; foeHandUp = false; foeBlockAt = -1;
      foeAnimTree.beat('bball_block_reach');
      if (contact?.isReady) contact.hop('foe', JUMP_VY);
      console.info('[1V1-SBS] P2 block jump');
    }
    void ctx;
  }
  /** D1/D3: the AI's read on my load — a hand up inside range facing me (the contest), or a block jump timed to the green. */
  function aiContestLoad(ctx: ModeContext, atGather = true): void {
    aiReadPending = false;
    if (h2h()) return;   // lane/hoops-online SIDE BY SIDE: P2 contests with his own hands (sbsDefence)
    // lane/ai-defender (hoops.aiChaseJumpOn): a man stunned or floored at my gather keeps reading the shot — the frame he is back on his
    // feet and in reach he gets his one read (today he never read it again, and came out of the stumble with his hands down)
    const lateReads = !dummyFoe && aiChaseJumpOn() && aiRecoverOn(runTier());
    if (foeStunSec > 0 || foeFloored || dummyFoe) { if (lateReads && shooting) aiReadPending = true; return; }
    const dist = distXZ(me.root.position, foe.root.position);
    const facing = facingCos(foe.root.rotation.y, foe.root.position, me.root.position);
    // lane/ai-defender: THE CHASE-DOWN — a late read in reach of a FINISH, with time left before its release, can be his block jump,
    // timed so the top of it meets the release (the gather's own choice to leave the floor, hoops.aiBlockJumpChance); the hand still has
    // to meet the ball (hoops/blocks). A jumper is not chased down.
    if (!atGather && lateReads && dist <= HAND_UP_RANGE && facing >= HAND_UP_FACING_COS && currentShot && isFinishStyle(currentShot.style)) {
      const nowSec = shotMeter.t * shotMeter.durationSec, relSec = shotMeter.greenCenter01 * shotMeter.durationSec;
      const at = chaseJumpAtSec(nowSec, relSec, true, aiChaseMinLeadSec(), aiBlockLeadSec());
      if (at !== null && roll() < feel('hoops.aiBlockJumpChance', AI_BLOCK_JUMP_CHANCE)) {
        foeBlockAt = at;
        console.info(`[1V1-DEF] ai chase-down jump armed at ${at.toFixed(2)} s (now ${nowSec.toFixed(2)}, release ${relSec.toFixed(2)}) from ${dist.toFixed(2)} m`);
        return;
      }
    }
    const read = aiShotRead(dist, facing, atGather, roll);
    if (atGather) console.info(`[1V1-DEF] ai reads my load at ${dist.toFixed(2)} m facing ${facing.toFixed(2)}: ${read}`);
    if (read === 'pending') { aiReadPending = true; return; }
    if (read === 'block') {
      // hoops-p02: timed to the release it expects, never before it could have read the shot (its reaction by tier — hoops/blocks)
      foeBlockAt = blockDiceOn() ? Math.max(0.05, shotMeter.greenCenter01 * shotMeter.durationSec - 0.15) : aiBlockJumpAtSec(shotMeter.greenCenter01 * shotMeter.durationSec, aiReactMs(runTier()) / 1000);
      console.info(`[1V1-DEF] ai block jump armed at ${foeBlockAt.toFixed(2)} s`);
    } else if (read === 'handUp') {
      foeHandUp = true; foeHandUpLeft = shotMeter.durationSec + 0.6;
      foeAnimTree.hold('bball_hand_up', { fadeSec: atGather ? 0.14 : 0.08 });   // a late closeout snaps the hand up
      console.info(`[1V1-DEF] ai hand up ${atGather ? 'at' : 'LATE, on the closeout, at'} ${dist.toFixed(2)} m`);
    } else if (!atGather) console.info(`[1V1-DEF] ai closed out to ${dist.toFixed(2)} m, no hand`);
    void ctx;
  }
  /** D1: BLOCKED at the release — the ball knocked loose from my hand, low, back the way it came; the follow-through still
   *  goes up (the hands come up empty); the board decides. */
  function blockedShot(ctx: ModeContext, hitVel: Vector3 | null = null): void {   // hoops-p02: `hitVel` — the ball off his hand (hoops/blocks deflect)
    const from = ballWorld().clone(); releaseBall(ball);
    const away = me.root.position.subtract(foe.root.position); away.y = 0; away.normalize();
    launchLoose(from, hitVel ?? away.scale(2.2).add(new Vector3((Math.random() - 0.5) * 1.5, 1.0, 0)));
    carrying = false; gather = null;
    meShotWin = 'release'; meShotSec = 0;
    if (finish) finish.released = true; else meAnimTree.beat('bball_follow_through', { fadeSec: 0.2 });
    swing('miss');
    SoundKit.play('impact', { pitch: 0.75, volume: 0.55 });
    SoundKit.play('crowdGroan', { volume: 0.4 });
    ctx.feel?.impact?.(0.4);
    ctx.juice.shake(0.08, 100);
    putHud(ctx, { shotType: '', shotMeterT: 0, momentum });
    bannerFlash(ctx, foeBlockJumpAge <= HAND_UP_SEC ? 'BLOCKED!' : 'BLOCKED — HAND IN THE SHOT!', 900);
    // THE MIC: sent back — the stands let him hear it, and now and then so does the man who did it
    micSay({ moment: 'game.blocked', priority: 1, crowd: { moment: 'crowd.heckle', n: 1 } });
    if (Math.random() < 0.4) mic?.then({ who: 'foe', moment: 'player.trash.stop' });
    console.info('[1V1-DEF] blocked at the release');
    if (shouldSwatStartLiveBoard(true)) { board = { age: 0, contestedCalled: false, shooter: 'mine' }; } else { later(900, () => boardRace(ctx)); }
  }
  /** D1: the rival THROWS IT DOWN on a lane he has beaten — a real flight (the drive dunk's clock) I can SWAT with a timed
   *  jump inside range while he is in the air; a body in his path is bumped, and floored if he finishes through it. */
  function foeDunk(ctx: ModeContext, force?: HoopsDunk): void {   // H2e: `force` — the putback slam
    defPhase = 'shot'; gatherShown = false; foeShotWin = 'none';
    foeCarry?.update(0, 0, false);
    const toDunkHandF = dunkHandPass(ball, foe.skeleton);   // DUNK MOTION phase 11: his dunking hand too
    const from = foe.root.position.clone();
    const landing = new Vector3(RIM.x, 0, RIM.z + DRIVE_DUNK.landAheadZ);
    const inLane = distXZ(me.root.position, foe.root.position) < 1.5 && meStunSec === 0 && !meFloored;
    const c = contestDrive(from, landing, meStunSec > 0 || meFloored ? null : me.root.position, meDribble.vel, inLane ? 'poster' : 'dunk');
    if (c.bumpK !== null) c.bumpK = driveDunkKFor(c.bumpK, from, RIM, landing, DRIVE_DUNK.resolveK);   // DUNK-FANATIC: the bump on the flight's clock (the eased approach reaches his spot early)
    // PASS-1: the dunk's contest (half his distance read + my grounded hand + a fresh jump) from hoops/shotReport ('oneRivalDunk'), moved verbatim
    const contest = shotReport({ site: 'oneRivalDunk', shooter: foe.root.position, defender: me.root.position,
      ground: { dist: distXZ(me.root.position, foe.root.position), facingCos: facingCos(me.root.rotation.y, me.root.position, foe.root.position), handUp: meHandUp }, jumpAge: myJumpAge }).contest;
    const dunkVF = dunkVerdict(RIM, from, contestedPct(c.pct, contest), contest); let made = dunkVF.made;   // lane/hoops-shot-core: the RING decides the dunk (RimForAll), the rate kept — was `Math.random() < pct`
    let swatted = false, bumped = false, resolved = false;
    defContest = contest;
    // ANIM CLEAN-UP (2026-09-18): the rival's dunk goes through the same picker as mine (it played the one power launch
    // on every drive — the same body, the same clips on the rig, one dunk) — a lateral drive winds a tomahawk / windmill,
    // a straight one flushes, a body in the lane is a poster
    { const toRimF = RIM_FLOOR.subtract(from); toRimF.y = 0; const vF = foeVelLast.clone(); vF.y = 0; const sp = vF.length();
      const lat = sp > 0.1 && toRimF.lengthSquared() > 1e-4 ? Math.min(1, Math.abs(vF.x * toRimF.normalize().z - vF.z * toRimF.x) / sp) : 0;
      const pickedF = force ?? pickHoopsDunk({ speed: Math.max(sp, 4.5), lateral01: lat, contest01: c.contested ? Math.min(1, Math.max(0, 1 - Math.abs(c.lateral))) : 0, poster: inLane, momentum01: 1 - mbus.score01, roll, standing: false });
      foeAnimTree.beat(pickedF.clip, { holdEnd: true, speedRatio: dunkSpeedRatio(pickedF, DRIVE_DUNK.flightMs / 1000) });
      ctx.setHud({ shotType: pickedF.label });
      console.info(`[1V1-DEF] rival dunk ${pickedF.label} (${pickedF.clip})`); }
    contact?.setAirborne('foe', true);
    SoundKit.play('whoosh', { pitch: 0.85 });
    console.info(`[1V1-DEF] rival dunk ${inLane ? 'poster' : 'open'} contest ${contest.toFixed(2)} pct ${contestedPct(c.pct, contest).toFixed(2)} bumpK ${c.bumpK === null ? 'none' : c.bumpK.toFixed(2)}`);
    let flightMs = 0, handShift = 0, freezeMs = 0, slowMs = 0;
    // IMPROVE (2026-10-06) #5: stepped from update() (foeFlightTick) — a pause holds his flight in the air too
    foeFlightTick = (realMs: number): void => {
      const fdt = realMs / 1000;
      let scale = 1;
      if (freezeMs > 0) { freezeMs -= realMs; scale = 0; }
      else if (slowMs > 0) { slowMs -= realMs; scale = BUMP_SLOW; }
      flightMs += realMs * scale;
      toDunkHandF(flightMs / 1000);
      const k = Math.min(1, flightMs / DRIVE_DUNK.flightMs);
      { if (ball.parent && k <= DRIVE_DUNK.resolveK) handShift = stepShift(handShift, handShiftTarget(handForward(from, RIM, foe.root.position, slamPlayBall(ball)?.at ?? dunkBallAt(ball, false)), k, DRIVE_DUNK.resolveK)); const p = driveDunkPos(from, RIM, { x: RIM.x, z: RIM.z + DRIVE_DUNK.landAheadZ }, k, DRIVE_DUNK.resolveK, handShift); foe.root.position.x = p.x; foe.root.position.z = p.z; }   // DUNK-FANATIC
      foe.root.position.y = driveDunkY(k); contact?.holdHeight('foe');   // lane/rig-bar (hoops.heldHeight): drawn at the height set here
      face(foe.root, slewYaw(foe.root.rotation.y, flightYaw(from, foe.root.position, RIM), FACE_RIM_RATE, fdt));
      foeDunkFlight = { k, made: resolved ? made && !swatted : null };
      foeReach?.fly(k, false, false);   // lane/rig-bar: his dunk never hangs
      foeReach?.set(rimReachWeight(k, DRIVE_DUNK.resolveK, swatted));   // HAND AND RIM: his too
      // the SWAT: my fresh jump inside range while he is between the takeoff and the resolve
      // hoops-p02: in the hand read, my hand ON his ball this frame (hoops/blocks), between the takeoff and the resolve
      const mySwat = blockDiceOn() ? null : k >= SWAT_K_FROM && k <= SWAT_K_TO && handOnBall(meBlocker(), dunkBall());
      if (!swatted && !resolved && (mySwat ?? jumpSwats(k, myJumpAge, Math.min(distXZ(me.root.position, foe.root.position), distXZ(me.root.position, ball.getAbsolutePosition()))))) {
        swatted = true; made = false;
        const met = dunkBall().clone(), at = ballWorld().clone(); releaseBall(ball);
        const away = foe.root.position.subtract(me.root.position); away.y = 0; away.normalize();
        launchLoose(at, mySwat ? v3(deflect(meBlocker(), met)) : away.scale(-2.5).add(new Vector3((Math.random() - 0.5) * 2, 1.5, 0)));   // hoops-p02: where my hand hit it
        swing('block'); box.blocks++;   // IMPROVE (2026-10-06) #4
        SoundKit.play('impact', { pitch: 0.7, volume: 0.6 }); SoundKit.play('crowdCheer', { volume: 0.7 });
        ctx.feel?.impact?.(0.5); ctx.juice.hitStop(50); ctx.juice.shake(0.1, 120);
        EffectsKit.burst(ctx.scene, at, 'sparks');
        ctx.setHud({ momentum });
        bannerFlash(ctx, 'REJECTED AT THE RIM!', 1000);
        bigPlayHere(ctx, 'rimBlock');   // lane/cam-impact
        micSay({ moment: 'game.block', priority: 3, side: 0.5, crowd: { moment: 'crowd.erupt', n: 2 } });   // THE MIC: a dunk sent back at the rim
        foeAnimTree.beat('bball_contact_react', { fadeSec: 0.06, holdEnd: true }); ctx.camDirector.pulse(0.8, 0.5);   // DUNK-FANATIC: he takes the hit in the air
        console.info(`[1V1-DEF] swat at k ${k.toFixed(2)} jumpAge ${myJumpAge.toFixed(2)}`);
      }
      // the bump: he goes THROUGH me — the hit, and the floor if he finishes
      if (!bumped && !swatted && c.bumpK !== null && k >= c.bumpK) {
        bumped = true; freezeMs = 45; slowMs = BUMP_SLOW_SEC * 1000;
        ctx.juice.hitStop(45); ctx.juice.shake(0.08, 110); ctx.feel?.impact?.(0.3);
        SoundKit.play('impact', { pitch: 0.95, volume: 0.55 });
        if (made && inLane) { meStunSec = 1.4; meFloored = true; meHandUp = false; meAnimTree.beat(SPORT_CLIP.karateKnockdown, { settleTo: { clip: 'karate_floor_hold' } }); SoundKit.play('thud', { volume: 0.8 }); }
        else if (!meFloored && meStunSec === 0) { meStunSec = Math.max(meStunSec, 0.3); meAnimTree.beat('bball_contact_react', { fadeSec: 0.06 }); meHandUp = false; }
        if (contact?.isReady) contact.shove('me', bumpShove(c)); else me.root.position.addInPlace(bumpShove(c).scale(0.16));
        console.info(`[1V1-DEF] rival dunk bump strength ${c.strength01.toFixed(2)} floorMe ${made && inLane}`);
      }
      if (!resolved && !swatted && k >= DRIVE_DUNK.resolveK) {
        resolved = true;
        const releasePos = dunkBallAt(ball, false).clone(); releaseBall(ball);
        if (made) { dunkFlush = { releasePos, since: 0, kind: inLane ? 'poster' : 'dunk' }; if (inLane) bigPlayHere(ctx, 'poster'); }   // lane/cam-impact: his poster on me is one too
        else { missClank(ctx); launchLoose(releasePos, dunkMissVelocity(dunkVF, from, RIM)); }   // lane/hoops-shot-core: the miss bounces off the iron where the ring's error put it
      }
      if (k < 1) return;
      foeFlightTick = null;   // IMPROVE (2026-10-06) #5
      foeDunkFlight = null; contact?.setAirborne('foe', false); foeReach?.set(0); if (slamReach()) contact?.drive('foe', Vector3.Zero(), 1, 1000);   // hoops.slamReach: as mine
      foeAnimTree.beat(SPORT_CLIP.dunkLandCrouch, { fadeSec: 0.08 });
      if (made && whistle.waves('foe')) { bannerFlash(ctx, 'NO BASKET', 900); console.info('[1V1-REF] no basket: the whistle came first'); return; }
      if (made) {
        whistle.basket(); foeScore += evoC.points(2, true); evoC.play('foe', 'dunk');   // lane/hoops-powers
        SoundKit.play('score', { pitch: 0.9 }); SoundKit.play('crowdGroan', { volume: 0.5 });
        contactPunch(ctx);
        EffectsKit.burst(ctx.scene, RIM, 'net');
        ctx.setHud({ foeScore, banner: inLane ? 'POSTERIZED — THEY THREW IT DOWN ON YOU' : 'THEY THREW IT DOWN' });
        micBucket('them', { moment: 'game.rival.dunk', priority: 2, crowd: { moment: inLane ? 'crowd.erupt' : 'crowd.ooh', n: 2 } });   // THE MIC
        if (checkGameOver(ctx)) return;
        later(meFloored ? 1600 : 1000, () => { ctx.setHud({ banner: '' }); startDefense(ctx, 'MAKE IT, TAKE IT — DEFEND!'); });
      } else {
        if (!swatted) { SoundKit.play('miss'); bannerFlash(ctx, 'THEY RATTLED IT OUT', 800); }
        if (shouldSwatStartLiveBoard(swatted)) { board = { age: 0, contestedCalled: false, shooter: 'defense' }; } else { later(900, () => boardRace(ctx)); }
      }
    };
  }
})();

// HUD fields: foeScore, target, momentum, shotMeterT, shotType, camFollowM
// (dropped — was debug), and NEW turbo (0-100 — render as a small fuel bar
// under the momentum meter).
