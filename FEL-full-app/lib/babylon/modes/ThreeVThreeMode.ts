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
// ThreeVThreeMode v3 — REPLACES the M52 file. The comprehensive upgrade
// (same systems as OneVOne v3, wired for the team game). Everything from
// v2 is kept — body collision on all 15 pairs, ankle-breakers, shot
// variety, TeammateBrain spacing/cuts, pass-to-open-man, assists — plus:
//   THE BALL FLIES — my attempts arc for real (ShotArc): makes drop, misses
//     clang and go live.
//   DRIVE DUNKS — attack the rim hot with turbo and the shot button throws
//     it down; through a parked defender = POSTERIZE (they hit the floor).
//   TURBO — sprint is fuel (drains/regens); HUD shows the tank.
//   BLOCK ON DEFENSE — opponent possessions are now contestable with a
//     timed jump (A) around their release, on top of the positional make%
//     your D already sets. Time it in range and the shot is REJECTED.
//
// BIOMECH-HOOPS-WAVE1 (2026-09-08) — the dunk contest's body control, ported (SPEC-BIOMECH-HOOPS-WAVE1 G1–G6), the
// 1v1's discipline on all six bodies:
//   G2 ONE owner per rig — BasketballAnimTree on every body (the mode played run / idle per frame on all six and cut every
//      hit react to a frame; the carrier ran the empty-handed run; the shot metered on the dunk CROUCH then popped to the
//      jumpshot at the release); the meter now paces the jumpshot to the green, the release flows into the authored
//      follow-through, HELD until the arc resolves (G5), a make celebrates, a knockdown goes to the floor and gets up.
//   G1 defenders keep their chest ON the carrier inside range (they faced their travel); on defense I face the driver;
//      the shooter squares to the rim through the meter and the dunker through the flight; every turn a slew.
//   G3/G6 the drive dunk resolves at the IRON (flush / clank, the land crouch at feet-down); teammate and rival shots FLY
//      (they let go of the ball and it hung in the air until the next possession).
//   G4 a block jump before the driver's release says JUMPED EARLY.
//   The shared Posture Poses layer (anim/PostureLayer) on all six: chest on the rim / the carrier, eyes on the iron / the
//   ball, feet flat in the stances, the dunk's flight windows on the drive dunk.

// HOOPS-MOVE-KIT-A (2026-09-08) — the 1v1's move kit on the team game (SPEC-HOOPS-MOVE-KIT M1–M3, rules in core/HoopsMoves):
//   M1 the squeeze stopped my feet on the frame and the jumpshot rose at speed (the teleport shot) → a moving squeeze is a
//      PULL-UP gather (the plant bleeds the speed on the authored gather clip, the ball into both hands, then the rise; a
//      STEP-BACK under a contest with the stick pulled off the rim), the meter running through the gather.
//   M2 3v3 had NO contact — resolveBodyCollision pushed two circles apart, symmetric, no momentum, no event. Now every pair
//      exchanges momentum along the contact normal with the ContactSystem's severity (resolveBodyContact): a sprint into a
//      set defender bleeds my speed and reads as a hit on him; a foul-speed hit on me in the air is an AND-ONE / the ball
//      back; the drive dunk's contest is a BODY in the flight path (the bump: hit-stop micro, the flight slows, he is shoved
//      or put down at the contact, a set wall is a harder finish).
//   M3 a layup metered on the jumpshot and finished on the dunk launch clip → left / right layup finishes gathered on the
//      side the drive comes from, paced to the green with a real hop; the floater is its own clip on the soft arc.
//   O1–O3 (the second amendment, core/HoopsOffball): one teammate a possession SCREENS my defender (runs to his shoulder,
//      PLANTS on bball_screen_set, rolls if the lane is open or pops), the defender fights over / under it (DefenderBrain
//      navigateAround, over costs speed); on any shot the defenders BOX OUT their man (the seal between him and the rim, the
//      chest on him) while the offense crashes, and the board is a race (boardWinner) instead of a possession change by fiat;
//      every AI body carries one JOB and faces its objective (the dev seam `jobs()` reads them).
//   D1–D3 (the amendment, core/HoopsDefense): the AI puts a hand up on my load or times a block jump to my green and blocks a
//      layup / jumper / dunk at the release (the ball knocked loose); the rival's drive ends in a DUNK when the lane is open —
//      a flight I can SWAT with a timed jump inside range (REJECTED); a hard contact opens the strip window (my X poke inside
//      1.6 m connects; a set defender I bump strips me on his roll, the ball loose, no warp); X HELD is a grounded hand-up
//      that contests the driver's release (and the AI's contests mine), the contest biting the make chance and altering the arc.
import { nerve, standingOf } from '../core/Nerve';
import { PressBuffer } from '../hoops/response/pressBuffer';
import { dunkGatherOn, dunkGatherDone } from '../hoops/response/dunkGather';   // hoops-gather: the drive dunk gathers, then goes up
import { escapeLateSec, trapEscape, trapReadOn, trapSqueezeOn, squeezeStandoffM, squeezeSec, escapeRead3v3On, stepBackRead, lateRunOn, escapeLateCarry } from '../hoops/response/escapeRead';   // hoops-gather G3: escapes read the defenders
import { moveImpulse } from '../core/HandleSystem';   // hoops-gather G3: a crossing escape (a lateral body) in a trap
import { pumpHoldSec, pumpHolding, pumpEndsDribbleOn } from '../hoops/response/pumpHold';   // hoops-gather: the pump keeps the ball while its clip plays   // hoops-p01: the shot press waits out the move (was gameFeel's InputBuffer)
import { tickScuff, scuffPuffScale, scuffVolume, SCUFF_IDLE, type ScuffState } from '../core/ScuffFx';
import { MeshBuilder, Vector3, StandardMaterial, Color3 } from '@babylonjs/core';
import { markShadowMover } from '../scene/ShadowCache';   // trim-3v3: the pass ring is drawn into the phone shadow map as a mover, never baked
import { dressBall } from '../visual/meshyProps';
import type { AbstractMesh, TransformNode, Mesh } from '@babylonjs/core';
import { BasketballAnimTree, chargeBody, FootPlant } from '../anim/basketballTree';
import { MoveLegs } from '../anim/moveLegs';   // H2: the legs keep running under a handle move
import { HipSteer, travelOffOf } from '../anim/hipSteer';   // hoops-p05: on defence the hero's pelvis turns toward his travel
import { MoveDip } from '../anim/moveDip';   // hoops-dip
import { LocoAccent, accentState } from '../anim/locoAccent';   // hoops-dip movement pass
import { HandlerRest } from './handlerRest';   // lane/h3-handler (#312 port): the eyes on the defender, the protect's turn / sink / guard
import { JumperRise } from '../core/JumperHop';   // lane/h3-handler (#314 port): the jump shot's hop timed to the release, the hang
import { passBody } from '../hoops/passBody';   // lane/motion-bar: the thrower's body (anim.cleanClipsOn)
import { FootGlide } from '../anim/footGlide';   // hoops-dip movement pass
import { DrawnFacing } from '../core/DrawnFacing';   // hoops-dip movement pass
import { retreatFrom, shadeToward, lungeFor, lungesOn, standUpOn, reactionWish, stepReaction, reactClip, readBeatMs, type DefReaction, type DefReadGeometry } from '../core/DefenderReact';   // H2c: the defenders read the fakes
import { AiMover, AccelFollower, driveFraction, driveSecFor, AI_SPRINT_X } from '../core/AiMovement';
import { stepStrongHand, STRONG_HAND_IDLE, STRONG_HAND_RETURNS, type StrongHandState } from '../core/StrongHand';
import { PlayerGuardHand, ComboFlow, comboBanner, leftMoveTwins, spinClipFor } from './hoopsFlow';   // hoops-moves (owner 10-20): the outside hand when guarded, the combo window, the left-hand spin
import { stepAiHand, AI_HAND_IDLE, aiHandRangeM, type AiHandState } from '../core/AiBallHand';   // hoops-handle (owner 10-17): the AI handlers' ball hand   // H2d (plan §3.8)
import { hopOnDoubleTap, tapReleaseHeld, skipAvailable, skipAwaySide, planSkipGather, hopThen, hopReleaseOnButtonUp, hopAutoReleaseNow, HOP_AUTO_QUALITY, type DoubleTapRead, type HopRelease } from '../core/FinishFootwork';   // H2e: the double-tap hop, the skip gather
import { familyFromStick, FAMILY_PICK_K, putbackDunkOn, PUTBACK_DUNK, oopCut, ALLEY_OOP, CONTEST_TRICK, contestTricksOn, trickPctFor } from '../core/GameDunks';
import { trickFromFlick, trickWindow, judgeFlick, STICK_TRICK, CONTACT_TRICK_BONUS } from '../core/DunkTrickStick';   // H2 leftovers: the in-air trick stick (1v1's)   // H2e: more dunks   // HOOPS MOTION phase 3b: the AI bodies move with the hero's weight (accel 26 / decel 34), sprint honoured; the scripted drive too
import { mountPostureLayer, type PostureLayer, type PostureFeed } from '../anim/PostureLayer';
import { mountMotionLayers, type MotionMount } from '../anim/motionLayers';   // HOOPS MOTION phase 3c: the dunk pass's motion layers on every body
import { BodyMotion, dynamicPose } from '../core/DynamicPosture';   // the body answers its MOTION, not just its state
import { hoopsPose, HOOPS_INPUT_IDLE, RELEASE_SEC, LAND_SEC, CELEBRATE_SEC, type HoopsPostureInput, type ShotWindow } from '../core/HoopsPosture';
import { slewYaw, yawTo, playFacing, DRIVE_DUNK, driveDunkY } from '../core/Biomech';
import { FLICK_RETRACT_SEC, StickHandleReader, flickDiagMin, stickMoveFor, ownedStickMove, bufferLive, PAUSE_MAX_SEC, SLIDE_MIN_SPACE_M, pausinWanted, sizeUpClip, sizeUpClipFor, STEPBACK_WINDOW_SEC, type StickGesture } from '../core/StickHandle';
import { PressLatencyProbe, pressDevice, pressTable, type PressChannel } from '../core/PressLatency';   // CO-3: the dev-only press→start probe
import type { HoopsDunk } from '../core/HoopsDunks';   // STICK HANDLE (2026-09-17)
import { driveDunkKFor, handForward, handShiftTarget, stepShift, driveDunkPos, hangWanted, hangMayCome, RIM_HANG, rimProtectorJump, rimProtectorSwats, RIM_PROTECT, chestRide, VICTIM_SLIDE, slideStep, type ShowtimeJudge } from '../core/DriveFlight';   // DUNK-FANATIC (2026-09-17): at the iron by the resolve, the rim hang, the rim protector, the chest ride
import { dunkMissVelocity, dunkVerdict, matePct, rimDecidesExact } from '../core/RimForAll';   // lane/hoops-shot-core: everyone on the rim (clankOffRim retired here)
import { startFlush, stepFlush, type FlushState } from '../core/RimFlush';   // DUNK-FANATIC (2026-09-17): the contest's flush on the game's dunks
import { RIM_RADIUS } from '../core/RimPhysics';
import { syncedShotSpeed } from '../core/BallHandling';   // (hoops-shot-content: the release frame of the clip that plays is read in hoops/shotLooks.riseClipFor)
import { refuse } from '../core/Refusal';   // MECHANICS PASS: a press that cannot act is answered
import { type SpawnedCharacter } from '../core/CharacterLibrary';
import { CharacterPipeline } from '../core/characterPipeline';   // suite pass: the sanctioned spawn paths
import { tintGarmentSlot, SLOT_KEYS, applyProportions } from '../core/playerIdentity';   // …and the team jerseys (hoops-builder: + the drawn playing height)
import { playBallWorld, playFrameWorld } from '../core/playFramePoint';   // hoops-builder: the ball on a hero drawn at his playing height, read on the standard frame
import { TODAY_RUN, loadRatedTuning, ratedLog, ratedLookScale, ratedSpeedScale, ratedGreenStart, ratedGreenRelease, ratedFinishContest, ratedStealRange, ratedBlocker, ratedRelease, ratedManRead, type RatedRun } from '../hoops/ratedPlay';   // hoops-builder phase B: the hero's ratings (TODAY_TUNING in a rating-free run)
import { neverBindPose } from '../anim/importSanitizer';
import { installSafePlay, SPORT_CLIP } from '../anim/clipRegistry';
import { VenueKit } from '../visual/VenueKit';
import { applyOceanCourt } from '../visual/CourtSurface';
import { mountVenue, type VenueHandle } from '../core/NexusVenue';  // M74
import { BallSim } from '../core/BallPhysics';
import { FreeThrowLine, ftBody, ftIdleInput, FT_STILL } from '../core/FreeThrowLine';   // hoops-shot-content: free throws (the line's own scene half)
import { BankLook, riseClipFor, gatherClipFor } from '../hoops/shotLooks';   // hoops-shot-content: the step-back's gather and release, the bank's look
import type { GatherKind } from '../core/HoopsMoves';
import { attachBallToHand, dunkBallAt, gatherBallToHand, polishDribbleHand, releaseBall } from '../anim/ballRig';
import { passStartFor, passCatchPoint } from '../hoops/ballHandoff';   // hoops-p05 (phase 5): a teammate's pass leaves from the ball, not from root + 1.2 m
import { rightHandHoops, rightHandBall, hoopsHand, leftDribbleTwins } from '../anim/hoopsHand';   // HOOPS MOTION phase 3: right-handed on screen, every body
import { sideAwayFrom, sideOfVector } from '../anim/athleteSide'; // HOOPS MOTION phase 3: the one visual-side helper (phase 4b: a crossing move's side is its end hand's; the bite's is still sideAwayFrom's)
import { requestMove, sizeUpMoveOf, moveSideFor, type HandleHost } from '../anim/handleMotion';   // HOOPS MOTION phase 4b: one renderer for the handle moves (1v1's too)
import { findBone } from '../anim/boneLookup';
import { mountRimReach, rimReachWeight, type RimReachHandle } from '../anim/rimReach';   // HAND AND RIM (owner, 2026-09-18)
import { isFinishStyle, planDropStep, planShimmyFade, stickAtRim01, POST_DROP_STICK_MIN, SHIMMY_CONTEST_CUT, PUMP_MAX_SEC } from '../core/HoopsMoves';
import { mountBallCarry, type BallCarry } from '../anim/ballCarry';
import { rightHandDunks, dunkHandPass } from '../anim/dunkHand';   // DUNK MOTION phase 11: right-handed game dunks
import { PlayerSlot, LocalInputSource, AISource } from '../core/PlayerSlot';
import { BodyControlSource, MergedControlSource, COURT_BODY } from '@/lib/move/bodyControlSource';   // HOOPS BODY (2026-10-07): 3v3 by body
import { attachNetplay, type NetplayHandle } from '../../net/attach';   // opt-in: ?net=<room> seats a human in the first AI slot
import type { PlayHooks } from '../../net/play';   // lane/online-play: one shared game, up to six humans
import { netRemoteOffence } from '../../net/knobs';   // lane/improve-hoops-2 phase 10: a remote human plays his own offence
import { RemoteButtons, remotePassTarget, type RemotePress } from '../../net/remoteOffence';
import { SideBySide, sideBySideRequested } from '@/lib/hoops/sideBySide';   // lane/hoops-online: two players, one screen (?sbs=1)
import type { Intent } from '../core/PlayerSlot';
import { AgentControlSource } from '../core/AgentControlSource';  // M69: intent play under ?agent=1 (same seam as 1v1)
import { agentBridge } from '../core/AgentBridge';
import { RIM_HEIGHT_M } from '../core/courtDims';
import {
  DribbleController, ShotMeter, DefenderBrain, TeammateBrain, contestLevel, clampToHalfCourt, isThree,
  resolveBodyCollision, checkAnkleBreak, classifyShot, ANKLE_BREAK_STUN_SEC,
  TurboMeter, ShotArc, checkDriveDunk, checkBlock, DUNK_PCT,
  SHOT_QUALITY_PCT, type ShotQuality, type ShotContext, type PostShot, type ShotStyle, BODY_STANDOFF } from '../core/BasketballCore';
import { lockTarget, choosePassType, PassFlight, type PassType, type PassTarget, leadPoint, PASS_SPEED } from '../core/BallHandling';
import { PassGesture, passVariantsOn, variantPicker, variantCall, lobPassSpeedMps, lobPassApexM, bouncePassSpeedMps, type PassPress, type PassVariant, type PassFoe } from '../hoops/passVariants';   // hoops-calls (owner 2026-12-01): hold = lob, double tap = bounce
import { uprightCalloutSpot } from '../ui/uprightCallout';
import { threesDeckOn, threesTouchDeckOn, threesDeckFor, DriftPress, THREES_GLASS_M } from '../ui/threesDeck';   // lane/touch-3v3: the changing 3v3 buttons, the pass fake's button
import { passSwipeOn, passMarkBoostOn } from '../ui/touch2k';   // lane/touch-2k: the touch PASS's swipe, and the pass target said clearly
import { HARD_CONTACT_SPEED, FOUL_CLOSING_SPEED } from '../core/ContactSystem';
import {   // HOOPS-MOVE-KIT-A
  canPostUp, postYaw, postWish, postFadeAway, POST_FADE_STICK_MIN, fadeDrift,   // HOOPS-MOVE-KIT-B (2026-09-08): M4 the fade
  pickHookSide, hookShield,                                                      // M5 the hook
  planSpin, spinYaw, spinPos, spinOffContact, postSpinSide, SPIN_ARM_SEC, SPIN_BEAT_K, SPIN_EXIT_SPEED, SPIN_STUN_SEC, SPIN_TRIGGER_RANGE, SPIN_COOLDOWN_SEC, type SpinPlan,   // M6 the spin
  passFakeBite, passFakeShiftTo, PASS_FAKE_STUN,   // the pass fake (owner, 2026-09-13)
  runningHook, HOOK_ON_ME, isPumpFake, planStepThrough, STEP_THROUGH_SEC, PUMP_BITE_RANGE, PUMP_BITE_CHANCE, PUMP_BITE_STUN,   // wave 2: M7 / M8
  pivotFrom, planPivot, pivotFreeFoot, PIVOT_MAX_SPEED, rimProtected, isReverseFinish, reverseSide,                               // M9 / M10 / M11
  inBankBand, bankPoint, BANK_PCT_BONUS, planHopStep, HOP_RANGE, planEuro, euroSell, euroAvailable, gatherTravel,  // M12 / M13 / M14
  planGather, gatherWish, gatherLabel, stickBack01, STEPBACK_STICK_BACK_MIN, type GatherPlan,
  pickLayupSide, planFinish, finishHopY, finishStride, FINISH_LABEL, type FinishPlan, type FinishStyle,
  contestDrive, bumpShove, BUMP_SLOW, BUMP_SLOW_SEC, type DriveContest, resolveBodyContact, FINISH_CLIP } from '../core/HoopsMoves';
import {   // HOOPS-MOVE-KIT-A amendment (D1–D3): the defense contest package (the 1v1's, on the team game)
  aiBlockChance, aiBumpStrips, jumpSwats, contestedPct, fatiguePct, alteredApex, aiHandsUp, facingCos,
  AI_BLOCK_JUMP_CHANCE, AI_BLOCK_RANGE, BUMP_STRIP_WINDOW_SEC,
  contestTag, aiShotRead,   // HOOPS-DEPTH S5
  SWAT_K_FROM, SWAT_K_TO, HAND_UP_FACING_COS,   // hoops-p02: the swat's flight window, the bump strip's square-up (the hand reads)
} from '../core/HoopsDefense';
import { AiReachTell, aiReachGate, aiReachStunSec, aiReachTellSec, AI_REACH_COOLDOWN_SEC, type ReachOutcome } from '../core/ReachTell';   // lane/hoops-def-tell (#273 T-A): the reach shows before it resolves
import { contactCap } from '../core/BodySeparation';   // lane/hoops-def-tell (#273 T-C): the pair loop's capped push
import { HAND_UP_SEC, distXZ, LAYUP_RANGE, DUNK_RANGE, bodySide } from '../core/BasketballCore';
import { boardWinner, BOX_OUT_RANGE, BOARD_BOX_EDGE, jobObjective, type BoardBody } from '../core/HoopsOffball';   // HOOPS-MOVE-KIT-A O1–O3
import { boardBounceOn, boardPick } from '../hoops/rebound';   // hoops-p06 (1v1/3v3 phase 6): the bounce decides the board race, not a die
import { resolveRim, forcedMissProfile } from '../core/RimPhysics';                               // the miss meets the iron it earned
import { type RimVerdict } from '../core/RimDecides';   // THE RIM DECIDES (Phase 7): the ring's geometry answers the shot
import { planRimPlay, forcedMakeProfile, maybeAirball, rimPlaySuffix, type RimPlay } from '../core/RimPlay';   // RIM PLAY (2026-09-18): the ball's time on the iron
import { judge, isGoaltending, isGoaltendTouch, paintClock, THREE_SECOND_LIMIT, possessionAfterScore, foulAward, type ScoringFormat } from '../core/Ref';         // the rules live in the handbook, not in here
import {
  CHAIN_IDLE, BASELINE_HANDLE, MOVES_UNLOCKED_GATE, doubleMoveOf, moveDisplayName, tickChain, moveFromContext, resolveHandleMove, SHAKE_RANGE,
  ANKLE_STUMBLE_CLIP, ANKLE_SLIP_CLIP, ANKLE_BITE,   // (phase 4b: moveClip / moveImpulse are the renderer's — anim/handleMotion)   // (H2c: the slip, as 1v1's)
  OFF_THE_HEAD_RANGE, offTheHeadOdds, offTheHeadLoose, type ChainState, type HandleMove,
  moveRate, moveFadeSec,   // MOVE PACE
  hasMove, MOVE_HANDLE, type MoveOutcome,   // the stick's snatchback is gated on the same rating doMove gates on
} from '../core/HandleSystem';   // the vocabulary 1v1 had and this mode did not
import {
  THREAT_IDLE, inTripleThreat, isJabInput, jabBiteOdds, canJab, throwJab, tickThreat, jabBurst, JAB_RANGE,
  type ThreatState,
} from '../core/TripleThreat';   // standing still with the ball is not idle — it is threatening
import { inStance, stanceWish } from '../core/DefensiveStance';   // the slide was cosmetic until now
import { MomentumBus } from '../core/MomentumBus';   // Phase 6: the shared Game-Breaker layer
import { PlayerStateMachine } from '../core/PlayerStateMachine';   // HOOPS-10PHASE-2 phase 4: the explicit idle/dribble/gather/shoot/pass/dunk/land state, published read-only
import { heroSwing } from '../core/HoopsSwing';   // finish-release: a play between the sides reports on MY meter by who did it to whom
import {
  dunkKindFor, isContactDunk, posterPlant, posterFall, contactBanner, contactHitStopMs, POSTER_RELEASE_K,
  type ContactDunkKind,
} from '../core/ContactDunk';   // dunked ON, not dunked beside
import { ballVsBodies, resolvePickup, bobbleVelocity, boardOutcome, ballOutOfPlay, HOOPS_BALL_BOUNDS, type BodyRef } from '../core/LooseBall';   // and six bodies contest it
import { isTipInEligible, tipInMakeChance } from '../core/TipIn';   // HOOPS-10PHASE-2 phase 8: the tip-in
import { scramSwitch } from '../core/Matchups';
import { driveStrip } from '../hoops/steals';   // lane/hoops-round2 HOP-01: my poke on their driver reads like 1v1's (no coin)
import { ReactiveDefender } from '../hoops/reaction';   // lane/hoops-round2 HOP-02: their defenders react late by tier (420 / 220 / 120 ms)
import { teamRecovery, aiRecoverBurstX } from '../hoops/aiDefender';   // 3v3 recovery (hoops.aiRecover3v3On)
import { aiReactMs } from '../hoops/reaction';   // hoops-p02: the AI's block jump is never before it could have read my shot
import { blockDiceOn, meetsRelease, releaseFrom, handOnBall, deflect, aiBlockJumpAtSec, type Blocker, type P3 } from '../hoops/blocks';   // hoops-p02 (1v1/3v3 phase 2): the hand meets the ball, for everyone
import { contestFrom, closingSpeed, type ContestBody } from '../hoops/contest';   // hoops-p02: one contest model for every shooter
import { shotReport } from '../hoops/shotReport';   // PASS-1: one shot report — the release sites' contest reads go through it
import { skillShotOn, aiSharedShotOn, greenScaleFor, moveReadOn, readTheMan, manReadFrom, pressFloored, gatherCloseoutOn, isJumpShot, type ManRead } from '../hoops/rulebook';   // hoops-p09: one rulebook (shots, moves, the closeout, the press floor)
import { heroSkillVerdict, rimFromRelease, aiRelease, missShapeFor } from '../core/SharedShot';   // hoops-p09: one shot model for every shooter
import { stealDiceOn, aiStripLands, myStripHandOk, myBumpOpens, driveByHandOk } from '../hoops/steals';   // hoops-p02: the AI's strip is a hand on the ball; hoops-play: mine too
import { spinCutNow } from '../hoops/oneRule';   // lane/improve-hoops-2 phase 4d: one rule for a shot pressed mid-spin
import { TeamDefense, type TeamDEvent } from '../hoops/teamDefense';   // lane/hoops-round2 HOP-03: the switch on a screen and the double team
import { HandCheckPlay } from '../hoops/handCheck';   // lane/hoops-round2 HOP-04: hand-checks, too many = a foul
import { mountContactPoses } from '../hoops/contactPoses';   // lane/hoops-round2 HOP-04: forearm on hip, arm bar, chest in (drawn only)
import { mountAnimPolish, type AnimPolishHandle } from '../anim/animPolish';   // lane/anim-polish (owner 2026-12-07)
import { mountMovingNet, type MovingNetHandle } from '../hoops/courtPhysical';   // lane/hoops-anim: the moving net
import { mountPopGuard, type PopGuardHandle } from '../anim/hoopsAnimFix';   // lane/hoops-anim: the pop guard
import { SoundKit } from '../audio/SoundKit';
import { glassKissSound, driftSound, passThrowClick } from '../audio/hoopsSfx';   // hoops-items: the backboard kiss, the drift's squeak, the quiet throw
import { EffectsKit, applyTrail, type TrailLevel, type AmbientHandle } from '../visual/EffectsKit';
import { steadyPass } from '../anim/steadyPass';
import { retreatFor, closeoutFor, defendRunFor, approachFor, stepRouteOn, setModeSlideSteps, slideStepsOn } from '../anim/basketballTree';
import { TeamOffense3v3, teamOffenseOn, crossesHand } from '../hoops/teamOffense3v3';   // hoops-p03 (1v1/3v3 phase 3): their team offence on bodies
import { KIT_RENDER, type KitMove } from '../hoops/rivalOffense';   // hoops-p03: the handler's kit moves
import { jumperPace, finishPace, jumperFromRiseOn } from '../hoops/releaseTiming';   // hoops-p04: the rival's shot leaves on the clip's release; the hero's rise skips the load
import { riseStartOf, variantFor } from '../anim/opponentMotion';   // hoops-p04; hoops-p05
import { applyInertialBlend } from '../anim/inertialize';   // AF-1: inertial clip transitions, behind the anim.inertial knob (default off)
import { Aware3v3 } from './threevthreeAware';   // lane/h3-aware (#313 H3c): the bodies off the ball watch it, their possession plays both ends, a real D stance
import { MateBall, mateReadOn, RELEASE_ROLL_RIM_M, RELEASE_ROLL_PER_FRAME } from './threevthreeMate';   // lane/h3-aware (#315 H3e): my teammate with the ball reads and plays
/** H2c (dev log): the defender states the stepping pass added or re-routed. */
const H2C_STEP_STATES: ReadonlySet<string> = new Set(['defend_run', 'defend_run_right', 'run', 'closeout']);   // DEFENSE-LOOK (2026-09-17)
import { mountPlayerRing, type PlayerRingHandle } from '../visual/PlayerRing';
import { EvoCourt, readFormPick, formedRun } from '../hoops/evoCourt';   // lane/hoops-powers: the forms, the evolutions and the rule card (one court a run)
import { readRuleCardsPick } from '../hoops/ruleCards';
import { Whistle } from '../hoops/whistle';   // lane/rig-bar-whistle: from the whistle to the hand-over nothing starts, and nobody loses the ball in the air
import { flightYaw } from '../hoops/dunkTurn';   // lane/rig-bar-turn: a dunker keeps looking the way he took off (hoops.dunkNoTurn)
import { evoMomentum, evoSpeed, POWERS } from '../hoops/evolutions';   // PLAYER RING (2026-09-17): stamina at the feet, the creator glyph over the head
import { readPlayerIcon } from '../visual/playerIcon';
import { netExitVelocity, netExitKindOf, netExitMph, type NetExitKind } from '../core/NetExit';   // NET EXIT (2026-09-17)
import { flyFromHere, jabStillOn } from '../hoops/standDunk';   // lane/rig-dunk-release (hoops.standDunkHolds)
import { MATE_DUNK_FROM_M, mateDunkOn, slamLipPace, slamPlayBall, slamReach } from '../hoops/slamOver';   // lane/hoops-p4-fix
import { dunkNetMps, holdSlamBounce, madeBallExit, slamLeftNet } from '../hoops/madeBallWay';   // lane/rig-bar-drop: a dunked ball passes the body under the ring (hoops.madeBallClear)
import { SHOWTIME_FLUSH_K, SHOWTIME_GOOD_K, showtimeAsked, pickShowtime, judgeShowtime, showtimeMeterT, posterRide, SHOWTIME_FLIGHT_MS, SHOWTIME_HANG_FROM, SHOWTIME_HANG_TO, SHOWTIME_HANG_SCALE, SHOWTIME_DEADLINE_K, SHOWTIME_PCT } from '../core/ShowtimeDunk';   // SHOWTIME (2026-09-17)
import type { ParticleSystem } from '@babylonjs/core';   // suite pass: the hot hand's shot trails (the dunk contest's ball trail, on the game)
import { mountHandleFx, type HandleFx } from '../court/mount/handleFx';   // hoops-defense-fx (2026-10-20): the handle's squeak, slap, rumble, punch and ooh
import { mountHoopsCourt, type HoopsCourt } from '../court/mount/hoopsCourt';   // vis-hoops-court (2026-10-14): the broadcast, the scuffs, the dusk and the streetball arena
import { replaySkipOn } from '../core/replaySkip';   // hoops-flow (owner 2026-11-12): any press skips the replay (knob hoops.replaySkipOn)
import { HoopJuice } from '../visual/HoopJuice';   // A+ P0: the hoop answers the make (shared with Dunk / 1v1; Meshy never scaled)
import { mountShotMeter3D, type ShotMeter3DHandle } from '../visual/ShotMeter3D';   // THE SHOT METER (owner, 2026-09-18): the 2K bar beside the shooter's head
import { pickHoopsDunk, dunkSpeedRatio, PAUSIN_DUNK } from '../core/HoopsDunks';
import { selectShot, shotSelectOn, contestSideK, frontCosOf, contestBiteFactor, shotTypeGreen, type Side as ShotSide } from '../hoops/shotSelect';   // lane/game-shots: the 3v3's own knobs (hoops.shotSelect3v3, hoops.shotOdds3v3; shipped 0)
import { comboDunkOn, comboDunkThen, comboDunkPick, gatherEnd } from '../core/ComboFinish';   // hoops-gather G4: the euro / the hop into a dunk
import { PARRY, parryVaultRead, vaultAt, DRIFT, driftRead, ankleBreak, DRIVE_BY, driveByRead, SLIPSTREAM, slipstreamRead, SLING, slingRead, SYNERGY, SynergyGauge, shockVictims } from '../core/HoopsKinetic';
import { CHOKE, CHOKE_RAILS, readChoke, resolveRails, inChokeLane, railRunRead } from '../core/Chokepoint';
import { readCourtLayout } from '../nexus/courtLayout';   // CHOKEPOINT COURT (owner brief, 2026-09-18 — the deferred layout)   // HOOPS KINETIC 3v3 (owner, 2026-09-18): slipstream / sling / synergy + the 1v1's duel reads
import { driveIntent, driveLateral, bodiesMet } from '../core/DriveLine';
import { assertSpawned } from '../core/FrameGuard';
import type { ModeContext, ModeDefinition, HudValue, BodyView } from '../core/ModeHarness';
import type { BodyEvent } from '@/lib/pose/BodyReader';
import { distanceGreenFactor, perfectHud, releaseGradeLabel } from '../core/ShotWindow';   // lane/hoops-shot-core
import { PlayerShotClock, playerShotClockSec } from '../core/ShotClock';   // lane/hoops-shot-core
import { hornCall, overtimeSec, periodLabel, OVERTIME_BALL, OVERTIME_BANNER, OVERTIME_BANNER_MS, THREE_GAME_SEC, threeGameSec, introNamesClock } from './threevthreeOvertime';   // lane/hoops-overtime (NB-3); hoops-flow: the game clock
import { readTier, type Tier } from '../core/Difficulty';   // IMPROVE (2026-10-06) #3: the shared OPPONENT pick
import { hintSwap, hintDeviceFor, type HintDevice } from './onevoneRules';     // IMPROVE (2026-10-06) #7: the 1v1's hint dwell (the urgent lines share its prefixes)
import {   // IMPROVE (2026-10-06): the threevthree items of docs/IMPROVEMENTS-2026-10-05.md, as pure logic
  THREEV_TIER, TEAM_READS, tierForRun, cutOff, kickTarget, openness, catchAndShoot, KICK_READ_FROM_K, KICK_READ_TO_K, SWING_PICK_M,
  rivalPoints, goaltendAward, rivalReleasePct, passPreviewLabel, MARK_COLOR, hintFor, emptyBox, lodFor, type Lod,
} from './threevthreeRules';
import type { FelInput } from '../core/InputBus';
import { DUNK_CONFIG as SHARED_CFG } from './modeConfigs';
import { ModeMic } from '../audio/mic/ModeMic';   // THE MIC (2026-09-24): the court's MC, the sidekick, the crowd and the hoopers, on the mic
import type { MicEvent } from '../audio/mic/MicDirector';
import { dunkStingers } from '../audio/mic/names';
import type { MomentumTier } from '../core/MomentumBus';
import { StickFrame } from '../core/StickFrame';   // lane/move-feel-2: a held stick keeps its court frame
import { loadMarks } from '../core/loadMarks';   // lane/improve-hoops phase 3: the load's stages (logging only)

/** Exported so hoop-alignment-tests can check it against the venue's hoop. */
export const RIM = new Vector3(0, RIM_HEIGHT_M, -0.6);
import { camDunkHoldOn } from '../core/CameraDirector';   // CAM-2 / CAM-4 switches, off by default
import { perfLiveSource } from '@/lib/performance-grade/live';   // lane/perf-grade: the Performance Grade's live tally (read by the HUD chip and the end card)
import { cam2kHighOn } from '../core/HighSidelineCam';
import { CALLOUT_SPOT_BEHIND } from '../premium/juiceStyles';
import { mountFarBeachTrim } from '../hoops/farBeachTrim';
import { phoneTierOf } from '../adventure/world/storyPhonePerf';
/** The rim's point on the floor — what a drive's range is measured against (see the checkDriveDunk call). */
const RIM_FLOOR = new Vector3(RIM.x, 0, RIM.z);
/** HOOPS-MOVE-KIT-B M12: the backboard hangs behind the ring and faces the court (+z). */
const BOARD_NORMAL = new Vector3(0, 0, 1);
const TARGET_SCORE = 21;
/** lane/hoops-powers: the game's base target — the rule card can move it; the closure's own `TARGET_SCORE` is this run's, set at the tip. */
const BASE_TARGET = TARGET_SCORE;
/**
 * Every make is a change of possession — the FIBA 3x3 rule, which is the format 3-on-3 actually plays.
 *
 * DECLARED, because 1v1 runs `make_it_take_it` and the two modes disagreeing about who gets the ball after
 * a bucket used to be an accident of two `later(…, opponentPossession)` calls buried in scoring branches
 * rather than a decision. Changing this line changes the format; nothing else needs touching.
 */
const FORMAT: ScoringFormat = 'alternating';
// FORMAT FIX: was "1pt inside the paint, 2pts anywhere past it" — no shot
// was ever worth 3, and a layup scored LESS than a jumper. "First to 21" is
// the real streetball 2s-and-3s format (matching NBA 2K's stated
// benchmark); this radius sits inside the court's clampToHalfCourt bounds
// (width 8, depth 15) so a real 3 is reachable but not trivial.
//
// The arc is NOT a circle. This was `THREE_POINT_RADIUS = 6.75`, a single flat
// radius — the exact mistake 3PT shipped as its D1 and then fixed, made again
// here because the knowledge lived in ThreePointMode rather than in the shared
// basketball core. The real line is 6.71m in the corners and 7.24m at the top,
// and that difference IS the shot selection: a corner three is the bargain and
// the top of the key is the hard one. isThree() now answers it per angle.
// hoops-flow (owner 2026-11-12): the game clock is threevthreeOvertime's THREE_GAME_SEC (240 s, knob hoops.threeGameSec; it was 90 s here).
/** BIOMECH-HOOPS-WAVE1: the facing slew (rad/s); a defender inside this range keeps his chest on the carrier. */
const FACE_RATE = 10, FACE_RIM_RATE = 6, DEFEND_FACE_RANGE = 6;

interface Body {
  char: SpawnedCharacter; slot: PlayerSlot; drib: DribbleController; stunSec: number;
  /** HOOPS-MOVE-KIT-A M2: this frame's planar velocity (the AI bodies'; the hero's is his dribble controller's live vector). */
  vel: Vector3;
  /** D1: an AI defender's contest jump clock (Infinity on the floor) — kinematic, the body has no Havok capsule here. */
  jumpAge: number;
  /** 2026-09-17: an AI defender's reach is a commitment — this long before he can reach again. */
  reachCooldown: number;
  /** lane/hoops-def-tell (#273 T-A): an AI defender's reach while it shows (made on his first reach). */
  reach?: AiReachTell;
  /** O1–O3: the AI brain (its job / screen / box-out readouts); null for the hero. */
  brain: TeammateBrain | DefenderBrain | null;
  /** O1: the screen clip is held on this body. */
  screenHeld: boolean;
  // BIOMECH-HOOPS-WAVE1: the one animation owner, the Posture Poses layer and the hoops window it reads
  tree: BasketballAnimTree; posture: { layer: PostureLayer; dispose(): void } | null; bio: HoopsPostureInput;
  /** HOOPS MOTION phase 3c: the motion layers (the drag, the side lean; the hinge mounted after the carries) */
  layers: MotionMount | null;
  floored: boolean; shotWin: ShotWindow; shotSec: number; landSec: number; celebrateSec: number; speed01: number;
  /** DYNAMIC POSTURE: this body's own motion tracker. Per body, because an acceleration only means 'braking' or
   *  'turning' once it is resolved in the frame of the body that felt it — six bodies, six frames. */
  motion: BodyMotion;
  /** HOOPS MOTION phase 3b: an AI body's movement (its brain's wish reached at the hero's accel 26 / decel 34; null for the hero, whose
   *  dribble controller is his), and every body's plant-and-cut foot pin (FootPlant, as 1v1's hero had alone). */
  mover: AiMover | null; plant: FootPlant | null; wasPlanting: boolean;
  /** H2c: a defender's read of a fake (core/DefenderReact) — his mover takes the step for its beat. */
  react?: DefReaction | null;
  /** IMPROVE (2026-10-06) #14: the body layers' level of detail (threevthreeRules.lodFor), the skinned mesh the frustum test reads,
   *  and the posture feed kept for the far body's off frames. */
  lod: Lod; lodMesh: AbstractMesh | null; feedKept: PostureFeed | null; feedOdd: boolean;
}

/** IMPROVE (2026-10-06) #1: their possession carried on by a swing — the receiver is the new ball-handler. */
interface SwingCatch { receiver: Body }

export const ThreeVThreeMode: ModeDefinition = (() => {
  // The same squeeze buffer 1v1 got (2026-09-20): a shot press made during a spin, a dunk or a finish waits 400 ms
  // for the body to free up instead of being dropped on the frame it arrived. 3v3 needs it more, not less — there is
  // a defender on you and two teammates moving, so the window where you are NOT mid-animation is smaller.
  // hoops-p01 (measured): a flat 400 ms died inside a spin (a tap 0.1 s in waits ~0.55 s) — the buffer now lives through the lock, then
  // 220 ms after it clears (BUFFER_AFTER_CLEAR_MS, the right stick's rule; hoops/response/pressBuffer)
  const shotBuffer = new PressBuffer();
  let steadyOff: (() => void) | null = null;   // lane/hoops-steps-2 (anim/steadyPass)
  let threeVenue: VenueHandle | null = null;  // M74
  let farBeach: ReturnType<typeof mountFarBeachTrim> | null = null;   // lane/switch-on-2
  let ctx0: ModeContext | null = null;        // O2: the HUD from the box-out helper
  let me: Body;
  let mates: Body[] = [];
  let foes: Body[] = [];
  let ball: AbstractMesh, ballSim: BallSim;
  let localSource: LocalInputSource;
  // CO-3 (HOOPS-CONTROLS-OPT): press→start per action and device, dev only — read it with __FEL_DEV__.hoopsLatency or scene.metadata.hoopsLatency
  const latency = process.env.NODE_ENV === 'development' ? new PressLatencyProbe() : null;
  function latStart(channel: PressChannel, action: string): void {
    const s = latency?.start(channel, action, performance.now());
    if (s) console.info(`[3V3-LAT] ${s.action} ${s.device} ${s.frames} frames ${s.ms.toFixed(0)} ms`);
  }
  let bodyCtl: BodyControlSource | null = null;   // HOOPS BODY: the body's half of the hero's source (teammates stay AI)
  /** Null unless ?net=<room>. One AI seat becomes a remote player. */
  let net: NetplayHandle | null = null;
  let netSeatTaken = false;
  let netMates = 0;   // lane/online-play: the teammates spawned so far (their seat keys, mate0 / mate1)
  // lane/improve-hoops-2 phase 10 (knob net.remoteOffence): A REMOTE HUMAN PLAYS HIS OWN OFFENCE — his body's passes and shots come off
  // his own buttons (lib/net/remoteOffence), read once a frame as press edges; an empty or dropped seat is the AI, as before
  const remoteButtons = new Map<Body, RemoteButtons>();
  let remoteFrame = new Map<Body, RemotePress>();
  /** A human on this AI body's seat, playing its offence himself (never the hero; never without shared play or with the knob off). */
  /** lane/hoops-online SIDE BY SIDE: null unless ?sbs=1 (lib/hoops/sideBySide). P2 plays foe0 — the man who guards the hero — with
   *  the same human offence a remote player gets (his feet, his passes, his shots off his own buttons); his two team-mates stay AI. */
  let sbs: SideBySide | null = null;
  let sbsBody: Body | null = null;
  const h2h = (): boolean => !!sbs?.headToHead && !!sbsBody;
  const humanOffence = (b: Body): boolean => b !== me && ((h2h() && b === sbsBody) || (!!net?.play.enabled && netRemoteOffence() && net.seatIsHuman(b.slot.id)));
  const NO_PRESS: RemotePress = { pass: false, shot: false, shotHeld: false };
  /** Once a frame: every human body's press edges (the stream repeats a lost packet's input, so levels would double-fire). */
  function readRemote(): void {
    if (!h2h() && (!net?.play.enabled || !netRemoteOffence())) { if (remoteFrame.size) remoteFrame = new Map(); return; }
    const next = new Map<Body, RemotePress>();
    for (const b of [...mates, ...foes]) {
      let rb = remoteButtons.get(b); if (!rb) remoteButtons.set(b, (rb = new RemoteButtons()));
      if (humanOffence(b)) next.set(b, rb.read(b.slot.intent)); else rb.reset();
    }
    remoteFrame = next;
  }
  const pressOf = (b: Body): RemotePress => remoteFrame.get(b) ?? NO_PRESS;
  /** lane/online-play: what the shared game (lib/net/play.ts) needs from this mode. */
  const netHooks: PlayHooks = {
    cast: () => (bodiesAll.length === 6 && ball ? { bodies: bodiesAll.map((b) => b.char.root), loose: [ball] } : null),
    localIntent: (dt) => { me.slot.poll(dt); return me.slot.intent; },
    takeOver: (score, _why, hud, ctx) => {   // the page that ran the game left: carry on from a check-up, the score and the clock as they stood
      myScore = score.mine; foeScore = score.theirs;
      if (typeof hud.time === 'number') timeLeft = Math.max(1, hud.time);
      putHud(ctx, { score: myScore, foeScore, time: Math.ceil(timeLeft) });
      resetPossession(true);
    },
    scores: () => ({ mine: myScore, theirs: foeScore }),
  };
  let agentCtl: AgentControlSource | null = null;   // M69: the hero slot's source under ?agent=1; null for human play
  let shotMeter: ShotMeter;
  let turbo: TurboMeter;
  // HOOPS KINETIC 3v3 (owner, 2026-09-18): the SLIPSTREAM behind a mate carrier, the SLING-PASS at a sprint, the SYNERGY
  // gauge the team fills together (assists / steals / drifts / blocks / dunks) and its 15 s OVERDRIVE; the 1v1's drift,
  // parry-vault and drive-by ported onto the driver
  const synergy = new SynergyGauge();
  const driftPress = new DriftPress();   // lane/touch-3v3 (hoops.threesDeck): the L2 press a drift used does not plant
  let ltHeld = false, driftCool = 0, slipping = false, slingPass = false, meBurstLeft = 0, synHud = -1, odHud = -1, slipCalloutAt = -1e9;
  let vault: { from: Vector3; dir: Vector3; t: number } | null = null;
  const mateBurst = [0, 0];
  // CHOKEPOINT COURT (?choke=1): rails flank the lane and wings close the corners; bodies resolve out of them after the
  // court's own clamp; a run along a rail is a RAIL RUN (faster); drafting inside the lane fills the synergy twice as fast
  let choke = false, chokeMeshes: AbstractMesh[] = [], railNow: string | null = null, railCallAt = -1e9, railRuns = 0;
  const BODY_R = 0.42;
  const chokeClamp = (p: Vector3): void => { if (choke) resolveRails(p, BODY_R, CHOKE_RAILS); };
  const me2 = () => ({ x: me.char.root.position.x, z: me.char.root.position.z });
  function buildChoke(ctx: ModeContext): void {
    for (const m of chokeMeshes) m.dispose(); chokeMeshes = [];
    const mat = VenueKit.paint(ctx.scene, 'choke_rail_mat', '#d9d2c2', 0.1, 0.5), cap = VenueKit.paint(ctx.scene, 'choke_cap_mat', '#22d3ee', 0.35, 0.5);
    for (const r of CHOKE_RAILS) {
      const box = MeshBuilder.CreateBox(`choke_${r.id}`, { width: r.halfX * 2, height: r.h, depth: r.halfZ * 2 }, ctx.scene);
      box.position.set(r.x, r.h / 2, r.z); box.material = mat; box.isPickable = false; chokeMeshes.push(box);
      const top = MeshBuilder.CreateBox(`choke_${r.id}_cap`, { width: r.halfX * 2 + 0.06, height: 0.05, depth: r.halfZ * 2 + 0.06 }, ctx.scene);
      top.position.set(r.x, r.h + 0.025, r.z); top.material = cap; top.isPickable = false; chokeMeshes.push(top);
    }
  }
  // the rival's drive is a CLOCKED path (his `vel` is zeroed every frame — see the foe loop), so his closing speed on me is
  // read off his position, the way the charge reads it
  const driverPrev = new Vector3(), driverVelEst = new Vector3(); let driverPrevFor: Body | null = null;
  const stickFrame = new StickFrame();   // lane/move-feel-2: "stick right runs a straight line while held"
  const kin = { drifts: 0, ankles: 0, parries: 0, driveBys: 0, slings: 0, slipSec: 0, ignitions: 0, shocks: 0 };
  let arc: ShotArc;
  let arcMade = false, arcPoints = 0, arcLabel = '', arcQuality: ShotQuality = 'good';
  let gameSec = THREE_GAME_SEC;   // hoops-flow: this run's game clock (read at the run's start: a knob moved mid-game waits for the next one)
  let myScore = 0, foeScore = 0, assists = 0, timeLeft = gameSec;
  /** Where the OTHER team stands, for Nerve. Lateness reads off whoever is closer to 21. */
  const foeStanding = () =>
    standingOf(foeScore, myScore, TARGET_SCORE, Math.min(1, Math.max(myScore, foeScore) / TARGET_SCORE));
  let carrierId: 'me' | 'mate0' | 'mate1' | 'foeTeam' = 'me';
  let shooting = false, dunking = false, ended = false, lastPasserWasMe = false;
  let buzzer = false;   // HOOPS-TO-75 WA-1: the horn fired — wait for live shots before posting the final score
  let overtimes = 0;    // NB-3 (lane/hoops-overtime): the overtimes played — a tie at the horn is sudden death (threevthreeOvertime)
  let otBannerHold = 0; // NB-3: the mode-clock time the OVERTIME banner holds the banner channel until (the rig saw THEY SWITCHED wipe it at the check)
  /** HOOPS MOTION phase 3b: a MATE's shot is up (the one-shot-at-a-time guard). teammateShoots used to raise the hero's own `shooting`,
   *  which nothing cleared when their ball followed his make (opponentPossession leaves it): the hero looped `bball_shoot_jumper` while
   *  sliding on defence and was slewed toward the rim until the next possession of ours (V:3v3 C6). */
  let mateShooting = false;
  let currentShot: ShotContext | null = null;
  /** Contest at shot start — so the release banner can say why. */
  let shotContest = 0;
  /** What a NON-hero shot earned (the mate's and the opponent's both fly on mateArc), read at the iron. */
  let mateMiss: { from: Vector3; team: 'me' | 'foe'; quality01: number; short: number; lateral: number } | null = null;
  /** A live board: the ball is off the iron and none of the six bodies has it yet. */
  let board: { age: number; contestedCalled: boolean; shooter: 'me' | 'foe' } | null = null;
  /** Per-foe closing-speed memory for the hesi bite (same read as 1v1). */
  let foeCloseMem: number[] = [];
  let myJumpAge = Infinity;                      // block-jump timer (defense)
  const passFlight = new PassFlight();
  const carries = new Map<Body, BallCarry>();   // live dribble per body on my team
  let meSpeed01 = 0;
  let meIntensity01 = 0, meGear = 'stop';   // DRIBBLE PACE
  let scuff: ScuffState = { ...SCUFF_IDLE };
  let lookX = 0, lookY = 0;   // R stick → camera look (MODE-STICK-FACE family, 2026-09-07)
  const rStick = new StickHandleReader(); let stickGestures: StickGesture[] = []; let pausedDribble = false; let pausedAt = 0; let stickLockClearAt: number | null = null; let keyBus: { keyRStick: boolean } | null = null;   // H1 H-03/H-04/H-19
  let lastStickMoveAt = -Infinity, sizeUpN = 0, stepbackWindow = 0;   // THE 2K PRO STICK (2026-09-18)
  // HOOPS-10PHASE-2 phase 5: same fix as 1v1's — a flick thrown mid-gather/mid-finish/mid-spin used to vanish
  // instead of landing a beat later. See the 1v1 note at its own declaration.
  const STICK_MOVE_BUFFER_MS = 220;
  let bufferedGesture: StickGesture | null = null, bufferedGestureAt = -Infinity;
  let postStick = { x: 0, y: 0 }; let stickShot: { side: 'left' | 'right'; shimmy: boolean; started: boolean; shimmied: boolean } | null = null; let shimmyLeft = 0;   // POST HOOK (2K20): in the post the R stick up-left / up-right IS the hook (R2: the shimmy first)   // STICK HANDLE
  // CALL FOR THE BALL (Elijah item 2, Oct 3 2026): 'me' is a legal passTargetId now — the only new value this
  // type takes on, when a mate throws the ball back to the hero instead of the hero throwing it to a mate.
  let passTargetId: 'me' | 'mate0' | 'mate1' = 'mate0';
  let passType: PassType = 'chest';
  const passGesture = new PassGesture();   // hoops-calls: the PASS button's tap / hold / double tap (hoops.passVariantsOn)
  const passFoes: PassFoe[] = [];   // hoops-calls: the defenders as a chosen pass's pick reads them (reused, no garbage a frame)
  /** Debounce for the "BALL!" callout so a held/spammed call doesn't restate it every frame. */
  let ballCallCalloutAt = -Infinity;
  /** Each teammate's velocity this frame — the lob needs to know who is CUTTING (D7). */
  const mateVel: Vector3[] = [new Vector3(), new Vector3()];
  /** The defenders' brains and their current marks — the scram switch re-marks them (lock: defensive switching). */
  const defenderBrains: DefenderBrain[] = [];
  const lastFoeRecover: ('cutoff' | 'trail' | null)[] = [];   // 3v3 recovery (hoops.aiRecover3v3On): the path each defender is on, for the log
  const reactives: ReactiveDefender[] = [];   // lane/hoops-round2 HOP-02: each defender brain behind its reaction lens (the tier's delay)
  const teamD = new TeamDefense();             // lane/hoops-round2 HOP-03: the switch on a screen, the double team
  const handChecks = new HandCheckPlay<SpawnedCharacter>();   // lane/hoops-round2 HOP-04: their hand on my handler, mine on their driver
  let contactPoses: { dispose(): void } | null = null;         // lane/hoops-round2 HOP-04: the contact poses' layer (mounted last)
  let polishes: AnimPolishHandle[] = [];   // lane/anim-polish: each body's drawn pose's last word (anim/animPolish)
  let marks: number[] = [];
  let switchBannerAt = 0;
  let runTierNow: Tier = 'pro';   // lane/hoops-round2 HOP-02: this run's opponent tier, for the reaction lenses built at load
  let foeShotBlocked = false;
  // THE SHOT METER (owner, 2026-09-18): the world bar beside the shooter's head + the HUD's green window, fed by the
  // same ShotMeter numbers the release is graded by
  let meter3d: ShotMeter3DHandle | null = null; let hudGreen = '';
  const bankLook = new BankLook();   // hoops-shot-content: the angled set, the glance and the follow-through of a called-glass shot
  let ftLine: FreeThrowLine | null = null;   // hoops-shot-content: the free-throw line — a foul site's continuation runs after the trip
  const ftAfter = (...a: Parameters<FreeThrowLine['after']>): void => { if (ftLine) ftLine.after(...a); else a[2](); };
  let meReach: RimReachHandle | null = null;   // HAND AND RIM: the dunk's hand onto the ring
  const foeReaches = new Map<Body, RimReachHandle>();   // hoops.slamReach: theirs too (their arm only ever played the clip). Empty with the switch off
  let meterJump = false;   // hoops-p09: the meter running is a jump shot's (the closeout on the gather reads it)
  /** lane/game-shots: the squeeze's situation for hoops/shotSelect (the 1v1's). */
  const shotSituation3 = (defenderPos: Vector3 | null, contest: number, mx: number, my: number) => ({
    shooter: me.char.root.position, rimFloor: RIM_FLOOR, courtOut: BOARD_NORMAL, vel: me.drib.vel, defender: defenderPos, contest,
    stick: { x: mx, z: -my }, ballHand: (carries.get(me)?.active && carries.get(me)?.hand === 'Left' ? 'left' : 'right') as ShotSide,
  });
  const meterStart = (contest: number, style?: Parameters<ShotMeter['start']>[1], gather?: number): void => {
    contest = ratedFinishContest(contest, style ?? 'jumper', rated.tuning);   // hoops-builder: the Finishing rating (a finish's contest; 1 at 50)
    shotMeter.start(contest, style ?? 'jumper', gather ?? 0); shotMeter.narrowBy(distanceGreenFactor(distXZ(me.char.root.position, RIM_FLOOR), style ?? 'jumper'));   // lane/hoops-shot-core: distance narrows the green (ShotWindow)
    meterJump = isJumpShot(style ?? 'jumper');   // hoops-p09: the AI closes out on a jump shot's gather
    ratedGreenStart(shotMeter, style ?? 'jumper', rated.tuning);   // hoops-builder: the Shooting rating's green (jump shots; 1 at 50)
    shotMeter.narrowBy(greenScaleFor(style ?? 'jumper', contest));   // hoops-p09: the jump shots' green scale and a finish's contest narrowing (hoops/rulebook; hoops.jumpGreenScale 1 / hoops.skillShotOn 0 = today)
    shotMeter.narrowBy(shotTypeGreen(currentShot && currentShot.style === (style ?? 'jumper') ? currentShot : null, '3v3') * contestBiteFactor(isJumpShot(style ?? 'jumper'), contest, '3v3'));
    evoGreenNow = evoHeroGreen(contest, style ?? 'jumper'); shotMeter.widenBy(evoGreenNow);   // lane/hoops-powers: APEX SIGHT / HIVE LINK (1 off)   // lane/game-shots (hoops.shotOdds3v3 0 = 1)
    hudGreen = `${shotMeter.greenCenter01.toFixed(3)},${shotMeter.greenHalfWidth01.toFixed(3)}`; if (ctx0) putHud(ctx0, { shotMeterPerfect: perfectHud(shotMeter.greenHalfWidth01) });   // lane/hoops-shot-core: the PERFECT band on the HUD bar
    meter3d?.begin({ center: shotMeter.greenCenter01, half: shotMeter.greenHalfWidth01 });
  };
  const meterRelease = (): ReturnType<ShotMeter['release']> => { const q = shotMeter.release(); meter3d?.end(q); return q; };
  let handleFx: HandleFx | null = null;          // hoops-defense-fx: listens to my carry and the meter (hoops/handleFx)
  let hoopsFx: HoopsCourt | null = null;         // vis-hoops-court: the intro hold, the dead-ball replay, the scuffs, the dusk and the arena (court/hoopsCourt)
  let hoopJuice: HoopJuice | null = null;        // A+ P0 CONTACT-lite: rim spring / net squash / hoop flash on a make
  let movingNet: MovingNetHandle | null = null;   // lane/hoops-anim: the moving net (courtPhysical)
  let rimNetFeel: RimNetFeelHandle | null = null;   // phase4 #23
  const meFootClamper: VisualFootSlideClamper = createVisualFootSlideClamper();   // phase4 #24
  const ballReleaseBlender: VisualReleaseBlender = createVisualReleaseBlender();   // phase4 #24 R4-Q-4
  let activeArcPlayKind: RimPlayKind = 'rattle_in';
  let activeMatePlayKind: RimPlayKind = 'rattle_in';
  const handSmooths = new Map<Body, HandChangeSmoothHandle>();   // phase4 #19
  const contactReacts = new Map<Body, ContactReactMountHandle>();   // phase4 #20
  let popGuard: PopGuardHandle | null = null;   // lane/hoops-anim: the pop guard (anim/hoopsAnimFix), after the polish
  let contactLatch = false;                      // A+ P0: the dunk's ONE punch per attempt — never re-fired by the banner or the stun
  // THE MIC (owner, 2026-09-24: "add a MC announcer on the mic at the events so it has better commentary and audio"): the
  // court's MC calls the run — the welcome, the buckets, the stops, the clock, game point, the result — the sidekick answers the
  // big ones, the stands shout, and the hoopers talk (a mate calls for it or talks the D; the other side chirps). Every call rides
  // a moment that already happened: nothing here waits on a voice or changes a timing.
  let mic: ModeMic | null = null, micOpened = false, micTierOff: (() => void) | null = null;
  /** The mic after the result was called: parked so it can still be disposed, but nothing can reach it. The scene keeps rendering
   *  after ctx.end, so a dunk flight or a rival drive still in the air resolves AFTER the buzzer (and can even reach 21 and run an
   *  end site again): with the live `mic` gone, every `mic?.` call after the result is a no-op instead of a second verdict. */
  let micParked: ModeMic | null = null;
  let micRunUs = 0, micCold = 0, micPointUs = false, micPointThem = false, micClock = false, micMateAt = 0, micLiveAt: number | null = null;
  /** When each momentum call was last made (the meter decays 2.2/s, so it bobs back across a line after every stop: not news twice). */
  const micTierAt: Record<string, number> = {};
  /** Who talks on the floor: the two mates in their own voices, the other side in one chirpy one (a stable pickup crew). */
  const MIC_PLAYERS: Record<string, string> = { mate0: 'hooper_b', mate1: 'hooper_c', foe0: 'hooper_a', foe1: 'hooper_a', foe2: 'hooper_a' };
  // ── BIOMECH-HOOPS-WAVE1 ──
  let driver: Body | null = null;                // the rival driving on their possession (its tree carries the ball, it faces the rim, the AI drive skips it)
  let driverDribbling = false;                    // HOOPS MOTION phase 3: the driver bounces the ball from the catch to his finish's tell
  let driveK = 0;                                // the rival drive's clock 0..1 (the block window is its end)
  let driveSec = 1.1;                            // …and how long that clock runs: the distance at DRIVE_MPS (suite pass)
  let driveMps = 0;                              // the drive's nominal speed — the dunk picker reads it (a clocked drive's velocity vector is ~0)
  let paintSec = 0, paintWarned = false;          // the three-second clock, and whether the ref has warned yet
  let goaltendCalled = false;                    // one call per shot
  const lastFoeJobs = new Map<Body, string>();   // DEFENSE-LOOK: job-change log
  const lastFoeStepStates = new Map<Body, string>();
  let squeezeAt = -1, squeezeHeldWas = false; const squeezeVel = new Vector3();   // H2e: the last squeeze, for the double tap
  let tapRelease: ReturnType<typeof meterRelease> | 'pump' | null = null;   // H2e: the first press's quick release, held while the hop is still on (see 1v1)
  let hopRelease: HopRelease = null;   // the double-tapped hop's finish: 'armed' from the second press, 'auto' once that press came up during the hop (decisions 17-19)
  const tapRead = (): DoubleTapRead => ({ sinceSqueezeSec: performance.now() / 1000 - squeezeAt, gatherSec: !shooting ? 0 : finish ? finish.t : gather ? gather.t : Infinity,
    speed: Math.hypot(squeezeVel.x, squeezeVel.z), rimDist: distXZ(me.char.root.position, RIM_FLOOR), hopAlready: gather?.plan.kind === 'hop', dunking });
  let aiHand: AiHandState = AI_HAND_IDLE, aiHandBody: Body | null = null, aiCrosses = 0;   // hoops-handle (owner 10-17): the AI handler's hand clock, whose it is, and his crossings (logged)
  const guardHand = new PlayerGuardHand(), meFlow = new ComboFlow();   // hoops-moves (owner 10-20): my outside hand when guarded (core/GuardHand), my combo window (anim/comboFlow)
  let strongHand: StrongHandState = STRONG_HAND_IDLE, strongBacks = 0;   // H2d (§3.8): the strong-hand return's clock and its count (reported, never a move)   // H2c (dev log): each defender's last tree state, for the stepping states' lines
  let foeShotScored = false;                     // the rival's release already banked its two (a goaltend on it whistles, it does not score again)
  let prevBallY = 0;                             // for the ball's vertical rate (goaltending reads it falling)
  let chargeLastGap = -1;                        // last frame's gap to the driver, for the closing RATE
  let oobSec = 0;                                // how long the carrier has been ON the line, still pushing at it
  let takingCharge = false;                      // Circle held on defence — planted, waiting to wear it
  let chargeSetSec = 0;                          // how long the feet have been down
/** How long the feet have to be planted before a charge can be drawn. */
/** The lines themselves — the box clampToHalfCourt holds bodies inside (8 x 15 here, wider than 1v1's half). */
const COURT_HALF_WIDTH = 8, COURT_DEPTH = 15;
/** How close to the line counts as ON it, and how long you must keep pushing at it before it is a call. */
const OOB_EPSILON = 0.08, OOB_GRACE_SEC = 0.35;
/** A reach that ARRIVES on the handler at this speed is a foul; slower than this it is a whiff at thin air. */
const REACH_FOUL_SPEED = 1.6;
/** The paint, measured from the rim's floor point — the same radius 1v1 uses. */
const PAINT_RADIUS = 3.6;
/** How far into the drive contact starts counting — before this the bodies are just where the reset left them. */
const CONTACT_MIN_K = 0.18;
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
  let dunkFlight: { k: number; made: boolean | null } | null = null;
  let dunkFlush: { releasePos: Vector3; since: number; kind: NetExitKind; hung?: boolean; st?: FlushState } | null = null;
  // ── HOOPS-MOVE-KIT-A ──
  let gather: { plan: GatherPlan; t: number } | null = null;                         // M1: the jumper's gather before the rise
  let finish: { plan: FinishPlan; t: number; released: boolean } | null = null;      // M3: a layup / floater in flight
  // ── HOOPS-MOVE-KIT-B: the post kit (M4–M6) ──
  /** The handle drives the vocabulary and the chain window (HandleSystem) — 3v3 never had either. */
  let handle = BASELINE_HANDLE;
  /** hoops-builder (owner 2026-11-12): the hero's ratings for this run — TODAY_RUN (today's numbers, exactly) until loaded, in a rating-free
   *  run, for a guest and with hoops.ratingsOn 0. `heroDrawnScaled`: his body is drawn at his playing height, so the ball is read on the
   *  standard frame (playFrameWorld) and the drawn size changes no outcome (REACH-FREEZE). */
  let rated: RatedRun = { ...TODAY_RUN }; let heroDrawnScaled = false;
  let chain: ChainState = { ...CHAIN_IDLE };
  /** Phase 4: the chain as it stood before the last stick flick, and when — a sweep resolving inside FLICK_RETRACT_SEC of it
   *  retracts that flick (a rotation's entry sample crosses the flick ring before the 140° accumulates; measured +3–5 per run). */
  let chainBeforeFlick: ChainState | null = null, flickAt = -Infinity, flickMove = '';
  let posting = false;                                                               // the seal I hold (the path into the fade / the hook / the quick spin)
  let spin: { plan: SpinPlan; t: number; beat: boolean } | null = null;              // M6: the pivot in flight
  let spinCooldown = 0, spinArmed = 0;   // M6: a body I meet ARMS the spin; the stick swung across throws it
  // Phase 6's shared Game-Breaker layer. 3v3 reported NOTHING into it: posters, ankle-breakers, swats and
  // steals in this mode were invisible to the momentum system, so the tier never moved, the multiplier
  // never applied and the crowd never escalated — the highlight plays happened and the game did not notice.
  let mbus = new MomentumBus();
  /** HOOPS-10PHASE-2 phase 4: see the 1v1 note at its own declaration — publish-only, additive. */
  const myStateMachine = new PlayerStateMachine();
  let momentum = 0;
  let shotTrail: ParticleSystem | null = null; let shotTrailLevel: TrailLevel = 'off';   // suite pass: the hot hand's shot trail
  /** Report a highlight and mirror the bus into the HUD momentum meter (the 1v1's). Null = heroSwing says not mine. */
  function swing(kind: Parameters<MomentumBus['report']>[0]['kind'] | null): void {
    if (!kind) return;
    mbus.report({ kind });
    momentum = Math.round(mbus.score01 * 100);
  }
  // lane/hoops-powers: THE FORMS, THE EVOLUTIONS AND THE RULE CARD (hoops/evoCourt) — one court a run, dealt at load and re-dealt at the
  // tip (onPlay: the READY screen's form pick, card switch and opponent tier) on the same seed. Every read below returns the game before
  // when the run has none (a score-settled run, hoops.evoOn 0, hoops.ruleCardsOn 0). The hero's form is his ratings' lean (formedRun).
  let evoC: EvoCourt = EvoCourt.off('3v3');
  let ratedBase: RatedRun = { ...TODAY_RUN };
  let evoSeedRun: number | undefined;
  let evoAssist: string | null = null, evoFoeAssist: string | null = null, evoRingHex = '', evoTrail = false;
  // lane/hoops-powers: this run's target, shadowing the module's base on purpose (the arena guards pin the base)
  let TARGET_SCORE = BASE_TARGET;
  /** A body's name on the evolution court ('me', 'mate0', 'foe2'). */
  /** The rule card's extra on a basket already counted at its face value (0 with no card: today). */
  const evoCardBonus = (p: number, dunk = false): number => evoC.points(p, dunk) - p;
  const evoId = (b: Body | null | undefined): string => !b ? '' : b === me ? 'me' : mates.includes(b) ? `mate${mates.indexOf(b)}` : foes.includes(b) ? `foe${foes.indexOf(b)}` : '';
  /** The momentum multiplier on the hero's shot: held at 1 while he is evolved (no stacked buffs — evolutions.evoMomentum). */
  const evoMul = (): number => evoMomentum(mbus.multiplier(), evoC.active('me'));
  let evoCardSaid = false;   // the booth has read this game's rule card
  function evoStart(): void {
    evoCardSaid = false;
    const search = typeof window !== 'undefined' ? window.location.search : '';
    evoC = new EvoCourt({ mode: '3v3', tier: runTier(), search, heroForm: readFormPick(), heroRatings: ratedBase.athlete?.ratings ?? null, heroPosition: ratedBase.athlete?.position ?? null, cardsPicked: readRuleCardsPick(), seed: evoSeedRun });
    evoSeedRun = evoC.seed;
    rated = formedRun(ratedBase, evoC.heroForm, search);
    const q = Number(new URLSearchParams(search).get('handle'));
    if (!(Number.isFinite(q) && q > 0)) handle = rated.tuning.handle;   // the form's Handle lean (?handle= still wins)
    TARGET_SCORE = evoC.target(BASE_TARGET);
    evoAssist = null; evoFoeAssist = null; evoRingHex = ''; ring?.setTint?.(null);
    if (ctx0) putHud(ctx0, { target: TARGET_SCORE, ...(evoC.hud(true) ?? {}) });
    console.info(`[3V3-EVO] form ${evoC.heroForm} card ${evoC.card?.id ?? 'none'} to ${TARGET_SCORE} evolutions ${evoC.on ? 'on' : 'off'} seed ${evoC.seed}`);
  }
  /** A bucket by `id` charges him (and a share of his team), and the man who passed it to him gets the assist's charge. */
  function evoScored(id: string, kind: 'make' | 'three' | 'dunk'): void {
    evoC.play(id, kind);
    const from = evoC.teamOf(id) === 0 ? evoAssist : evoFoeAssist;
    if (from && from !== id && evoC.teamOf(from) === evoC.teamOf(id)) evoC.play(from, 'assist');
    evoAssist = null; evoFoeAssist = null;
  }
  /** `by` took the ball off `from` (a poke, a pick, a strip): the steal's charge, and an evolved man knocked back. */
  function evoStole(by: string, from: string): void { if (by) evoC.play(by, 'steal'); if (from) evoC.knock(from); evoAssist = null; evoFoeAssist = null; }
  /** `by` blocked `on`. */
  function evoBlocked(by: string, on: string): void { if (by) evoC.play(by, 'block'); if (on) evoC.knock(on); }
  /** The defending team's stop: the man nearest the shooter gets it. */
  function evoStop(defenders: Body[], shooterPos: Vector3): void {
    let best: Body | null = null, bd = Infinity;
    for (const b of defenders) { const d = distXZ(b.char.root.position, shooterPos); if (d < bd) { bd = d; best = b; } }
    if (best) evoC.play(evoId(best), 'stop');
    evoAssist = null; evoFoeAssist = null;
  }
  /** The contest my team (or theirs) adds to a shot: Mirror Skin on the shooter's man, Titan Shell in the paint, an AI defender's form. */
  function evoGuard(defenders: Body[], shooterPos: Vector3): { add: number; pulledOut: boolean } {
    if (!evoC.on) return { add: 0, pulledOut: false };
    const list = defenders.map((b) => ({ id: evoId(b), distToShooter: distXZ(b.char.root.position, shooterPos), distToRim: distXZ(b.char.root.position, RIM_FLOOR) })).sort((a, b) => a.distToShooter - b.distToShooter);
    return evoC.guardAdd(list);
  }
  /** The nearest defender's set feet against a FAST TWITCH finish (WALL UP), and his front read (APEX SIGHT's HAND IN THE EYES). */
  function evoNearest(defenders: Body[], shooterPos: Vector3): { body: Body; dist: number; frontCos: number; speed: number } | null {
    let best: Body | null = null, bd = Infinity;
    for (const b of defenders) { if (b.stunSec > 0 || b.floored) continue; const d = distXZ(b.char.root.position, shooterPos); if (d < bd) { bd = d; best = b; } }
    if (!best) return null;
    const v = best === me ? me.drib.vel : best.vel;
    return { body: best, dist: bd, frontCos: frontCosOf(shooterPos, RIM_FLOOR, best.char.root.position), speed: Math.hypot(v.x, v.z) };
  }
  /** An AI shooter's evolution on his release: his contest (+ the other side's guard, × his finish) and his hand's error. */
  function evoAiShot(shooter: Body, defenders: Body[], style: string, contest: number, mistake: number): { contest: number; mistake: number } {
    if (!evoC.on) return { contest, mistake };
    const id = evoId(shooter), pos = shooter.char.root.position;
    const near = evoNearest(defenders, pos);
    const g = evoGuard(defenders, pos);
    if (g.pulledOut) for (const b of defenders) if (evoC.formOf(evoId(b)) === 'anchor') evoC.countered(evoId(b), POWERS.titanShell.counterName);
    let c = Math.min(1, contest + g.add);
    let m = mistake;
    if (style === 'jumper' || style === 'pullup' || style === 'catch') {
      const r = evoC.aiMistake(id, mistake, c, near?.frontCos ?? -1, evoC.teamOf(id) === 0 ? evoAssist : evoFoeAssist);
      m = r.m; if (r.blinded) evoC.countered(id, POWERS.apexSight.counterName);
    } else {
      const f = evoC.finishK(id, distXZ(pos, RIM_FLOOR), near ? { dist: near.dist, frontCos: near.frontCos, speed: near.speed } : null);
      c = Math.max(0, Math.min(1, c * f.k)); if (f.walled) evoC.countered(id, POWERS.fastTwitch.counterName);
    }
    return { contest: c, mistake: m };
  }
  /** The hero's green on this shot (× APEX SIGHT / HIVE LINK; 1 off, or blinded). */
  let evoGreenNow = 1;
  function evoHeroGreen(contest: number, style: string): number {
    if (!evoC.on || !isJumpShot((style || 'jumper') as Parameters<typeof isJumpShot>[0])) return 1;
    const near = evoNearest(foes, me.char.root.position);
    const r = evoC.greenK('me', contest, near?.frontCos ?? -1, evoAssist);
    if (r.blinded) evoC.countered('me', POWERS.apexSight.counterName);
    return r.k;
  }
  /** The frame: the press, the clocks, the AI's evolve reads, the trap, the banners, the ring and the HUD. */
  function evoFrame(ctx: ModeContext, dt: number): void {
    if (evoC.card && !evoCardSaid && mic) { evoCardSaid = true; mic.pbp({ kind: 'rule.card', card: evoC.card.id }); }   // the booth reads the card once
    if (!evoC.on) return;
    if (me.slot.intent.evolve && !ended) {
      if (evoC.evolve('me')) { SoundKit.play('crowdCheer', { volume: 0.6 }); ctx.camDirector.pulse(0.6, 0.4); ctx.feel?.impact?.(0.35); }
      else if (!evoC.active('me')) refuse(ctx, 'EVOLUTION NOT CHARGED');
    }
    if (h2h() && sbsBody) {   // lane/hoops-online SIDE BY SIDE: P2's man is P2's — his own L3 evolves him, never the AI's read
      const p2 = evoId(sbsBody);
      evoC.seatHuman(p2);
      if (sbsBody.slot.intent.evolve && !ended && evoC.evolve(p2)) { SoundKit.play('crowdCheer', { volume: 0.5 }); ctx.camDirector.pulse(0.5, 0.35); }
    }
    const cb = carrierId === 'foeTeam' ? (driver && driverHasBall() ? driver : null) : carrierBody();
    const offTeam: 0 | 1 = carrierId === 'foeTeam' ? 1 : 0;
    const carrier = cb ? { id: evoId(cb), defenderDists: (offTeam === 1 ? [me, ...mates] : foes).map((b) => distXZ(b.char.root.position, cb.char.root.position)) } : null;
    const evs = evoC.tick(dt, { offTeam: ended ? null : offTeam, score: [myScore, foeScore], target: TARGET_SCORE, carrier, roll: Math.random, streakTier: mbus.tier });
    for (const e of evs) {
      const line = evoC.banner(e);
      if (line) bannerFlash(ctx, line, e.kind === 'evolve' ? 1300 : 1000);
      if (e.kind === 'evolve' && e.id !== 'me') SoundKit.play('uiTick', { pitch: evoC.teamOf(e.id) === 0 ? 1.4 : 0.8, volume: 0.5 });
      console.info(`[3V3-EVO] ${e.kind} ${e.id} ${e.power}${e.counter ? ` (${e.counter})` : ''}`); { const pe = evoC.pbpOf(e); if (pe) mic?.pbp(pe); }   // the booth (lane/hoops-sound's hook)
    }
    const hex = evoC.colorOf('me') ?? '';
    if (hex !== evoRingHex) { evoRingHex = hex; ring?.setTint?.(hex || null); }   // the ring under him wears the power's colour (no new draw)
    const h = evoC.hud(); if (h) putHud(ctx, h);
  }
  /** STATIONARY OFFENCE: the stance the half-court game starts from. 3v3 stood in idle holding the ball. */
  let threat: ThreatState = { ...THREAT_IDLE };
  let stickHeld = 0, stickPeak = 0, jabEligible = false, burstArmed = false;
  // One fake per wind-up: the button is HELD, so without this it re-fires every frame.
  // There is deliberately no separate "lane is open" timer — the defender has been physically moved and
  // frozen, so the opening is the geometry itself. A second timer nothing reads is dead state.
  let passFakeCooldown = 0;
  let spinClip = 'bball_spin';           // M9: the same machinery turns a PIVOT (a shorter sweep, no travel)
  let squeeze: { men: Body[]; left: number } | null = null;   // hoops-gather: a split's squeeze between two trappers (escapeRead)
  let dunkGather: { kind: 'dunk' | 'poster' | 'standing'; t: number; at: number } | null = null;   // hoops-gather: a drive dunk's gather before its take-off
  let deadDribble = false;              // hoops-gather (owner 2026-11-17): a pump ended the dribble — shoot, pass, step through
  let pumpHoldFor = 0;                  // hoops-gather: seconds of the pump window the pump holds the ball (its clip)
  let pumpWindow = 0;                    // M8: seconds left in which a squeeze is a STEP-THROUGH (he bit the fake)
  let banked: Vector3 | null = null;     // M12: the glass point this release is routed through
  let driveContest: DriveContest | null = null;                                      // M2: the body in the dunk's path
  /** The man being dunked ON — held chest to chest through the flight, dropped at the flush. */
  let posterVictim: { body: Body; kind: ContactDunkKind; released: boolean; plant?: Vector3; fall?: Vector3; reacted?: boolean } | null = null;
  let victimSlide: { body: Body; dir: Vector3; left: number; mps?: number } | null = null;   // DUNK-FANATIC: the released victim slides clear of the landing   // SHOWTIME: the plant and the fall line
  let showtimePress = false, showtimeCam = false;   // SHOWTIME: SQUARE in the air (raw), and the side camera
  let ring: PlayerRingHandle | null = null;   // PLAYER RING
  /** What the contact made this dunk. Captured AT THE BUMP because `driveContest` is cleared on
   *  feet-down, before the score is awarded — so reading it there narrowed to `never`. */
  let lastDunkKind: ContactDunkKind = 'clean';
  let finishFoul = false;                                                            // M2: fouled in the air — and-one / the ball back
  const contactCooldown = new Map<string, number>();                                 // M2: one contact event per pair per 300 ms (the Havok solver's own gate)
  /** Bumped on every possession change; every timer that changes possession checks it (the 1v1's rule) — a stale
   *  setTimeout(resetPossession) from the rival's possession fired INTO my next one and teleported me mid-meter (measured). */
  let possessionToken = 0;
  const shotClock = new PlayerShotClock(() => playerShotClockSec('3v3', runTier()), (v) => { if (ctx0) putHud(ctx0, { shotClock: v }); });   // lane/hoops-shot-core: ELITE's 14 s shot clock (core/ShotClock)
  // ── IMPROVE (2026-10-06): the threevthree items of docs/IMPROVEMENTS-2026-10-05.md that need state ──
  /** #4 #10 #17: the MODE's clock (update() does not run while the game is paused) and the beats queued on it — every possession
   *  change, banner clear and follow-up that was a wall-clock setTimeout (they fired behind the pause card, and after dispose into
   *  disposed bodies). dispose() empties the queue. */
  let modeClock = 0, bannerUntil = 0;
  const timers: { at: number; fn: () => void }[] = [];
  /** #4: the rival's drive, stepped from update() on the game's dt (it ran on onBeforeRender, through a pause: a drive could finish
   *  and score behind the pause card), and both dunk flights, stepped from update() on real ms between updates (a gap past
   *  FLIGHT_GAP_MS — the pause, a stall — counts as one frame of the game's dt), as the 1v1's are. */
  let foeDriveTick: ((dt: number) => void) | null = null;
  let meFlightTick: ((realMs: number) => void) | null = null, foeFlightTick: ((realMs: number) => void) | null = null;
  let lastUpdateMs = -1;
  const FLIGHT_GAP_MS = 250;
  /** #11: what the host was last told for the keys this mode writes every frame (see putHud). */
  const hudMemo = new Map<string, HudValue>();
  /** #7: the hint shown, since when (mode clock), and on which side of the ball. */
  let hintShown = '', hintAt = 0, hintDefence: boolean | null = null;
  /** #3: the OPPONENT pick's knobs for this run (PRO until load reads it). */
  let knobs = THREEV_TIER.pro;
  /** #3 / NB-1: the OPPONENT pick for this run (PRO on a staked or head-to-head run) — read at load AND at TAP TO START. */
  const runTier = () => tierForRun(typeof window !== 'undefined' ? window.location.search : '', readTier());
  /** #1: their swing pass in the air (the ball's flight, who threw it, who it is for, and how many swings this possession). */
  const foePass = new PassFlight();
  let foePassTo: Body | null = null, foePassFrom: Body | null = null, foePassTok = -1, foeSwings = 0, foePassAge = 0;
  /** hoops-p03 (1v1/3v3 phase 3): their team OFFENCE (hoops/teamOffense3v3) for the tier this run plays — its possession clock and its passes. */
  let teamO: TeamOffense3v3 | null = null;
  /** …its handler, and how exposed his ball is this frame (the planner's read; my poke uses it in place of his lateral speed). */
  let teamDriver: Body | null = null, teamExposure = 0;
  const teamOff = (): TeamOffense3v3 | null => { if (!teamOffenseOn()) return (teamO = null); const t = runTier(); if (!teamO || teamO.tier !== t) teamO = new TeamOffense3v3(t, TEAM_READS); return teamO; };
  /** #2: what their shot in the air is worth (a goaltend on it awards this). */
  let foeShotPoints = 2;
  /** #9: my box score for the end card. */
  let box = emptyBox();
  /** lane/perf-grade: the grade's own tally (my passes, my teammates' shots; the run's clock), never in the posted stats. */
  const perfT = { passes: 0, mateFga: 0, t0: 0 };
  let perfDrop: (() => void) | null = null;
  /** #5 #6: ONE ring on the floor — under the mate the PASS button would hit (its colour the pass it would throw) while I carry,
   *  under their ball-handler (pink) on defence. */
  let mark: Mesh | null = null, markMat: StandardMaterial | null = null, markColor = '';
  /** #8 #17: the venue's ambient (the gulls), disposed with the mode. */
  let ambient: AmbientHandle | null = null;
  /** #12 #13: built once at load — the six bodies, the position lists the brains read every frame (refilled in place: no array a
   *  call), and the six carries. */
  let bodiesAll: Body[] = [];
  const allyPos: Vector3[] = [], foePos: Vector3[] = [];
  let carryList: BallCarry[] = [];
  let shootPressWas = false;   // MECHANICS PASS: the SHOOT trigger's press edge
  // ── the DEFENSE contest package (D1–D3) ──
  let bumpAge = Infinity;                                  // D2: seconds since the last hard contact with the handler
  let meHandUp = false;                                    // D3: my grounded hand-up (X held)
  let foeHandUp: Body | null = null, foeHandUpLeft = 0;    // D3: the AI defender with a hand up on my load
  let foeBlocker: Body | null = null, foeBlockAt = -1;     // D1: the AI's contest jump timed to my green
  let aiReadPending = false;   // HOOPS-DEPTH S5: no defender had his read on this shot yet (nobody in range at the gather)
  let meFloored = false, meStunSec = 0;                    // D1: posterized BY the rival
  let driveStolen = false;                                 // D2: my poke took the driver's ball
  let foeDunkFlight: { k: number; made: boolean | null } | null = null;
  let mateDunkFlight: { body: Body; k: number; made: boolean | null } | null = null, mateFlightTick: ((realMs: number) => void) | null = null;   // hoops.mateDunk: my teammate's slam, flown as the rival's is
  let defenseLuck: number | null = null;                   // dev: force the AI's rolls (1 = always, 0 = never)
  const roll = (): number => defenseLuck ?? Math.random();   // dev: the roll VALUE forced (0 = every chance lands, 0.99 = none)
  const JUMP_SEC = 0.75, JUMP_APEX = 0.46;
  const JUMPER_HOP_APEX = 0.30;   // DEFENSE-LOOK: a jump shot leaves the floor
  let riseHop: JumperRise | null = null;
  const meRest = new HandlerRest();   // lane/h3-handler (#312 port, modes/handlerRest)
  /** HOOPS MOTION phase 3b: the AI bodies' run tops (what they always moved at — now reached at the hero's accel / decel; a sprint is
   *  AI_SPRINT_X of it). */
  const MATE_RUN_MPS = 4.2, FOE_RUN_MPS = 3.8;
  /** HOOPS MOTION phase 3b: a body's plant-and-cut pins a foot (the hero's FootPlant, on the rising edge of its plant), and the pin's
   *  window runs down every frame. */
  const p6PlantSynth = new PlantWeightSynth();
  let p6CutState: CutSqueakState = { ...CUT_SQUEAK_IDLE };
  let p6Location: string | undefined = undefined;
  let p6MyStreak = 0;
  function plantBody(b: Body, planting: boolean, dt: number): void {
    if (planting && !b.wasPlanting) {
      b.plant?.plant();
      if (plantWeightOn() && phase6AudioAllowed('threevthree')) {
        const g = SoundKit.phase6Graph();
        if (g) p6PlantSynth.play(g.ctx, g.sfx, { surface: resolveCourtSurface(p6Location), grade: 'good', speed01: b.speed01, kind: 'plant', actorId: `3v3-${b.slot}` });
      }
    }
    b.wasPlanting = planting;
    b.plant?.update(dt);
  }
  /** (3b review) A branch that skips the mover (a stun, a knockdown, the scripted drive) lets any pin go: FootPlant's window only runs down
   *  inside plantBody, so a pin taken just before held that ankle at its plant spot for the whole stun or drive. */
  function unplant(b: Body): void { b.plant?.release(); b.wasPlanting = false; }
  const DRIVE_MPS = 5.4;            // the rival's sprint drive (suite pass): the clock is distance / this. Past HoopsDunks' WINDUP_SPEED (5.0) on a full-length drive, so the vocabulary opens; a short drive stays a power dunk
  const TEAM_JERSEY = { mine: '#22d3ee', theirs: '#ff2d78' } as const;   // the slot colours the HUD already speaks (cyan = us, pink = them)
  const TEAM_SHORTS = { mine: '#0e7490', theirs: '#9d174d' } as const;   // HOOPS-TO-75 HP-5: shorts tint when the jersey mesh name misses
  // the AI defender's reach — its cadence and its odds (open / on the bump): AI_REACH_COOLDOWN_SEC 1.2, AI_STEAL_CHANCE 0.22,
  // AI_STEAL_ON_BUMP 0.6, AI_REACH_GATE 0.5 moved to core/ReachTell unchanged (lane/hoops-def-tell); measured at 0.6 s: ten reaches
  // and four reach-in fouls in nine possessions — a foul every other trip
  const STANDING_GATHER_MS = 220;   // DEFENSE-LOOK: the two-foot squat before a standing dunk's flight
  const DUNK_SHARE = 0.55;          // of the OPEN lanes, the share the rival throws down (the rest are layups); nerve tilts it
  const GATHER_TELL_SEC = 0.35;     // the last stretch of the drive reads as the GATHER — the block's window, on the seam and the hint
  // ── the OFF-BALL package (O1–O3) ──
  let screenTurn = 0;                                      // O1: which mate screens this possession (alternates)
  let boxingOut = false;                                   // O2: a shot is up — the seals / the crash
  let lastBumpStripAt = 0;                                 // D2: one bump-strip roll per 1.5 s
  const mateBrain = (b: Body): TeammateBrain | null => b.brain instanceof TeammateBrain ? b.brain : null;
  const foeBrain = (b: Body): DefenderBrain | null => b.brain instanceof DefenderBrain ? b.brain : null;
  const bodyPos = (b: Body): Vector3 => b.char.root.position;
  // lane/h3-aware (#313 H3c, modes/threevthreeAware): the swap on their ball, the off-ball look, the D stance — one object, one-line hooks
  const aware = new Aware3v3<Body>({ bodies: () => ({ me, mates, foes }), driver: () => driver, theirBall: () => carrierId === 'foeTeam', token: () => possessionToken, ball: () => ball.getAbsolutePosition(), rim: RIM, allies: () => allyPositions(), foes: () => foePositions(), clock: () => modeClock });
  const mateBalls = [new MateBall(), new MateBall()];   // lane/h3-aware (#315 H3e): each teammate's clock with the ball
  const jobOf = (b: Body): string => aware.job(b) ?? (b === me ? (carrierId === 'me' ? 'handler' : carrierId === 'foeTeam' ? (meHandUp ? 'contest' : me.slot.intent.brace ? 'boxout' : 'onball') : 'space') : mateBrain(b)?.job ?? (foeBrain(b) ? (b === driver ? 'handler' : foeBrain(b)!.job) : 'idle'));
  const jumpY = (age: number): number => age === Infinity ? 0 : Math.max(0, Math.sin(Math.min(1, age / JUMP_SEC) * Math.PI) * JUMP_APEX);
  const mateArc = new ShotArc();                 // teammate / rival shots FLY (the ball used to hang at the release point)
  const ballWorld = (): Vector3 => (heroDrawnScaled ? playFrameWorld(ball) : ball.getAbsolutePosition());   // hoops-builder: standard frame when drawn scaled
  /** The ball as a block reads it in a dunk: where it is, or with hoops.slamReach on (a dunk drawn higher) where it would be without it, so nothing is harder to block. */
  const dunkBall = (): Vector3 => playBallWorld(ball, heroDrawnScaled);
  // hoops-p02: a body as the block test (hoops/blocks) and the contest (hoops/contest) see it
  /** lane/hoops-powers: TITAN SHELL's longer arm in the paint (0 off). */
  const evoReach = (b: Blocker): Blocker => { const add = evoC.blockAddM('me', distXZ(me.char.root.position, RIM_FLOOR)); return add > 0 ? { ...b, reachAddM: (b.reachAddM ?? 0) + add } : b; };
  const meBlocker = (): Blocker => evoReach(ratedBlocker({ x: me.char.root.position.x, z: me.char.root.position.z, jumpAge: myJumpAge, handsUp: meHandUp }, rated.tuning));   // hoops-builder: Defense + height reach
  const bodyBlocker = (b: Body, handsUp = foeHandUp === b): Blocker => ({ x: b.char.root.position.x, z: b.char.root.position.z, jumpAge: b.jumpAge, handsUp });
  const vec3 = (p: P3): Vector3 => new Vector3(p.x, p.y, p.z);
  /** One defender's contest on a shooter at `at` (hoops/contest): the hand up is mine (`meHandUp`) or the AI's hold (`foeHandUp`). */
  const contestBody = (d: Body, at: Vector3): ContestBody => {
    const v = d === me ? me.drib.vel : d.vel;
    return { dist: distXZ(d.char.root.position, at), facingCos: facingCos(d.char.root.rotation.y, d.char.root.position, at), handUp: d === me ? meHandUp : foeHandUp === d,
      jumpAge: d === me ? myJumpAge : d.jumpAge, closeMps: closingSpeed(d.char.root.position, v, at) };
  };
  const isFoe = (b: Body): boolean => foes.includes(b);
  /** What a body's chest squares to: a defender → the carrier; an attacker → the rim. */
  function objectiveFor(b: Body): Vector3 {
    // O3: a body's chest goes to its JOB's objective (the screened man, the boxed man, the rim on a crash / roll, the ball)
    { const sw = aware.objective(b); if (sw) return sw; }   // lane/h3-aware: their ball — my teammate guards his man, their man spaces
    const mb = b !== me ? mateBrain(b) : null, db = b !== me ? foeBrain(b) : null;
    // a spacer / cutter watches the BALL (that is how a pass is caught), a screener his man, a crasher / roller the rim
    if (mb) return jobObjective(mb.boxing ? 'boxout' : mb.job, { ball: ballWorld(), rim: RIM, mark: mb.objective, screened: mb.screened });
    if (db && db.boxing && db.objective) return db.objective;
    if (isFoe(b)) { const cb = carrierBody(); return carrierId === 'foeTeam' ? RIM : cb ? cb.char.root.position : ballWorld(); }
    return carrierId === 'foeTeam' ? (driver ? driver.char.root.position : ballWorld()) : RIM;
  }
  function feedFor(b: Body) {
    const { window, pose, legs } = hoopsPose(b.bio);
    const def = b.bio.role === 'defense';
    // the authored stance says what the window looks like; the tracker says how hard this body is living in it.
    // Before this, six bodies in the same window were byte-identical however differently they were moving.
    const airborne = b.jumpAge !== Infinity;
    const dyn = dynamicPose(aware.pose(window, pose), b.motion.signals(b.speed01, b === me ? meIntensity01 * 0.7 : 0, airborne), window);   // DRIBBLE PACE: the sprint reads as work   // lane/h3-aware: the D stance's chest up
    const obj = objectiveFor(b), look = aware.look(b, obj, jobOf(b));   // lane/h3-aware (#313 H3c): off the ball, the eyes on the ball / the man
    const feed = { pose: dyn, legs, aim: look ? look.aim : obj, eyes: look ? look.eyes : def ? ballWorld() : RIM, window };
    return b === me ? meRest.dress(feed) : feed;   // lane/h3-handler (#312 port): with the ball, my eyes and chest are HoopsLook's
  }
  /** IMPROVE (2026-10-06) #14: the posture's feed through the level of detail — off-screen: none (the layer skips its pass); far: the
   *  feed rebuilt every other frame (the layer still writes every frame, so nothing flickers); otherwise every frame, as ever. */
  function postureFeed(b: Body): PostureFeed | null {
    if (b.lod === 2) return null;
    if (b.lod === 1) { b.feedOdd = !b.feedOdd; if (b.feedOdd && b.feedKept) return b.feedKept; }
    b.feedKept = feedFor(b);
    return b.feedKept;
  }
  /** Face a body the play's way, slewed: the objective inside range, else the travel, else the heading. */
  const facePlay = (root: TransformNode, vel: Vector3, objective: Vector3 | null, range: number, dt: number, rate = FACE_RATE): number => {
    root.rotation.y = slewYaw(root.rotation.y, playFacing(root.position, vel, objective, range, root.rotation.y), rate, dt); return root.rotation.y;
  };
  const slideDirFor = (yaw: number, vel: Vector3): 'left' | 'right' => (vel.x * Math.cos(yaw) - vel.z * Math.sin(yaw) > 0.3 ? 'right' : 'left');
  /** The per-frame window clocks and the layer's input for one body. */
  function bioTick(b: Body, dt: number, role: HoopsPostureInput['role'], hasBall: boolean, nearestDefender: number, reaching: boolean): void {
    // DYNAMIC POSTURE: feed this body's own tracker. The hero's live vector is his dribble controller's; an AI
    // body's is the one the movement step wrote this frame (see Body.vel).
    const v = b === me ? me.drib.vel : b.vel;
    b.motion.update(v.x, v.z, b.char.root.rotation.y, dt);
    b.landSec = Math.max(0, b.landSec - dt); b.celebrateSec = Math.max(0, b.celebrateSec - dt);
    if (b.shotWin === 'release') { b.shotSec += dt; if (b.shotSec >= RELEASE_SEC) b.shotWin = 'follow'; }
    Object.assign(b.bio, {
      role, hasBall, speed01: b.speed01, nearestDefender, shot: b.shotWin, flight: b === me ? dunkFlight : null, landed: b.landSec > 0, celebrate: b.celebrateSec > 0,
      reaching: reaching || (b !== me && (foeHandUp === b || b.jumpAge !== Infinity)), staggered: b === me ? meStunSec > 0 && !meFloored : b.stunSec > 0 && !b.floored, floored: b === me ? meFloored : b.floored,
      hesi: b === me && me.drib.hanging,   // H2b (plan §4.8): the hitch's posture through the hang
    } satisfies HoopsPostureInput);
  }

  const cfg = { heroUrl: SHARED_CFG.heroUrl };

  // IMPROVE (2026-10-06) #12: the five brains read these every frame, and each call built a fresh array (a spread and a map). The
  // lists are built once and REFILLED IN PLACE — the root position is re-read on every call, so a node that swapped its position
  // object is still read right — and the six bodies are one list from load on.
  function allyPositions(): Vector3[] { allyPos.length = 1 + mates.length; allyPos[0] = me.char.root.position; for (let i = 0; i < mates.length; i++) allyPos[i + 1] = mates[i].char.root.position; return allyPos; }
  function foePositions(): Vector3[] { foePos.length = foes.length; for (let i = 0; i < foes.length; i++) foePos[i] = foes[i].char.root.position; return foePos; }
  function everyBody(): Body[] { return bodiesAll; }
  /** IMPROVE (2026-10-06) #5: WHAT THE PASS BUTTON WOULD DO RIGHT NOW — the read the press makes: the stick's lock (else the most open
   *  man), then an aimed pass is a chest pass and an unaimed one picks its own (the bounce past a lane, the lob to a cutter). Null:
   *  every lane is covered (the press says NO LANE). */
  const passTargets: PassTarget[] = [{ id: 'mate0', pos: new Vector3() }, { id: 'mate1', pos: new Vector3() }];
  function passRead(meIntent: { moveX: number; moveY: number }): { target: PassTarget; type: PassType } | null {
    const targets = passTargets; targets.length = mates.length;
    for (let i = 0; i < mates.length; i++) targets[i].pos = mates[i].char.root.position;
    const locked = lockTarget(me.char.root.position, meIntent.moveX, meIntent.moveY, targets, foePositions());
    if (!locked) return null;
    const aimed = Math.hypot(meIntent.moveX, meIntent.moveY) > 0.3;
    const type = aimed ? 'chest' : choosePassType(me.char.root.position, locked.pos, foePositions(), { rim: RIM, targetVel: mateVel[locked.id === 'mate0' ? 0 : 1] });
    return { target: locked, type };
  }
  /** IMPROVE (2026-10-06) #5 #6 #7: THE FRAME'S CUES. One ring on the floor: while I carry and could pass, under the mate the PASS
   *  button would hit, in the colour of the pass it would throw (the HUD names it — passPreview); on defence, under THEIR ball-handler
   *  (pink) — the driver was a random foe and the hint only said "stay tight" — and under the swing's target while it is in the air.
   *  Then the hint: one line for the state I am in (threevthreeRules.hintFor), held HINT_DWELL_SEC against flicker; a side change or
   *  an urgent line (the ref's warning, a shot's beat, the block cue) swaps at once. */
  /** CO-7: the hint's device — a seated pad, else a coarse pointer (the touch deck), else the keyboard (onevoneRules.hintDeviceFor). */
  function cueDevice(ctx: ModeContext): HintDevice {
    try { return hintDeviceFor(ctx.input.pads().length, typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches); } catch { return 'pad'; }
  }
  function tickCues(ctx: ModeContext, carrying: boolean, stick: { moveX: number; moveY: number }, speed01: number): void {
    let at: Body | null = null, color = '', preview = '';
    if (carrying && !shooting && !dunking && !finish && !gather && !spin && !passFlight.active) {
      const read = passRead(stick);
      preview = passPreviewLabel(read ? read.type : null);
      if (read) { at = read.target.id === 'mate0' ? mates[0] : mates[1]; color = MARK_COLOR[read.type]; }
    } else if (carrierId === 'foeTeam' && !board) {
      at = foePass.active ? foePassTo : driver;
      color = MARK_COLOR.driver;
    }
    putHud(ctx, { passPreview: preview });
    if (mark && markMat) {
      if (at) {
        const p = at.char.root.position; mark.position.set(p.x, 0.03, p.z);
        if (color !== markColor) { markColor = color; markMat.emissiveColor = Color3.FromHexString(color); markMat.diffuseColor = markMat.emissiveColor; }
        // lane/touch-2k (owner card v14 #6): the man the pass will reach, said clearly — while I hold the ball the ring is bigger and beats
        const boost = carrying && passMarkBoostOn();
        const k = boost ? 1.3 + 0.12 * Math.sin(modeClock * 9) : 1;
        if (mark.scaling.x !== k) mark.scaling.set(k, 1, k);
        markMat.alpha = boost ? 1 : 0.85;
      }
      if (mark.isEnabled() !== !!at) mark.setEnabled(!!at);
    }
    const defence = carrierId === 'foeTeam';
    const brace = !!me.slot.intent.brace;
    const want = hintFor({
      defence, board: !!board, shotUp: arc.active || mateArc.active || !!foeDunkFlight || mateShooting, theirPass: foePass.active,
      gathering: defence && !!driver && driveK > 0 && driveK >= 1 - GATHER_TELL_SEC / driveSec,
      paintWarn: carrierId === 'me' && paintSec > THREE_SECOND_LIMIT - 1,
      dunking, showtime: showtimeCam, shooting, carrying, mateHasBall: carrierId === 'mate0' || carrierId === 'mate1',
      posting, nearRim: distXZ(me.char.root.position, RIM_FLOOR) < DUNK_RANGE, set: carrying && speed01 < 0.1,
      // CO-7 (K3 K4): with the brace or the post held, the line says what the right stick is now, in this device's words
      brace, device: carrying && (posting || brace) ? cueDevice(ctx) : undefined,
    });
    const turned = hintDefence !== defence;
    if (!hintSwap(hintShown, want, modeClock - hintAt, turned)) return;
    hintShown = want; hintAt = modeClock; hintDefence = defence;
    putHud(ctx, { hint: want });
  }
  /** IMPROVE (2026-10-06) #14: THE BODY LAYERS' LEVEL OF DETAIL, once an update. Each of the six bodies ran its posture, drag, lean,
   *  hinge, carry and foot pin every frame, the lean with forced world-matrix walks. An OFF-BALL AI body — not the carrier, their
   *  driver or the swing's target, not in the air, in a shot, a contest, a screen or on the floor — that is off-screen skips its
   *  posture, drag and lean; one far from the camera skips the drag and the lean and rebuilds its posture feed every other frame
   *  (threevthreeRules.lodFor; the hinge, the carry and the feet run as ever). The hero is always full. */
  function lodTick(ctx: ModeContext): void {
    const cam = ctx.scene.activeCamera; if (!cam) return;
    const planes = ctx.scene.frustumPlanes, camPos = cam.globalPosition, cb = carrierBody();
    for (let i = 1; i < bodiesAll.length; i++) {
      const b = bodiesAll[i];
      const offBall = b !== cb && b !== driver && b !== foePassTo && b.jumpAge === Infinity && b.shotWin === 'none' && !b.floored
        && b !== foeHandUp && b !== foeBlocker && b !== posterVictim?.body && b !== victimSlide?.body && !b.screenHeld;
      const onScreen = !planes?.length || !b.lodMesh || b.lodMesh.isInFrustum(planes);
      b.lod = lodFor(b.lod, { offBall, onScreen, distM: Vector3.Distance(camPos, b.char.root.position) });
    }
  }
  /** IMPROVE (2026-10-06) #13: is any carry dribbling — the six carries in a list built at load (this was a spread of the map's
   *  values and a .some() every frame). */
  function anyCarryActive(): boolean { for (let i = 0; i < carryList.length; i++) if (carryList[i].active) return true; return false; }
  /** IMPROVE (2026-10-06) #9: what every ending posts — the box score rides the stats (lib/proofLine prints it on the end card). */
  function endStats(): Record<string, number> { return { foeScore, assists, ...box, ...(overtimes ? { overtimes } : {}) }; }   // NB-3: an overtime game says so (the card's headline, the proof line)
  /** lane/hoops-round2 HOP-04: too many hand-checks — the Ref's HAND-CHECK; the handler's team keeps the ball (core/Ref). */
  function handCheckFoul(ctx: ModeContext, by: 'ai' | 'me', onMe: boolean): void {
    if (whistle.dead) return;   // lane/rig-bar-whistle
    if (whistle.scored) return;   // lane/rig-bar-dead: a basket ends the play
    const call = judge('hand_check', by === 'ai' ? { offense: 'me', fouled: 'me' } : { offense: 'foe', fouled: 'foe' });
    if (call.whistle) SoundKit.play('whistle');
    mic?.say({ moment: 'game.foul' });   // THE MIC: the whistle
    putHud(ctx, { banner: `${call.banner} — ${call.ball === 'me' ? 'YOUR BALL' : 'THEIR BALL'}` });
    bannerClearLater(ctx, 900);
    console.info(`[3V3-REF] ${call.id} (${by === 'ai' ? `their hand on ${onMe ? 'me' : 'my mate'}` : 'my hand on their driver'}) → ${call.ball}`);
    if (by === 'me') driveStolen = true;
    handOver(700, by === 'ai' ? 'foe' : 'me', () => (call.ball === 'me' ? resetPossession(true) : void opponentPossession(ctx)));
  }
  /** lane/hoops-round2 HOP-03: the team defence's call, said once (the switch shares the scram switch's banner throttle). */
  function teamDCall(ctx: ModeContext, e: NonNullable<TeamDEvent>): void {
    if (e.kind === 'switch') {
      console.info(`[3V3-DEF] switch on the screen: foe${e.a} ↔ foe${e.b}`);
      if (performance.now() - switchBannerAt > 4000) { switchBannerAt = performance.now(); bannerFlash(ctx, 'THEY SWITCHED', 700); }
    } else if (e.kind === 'double') {
      console.info(`[3V3-DEF] double team: foe${e.by} doubles ${e.on === 0 ? 'me' : `mate${e.on - 1}`}`);
      bannerFlash(ctx, 'DOUBLE TEAM!', 800);
    } else console.info(`[3V3-DEF] double off (${e.why}): foe${e.by} recovers`);
  }
  function carrierBody(): Body | null {
    if (carrierId === 'me') return me;
    if (carrierId === 'mate0') return mates[0];
    if (carrierId === 'mate1') return mates[1];
    return null;
  }
  /** HOOPS MOTION phase 3: who has the ball on their dribble right now — my team's carrier, or THEIR driver (the 3v3 foes had no carry:
   *  the driver ran the whole drive with the ball glued in one hand, V:clips). The driver bounces it until his finish's tell. */
  function dribblerNow(): Body | null {
    if (carrierId !== 'foeTeam') return carrierBody();
    return driver && driverDribbling ? driver : null;
  }
  /** HOOPS MOTION phase 3: their finisher's hand, as drawn — a layup from the athlete's right of the rim finishes right, from his left
   *  left, away from me in close (pickLayupSide: the one visual-side helper; the side came from the WORLD's x, so the same drive read
   *  the inside hand one way down the floor) — and the ball is gathered into it (the layup clip lifted an empty hand when the side
   *  was not the carry's). A dunk or a jumper goes up in the right hand. */
  function rivalFinishHand(shooter: Body, plan: 'dunk' | 'layup' | 'jumper'): 'left' | 'right' {
    const side = plan === 'layup' ? pickLayupSide(shooter.char.root.position, RIM_FLOOR, shooter.char.root.rotation.y, me.char.root.position) : 'right';
    carries.get(shooter)?.update(0, 0, false);
    if (!(ball.metadata as { felReleased?: boolean } | undefined)?.felReleased) gatherBallToHand(ball, shooter.char.skeleton, hoopsHand(shooter.char, side));
    return side;
  }
  /** Does their driver still HAVE the ball — in his hand, or on his dribble (un-parented but his)? The hotfix's poke gate read
   *  `ball.parent`, which a live dribble clears. */
  function driverHasBall(): boolean {
    if (!driver) return false;
    if (ball.parent) return true;
    return !!carries.get(driver)?.active && !(ball.metadata as { felReleased?: boolean } | undefined)?.felReleased;
  }

  /** BIOMECH-HOOPS-WAVE1 G6 (the 1v1's giveBall discipline): every live dribble is PARKED before the ball is re-parented —
   *  a carry still active across the hand-off wrote its WORLD dribble point into the now hand-LOCAL ball (measured: the ball
   *  6 m from the hero, parented to his own hand, after a reset while he was dribbling; a one-frame warp on every steal). */
  function parkCarries(): void { carries.forEach((c) => c.update(0, 0, false)); }
  function giveBallTo(id: typeof carrierId): void {
    carrierId = id;
    parkCarries();
    const body = carrierBody();
    // HOOPS MOTION phase 3: every possession — a check, a pass's catch, a board — starts in the hand drawn on the athlete's right
    // (the carry's side survived the possession: S29, V:3v3 N2), gathered when it is within reach, straight in on a reset
    if (body) { const c = carries.get(body); c?.reset(); gatherBallToHand(ball, body.char.skeleton, c?.handBone ?? hoopsHand(body.char)); }
  }

  // CALL FOR THE BALL (Elijah item 2, Oct 3 2026 9:35 PM PT). The PASS button already asks a question
  // ("throw it to a mate") when I carry; off the ball it asks the opposite one ("mate, throw it to ME") —
  // 2K's call-for-the-ball, hung on the same press instead of a new button, because that press already
  // means "I want the ball to move" in both directions.
  //
  // The teammate who has it answers RIGHT AWAY unless he is busy — mid-shot (mateShooting, shared across
  // both mates since only one shoots at a time), stunned/trapped (stunSec > 0, the same flag an ankle-
  // breaker or a drift sets), or down (floored). Busy: the call is heard (a callout, so a press is never
  // silent) and the ordinary flow decides what happens next — his own shot read (teammateShoots' contest-
  // weighted roll) or another call once he is free — exactly as if nobody had asked. There is no separate
  // "mid-dribble move" flag to read yet (3v3 mates don't run size-up moves — that's HOOPS-10PHASE-2 phase 5,
  // not landed); when it lands, add it to `busy` here.
  function callForBall(ctx: ModeContext): void {
    if (!(carrierId === 'mate0' || carrierId === 'mate1') || passFlight.active) return;
    const idx = carrierId === 'mate0' ? 0 : 1;
    const body = mates[idx];
    const busy = mateShooting || body.stunSec > 0 || body.floored;
    const now = performance.now();
    if (now - ballCallCalloutAt > 500) {
      ballCallCalloutAt = now;
      ctx.juice.callout('BALL!', busy ? '#94a3b8' : '#39ff88', busy ? 340 : 420);
    }
    if (busy) { console.info('[3V3-OFF] call for the ball — teammate busy, AI logic stands'); return; }
    SoundKit.play('uiTick', { pitch: 1.2, volume: 0.4 });
    const passFrom = passStartFor(ball, body.char.root);   // hoops-p05: read before the release (the world transform is kept)
    releaseBall(ball);
    passTargetId = 'me';
    lastPasserWasMe = false;   // the mate threw this one, not me — no assist to credit on whatever I do next
    slingPass = false;
    // H2e (owner): THE ALLEY-OOP, RECEIVED — a call made while cutting hard at the rim brings a LOB, led to where I will be, above the head;
    // the catch is the dunk (the pass's arrival, below)
    if (oopCut(me.char.root.position, me.drib.vel, RIM_FLOOR)) {
      passType = 'lob';
      const toOop = leadPoint(body.char.root.position, me.char.root.position, me.drib.vel, PASS_SPEED.lob).add(new Vector3(0, 2.4, 0));
      passFlight.start(passFrom, toOop, 'lob', 1); passBody(body.tree, 'lob');
      bannerFlash(ctx, 'LOB!', 500); mic?.expect({ moment: 'game.alleyoop' });
      console.info('[3V3-OFF] alley-oop lob to me on the cut');
      console.info('[3V3-OFF] call for the ball answered — mate passes it back');
      return;
    }
    passType = 'chest';
    // HOOPS-10PHASE-2 phase 6: led the same way the live pass is — a call made mid-cut still arrives on me, not
    // behind me.
    const toMe = leadPoint(body.char.root.position, me.char.root.position, me.drib.vel, PASS_SPEED.chest).add(new Vector3(0, 1.2, 0));
    passFlight.start(passFrom, toMe, 'chest', 1); passBody(body.tree, 'chest');
    console.info('[3V3-OFF] call for the ball answered — mate passes it back');
  }

  /** lane/h3-aware (#315 H3e): MY TEAMMATE WITH THE BALL READS AND PLAYS (modes/threevthreeMate) — the shot is teammateShoots (its odds on
   *  the ring, untouched), the swing a led chest pass to the open man (me first). Returns his read, or null while he cannot act. */
  function mateTurn(ctx: ModeContext, body: Body, i: number, dt: number): ReturnType<MateBall['step']> | null {
    const mb = mateBalls[i];
    if (passFlight.active || mateShooting || shooting || body.floored || body.stunSec > 0 || (ball.metadata as { felReleased?: boolean } | undefined)?.felReleased) { mb.drop(); return null; }
    const other = mates[1 - i] ?? null;
    if (humanOffence(body)) {   // lane/improve-hoops-2 phase 10: a remote human on this seat shoots and passes when HE presses
      mb.drop();
      const pr = pressOf(body);
      if (pr.shot) { console.info(`[3V3-NET] mate${i} (a remote human) shoots`); void teammateShoots(ctx, body, i); }
      else if (pr.pass) {
        const to: ('me' | 'mate0' | 'mate1')[] = other ? ['me', i === 0 ? 'mate1' : 'mate0'] : ['me'];
        const k = remotePassTarget(body.char.root.position, { x: body.slot.intent.moveX, z: -body.slot.intent.moveY }, [me, ...(other ? [other] : [])].map((b) => b.char.root.position), RIM_FLOOR);
        console.info(`[3V3-NET] mate${i} (a remote human) passes to ${to[Math.max(0, k)]}`);
        mateSwing(ctx, i, to[Math.max(0, k)], 0);
      }
      return null;
    }
    const t = mb.step(dt, { self: body.char.root.position, rim: RIM_FLOOR, me: me.char.root.position, other: other?.char.root.position ?? null, defenders: foePositions() });
    if (t.call === 'shoot') { console.info(`[3V3-OFF] mate${i} reads: shoot (${t.sinceCatchSec.toFixed(2)} s after the catch, ${t.offDrive ? 'off the drive' : 'off the catch'})`); void teammateShoots(ctx, body, i); }
    else if (t.call === 'pass') mateSwing(ctx, i, t.to === 'me' || !other ? 'me' : (i === 0 ? 'mate1' : 'mate0'), t.sinceCatchSec);
    else if (t.call === 'drive' && !t.offDrive) console.info(`[3V3-OFF] mate${i} reads: drive (${t.sinceCatchSec.toFixed(2)} s after the catch)`);
    return t;
  }
  /** lane/h3-aware (#315 H3e): my teammate moves the ball on — a chest pass led to the open man ('BALL BACK' when it comes to me). */
  function mateSwing(ctx: ModeContext, idx: number, to: 'me' | 'mate0' | 'mate1', heldSec: number): void {
    const body = mates[idx], target = to === 'me' ? me : mates[to === 'mate0' ? 0 : 1];
    const passFrom = passStartFor(ball, body.char.root);   // hoops-p05: read before the release
    releaseBall(ball);
    passTargetId = to; lastPasserWasMe = false; slingPass = false; passType = 'chest';
    const toT = leadPoint(body.char.root.position, target.char.root.position, to === 'me' ? me.drib.vel : target.vel, PASS_SPEED.chest).add(new Vector3(0, 1.2, 0));
    mateBrain(body)?.giveAndGo();   // lane/game-ai-teams: he passed it — the give-and-go cut (read only with hoops.teamCutsOn)
    passFlight.start(passFrom, toT, 'chest', 1); passBody(body.tree, 'chest');
    if (to === 'me') ctx.juice.callout('BALL BACK', '#22d3ee', 380);
    console.info(`[3V3-OFF] mate${idx} reads: swing it to ${to} (${heldSec.toFixed(2)} s after the catch)`);
  }

  /**
   * LEAVE THE FLOOR TO CONTEST. Returns true if the jump happened. One body, two callers: the raw A press and the
   * slot's `jump` edge — see the note on `PlayerSlot.Intent.jump` for why the block needed a wire of its own.
   */
  /** Schedule the banner's clear: the latest schedule wins, so an older flash's clear never wipes a newer banner (POLISH 2026-09-17:
   *  banners race one channel). IMPROVE (2026-10-06) #10: the clear is an expiry on the MODE's clock (tickClock), not a setTimeout —
   *  a banner flashed just before a pause is still up after it, and nothing fires into a disposed mode. */
  function bannerClearLater(_ctx: ModeContext, ms: number): void { bannerUntil = modeClock + ms / 1000; }
  function bannerFlash(ctx: ModeContext, text: string, ms = 800): void {
    if (modeClock < otBannerHold) return;   // NB-3: the overtime's banner is not cut off by a passing call (THEY SWITCHED at the check)
    putHud(ctx, { banner: text });
    bannerUntil = modeClock + ms / 1000;
  }
  /** IMPROVE (2026-10-06) #10 #17: a beat on the mode's clock — it holds while the game is paused and dies with the mode. */
  function after(sec: number, fn: () => void): void { timers.push({ at: modeClock + sec, fn }); }
  /** …advanced once per update(): due beats in the order they fell due, then the banner's expiry. */
  function tickClock(ctx: ModeContext, dt: number): void {
    modeClock += dt;
    for (let i = 0; i < timers.length;) {
      if (timers[i].at <= modeClock) { const t = timers.splice(i, 1)[0]; t.fn(); } else i++;
    }
    if (bannerUntil > 0 && modeClock >= bannerUntil) { bannerUntil = 0; putHud(ctx, { banner: '' }); }
  }
  /** lane/touch-3v3 (hoops.threesDeck): the ball is in my hands and I am free to fake a pass with it. */
  function fakeable(): boolean {
    return threesDeckOn() && carrierId === 'me' && !shooting && !dunking && !gather && !finish && !passFlight.active && !arc.active && !mateArc.active && !board && !whistle.dead && !ended;
  }
  /** IMPROVE (2026-10-06) #11: THE HUD KEYS WRITTEN EVERY FRAME REACH THE HOST ONLY WHEN THEY CHANGE. time (a Math.ceil a frame),
   *  onBall, turbo and the player state were four setHud calls a frame, and the host merges every write into React state (a
   *  re-render a frame for an unchanged number) — the synergy readout already compared first. EVERY write in this mode goes through
   *  here, so the memo can never disagree with what the host was last told; a key not in the set passes straight through. */
  const HUD_ON_CHANGE = new Set(['time', 'onBall', 'turbo', 'playerState', 'hint', 'passPreview', 'shotMeterT', 'shotMeterGreen', 'deck', 'deckRev']);
  function putHud(ctx: ModeContext, u: Record<string, HudValue>): void {
    let out: Record<string, HudValue> | null = null;
    for (const k in u) {
      const v = u[k];
      if (HUD_ON_CHANGE.has(k)) { if (hudMemo.has(k) && hudMemo.get(k) === v) continue; hudMemo.set(k, v); }
      (out ??= {})[k] = v;
    }
    if (out) ctx.setHud(out);
  }
  function contestJump(ctx: ModeContext): boolean {
    if (carrierId !== 'foeTeam' || myJumpAge !== Infinity) return false;
    myJumpAge = 0;
    latStart('block', 'block');   // CO-3
    console.info(`[3V3-DEF] my block jump at driveK ${driveK.toFixed(2)}`);
    me.tree.beat('bball_block_reach');   // BIOMECH-HOOPS-WAVE1: the block reach (was jump_up → idle, two owners on the rig)
    SoundKit.play('whoosh', { pitch: 1.2, volume: 0.35 });
    // G4: a wasted jump says so
    if (driveK < 1 - (GATHER_TELL_SEC + 0.15) / driveSec) { bannerFlash(ctx, 'JUMPED EARLY — WAIT FOR THE RELEASE', 600); }
    return true;
  }

  /** THE WHISTLE STOPS THE PLAY (hoops/whistle, hoops.whistleStopsPlay): the call's hand-over, once everyone is down. */
  const whistle = new Whistle(() => possessionToken);
  function handOver(ms: number, against: 'me' | 'foe', go: () => void): void {
    whistle.handOver(ms, against, later, () => dunking || shooting || !!finish || !!foeDunkFlight || !!mateDunkFlight || arc.active || mateArc.active, go);
    if (whistle.dead) { dunkGather = null; shotBuffer.clear(); }
  }
  /** A possession-changing timer: only fires if the possession it was scheduled in is still the live one. IMPROVE (2026-10-06) #10
   *  #17: on the mode's clock (after) — it waits out a pause, and dispose ends it (ended, the token bumped, the queue emptied). */
  function later(ms: number, fn: () => void): void {
    const tok = possessionToken;
    after(ms / 1000, () => { if (!ended && possessionToken === tok) fn(); });
  }
  /** HOTFIX (2026-09-24): a possession change ENDS a live board. Neither resetPossession nor opponentPossession cleared it, so a
   *  board still live when the possession moved on (the release-time race timer below, a whistle, the dev seams) kept running in
   *  the NEXT possession: liveBoard went on awarding "YOUR BOARD" / "THEIR BOARD" off a ball that was already in a hand. */
  function dropBoard(): void {
    if (!board) return;
    board = null; endChase(); ballSim.stop();
  }
  function resetPossession(toMe = true): void {
    if (hoopsFx?.deadBall(() => resetPossession(toMe))) return;   // vis-hoops-court: a replay of the possession's best moment first
    possessionToken++;
    for (const f of foes) f.reach?.reset();   // #273 T-A: a showing reach ends with the possession
    dropBoard();
    goaltendCalled = false; foeShotScored = false; paintSec = 0; paintWarned = false;   // one goaltend per shot, and the paint clock is per possession
    // every body is about to be teleported; a reset is not an acceleration (nor a run: the movers stand, the pins let go)
    for (const b of everyBody()) { b.motion.reset(); b.mover?.stop(); b.plant?.release(); b.wasPlanting = false; b.react = null; b.layers?.reset(); } strongHand = STRONG_HAND_IDLE; tapRelease = null; hopRelease = null;   // H2d / H2e
    me.char.root.position.set(0, 0, 6);
    // MODE-STICK-FACE (2026-09-07): face the rim AND tell the dribble so. The movement layer's facing starts at 0 no
    // matter which way the model spawned, and a push AGAINST the facing is a back-pedal that keeps the chest where it
    // is (DribbleController) — so with the hero spawned facing +z and the rim at −z, push-forward ran him BACKWARDS
    // to the rim for the whole drive (measured: facing·travel −1 for 4.4 m/s). 1v1 has always called setFacing(π).
    me.char.root.rotation.y = Math.PI; me.drib.setFacing(Math.PI);
    mates[0].char.root.position.set(-4.8, 0, 5.8);
    mates[1].char.root.position.set(4.8, 0, 5.8);
    foes.forEach((f, i) => f.char.root.position.set(-4.5 + i * 4.5, 0, -0.8 - i * 1.1));
    ctx0?.camDirector.snapTo(me.char.root.position, RIM);   // POLISH: the bodies moved metres — the camera cuts to them, it does not chase
    shooting = false; mateShooting = false; currentShot = null;
    if (gather || finish || spin || posting) me.tree.release();   // HOOPS-MOVE-KIT-A/B: a held gather / finish / seal / pivot is lifted with the possession
    meFootClamper.reset(); ballReleaseBlender.reset(); gather = null; finish = null; spin = null; posting = false; spinCooldown = 0; spinArmed = 0; stickGestures = []; bufferedGesture = null; rStick.reset(); stickShot = null; shimmyLeft = 0; if (pausedDribble) { pausedDribble = false; me.drib.pause(false); } pumpWindow = 0; endDeadDribble(); banked = null; driveContest = null; finishFoul = false; passFakeCooldown = 0; threat = { ...THREAT_IDLE }; stickHeld = 0; stickPeak = 0; jabEligible = false; burstArmed = false; me.char.root.position.y = 0;
    clearDefense();
    // BIOMECH-HOOPS-WAVE1: the possession's clocks; a held shot is lifted, a floored body gets up
    driver = null; driveK = 0; dunkFlight = null; dunkFlush = null; mateArc.active = false; posterVictim = null; victimSlide = null; lastDunkKind = 'clean';
    for (const b of everyBody()) { b.shotWin = 'none'; b.landSec = 0; b.celebrateSec = 0; b.tree.releaseHold(); if (b.floored) { b.floored = false; b.stunSec = 0; b.tree.beat('karate_get_up'); } }
    if (toMe) giveBallTo('me');
    // O1/O3: one job each for the possession — one mate SCREENS my defender, the other spaces (alternating)
    endBoxOut();
    screenTurn = (screenTurn + 1) % 2;
    mates.forEach((m, i) => mateBrain(m)?.setJob(i === screenTurn ? 'screen' : 'space'));
  }

  return {
    modeId: 'threevthree', mood: 'goldenHour', camPreset: 'team',
    intro: 'walkIn', replay: true, replayCast: () => ({ bodies: bodiesAll.map((b) => b.char.root), loose: [ball] }),   // vis-hoops-court: the broadcast opens and replays the possession's best moment
    replaySkipAny: replaySkipOn,   // hoops-flow (owner 2026-11-12): any press — a flick, a trigger, a tap — skips the replay and the ball comes back
    // HOOPS BODY (2026-10-07): the body plays my man through his ControlSource; its claimed events land here
    body: COURT_BODY,
    onBody: (_ctx: ModeContext, ev: BodyEvent, view: BodyView): boolean => bodyCtl?.see(ev, view) ?? false,
    // NB-1 (HONEST-START): load() ran at page load, before the start screen's OPPONENT pick — this run plays the pick
    onPlay() {
      if (myScore !== 0 || foeScore !== 0) return;   // only before the first bucket
      gameSec = threeGameSec(); timeLeft = gameSec; if (ctx0) putHud(ctx0, { time: Math.ceil(timeLeft) });   // hoops-flow: the game clock this run plays (a knob read at READY, as the tier is)
      const tier = runTier();
      for (const r of reactives) r.setTier(tier);   // lane/hoops-round2 HOP-02: the pick's reaction delay
      evoStart();   // lane/hoops-powers
      const next = THREEV_TIER[tier] ?? THREEV_TIER.pro;
      if (next === knobs) return;
      knobs = next;
      for (const db of defenderBrains) db.setAggression(knobs.defenderAggression);
      console.info(`[3V3-RULES] at start: opponent ${tier} (poke ${knobs.defenderAggression}, layup ${knobs.layupPct}, jumper ${knobs.jumperPct}, swing ${knobs.kickChance} ×${knobs.maxPasses})`);
    },

    async load(ctx: ModeContext) {
      steadyOff?.(); steadyOff = steadyPass(ctx.scene);   // lane/hoops-steps-2: a clip that ends on one body no longer freezes another for a frame (anim.steadyPassOn)
      setModeSlideSteps(true);   // lane/hoops-steps: hoops.slideStepsOne may act here (dispose clears it)
      // ONE BUS PER MOUNT, OWNED BY THE HARNESS. This mode built its own, which worked and was
      // INAUDIBLE: the crowd swell and the tier sting are bound to the harness's bus, and there was
      // exactly one onTierChange subscriber in the game. Same reports, same weights, now heard.
      mbus = ctx.momentum;
      ctx0 = ctx;
      // IMPROVE (2026-10-06): a fresh run's clock, HUD memo, hint, box score, swing and drive state — the closure outlives a run
      modeClock = 0; bannerUntil = 0; timers.length = 0; lastUpdateMs = -1; foeDriveTick = null; meFlightTick = null; foeFlightTick = null; mateFlightTick = null; mateDunkFlight = null;
      ctx.camDirector.holdAir(false);   // CAM-4: no flight, so no dunk framing held over from the last run
      hudMemo.clear(); hintShown = ''; hintAt = 0; hintDefence = null; box = emptyBox(); foeShotPoints = 2;
      perfT.passes = 0; perfT.mateFga = 0; perfT.t0 = performance.now();   // lane/perf-grade (the chip's clock: from the load, READY included; onPlay's text is pinned by nb1-start-picks.test.ts)
      foePass.active = false; foePassTo = null; foePassFrom = null; foePassTok = -1; foeSwings = 0; markColor = '';
      defenderBrains.length = 0; marks = []; reactives.length = 0; teamD.reset();   // (+ lane/hoops-round2: the lenses, the team defence)   // #16: a second run on this closure pushed three MORE brains, and the switch (length === 3) never ran again
      // #3: the OPPONENT pick — PRO on a staked or head-to-head run (threevthreeRules.tierForRun), before the brains are built
      { const tier = tierForRun(typeof window !== 'undefined' ? window.location.search : '', readTier()); knobs = THREEV_TIER[tier] ?? THREEV_TIER.pro; runTierNow = tier;
        console.info(`[3V3-RULES] opponent ${tier} (poke ${knobs.defenderAggression}, layup ${knobs.layupPct}, jumper ${knobs.jumperPct}, swing ${knobs.kickChance} ×${knobs.maxPasses})`); }
      p6Location = ctx.location; p6MyStreak = 0;
      threeVenue = mountVenue(ctx, 'basketball_3v3', { keepGameplayCamera: true, location: ctx.location });
      choke = typeof window !== 'undefined' && (readChoke(window.location.search) || readCourtLayout('threevthree') === 'chokepoint');   // CHOKEPOINT COURT: the url, or the splash's remembered pick
      if (choke) { buildChoke(ctx); putHud(ctx, { court: 'CHOKEPOINT' }); console.info('[3V3-CHOKE] the chokepoint court: 4 rails'); }
      if (!threeVenue) { VenueKit.buildCourt(ctx.scene, 'venice'); applyOceanCourt(ctx.scene, 'venice'); }
      const lm = loadMarks(); lm.mark('venue');   // lane/improve-hoops phase 3: the load's stages (logging only)
      const spawnBody = async (
        pos: Vector3, tint: string | undefined, ai: boolean,
        aiKind: 'teammate' | 'defender', slotAngle = 0, markIndex: number | null = null,
      ): Promise<Body> => {
        // IMPROVE (2026-10-06) #16: everything that depends on the ORDER of the spawns is decided here, before the first await — the
        // five AI bodies load together now (Promise.all below), so whatever ran after the load ran in the order the loads finished.
        // NETPLAY (2026-09-12): with ?net=<room> the FIRST AI seat becomes a remote player — one human opponent among the AI, which is
        // the smallest honest step for a 6-body mode. The rest keep their brains. No flag, no change.
        // lane/online-play (2026-11-21): EVERY AI seat can be a human (up to six, lib/net/seats.ts): the body's key is decided here,
        // before the await, in spawn order; its slot reads the human on that seat while one is in the room, its brain otherwise
        const netKey = !ai ? 'me' : aiKind === 'teammate' ? `mate${netMates++}` : `foe${markIndex ?? 0}`;
        const takeNetSeat = !!net && ai && !netSeatTaken && !net.play.enabled;   // (the old one-seat rule, kept for net.mirrorOn 0)
        if (takeNetSeat) netSeatTaken = true;
        let brain: TeammateBrain | DefenderBrain | null = null;
        let aiSource: TeammateBrain | ReactiveDefender | null = null;   // lane/hoops-round2 HOP-02: what the slot polls (a defender through its lens)
        if (ai) {
          if (aiKind === 'teammate') brain = new TeammateBrain(slotAngle);
          else { const db = new DefenderBrain(knobs.defenderAggression, markIndex); defenderBrains.push(db); marks.push(markIndex ?? 0); brain = db; }
          if (brain instanceof DefenderBrain) { const rd = new ReactiveDefender(brain); rd.setTier(runTierNow); reactives.push(rd); aiSource = rd; } else aiSource = brain;   // lane/hoops-round2 HOP-02   // #3: the tier's poke (0.55 = PRO)
        }
        const char = ai
          ? await CharacterPipeline.spawnNpc(ctx.scene, cfg.heroUrl, { position: pos, tint, rosterSeed: `${tint}@${pos.x.toFixed(1)},${pos.z.toFixed(1)}`, startClip: SPORT_CLIP.idle })   // rival bodies (2026-10-16): one person per spot, not one per team
          : await CharacterPipeline.spawnPlayer(ctx.scene, cfg.heroUrl, { position: pos, startClip: SPORT_CLIP.idle });
        applyInertialBlend(char.animator);   // AF-1: off (the knob's default) leaves the body linear
        // TEAM KITS (suite pass, 2026-09-16). Six kit bodies in the roster's own tops read as one pickup crowd — the eye
        // had no way to tell a teammate from a defender but the hero's purple. The AI bodies wear their team's jersey
        // (the tint used to be only a roster SEED; the roster's baked kit ignored it); the hero keeps the wardrobe he
        // chose, because he is the one you steer and that is how you find him.
        if (ai) {
          const side = aiKind === 'teammate' ? 'mine' : 'theirs';
          tintGarmentSlot(char, SLOT_KEYS.jersey, TEAM_JERSEY[side]);
          // STYLE PASS S3 (owner 2026-10-16): the team colour is on the TOP; the bottoms stay the player's own. The shorts take it
          // only on a body whose top the jersey keys miss (HP-5's fallback: such a body would otherwise wear no team colour at all)
          const topTinted = char.meshes.some((m) => SLOT_KEYS.jersey.some((k) => `${m.name} ${m.material?.name ?? ''}`.toLowerCase().includes(k)));
          if (!topTinted) tintGarmentSlot(char, SLOT_KEYS.shorts, TEAM_SHORTS[side]);
        }
        char.secondary?.setLookTarget(() => (ai ? null : bankLook.target()) ?? ball?.position ?? null);   // Phase 2: all six watch the ball (hoops-shot-content: the hero on the glass through a called bank)
        neverBindPose(char.animator, SPORT_CLIP.idle);
        rightHandDunks(char.animator, char.skeleton);   // DUNK MOTION phase 11 (owner: right-handed "every dunk, every body"): all six
        rightHandHoops(char.animator, char.skeleton);   // HOOPS MOTION phase 3: the whole bball_* family too (captures included) — all six
        leftDribbleTwins(char.animator, char.skeleton); leftMoveTwins(char.animator, char.skeleton);   // hoops-moves (owner 10-20): + the spin's left-hand body (anim/leftMoveTwins)   // HOOPS MOTION phase 4b (U4): the dribble loops in the left hand too — hoops-handle (owner 10-17): on all six, the AI handlers cross as well (core/AiBallHand); HOOPS-TWO-HAND-CROSS: all six loop in the left hand
        installSafePlay(char.animator, 'threevthree');
        ctx.groundLock?.track(char.root, char.skeleton);
        // PERSPECTIVE. `allies` and `foes` used to be the same two functions for
        // everyone, so a DEFENDER was handed the player's team as its allies and
        // its own team as its foes — exactly backwards. It did not matter while
        // DefenderBrain ignored both, and would have silently produced a defence
        // that marked its own teammates the moment it stopped ignoring them.
        // getAbsolutePosition, NOT .position — while carried, the ball is
        // parented to the carrier's hand and .position is palm-local (~origin).
        // Brains anchored on it read the ball as permanently at the rim:
        // defenders never saw a carrier (markHasBall could not be true) and
        // never played on-ball defence at all. Same bug as 1v1, same seam.
        const world = aiKind === 'teammate'
          ? { ball: () => ball.getAbsolutePosition(), hoop: () => RIM, allies: allyPositions, foes: foePositions }
          : { ball: () => ball.getAbsolutePosition(), hoop: () => RIM, allies: foePositions, foes: allyPositions };
        const sbsSeat = !!sbs && !net && ai && !!brain && netKey === 'foe0';   // lane/hoops-online: P2's body (AI until P2 tips off)
        const slot = sbsSeat
          ? new PlayerSlot('foe0', sbsSource(ctx, new AISource(char.root.position, world, aiSource ?? brain!)), false)
          : takeNetSeat
          ? new PlayerSlot('net1', net!.sourceFor('net1'), false)
          : ai && brain && net?.play.enabled
            ? new PlayerSlot(netKey, net.seatSource(netKey, new AISource(char.root.position, world, aiSource ?? brain)), false)
          : ai && brain
            ? new PlayerSlot('ai', new AISource(char.root.position, world, aiSource ?? brain), false)
            : new PlayerSlot('me', agentCtl ?? (bodyCtl ? new MergedControlSource(localSource, bodyCtl) : localSource), true);
        // BIOMECH-HOOPS-WAVE1: one animation owner per rig, and the Posture Poses layer (mounted here, BEFORE the carries —
        // the dribble arm solves against the posed shoulders); the layer owns the eyes
        char.secondary?.setLookTarget(() => null);
        const body: Body = { char, slot, drib: new DribbleController(), stunSec: 0, vel: new Vector3(), jumpAge: Infinity, reachCooldown: 0, brain, screenHeld: false, tree: new BasketballAnimTree(char.animator), posture: null, layers: null, bio: { ...HOOPS_INPUT_IDLE }, floored: false, shotWin: 'none', shotSec: 0, landSec: 0, celebrateSec: 0, speed01: 0, motion: new BodyMotion(),
          mover: ai ? new AiMover(aiKind === 'teammate' ? MATE_RUN_MPS : FOE_RUN_MPS) : null, plant: char.meshes[0] ? new FootPlant(char.skeleton, char.meshes[0] as never) : null, wasPlanting: false,
          lod: 0, lodMesh: char.meshes.find((m) => !!m.skeleton) ?? char.meshes[0] ?? null, feedKept: null, feedOdd: false };   // IMPROVE (2026-10-06) #14
        body.posture = mountPostureLayer(ctx.scene, char.skeleton, char.root, () => postureFeed(body), `3V3-PP-${ai ? aiKind : 'me'}`);   // IMPROVE (2026-10-06) #14: through the level of detail
        // HOOPS MOTION phase 3c: THE MOTION LAYERS, mounted here (plan §3: "3v3 inside spawnBody") — the drag insert-first, the side lean
        // right after this body's posture layer; the ball and the hinge (the arms' last writer) come once the carries are on
        body.layers = mountMotionLayers({ scene: ctx.scene, skeleton: char.skeleton, root: char.root, hinge: false });
        if (ai && slideStepsOn()) { body.tree.attachAiSteer(HipSteer.for(ctx.scene, char.skeleton, char.root)); body.tree.attachAiLegs(MoveLegs.for(ctx.scene, char.skeleton, (n) => char.animator.groupFor(n), (n) => variantFor(n, char.animator.clipNames))); }   // lane/hoops-steps: a mate's and a rival's hips turn with his travel too, and his legs step under a raised hand
        DrawnFacing.for(ctx.scene, char.root); FootGlide.for(ctx.scene, char.skeleton, char.root);   // hoops-dip movement pass, every body: no one-frame facing snap is DRAWN (core/DrawnFacing: the game keeps the movement's); no foot skates over the floor (anim/footGlide)
        if (ai) body.layers.setGate(() => body.lod === 0);   // IMPROVE (2026-10-06) #14: a far or off-screen off-ball body skips the drag and the lean
        aware.mountStance(body, ctx.scene);   // lane/h3-aware (#313 H3c): the D stance's hold, first after the animations
        return body;
      };

      localSource = new LocalInputSource();
      // HOOPS BODY (2026-10-07, Mirror & coaching Phase 7): the body's reads merged into the pad's for MY body only (lib/move/bodyControlSource);
      // with no body in frame the merge IS the pad's Intent, so button play is unchanged
      bodyCtl = new BodyControlSource({ role: () => (carrierId === 'foeTeam' ? 'defense' : 'offense'), view: () => ctx.body?.() ?? null, meter: () => shotMeter ?? null, hand: () => carries.get(me)?.handAfterMove ?? 'Right', emit: (e) => ThreeVThreeMode.onInput(ctx, e) });

      net = attachNetplay('threevthree'); netSeatTaken = false; netMates = 0;   // no-op without ?net=
      sbs?.dispose(); sbs = null; sbsBody = null;
      if (!net && typeof window !== 'undefined' && sideBySideRequested(window.location.search)) {   // lane/hoops-online: the join card
        const seats = new SideBySide(ctx.input);
        sbs = seats;
        seats.onChange = () => putHud(ctx, seats.hud());
        seats.attach();
        putHud(ctx, seats.hud());
        console.info('[3V3-SBS] side by side: the join card is up');
      }
      // M69 (mirrors 1v1): when driven by an agent (?agent=1), the hero slot reads from the AgentControlSource
      // instead of local input. Human play is untouched — the bridge is only installed under the dev flag.
      agentCtl = agentBridge() ? new AgentControlSource() : null;
      if (agentCtl) { ctx.agent.control = agentCtl; ctx.agent.getScore = () => myScore; }
      me = await spawnBody(new Vector3(0, 0, 6), undefined, false, 'teammate');
      // hoops-builder phase B: the hero's ratings, and his body drawn at his playing height (casual runs; the standard frame otherwise)
      rated = await loadRatedTuning(ctx.scene.metadata); ratedBase = rated; evoSeedRun = undefined; heroDrawnScaled = ratedLookScale(rated) !== 1;
      if (heroDrawnScaled) applyProportions(me.char, { heightScale: ratedLookScale(rated), buildScale: 1 });
      console.info(`[3V3-RATED] ${ratedLog(rated)}`); lm.mark('body.hero');
      MoveDip.for(ctx.scene, me.char.skeleton, me.char.root, (n) => me.char.animator.groupFor(n));   // hoops-dip (owner 10-20; BEFORE MoveLegs: both insert first, so the pass runs moveLegs → the dip → the foot planter): the body sinks into the crossover / momentum cross / behind-the-back (anim/moveDip)
      LocoAccent.for(ctx.scene, me.char.skeleton, me.char.root, () => accentState(me.tree)); meRest.mount(ctx.scene, me.char.skeleton, me.char.root);   // (+ h3-handler: the protect's sink, same slot)   // hoops-dip movement pass: the decel step and the push-off drawn on the body (anim/locoAccent; after the posture, before the carries)
      me.tree.attachSteer(HipSteer.for(ctx.scene, me.char.skeleton, me.char.root));   // hoops-p05 (owner 2026-11-10, the hero's slide): built BEFORE MoveLegs (both insert first: the pass runs moveLegs → the steer → the dip)
      me.tree.attachLegs(MoveLegs.for(ctx.scene, me.char.skeleton, (n) => me.char.animator.groupFor(n), (n) => variantFor(n, me.char.animator.clipNames)));   // H2: the legs keep running under a handle move (hoops-p05: + the name the animator really plays)
      ring?.dispose(); ring = mountPlayerRing(ctx.scene, me.char.root, { color: TEAM_JERSEY.mine, icon: readPlayerIcon() });   // PLAYER RING: the one you steer, in your team's colour
      // Each defender MARKS A MAN: allyPositions() is [me, mate0, mate1], so
      // 0/1/2 is a real matchup. Three defenders with no assignment all solved
      // for the same point between the ball and the rim and arrived in a heap,
      // which is what the first 3v3 screenshot showed.
      // IMPROVE (2026-10-06) #16: THE FIVE AI BODIES LOAD TOGETHER (they loaded one after another). Safe to overlap, read off the
      // pipeline: the container load is one cached promise per scene and url (set before its await, so five spawns share one load),
      // and everything after it in CharacterLibrary.spawn is synchronous for an NPC (the id counter is read in the same
      // continuation); the order-dependent parts here (the net seat, the defenders' brains and marks) are decided before
      // spawnBody's await, in this order. FootballRushMode spawns its pool the same way. The hero still loads first (the player).
      const [mate0, mate1, foe0, foe1, foe2] = await Promise.all([
        spawnBody(new Vector3(-4.8, 0, 5.8), '#22d3ee', true, 'teammate', Math.PI * 0.25),
        spawnBody(new Vector3(4.8, 0, 5.8), '#22d3ee', true, 'teammate', -Math.PI * 0.25),
        spawnBody(new Vector3(-4.5, 0, -0.8), '#ff2d78', true, 'defender', 0, 0),
        spawnBody(new Vector3(0, 0, -1.9), '#ff2d78', true, 'defender', 0, 1),
        spawnBody(new Vector3(4.5, 0, -3.0), '#ff2d78', true, 'defender', 0, 2),
      ]);
      mates = [mate0, mate1];
      foes = [foe0, foe1, foe2];
      sbsBody = sbs ? foes.find((f) => f.slot.id === 'foe0') ?? null : null;   // lane/hoops-online: P2's man
      bodiesAll = [me, ...mates, ...foes];   // #12: the six, once
      lm.mark('body.five');

      ball = MeshBuilder.CreateSphere('ball', { diameter: 0.24 }, ctx.scene);
      void dressBall(ball, 'basketball');   // Meshy ball skin rides the physics sphere (visual only)
      shotTrail?.dispose(); shotTrail = EffectsKit.ballTrail(ctx.scene, ball); shotTrailLevel = 'soft'; applyTrail(shotTrail, 'off'); shotTrailLevel = 'off'; shotTrail.stop();   // IMPROVE (2026-10-06) #8: off = not emitting
      rightHandBall(ball);   // HOOPS MOTION phase 3: rig LeftHand is the right hand on screen — its palm is the right's mirror
      carries.forEach((c) => c.dispose()); carries.clear();
      // HOOPS MOTION phase 3: A CARRY ON EVERY BODY — their three bounce the ball too (the hoops carry: stride-locked, crossing, gathered)
      // IMPROVE (2026-10-06) #15: the five AI carries skip the stride clock while they are not dribbling (ballCarry idleStride: false —
      // the root and both feet's world matrices recomputed every frame for five bodies without the ball); the hero's runs as ever
      for (const b of [me, ...mates, ...foes]) carries.set(b, mountBallCarry({ scene: ctx.scene, ball, root: b.char.root, skeleton: b.char.skeleton, hoops: true, idleStride: b === me }));
      carryList = [...carries.values()];   // #13: the carries, once (the loose-ball gate read them through a spread every frame)
      meReach?.dispose(); meReach = mountRimReach({ scene: ctx.scene, skeleton: me.char.skeleton, root: me.char.root, ball, rim: RIM, ringR: RIM_RADIUS, court: BOARD_NORMAL, others: () => bodiesAll.filter((b) => b !== me).map((b) => b.char.root) });
      foeReaches.forEach((h) => h.dispose()); foeReaches.clear(); if (slamReach()) for (const b of mateDunkOn() ? [...mates, ...foes] : foes) foeReaches.set(b, mountRimReach({ scene: ctx.scene, skeleton: b.char.skeleton, root: b.char.root, ball, rim: RIM, ringR: RIM_RADIUS, court: BOARD_NORMAL, slamOnly: true, others: () => bodiesAll.filter((q) => q !== b).map((q) => q.char.root) }));
      for (const b of [me, ...mates, ...foes]) { b.layers?.setBall(ball); b.layers?.mountHinge(); }   // HOOPS MOTION phase 3c: the hinged arm LAST, after the carries and the reach
      handSmooths.forEach((h) => h.dispose()); handSmooths.clear();
      contactReacts.forEach((h) => h.dispose()); contactReacts.clear();
      for (const b of [me, ...mates, ...foes]) {
        handSmooths.set(b, mountHandChangeSmooth({ scene: ctx.scene, skeleton: b.char.skeleton, readCarry: () => { const c = carries.get(b); return c ? { active: c.active, hand: c.hand === 'Left' ? 'Left' : 'Right', speedMps: b.vel.length(), timeSec: performance.now() / 1000 } : null; } }));
        contactReacts.set(b, mountContactReactVaried({ scene: ctx.scene, skeleton: b.char.skeleton }));
      }
      contactPoses?.dispose(); handChecks.reset(); contactPoses = mountContactPoses(ctx.scene, () => handChecks.pairs);   // lane/hoops-round2 HOP-04: after the hinge (drawn only, put back after the draw)
      { const mc = carries.get(me); me.layers?.setContactHands(() => mc?.move?.contactRig ?? []); }   // HOOPS MOTION phase 4b (U21): a move's contact hands skip the drag
      // lane/anim-polish: planted feet, the head on the man / the ball, the hands on the ball — every body, drawn only (put back after the draw).
      // The on-ball defender is the defending body nearest the man with the ball (assumption: nearest, so a switch or a double reads right)
      for (const h of polishes) h.dispose();
      { const loose = (): boolean => arc.active || mateArc.active || passFlight.active || !!board;
        const receiver = (): Body | null => (passFlight.active ? (passTargetId === 'me' ? me : mates[passTargetId === 'mate0' ? 0 : 1] ?? null) : null);   // the pass's catcher: his hands meet it
        const onBall = (b: Body): boolean => (passFlight.active ? b === receiver() : !loose() && (carrierId === 'foeTeam' ? b === driver : b === carrierBody()));
        const holder = (): Body | null => (loose() ? null : carrierId === 'foeTeam' ? driver : carrierBody());
        const onBallDefender = (): Body | null => { const c = holder(); if (!c) return null; const team = carrierId === 'foeTeam' ? [me, ...mates] : foes; let best: Body | null = null, bd = Infinity; for (const t of team) { const d = distXZ(t.char.root.position, c.char.root.position); if (d < bd) { bd = d; best = t; } } return best; };
        polishes = [me, ...mates, ...foes].map((b, i) => mountAnimPolish({ scene: ctx.scene, skeleton: b.char.skeleton, root: b.char.root, ball, tag: i === 0 ? 'me' : i < 3 ? `mate${i - 1}` : `foe${i - 3}`,
          role: () => (onBall(b) ? 'carrier' : onBallDefender() === b ? 'defender' : 'offball'), man: () => holder()?.char.root.position ?? null, ballLoose: loose, onBall: () => onBall(b),
          dribbleHand: () => { const c = carries.get(b); return polishDribbleHand(b.char.skeleton, c?.active ? (c.crossing ? 'both' : c.handBone) : null); } })); }
      popGuard?.dispose(); popGuard = mountPopGuard(ctx.scene, [me, ...mates, ...foes].map((b) => b.char), () => ball);   // lane/hoops-anim: the drawn pose's pops eased (anim.popGuard), mounted after the polish
      ballSim = new BallSim(ball, 0.12);
      shotMeter = new ShotMeter();
      turbo = new TurboMeter();
      arc = new ShotArc();
      lm.mark('carries');
      ambient?.dispose(); ambient = EffectsKit.ambient(ctx.scene, 'venice');   // IMPROVE (2026-10-06) #17: kept, so dispose frees the gulls
      // IMPROVE (2026-10-06) #8: the second EffectsKit.ballTrail that stood here (untracked, 'soft' forever, never disposed) is gone:
      // it trailed every ball all game and hid the hot hand's trail below (momentum ≥ 70), which is the one that means something
      // #5 #6: the ring on the floor (the pass the button would throw / their ball-handler) — one disc, recoloured, hidden by default
      mark?.dispose(); markMat?.dispose();
      mark = MeshBuilder.CreateTorus('3v3_mark', { diameter: 1.05, thickness: 0.05, tessellation: 40 }, ctx.scene);
      markMat = new StandardMaterial('3v3_mark_mat', ctx.scene); markMat.disableLighting = true; markMat.alpha = 0.85;
      mark.material = markMat; mark.isPickable = false; mark.setEnabled(false);
      markShadowMover(mark);   // trim-3v3: hidden at the bake, its first showing and first move re-baked the phone shadow map (the worst frame)
      hoopsFx?.dispose(); hoopsFx = mountHoopsCourt(ctx, { kind: 'threevthree', rim: RIM, bodies: () => bodiesAll.map((b) => b.char.root), final: () => ended || buzzer, progress: () => overtimes ? 1 : Math.max(myScore / TARGET_SCORE, foeScore / TARGET_SCORE, 1 - timeLeft / gameSec),
        teams: { mine: () => mates.map((b) => b.char.root), theirs: () => foes.map((b) => b.char.root), mineColor: TEAM_JERSEY.mine, theirsColor: TEAM_JERSEY.theirs } });
      handleFx?.dispose(); handleFx = mountHandleFx(ctx, { carry: () => carries.get(me) ?? null });   // hoops-defense-fx
      hoopJuice?.dispose(); hoopJuice = new HoopJuice(ctx.scene, RIM);   // A+ P0: juice-only ring + net, material clones — no meshy_hoop_* transform is touched
      movingNet?.dispose(); movingNet = mountMovingNet(ctx.scene, RIM, () => ball, (ctx.scene.metadata as { felTier?: string } | null)?.felTier === 'mobile');   // lane/hoops-anim: the net moves (hoops.movingNet)
      rimNetFeel?.dispose(); rimNetFeel = mountRimNetFeel(ctx.scene, RIM);   // phase4 #23
      meter3d?.dispose(); meter3d = mountShotMeter3D(ctx.scene);
      ftLine?.dispose(); ftLine = new FreeThrowLine({ scene: ctx.scene, ball, rim: RIM, rimFloor: RIM_FLOOR, out: BOARD_NORMAL, tag: '3V3', meter3d: () => meter3d,   // hoops-shot-content
        shooter: () => ftBody(me.char, me.tree, carries.get(me) ?? null), others: () => [...foes, ...mates].map((b) => ftBody(b.char, b.tree, carries.get(b) ?? null)), held: () => me.slot.intent.actionHeld > 0.02,
        place: (b, p, yaw) => { b.root.position.copyFrom(p); b.root.rotation.y = yaw; if (b.root === me.char.root) me.drib.setFacing(yaw); for (const o of everyBody()) if (o.char.root === b.root) { o.vel.setAll(0); o.mover?.stop(); } },
        tickBodies: (dt, loop) => { for (const o of everyBody()) if (o !== me || loop) o.tree.update(ftIdleInput(dt, o === me)); },
        hud: (u) => putHud(ctx, u), banner: (t, ms) => bannerFlash(ctx, t, ms),
        score: (n) => { myScore += n; putHud(ctx, { score: myScore }); if (myScore < TARGET_SCORE) return false; ended = true; SoundKit.play('whistle'); micEnd('WIN'); ctx.end('WIN', myScore, endStats()); return true; },
        camera: (_dt, snap) => (snap ? ctx.camDirector.snapTo(me.char.root.position, RIM) : ctx.camDirector.update(me.char.root.position, FT_STILL, RIM)) });
      // THE MIC: one per run (the banks load in the background; the welcome waits for the first live frame, in micTick)
      mic?.dispose(); micParked?.dispose(); micParked = null;
      mic = new ModeMic(ctx, { groups: ['game', 'names'], court: ctx.location, players: { ...MIC_PLAYERS } });
      micOpened = false; micRunUs = 0; micCold = 0; micPointUs = false; micPointThem = false; micClock = false; micMateAt = 0; micLiveAt = null;
      for (const k of Object.keys(micTierAt)) delete micTierAt[k];
      micTierOff?.(); micTierOff = ctx.momentum.onTierChange((tier, prev) => micTier(tier, prev));   // the Game-Breaker climbing, called
      if (process.env.NODE_ENV === 'development') { const dev = (window as unknown as { __FEL_DEV__?: { hoopJuiceUsed?: unknown } }).__FEL_DEV__; if (dev) dev.hoopJuiceUsed = hoopJuice.used; }
      SoundKit.startAmbient('stadium');
      // `?handle=` — the same probe override 1v1 carries. Chain depth is only reachable at a real handle,
      // so without this the 3v3 vocabulary could be shipped and never actually driven past depth 1.
      if (typeof window !== 'undefined') {
        handle = rated.tuning.handle;   // hoops-builder: the Handle rating (BASELINE_HANDLE at 50); ?handle= below still wins
        const q = Number(new URLSearchParams(window.location.search).get('handle'));
        if (Number.isFinite(q) && q > 0) { handle = Math.max(0, Math.min(100, q)); console.info(`[3V3-HANDLE] handle ${handle} (override)`); }
      }
      evoStart();   // lane/hoops-powers: the court dealt at load (the tip re-deals it with the READY picks)
      if (process.env.NODE_ENV === 'development') { const dev = (window as unknown as { __FEL_DEV__?: { hoopsEvo?: unknown } }).__FEL_DEV__; if (dev) dev.hoopsEvo = () => evoC; }   // the evidence rig's seam (dev only)

      gameSec = threeGameSec(); myScore = 0; foeScore = 0; assists = 0; timeLeft = gameSec; ended = false; buzzer = false; overtimes = 0; otBannerHold = 0;   // IMPROVE (2026-10-06) #17: a second run on this closure started with the last run's horn blown (it ended at its first quiet frame)
      shotContest = 0; foeCloseMem = foes.map(() => 0);
      ctx.heroRef.current = me.char.root;
      ctx.objectiveRef.current = RIM;
      ctx.camDirector.setTeamHighView(RIM, () => bodiesAll, (b) => b.char.root.position);   // lane/improve-camera phase 8: the 1v1 high view for 3v3, behind `hoops.threeVThreeCam` (ships 0 = the follow, as shipped)
      ctx.camDirector.snapTo(me.char.root.position, RIM);
      threeVenue?.hidePlaceholders();  // M74: drop stand-ins now that real chars are in
      {   // lane/switch-on-2: seen from behind the play on a wide screen, the message pill stands beside the backboard, and a phone leaves the far beach props out
        const eng = ctx.scene.getEngine(), behind = (): boolean => cam2kHighOn() && ctx.camDirector.highActive && eng.getRenderWidth() > eng.getRenderHeight();
        ctx.juice.calloutSpot = () => (behind() ? CALLOUT_SPOT_BEHIND : uprightCalloutSpot(eng.getRenderingCanvas()));   // lane/touch-fix-1: on an upright phone it lay over the top button
        farBeach?.dispose(); farBeach = phoneTierOf(ctx.scene) ? mountFarBeachTrim(ctx.scene, behind) : null;
      }
      assertSpawned(ctx.scene, { hero: me.char.root, minWorldMeshes: 6, modeId: 'threevthree' });
      // lane/perf-grade: the live tally — the box, assists, my passes and my teammates' shots, the score and the clock (the HUD chip reads it about once a second)
      perfDrop?.(); perfDrop = perfLiveSource('hoops3v3', () => ({ assists, ...box, perfPasses: perfT.passes, perfMateFga: perfT.mateFga, perfScore: myScore, perfOpp: foeScore, perfTarget: TARGET_SCORE, perfSec: (performance.now() - perfT.t0) / 1000 }));
      lm.mark('court.fx');
      resetPossession(true);
      if (process.env.NODE_ENV === 'development') { const dev = (window as unknown as { __FEL_DEV__?: { hoopsPosture?: unknown } }).__FEL_DEV__; const seam = { me: () => me.posture?.layer.get() ?? null, foe: () => foes[0]?.posture?.layer.get() ?? null, bio: () => ({ me: { ...me.bio }, foe: { ...(foes[0]?.bio ?? {}) } }), carrier: () => carrierId, offense: () => { if (!ended) resetPossession(true); }, defend: () => { if (!ended) { resetPossession(false); void opponentPossession(ctx); } }, /* resetPossession(false) only RESETS: its toMe branch is the only thing that hands the ball out, so on its own it leaves the rock wherever it was and no drive ever starts. opponentPossession() is what a defensive possession actually IS here — the 1v1 seam's defend() calls startDefense() for the same reason. */ attackPhase: () => (driveK > 0 && driveK >= 1 - GATHER_TELL_SEC / driveSec ? 'gather' : driveK > 0 ? 'drive' : 'check'), driveK: () => driveK, driveSpeed: () => (driver ? driver.vel.length() : 0), takingCharge: () => takingCharge, flightK: () => (dunkFlight ? dunkFlight.k : foeDunkFlight ? foeDunkFlight.k : -1)   /* MY flight's clock first (the showtime press is timed off it), then the rival's */, luck: (v: number | null) => { defenseLuck = v; }, bumpAge: () => bumpAge, handUp: () => ({ me: meHandUp, foe: !!foeHandUp }), post: () => { const n = nearestLiveFoe(); return { posting, spinning: !!spin, brace: !!me.slot.intent.brace, can: canPostUp(me.char.root.position, RIM_FLOOR, n ? n.char.root.position : null), carrying: carrierId === 'me', shooting, finish: !!finish, gather: !!gather, foeStun: n ? n.stunSec : -1, armed: spinArmed, pump: pumpWindow, glass: !!banked, held: me.tree.held ?? '' }; }, driverRoot: () => driver?.char.root ?? null, block: () => (ctx0 ? contestJump(ctx0) : false), /* the block with no bridge latency: the lab's jump was landing at driveK 1.00 behind its own steer queue */ ended: () => ended, kinetic: () => { const d = driver; const dv = d ? d.char.root.position.subtract(me.char.root.position) : null; const dist = dv ? Math.hypot(dv.x, dv.z) : -1; return { ...kin, synergy: synergy.value, overdrive: synergy.overdriveLeft, ltHeld, slipping, meSpeed: Math.hypot(me.drib.vel.x, me.drib.vel.z), dist, closing: d && dv && dist > 1e-3 ? -(driverVelEst.x * dv.x + driverVelEst.z * dv.z) / dist : 0, driveK, turbo: turbo.t01, carrier: carrierId, mateBurst: [...mateBurst], intent: { moveX: me.slot.intent.moveX, moveY: me.slot.intent.moveY, sprint: me.slot.intent.sprint }, choke, railRuns, railNow, inLane: inChokeLane(me2()), gates: { paused: me.drib.paused, stun: meStunSec, floored: meFloored, land: me.landSec, celebrate: me.celebrateSec, shooting, dunking, vault: !!vault } }; }, synergyAdd: (n: number) => { if (synergy.add(n) && ctx0) igniteOverdrive(ctx0); }, boxing: () => boxingOut,
          // NB-3 probe (lane/hoops-overtime): a forced tie — both sides on `pts`, `sec` left on the game clock — and the overtime read
          tank: () => { turbo.t01 = 1; return true; },   // hoops-gather (probe seam): the turbo tank full, as 1v1's poster() leaves it — a sprint trial after a sprint trial ran dry
          forceTie: (pts: number, sec: number) => { if (ended) return false; myScore = pts; foeScore = pts; timeLeft = sec; if (ctx0) putHud(ctx0, { score: myScore, foeScore }); return true; }, overtimes: () => overtimes,
          // O3: every body's job, its objective and how squarely it faces it (the probes' awareness read)
          cuts: () => me.drib.cuts,   // Phase 5 dev readout: the cut cost the movement has charged
          jobs: () => everyBody().map((b, i) => { const mb = mateBrain(b), db = foeBrain(b); const obj = b === me ? (carrierId === 'me' ? RIM : (driver?.char.root.position ?? ballWorld())) : objectiveFor(b); const p = bodyPos(b); const yaw = b.char.root.rotation.y; const v = b === me ? me.drib.vel : b.vel; return { id: b === me ? 'me' : isFoe(b) ? `foe${foes.indexOf(b)}` : `mate${mates.indexOf(b)}`, i, job: jobOf(b), phase: mb?.screen.phase ?? (db ? (db.fightingOver === null ? '' : db.fightingOver ? 'over' : 'under') : ''), x: p.x, z: p.z, y: p.y, speed: Math.hypot(v.x, v.z), facing: facingCos(yaw, p, obj), objX: obj.x, objZ: obj.z, boxing: !!(mb?.boxing || db?.boxing), root: b.char.root }; }), get foeRoot() { return driver ? driver.char.root : (foes[0]?.char.root ?? null); }, /* the man to guard is whoever is DRIVING */ carry: () => ({ mine: carrierId === 'me', active: !!carries.get(me)?.active, side: carries.get(me)?.side ?? '', hand: carries.get(me)?.hand ?? '' }), /* HOOPS MOTION phase 3: which foe is dribbling (the probe's carrier for their possession) */ foeCarrier: () => (carrierId === 'foeTeam' && driver && carries.get(driver)?.active ? `foe${foes.indexOf(driver)}` : ''), carryHands: () => { const o: Record<string, string> = {}; for (const [b, c] of carries) if (c.active) o[b === me ? 'me' : isFoe(b) ? `foe${foes.indexOf(b)}` : `mate${mates.indexOf(b)}`] = c.hand[0]; return o; }, nearestFoeRoot: () => foes.reduce<Body | null>((b, f) => !b || Vector3.Distance(f.char.root.position, me.char.root.position) < Vector3.Distance(b.char.root.position, me.char.root.position) ? f : b, null)?.char.root ?? null,
          // H2 leftovers probes (poster()/standing() are 1v1's): the geometry for a MATE'S ALLEY-OOP and an AI PUTBACK, set once — the real
          // lob, the real catch and the real board decide what happens
          lobTo: (id: 'mate0' | 'mate1') => { if (ended || passFlight.active || carrierId !== 'me') return false; const m = mates[id === 'mate0' ? 0 : 1]; const out = me.char.root.position.subtract(RIM_FLOOR); out.y = 0; if (out.lengthSquared() < 1e-4) out.set(0, 0, 1); out.normalize(); m.char.root.position.set(RIM_FLOOR.x + out.x * 2.2 + out.z * 1.2, 0, RIM_FLOOR.z + out.z * 2.2 - out.x * 1.2); parkCarries(); releaseBall(ball); passType = 'lob'; passTargetId = id; lastPasserWasMe = true; slingPass = false; passFlight.start(me.char.root.position.add(new Vector3(0, 1.4, 0)), m.char.root.position.add(new Vector3(0, 2.4, 0)), 'lob', 1); console.info(`[3V3-OFF] probe lob to ${id}`); return true; },
          boardAt: (id: string) => { if (ended || arc.active || mateArc.active || passFlight.active) return false; const b = id === 'me' ? me : id.startsWith('mate') ? mates[Number(id.slice(4))] : foes[Number(id.slice(3))]; if (!b) return false; const out = me.char.root.position.subtract(RIM_FLOOR); out.y = 0; if (out.lengthSquared() < 1e-4) out.set(0, 0, 1); out.normalize(); const spot = RIM_FLOOR.add(out.scale(0.7)); for (const o of everyBody()) if (o !== b && distXZ(o.char.root.position, spot) < 2.6) o.char.root.position.copyFrom(spot.add(out.scale(3.2)).add(new Vector3(-out.z, 0, out.x).scale((everyBody().indexOf(o) - 2.5) * 1.1))); b.char.root.position.set(spot.x, 0, spot.z); parkCarries(); releaseBall(ball); ballSim.launch(new Vector3(spot.x, 2.28, spot.z), new Vector3(0, 0, 0)); board = { age: 0, contestedCalled: false, shooter: id.startsWith('foe') ? 'foe' : 'me' }; console.info(`[3V3-BOARD] probe board at the iron for ${id}`); return true; } }; if (dev) dev.hoopsPosture = seam; (ctx.scene.metadata ??= {}).threevthree = seam; }   // BIOMECH-HOOPS-WAVE1 probes
      // lane/perf-grade: the grade rig's seam (dev only) — play to n instead of the run's target (the real ending, ctx.end, inside one hold)
      if (process.env.NODE_ENV === 'development') (ctx.scene.metadata ??= {}).perfGrade = { playTo: (n: number) => { TARGET_SCORE = n; putHud(ctx, { target: n }); } };
      if (process.env.NODE_ENV === 'development') {   // CO-3: the probe's API, beside the posture seams
        latency?.reset();
        const latApi = { stats: () => latency?.stats() ?? {}, samples: () => latency?.samples() ?? [], table: (minN = 20) => pressTable(latency?.stats() ?? {}, minN), reset: () => latency?.reset() };
        const latDev = (window as unknown as { __FEL_DEV__?: { hoopsLatency?: unknown } }).__FEL_DEV__;
        (ctx.scene.metadata ??= {}).hoopsLatency = latApi; if (latDev) latDev.hoopsLatency = latApi;
      }
      putHud(ctx, {
        score: myScore, foeScore, target: TARGET_SCORE, time: timeLeft, ast: assists, period: '',   // NB-3: regulation (the clock chip reads OT in overtime)
        // IMPROVE (2026-10-06) #7: no ~380-character control string here any more — the hint is one line for the state you are in
        // (tickHint); the full lists are on the pause screen (threevthreeRules CONTROLS_*, the CONTROLS panel's OFFENSE / DEFENSE groups)
      });
    },

    onInput(ctx: ModeContext, e: FelInput) {
      SoundKit.unlock();
      localSource.feed(e);
      latency?.feed(e, pressDevice((globalThis as { event?: unknown }).event, ctx.input.gamepadActive, e.src), performance.now());   // CO-3
      if (net?.play.drawing) return;   // lane/online-play: another page runs the game — my presses ride my slot to it
      if (e.t === 'trigger' && e.side === 'L') ltHeld = e.value > 0.5;   // HOOPS KINETIC: LT is the drift modifier
      // HOOPS KINETIC: the poke on defense is a PARRY-VAULT when the driver is arriving, a DRIVE-BY when I am running beside him
      // HOTFIX (2026-09-24): …while he still HAS it (ball.parent: his hand). His shot is up, his miss is a live board now (not a
      // 900 ms race), and a poke at the empty-handed shooter "stripped" him and re-launched the rebound from wherever it was.
      if (e.t === 'button' && e.btn === 'X' && e.pressed && carrierId === 'foeTeam' && driver && driverHasBall() && !driveStolen && !foeDunkFlight && meStunSec === 0 && !vault && !meFloored && !ended) {
        const d = driver.char.root.position.subtract(me.char.root.position); d.y = 0; const dist = d.length();
        const closing = dist > 1e-3 ? -(driverVelEst.x * d.x + driverVelEst.z * d.z) / dist : 0;
        if (parryVaultRead(dist, closing, driveK > 0 ? 'drive' : 'check')) { parryVault(ctx); return; }
        if (driveByRead({ x: me.drib.vel.x, z: me.drib.vel.z }, me.char.root.position, driver.char.root.position)
          && driveByHandOk(me.char.root.position, driver.char.root.position, ballWorld())) { driveBySteal(ctx); return; }   // improve-hoops-2 4c (knob hoops.driveByHandOn, off): the poke's hand test too
      }
      if (e.t === 'stick' && e.side === 'R') {   // MODE-STICK-FACE: R stick → the look orbit — except on the floor with the ball: the DRIBBLE STICK (2K)
        if (posting && carrierId === 'me' && !shooting && !dunking) {   // POST HOOK (2K20): with the post held the stick is the SHOT stick
          postStick = { x: e.x, y: e.y };
          if (!stickShot && e.y < -0.5 && Math.abs(e.x) > 0.3) { stickShot = { side: e.x > 0 ? 'right' : 'left', shimmy: !!me.slot.intent.sprint, started: false, shimmied: false }; shimmyLeft = stickShot.shimmy ? 0.22 : 0; }
          rStick.reset(); lookX = 0; lookY = 0;
        } else {
        const onFloor = carrierId === 'me' && !shooting && !dunking;   // H1 H-04: handling, not just "free" — a busy-frame gesture is BUFFERED, not reset
        if (onFloor) { rStick.diagMin = flickDiagMin(pressDevice((globalThis as { event?: unknown }).event, ctx.input.gamepadActive, e.src) === 'touch'); stickGestures.push(...rStick.feed(e.x, e.y, performance.now() / 1000)); lookX = 0; lookY = 0; }   // lane/flick-slices: a touch flick reads equal 45° slices (touch.flickEqualSlices); a pad and the keys keep DIAG_MIN
        else { rStick.reset(); lookX = e.x; lookY = e.y; }
        }
      }
      if (dunking && e.t === 'button' && e.btn === 'X' && e.pressed) showtimePress = true;   // SHOWTIME: the timed flush
      // BLOCK jump while defending an opponent possession. The body lives in contestJump() so the slot can reach it
      // too — 1v1 carries the same split, and the reason is written out there.
      if (e.t === 'button' && e.btn === 'Y' && e.pressed && contestJump(ctx)) {   // Triangle = BLOCK (2K map)
        /* jumped */
      } else if (e.t === 'button' && e.btn === 'Y' && e.pressed && fakeable()) {
        SoundKit.play('uiTick', { pitch: 1.15, volume: 0.3 });   // the pass fake (the update throws it off the slot's own press)
      } else if (e.t === 'button' && e.btn === 'Y' && e.pressed) {
        refuse(ctx, carrierId !== 'foeTeam' ? 'BLOCK IS FOR DEFENSE' : 'ALREADY UP');   // MECHANICS PASS: the press is answered
      } else if (e.t === 'button' && e.btn === 'A' && e.pressed && carrierId === 'me') {
        // THE WIND-UP IS HEARD ON THE PRESS (2026-09-15). B is a tap-or-hold verb: a tap passes, a hold sells the fake,
        // and the hold's own answer cannot arrive until PASS_FAKE_HOLD_MS has gone by — which is past the window a
        // press is judged in, so a HELD pass read as a dead button on the capture (4 of 11). A passer's hands move the
        // instant the button goes down; the tick says so, and the pass or the fake still lands on its own beat.
        SoundKit.play('uiTick', { pitch: 1.15, volume: 0.3 });
      } else if (e.t === 'button' && e.btn === 'A' && e.pressed && (carrierId === 'mate0' || carrierId === 'mate1') && !ended) {
        // CALL FOR THE BALL (Elijah item 2): off the ball, the PASS button calls for it instead of throwing it.
        callForBall(ctx);
      } else if (e.t === 'button' && e.btn === 'A' && e.pressed) {
        refuse(ctx, 'NO BALL TO PASS');   // only carrierId === 'foeTeam' reaches here now — the mate case calls for it above
      } else if (e.t === 'button' && e.btn === 'B' && e.pressed && carrierId === 'foeTeam') {
        if (threesDeckOn()) SoundKit.play('uiTick', { pitch: 0.9, volume: 0.3 });   // lane/touch-3v3: the button says CHARGE there, so the press is no mistake
        else refuse(ctx, 'NOBODY TO SCREEN FOR ON D');   // Circle is the screen call; on defence it is the charge, held
      } else if (e.t === 'button' && e.btn === 'B' && e.pressed && carrierId !== 'me') {
        // HOOPS-DEPTH phase 3 (2026-09-23): the screen call only fires while I carry (the update below), so a press while a
        // mate had the ball reached nothing — the mechanics probe's "silent B 5/6" on 3v3. The call is answered every time.
        refuse(ctx, 'YOUR TEAMMATE HAS IT — GET OPEN FOR THE PASS');
      } else if (e.t === 'button' && e.btn === 'B' && e.pressed) {
        // …and the CALL itself is heard as Circle goes down, the way the shot's gather is heard on Square below: the
        // SCREEN COMING line rides the slot's intent (the update), which an agent-driven slot never carries from the pad.
        SoundKit.play('uiTick', { pitch: 0.9, volume: 0.3 });
      } else if (e.t === 'dpad' && e.pressed) {
        refuse(ctx, 'MOVE WITH THE STICK');   // the d-pad is not a verb here, and a dead direction reads as a dead pad
      }
      // the SHOT's gather is heard as SQUARE goes down (the meter it starts is a number, which reads as nothing).
      // No 'SHOOT ON OFFENSE' refusal here: under the 2K map Square is the STEAL without the ball.
      if (e.t === 'button' && e.btn === 'X' && e.pressed && carrierId === 'me') SoundKit.play('uiTick', { pitch: 0.7, volume: 0.3 });
    },

    update(ctx: ModeContext, dt: number) {
      latency?.tick();   // CO-3: one mode frame
      if (!ctx.input.keyRStick) { ctx.input.keyRStick = true; keyBus = ctx.input; }   // H1 H-19: the keyboard R stick is on in hoops
      if (net && net.play.frame(ctx, dt, netHooks)) return;   // lane/online-play: another page runs the game — this one draws it
      if (sbs && sbs.step === 'join') sbs.go(false);   // lane/hoops-online: the card's START was tapped before the seats tipped off
      meter3d?.update(dt); if (!shooting && !dunking && meter3d?.visible()) meter3d.end(null);   // a shot that ended without a release (a block, a strip) drops the bar
      if (ended) return;
      // IMPROVE (2026-10-06) #10: the mode's clock — the beats that fell due (a reset, a check, a banner's clear) before anything reads
      // the possession, as the setTimeouts they were fired between frames
      tickClock(ctx, dt);
      chargeBody(me.tree, takingCharge && carrierId === 'foeTeam' && !!me.slot.intent.takeCharge);   // ANIM-WIRING: planted for the charge, and it shows
      // #4: the dunk flights, on real ms since the last update (a pause is a gap: one frame of dt, not a landing), then their drive and
      // their swing, on the game's dt — none of the three moves while the game is paused
      { const nowMs = performance.now(), gap = lastUpdateMs < 0 ? 0 : nowMs - lastUpdateMs; lastUpdateMs = nowMs;
        const stepMs = Math.min(50, gap > 0 && gap <= FLIGHT_GAP_MS ? gap : dt * 1000);
        meFlightTick?.(stepMs); foeFlightTick?.(stepMs); mateFlightTick?.(stepMs); }
      readRemote();   // lane/improve-hoops-2 phase 10: the remote humans' presses, once a frame, before anything acts on them
      foeDriveTick?.(Math.min(0.05, Math.max(0, dt)));
      foeSwingTick(ctx, dt);
      if (ended) return;
      lodTick(ctx);   // #14
      micTick(ctx);   // THE MIC: its clock, the welcome on the first live frame, an open mate calling for it
      if (hoopsFx?.holdIntro(me.char.root.position, RIM)) return;   // vis-hoops-court: the broadcast intro holds the first possession (and the game clock)
      if (shotClock.tick(dt, { token: possessionToken, ours: carrierId !== 'foeTeam', live: carrierId !== 'foeTeam' && !board && !arc.active && !mateArc.active && !shooting && !mateShooting && !dunking && !gather && !finish && !ftLine?.active })) { shotClockViolation(ctx); return; }   // lane/hoops-shot-core: ELITE's shot clock (hoops-shot-content: stopped at the line)
      // HOOPS KINETIC 3v3: the clocks, the vault, the overdrive's infinite turbo, the gauge on the HUD
      synergy.tick(dt); driftCool = Math.max(0, driftCool - dt); meBurstLeft = Math.max(0, meBurstLeft - dt); mateBurst[0] = Math.max(0, mateBurst[0] - dt); mateBurst[1] = Math.max(0, mateBurst[1] - dt);
      if (vault) { vault.t += dt; const u = Math.min(1, vault.t / PARRY.sec); const q = vaultAt(vault.from, vault.dir, u); me.char.root.position.set(q.x, q.y, q.z); me.drib.vel.set(0, 0, 0); if (u >= 1) vault = null; }
      if (synergy.active) turbo.t01 = 1;
      // (3b review) the scripted drive moved him ONCE a render, in the before-render pass, so this was read once per frame id.
      // IMPROVE (2026-10-06) #4: the drive steps in every update now (foeDriveTick, above, on this update's dt) — under ?qaSpeed=N each
      // sub-update moves him — so his speed is read every update, off this update's step.
      if (driver && dt > 1e-4) {
        if (driverPrevFor === driver) { driverVelEst.copyFrom(driver.char.root.position).subtractInPlace(driverPrev).scaleInPlace(1 / dt); if (driverVelEst.length() > 12) driverVelEst.setAll(0); }   // a SNAP (the check spot, a reset) is not a run: 24 m/s read on one frame, measured
        else driverVelEst.setAll(0);
        driverPrev.copyFrom(driver.char.root.position); driverPrevFor = driver;
      }
      else if (!driver) { driverPrevFor = null; driverVelEst.setAll(0); }
      { const sv = Math.round(synergy.value), od = Math.ceil(synergy.overdriveLeft); if (sv !== synHud || od !== odHud) { synHud = sv; odHud = od; putHud(ctx, { synergy: sv, overdrive: od }); } }
      evoFrame(ctx, dt);   // lane/hoops-powers
      if (ftLine?.active) { me.slot.poll(dt); ftLine.update(dt); return; }   // hoops-shot-content: a dead ball at the line — the clock and live play wait for the trip
      if (timeLeft > 0) timeLeft -= dt;
      else if (!buzzer) { buzzer = true; SoundKit.play('whistle'); }
      const liveAtBuzzer = arc.active || mateArc.active || !!foeDunkFlight || dunking || shooting || mateShooting;
      // A TIE IS NOT A WIN (2026-09-12 mechanic pass), and since NB-3 it is not a result either: level at the horn is sudden-death
      // overtime, and in overtime the first bucket ends it once nothing is in the air (threevthreeOvertime.hornCall). Reaching
      // TARGET_SCORE is still an outright win where it is scored.
      const horn = ended ? 'play' : hornCall({ buzzer, overtime: overtimes > 0, live: liveAtBuzzer, my: myScore, foe: foeScore });
      if (horn === 'overtime') startOvertime(ctx);
      else if (horn !== 'play') {
        ended = true;
        if (!buzzer) SoundKit.play('whistle');   // an overtime bucket: the horn the clock did not blow
        putHud(ctx, { score: myScore, foeScore, time: Math.ceil(Math.max(0, timeLeft)) });
        micEnd(horn);   // THE MIC: the buzzer's result, called before the harness stops ticking the mode
        return ctx.end(horn, myScore, endStats());
      }
      // THE MIC: ten seconds on the game clock, once (never inside my dunk's flight, where the booth is holding)
      if (!micClock && timeLeft <= 10 && !dunking) { micClock = true; mic?.say({ moment: 'game.clock', priority: 2, crowd: { moment: 'crowd.hype', n: 2 } }); }
      putHud(ctx, { time: Math.ceil(timeLeft) });
      // the carrier dribbles (ball off the palm, arm reaches); everyone else's
      // carry is idle. Shots, dunks and passes put the ball back in the palm.
      const cbNow = dribblerNow();
      // HOOPS-MOVE-KIT-A: never while the ball is in the air or on a finish — an active carry on the release frame yanked the
      // flying ball to the dribble point (carrierId stays 'me' until the next possession)
      const ballReleased = !!(ball.metadata as { felReleased?: boolean } | undefined)?.felReleased;
      // HOOPS MOTION phase 3: an AI dribbler's pace is his own ground speed (a fixed 0.5 pushed a walking mate's ball out like a sprint)
      for (const [b, c] of carries) c.update(dt, b === me ? meSpeed01 : Math.max(b.speed01, Math.min(1, Math.hypot(b.vel.x, b.vel.z) / 4.2)), cbNow === b && !(b === me && pausedDribble && !c.move) && !shooting && !mateShooting && !dunking && !passFlight.active && !arc.active && !finish && !gather && !ballReleased && !(b === me && !!spin && !c.move) && !(b === me && (pumpHolding(pumpWindow, pumpHoldFor, STEP_THROUGH_SEC) || deadDribble || !!dunkGather)));   // HOOPS MOTION phase 4b (U19): …the hero's carry is ticked through a move's path (the spin's pull, PAUSIN's hold)
      if (STRONG_HAND_RETURNS) { // hoops-handle (owner 10-17): off — the ball stays in the hand a move left it in. H2d (plan §3.8, Q8): my ball goes back to the strong hand on a stop / after 1.2 s in the left — a quiet crossing, not a move
        const myC = carries.get(me); const nfH = nearestLiveFoe();
        const sh = stepStrongHand(strongHand, dt, { hand: myC?.handAfterMove === 'Left' ? 'left' : 'right', speed01: meSpeed01, moveActive: !!myC?.move,
          dribbling: !!myC?.active && cbNow === me && !shooting && !dunking && !finish && !gather && !spin && !pausedDribble && !passFlight.active && !arc.active,
          defenderDist: nfH ? distXZ(me.char.root.position, nfH.char.root.position) : Infinity });
        strongHand = sh.state;
        if (sh.back && myC?.runMove('crossover', { pace: 1 })) { strongBacks++; console.info(`[3V3-HANDLE] strong hand back (${sh.back}) #${strongBacks}`); }
      }
      { const myG = carries.get(me), nfG = nearestLiveFoe(); guardHand.step(dt, myG, me.char.root, nfG ? nfG.char.root.position : null, !!myG?.active && cbNow === me && !shooting && !dunking && !finish && !gather && !spin && !pausedDribble && !posting && !passFlight.active && !arc.active && !ballReleased, '3V3'); comboBanner(meFlow, (t, ms) => bannerFlash(ctx, t, ms), '3V3'); }   // hoops-moves (owner 10-20): the outside hand when guarded; the combo window's label
      { // hoops-handle (owner 10-17: "only dribbles right handed"): THE AI HANDLER'S HAND — my mate with the ball, or their driver, keeps it in
        // the hand away from the man on him and crosses it over when he comes round (core/AiBallHand): a front crossing on his carry, no roll,
        // no odds, no move — what is drawn, never what happens
        const ab = cbNow && cbNow !== me ? cbNow : null; const ac = ab ? carries.get(ab) : undefined;
        if (ab !== aiHandBody) { aiHand = AI_HAND_IDLE; aiHandBody = ab; }
        if (ab && ac) {
          const opp = (isFoe(ab) ? [me, ...mates] : foes).reduce<Body | null>((best, o) => o.stunSec > 0 || o.floored ? best : !best || distXZ(o.char.root.position, ab.char.root.position) < distXZ(best.char.root.position, ab.char.root.position) ? o : best, null);
          const near = opp && distXZ(opp.char.root.position, ab.char.root.position) < aiHandRangeM() ? opp : null;   // feel-panel: AI_HAND_RANGE_M as a feel knob
          const st = stepAiHand(aiHand, dt, { hand: ac.hand === 'Left' ? 'left' : 'right', away: near ? sideAwayFrom(ab.char.root.position, ab.char.root.rotation.y, near.char.root.position) : null, dribbling: ac.active && !ballReleased, moveActive: !!ac.move });
          aiHand = st.state;
          if (st.cross && ac.runMove('crossover', { pace: 1 })) { aiCrosses++; console.info(`[3V3-HANDLE] ai hand ${isFoe(ab) ? `foe${foes.indexOf(ab)}` : `mate${mates.indexOf(ab)}`} crosses → ${ac.hand} #${aiCrosses}`); }
        }
      }

      // poll every body; tick stagger timers
      net?.tick(me.slot.intent);   // no-op without ?net=
      // hoops-p09: THE CLOSEOUT ON THE GATHER — once the tier's reaction has passed inside my jump-shot meter, my man's brain steps up
      { const close = gatherCloseoutOn() && meterJump && shooting && shotMeter.active && shotMeter.t * shotMeter.durationSec >= aiReactMs(runTierNow) / 1000; for (const f of foes) { const fb = foeBrain(f); if (fb) fb.closeOnGather = close; } }
      for (const b of everyBody()) { b.slot.poll(dt); b.stunSec = Math.max(0, b.stunSec - dt); if (b.jumpAge !== Infinity) { b.jumpAge += dt; b.char.root.position.y = jumpY(b.jumpAge); if (b.jumpAge >= JUMP_SEC) { b.jumpAge = Infinity; b.char.root.position.y = 0; } } }
      if (h2h()) sbsDefence();   // lane/hoops-online: P2's hand up and block jump are his own buttons
      if (myJumpAge !== Infinity) myJumpAge += dt;
      if (victimSlide) { const step = slideStep(victimSlide.left, dt, victimSlide.mps ?? undefined); victimSlide.body.char.root.position.addInPlace(victimSlide.dir.scale(step)); victimSlide.left -= step; if (victimSlide.left <= 1e-4) victimSlide = null; }   // DUNK-FANATIC
      if (riseHop && !finish && !dunking) {   // DEFENSE-LOOK: the jump shot's hop
        const rf = riseHop.step(dt, me.shotWin === 'load'); me.char.root.position.y = rf.y;   // lane/h3-handler (#314 port, core/JumperHop): the load on the floor, the apex at the release
        if (rf.clipScale !== null) me.char.animator.setPlaybackScale('jumpshot', rf.clipScale);   // (#314 port) a late release HANGS at the set point instead of looping
        if (rf.land) { riseHop = null; me.char.root.position.y = 0; me.tree.beat('bball_land_absorb', { fadeSec: 0.08 }); }   // HOOPS-DEPTH S4: feet-down is an absorb, not the loop
      } else if (riseHop) riseHop = null;
      for (const f of foes) f.reachCooldown = Math.max(0, f.reachCooldown - dt);
      // D1–D3 clocks
      bumpAge += dt; meStunSec = Math.max(0, meStunSec - dt);
      if (meFloored && meStunSec === 0) { meFloored = false; me.tree.beat('karate_get_up'); }
      if (foeHandUp) { foeHandUpLeft -= dt; if (foeHandUpLeft <= 0) { foeHandUp.tree.releaseHold(); foeHandUp = null; } }
      if (shooting && foeBlocker && foeBlockAt >= 0 && shotMeter.t * shotMeter.durationSec >= foeBlockAt) {
        foeBlockAt = -1; foeBlocker.jumpAge = 0; foeBlocker.tree.beat('bball_block_reach'); if (foeHandUp === foeBlocker) foeHandUp = null;
        console.info('[3V3-DEF] ai block jump');
      }
      // D3: X HELD on defense = the grounded hand-up (verticality); D2: X pressed inside reach of the driver = the poke
      if (carrierId === 'foeTeam') {
        if (me.slot.intent.jump) contestJump(ctx);   // the block on the same wire as the hand-up and the poke
        // TAKE THE CHARGE (Circle held) — plant and wear it. Same trade as 1v1: you stop dead, and a driver who
        // arrives at foul speed inside a stride of your planted feet has given the ball back.
        takingCharge = !!me.slot.intent.takeCharge && meStunSec === 0 && !meFloored && myJumpAge === Infinity;
        if (takingCharge && driver && !whistle.dead && !whistle.scored) {
          chargeSetSec += dt;
          // CLOSING RATE, NOT SPEED. `driver.vel.length()` peaks at 1.4 m/s here against the 4.2 a foul needs, so
          // the charge was unreachable in this mode for a completely different reason than 1v1's: the rival's
          // drive is a CLOCKED animation (driveK walks a path) and its velocity vector is a by-product, not a
          // physical speed. What a charge actually measures is how fast he arrived AT YOU — the rate the gap is
          // closing — which is the honest read either way and the one a clocked drive can still answer.
          const gapNow = distXZ(me.char.root.position, driver.char.root.position);
          const closing = chargeLastGap < 0 || dt <= 0 ? 0 : Math.max(0, (chargeLastGap - gapNow) / dt);
          chargeLastGap = gapNow;
          if (chargeSetSec >= CHARGE_SET_SEC && gapNow <= CHARGE_RANGE && closing >= FOUL_CLOSING_SPEED) {
            // THE REF OWNS THE CONSEQUENCE — the same refactor 1v1 got. The handbook says a charge is the
            // DEFENCE's ball; the mode reports the fact and carries out the call instead of asserting one.
            const call = judge('charge', { offense: 'foeTeam' === carrierId ? 'foe' : 'me', fouled: 'me' });
            if (call.whistle) SoundKit.play('whistle');
            swing('steal');
            putHud(ctx, { momentum, banner: `${call.banner} — ${call.ball === 'me' ? 'YOUR BALL' : 'THEIR BALL'}!` });
            mic?.say({ moment: 'game.foul', crowd: { moment: call.ball === 'me' ? 'crowd.cheer' : 'crowd.groan', n: 1 } });   // THE MIC: the whistle
            bannerClearLater(ctx, 1100);
            me.tree.beat(ANKLE_STUMBLE_CLIP, { fadeSec: 0.06 });        // he ran into you; nobody punched either of you
            driver.tree.beat(ANKLE_STUMBLE_CLIP, { fadeSec: 0.06 });
            console.info(`[3V3-REF] ${call.id} at ${closing.toFixed(1)} m/s (set ${chargeSetSec.toFixed(2)}s) → ${call.ball}`);
            driveStolen = true;
            handOver(800, call.ball === 'me' ? 'foe' : 'me', () => (call.ball === 'me' ? resetPossession(true) : void opponentPossession(ctx)));
          }
        } else if (!takingCharge) { chargeSetSec = 0; chargeLastGap = -1; }
        const wantHandUp = !!me.slot.intent.contest && myJumpAge === Infinity && !meFloored && meStunSec === 0;
        if (wantHandUp !== meHandUp) { meHandUp = wantHandUp; if (meHandUp) console.info('[3V3-DEF] hand up (me)'); else me.tree.releaseHold(); }
        if (meHandUp && !me.tree.busy) me.tree.hold('bball_hand_up', { fadeSec: 0.14 });
        if (me.slot.intent.steal && driver && driverHasBall() && !driveStolen && !foeDunkFlight && meStunSec === 0 && distXZ(me.char.root.position, driver.char.root.position) / evoC.pokeK('me') < ratedStealRange(1.6, rated.tuning)) {   // lane/hoops-powers: MIRROR SKIN's longer poke (÷ its reach factor)
            // HOTFIX (2026-09-24): only on a man with the ball (above)
          me.tree.beat('bball_steal_reach', { fadeSec: 0.14 });
          // lane/hoops-round2 HOP-01 (owner 10-20: "3v3 steals like 1v1, no 30% coin flip"): 1v1's exposure read on his real ball (hoops/steals)
          const strip = driveStrip({ brainExposure01: teamO && driver === teamDriver ? teamExposure : undefined, moveExposed01: carries.get(driver)?.move?.exposed01 ?? 0, velX: driverVelEst.x, velZ: driverVelEst.z, toRimX: RIM.x - driver.char.root.position.x, toRimZ: RIM.z - driver.char.root.position.z, phase: driveK > 0 && driveK >= 1 - GATHER_TELL_SEC / driveSec ? 'gather' : driveK > 0 ? 'drive' : 'check', bumpAge, dist: distXZ(me.char.root.position, driver.char.root.position) });
          // THE MIC calls the poke here, where it is decided: the knock-loose branch in opponentPossession also runs after a charge,
          // a reach-in, a parry-vault and a drive-by (each has its own call), so a call there would double up or mislabel them
          // hoops-play: and my hand can get to his ball — the AI's own strip rule (hoops/steals myStripHandOk; knob hoops.myStripHandOn, 0 = the read alone)
          { const hr = aiStripLands(me.char.root.position, driver.char.root.position, ballWorld(), bumpAge <= BUMP_STRIP_WINDOW_SEC); console.info(`[3V3-DEF] my poke: exposure ${strip.exposure.toFixed(2)} read ${strip.connects ? 'yes' : 'no'} bumpAge ${bumpAge === Infinity ? 'none' : bumpAge.toFixed(2)} hand reach ${hr.reach.toFixed(2)} clear ${hr.clear.toFixed(2)} ball y ${hr.ballY.toFixed(2)} → ${hr.lands ? 'on the ball' : 'no hand'}`); }   // hoops-play: the rig reads every poke
          if (strip.connects && !myStripHandOk(me.char.root.position, driver.char.root.position, ballWorld(), bumpAge <= BUMP_STRIP_WINDOW_SEC)) strip.connects = false;
          if (strip.connects) { driveStolen = true; evoStole('me', evoId(driver)); box.steals++; mic?.say({ moment: 'game.steal', priority: 2, crowd: { moment: 'crowd.cheer', n: 2 } }); swing('steal'); putHud(ctx, { momentum }); if (synergy.add('steal')) igniteOverdrive(ctx); console.info(`[3V3-DEF] strip by me ${strip.onBump ? 'on the bump' : 'on the read'} exposure ${strip.exposure.toFixed(2)} bumpAge ${bumpAge.toFixed(2)}`); }
          else {
            meStunSec = 0.35;
            // A REACH THROUGH THE BODY IS A FOUL, and `reach_in` has been in the handbook the whole time with
            // nothing calling it. Only when you actually arrive on him at speed: a reach at thin air is just a
            // whiff, and it keeps the old "they go by" answer.
            const onHim = distXZ(me.char.root.position, driver.char.root.position) <= BODY_STANDOFF + 0.25;
            if (onHim && me.drib.vel.length() >= REACH_FOUL_SPEED && !whistle.scored) {
              const call = judge('reach_in', { offense: 'foe', fouled: 'foe' });
              if (call.whistle) SoundKit.play('whistle');
              mic?.say({ moment: 'game.foul' });   // THE MIC: the whistle
              putHud(ctx, { banner: `${call.banner} — ${call.ball === 'me' ? 'YOUR BALL' : 'THEIR BALL'}` });
              bannerClearLater(ctx, 900);
              console.info(`[3V3-REF] ${call.id} → ${call.ball}`);
              driveStolen = true;
              handOver(700, call.ball === 'me' ? 'foe' : 'me', () => (call.ball === 'me' ? resetPossession(true) : void opponentPossession(ctx)));
            } else { bannerFlash(ctx, 'REACH — THEY GO BY', 600); }
          }
        }
      } else if (meHandUp) { meHandUp = false; me.tree.releaseHold(); }

      { // lane/hoops-round2 HOP-04 (owner 10-20: "hand-checks (too many = foul)"): the on-ball defender's forearm on the handler's hip (hoops/handCheck)
        const cb = carrierId !== 'foeTeam' && !shooting && !dunking && !gather && !finish && !passFlight.active && !arc.active && !mateArc.active && !board ? carrierBody() : null;
        const onBallFoe = cb ? foes[marks.indexOf(cb === me ? 0 : cb === mates[0] ? 1 : 2)] ?? null : null;
        const aiOn = !!cb && !!onBallFoe && onBallFoe.stunSec === 0 && !onBallFoe.floored && !!carries.get(cb)?.active;
        const meOn = !aiOn && carrierId === 'foeTeam' && driverHasBall() && !driveStolen && !!driver && driveK > 0 && driveK < 1 - GATHER_TELL_SEC / driveSec && meStunSec === 0 && !meFloored && myJumpAge === Infinity;
        const h = aiOn ? cb! : meOn ? driver! : null, d = aiOn ? onBallFoe! : meOn ? me : null;
        const hc = h ? carries.get(h) : undefined;
        const foul = handChecks.step(dt, { who: aiOn ? 'ai' : meOn ? 'me' : null, handler: h?.char ?? null, defender: d?.char ?? null, gap: h && d ? distXZ(h.char.root.position, d.char.root.position) : Infinity, ballRig: hc && hc.active && !hc.move ? hc.side : null, token: possessionToken });
        if (foul) handCheckFoul(ctx, foul, h === me);
      }
      // the ball in flight (my arced attempt)
      // BIOMECH-HOOPS-WAVE1 G6: teammate / rival shots fly; the drive dunk's make flushes through the iron
      if (dunkFlush && ball.parent) dunkFlush = null;   // HOOPS MOTION phase 3: a flush only moves a FREE ball (see 1v1)
      if (mateArc.active) {
        const r = mateArc.step(dt, ball.position, ball);
        ballReleaseBlender.applyToDrawnBall(dt, ball.position);
        rimTouches(mateArc);   // RIM PLAY
        if (r === 'missed') {
          // a teammate's or an opponent's miss also meets the iron now, and also leaves a LIVE ball —
          // it used to launch a random vector and then no board was contested for it at all
          deflectMiss(mateMiss?.from ?? ball.position, mateMiss?.quality01 ?? 0.45, mateMiss?.short ?? 0.4, mateMiss?.lateral ?? 0, mateArc.play);
          board = { age: 0, contestedCalled: false, shooter: mateMiss?.team ?? 'foe' };
          mateMiss = null;
          // HOTFIX (2026-09-24): THEIR SHOOTER'S DRIVE ENDS WITH HIS MISS. `driver` stayed set until the next possession, and
          // the driver branch pins him (stands, faces the rim, skips his brain's chase) — with their miss a live board now
          // (up to its 4 s stall guard, not a 0.9 s race) he stood frozen in his finish under the rim while the others crashed
          // it, and my chest stayed on an empty-handed man. He lets go of the finish and goes for the ball like everyone else.
          if (board.shooter === 'foe' && driver && !ball.parent) { driver.tree.release(); driver = null; }
        } else if (r === 'made') { const nk = netExitKindOf(mateArc.shotStyle); const v = netExitVelocity(nk); ballSim.launch(ball.position.clone(), new Vector3(v.x, v.y, v.z)); console.info(`[3V3-NET] ${nk} exit ${netExitMph(nk)} mph`); }   // NET EXIT
      }
      else if (dunkFlush) {   // DUNK-FANATIC: over the lip and down through the ring (RimFlush), never carried in flat from a metre out
        dunkFlush.since += dt;
        if (!dunkFlush.st) { dunkFlush.st = startFlush(dunkFlush.releasePos, RIM, RIM_RADIUS, 0.12, dunkNetMps(dunkFlush.kind), dunkNetMps(dunkFlush.kind), slamLipPace()); ballReleaseBlender.begin('dunk', dunkFlush.releasePos, 0.72, 0.55, 0.34); ballReleaseBlender.follow(ctx.scene, ball, bodiesAll.map((b) => b.char)); }
        const st = stepFlush(dunkFlush.st, RIM, RIM_RADIUS, 0.12, dt); ball.position.set(st.pos.x, st.pos.y, st.pos.z);
        ballReleaseBlender.applyToDrawnBall(dt, ball.position);
        if (st.phase === 'free') { const v = madeBallExit(dunkFlush.kind, RIM, bodiesAll.map((b) => b.char), !!dunkFlush.hung); ballSim.launch(ball.position.clone(), new Vector3(v.x, v.y, v.z)); slamLeftNet(ballSim, dunkFlush.kind); console.info(`[3V3-NET] ${dunkFlush.kind} exit ${netExitMph(dunkFlush.kind)} mph`); dunkFlush = null; }
      }
      // HOOPS MOTION phase 3: never while the ball is on somebody's dribble — a sim left live from the last loose ball wrote its own
      // (floor) position into the dribbled ball every frame; the carry drew over it, until a gather read it mid-update (measured: a
      // dunk's gather taken from 0.9 m away, on the floor, a 0.94 m frame)
      else if (!ball.parent && !arc.active && !passFlight.active && !foePass.active && !anyCarryActive()) { ballSim.step(dt); holdSlamBounce(ballSim); }   // IMPROVE (2026-10-06) #13: no spread a frame; #1: never under their swing   // DUNK-FANATIC: steps through a rim hang / a mid-flight swat too
      if (board && !arc.active && !mateArc.active) liveBoard(ctx, dt);
      // THREE SECONDS. Without it the strongest play in a half-court game is to stand under the ring and wait,
      // which is exactly why the rule exists — and 3v3, with two team-mates to pass you the ball while you camp,
      // wanted it more than 1v1 did. The clock resets the instant you leave: cutting through is free, camping is
      // what gets called.
      if (carrierId === 'me' && !dunking && !ended) {
        paintSec = paintClock(paintSec, distXZ(me.char.root.position, RIM_FLOOR) < PAINT_RADIUS, dt);
        if (paintSec === 0) paintWarned = false;
        if (paintSec >= THREE_SECOND_LIMIT && !whistle.dead && !whistle.scored) {
          paintSec = 0;
          const call = judge('three_seconds', { offense: 'me' });
          console.info(`[3V3-REF] ${call.id} → ${call.ball}`);
          if (call.whistle) SoundKit.play('whistle');
          swing('turnover');
          putHud(ctx, { momentum, banner: `${call.banner} — ${call.ball === 'me' ? 'YOUR BALL' : 'THEIR BALL'}` });
          mic?.say({ moment: 'game.foul' }); micSlump();   // THE MIC: the whistle, and a turnover counts toward a cold stretch
          bannerClearLater(ctx, 1000);
          handOver(900, call.ball === 'me' ? 'foe' : 'me', () => (call.ball === 'me' ? resetPossession(true) : void opponentPossession(ctx)));
        } else if (paintSec > THREE_SECOND_LIMIT - 1) {
          // the ref warns before he calls it — IMPROVE (2026-10-06) #7: the hint's own urgent line (tickHint reads paintSec)
          if (process.env.NODE_ENV === 'development' && !paintWarned) {
            paintWarned = true;
            console.info(`[3V3-REF] paint clock ${paintSec.toFixed(2)}s — warning`);
          }
        }
      } else { paintSec = 0; paintWarned = false; }
      // GOALTENDING (2026-09-16). 1v1 has had this since the ref existed and 3v3 never did, so the one defensive
      // play that should be punished — jumping late and swatting the ball on its way DOWN into the ring — was the
      // best thing you could do here. Same read as 1v1's: their shot in the air, me off the floor near the rim,
      // ball above the ring and falling.
      const ballVelYNow = dt > 1e-5 ? (ball.position.y - prevBallY) / dt : 0;
      prevBallY = ball.position.y;
      // …and it is THEIR shot specifically. `arc` is MY shot and `mateArc` carries both a team-mate's and the
      // rival's, so `arc.active || carrierId !== 'me'` would have let me goaltend my own attempt — and awarded
      // the other team two for it. Their possession, their arc.
      if (mateArc.active && carrierId === 'foeTeam' && myJumpAge !== Infinity && !goaltendCalled
          && distXZ(me.char.root.position, RIM_FLOOR) < 1.5
          && isGoaltendTouch(blockDiceOn() || handOnBall(meBlocker(), ball.position), ballVelYNow, ball.position.y, RIM.y)) {   // hoops-p02: only after a TOUCH
        goaltendCalled = true;
        const call = judge('goaltending', { offense: 'foe', shooter: 'foe' });
        console.info(`[3V3-REF] ${call.id} (ball y ${ball.position.y.toFixed(2)} falling ${ballVelYNow.toFixed(1)}) → ${call.ball}`);
        if (call.whistle) SoundKit.play('whistle');
        mateArc.active = false;
        // THE BASKET COUNTS — ONCE (suite pass, 2026-09-16). The rival's release banks its two the moment the shot is
        // decided (before the ball flies), so a goaltend on a MADE shot was scoring it twice: measured, a possession
        // conceding 4. On a miss the call is what makes it a basket; on a make it is only the whistle.
        whistle.basket(); foeScore += goaltendAward(foeShotScored, foeShotPoints); foeScore += evoCardBonus(goaltendAward(foeShotScored, foeShotPoints));   // lane/hoops-powers: the card's price   // IMPROVE (2026-10-06) #2: what the shot was worth (a three is three)
        putHud(ctx, { foeScore, banner: call.banner });
        bannerClearLater(ctx, 900);
        // THE MIC: the whistle — on a miss the call is their bucket, so it breaks my run and can bring up their game point
        if (!foeShotScored) micTheirs({ moment: 'game.foul', priority: 2, crowd: { moment: 'crowd.groan', n: 1 } }, null);
        else mic?.say({ moment: 'game.foul', priority: 2 });
        // 3v3 has no checkGameOver helper — it inlines the target check everywhere, so this matches that idiom
        later(900, () => {
          if (foeScore >= TARGET_SCORE) { ended = true; SoundKit.play('whistle'); micEnd('LOSS'); ctx.end('LOSS', myScore, endStats()); return; }
          resetPossession(true);
        });
      }
      // THE HOT HAND'S TRAIL (suite pass): my shot streaks when the momentum meter is up — the dunk contest's ball trail, on the game
      if (shotTrail) { const evoHex = arc.active ? evoC.colorOf('me') : null; const want: TrailLevel = evoHex ? 'hang' : arc.active && momentum >= 70 ? 'hang' : 'off'; if (want !== shotTrailLevel || !!evoHex !== evoTrail) { shotTrailLevel = want; evoTrail = !!evoHex; if (want === 'off') shotTrail.stop(); else { applyTrail(shotTrail, want); shotTrail.start(); } if (evoHex && want !== 'off') applyTrail(shotTrail, want, evoHex); } }   // lane/hoops-powers: an evolved shot streaks in its power's colour (the same system)   // IMPROVE (2026-10-06) #8: off = stopped
      if (arc.active) {
        const res = arc.step(dt, ball.position, ball);
        ballReleaseBlender.applyToDrawnBall(dt, ball.position);
        rimTouches(arc);   // RIM PLAY
        if (res === 'made' && whistle.waves('me')) {   // the shot was up when the whistle blew: it goes in, and does not count
          me.shotWin = 'none'; bannerFlash(ctx, 'NO BASKET', 900); console.info('[3V3-REF] no basket: the whistle came first');
        } else if (res === 'made') {
          whistle.basket(); myScore += arcPoints; myScore += evoCardBonus(arcPoints); evoScored('me', arcPoints === 3 ? 'three' : 'make');   // lane/hoops-powers: the card's price, the charge
          box.fgm++; if (arcPoints === 3) box.threes++;   // IMPROVE (2026-10-06) #9
          { const nk = netExitKindOf(arc.shotStyle); const v = netExitVelocity(nk); ballSim.launch(ball.position.clone(), new Vector3(v.x, v.y, v.z)); console.info(`[3V3-NET] ${nk} exit ${netExitMph(nk)} mph`); }   // NET EXIT
          me.shotWin = 'none'; me.celebrateSec = CELEBRATE_SEC; me.tree.beat('bball_score_celebrate', { fadeSec: 0.26 });   // BIOMECH-HOOPS-WAVE1 G5
          // A THREE is not a routine bucket and must not land like one. The mode
          // had no camera pulse anywhere, so a deep splash and a two-foot layup
          // produced identical feedback — Phase 7's bar is that the big moment
          // is distinguishable, and Phase 8's is that the moments which earn it
          // get the juice.
          const bigShot = arcPoints === 3;
          SoundKit.play('score', { pitch: arcQuality === 'perfect' ? 1.2 : 1 });
          if (rimNetSfxOn() && phase6AudioAllowed('threevthree')) {
            const g = SoundKit.phase6Graph();
            if (g) playRimNetOutcome(g.ctx, g.sfx, 'swish', { strength01: arcQuality === 'perfect' ? 0.95 : 0.75, dedupKey: '3v3:swish' });
          } else {
            SoundKit.play('swish', { volume: arcQuality === 'perfect' ? 0.85 : 0.6 });
          }
          p6MyStreak += 1;
          SoundKit.setPhase6CrowdContext({ runStreak: p6MyStreak, closeFinish: Math.max(myScore, foeScore) >= TARGET_SCORE - 2 && Math.abs(myScore - foeScore) <= 2 });
          SoundKit.triggerPhase6BigPlay(bigShot || arcQuality === 'perfect' ? 0.9 : 0.65);
          EffectsKit.burst(ctx.scene, RIM, 'net');
          if (bigShot || arcQuality === 'perfect') {
            SoundKit.play('crowdCheer', { volume: bigShot ? 1 : 0.7 });
            ctx.camDirector.pulse(bigShot ? 0.85 : 0.5, 0.5);
          }
          // A+ P0 CONTACT-lite, the soft sibling (mirrors 1v1): every jumper drops through with a small feel hit and a
          // short shake — no hit-stop latch, no flash, no slam thud (that is the dunk's). The hoop still answers the make.
          ctx.feel?.impact?.(bigShot ? 0.45 : 0.4);
          ctx.juice.shake(0.06, 100);
          hoopJuice?.punch(true);   // escalates over a rattle's graze
          rimNetFeel?.apply(activeArcPlayKind ?? 'swish');   // phase4 #23: swish / make net impulse
          console.info(`[3V3-JUICE] jumper make${arc.play ? ` (${arc.play.kind})` : ''}`);
          if (bigShot) EffectsKit.burst(ctx.scene, me.char.root.position.add(new Vector3(0, 1.8, 0)), 'sparks');
          // HOOPS-MOVE-KIT-A M2: fouled on the finish. The REF names the call and decides who gets the
          // ball; this branch used to write the banner itself and then hand the ball over unconditionally,
          // which meant an and-one in 3v3 was worth strictly less than an and-one in 1v1 for no stated
          // reason. `foulAward` says what a foul is worth (hoops-shot-content: shots, then the ball).
          const andOneCall = finishFoul ? judge('and_one', { offense: 'me', shooter: 'me', fouled: 'me' }) : null;
          finishFoul = false;
          putHud(ctx, {
            score: myScore,
            banner: andOneCall ? `${arcLabel} — ${andOneCall.banner}`
              : arcQuality === 'perfect' ? `${arcLabel} — SPLASH!` : `${arcLabel} — GOOD!${rimPlaySuffix(arc.play)}`,   // RIM PLAY: "— RATTLES IN"
          });
          bannerClearLater(ctx, 800);
          // THE MIC: the bucket, called for what it was — through the foul, a three, a finish at the rim, a jumper
          const rimFinish = isFinishStyle(arc.shotStyle) && arc.shotStyle !== 'fadeaway' && arc.shotStyle !== 'hook';
          micOurs(andOneCall ? { moment: 'game.andone', priority: 2, crowd: { moment: 'crowd.erupt', n: 2 } }
            : bigShot ? { moment: 'game.three', priority: 2, crowd: { moment: arcQuality === 'perfect' ? 'crowd.erupt' : 'crowd.cheer', n: 2 } }
            : { moment: rimFinish ? 'game.layup' : 'game.make', side: rimFinish ? 0 : 0.15, crowd: { moment: 'crowd.cheer', n: arcQuality === 'perfect' ? 2 : 1 } },
          nearestLiveFoe());
          swing(heroSwing({ play: 'make', by: 'me' })); putHud(ctx, { momentum });   // my jumper / layup reported nothing (1v1's big_make); after the call, so a climb follows it
          if (myScore >= TARGET_SCORE) { ended = true; SoundKit.play('whistle'); micEnd('WIN'); ctx.end('WIN', myScore, endStats()); return; }
          if (andOneCall) {
            console.info(`[3V3-REF] ${andOneCall.id} → ${andOneCall.ball} (${foulAward(andOneCall)})`);
            if (andOneCall.whistle) SoundKit.play('whistle');
          }
          // an and-one keeps the ball with the fouled team; otherwise the FORMAT decides, and 3x3 alternates
          const next = andOneCall ? andOneCall.ball ?? 'me' : possessionAfterScore(FORMAT, 'me');
          later(300, () => ftAfter(andOneCall, false, () => (next === 'me' ? resetPossession(true) : void opponentPossession(ctx))));   // hoops-shot-content: an and-one shoots its one first
        } else if (res === 'missed') {
          SoundKit.play('miss');
          me.shotWin = 'none';
          swing(heroSwing({ play: 'miss', by: 'me' })); putHud(ctx, { momentum });   // 1v1's miss (fouled or not); at the iron, so the meter never tells it early
          // EARLY is short off the front and comes back at me, LATE is long off the back; a hand in my
          // face pushes it short on top of the timing. arcQuality / shotContest were already recorded
          // at the release, so the iron can answer the shot that was actually taken.
          evoStop(foes, me.char.root.position);   // lane/hoops-powers: their stop
          deflectMiss(
            me.char.root.position,
            arcQuality === 'perfect' ? 0.95 : arcQuality === 'early' || arcQuality === 'late' ? 0.55 : 0.2,
            (arcQuality === 'early' ? 0.8 : arcQuality === 'late' ? -0.8 : arcQuality === 'brick' ? 0.3 : 0) + shotContest * 0.7,
            arcQuality === 'brick' ? (Math.random() < 0.5 ? -0.7 : 0.7) : 0,
            arc.play,   // RIM PLAY: planned at the release
            true,       // Phase 9: my shot — the iron's name goes on the banner
          );
          if (finishFoul) {   // HOOPS-MOVE-KIT-A M2: fouled in the air on a miss — the ref calls it
            finishFoul = false;
            const call = judge('shooting_foul', { offense: 'me', shooter: 'me', fouled: 'me', detail: 'ON THE FINISH' });
            console.info(`[3V3-REF] ${call.id} → ${call.ball} (${foulAward(call)})`);
            if (call.whistle) SoundKit.play('whistle');
            // the free throws first (Ref.FREE_THROWS_IMPLEMENTED, hoops-shot-content), then the ball back
            putHud(ctx, { banner: `${call.banner} — ${call.ball === 'me' ? 'BALL BACK' : 'THEIR BALL'}` });
            bannerClearLater(ctx, 900);
            mic?.say({ moment: 'game.foul' });   // THE MIC: the whistle
            const back = call.ball ?? 'me';
            later(900, () => ftAfter(call, arcPoints === 3, () => (back === 'me' ? resetPossession(true) : void opponentPossession(ctx))));   // hoops-shot-content: the line first
          } else {
            putHud(ctx, { banner: 'RIMS OUT' });
            bannerClearLater(ctx, 700);
            // THE MIC: an airball always gets the stands on him; a plain miss only sometimes gets the booth (a miss a trip is not
            // news — the 1v1's rate), the stands groan either way; a third in a row is a cold stretch
            if (arc.play?.kind === 'airball') mic?.say({ moment: 'game.airball', priority: 2, crowd: { moment: 'crowd.heckle', n: 2 } });
            else if (Math.random() < 0.35) mic?.say({ moment: 'game.miss', crowd: { moment: 'crowd.groan', n: 1 } });
            else mic?.crowd('crowd.groan', 1);
            micSlump();
            board = { age: 0, contestedCalled: false, shooter: 'me' };   // O2: the board is LIVE, not a race
          }
        }
      }

      const iAmCarrier = carrierId === 'me';
      const meIntent = me.slot.intent;
      // CIRCLE — CALL FOR A SCREEN (owner's 2K map). The screen system was already here and already good; what was
      // missing is that it was assigned FOR you, one mate per possession on an alternating turn, so a pick was
      // something that happened near you rather than something you asked for. A call re-tasks the mate who is not
      // carrying: he comes and sets it now.
      if (meIntent.screen && carrierId === 'me' && !ended) {
        const helper = mates.find((m) => mateBrain(m)?.job !== 'screen') ?? mates[0];
        const hb = helper && mateBrain(helper);
        if (hb) {
          hb.setJob('screen');
          mates.filter((m) => m !== helper).forEach((m) => mateBrain(m)?.setJob('space'));
          SoundKit.play('uiTick', { pitch: 0.9, volume: 0.35 });
          ctx.juice.callout('SCREEN COMING', '#fcd34d', 520);
          console.info('[3V3-OFF] screen called');
        } else refuse(ctx, 'NO SCREENER FREE');   // HOOPS-DEPTH phase 3: a call nobody can answer still gets an answer
      }
      const moving = Math.hypot(meIntent.moveX, meIntent.moveY) > 0.1;
      const sprintOk = turbo.gate(dt, meIntent.sprint, moving);
      // CALL FOR THE BALL (Elijah item 2): the phone pad's PASS button relabels to BALL! whenever I don't have
      // it, so the touch verb reads honestly in both directions — same slot, same owner rule as every other
      // contextual verb on this diamond (Y: BLOCK/ALREADY UP, B: SCREEN/CHARGE).
      putHud(ctx, { onBall: iAmCarrier });
      // lane/touch-3v3 (hoops.threesDeck): the touch deck's context, as 1v1's (ui/threesDeck; the host maps it). The glass stays offered
      // through the shot, because it is read when the shot is let go. A drift used POST UP's press: `deckRev` lets the toggle go.
      driftPress.mayPlant(!!meIntent.brace, threesDeckOn());   // read every frame, so a press let go off the ball is forgotten
      if (threesTouchDeckOn()) putHud(ctx, { deckRev: kin.drifts, deck: threesDeckFor({ mine: carrierId !== 'foeTeam', me: iAmCarrier, shotUp: boxingOut || !!board,
        glass: iAmCarrier && !dunking && !passFlight.active && distXZ(me.char.root.position, RIM_FLOOR) <= THREES_GLASS_M && inBankBand(me.char.root.position, RIM_FLOOR, BOARD_NORMAL) }) });
      putHud(ctx, { turbo: Math.round(turbo.t01 * 100) }); ring?.set(turbo.t01);
      // HOOPS-10PHASE-2 phase 4: the explicit state, once per frame — idle, dribble, gather, shoot, pass (THIS
      // body's own pass out, not a catch), dunk, land. Publish-only, same reasoning as 1v1: the booleans below
      // stay the single source of truth for behaviour, this only names what they already mean.
      putHud(ctx, { playerState: myStateMachine.update({
        hasBall: iAmCarrier, moving, gathering: !!gather, shooting, dunking,
        passing: lastPasserWasMe && passFlight.active,   // a pass just thrown by me, still in flight
        landing: me.landSec > 0,
      }).state });
        // Stick-space is normalised in LocalInputSource — see PlayerSlot.
      // MODE-STICK-FACE (2026-09-07): CAMERA-relative — the team camera looks at the rim (−z) from behind me, and in a
      // left-handed world a raw +x intent is SCREEN-LEFT (measured: stick-right Δscreen −5.6 m). Up = the camera's flat
      // forward, right = screen right, handed to the dribble in its stick space (+Y = −Z).
      const camF = ctx.camDirector.forwardFlat(), camR = ctx.camDirector.rightFlat(); stickFrame.read(camF, camR, Math.hypot(meIntent.moveX, meIntent.moveY));   // lane/move-feel-2 (owner 2026-11-17): a held stick keeps its court frame (hoops.stickFrameHold)
      let wish = camF.scale(meIntent.moveY).addInPlace(camR.scale(meIntent.moveX));
      // THE STANCE NOW COSTS AND PAYS. The slide animation was already here and did nothing to the body —
      // a crouched defender covered ground exactly like an upright one. In a stance you slide faster and
      // go forward slower; upright it is the other way round, which is what makes the crossover work.
      {
        const man = carrierId === 'foeTeam' ? (driver ?? nearestLiveFoe()) : null;
        const sitting = !!meIntent.intense;   // L2 HELD — 2K's intense D
        const engaged = inStance({
          onDefense: carrierId === 'foeTeam',
          distToMan: man ? distXZ(me.char.root.position, man.char.root.position) : Infinity,
          speed01: meSpeed01,
          disabled: meStunSec > 0,
          intense: sitting,
        });
        if (carrierId === 'foeTeam') wish = stanceWish(wish, me.char.root.rotation.y, engaged, sitting);
      }
      // HOOPS KINETIC 3v3: the SLIPSTREAM — running in a mate carrier's wake buys top speed and feeds the gauge; the sling
      // burst and the overdrive stack on it (all on the top speed, not the stick)
      {
        const mc = carrierId === 'mate0' ? mates[0] : carrierId === 'mate1' ? mates[1] : null;
        const slipNow = !!mc && !passFlight.active && slipstreamRead(me.char.root.position, mc.char.root.position, mc.vel);
        if (slipNow !== slipping) { slipping = slipNow; if (slipNow && performance.now() - slipCalloutAt > 1500) { slipCalloutAt = performance.now(); ctx.juice.callout('SLIPSTREAM', '#22d3ee', 380); console.info('[3V3-KIN] slipstream on'); } }   // the mate brain stutters (runs, stops, runs): one callout per 1.5 s, not one per restart (11 in 6 s, measured)
        if (slipNow) { kin.slipSec += dt; if (synergy.add(SLIPSTREAM.gaugePerSec * dt * (choke && inChokeLane(me2()) ? CHOKE.draftGain : 1))) igniteOverdrive(ctx); }   // CHOKEPOINT: the lane doubles the draft
        // CHOKEPOINT: a run along a rail at speed is a RAIL RUN
        const rail = choke && !passFlight.active ? railRunRead(me2(), { x: me.drib.vel.x, z: me.drib.vel.z }, CHOKE_RAILS) : null;
        const railId = rail ? rail.id : null;
        if (railId && railId !== railNow) { railRuns++; if (performance.now() - railCallAt > CHOKE.railCallSec * 1000) { railCallAt = performance.now(); ctx.juice.callout('RAIL RUN', '#22d3ee', 380); } console.info(`[3V3-CHOKE] rail run along ${railId}`); }
        railNow = railId;
        me.drib.speedScale = (slipNow ? SLIPSTREAM.speedMult : 1) * (meBurstLeft > 0 ? SLING.burstMult : 1) * evoSpeed(evoC.speedK('me'), synergy.meMult) * (rail ? CHOKE.railMult : 1)
          * ratedSpeedScale(rated.tuning, carrierId === 'foeTeam') * (carrierId === 'foeTeam' ? evoC.slideK('me') : 1);   // hoops-builder: the Speed rating, × Defense's slide on defense (1 at 50)
      }
      // HOOPS KINETIC: the MOMENTUM DRIFT (LT + the turbo + a hard cut) keeps the speed through the turn; a defender in front of
      // the old line inside reach is left on the wrong foot. `wish` is already the world wish here; the cut takes world z.
      if (driftCool <= 0 && iAmCarrier && !shooting && !dunking && !finish && !gather && !spin && !posting && !passFlight.active && driftRead(ltHeld, sprintOk, me.drib.vel, { x: wish.x, z: wish.z })) {
        const before = me.drib.vel.clone();
        me.drib.drift(wish.x, wish.z); driftCool = DRIFT.cooldownSec; kin.drifts++; driftPress.drifted();
        ctx.juice.callout('DRIFT', '#22d3ee', 380); { const ds = driftSound(); SoundKit.play(ds.name, ds.opts); }   /* hoops-items: a squeak (hoops.driftSqueakOn) */ EffectsKit.burst(ctx.scene, me.char.root.position.clone(), 'dust');
        console.info(`[3V3-KIN] drift at ${before.length().toFixed(1)} m/s`);
        let broke = false;
        for (const f of foes) if (f.stunSec === 0 && !f.floored && ankleBreak(me.char.root.position, before, f.char.root.position)) { f.stunSec = DRIFT.stunSec; f.tree.beat('bball_contact_react', { fadeSec: 0.08 }); broke = true; }
        if (broke) { kin.ankles++; bannerFlash(ctx, 'ANKLES!', 700); SoundKit.play('crowdCheer', { volume: 0.45 }); ctx.juice.hitStop(45); ctx.feel?.impact?.(0.3); ctx.momentum.report({ kind: 'clean_hit', weight: 14 }); console.info('[3V3-KIN] ankle-breaker');
          mic?.say({ moment: 'game.ankles', priority: 2, side: 0.3, crowd: { moment: 'crowd.ooh', n: 2 } }); }   // THE MIC
        if (synergy.add('drift')) igniteOverdrive(ctx);
      }
      const drib = me.drib.update(dt, wish.x, -wish.z, sprintOk);
      meSpeed01 = drib.speed01; me.speed01 = drib.speed01;
      plantBody(me, drib.planting && !finish && !posting && !shooting && !dunking, dt);   // HOOPS MOTION phase 3b: the plant-and-cut pin (1v1's hero had it; 3v3 had none)
      meIntensity01 = drib.intensity01; if (drib.gear !== meGear) { console.info(`[3V3-PACE] gear ${meGear} → ${drib.gear} at ${me.drib.vel.length().toFixed(1)} m/s`); meGear = drib.gear; }
      if (drib.paceChange) { SoundKit.play('whoosh', { pitch: 1.25, volume: 0.4 }); ctx.camDirector.pulse(0.2, 0.3); console.info('[3V3-PACE] change of pace'); }
      // THE FLOOR ANSWERS A HARD STOP. Dust existed and ten modes used it — for knockdowns, tackles and
      // landings, never for STOPPING, which is the most violent thing a body does on a court on purpose.
      // `tickScuff` thresholds on DECELERATION rather than a per-frame speed drop, so the same cut puffs at
      // 30 fps and at 144; a per-frame delta would fire on one and not the other.
      {
        const sc = tickScuff(scuff, Math.hypot(me.drib.vel.x, me.drib.vel.z), dt, true);
        scuff = sc.state;
        if (sc.strength > 0) {
          EffectsKit.burst(ctx.scene, me.char.root.position.clone(), 'dust', scuffPuffScale(sc.strength));
          if (!(cutSqueaksOn() && phase6AudioAllowed('threevthree'))) {
            SoundKit.play('squeak', { volume: scuffVolume(sc.strength), pitch: 0.92 + sc.strength * 0.2 });
          }
        }
        if (cutSqueaksOn() && phase6AudioAllowed('threevthree')) {
          const grounded = !dunking && !shooting && !me.floored;
          const cut = tickCutSqueak(p6CutState, me.drib.vel.x, me.drib.vel.z, dt, grounded);
          p6CutState = cut.state;
          if (cut.strength > 0 && cut.kind !== 'none') {
            const g = SoundKit.phase6Graph();
            if (g) playCutSqueak(g.ctx, g.sfx, cut.strength, cut.kind, p6CutState.lastVariation);
          }
        }
      }
      // HOOPS-MOVE-KIT-A: never inside a shot / finish — the hand swap moved the finishing hand's ball to the other palm mid-hop
      // (measured on a right-hand layup: the ball to the left hand at +207 ms; 1v1 had this line under its guard)
      // STICK HANDLE (2K17, owner 2026-09-17): the right stick's gestures become moves while the ball is on the floor — a
      // side flick at pace is the MOMENTUM CROSS (a wide cut that keeps the run; chained, the spam escalates), a down
      // flick the MOMENTUM BEHIND THE BACK (slow: the hesi), a hold is PAUSIN' (frozen, the ball out, the release explodes),
      // a half-circle sweep the STEEZO ROLL (the wrap rolled into the spin). In the air the same stick is the trick stick.
      // HOOPS-10PHASE-2 phase 5: replay a buffered gesture the instant the lock clears — see the 1v1 note.
      if (shooting || dunking || finish || gather || spin) stickLockClearAt = null; else if (stickLockClearAt === null) stickLockClearAt = performance.now();   // H1 H-04
      if (iAmCarrier) stickGestures.push(...rStick.tick(performance.now() / 1000));   // H1 H-03: a still thumb still reaches the hold clock
      if (pausedDribble && (!(iAmCarrier) || shooting || dunking || performance.now() / 1000 - pausedAt > PAUSE_MAX_SEC)) { pausedDribble = false; me.drib.pause(false); me.tree.releaseHold(); if (iAmCarrier && !shooting && !dunking) carries.get(me)?.runMove('pausin_release'); console.info("[3V3-STICK] PAUSIN' let go quietly"); }
      if (bufferedGesture && !shooting && !dunking && !finish && !gather && !spin && bufferLive(bufferedGestureAt, stickLockClearAt, performance.now())) {
        stickGestures.unshift(bufferedGesture); bufferedGesture = null;
      } else if (bufferedGesture && !bufferLive(bufferedGestureAt, stickLockClearAt, performance.now())) bufferedGesture = null;   // H-04: the buffer survives the lock, then 220 ms
      if (stickGestures.length && iAmCarrier && !shooting && !dunking && !finish && !gather && !spin) {
        const nfS = nearestLiveFoe(); const foeDistS = nfS ? distXZ(me.char.root.position, nfS.char.root.position) : Infinity; const foeLiveS = !!nfS;
        for (const g of stickGestures) {
          if (g.kind === 'release') { if (pausedDribble) { pausedDribble = false; me.drib.pause(false); me.tree.releaseHold(); carries.get(me)?.runMove('pausin_release'); SoundKit.play('whoosh', { pitch: 1.3, volume: 0.4 }); console.info('[3V3-STICK] release — the explode out of the pause'); } continue; }
          if (deadDribble) continue;   // hoops-gather: no dribble move with a dead dribble
          if (g.kind === 'hold') {   // H1 H-03: PAUSIN' — frozen, the ball out; R2 held means you are going, not pausing
            if (!pausedDribble && !me.slot.intent.sprint) { pausedDribble = true; pausedAt = performance.now() / 1000; me.drib.pause(true); me.tree.hold(`bball_pausin_${carries.get(me)?.handAfterMove === 'Left' ? 'left' : 'right'}`, { fadeSec: moveFadeSec(false) }); carries.get(me)?.runMove('pausin');   /* H2b (plan §4.18) */ console.info("[3V3-STICK] PAUSIN'"); }
            continue;
          }
          const pick0 = stickMoveFor(g, { speed01: drib.speed01, pressured: foeDistS < 2.0 && foeLiveS, crowded: foeDistS < SLIDE_MIN_SPACE_M && foeLiveS, sprint: sprintOk, hand: carries.get(me)?.handAfterMove ?? 'Right', escape: !!me.slot.intent.sprint, brace: !!me.slot.intent.brace, sinceMoveSec: performance.now() / 1000 - lastStickMoveAt });
          // THE GATE IS THE UPGRADE. The snatchback is a rating-{MOVE_HANDLE.snatch_back} move in HandleSystem and the stick must not
          // hand it to a baseline handle for free — that would undo the one reason a PRQ upgrade is worth paying for. Refused by
          // NAME (locked moves are named, never hidden) and the plain step-back plays instead, which is what the flick is without R2.
          const own0 = pick0 ? ownedStickMove(pick0.move, MOVES_UNLOCKED_GATE) : null;   // H2: every move unlocked until H9   // H1 H-02: every gated move falls back, never a dead stick
          const locked = !!own0 && own0.locked;
          if (locked) refuse(ctx, `${moveDisplayName(pick0!.move)} NEEDS HANDLE ${own0!.need} — YOURS ${handle}`);   // H2d (Q7): the generic name, never a player's
          const pick = locked ? { move: own0!.move, side: pick0!.side } : pick0;
          if (!pick) continue;
          latStart(g.kind === 'flick' ? 'rflick' : 'rstick', pick.move === 'hesi' ? 'hesi' : g.kind);   // CO-3: the move starts on this frame
          if (pick.move !== 'size_up') lastStickMoveAt = performance.now() / 1000;
          console.info(`[3V3-STICK] ${g.kind}${'dir8' in g ? ' ' + g.dir8 : ''} (ball ${(carries.get(me)?.handAfterMove ?? 'Right')[0]}) → ${pick.move}${pick.side ? ' ' + pick.side : ''} at ${me.drib.vel.length().toFixed(1)} m/s`);
          // THE 2K PRO STICK (remapped 2026-09-22, relative to the ball hand — docs/SPEC-STICK-2K-DECODE.md): the size-up, the step-back on DOWN, the spin on a ROTATION, the snatchback with R2
          if (pick.move === 'size_up') {
            // HOOPS MOTION phase 4b: its move's clip AND ball in place — no decision, no impulse, no link (1v1's)
            const suClip = sizeUpClipFor(sizeUpN++, pick.side ?? 'right', MOVES_UNLOCKED_GATE);   // H2: the whole cycle, unlocked
            const su = requestMove(meHost(), { move: sizeUpMoveOf(suClip), hint: pick.side ?? undefined, decide: { kind: 'none' }, fadeSec: moveFadeSec(sprintOk), speedRatio: 1 });
            console.info(`[3V3-HANDLE] size-up ${su.clip ?? suClip} (handle ${handle})`); SoundKit.play('whoosh', { pitch: 1.5, volume: 0.25 });
            if (sizeUpMoveOf(suClip) === 'yoyo') { const nfY = nearestLiveFoe(); if (nfY) defReactOn(nfY, shadeToward(defGeoFor(nfY), su.endHand)); }   // H2c: he shades the yoyo's ball side
            continue;
          }
          if (pick.move === 'stepback') {
            // A LINK, NOT A SIDE EFFECT (Phase 4): the step-back takes its place in the chain like any other move, so a step-back
            // into a cross reads as a combo and the tier is real. It is rated 0 — the gate is what you chain into it.
            // HOOPS MOTION phase 4b: through the renderer (1v1's) — a link with no read, its own clip, no path, no impulse
            requestMove(meHost(), { move: 'stepback', decide: { kind: 'chainOnly', run: () => { chain = resolveHandleMove('stepback', chain, handle, { present: false, closing: false, set: true, within: false }, roll, MOVES_UNLOCKED_GATE).chain; } }, clip: 'bball_stepback_gather', fadeSec: moveFadeSec(sprintOk), speedRatio: 1, path: false });
            console.info(`[3V3-HANDLE] link stepback (chain ${chain.length}, handle ${handle})`);
            const toRimS = RIM_FLOOR.subtract(me.char.root.position); toRimS.y = 0;
            me.drib.stepBack(toRimS.x, toRimS.z, sprintOk); stepbackWindow = STEPBACK_WINDOW_SEC;
            SoundKit.play('whoosh', { pitch: 0.9, volume: 0.35 });
            // hoops-items: THE HOP-BACK READS HIM (1v1's read, escapeRead): a man on his heels or off balance is late by escapeLateSec — and
            // his backpedal runs on (lateRunOn: his mover brakes from the speed he had) instead of the stun's freeze. A set man mirrors it.
            if (escapeRead3v3On() && nfS && foeDistS < SHAKE_RANGE) {
              const v = stepBackRead(manReadOf(nfS, null));
              if (v.beat) { nfS.stunSec = Math.max(nfS.stunSec, escapeLateSec()); nfS.react = lateRunOn(escapeLateSec(), nfS.vel, escapeLateCarry()); }
              console.info(`[3V3-HANDLE] escape stepback: ${v.beat ? `he bit (${v.why}), late ${escapeLateSec().toFixed(2)} s, his backpedal runs on` : 'he is set, he stays with it'}`);
            }
            continue;
          }
          if (pick.move === 'snatchback') {
            // The snatchback is a real move in the vocabulary (snatch_back, 80) and it LINKS — and, thrown deep against a closing
            // man, it can break ankles like anything else at its price. The stepback hop + the cross below is its body.
            // HOOPS MOTION phase 4b: its own read first (custom, as today), then the render — the ball crosses on the snatchback's path in the
            // hop (the switchHand toggle is gone: plan §4.13)
            const snr = requestMove(meHost(), {
              move: 'snatch_back', fadeSec: moveFadeSec(sprintOk), speedRatio: 1,   // H2b (plan §4.13): its own v2 clip (MOVE_CLIP)
              decide: { kind: 'custom', run: () => {
                const sno = resolveHandleMove('snatch_back', chain, handle, { present: !!nfS && nfS.stunSec <= 0 && !nfS.floored, closing: false, set: false, within: !!nfS && distXZ(me.char.root.position, nfS.char.root.position) < 2.4, man: nfS ? manReadOf(nfS, null) : undefined }, roll, MOVES_UNLOCKED_GATE);   // hoops-p09: a step back off the man beats him when he is coming at you
                chain = sno.chain;
                console.info(`[3V3-HANDLE] move snatch_back (chain ${chain.length}, handle ${handle}, ${sno.tier})`);
                reactToBreak(ctx, sno, nfS, 'snatch_back', pick.side ?? 'right');
              } },
            });
            console.info(`[3V3-HANDLE] snatch_back → ${snr.clip ?? 'no clip'} ball ${snr.startHand}→${snr.endHand}`);   // H2b: the clip that really played (it named bball_snatch_back, a clip the move did not play)
            // THE SNATCHBACK (2K: step-back with R2): the hop off the rim AND the ball to the other hand in the same beat
            const toRimS = RIM_FLOOR.subtract(me.char.root.position); toRimS.y = 0;
            me.drib.stepBack(toRimS.x, toRimS.z, true); stepbackWindow = STEPBACK_WINDOW_SEC;
            SoundKit.play('whoosh', { pitch: 1.05, volume: 0.4 }); ctx.feel?.impact?.(0.14);
            continue;
          }
          if (pick.move === 'spin') {
            if (chainBeforeFlick && performance.now() / 1000 - flickAt < FLICK_RETRACT_SEC) { chain = chainBeforeFlick; console.info(`[3V3-HANDLE] retract ${flickMove} — the rotation's entry flick`); }
            chainBeforeFlick = null;
            if (spinCooldown <= 0) startSpin(ctx, nfS ? nfS.char.root.position : null, pick.side ?? undefined); continue;
          }
          if (pick.move === 'momentum_cross') me.drib.momentumCross(pick.side ?? 'right', sprintOk);
          else if (pick.move === 'momentum_btb') me.drib.momentumBtb(pick.side ?? 'right', sprintOk);
          else if (pick.move === 'hesi') me.drib.hesitate();
          else if (pick.move === 'steezo_roll') {
              if (sprintOk && turbo.t01 >= 0.08 && distXZ(me.char.root.position, RIM_FLOOR) <= 6.5) {
                // THE DROP STEP (owner): the sweep with the turbo takes one hard momentum step at the rim first — the body is PULLED
                // toward the iron — and 0.26 s later, inside range, the spin becomes the takeoff (PAUSIN'); out of range it is the roll
                const toRimD = RIM_FLOOR.subtract(me.char.root.position); toRimD.y = 0; toRimD.normalize(); const sideD = pick.side ?? 'right';
                me.drib.dropStep(toRimD.x, toRimD.z, sprintOk); doMove(ctx, 'momentum_cross', sideD); SoundKit.play('whoosh', { pitch: 1.2, volume: 0.45 });
                console.info(`[3V3-STICK] drop step toward the rim at ${me.drib.vel.length().toFixed(1)} m/s (${distXZ(me.char.root.position, RIM_FLOOR).toFixed(1)} m out)`);
                later(260, () => {
                  if (!(carrierId === 'me') || shooting || dunking || spin || finish) return;
                  if (pausinWanted({ sprint: true, dist: distXZ(me.char.root.position, RIM_FLOOR), speed: me.drib.vel.length(), turbo01: Math.max(turbo.t01, 0.1) })) { console.info("[3V3-STICK] PAUSIN' — the spin thrown into the takeoff"); startDunk(ctx, (() => { const nfP = nearestLiveFoe(); return nfP && distXZ(me.char.root.position, nfP.char.root.position) < 2.2 ? 'poster' : 'dunk'; })(), nearestLiveFoe()?.char.root.position ?? null, PAUSIN_DUNK); }
                  else { me.drib.momentumBtb(sideD, true); later(180, () => { if ((carrierId === 'me') && !spin && !shooting && !dunking) { spinCooldown = 0; startSpin(ctx, (nearestLiveFoe()?.char.root.position ?? null), sideD); } }); }
                });
                continue;
              }
              me.drib.momentumBtb(pick.side ?? 'right', sprintOk); const sideS = pick.side ?? undefined; later(180, () => { if (iAmCarrier && !spin && !shooting && !dunking) { spinCooldown = 0; startSpin(ctx, (nearestLiveFoe()?.char.root.position ?? null), sideS); } }); }
          if (g.kind === 'flick') { chainBeforeFlick = chain; flickAt = performance.now() / 1000; flickMove = pick.move; }
          if (pick.move === 'btb_slide') {   // H2 THE BTB SLIDE (owner 2026-10-16): the behind-the-back's decision and chain, its own clip and hop
            if (doMove(ctx, 'behind_back', pick.side ?? undefined, undefined, 'slide')) { SoundKit.play('whoosh', { pitch: 1.2, volume: 0.4 }); ctx.feel?.impact?.(0.1); }
            continue;
          }
          if (doMove(ctx, pick.move, pick.side ?? undefined)) {SoundKit.play('whoosh', { pitch: pick.move === 'momentum_cross' ? 1.45 : 1.3, volume: 0.4 }); ctx.feel?.impact?.(0.1); }   // H1: no whoosh for a refused move
        }
        stickGestures = [];
      } else if (stickGestures.length) {
        // BUFFERED, NOT EATEN — see the 1v1 note at its own declaration.
        const last = [...stickGestures].reverse().find((g) => g.kind === 'flick' || g.kind === 'sweep');
        if (last) { bufferedGesture = last; bufferedGestureAt = performance.now(); }
        stickGestures = [];
      }
      if (drib.crossover && !shooting && !dunking && !finish && !gather && !posting && !spin) {
        // HOOPS MOTION phase 4b (plan §3.4, U10/S31): the cut's side — against the facing before this frame's write (the 3a review's read) —
        // is the reversal's END side, one value for the clip and the ball (doMove below: a crossing pick crosses to it, or plays its same-hand
        // twin when the ball is there already; a same-hand pick keeps the hand). It was a toSide here and the clip's side off the defender.
        const cutSide = sideOfVector(me.char.root.rotation.y, wish);
        // A CROSSOVER IS A CHAIN LINK, not just a hand swap. In 3v3 it only ever switched hands, so the
        // chain could not exist here, the ankles could never break, and the move vocabulary the owner
        // commissioned lived in 1v1 alone. Same read, same resolver, this mode's clips.
        const toRimFlat = RIM_FLOOR.subtract(me.char.root.position); toRimFlat.y = 0;
        const nf = nearestLiveFoe();
        const nfDist = nf ? distXZ(me.char.root.position, nf.char.root.position) : Infinity;
        doMove(ctx, moveFromContext({
          speed01: drib.speed01,
          retreating: Vector3.Dot(me.drib.vel, toRimFlat) < -0.2,
          pressured: nfDist < 2.0,
          last: chain.last,
          chainLength: chain.length,
          inHisChest: nfDist < OFF_THE_HEAD_RANGE,
        }, MOVES_UNLOCKED_GATE), undefined, cutSide);   // H2: the read picks from every move (unlocked until H9)
      }
      const nearestFoeDist = foes.reduce((best, f) => f.stunSec > 0 ? best : Math.min(best, Vector3.Distance(f.char.root.position, me.char.root.position)), Infinity);
      if (shooting) {   // BIOMECH-HOOPS-WAVE1 G1: the shooter squares to the rim through the meter
        me.char.root.rotation.y = slewYaw(me.char.root.rotation.y, yawTo(me.char.root.position, RIM) + bankLook.setYaw(me.char.root.position, RIM, RIM_FLOOR, BOARD_NORMAL, me.slot.intent.glass), FACE_RIM_RATE, dt); me.drib.setFacing(me.char.root.rotation.y);   // hoops-shot-content: + the angled set off the glass
      }
      // HOOPS-MOVE-KIT-A M1/M3: the gather moves the body (the pull-up's plant, the step-back), the finish strides and hops
      if (gather) {
        gather.t += dt;
        moveMe(gatherWish(gather.plan, gather.t), dt);
        if (gather.t >= gather.plan.sec) {
          const plan = gather.plan; gather = null;
          // HOOPS-MOVE-KIT-B wave 2: the footwork gathers (step-through / hop / euro) end IN a finish, where the feet land
          if (plan.dunk) { shooting = false; shotMeter.active = false; putHud(ctx, { shotMeterT: 0 }); console.info(`[3V3-MOVE] ${plan.kind} into the dunk: ${plan.dunk.label}`); const nf = nearestLiveFoe(); startDunk(ctx, nf && distXZ(me.char.root.position, nf.char.root.position) < 1.5 ? 'poster' : 'dunk', nf?.char.root.position ?? null, plan.dunk); }   // hoops-gather G4
          else if (plan.then && plan.then !== 'rise') { startFinish(ctx, plan.then, shotContest, nearestLiveFoe()?.char.root.position ?? null, plan.side, plan.sec); if (plan.glass) banked = bankPoint(me.char.root.position, RIM, BOARD_NORMAL); }   // H2e: the skip gather off the high glass
          else beginRise(plan.kind);   // hoops-shot-content: the step-back rises on its own release
        }
      }
      if (finish) stepFinish(dt);
      // HOOPS-MOVE-KIT-B: M6 the pivot owns the body while it turns; otherwise the POST-UP seal (M4–M6's path)
      spinCooldown = Math.max(0, spinCooldown - dt); stepbackWindow = Math.max(0, stepbackWindow - dt);
      chain = tickChain(chain, dt, handle);   // the chain expires on its own; a late crossover starts a new one
      passFakeCooldown = Math.max(0, passFakeCooldown - dt);
      threat = tickThreat(threat, dt);

      // ── TRIPLE THREAT (ported from 1v1, owner's stationary-offence ask) ──────────────────────────
      // Standing still with the ball was literally idle in this mode: no stance, no jab, nothing to read.
      // The same stick direction is both the lie and the truth — a TAP jabs, a LEAN drives — which is why
      // the jab cannot have its own button without losing the thing that makes it work.
      if (iAmCarrier) {
        const stickMag = Math.hypot(meIntent.moveX, meIntent.moveY);
        const handsBusy = shooting || dunking || !!finish || !!gather || !!spin;
        const threatening = inTripleThreat({
          carrying: true, speed01: drib.speed01,
          busy: handsBusy, posting,
        });
        if (stickMag > 0.45) {
          // LATCH at the START of the push: the tap itself moves the body past the stance's speed limit, so
          // reading it at the release always said "driving" and no jab ever fired (measured in 1v1).
          if (stickHeld === 0) jabEligible = threatening;
          stickHeld += dt; stickPeak = Math.max(stickPeak, stickMag);
        } else {
          if (jabEligible && stickHeld > 0 && isJabInput(stickHeld, stickPeak) && jabStillOn(handsBusy) && canJab(threat)) {
            const nf = nearestLiveFoe();
            let odds = 0, bought = false;
            // HOOPS MOTION phase 4b: the jab through the renderer — its own decision (custom: jabBiteOdds / throwJab / Math.random, unchanged),
            // today's clip (bball_hesi; 4e authors the jab's), the ball a pound in the same hand
            requestMove(meHost(), {
              move: 'jab', clip: 'bball_jab', fadeSec: 0.05, speedRatio: 1,
              decide: { kind: 'custom', run: () => {
                odds = nf ? jabBiteOdds({
                  defenderDist: distXZ(me.char.root.position, nf.char.root.position),
                  defenderClosing: nf.speed01 > 0.25,
                  defenderSet: nf.speed01 < 0.1,
                  handle,
                  shownThisPossession: threat.shown,
                }) : 0;
                // hoops-p09: he bites the jab when he is coming at you or off balance, and only the first two a possession (he learns); no roll
                bought = nf && moveReadOn() ? distXZ(me.char.root.position, nf.char.root.position) <= JAB_RANGE && threat.shown < 2 && readTheMan(manReadOf(nf, null)).beat
                  : !!nf && Math.random() < odds;   // dice-off: hoops.moveReadOn 0
                threat = throwJab(threat, bought);
                burstArmed = bought;
              } },
            });
            SoundKit.play('whoosh', { pitch: 1.25, volume: 0.28 });
            if (bought && nf) {
              const rr = retreatFrom(defGeoFor(nf));   // H2c: he gives up ~0.3 m (a drop step) under the stun
              nf.stunSec = Math.max(nf.stunSec, 0.3);
              if (rr) defReactOn(nf, rr); else nf.tree.beat('bball_contact_react', { fadeSec: 0.07 });
              ctx.feel?.impact?.(0.2);
              putHud(ctx, { banner: 'BIT THE JAB — GO!' });
              mic?.say({ moment: 'game.bite', crowd: { moment: 'crowd.ooh', n: 1 } });   // THE MIC
              bannerClearLater(ctx, 600);
            }
            console.info(`[3V3-THREAT] jab #${threat.shown} odds ${odds.toFixed(2)} bought ${bought}`);
          }
          stickHeld = 0; stickPeak = 0; jabEligible = false;
        }
        // ONE impulse on the first step out of the stance, never a per-frame multiplier (that compounds
        // into a teleport — the reason it is written this way in 1v1)
        if (burstArmed && threat.advantage > 0 && drib.speed01 > 0.3) {
          me.drib.vel.scaleInPlace(jabBurst(threat));
          burstArmed = false;
        }
      } else if (stickHeld !== 0 || jabEligible) { stickHeld = 0; stickPeak = 0; jabEligible = false; }
      spinArmed = Math.max(0, spinArmed - dt);
      const postDef = nearestLiveFoe();
      if (spin) stepSpin(ctx, dt);
      else if (iAmCarrier && updatePost(ctx, dt, wish.x, -wish.z, postDef ? postDef.char.root.position : null)) { /* the seal owns the stick */ }
      else if (iAmCarrier && spinArmed > 0 && spinCooldown <= 0 && !shooting && !dunking && !finish && !gather) {
        // M6: on the swing ACROSS MY PATH — against the travel, not the body's yaw (which lags the stick through a turn)
        const heading = me.drib.vel.lengthSquared() > 1 ? Math.atan2(me.drib.vel.x, me.drib.vel.z) : me.char.root.rotation.y;
        const side = postSpinSide(wish.x, wish.z, heading);
        if (side) { spinArmed = 0; startSpin(ctx, postDef ? postDef.char.root.position : null, side); }
      } else if (!iAmCarrier && posting) { posting = false; me.tree.releaseHold(); }
      if (!shooting && !dunking && !spin) {
        if (!finish && !posting) me.char.root.position.addInPlace(me.drib.vel.scale(dt));
        if (!threeVenue?.constrain(me.char.root.position)) clampToHalfCourt(me.char.root.position, 8, 15);   // phase 3: navmesh first
        chokeClamp(me.char.root.position);
        // OUT OF BOUNDS OFF THE CARRIER — the same rule 1v1 was missing. The clamp above holds every body inside
        // the lines, so carrying into the sideline was an invisible wall you slid along for free: the only way to
        // lose it by leaving the floor was a LOOSE ball. The clamp stays (a body half off the court looks broken);
        // the line is now a line. A grace window keeps a bump into it from being a turnover.
        if (iAmCarrier && !shooting && !dunking && !finish) {
          const p = me.char.root.position;
          const outX = Math.abs(p.x) >= COURT_HALF_WIDTH - OOB_EPSILON;
          const outZ = p.z >= COURT_DEPTH - OOB_EPSILON;
          const pushingOut = (outX && Math.sign(wish.x) === Math.sign(p.x) && Math.abs(wish.x) > 0.3) || (outZ && wish.z > 0.3);
          oobSec = outX || outZ ? oobSec + dt : 0;
          if (pushingOut && oobSec >= OOB_GRACE_SEC && !whistle.scored) {
            oobSec = 0;
            const call = judge('out_of_bounds', { offense: 'me', shooter: 'me' });
            if (call.whistle) SoundKit.play('whistle');
            console.info(`[3V3-REF] ${call.id} off the carrier at x ${p.x.toFixed(2)} z ${p.z.toFixed(2)} → ${call.ball}`);
            putHud(ctx, { banner: `${call.banner} — ${call.ball === 'me' ? 'YOUR BALL' : 'THEIR BALL'}` });
            bannerClearLater(ctx, 900);
            mic?.say({ moment: 'game.foul' }); if (call.ball !== 'me') micSlump();   // THE MIC: the whistle (my ball given away counts toward a cold stretch)
            if (call.ball === 'me') resetPossession(true); else void opponentPossession(ctx);
            return;
          }
        } else oobSec = 0;
        // BIOMECH-HOOPS-WAVE1 G1: on defense my chest stays on the driver (the slides move me sideways); on offense I face my travel
        if (carrierId === 'foeTeam') me.drib.setFacing(facePlay(me.char.root, me.drib.vel, driver ? driver.char.root.position : null, DEFEND_FACE_RANGE, dt));
        else if (!posting) me.char.root.rotation.y = drib.facingRad;

        // ANKLE-BREAKER on the nearest set defender (never inside a finish's hop)
        if (iAmCarrier && drib.crossover && !finish && !posting) {
          SoundKit.play('whoosh', { pitch: 1.4, volume: 0.4 });
          const near = foes.reduce<Body | null>((best, f) =>
            !best || Vector3.Distance(f.char.root.position, me.char.root.position)
              < Vector3.Distance(best.char.root.position, me.char.root.position) ? f : best, null);
          if (near && near.stunSec === 0 && checkAnkleBreak(true, me.char.root.position, near.char.root.position)) {
            near.stunSec = ANKLE_BREAK_STUN_SEC;
            SoundKit.play('impact', { pitch: 0.8, volume: 0.5 });
            SoundKit.play('crowdCheer', { volume: 0.5 });
            ctx.feel?.impact?.(0.35);
            EffectsKit.burst(ctx.scene, near.char.root.position.add(new Vector3(0, 0.2, 0)), 'dust');
            near.tree.beat(ANKLE_STUMBLE_CLIP);   // a STUMBLE, not a karate hit react — nobody punched him
            putHud(ctx, { banner: 'ANKLES!' });
            mic?.say({ moment: 'game.ankles', priority: 2, side: 0.3, crowd: { moment: 'crowd.erupt', n: 1 } }); micTalk(near, 'player.beaten');   // THE MIC
            bannerClearLater(ctx, 800);
          }
        }

        // HESITATION — same vocabulary as 1v1: the pull-back tap plants you,
        // and a defender who has been CLOSING (not one standing set) bites.
        if (iAmCarrier && drib.hesitation && !finish && !posting) {
          // THE PULL-BACK IS A LINK. 3v3 had the hesitation and the bite but never registered it on the
          // chain, so nothing could come OFF the hesi here — the slip-and-slide and the in-and-out read
          // `last === 'hesi'` and it was never set. Hesi into cross is the oldest combo there is.
          doMove(ctx, 'hesi');
          turbo.t01 = Math.max(0, turbo.t01 - 0.05);
          SoundKit.play('whoosh', { pitch: 0.8, volume: 0.3 });
          let bit = false;
          for (let fi = 0; fi < foes.length; fi++) {
            const f = foes[fi];
            if (f.stunSec > 0) continue;
            if (Vector3.Distance(f.char.root.position, me.char.root.position) < 2.4 && (foeCloseMem[fi] ?? 0) > 0.8) {
              f.stunSec = 0.45;
              bit = true;
              if (f.react?.kind !== 'standup') f.tree.beat('bball_def_standup', { fadeSec: 0.06 });   // H2c: he bit the hesi and STOOD UP (it played the ankle stumble); doMove's hesi may have started it this frame
              break;                                   // only the man you shook
            }
          }
          if (bit) {
            SoundKit.play('impact', { pitch: 1.1, volume: 0.35 });
            ctx.feel?.impact?.(0.2);
            putHud(ctx, { banner: 'BIT ON THE HESI!' });
            mic?.say({ moment: 'game.bite', crowd: { moment: 'crowd.ooh', n: 1 } });   // THE MIC
          } else {
            putHud(ctx, { banner: 'HESI…' });
          }
          bannerClearLater(ctx, 700);
        }
      }
      // BIOMECH-HOOPS-WAVE1 G2: the ONE owner of my rig reads the game every frame (dribble / drive / protect / slides; a
      // held shot and the dunk / land beats are mode-owned and never raced)
      const meBoxing = boxingOut && !!meIntent.brace && !finish && !dunking;   // O2: L1 held on a shot = my seal on the nearest foe
      if (meBoxing) { const nf = nearestLiveFoe(); if (nf) me.char.root.rotation.y = slewYaw(me.char.root.rotation.y, yawTo(me.char.root.position, nf.char.root.position), FACE_RATE, dt); }
      if (!dunking) me.tree.update({   // the flight's held launch + the land crouch are mode-owned beats
        // STRIDE MATCHING: real ground speed, because speed01 is normalised and cannot pace a stride
        speedMps: Math.hypot(me.drib.vel.x, me.drib.vel.z),
        // HOOPS MOTION phase 4b (U10): the tree's own crossover state is retired for the hero — the move's beat is doMove's (one source, 1v1's
        // 3d rule), and its side was the wish's WORLD x; the loops play in the ball's hand
        speed01: drib.speed01, crossover: false, moveRate: moveRate(sprintOk), nearestDefender: nearestFoeDist,
        ballHand: carries.get(me)?.hand === 'Left' ? 'left' : 'right', moveActive: !!carries.get(me)?.move, hasBall: iAmCarrier && !passFlight.active && !(ball.metadata as { felReleased?: boolean } | undefined)?.felReleased,   // HOOPS MOTION phase 3b: my released shot is not my ball (the tree settled me into a dribble idle under it for ~1 s, measured)
        shooting, dunking, driving: iAmCarrier && sprintOk && drib.speed01 > 0.6 && Vector3.Dot(me.drib.vel, RIM.subtract(me.char.root.position)) > 0,
        defending: carrierId === 'foeTeam', bracing: meBoxing, staggered: false, slideDir: slideDirFor(me.char.root.rotation.y, me.drib.vel),
        retreat: retreatFor(me.char.root.position, me.drib.vel, driver?.char.root.position ?? null), closeout: closeoutFor(me.char.root.position, me.drib.vel, driver?.char.root.position ?? null, me.speed01), intense: !!me.slot.intent.intense,   // DEFENSE-LOOK
        defendRun: carrierId === 'foeTeam' && defendRunFor(me.char.root.rotation.y, me.drib.vel, me.tree.state), approach: carrierId === 'foeTeam' && approachFor(me.char.root.position, me.drib.vel, driver?.char.root.position ?? null, me.tree.state),   // H2c
        ...(carrierId === 'foeTeam' ? { travelOffRad: travelOffOf(me.char.root.rotation.y, me.drib.vel), airborne: myJumpAge !== Infinity } : {}),   // hoops-p05: on defence only (with the ball this tree is fed no travel, as before)
      });
      bioTick(me, dt, carrierId === 'foeTeam' ? 'defense' : 'offense', iAmCarrier && !passFlight.active, nearestFoeDist, me.tree.held === 'bball_block_reach' || meHandUp);
      Object.assign(me.bio, { posting, spinning: !!spin });   // HOOPS-MOVE-KIT-B: the seal turns the chest AWAY from the rim; the pivot owns it through the turn
      { const nf = nearestLiveFoe(); meRest.step({ bio: me.bio, self: me.char.root.position, ball: ballWorld(), rim: RIM, defender: nf ? nf.char.root.position : null, carry: carries.get(me), dt }); }   // lane/h3-handler (#312 port)

      // teammates: move via their brain; if they're carrying, chase the hoop a little
      for (let i = 0; i < mates.length; i++) {
        const body = mates[i];
        if (mateDunkFlight?.body === body) {   // hoops.mateDunk: his flight moves him, as the rival's does
          unplant(body); body.vel.setAll(0); mateVel[i]?.setAll(0); body.mover?.stop(); body.speed01 = 0; mateBalls[i].drop();
          bioTick(body, dt, 'offense', mateDunkFlight.made === null, Infinity, false); body.bio.flight = mateDunkFlight; continue;
        }
        let intent = aware.intent(body, dt) ?? body.slot.intent;   // lane/h3-aware (#313 H3c): on their ball he guards his man
        if (carrierId === (i === 0 ? 'mate0' : 'mate1') && mateReadOn()) { const t = mateTurn(ctx, body, i, dt); if (t?.call === 'drive') intent = { ...intent, moveX: t.dirX, moveY: -t.dirZ, sprint: true }; } else mateBalls[i].drop();   // lane/h3-aware (#315 H3e): with the ball he reads and plays
        const inMyWake = carrierId === 'me' && slipstreamRead(body.char.root.position, me.char.root.position, me.drib.vel);   // HOOPS KINETIC 3v3
        // HOOPS MOTION phase 3b: the brain's intent reached at the hero's accel / decel (it was 0 or 4.2 m/s in one frame); the burst, the
        // synergy and the slipstream scale his tops
        const mv = body.mover!; mv.speedScale = (mateBurst[i] > 0 ? SLING.burstMult : 1) * evoSpeed(evoC.speedK(`mate${i}`), synergy.mateMult) * (inMyWake ? SLIPSTREAM.speedMult : 1);
        mv.observe(body.char.root.position, dt);   // (held up by a body or a clamp last frame, he carries the speed he really had)
        const mst = mv.stepIntent(dt, intent);
        const vel = mst.vel.clone();
        plantBody(body, mst.planting, dt);
        mateVel[i]?.copyFrom(vel); body.vel.copyFrom(vel);
        body.char.root.position.addInPlace(vel.scale(dt));
        if (!threeVenue?.constrain(body.char.root.position)) clampToHalfCourt(body.char.root.position, 8, 15);
        chokeClamp(body.char.root.position);
        const mateId = i === 0 ? 'mate0' : 'mate1';
        // BIOMECH-HOOPS-WAVE1 G1/G2: a cutter faces his travel (slewed); on defense his chest stays on the driver; the tree owns the rig
        // HOOPS-MOVE-KIT-A O1/O3: a SCREENER faces the man he screens and PLANTS (the screen clip held); a boxer faces his man
        const mb = mateBrain(body);
        const setScreen = !!mb && mb.job === 'screen' && mb.screen.phase === 'set';
        if (setScreen !== body.screenHeld) {
          body.screenHeld = setScreen;
          if (setScreen) { body.tree.hold('bball_screen_set', { fadeSec: 0.12 }); const side = mb!.screen.side === 1 ? 'RIGHT' : 'LEFT'; putHud(ctx, { banner: `SCREEN ${side} — DRIVE OFF IT` }); bannerClearLater(ctx, 700); console.info(`[3V3-OFF] screen set by mate${i} side ${side}`); }
          else { body.tree.releaseHold(); console.info(`[3V3-OFF] screen ${mb?.screen.phase ?? 'over'} by mate${i}`); }
        }
        const jobAim = mb?.objective ?? null;
        if (carrierId === 'foeTeam') facePlay(body.char.root, vel, mb?.boxing ? jobAim : driver ? driver.char.root.position : null, DEFEND_FACE_RANGE, dt);
        // O3: a body faces its JOB (the man it screens / seals, the ball it spaces around) — it turns to its TRAVEL only on a
        // hard run (a cut / a crash), never while jogging a step: a spacer with its back to the ball is the wandering mannequin
        else if (jobAim && (setScreen || mb?.boxing || mb?.job === 'screen' || vel.length() < 2.5)) body.char.root.rotation.y = slewYaw(body.char.root.rotation.y, yawTo(body.char.root.position, jobAim), FACE_RATE, dt);
        else if (vel.lengthSquared() > 0.1) body.char.root.rotation.y = slewYaw(body.char.root.rotation.y, Math.atan2(vel.x, vel.z), FACE_RATE, dt);
        body.speed01 = Math.min(1, vel.length() / MATE_RUN_MPS);
        body.tree.update({
          speedMps: Math.hypot(vel.x, vel.z),
          speed01: body.speed01, crossover: false, nearestDefender: Infinity, ballHand: carries.get(body)?.hand === 'Left' ? 'left' : 'right', moveActive: !!carries.get(body)?.move, hasBall: carrierId === mateId && !passFlight.active && !(ball.metadata as { felReleased?: boolean } | undefined)?.felReleased, shooting: false, dunking: false, driving: mateBalls[i].onDrive,   // lane/h3-aware: his drive   // HOOPS MOTION phase 3b: his released shot is not his ball (the tree settled him into a dribble idle under a flying ball)
          defending: carrierId === 'foeTeam', bracing: !!mb?.boxing, staggered: false, slideDir: slideDirFor(body.char.root.rotation.y, vel),
          retreat: retreatFor(body.char.root.position, vel, driver?.char.root.position ?? null),   // DEFENSE-LOOK
          defendRun: carrierId === 'foeTeam' && defendRunFor(body.char.root.rotation.y, vel, body.tree.state), approach: carrierId === 'foeTeam' && approachFor(body.char.root.position, vel, driver?.char.root.position ?? null, body.tree.state),   // H2c
          ...(stepRouteOn() && carrierId === 'foeTeam' ? { travelOffRad: travelOffOf(body.char.root.rotation.y, vel) } : slideStepsOn() && carrierId !== mateId ? { travelOffRad: travelOffOf(body.char.root.rotation.y, vel), offBall: true } : {}),   // hoops-step-route: a mate's travel against his chest, on defence only (knob off: not passed, as before)
        });
        bioTick(body, dt, carrierId === 'foeTeam' ? 'defense' : 'offense', carrierId === mateId && !passFlight.active, Infinity, false);
        if (!mateReadOn() && carrierId === (i === 0 ? 'mate0' : 'mate1') && Vector3.Distance(body.char.root.position, RIM) < RELEASE_ROLL_RIM_M && Math.random() < RELEASE_ROLL_PER_FRAME) {   // release's roll: the read's A/B off
          void teammateShoots(ctx, body, i);
        }
      }

      // THE SWITCH (lock deferred item, 2026-09-03): a beaten defender whose man
      // a teammate is clearly closer to swaps marks with that teammate — the
      // X-out after a help rotation, so beating your man no longer leaves him
      // open forever. Pure and hysteretic in Matchups.ts; announced once.
      if (defenderBrains.length === foes.length && marks.length === foes.length) {
        const next = scramSwitch(marks, foes.map((f) => f.char.root.position), allyPositions());
        if (next !== marks) {
          marks = next; defenderBrains.forEach((b, i) => b.setMark(marks[i]));
          if (performance.now() - switchBannerAt > 4000) { switchBannerAt = performance.now(); bannerFlash(ctx, 'THEY SWITCHED', 700); }
        }
        // lane/hoops-round2 HOP-03 (owner 10-20: "player switch + double in 3v3"): the switch on a screen and the double team (hoops/teamDefense)
        const hIdx = carrierId === 'foeTeam' || passFlight.active || arc.active || mateArc.active || board ? null : carrierId === 'me' ? 0 : carrierId === 'mate0' ? 1 : 2;
        const td = teamD.step(dt, { marks, defenders: foePositions(), attackers: allyPositions(), handler: hIdx, rim: RIM });
        if (td.marks !== marks) marks = [...td.marks];
        if (td.event) teamDCall(ctx, td.event);
        for (let i = 0; i < defenderBrains.length; i++) if (defenderBrains[i].mark !== td.play[i]) defenderBrains[i].setMark(td.play[i]);
      }
      // defenders (staggered defenders don't move) — and track each one's
      // closing speed on the carrier, decaying, for the hesi bite read
      for (let fi = 0; fi < foes.length; fi++) {
        const f = foes[fi];
        if (f.floored && f.stunSec === 0) { f.floored = false; f.tree.beat('karate_get_up'); }   // BIOMECH-HOOPS-WAVE1: a posterized body gets up when the stun ends
        if (f.stunSec > 0 && !(f.react && !f.floored)) { foeCloseMem[fi] = Math.max(0, (foeCloseMem[fi] ?? 0) - dt * 2.5); f.speed01 = 0; f.vel.setAll(0); f.mover?.stop(); unplant(f); bioTick(f, dt, carrierId === 'foeTeam' ? 'offense' : 'defense', false, Infinity, false); continue; }
        if (f === driver) {
          unplant(f);   // (3b review) the scripted drive moves his root metres: a pin taken just before would hold one foot back for the whole drive
          f.vel.setAll(0);   // the rival driving on their possession: the scripted drive moves him, he faces the rim, his tree carries the ball
          // HOOPS MOTION phase 3b: …but his feet read the speed he really covers. f.vel stays 0 (the contact rules read a scripted driver
          // as a body they cannot shove); the tree was fed that 0, so the dribble run ran at RATE_MIN 0.55 while he covered 2–5.4 m/s
          f.mover?.adopt(driverVelEst);
          const driveMpsNow = Math.hypot(driverVelEst.x, driverVelEst.z);
          f.char.root.rotation.y = slewYaw(f.char.root.rotation.y, yawTo(f.char.root.position, RIM), FACE_RIM_RATE, dt);
          f.speed01 = driveK < 1 && driveMps > 0 ? (teamO ? Math.min(1, driveMpsNow / FOE_RUN_MPS) : 0.9) : 0;   // IMPROVE (2026-10-06) #1: a catch-and-shoot (driveMps 0) stands, it does not run in place   // hoops-p03: on the team offence, his pace
          if (!foeDunkFlight) f.tree.update({ speedMps: driveMpsNow, speed01: f.speed01, crossover: false, nearestDefender: Infinity, ballHand: carries.get(f)?.hand === 'Left' ? 'left' : 'right', moveActive: !!carries.get(f)?.move, hasBall: driverHasBall(), shooting: false, dunking: false, driving: driveK < 1 && driveMps > 0, defending: false, bracing: false, staggered: false });   // the dunk's launch / land are mode-owned beats
          bioTick(f, dt, 'offense', driverHasBall(), Infinity, false);
          if (foeDunkFlight) f.bio.flight = foeDunkFlight;
          chokeClamp(f.char.root.position);   // CHOKEPOINT: the scripted drive skips the clamp line below — 2 of 546 samples inside a rail, measured
          continue;
        }
        const intent = aware.intent(f, dt) ?? f.slot.intent;   // lane/h3-aware (#313 H3c): on their ball their man off it spaces the floor
        f.mover!.speedScale = evoC.speedK(`foe${fi}`) * (carrierId !== 'foeTeam' ? evoC.slideK(`foe${fi}`) : 1);   // lane/hoops-powers: FAST TWITCH, MIRROR SKIN's slide, the form (1 off)
        // 3v3 RECOVERY (hoops.aiRecover3v3On; hoops/aiDefender teamRecovery): on my team's ball a beaten defender sprints the 1v1 rival's
        // recovery path (cut-off or trail) with its burst, on his own legs; null (off, ROOKIE, their ball) = the 3v3 defence before, exactly
        { const rb = foeBrain(f); if (rb) { rb.recovery = carrierId !== 'foeTeam' ? teamRecovery(runTierNow, f.mover!.runMps, AI_SPRINT_X) : null;
          if (rb.recovery && rb.recoveryKind) f.mover!.speedScale *= aiRecoverBurstX();
          const rk = rb.recovery ? rb.recoveryKind : null; if (rk !== lastFoeRecover[fi]) { lastFoeRecover[fi] = rk; if (rk) console.info(`[3V3-DEF] foe${fi} recover ${rk}`); } } }
        f.mover!.observe(f.char.root.position, dt);
        const fst = f.react ? f.mover!.track(dt, reactionWish(f.react)) : f.mover!.stepIntent(dt, intent);   // HOOPS MOTION phase 3b: 3.8 m/s (sprint 1.2×) at the hero's accel / decel (it was 0 or 3.8 in one frame)   // H2c: a reaction owns his feet for its beat
        const vel = fst.vel.clone();
        if (f.react) f.react = stepReaction(f.react, dt, vel);
        plantBody(f, fst.planting, dt);
        f.vel.copyFrom(vel);
        const cb = carrierBody();
        if (cb) {
          const toBall = cb.char.root.position.subtract(f.char.root.position); toBall.y = 0;
          const closing = toBall.lengthSquared() > 1e-4 ? Math.max(0, Vector3.Dot(vel, toBall.normalize())) : 0;
          foeCloseMem[fi] = Math.max(closing, (foeCloseMem[fi] ?? 0) - dt * 2.5);
        }
        f.char.root.position.addInPlace(vel.scale(dt));
        if (!threeVenue?.constrain(f.char.root.position)) clampToHalfCourt(f.char.root.position, 8, 15);
        chokeClamp(f.char.root.position);
        // BIOMECH-HOOPS-WAVE1 G1: a defender's chest stays ON the carrier inside range (he faced his travel — a sideways-shuffling
        // run through every slide); beyond it he runs to his spot facing the travel; the tree owns the rig (slides / stance)
        // O2/O3: a boxer faces his MAN (the seal), the on-ball man the handler, a helper / denier the ball (the job's objective)
        const db = foeBrain(f);
        const aim = db?.boxing ? db.objective : cb && carrierId !== 'foeTeam' ? cb.char.root.position : aware.objective(f) ?? db?.objective ?? null;   // (lane/h3-aware: a spacer faces the ball)
        facePlay(f.char.root, vel, aim, db?.boxing ? 99 : DEFEND_FACE_RANGE, dt);
        if (db && db.fightingOver !== null && !f.screenHeld) { f.screenHeld = true; console.info(`[3V3-OFF] navigate ${db.fightingOver ? 'over' : 'under'} (foe${fi})`); }
        else if (db && db.fightingOver === null) f.screenHeld = false;
        f.speed01 = Math.min(1, vel.length() / FOE_RUN_MPS);
          if (db && db.job !== lastFoeJobs.get(f)) { lastFoeJobs.set(f, db.job); if (db.job === 'closeout' || db.job === 'recover') console.info(`[3V3-DEF] ${f.char.root.name} job ${db.job}`); }   // DEFENSE-LOOK
        f.tree.update({
          speedMps: Math.hypot(vel.x, vel.z),
          speed01: f.speed01, crossover: false, nearestDefender: Infinity, hasBall: false, shooting: false, dunking: false, driving: false,
          defending: carrierId !== 'foeTeam', bracing: !!db?.boxing, staggered: false, slideDir: slideDirFor(f.char.root.rotation.y, vel),
          retreat: retreatFor(f.char.root.position, vel, carrierBody()?.char.root.position ?? null), closeout: (db?.job === 'closeout' && distXZ(f.char.root.position, carrierBody()?.char.root.position ?? f.char.root.position) < 2.4) || closeoutFor(f.char.root.position, vel, carrierBody()?.char.root.position ?? null, f.speed01),   // H2c: the chop wherever he runs the last 2.6 m at the ball
          defendRun: carrierId !== 'foeTeam' && defendRunFor(f.char.root.rotation.y, vel, f.tree.state), approach: carrierId !== 'foeTeam' && approachFor(f.char.root.position, vel, carrierBody()?.char.root.position ?? null, f.tree.state),   // H2c
          intense: db?.job === 'onball' && distXZ(f.char.root.position, carrierBody()?.char.root.position ?? f.char.root.position) < 2.0,   // DEFENSE-LOOK
          ...(stepRouteOn() && carrierId !== 'foeTeam' ? { travelOffRad: travelOffOf(f.char.root.rotation.y, vel) } : slideStepsOn() && f !== driver ? { travelOffRad: travelOffOf(f.char.root.rotation.y, vel), offBall: true } : {}),   // hoops-step-route: a foe's travel against his chest, on defence only (knob off: not passed, as before)
        });
        if (process.env.NODE_ENV === 'development' && carrierId !== 'foeTeam') { const st = f.tree.state ?? '', was = lastFoeStepStates.get(f) ?? ''; if (st !== was && (H2C_STEP_STATES.has(st) || H2C_STEP_STATES.has(was))) console.info(`[3V3-DEF] foe${fi} steps ${was || '-'} → ${st} at ${vel.length().toFixed(1)} m/s`); lastFoeStepStates.set(f, st); }   // H2c (dev log)
        bioTick(f, dt, carrierId === 'foeTeam' ? 'offense' : 'defense', false, Infinity, false);
      }

      aware.tickStances();   // lane/h3-aware (#313 H3c): every body's D stance (the standing captures raised)

      // BODY CONTACT — every pair, every frame (15 pairs; cheap XZ math). HOOPS-MOVE-KIT-A M2: not a symmetric push any more —
      // the bodies exchange momentum along the contact normal (the runner bleeds 55 % of the closing speed into a set body,
      // the body is shoved 25 %) and a hard / foul hit is an EVENT the game answers (the react, the whistle in the air)
      const bodies = everyBody();
      const nowMs = performance.now();
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const A = bodies[i], B = bodies[j];
          if (dunking && (A === me || B === me)) { resolveBodyCollision(A.char.root.position, B.char.root.position); continue; }   // the flight's own bump handles the dunk
          if (squeeze && ((A === me && squeeze.men.includes(B)) || (B === me && squeeze.men.includes(A)))) { resolveBodyCollision(A.char.root.position, B.char.root.position, squeezeStandoffM() / 2); continue; }   // hoops-gather: the split's squeeze — a shoulder through the gap, no contact event
          const key = `${i}|${j}`;
          const cooling = (contactCooldown.get(key) ?? 0) > nowMs;   // one impulse + one event per collision (the Havok solver's 300 ms pair gate)
          const c = resolveBodyContact(A.char.root.position, B.char.root.position, A === me ? me.drib.vel : A.vel, B === me ? me.drib.vel : B.vel, BODY_STANDOFF / 2,   // hoops-p06 (phase 7): the one standoff (was the literal 0.55, the same number)
            { airborneA: A === me && !!finish, airborneB: B === me && !!finish, exchange: !cooling, ...contactCap(dt) });   // #273 T-C: a capped push, never a one-frame pop
          if (!c || cooling || c.closing <= 0.8) continue;
          contactCooldown.set(key, nowMs + 300);
          if (c.severity === 'bump') continue;
          const attacker = c.attacker === 'a' ? A : B, victim = c.attacker === 'a' ? B : A;
          onBodyContact(ctx, attacker, victim, c.closing, Math.max(c.aAlong, c.bAlong), c.severity);
        }
      }

      // pass — target-lock assist (stick aim snaps to the best teammate in
      // the cone, else most-open), defender-in-lane forces the bounce pass,
      // and the ball FLIES (PassFlight) instead of teleporting possession.
      //
      // PASSING IS A READ: an AIMED pass (stick held) into an occupied lane
      // stays a chest pass — the assist no longer saves you from a read you
      // made yourself — and a defender standing in that lane PICKS IT. The
      // unaimed open-man pass keeps the auto-bounce (the assist's job).
      // THE PASS FAKE — B held rather than tapped. It has to come BEFORE the real pass block, or the press
      // that begins the wind-up throws the ball on its own edge and there is nothing left to fake with.
      // hoops-calls (owner 2026-12-01): with hoops.passVariantsOn the hold is the LOB, so it does not also sell the fake (the conflict
      // with the owner's 2026-09-13 pass fake is reported; the switch ships off)
      const variantsOn = passVariantsOn();
      // lane/touch-3v3 (hoops.threesDeck): the fake has a button of its own, BLOCK's with the ball in my hands (a sideways swipe of PASS on
      // touch sends the same press). It rides the slot's press like the block, so no pass waits for it.
      const fakePress = !!meIntent.jump && fakeable();
      if ((iAmCarrier && !shooting && !dunking && !passFlight.active && meIntent.passFake && passFakeCooldown <= 0 && !variantsOn) || (fakePress && passFakeCooldown <= 0)) {
        passFakeCooldown = 0.6;
        const targets = mates.map((m, i) => ({ id: i === 0 ? 'mate0' : 'mate1', pos: m.char.root.position }));
        const shown = lockTarget(me.char.root.position, meIntent.moveX, meIntent.moveY, targets, foePositions())
          ?? targets[0];
        const nf = nearestLiveFoe();
        SoundKit.play('uiTick', { pitch: 1.5, volume: 0.5 });
        me.tree.beat('jumpshot', { fadeSec: 0.08 });   // the wind-up, not the throw
        if (shown && nf) {
          const bite = passFakeBite({ passer: me.char.root.position, target: shown.pos, defender: nf.char.root.position });
          if (bite.bit) {
            // he COMMITS toward the lane he was shown — the move is the shift, not the freeze
            nf.char.root.position.copyFrom(passFakeShiftTo(nf.char.root.position, bite));
            nf.stunSec = Math.max(nf.stunSec, PASS_FAKE_STUN);
            ctx.feel?.impact?.(0.2);
            putHud(ctx, { banner: 'BIT IT!' });
            mic?.say({ moment: 'game.bite', crowd: { moment: 'crowd.ooh', n: 1 } });   // THE MIC
            bannerClearLater(ctx, 700);
            console.info(`[3V3-FAKE] pass fake bit — lane opens ${bite.lane.x.toFixed(2)},${bite.lane.z.toFixed(2)}`);
          } else {
            // SCORECARD CONTROLS (2026-09-15): a fake nobody buys was a console line and nothing else. It is still a
            // fake — the body sells it — so it reads as one, and the defender's answer is the news.
            ctx.juice.callout("DIDN'T BUY IT", '#94a3b8', 420);
            console.info('[3V3-FAKE] pass fake — he did not buy it');
          }
        }
      }
      // …and a fake thrown inside the last one's cooldown did nothing at all: 6 of 11 PASS presses in the rc20 capture
      // were silent, and this is the half of them the lane check never saw.
      else if ((iAmCarrier && !shooting && !dunking && !passFlight.active && meIntent.passFake && passFakeCooldown > 0 && !variantsOn) || (fakePress && passFakeCooldown > 0)) {
        refuse(ctx, 'ONE FAKE AT A TIME');
      }
      // hoops-calls (owner 2026-12-01, hoops.passVariantsOn): the press is READ first (hoops/passVariants PassGesture) — a tap is today's
      // pass, thrown when the double-tap window closes; a hold the lob; a second press inside the window the bounce. Off: the press
      // throws on its own frame, exactly as before.
      const canThrowPass = !whistle.dead && iAmCarrier && !shooting && !dunking && !passFlight.active;
      let passPress: PassPress | null = null;
      // lane/touch-2k (owner card v14 #6): the touch PASS already read its own swipe (tap = the pass, up = lob, down = bounce) and says so on
      // the press (intent.passKind); it is thrown on that frame. A pad's or the keys' press carries none and is read as before.
      const touchKind = meIntent.pass && meIntent.passKind && passSwipeOn() ? meIntent.passKind : undefined;
      if (touchKind && canThrowPass) { passPress = touchKind; passGesture.reset(); }
      else if (variantsOn) { if (canThrowPass) passPress = passGesture.step(!!meIntent.pass, !!meIntent.passHeld, performance.now()); else passGesture.reset(); }
      if (canThrowPass && (touchKind || (variantsOn ? passPress !== null : (meIntent.pass && !meIntent.passFake)))) {
        // IMPROVE (2026-10-06) #5: the press and the preview ring make ONE read (passRead) — the ring can never promise a pass the
        // press will not throw
        const read = passRead(meIntent);
        const locked = read?.target ?? null;
        if (read && locked) {
          // THE ALLEY-OOP (D7, 2026-09-03): an unaimed pass to a teammate cutting
          // hard at the rim goes up as a lob and comes down as a dunk (passRead).
          // hoops-calls: a HOLD to a man cutting at the rim is that same alley-oop (aimed or not); to anyone else it is the LOB PASS. A
          // double tap is the BOUNCE PASS. Both carry their own arc, speed and pick (the flight's variant).
          const oop = passPress === 'lob' && choosePassType(me.char.root.position, locked.pos, foePositions(), { rim: RIM, targetVel: mateVel[locked.id === 'mate0' ? 0 : 1] }) === 'lob';
          const variant: PassVariant = passPress === 'lob' && !oop ? 'lobPass' : passPress === 'bounce' ? 'bouncePass' : 'auto';
          const type: PassType = variant === 'lobPass' || oop ? 'lob' : variant === 'bouncePass' ? 'bounce' : read.type;
          passType = type;
          passTargetId = locked.id as 'mate0' | 'mate1';
          releaseBall(ball);
          // HOOPS KINETIC 3v3: a chest pass thrown on the turbo at speed is a SLING — faster ball, and the catch is a burst
          // any pass but the lob (the alley-oop is its own thing); the turbo HELD at the throw, not the gate — an unaimed pass lets the
          // stick go the frame it throws (that is how a bounce pass is asked for) and the gate has already dropped on that frame
          slingPass = variant === 'auto' && type !== 'lob' && slingRead(sprintOk || !!meIntent.sprint, Math.hypot(me.drib.vel.x, me.drib.vel.z));
          // HOOPS-10PHASE-2 phase 6: lead the catch — chest/bounce aim where he'll BE, not where he IS, so a mate
          // cutting into the lane doesn't have to break stride for it. The lob keeps its own target: the alley-oop's
          // cutting-speed/rim-radius read (choosePassType above) already times it to land above the iron, which a
          // second, independent lead on top of would just fight.
          // hoops-calls: a chosen pass flies at its own speed (a multiplier on its type's, 1 for the auto pass); the chosen lob, like the
          // oop, is thrown at the man and lands on him by the flight's homing (hoops-p05b), not led
          const variantMult = variant === 'lobPass' ? lobPassSpeedMps() / PASS_SPEED.lob : variant === 'bouncePass' ? bouncePassSpeedMps() / PASS_SPEED.bounce : 1;
          const toTarget = type === 'lob'
            ? locked.pos.add(new Vector3(0, 1.2, 0))
            : leadPoint(ball.getAbsolutePosition(), locked.pos, mateVel[locked.id === 'mate0' ? 0 : 1], PASS_SPEED[type] * (slingPass ? SLING.ballMult : variantMult)).add(new Vector3(0, 1.2, 0));
          passFlight.start(
            ball.getAbsolutePosition(),
            toTarget,
            type,
            slingPass ? SLING.ballMult : variantMult,
            variant !== 'auto' ? { variant, apexM: variant === 'lobPass' ? lobPassApexM() : undefined } : undefined,
          );
          if (slingPass) { kin.slings++; ctx.juice.callout('SLING-PASS', '#fbbf24', 420); SoundKit.play('whoosh', { pitch: 1.4, volume: 0.45 }); console.info(`[3V3-KIN] sling-pass at ${Math.hypot(me.drib.vel.x, me.drib.vel.z).toFixed(1)} m/s`); }
          lastPasserWasMe = true; passBody(me.tree, type);   // lane/motion-bar: I throw it
          perfT.passes++;   // lane/perf-grade: a pass I threw
          latStart('pass', 'pass');   // CO-3: the ball is in flight this frame
          { const tick = passThrowClick(type); if (tick) SoundKit.play(tick.name, tick.opts); }   // hoops-items: no menu click on the throw (hoops.passThrowQuietOn); the catch is heard
          if (type === 'lob' && variant === 'auto') { bannerFlash(ctx, 'LOB!', 500); mic?.expect({ moment: 'game.alleyoop' }); mic?.crowd('crowd.hype', 1); }   // THE MIC: the oop call decoded before the catch; the stands see it coming
          else if (variant !== 'auto') { bannerFlash(ctx, variantCall(variant), 500); console.info(`[3V3-PASS] ${variant} (${passPress})`); }   // hoops-calls: the chosen pass says what it is
          EffectsKit.burst(ctx.scene, me.char.root.position.add(new Vector3(0, 1.2, 0)), 'sparks');
        } else {
          // NO LANE (2026-09-15). `lockTarget` refuses a pass into a covered lane, and it refused it in silence — 3 of
          // 11 PASS presses in the rc19 capture did nothing at all, which is indistinguishable from a dropped input.
          // The lane is the rule, so the lane is what it says; Refusal throttles it, so a held button is one line.
          refuse(ctx, 'NO LANE — LEAN THE STICK AT A MATE');
        }
      }
      // PASS pressed with the ball but mid-shot, mid-dunk, or with one already in the air: the same silence, same fix.
      else if (iAmCarrier && meIntent.pass && !meIntent.passFake && (shooting || dunking || passFlight.active)) {
        refuse(ctx, passFlight.active ? 'ONE PASS AT A TIME' : dunking ? 'IN THE DUNK' : 'IN THE SHOT');
      }
      if (passFlight.active) {
        // a chest pass through a defender's reach is THEIRS, not a dice roll:
        // they were standing in the lane when you threw it. PLANAR distance —
        // the ball flies at chest height (~1.2m) and a 3D check would measure
        // the defender's feet as forever 1.2m away (the same Y-trap that
        // silenced the AI poke in the shared brain).
        // hoops-calls: a CHOSEN lob or bounce is taken by its own rule (hoops/passVariants variantPicker: the lob over the hands and lost
        // at the catch, the bounce under them); today's auto passes keep theirs (the chest pass's 0.8 m; the auto bounce and the oop never)
        const variantNow = passFlight.variant;
        if (passType === 'chest' || variantNow !== 'auto') {
          let picker: Body | undefined;
          if (variantNow !== 'auto') {
            passFoes.length = foes.length;
            for (let i = 0; i < foes.length; i++) { const p = foes[i].char.root.position; passFoes[i] = { x: p.x, z: p.z, live: foes[i].stunSec === 0 && !foes[i].floored }; }
            picker = foes[variantPicker(variantNow, passFlight.progress01, ball.position, passFoes)];
          } else picker = foes.find((f) => f.stunSec === 0
            && Math.hypot(f.char.root.position.x - ball.position.x, f.char.root.position.z - ball.position.z) / evoC.passPickK(String(carrierId)) < (slingPass ? SLING.pickM : 0.8));   // lane/hoops-powers: HIVE LINK's pass (÷ its pick factor: a smaller window)   // HOOPS KINETIC 3v3: a SLING is a faster ball — a smaller hand can get on it
          if (picker) {
            passFlight.active = false; slingPass = false;
            parkCarries();
            carries.get(picker)?.reset();
            gatherBallToHand(ball, picker.char.skeleton, carries.get(picker)?.handBone ?? hoopsHand(picker.char));   // the pick reads (HOOPS MOTION phase 3: into his right hand, gathered)
            SoundKit.play('impact', { pitch: 1.3, volume: 0.4 });
            SoundKit.play('crowdGroan', { volume: 0.35 });
            putHud(ctx, { banner: 'PICKED OFF! — you threw into coverage' }); evoStole(evoId(picker), String(carrierId));   // lane/hoops-powers
            if (variantNow === 'lobPass') ctx.juice.callout('THEY READ THE LOB', '#f87171', 600);   // hoops-calls: a lob is lost at the catch
            mic?.say({ moment: 'game.stolen', crowd: { moment: 'crowd.groan', n: 1 } }); micTalk(picker, 'player.trash.stop'); micSlump();   // THE MIC
            swing(heroSwing({ play: 'steal', by: 'foe', on: 'me' })); putHud(ctx, { momentum });   // my pass taken: a turnover (it reported nothing)
            bannerClearLater(ctx, 1100);
            void opponentPossession(ctx);
          }
        }
        if (passFlight.active && (passType !== 'lob' || passFlight.variant === 'lobPass')) passFlight.homeTo(passCatchPoint((passTargetId === 'me' ? me : mates[passTargetId === 'mate0' ? 0 : 1]).char.root.position));   // hoops-p05b: the pass lands on the receiver (knob hoops.passHomeOn)
        if (!passFlight.active) { /* picked */ }
        else if (passFlight.step(dt, ball.position)) {
          if (passFlight.variant === 'lobPass') passType = 'chest';   // hoops-calls: a chosen lob is CAUGHT like any pass (it is not the oop's finish)
          if (passType === 'lob' && passTargetId === 'me') {
            // H2e: MY alley-oop — caught above the head on the cut, straight into the dunk (no catch beat, no dribble)
            passFlight.active = false; giveBallTo('me');
            startDunk(ctx, 'dunk', nearestLiveFoe()?.char.root.position ?? null, ALLEY_OOP);
            console.info('[3V3-OFF] alley-oop — the catch is the dunk');
            return;
          }
          if (passType === 'lob') {
            // caught above the rim: the cutter finishes it, no dribble in between — the catch beat is skipped on
            // purpose, the alley-oop's own flight (mates[idx].tree) goes straight into the finish
            const idx = passTargetId === 'mate0' ? 0 : 1;
            giveBallTo(passTargetId);
            void teammateShoots(ctx, mates[idx], idx, 'alleyoop');
            return;
          }
          evoC.passDone(0); evoAssist = String(carrierId);   // lane/hoops-powers: MOVE THE BALL, the assist's man
          giveBallTo(passTargetId);
          // HOOPS-10PHASE-2 phase 6: the catch — hands out to meet it, in to secure it. Plays on whichever body just
          // received it (me or a mate), on top of their own stance, the same way bball_contact_react layers onto one.
          (passTargetId === 'me' ? me : mates[passTargetId === 'mate0' ? 0 : 1]).tree.beat('bball_catch', { fadeSec: 0.05 });
          if (slingPass) { slingPass = false; mateBurst[passTargetId === 'mate0' ? 0 : 1] = SLING.burstSec; bannerFlash(ctx, 'SLING — BURST!', 500); console.info('[3V3-KIN] sling burst on the catch'); }
          if (passType === 'bounce') {
            putHud(ctx, { banner: 'BOUNCE PASS!' });
            bannerClearLater(ctx, 600);
          }
        }
      }

      // shoot (only while I'm the carrier) — a hot drive DUNKS instead
      // HOOPS-MOVE-KIT-A: the ball must be OURS (not released — the live dribble keeps it un-parented, so `ball.parent` is no
      // test): a trigger still held past the meter's end restarted a shot with the ball in the air (a second gather on top of
      // the arc, measured)
      if (stickShot && !stickShot.started) {   // POST HOOK: the shimmy beat before the hook; a tap let go before the shot is nothing
          if (stickShot.shimmy && !stickShot.shimmied) { stickShot.shimmied = true; me.tree.beat('bball_shimmy_quick', { fadeSec: 0.05, speedRatio: 1 }); SoundKit.play('whoosh', { pitch: 1.1, volume: 0.3 });   /* H2b (plan §4.23) */ { const nfB = nearestLiveFoe(); if (nfB && distXZ(me.char.root.position, nfB.char.root.position) < 2.0 && roll() < 0.45) { nfB.stunSec = 0.4; nfB.tree.beat('bball_contact_react', { fadeSec: 0.06 }); bannerFlash(ctx, 'SHIMMY — BIT!', 600); mic?.say({ moment: 'game.bite', crowd: { moment: 'crowd.ooh', n: 1 } }); } } }   // THE MIC: the bite
          shimmyLeft = Math.max(0, shimmyLeft - dt);
          if (Math.hypot(postStick.x, postStick.y) < 0.35 && shimmyLeft <= 0) stickShot = null;
        }
        // a squeeze made while the body is committed WAITS instead of vanishing
        shotBuffer.tick(!!(shooting || dunking || finish || spin), performance.now());   // hoops-p01: the lock the buffered squeeze waits out
        shotBuffer.hold(iAmCarrier && meIntent.actionHeld > 0.02, !!(shooting || dunking || finish || spin), performance.now());   // hoops-gather: a press made DURING the lock (the one that started it is not buffered through its own pump)
        if (spin && spinCutNow(spin.t, spin.plan.sec, shotBuffer.pending, spinClip.startsWith('bball_pivot'))) cutSpin();   // improve-hoops-2 4d (knob hoops.spinShotCutsHalf, off): from its half, the shot cuts the spin
        if (!whistle.dead)   // lane/rig-bar-whistle: a second tap after the whistle does not cut a shot in the air for a hop that may not start
        { // H2e (owner 2026-10-16): THE HOP STEP ON A DOUBLE TAP (see 1v1)
          const held = meIntent.actionHeld > 0.02, edge = held && !squeezeHeldWas; squeezeHeldWas = held;
          if (edge && iAmCarrier && !dunking && !posting && hopOnDoubleTap(tapRead())) {
            if (finish) { meFootClamper.reset(); finish = null; me.char.root.position.y = 0; }
            gather = null; shooting = false; tapRelease = null;   // the held release is the hop's now: the second press is its meter
            if (startFootwork(ctx, wish.x, -wish.z, nearestLiveFoe()?.char.root.position ?? null, { hopVel: squeezeVel.clone() })) { squeezeAt = -1; hopRelease = 'armed'; console.info('[3V3-MOVE] hop step on the double tap'); }
          }
        }
        if (whistle.dead) shotBuffer.clear();   // lane/rig-bar-whistle: no shot and no dunk starts, and no press waits for the next possession
        else
        if (iAmCarrier && !shooting && !dunking && !finish && !spin && !arc.active && !(ball.metadata as { felReleased?: boolean } | undefined)?.felReleased && (meIntent.actionHeld > 0.02 || shotBuffer.consume() || (posting && stickShot !== null && !stickShot.started && shimmyLeft <= 0)) && !dunkGather) {   // POST HOOK (2K20)
        const nearestFoePos = foes.reduce<Vector3 | null>((best, f) =>
          !best || Vector3.Distance(f.char.root.position, me.char.root.position) < Vector3.Distance(best, me.char.root.position)
            ? f.char.root.position : best, null);
        if (!stickShot || meIntent.actionHeld > 0.02) latStart('shoot', 'shoot');   // CO-3 (the post hook off the stick is no Square press)
        squeezeAt = performance.now() / 1000; squeezeVel.copyFrom(me.drib.vel); tapRelease = null; hopRelease = null;   // H2e: the double tap reads this press
        // A+ P0: the gate measures a 3-D distance and the rim sits 3.05 m up — against RIM itself a floor-bound body can
        // NEVER be inside DUNK_RANGE (2.8 m), so the drive dunk had never fired in play (same bug 1v1 fixed in ade7c3f).
        // The range is a floor distance; judge it against the rim's floor point.
        // HOOPS-MOVE-KIT-B M4/M5: with my back to the basket the squeeze is the POST's own shot — the stick pulled off the
        // rim asks for the FADEAWAY, anything else is the JUMP HOOK. (A sealed body is never fast enough to dunk.)
        const toRimNow = RIM_FLOOR.subtract(me.char.root.position); toRimNow.y = 0; toRimNow.normalize();
        const post: PostShot = posting ? (stickShot ? 'hook' : stickBack01(wish.x, wish.z, toRimNow) >= POST_FADE_STICK_MIN ? 'fade' : 'hook') : 'none';   // POST HOOK
        // `sprintOk ? turbo.t01 : 0` — the dunk is the SPRINT finish and the layup is the one off the gas. Handed the
        // raw tank, this gate read "has fuel" rather than "is attacking", and every drive that reached the rim became
        // a dunk while the layup went unreachable. Same fix, same reasoning, as the 1v1 call site.
        const kind = posting ? 'none' : checkDriveDunk(me.char.root.position, me.drib.vel, RIM_FLOOR, sprintOk ? turbo.t01 : 0, nearestFoePos);
        if (kind !== 'none') {   // hoops-gather (owner 2026-11-17): gather, then go up — the press is the gather (the pick-up), the take-off when the ball is in the hands
          if (dunkGatherOn() && carries.get(me)?.pickUp() === 'reading') { dunkGather = { kind, t: 0, at: performance.now() }; console.info('[3V3-MOVE] dunk gather: the last dribble into the hands'); }
          else startDunk(ctx, kind, nearestFoePos);
        // the FOOTWORK reads a frozen body too: a defender who has just BITTEN a pump is the man you step through
        } else if (startFootwork(ctx, wish.x, -wish.z, nearestFoeAny() ?? nearestFoePos)) {   // …and the post's own footwork (2026-09-18)
          // M8 / M13 / M14: the footwork owns this squeeze
        } else {
          shooting = true;
          if (plantWeightOn() && phase6AudioAllowed('threevthree')) {
            const g = SoundKit.phase6Graph();
            if (g) p6PlantSynth.play(g.ctx, g.sfx, { surface: resolveCourtSurface(ctx.location), grade: 'good', speed01: 0.65, kind: 'takeoff', actorId: '3v3-me' });
          }
          banked = null;   // M12: each release calls its own glass
          // HOOPS MOTION phase 4b (U14): the dribble parked now (the carries loop would park it next frame, into whichever hand it was in) and
          // the ball gathered into the RIGHT hand
          { const c = carries.get(me); if (c) c.pickUp(hoopsHand(me.char)); else gatherToShootingHand(); }   // hoops-gather G1: the carry's pick-up (reads the bounce behind hoops.pickupReadOn; off = the update(0, 0, false) + gather it replaced)
          let contest = contestLevel(me.char.root.position, nearestFoePos);
          shotContest = contest;
          currentShot = classifyShot(me.char.root.position, me.drib.vel, RIM, contest, posting ? post : faceUpRead(nearestFoePos));
          if (stepbackWindow > 0) currentShot = { style: 'jumper', label: 'STEP-BACK', pctMod: 0.92, drift: 'none' };   // the step-back dribble's squeeze (the 1v1's)
          let pickHand: ShotSide | undefined;   // lane/game-shots: THE PICK (the 1v1's; hoops.shotSelect3v3 0 = classifyShot's pick exactly)
          if (!posting && !stickShot && shotSelectOn('3v3')) {
            const toRimG = RIM_FLOOR.subtract(me.char.root.position); toRimG.y = 0; toRimG.normalize();
            const gk = currentShot.style === 'jumper' ? planGather(me.drib.vel, me.char.root.position, RIM_FLOOR, contest, Math.max(stickBack01(wish.x, wish.z, toRimG), stepbackWindow > 0 ? 1 : 0)).kind : null;
            const ch = selectShot(shotSituation3(nearestFoePos, contest, wish.x, -wish.z), currentShot, gk === 'stepback' || gk === 'pullup' || gk === 'set' ? gk : null);
            if (ch.pick !== 'today') { currentShot = ch.shot; pickHand = ch.hand; console.info(`[3V3-SHOT] pick ${ch.pick} ${ch.shot.label}${ch.hand ? ' ' + ch.hand : ''} (${ch.why})`); }
          }
          if (nearestFoePos && isJumpShot(currentShot.style)) { contest *= contestSideK(frontCosOf(me.char.root.position, RIM_FLOOR, nearestFoePos), '3v3'); shotContest = contest; }   // lane/game-shots: a jump shot reads where he stands (hoops.shotOdds3v3 0 = 1)
          console.info(`[3V3-SHOT] gather ${currentShot.style} rim ${distXZ(me.char.root.position, RIM_FLOOR).toFixed(2)} speed ${Math.hypot(me.drib.vel.x, me.drib.vel.z).toFixed(1)} contest ${contest.toFixed(2)}`);
          // HOOPS-MOVE-KIT-A: a layup / floater is a FINISH (M3); a jumper GATHERS first (M1) — a set body rises at once.
          // HOOPS-MOVE-KIT-B: the hook (M5) and the fadeaway (M4) are finishes too — their own clip, their own hop.
          // THE DANGLING ELSE (2026-09-18, the 1v1's): the else bound to the stick check, so every finish also started the rise
          if (isFinishStyle(currentShot.style)) startFinish(ctx, currentShot.style, stickShot?.shimmy ? contest * 0.55 : contest, nearestFoePos, stickShot?.side ?? pickHand);
          else startRise(ctx, contest, wish.x, -wish.z);
          if (stickShot) { stickShot.started = true; console.info(`[3V3-STICK] post hook ${stickShot.side}${stickShot.shimmy ? ' (shimmy)' : ''}`); }
          aiContestLoad();   // D1/D3: the nearest defender puts a hand up on the load, or times a block jump to the green
        }
      }
      if (iAmCarrier && shooting) {
        if (aiReadPending) aiContestLoad(false);   // HOOPS-DEPTH S5: the closeout that arrives during the shot gets its read
        const t = shotMeter.update(dt);
        putHud(ctx, { shotMeterT: t, shotMeterGreen: hudGreen });
        meter3d?.set(t, me.char.root.position.add(new Vector3(0, 1.72, 0)));
        // HOOPS-MOVE-KIT-B M8: let go this early and it is a PUMP FAKE, not a 0.35-pct brick — and he can bite it
        // THE POST PUMP (2026-09-18, the 1v1's): a quick release out of the seal cancels the hook / fade into the pump
        const postPump = !!finish && (finish.plan.style === 'hook' || finish.plan.style === 'fadeaway') && finish.t < PUMP_MAX_SEC;
        const pumpNow = isPumpFake(t * shotMeter.durationSec) && (!finish || postPump);
        const doPump = (): void => { if (finish) { meFootClamper.reset(); finish = null; me.char.root.position.y = 0; me.tree.release(); } pumpFake(ctx, nearestLiveFoe()); };
        // the double-tapped hop (decisions 17-19, see 1v1): its second press up during the hop — the finish releases itself, untimed
        if (meIntent.action && hopRelease === 'armed') { hopRelease = hopReleaseOnButtonUp(hopRelease, gather?.plan.kind === 'hop'); if (hopRelease === 'auto') console.info('[3V3-MOVE] hop tapped: the finish releases itself'); }
        if (hopRelease === 'auto') { if (hopAutoReleaseNow(hopRelease, t, shotMeter.greenCenter01)) { hopRelease = null; shotMeter.release(); meter3d?.end(HOP_AUTO_QUALITY); stickShot = null; void resolveMyShot(ctx, HOP_AUTO_QUALITY); console.info(`[3V3-MOVE] hop finish released itself at t ${t.toFixed(2)} (untimed)`); } }
        // H2e: a double tap's FIRST release is held while a second press could still make the hop (core/FinishFootwork), then sent as taken
        else if (meIntent.action && !tapRelease && !posting && tapReleaseHeld(tapRead())) { tapRelease = pumpNow ? 'pump' : meterRelease(); console.info('[3V3-MOVE] tap release held for the double tap'); }
        else if (tapRelease) { if (!tapReleaseHeld(tapRead())) { const r = tapRelease; tapRelease = null; if (r === 'pump') doPump(); else { stickShot = null; void resolveMyShot(ctx, r); } } }
        else if (meIntent.action && pumpNow) doPump();
        else if (meIntent.action || t >= 1 || (stickShot?.started && Math.hypot(postStick.x, postStick.y) < 0.35)) {   // POST HOOK: the stick let go = the release
          stickShot = null;
          const quality = meterRelease();
          void resolveMyShot(ctx, quality);
        }
      }
      pumpWindow = Math.max(0, pumpWindow - dt);
      if (deadDribble && carrierId !== 'me') endDeadDribble();
      if (dunkGather) {   // hoops-gather: the gather is in (or it waited its longest): plant and go up
        dunkGather.t += dt;
        if (carrierId !== 'me') dunkGather = null;
        else if (dunkGatherDone(!!carries.get(me)?.pickingUp, dunkGather.t)) { const g = dunkGather; dunkGather = null; carries.get(me)?.settlePickUp(); console.info(`[3V3-MOVE] dunk gather in: up ${Math.round(g.t * 1000)} ms after the press`); startDunk(ctx, g.kind, nearestLiveFoe()?.char.root.position ?? null); }
      }
      if (squeeze && ((squeeze.left -= dt) <= 0 || carrierId !== 'me')) squeeze = null;

      // steal (defenders occasionally poke the carrier) — 1.6m, not 1.2:
      // body collision holds two players ~1.1m apart, so a 1.2m application
      // range flickered across the standoff (same trap as 1v1, measured there)
      const carrier = carrierBody();
      if (carrier && carrierId !== 'foeTeam' && !shooting && !mateShooting) {
        for (const f of foes) {
          // HOOPS-MOVE-KIT-B: a SEALED post man cannot be poked from behind (the body is between him and the ball) — front
          // him and the poke is live again
          const sealed = carrier === me && posting && facingCos(me.char.root.rotation.y, me.char.root.position, f.char.root.position) < 0.2;
          // THE AI REACH IS A READ WITH A COST (2026-09-17). It was a guaranteed strip: the brain rolls `steal` about once a
          // second inside 1.1 m, and every roll inside 1.6 m took the ball — ten STOLEN! in six of my drives (measured), no
          // exposure read, no cooldown, no foul risk, while my own reach on their drive has all three. Now theirs is mine
          // mirrored: a reach every AI_REACH_COOLDOWN_SEC at most, it takes the ball on a roll (more on the bump, when the
          // ball is out of the hand), a miss stuns the reacher, and a reach through a moving body is the reach-in foul.
          // lane/hoops-def-tell (#273 T-A): the reach SHOWS for AI_REACH_TELL_SEC (the beat) and resolves through core/ReachTell — the
          // handler beats it by moving the ball; the gate, the odds, the stun and the foul are as before, only later (the tell's knob
          // off: on the frame it starts, exactly as before)
          const reachDist = distXZ(f.char.root.position, carrier.char.root.position);
          const reachFrame = {
            eligible: f.stunSec === 0 && !finish && !gather && !dunking && !sealed && !board, inRange: reachDist < 1.6,
            moveMark: carrier === me ? lastStickMoveAt : -Infinity, onHim: reachDist <= BODY_STANDOFF + 0.25,
            carrierSpeed: carrier === me ? me.drib.vel.length() : carrier.vel.length(), foulSpeed: REACH_FOUL_SPEED, roll,
            // hoops-p02: the strip is his hand on the ball (hoops/steals aiStripLands) — reach, the carrier's shield, the ball off the palm
            handOnBall: stealDiceOn() ? undefined : aiStripLands(f.char.root.position, carrier.char.root.position, ballWorld(), carrier === me && bumpAge <= BUMP_STRIP_WINDOW_SEC).lands,
          };
          const tell = (f.reach ??= new AiReachTell());
          if (tell.showing && tell.target !== carrier) tell.reset();   // the ball was passed during the tell: that reach is at nobody
          let out: ReachOutcome | null;
          if (tell.showing) { out = tell.step(dt, reachFrame); if (!out) continue; }
          else if (f.stunSec === 0 && f.reachCooldown === 0 && f.slot.intent.steal && ((h2h() && f === sbsBody) || roll() < aiReachGate() * evoC.pokeK(evoId(f))) && !finish && !gather && !dunking && !sealed && !board && reachDist < 1.6) {   // `!board`: no reach at a ball still live off the iron / out of the net
            f.reachCooldown = AI_REACH_COOLDOWN_SEC;
            f.tree.beat('bball_steal_reach', { fadeSec: 0.14 });
            out = tell.start(carrier === me && bumpAge <= BUMP_STRIP_WINDOW_SEC, reachFrame, carrier);
            if (!out) { console.info(`[3V3-DEF] ai reach tell at ${reachDist.toFixed(2)} m (${aiReachTellSec().toFixed(2)} s)`); break; }
          } else continue;
          { const sr = aiStripLands(f.char.root.position, carrier.char.root.position, ballWorld(), carrier === me && bumpAge <= BUMP_STRIP_WINDOW_SEC);
            console.info(`[3V3-DEF] ai reach resolve ${out} on ${carrier === me ? 'me' : 'my mate'} (strip read ${stealDiceOn() ? 'off — the roll' : sr.lands ? 'ON THE BALL' : 'no'} reach ${sr.reach.toFixed(2)} clear ${sr.clear.toFixed(2)} ball y ${sr.ballY.toFixed(2)})`); }
          if (out === 'strip') { stripBall(ctx, f, 'STOLEN!'); break; }   // D2: the ball goes LOOSE from the hand
          f.stunSec = aiReachStunSec();
          if (out === 'foul' && !whistle.scored) {
            const call = judge('reach_in', { offense: 'me', fouled: 'me' });
            if (call.whistle) SoundKit.play('whistle');
            mic?.say({ moment: 'game.foul' });   // THE MIC: the whistle
            putHud(ctx, { banner: `${call.banner} — ${call.ball === 'me' ? 'YOUR BALL' : 'THEIR BALL'}` });
            bannerClearLater(ctx, 900);
            console.info(`[3V3-REF] ${call.id} (their reach on ${carrier === me ? 'me' : 'my mate'}) → ${call.ball}`);
            handOver(700, 'foe', () => (call.ball === 'me' ? resetPossession(true) : void opponentPossession(ctx)));
          } else console.info('[3V3-DEF] their reach misses');
          break;
        }
      }

      tickCues(ctx, iAmCarrier, meIntent, drib.speed01);   // IMPROVE (2026-10-06) #5 #6 #7: the ring, the pass preview and the hint, once the frame's play is decided
      ctx.camDirector.look(lookX, lookY, dt);
      ctx.camDirector.update(me.char.root.position, me.drib.vel, RIM);
    },

    dispose() {
      steadyOff?.(); steadyOff = null;
      setModeSlideSteps(false);
      if (keyBus) keyBus.keyRStick = false;
      perfDrop?.(); perfDrop = null;   // lane/perf-grade
      // IMPROVE (2026-10-06) #17: dispose ENDS the mode — `ended`, the possession token bumped (every later() checks both), the clock's
      // queue emptied and the drive / flights / swing grounded — so nothing queued or in the air reaches a disposed body
      ended = true; possessionToken++; timers.length = 0; bannerUntil = 0; foeDriveTick = null; meFlightTick = null; foeFlightTick = null; mateFlightTick = null; mateDunkFlight = null;
      foePass.active = false; foePassTo = null; foePassFrom = null;
      net?.dispose(); net = null;
      sbs?.dispose(); sbs = null; sbsBody = null;   // lane/hoops-online: the bus back to one player
      carries.forEach((c) => c.dispose()); carries.clear(); carryList = [];
      meReach?.dispose(); meReach = null; foeReaches.forEach((h) => h.dispose()); foeReaches.clear();
      aware.dispose();   // lane/h3-aware
      contactPoses?.dispose(); contactPoses = null;   // lane/hoops-round2 HOP-04
      for (const h of polishes) h.dispose(); polishes = [];   // lane/anim-polish
      for (const b of [me, ...mates, ...foes]) { b?.posture?.dispose(); if (b) b.posture = null; b?.plant?.dispose(); b?.layers?.dispose(); if (b) b.layers = null; }   // (+ HOOPS MOTION phase 3c: the motion layers)   // BIOMECH-HOOPS-WAVE1 · HOOPS MOTION phase 3b: the foot pins
      threeVenue?.dispose(); threeVenue = null;  // M74
      me?.char.dispose(); mates.forEach((m) => m.char.dispose()); foes.forEach((f) => f.char.dispose());
      shotTrail?.dispose(); shotTrail = null;
      ring?.dispose(); ring = null;
      ball?.dispose(); SoundKit.stopAmbient();
      hoopsFx?.dispose(); hoopsFx = null;
      handleFx?.dispose(); handleFx = null;   // hoops-defense-fx
      hoopJuice?.dispose(); hoopJuice = null;        // A+ P0: restores any hoop material the punch swapped
      movingNet?.dispose(); movingNet = null;   // lane/hoops-anim
      rimNetFeel?.dispose(); rimNetFeel = null;
      meFootClamper.dispose();
      ballReleaseBlender.dispose();
      handSmooths.forEach((h) => h.dispose()); handSmooths.clear();
      contactReacts.forEach((h) => h.dispose()); contactReacts.clear();
      popGuard?.dispose(); popGuard = null;   // lane/hoops-anim
      farBeach?.dispose(); farBeach = null;
      meter3d?.dispose(); meter3d = null;
      ftLine?.dispose(); ftLine = null;   // hoops-shot-content
      mic?.dispose(); mic = null; micParked?.dispose(); micParked = null; micTierOff?.(); micTierOff = null;   // THE MIC stops with the mode
      ambient?.dispose(); ambient = null;                                        // IMPROVE (2026-10-06) #17: the gulls (the extra trail no longer exists, #8)
      mark?.dispose(); mark = null; markMat?.dispose(); markMat = null;          // #5 #6: the ring on the floor
    },
  };

  async function teammateShoots(ctx: ModeContext, body: Body, _i: number, finish: 'shot' | 'alleyoop' | 'putback' = 'shot'): Promise<void> {   // H2 leftovers: 'putback'
    if (whistle.dead) return;   // lane/rig-bar-whistle
    if (shooting || mateShooting) return;
    mateShooting = true;   // HOOPS MOTION phase 3b: his shot, not mine — my `shooting` is the hero's tree and slew
    const dist = Vector3.Distance(body.char.root.position, RIM);
    const points = finish !== 'shot' ? 2 : isThree(body.char.root.position, RIM) ? 3 : 2;
    // THE ONE SHOOTER ON THE FLOOR WHO WAS STILL ROLLING DICE.
    //
    // My teammate's shot was `Math.random() < 0.55` regardless of where he stood or who was on him — a
    // wide-open layup and a contested three were the same coin. `dist` was already being computed on the
    // line above and thrown away. The hero reads his own timing and the opponents read `defenseFactor`;
    // this is the last body using a constant, so it now goes through the same `rivalShotPct` the rival
    // uses, against the nearest defender to HIM rather than to me.
    // hoops-p02: ONE CONTEST MODEL (hoops/contest) — the most any live rival puts on him: distance, a hand, a jump, a closeout;
    // the old proximity read behind hoops.oneContestOn. PASS-1: both reads now live in hoops/shotReport ('threeMateShot'), moved verbatim
    const rep = shotReport({ site: 'threeMateShot', nearestDist: Math.min(...foes.map((f) => distXZ(f.char.root.position, body.char.root.position))),   // Infinity when nobody is on him
      bodies: foes.filter((f) => f.stunSec === 0 && !f.floored).map((f) => contestBody(f, body.char.root.position)) });
    const mateContestOld = rep.oldContest;
    const mateContest = rep.contest;
    console.info(`[3V3-CONTEST] mate shot contest ${mateContest.toFixed(2)} (old ${mateContestOld.toFixed(2)})`);
    // ...and at the rim it is a LAYUP, not a jumper. Calling everything a jumper made a teammate standing
    // under the basket shoot 0.52 when the same shot from the rival shoots 0.74 — the same class of bug as
    // classifyShot's, which is why LAYUP_RANGE is shared rather than a local number.
    const mateStyle: 'layup' | 'jumper' = dist < LAYUP_RANGE ? 'layup' : 'jumper';
    // a lob caught at the rim is a high-percentage finish — the read was made on the pass, so a contest
    // on the catch matters much less than it does on a jumper
    // (a putback slam at the iron reads the same as the oop's catch: H2 leftovers) — lane/hoops-shot-core: the pct moved verbatim
    // (RimForAll.matePct) and the RING decides it below, once the miss's shape is known; the dice were `Math.random() < pct`
    const mPct = matePct(finish, dist, mateContest, mateStyle);
    const slam = finish === 'alleyoop' ? ALLEY_OOP : finish === 'putback' ? PUTBACK_DUNK : null;
    const fly = !!slam && mateDunkOn() && !mateDunkFlight && distXZ(body.char.root.position, RIM_FLOOR) < MATE_DUNK_FROM_M, flyFrom = body.char.root.position.clone();   // hoops.mateDunk: he takes the ball to the ring in his hand
    const ballFrom = ball.getAbsolutePosition().clone(); let handTo: (sec: number) => void = () => {};
    if (fly) { parkCarries(); if (!ball.parent) gatherBallToHand(ball, body.char.skeleton, carries.get(body)?.handBone ?? hoopsHand(body.char)); handTo = dunkHandPass(ball, body.char.skeleton); } else releaseBall(ball);
    // BIOMECH-HOOPS-WAVE1: the tree owns the beat; a jumper flows into the held follow-through (G5); the ball FLIES (G6)
    // H2 leftovers: HIS oop (and his putback) is a DUNK that leaves the floor — the catch-and-flush clip on the bodies' own jump arc
    // (jumpY over JUMP_SEC, stepped for every body); it was a tomahawk beat played standing on the floor
    if (fly) { body.tree.beat(slam!.clip, { holdEnd: true, fadeSec: 0.05, speedRatio: dunkSpeedRatio(slam!, DRIVE_DUNK.flightMs / 1000) }); console.info(`[3V3-DUNK] mate ${slam!.label} (${slam!.clip}) flies from ${distXZ(flyFrom, RIM_FLOOR).toFixed(1)} m`); }
    else if (slam) { body.tree.beat(slam.clip, { fadeSec: 0.05, speedRatio: dunkSpeedRatio(slam, JUMP_SEC) }); body.jumpAge = 0; console.info(`[3V3-DUNK] mate ${slam.label} (${slam.clip})`); }
    else body.tree.beat('jumpshot', { onSettle: () => body.tree.beat('bball_follow_through', { fadeSec: 0.2 }) });
    body.shotWin = 'release'; body.shotSec = 0;
    // My teammate's miss is readable too, and it is MY team's board to go and get. It used to be three
    // constants, so every teammate miss came off the iron the same way and my team always knew where to
    // stand — the same failure the rival's profile fixed in 1v1. It now reads the contest and the range:
    // a hand in his face or a shot past his limit is short off the front, an open look sprays.
    mateMiss = {
      from: fly ? ballFrom : ball.getAbsolutePosition().clone(), team: 'me',
      quality01: Math.max(0.15, 0.85 - mateContest * 0.5 - Math.max(0, dist - 6) * 0.05),
      short: mateContest * 0.8 + Math.max(0, dist - 7) * 0.12,
      lateral: (Math.random() - 0.5) * 0.9,
    };
    // hoops-p09 ONE RULEBOOK: his jumper or layup is released on MY meter with a teammate's hand (core/SharedShot aiRelease), decided by
    // the same rule as mine; the lob and the putback are dunks and keep their rate. His own table behind hoops.aiSharedShotOn 0
    const mEvo = evoAiShot(body, foes.filter((f) => f.stunSec === 0 && !f.floored), mateStyle, mateContest, 1);   // lane/hoops-powers: his evolution, their guard
    const mRel = finish === 'shot' && aiSharedShotOn() ? aiRelease({ who: 'mate', style: mateStyle, contest: mEvo.contest, mistake: mEvo.mistake, distM: distXZ(body.char.root.position, RIM_FLOOR) }, Math.random) : null;
    if (mRel) { const ms = missShapeFor(mRel.quality, mateContest); mateMiss.quality01 = ms.quality01; mateMiss.short = ms.short; console.info(`[3V3-RIM] mate release ${mateStyle} ${mRel.quality} ${(mRel.offsetSec * 1000).toFixed(0)} ms off, green ±${(mRel.halfSec * 1000).toFixed(0)} ms`); }
    const mv = mRel && skillShotOn() ? rimFromRelease(RIM, flatFrom(mateMiss.from), mRel.verdict.made, mRel.verdict.closeness, mateMiss.quality01, { short: mateMiss.short, lateral: mateMiss.lateral })
      : mRel ? rimVerdictFor(mateMiss.from, mRel.ratePct, mateMiss.quality01, mateMiss.short, mateMiss.lateral)   // dice-off: hoops.skillShotOn 0
      : rimVerdictFor(mateMiss.from, mPct, mateMiss.quality01, mateMiss.short, mateMiss.lateral); const made = mv.made;   // the lob and the putback are DUNKS (their rate, as before); a jumper reaches here only with hoops.aiSharedShotOn 0
    activeMatePlayKind = mv.play.kind; perfT.mateFga++;   // lane/perf-grade: a teammate's shot (the grade's "not taking every shot")
    const settle = (): void => {
      if (made) {
        whistle.basket(); myScore += evoC.points(points, finish !== 'shot'); evoScored(evoId(body), finish !== 'shot' ? 'dunk' : points === 3 ? 'three' : 'make');   // lane/hoops-powers
        if (lastPasserWasMe) { assists++; putHud(ctx, { ast: assists }); if (synergy.add('assist')) igniteOverdrive(ctx); }
        SoundKit.play('score'); EffectsKit.burst(ctx.scene, RIM, 'net');
        putHud(ctx, { score: myScore, banner: finish === 'alleyoop' ? 'ALLEY-OOP!' : finish === 'putback' ? 'PUTBACK SLAM!' : 'ASSISTED BUCKET' });
        // THE MIC: the oop, or my pass into his bucket — called at the release, where the make is decided and the banner says so
        micOurs(finish === 'alleyoop' ? { moment: 'game.alleyoop', priority: 2, crowd: { moment: 'crowd.erupt', n: 2 } }
          : finish === 'putback' ? { moment: 'game.dunk', priority: 2, crowd: { moment: 'crowd.erupt', n: 2 } }
          : lastPasserWasMe ? { moment: 'game.assist', crowd: { moment: 'crowd.cheer', n: 1 } } : null);
        if (finish === 'shot' && !lastPasserWasMe) mic?.crowd('crowd.cheer', 1);
        swing(heroSwing({ play: 'make', by: 'mate', myPass: lastPasserWasMe })); putHud(ctx, { momentum });   // my assist is my bucket (his own is not mine)
      } else {
        SoundKit.play('miss');
        putHud(ctx, { banner: `MISS${rimPlaySuffix(mv.play)}` });   // Phase 9: the iron the pass's shot found
        mic?.crowd('crowd.groan', 1);   // THE MIC: the stands feel his miss; the booth keeps its calls for mine
      }
      lastPasserWasMe = false;
      bannerClearLater(ctx, 800);
      if (myScore >= TARGET_SCORE) { ended = true; SoundKit.play('whistle'); micEnd('WIN'); ctx.end('WIN', myScore, endStats()); return; }
      // A MISS IS A REBOUND, NOT A HANDOVER. This used to schedule `opponentPossession` on a miss too, 900 ms
      // after the release — while the arc's own miss branch was setting a LIVE board for the same shot. Two
      // owners for one outcome: six bodies would go and contest the rebound and then the ball was taken off
      // whoever won it and given to the other team anyway. The board decides a miss; only a MAKE is a
      // possession change, and the FORMAT decides that.
      if (!made) return;
      const next = possessionAfterScore(FORMAT, 'me');
      later(fly ? 1000 : 200, () => (next === 'me' ? resetPossession(true) : void opponentPossession(ctx)));
    };
    if (fly) { flyMate(ctx, body, flyFrom, handTo, made, mv, settle); return; }
    ballReleaseBlender.begin(finish !== 'shot' ? 'layup' : 'jumper', ball.getAbsolutePosition(), 0.6, 0.55, 0.25); ballReleaseBlender.follow(ctx.scene, ball, [body.char]);
    mateArc.start(ball.getAbsolutePosition(), RIM, made, finish !== 'shot' ? 'layup' : 'jumper', 0, null, mv.play);   // RIM PLAY
    if (finish !== 'shot') { ctx.juice.shake(0.12, 120); ctx.feel?.impact?.(0.5); }
    settle();
  }

  /** hoops.mateDunk: my teammate's oop or putback is a real dunk, flown as the rival's is (driverDunk): the same flight, the same reach, the ball through the ring from his hand. The verdict was the
   *  ring's at the catch, at the chance it always had; the points come with his landing. */
  function flyMate(ctx: ModeContext, body: Body, from: Vector3, handTo: (sec: number) => void, made: boolean, v: RimVerdict, settle: () => void): void {
    const tok = possessionToken, reach = foeReaches.get(body), land = { x: RIM.x, z: RIM.z + DRIVE_DUNK.landAheadZ }, root = body.char.root; let ms = 0, shift = 0, through = false;
    body.jumpAge = Infinity; mateDunkFlight = { body, k: 0, made: null }; SoundKit.play('whoosh', { pitch: 0.85 });
    const end = (): void => { mateFlightTick = null; mateDunkFlight = null; reach?.set(0); };
    mateFlightTick = (realMs: number): void => {
      if (possessionToken !== tok) { root.position.y = 0; end(); return; }
      ms += realMs; handTo(ms / 1000); const k = Math.min(1, ms / DRIVE_DUNK.flightMs);
      if (ball.parent && k <= DRIVE_DUNK.resolveK) shift = stepShift(shift, handShiftTarget(handForward(from, RIM, root.position, slamPlayBall(ball)?.at ?? dunkBallAt(ball, false)), k, DRIVE_DUNK.resolveK));
      const p = driveDunkPos(from, RIM, land, k, DRIVE_DUNK.resolveK, shift); root.position.set(p.x, driveDunkY(k), p.z);
      root.rotation.y = slewYaw(root.rotation.y, flightYaw(from, root.position, RIM), FACE_RIM_RATE, realMs / 1000);
      mateDunkFlight = { body, k, made: through ? made : null }; reach?.fly(k, false, false); reach?.set(rimReachWeight(k, DRIVE_DUNK.resolveK, false));
      if (!through && k >= DRIVE_DUNK.resolveK) {
        through = true; const at = dunkBallAt(ball, false).clone(); releaseBall(ball); ctx.juice.shake(0.12, 120); ctx.feel?.impact?.(0.5);
        if (made) dunkFlush = { releasePos: at, since: 0, kind: 'dunk' };
        else { missClank(ctx); ballSim.launch(at, dunkMissVelocity(v, from, RIM)); board = { age: 0, contestedCalled: false, shooter: 'me' }; mateMiss = null; }
      }
      if (k < 1) return;
      root.position.y = 0; end(); body.tree.beat(SPORT_CLIP.dunkLandCrouch, { fadeSec: 0.08 });
      if (made && whistle.waves('me')) { bannerFlash(ctx, 'NO BASKET', 900); console.info('[3V3-REF] no basket: the whistle came first'); return; }
      settle();
    };
  }

  async function resolveMyShot(ctx: ModeContext, quality: ShotQuality): Promise<void> {
    carries.get(me)?.settlePickUp();   // hoops-gather G1: a pick-up still waiting for the bounce is taken before the ball leaves (no-op with it off)
    shooting = false;
    box.fga++;   // IMPROVE (2026-10-06) #9: every release is an attempt (a blocked one too)
    const pctMod = currentShot?.pctMod ?? 1;
    // D3: the contest at the RELEASE — the nearest live defender's distance, his hand up, his contest jump — bites the make chance
    // the contesting body: the one that ARMED / jumped for this shot if he is still live, else the nearest (the nearest foe at
    // the release was often not the one who jumped — the block chance read `handUp` off the wrong body and came out 0)
    const armed = foeBlocker && foeBlocker.stunSec === 0 && !foeBlocker.floored ? foeBlocker : null;
    const near = armed ?? (foeHandUp && foeHandUp.stunSec === 0 ? foeHandUp : null) ?? nearestLiveFoe();
    const nearDist = near ? distXZ(near.char.root.position, me.char.root.position) : Infinity;
    const nearFacing = near ? facingCos(near.char.root.rotation.y, near.char.root.position, me.char.root.position) : -1;
    const nearUp = !!near && (foeHandUp === near || near.jumpAge <= HAND_UP_SEC || near === armed);
    // hoops-p02: ONE CONTEST MODEL (hoops/contest) — the most any live defender puts on my release; the old read behind hoops.oneContestOn
    // PASS-1: both reads now live in hoops/shotReport ('threeMyJumper'), moved verbatim — the same numbers
    const rep = shotReport({ site: 'threeMyJumper', shooter: me.char.root.position, near: near ? { pos: near.char.root.position, jumpAge: near.jumpAge } : null,
      ground: { dist: nearDist, facingCos: nearFacing, handUp: foeHandUp === near && !!near }, bodies: foes.filter((f) => f.stunSec === 0 && !f.floored).map((f) => ({ ...contestBody(f, me.char.root.position), sideK: isJumpShot(currentShot?.style ?? 'jumper') ? contestSideK(frontCosOf(me.char.root.position, RIM_FLOOR, f.char.root.position), '3v3') : undefined })) });   // lane/game-shots: sideK (1 with hoops.shotOdds3v3 0)
    shotContest = rep.contest;
    const oldContest = rep.oldContest;
    // HOOPS-MOVE-KIT-B M5: the shielding shoulder is between him and the ball — the hand that gets there is worth less
    if (currentShot?.style === 'hook') shotContest = hookShield(shotContest);
    shotContest = ratedFinishContest(shotContest, currentShot?.style ?? 'jumper', rated.tuning);
    // lane/hoops-powers: their guard (MIRROR SKIN on my man, TITAN SHELL in the paint, an AI defender's form) and my FAST TWITCH / TITAN SHELL finish
    if (evoC.on) {
      const live = foes.filter((f) => f.stunSec === 0 && !f.floored);
      const g = evoGuard(live, me.char.root.position);
      if (g.pulledOut) for (const f of live) if (evoC.formOf(evoId(f)) === 'anchor') evoC.countered(evoId(f), POWERS.titanShell.counterName);
      shotContest = Math.min(1, shotContest + g.add);
      if (!isJumpShot(currentShot?.style ?? 'jumper')) {
        const nr = evoNearest(live, me.char.root.position);
        const fk = evoC.finishK('me', distXZ(me.char.root.position, RIM_FLOOR), nr ? { dist: nr.dist, frontCos: nr.frontCos, speed: nr.speed } : null);
        shotContest = Math.max(0, Math.min(1, shotContest * fk.k)); if (fk.walled) evoC.countered('me', POWERS.fastTwitch.counterName);
      }
    }   // hoops-builder: the Finishing rating (1 at 50)
    // M12: CALLED GLASS — R1 held inside the band routes the ball through the square, and a bank from there is a real edge
    if (!banked && me.slot.intent.glass && inBankBand(me.char.root.position, RIM_FLOOR, BOARD_NORMAL)) banked = bankPoint(me.char.root.position, RIM, BOARD_NORMAL);
    if (banked) console.info(`[3V3-MOVE] called glass at ${banked.x.toFixed(2)}, ${banked.y.toFixed(2)}, ${banked.z.toFixed(2)}`);
    // HOOPS-10PHASE-2 phase 3: fatigue reads the same "how gassed" signal the posture layer already does (the turbo tank
    // run down) — not a new stat, just the make chance now listening to it too.
    const meFatigue01 = Math.max(0, 1 - turbo.t01);
    const pct = fatiguePct(contestedPct(SHOT_QUALITY_PCT[quality] * pctMod * mbus.multiplier(), shotContest), meFatigue01) + (banked ? BANK_PCT_BONUS : 0);   // lane/hoops-shot-core: the 1v1's momentum multiplier (0.94–1.10, MomentumBus) on the 3v3 hero too
    const dist = Vector3.Distance(me.char.root.position, RIM);
    arcPoints = isThree(me.char.root.position, RIM) ? 3 : 2;
    arcLabel = currentShot?.label ?? 'SHOT';
    arcQuality = quality;
    // hoops-p09 ONE RULEBOOK: the release decides (core/SharedShot) — inside the green it goes in, outside it misses, the contest at the
    // release and the distance narrow the green; the grade's rate and the ring's draw behind hoops.skillShotOn 0
    const skillV = skillShotOn() ? heroSkillVerdict(quality, shotMeter.offsetSec, { style: currentShot?.style ?? 'jumper', meterHalfSec: shotMeter.greenHalfSec, releaseContest: shotContest, distM: distXZ(me.char.root.position, RIM_FLOOR), gatherSec: shotMeter.gatherSec, fatigue01: meFatigue01, momentum: evoMul(), banked: !!banked, ratingGreen: ratedGreenRelease(currentShot?.style ?? 'jumper', rated.tuning) * evoGreenNow, shotGreen: shotTypeGreen(currentShot, '3v3'), odds: '3v3' }) : null;   // lane/game-shots (1 with hoops.shotOdds3v3 0)
    if (skillV) console.info(`[3V3-RIM] release ${skillV.why}: ${(shotMeter.offsetSec * 1000).toFixed(0)} ms off, green ±${(skillV.halfSec * 1000).toFixed(0)} ms → ${skillV.made ? 'IN' : 'out'}`);
    const myMiss = { q01: quality === 'perfect' ? 0.95 : quality === 'early' || quality === 'late' ? 0.55 : 0.2, short: (quality === 'early' ? 0.8 : quality === 'late' ? -0.8 : quality === 'brick' ? 0.3 : 0) + shotContest * 0.7, lateral: quality === 'brick' ? (Math.random() < 0.5 ? -0.7 : 0.7) : 0 };
    const v3 = skillV ? rimFromRelease(RIM, flatFrom(me.char.root.position), skillV.made, skillV.closeness, myMiss.q01, { short: myMiss.short, lateral: myMiss.lateral })
      : rimVerdictFor(me.char.root.position, Math.min(0.98, pct), myMiss.q01, myMiss.short, myMiss.lateral);   // dice-off: hoops.skillShotOn 0
    arcMade = v3.made;
    // D1: the AI's block at the release (a hand up or a jump inside range) — the ball knocked LOOSE from my hand
    const blockChance = near ? aiBlockChance(currentShot?.style ?? 'jumper', nearDist, nearUp, near.vel.length() < 1.0) : 0;
    // hoops-p02: HIS HAND MEETS MY BALL (hoops/blocks) — my release's own arc against the contesting body's reach on his timed jump;
    // no roll (the old chance is logged: what the dice would have charged), the roll behind hoops.blockDiceOn
    const aiRead = blockDiceOn() || !near ? null : meetsRelease(bodyBlocker(near, foeHandUp === near || near === armed), ratedRelease(releaseFrom(ballWorld(), 0, currentShot?.style ?? 'jumper'), rated.tuning), RIM, currentShot?.style ?? 'jumper', alteredApex(shotContest));
    console.info(`[3V3-DEF] my release ${currentShot?.style} contest ${shotContest.toFixed(2)} fatigue ${meFatigue01.toFixed(2)} handUp ${foeHandUp === near && !!near} jump ${!!near && near.jumpAge <= HAND_UP_SEC} block ${blockChance.toFixed(2)} rim ${distXZ(me.char.root.position, RIM_FLOOR).toFixed(2)} q ${quality} mod ${pctMod.toFixed(2)} pct ${pct.toFixed(2)} made ${arcMade} dist ${nearDist.toFixed(2)} oldContest ${oldContest.toFixed(2)} label ${(currentShot?.label ?? '').replace(/\s+/g, '_')}${aiRead ? ` geo ${aiRead.hit ? 'HIT' : 'miss'} gap ${aiRead.gap.toFixed(2)} at ${aiRead.t.toFixed(2)} s ball y ${aiRead.at.y.toFixed(2)} reach ${aiRead.reachTop.toFixed(2)} jumpAge ${near!.jumpAge === Infinity ? 'none' : near!.jumpAge.toFixed(2)}` : ''}`);
    if (aiRead ? aiRead.hit : blockChance > 0 && roll() < blockChance) { blockedShot(ctx, near!, aiRead ? vec3(deflect(bodyBlocker(near!, true), aiRead.at, aiRead.t)) : null); return; }
    releaseBall(ball);
    gather = null;   // HOOPS-MOVE-KIT-A M1: a release inside the gather is a rushed shot
    // BIOMECH-HOOPS-WAVE1 G5: the held jumpshot (at its release frame) flows into the authored follow-through, HELD until the
    // arc resolves. HOOPS-MOVE-KIT-A M3: a layup / floater lets go from its OWN clip at the top of the hop and rides it to
    // feet-down (it used to cut to the dunk launch clip — a two-arm sweep through a T)
    if (finish) finish.released = true;
    else me.tree.beat(bankLook.followThrough(quality, banked, me.char.root.position, me.char.root.rotation.y), { fadeSec: 0.2 });   // hoops-shot-content: a green bank follows through to the glass;   // HOOPS-DEPTH S6: an early / late release reads in the body before the rim
    // HOOPS-MOVE-KIT-B: a fade / a hook keeps its OWN posture window to feet-down (the release stance would stand the lean
    // back up in mid-air, which IS the shot)
    me.shotWin = finish && (finish.plan.style === 'fadeaway' || finish.plan.style === 'hook')
      ? (finish.plan.style === 'fadeaway' ? 'fade' : 'hook') : 'release';
    me.shotSec = 0; me.drib.setFacing(me.char.root.rotation.y);
    putHud(ctx, { shotType: '' });
    // SHOT FEEDBACK (same contract as 1v1): the release names the quality and
    // the contest at the moment you let go — before the arc decides anything.
    const tag = contestTag(shotContest) + (banked ? ' — OFF THE GLASS' : '');   // HOOPS-DEPTH S5: five tiers + the number charged
    if (quality === 'perfect') putHud(ctx, { banner: `GREEN!${tag}` });
    else if (quality === 'early') putHud(ctx, { banner: `EARLY${tag}` });
    else if (quality === 'late') putHud(ctx, { banner: `LATE${tag}` });
    else if (quality === 'brick') putHud(ctx, { banner: `WAY LATE${tag}` });
    else { const g = releaseGradeLabel(quality, shotMeter.offsetSec, shotMeter.greenHalfSec); if (g) putHud(ctx, { banner: `${g}${tag}` }); }   // lane/hoops-shot-core: SLIGHTLY EARLY / LATE (ms) — odds unchanged
    // no clear here: the arc's make/miss banner replaces it and owns the timeout
    // the ball flies — score/possession resolve when it lands (update loop)
    activeArcPlayKind = v3.play.kind;
    ballReleaseBlender.begin((currentShot?.style ?? 'jumper') === 'layup' ? 'layup' : 'jumper', ball.getAbsolutePosition(), 0.6, 0.55, 0.25); ballReleaseBlender.follow(ctx.scene, ball, [me.char]);
    arc.start(ball.getAbsolutePosition(), RIM, arcMade, currentShot?.style ?? 'jumper', alteredApex(shotContest), banked, v3.play);   // Phase 8: a bank has rim play too   // D3: a strong contest ALTERS the release; M12: the glass; RIM PLAY (a bank keeps its glass leg)
    startBoxOut('mine');   // O2: the shot is up — the defenders seal their men, the offense crashes
  }

  function startDunk(ctx: ModeContext, kind: 'dunk' | 'poster' | 'standing', defenderPos: Vector3 | null, force?: HoopsDunk): void {   // STICK HANDLE: pausin' forces its 360
    if (whistle.dead) return;   // lane/rig-bar-whistle
    if (plantWeightOn() && phase6AudioAllowed('threevthree')) {
      const g = SoundKit.phase6Graph();
      if (g) p6PlantSynth.play(g.ctx, g.sfx, { surface: resolveCourtSurface(p6Location), grade: kind === 'poster' ? 'perfect' : 'good', speed01: Math.max(0.6, meSpeed01), kind: 'takeoff', actorId: '3v3-me' });
    }
    dunking = true; contactLatch = false; finishFoul = false;   // A+ P0: a fresh attempt gets one punch
    box.fga++;   // IMPROVE (2026-10-06) #9: a dunk is a shot
    me.shotWin = 'none'; dunkFlush = null; let resolved = false, released = false; dunkFlight = { k: 0, made: null };   // BIOMECH-HOOPS-WAVE1 (H2 leftovers: `released` — a trick decides the make early, the ball still leaves at the iron)
    lastDunkKind = 'clean';   // a clean dunk after a poster must not inherit the poster
    turbo.t01 = Math.max(0, turbo.t01 - 0.3);
    const from = me.char.root.position.clone();
    const landing = new Vector3(RIM.x, 0, RIM.z + DRIVE_DUNK.landAheadZ);
    // HOOPS-MOVE-KIT-A M2: the contest is a BODY in the flight's path (the nearest defender; the 1v1's rule)
    const wall = defenderPos ? foes.find((f) => f.char.root.position === defenderPos) ?? null : null;
    const c = contestDrive(from, landing, wall && wall.stunSec === 0 ? wall.char.root.position : null, wall ? wall.vel : null, kind === 'standing' ? 'dunk' : kind);
    if (c.bumpK !== null) c.bumpK = driveDunkKFor(c.bumpK, from, RIM, landing, DRIVE_DUNK.resolveK);   // DUNK-FANATIC: the bump on the flight's clock (the eased approach reaches his spot early)
    driveContest = c;
    // H2 leftovers: THE TRICK STICK IN 3V3 (1v1's DunkTrickStick) — and on a breakaway with the game going my way, the dunk contest's four
    const nearestDefM = foes.filter((f) => f.stunSec === 0 && !f.floored).reduce((m, f) => Math.min(m, distXZ(from, f.char.root.position)), Infinity);
    const contestTricks = contestTricksOn({ contested: c.contested, nearestDefenderM: nearestDefM, momentum01: mbus.score01 });
    const trickWin = trickWindow(c.bumpK);   // a CONTACT dunk's window rides the bump; a clean one is fixed
    let trickThrown = false, trickArmed = true;   // one trick a flight; after a family pick it waits for the stick to come home
    // SHOWTIME (owner, 2026-09-17): the stick BACK with R2 on an open lane, or any contact dunk — see ShowtimeDunk.ts
    const showtime = showtimeAsked(kind, lookY);
    const flightTotal = showtime ? SHOWTIME_FLIGHT_MS : DRIVE_DUNK.flightMs;
    let showtimeK: number | null = null; showtimePress = false;
    console.info(`[3V3-CONTACT] drive contest ${kind} contested ${c.contested} t ${c.t.toFixed(2)} lateral ${c.lateral.toFixed(2)} set ${c.set} pct ${c.pct.toFixed(2)} wall ${wall ? (wall.stunSec > 0 ? 'stunned' : 'live') : 'none'}`);
    const dunkV = dunkVerdict(RIM, from, c.pct, c.contested ? 1 : 0); let made = dunkV.made;   // lane/hoops-shot-core: the RING decides the dunk (RimForAll), the rate kept — was `Math.random() < pct`
    let swatted = false;
    let swatBy: Body | null = null;   // THE MIC: who stuffed it (his word after the call)
    // DUNK-FANATIC (2026-09-17): the rim hang and the RIM PROTECTOR — the nearest live defender to the ring may leave the
    // floor to MEET me, timed into the flight; at the meeting he swats it or gets dunked on (see DriveFlight.ts)
    let showtimeJudge: ShowtimeJudge | null = null, hangLeft = 0, hangOn = false;
    const protector = foes.filter((f) => f.stunSec === 0 && !f.floored && f.jumpAge === Infinity && !(h2h() && f === sbsBody)).sort((a, b) => distXZ(a.char.root.position, RIM_FLOOR) - distXZ(b.char.root.position, RIM_FLOOR))[0] ?? null;
    const protectorK0 = protector ? rimProtectorJump({ dist: Math.min(distXZ(protector.char.root.position, RIM_FLOOR), wall === protector && c.contested ? c.lateral + 0.3 : Infinity), set: Math.hypot(protector.vel.x, protector.vel.z) < 1.0, stunned: false, kind: kind === 'poster' ? 'poster' : 'dunk', roll }) : null;
    // hoops-p02: in the hand read his jump is TIMED (the middle of the old random window, his average), not a second roll — whether he
    // jumps at all is still his read; the swat is his hand on the ball
    const protectorK = protectorK0 === null || blockDiceOn() ? protectorK0 : (RIM_PROTECT.jumpKFrom + RIM_PROTECT.jumpKTo) / 2;
    let protectorUp = false, protectorMet = false;
    if (protectorK !== null) console.info(`[3V3-DEF] rim protector armed at k ${protectorK.toFixed(2)}`);
    // D1: the wall reads the takeoff — a hand up in the lane can SWAT the dunk at the bump
    if (wall && c.contested && foeHandUp !== wall && wall.jumpAge === Infinity && !(h2h() && wall === sbsBody) && aiHandsUp(distXZ(me.char.root.position, wall.char.root.position), facingCos(wall.char.root.rotation.y, wall.char.root.position, me.char.root.position), roll)) {
      if (foeHandUp) foeHandUp.tree.releaseHold();
      foeHandUp = wall; foeHandUpLeft = 1.2; wall.tree.hold('bball_hand_up', { fadeSec: 0.08 }); console.info('[3V3-DEF] ai hand up on the takeoff');
    }
    SoundKit.play('whoosh', { pitch: 0.85 });
    // BIOMECH-HOOPS-WAVE1 G6: the dribble parked, the ball in the palm through the flight; the launch's last frame HELD to feet-down (the 1v1's)
    carries.get(me)?.update(0, 0, false);
    const toDunkHand = dunkHandPass(ball, me.char.skeleton);   // DUNK MOTION phase 11: into the dunking hand over the take-off
    // WHICH DUNK THIS DRIVE EARNED — the same read 1v1 makes, off the same already-registered vocabulary (ClipScope
    // gives this mode the 'dunk' suite too). One clip for every dunk in the game was the fault; see HoopsDunks.
    const toRimNow3 = RIM_FLOOR.subtract(from); toRimNow3.y = 0;
    const driveDir3 = me.drib.vel.clone(); driveDir3.y = 0;
    const speed3 = driveDir3.length();
    const lateral3 = speed3 > 0.1 && toRimNow3.lengthSquared() > 1e-4
      ? Math.min(1, Math.abs(driveDir3.x * toRimNow3.normalize().z - driveDir3.z * toRimNow3.x) / speed3)
      : 0;
    let picked3: HoopsDunk = force ?? (showtime ? pickShowtime({ roll, contact: kind === 'poster', momentum01: mbus.score01 }) : pickHoopsDunk({
      speed: speed3, lateral01: lateral3,
      contest01: c.contested ? Math.min(1, Math.max(0, 1 - Math.abs(c.lateral))) : 0,
      // A POSTER IS A SET BODY IN THE WAY, NOT MERELY A BODY NEARBY. checkDriveDunk says 'poster' for any defender
      // inside 1.5 m — and in a one-on-one the defender is ALWAYS near the rim when you drive it, so every drive
      // came back a poster, the picker's first branch won every time, and the vocabulary collapsed back to one
      // dunk: ten angled drives at 6.4 m/s with lateral 0.50 (a windmill by every other measure) all came out
      // TOMAHAWK. contestDrive already draws the distinction the animation needs — a body that is CONTESTED and
      // SET is one you go over; a late-sliding one is a shoulder you went through, and that is a windmill with
      // somebody in the frame.
      poster: kind === 'poster' && c.contested && c.set, momentum01: mbus.score01, roll,
      standing: kind === 'standing',
    }));
    let gatherLeft = kind === 'standing' ? STANDING_GATHER_MS : 0;   // DEFENSE-LOOK: the two-foot squat before a standing dunk's flight
    if (gatherLeft > 0) me.tree.beat('dunk_charge_gather', { fadeSec: 0.06 });
    else me.tree.beat(picked3.clip, { holdEnd: true, speedRatio: dunkSpeedRatio(picked3, flightTotal / 1000) });
    putHud(ctx, { shotType: picked3.label });
    // THE METER ON A DUNK (owner, 2026-09-18): the bar rides the flight clock — see the 1v1's
    hudGreen = showtime ? `${(SHOWTIME_FLUSH_K / SHOWTIME_DEADLINE_K).toFixed(3)},${(SHOWTIME_GOOD_K / SHOWTIME_DEADLINE_K).toFixed(3)}` : `${DRIVE_DUNK.resolveK.toFixed(3)},0.050`; putHud(ctx, { shotMeterPerfect: '' });   // lane/hoops-shot-core: a dunk's bar has no perfect band
    meter3d?.begin(showtime ? { center: SHOWTIME_FLUSH_K / SHOWTIME_DEADLINE_K, half: SHOWTIME_GOOD_K / SHOWTIME_DEADLINE_K } : { center: DRIVE_DUNK.resolveK, half: 0.05 });
    if (showtime) {
      const dir = RIM_FLOOR.subtract(from); dir.y = 0; if (dir.lengthSquared() < 1e-4) dir.set(0, 0, -1); dir.normalize();
      const right = new Vector3(dir.z, 0, -dir.x);
      ctx.camDirector.setFixed(RIM_FLOOR.add(right.scale(3.6)).add(dir.scale(-1.4)).add(new Vector3(0, 1.5, 0)), 1.7, true);
      showtimeCam = true;
      bannerFlash(ctx, kind === 'poster' ? 'SHOWTIME — OVER THE TOP · SQUARE AT THE RIM' : 'SHOWTIME — SQUARE AT THE RIM', 900);
      console.info(`[3V3-SHOWTIME] ${picked3.label} (${picked3.clip}) ${kind === 'poster' ? 'over a body' : 'open'} — time the flush`);
    }
    if (picked3.flashy) ctx.camDirector.pulse(0.35, 0.4);
    // THE MIC: the booth holds its breath through the flight (released at feet-down, where the call lands, so the showtime
    // flush is the player's alone); the call for this dunk's name is decoded now; the stands get up for a big one
    const stingers3 = dunkStingers(picked3.label);
    mic?.hold(4); mic?.expect({ moment: 'game.dunk', stinger: stingers3 });
    if (kind === 'poster') mic?.expect({ moment: 'game.poster', stinger: stingers3 });
    if (picked3.flashy || showtime) mic?.crowd('crowd.hype', 2);
    console.info(`[3V3-DUNK] ${picked3.label} (${picked3.clip}) speed ${speed3.toFixed(1)} lateral ${lateral3.toFixed(2)} momentum ${mbus.score01.toFixed(2)}`);
    startBoxOut('mine');   // O2
    // the flight's own clock: real time, FROZEN for the bump's hit-stop and slowed for BUMP_SLOW_SEC after it (the velocity kill)
    // IMPROVE (2026-10-06) #4: STEPPED FROM update() (meFlightTick), on real ms between updates — it flew on onBeforeRender, so a pause
    // landed it, flushed it and scored it behind the pause card; a pause is now a gap (one frame of dt), the flight holds in the air
    let flightMs = 0, handShift = 0, bumped = false, freezeMs = 0, slowMs = 0;
    let familyPicked = !!force;   // H2e: the family by the stick at the takeoff (see 1v1)
    if (camDunkHoldOn()) ctx.camDirector.holdAir(true);   // CAM-4: takeoff to feet-down is one framing — no orbit round the dunker (the R stick is the trick stick up there)
    meFlightTick = (realMs: number): void => {
      const fdt = realMs / 1000;
      if (gatherLeft > 0) { gatherLeft -= realMs; if (gatherLeft <= 0) { flyFromHere(from, me.char.root.position); me.tree.beat(picked3.clip, { holdEnd: true, speedRatio: dunkSpeedRatio(picked3, flightTotal / 1000) }); } return; }
      let scale = 1;
      if (freezeMs > 0) { freezeMs -= realMs; scale = 0; }
      else if (slowMs > 0) { slowMs -= realMs; scale = BUMP_SLOW; }
      else if (hangLeft > 0 && flightMs / flightTotal >= RIM_HANG.k) { hangLeft -= realMs; scale = 0; if (!hangOn) { hangOn = true; meReach?.settle(); me.tree.beat('dunk_score_hang', { fadeSec: 0.08, holdEnd: true }); console.info(`[3V3-DUNK] rim hang ${hangLeft.toFixed(0)} ms`); } }   // DUNK-FANATIC: the hang on the iron
      else if (showtime && flightMs / flightTotal >= SHOWTIME_HANG_FROM && flightMs / flightTotal <= SHOWTIME_HANG_TO) scale = SHOWTIME_HANG_SCALE;   // SHOWTIME: the hang
      if (scale === 1 && hangOn) scale = meReach?.fall() ?? 1;   // lane/rig-bar (anim.rigExtras): a body that hung by its hands comes down from higher
      flightMs += realMs * scale;
      toDunkHand(flightMs / 1000);
      const k = Math.min(1, flightMs / flightTotal);
      // H2e (owner): THE FAMILY BY THE STICK at the takeoff — up one hand, down two, right the windmill, left the cradle (see 1v1)
      if (!familyPicked && !showtime && k < FAMILY_PICK_K) {
        const fam = familyFromStick(lookX, lookY);
        if (fam) {
          familyPicked = true; trickArmed = false;
          if (fam.clip !== picked3.clip) { picked3 = fam; me.tree.beat(picked3.clip, { holdEnd: true, speedRatio: dunkSpeedRatio(picked3, Math.max(0.2, (flightTotal - flightMs) / 1000)) }); putHud(ctx, { shotType: picked3.label }); }
          console.info(`[3V3-DUNK] family by the stick: ${picked3.label}`);
        }
      }
      if (!trickArmed && Math.hypot(lookX, lookY) < 0.3) trickArmed = true;   // the stick came home: the next push is a trick
      if (!trickThrown && !showtime && trickArmed && !swatted && !released) {
        const asked = trickFromFlick(lookX, lookY);
        if (asked) {
          trickThrown = true;
          const judge = judgeFlick(k, trickWin);
          const spec = (contestTricks ? CONTEST_TRICK : STICK_TRICK)[asked];   // a breakaway with momentum throws the contest's four
          meter3d?.end(judge === 'green' ? 'perfect' : judge === 'early' ? 'early' : 'late');
          if (judge === 'green') {
            const onTheBump = c.bumpK !== null;
            made = roll() < trickPctFor(c.pct, spec, judge) + (onTheBump ? CONTACT_TRICK_BONUS : 0);
            me.tree.beat(spec.clip, { holdEnd: true, speedRatio: dunkSpeedRatio({ clip: spec.clip, label: spec.label, sec: 0.7, flashy: true }, flightTotal / 1000) });
            putHud(ctx, { shotType: spec.label });
            mic?.crowd('crowd.ooh', 1);   // THE MIC: the stands gasp at the trick
            ctx.camDirector.pulse(0.4, 0.45);
            SoundKit.play('whoosh', { pitch: 1.3, volume: 0.45 });
            bannerFlash(ctx, onTheBump ? `${spec.label} ON 'EM!` : spec.label, 900);
          } else {
            made = roll() < pressFloored(trickPctFor(c.pct, spec, judge), c.pct);   // hoops-p09: a mistimed trick never pays less than the plain dunk (hoops.pressFloorOn)   // a trick you could not land is a decision with a price
            bannerFlash(ctx, judge === 'early' ? 'TOO EARLY!' : 'TOO LATE!', 700);
          }
          resolved = true;   // the make is decided (1v1's): the rim protector does not meet a thrown trick
          console.info(`[3V3-DUNK] trick ${asked} ${judge} at k ${k.toFixed(2)} (window ${trickWin.from.toFixed(2)}-${trickWin.to.toFixed(2)}, bump ${c.bumpK === null ? 'none' : c.bumpK.toFixed(2)}${contestTricks ? ', contest four' : ''}) → ${made ? 'MADE' : 'MISSED'}`);
        }
      }
      { if (ball.parent && k <= DRIVE_DUNK.resolveK) handShift = stepShift(handShift, handShiftTarget(handForward(from, RIM, me.char.root.position, slamPlayBall(ball)?.at ?? dunkBallAt(ball, hangMayCome(made, kind, showtime, picked3.flashy))), k, DRIVE_DUNK.resolveK)); const p = driveDunkPos(from, RIM, { x: RIM.x, z: RIM.z + DRIVE_DUNK.landAheadZ }, k, DRIVE_DUNK.resolveK, handShift); me.char.root.position.x = p.x; me.char.root.position.z = p.z; }   // DUNK-FANATIC: at the iron BY the resolve
      me.char.root.position.y = driveDunkY(k);
      // BIOMECH-HOOPS-WAVE1 G1/G3/G6 (the 1v1's): the chest eases onto the iron through the flight; the slam resolves AT THE
      // IRON — a make flushes through the net, a miss clanks off the front (it used to let go on the feet-down frame)
      me.char.root.rotation.y = slewYaw(me.char.root.rotation.y, flightYaw(from, me.char.root.position, RIM) + (picked3.reverse ? Math.PI : 0), FACE_RIM_RATE * (picked3.reverse ? 2 : 1), fdt);   // a REVERSE turns its back to the iron
      meReach?.fly(k, picked3.reverse, hangMayCome(made, kind, showtime, picked3.flashy));   // lane/rig-bar (anim.rigExtras): in front of the iron, facing it, and down where he hung
      dunkFlight = { k, made: resolved ? made : null };
      meter3d?.set(showtime ? showtimeMeterT(k) : k, me.char.root.position.add(new Vector3(0, 1.72, 0)));
      meReach?.hang(hangLeft > 0, hangLeft);   // lane/rig-bar (anim.rigExtras)
      meReach?.set(rimReachWeight(k, DRIVE_DUNK.resolveK, swatted));   // HAND AND RIM
      if (!showtime) putHud(ctx, { shotMeterT: k, shotMeterGreen: hudGreen });
      // DUNK-FANATIC: the RIM PROTECTOR leaves the floor to meet me — a swat (REJECTED) or a body to go over
      if (protector && protectorK !== null && !protectorUp && !bumped && k >= protectorK && protector.stunSec === 0 && !protector.floored && distXZ(protector.char.root.position, me.char.root.position) <= RIM_PROTECT.range) {   // in range WHEN he leaves the floor (`!bumped`: the body that took the poster does not also swat it)
        protectorUp = true; protector.jumpAge = 0; if (foeHandUp === protector) { foeHandUp.tree.releaseHold(); foeHandUp = null; }
        protector.tree.beat('bball_block_reach'); SoundKit.play('whoosh', { pitch: 1.15, volume: 0.35 });
        console.info(`[3V3-DEF] rim protector jumps at k ${k.toFixed(2)}`);
      }
      // hoops-p02: in the hand read the meeting is the first frame his hand is ON the ball (hoops/blocks), or his jump coming down
      // without it (beaten); the roll stays behind hoops.blockDiceOn
      const protMeet = !protector || !protectorUp || protectorMet || swatted || resolved || k < RIM_PROTECT.meetK ? 'none'
        : blockDiceOn() ? 'roll' : handOnBall(bodyBlocker(protector, true), dunkBall()) ? 'hit' : protector.jumpAge > RIM_PROTECT.jumpMaxAge ? 'miss' : 'wait';
      if (protector && (protMeet === 'roll' || protMeet === 'hit' || protMeet === 'miss')) {
        protectorMet = true;
        const dist = Math.min(distXZ(protector.char.root.position, me.char.root.position), distXZ(protector.char.root.position, ball.getAbsolutePosition()));
        if (protMeet === 'hit' || (protMeet === 'roll' && rimProtectorSwats({ k, jumpAge: protector.jumpAge, dist, set: c.contested ? c.set : true, strength01: c.contested ? c.strength01 : 0.7, roll }))) {
          swatted = true; made = false; swatBy = protector;   // (no swing here: HIS block is my turnover, reported at feet-down)
          const at = ball.getAbsolutePosition().clone(), met = slamReach() ? dunkBall().clone() : at; releaseBall(ball);
          const away = me.char.root.position.subtract(protector.char.root.position); away.y = 0; if (away.lengthSquared() < 1e-4) away.set(0, 0, 1); away.normalize();
          ballSim.launch(at, protMeet === 'hit' ? vec3(deflect(bodyBlocker(protector, true), met)) : away.scale(3.0).add(new Vector3((Math.random() - 0.5) * 2, 1.6, 0)));   // hoops-p02: where his hand hit it
          ctx.juice.hitStop(60); ctx.juice.shake(0.12, 140); ctx.feel?.impact?.(0.5); EffectsKit.burst(ctx.scene, at, 'sparks');
          SoundKit.play('impact', { pitch: 0.7, volume: 0.7 }); SoundKit.play('crowdGroan', { volume: 0.6 });
          bannerFlash(ctx, 'MET AT THE RIM — REJECTED!', 1000);
          console.info(`[3V3-DEF] rim protector swat at k ${k.toFixed(2)} dist ${dist.toFixed(2)}`);
        } else {
          console.info(`[3V3-DEF] rim protector beaten at k ${k.toFixed(2)} dist ${dist.toFixed(2)}`);
          if ((c.bumpK === null || bumped || wall !== protector) && dist <= 1.3 && !protector.floored) { protector.stunSec = Math.max(protector.stunSec, 1.0); protector.tree.beat('bball_contact_react', { fadeSec: 0.06, holdEnd: true }); bannerFlash(ctx, 'OVER THE TOP!', 700); mic?.crowd('crowd.ooh', 2); }   // THE MIC: the stands (the booth is holding)
        }
      }
      // M2: the bodies meet — the bump
      if (!bumped && !swatted && c.bumpK !== null && wall && k >= c.bumpK) {
        bumped = true; freezeMs = 45; slowMs = BUMP_SLOW_SEC * 1000;
        const handUp = foeHandUp === wall || wall.jumpAge <= HAND_UP_SEC;
        const swatChance = aiBlockChance('dunk', 0, handUp, c.set, c.strength01);
        // hoops-p02: at the bump his hand has to be ON the ball (hoops/blocks); the roll behind hoops.blockDiceOn
        const bumpHit = blockDiceOn() ? null : handOnBall(bodyBlocker(wall, handUp), dunkBall());
        if (bumpHit !== null) console.info(`[3V3-DEF] ai swat read at the bump: ${bumpHit ? 'HIT' : 'miss'} ball y ${dunkBall().y.toFixed(2)} handUp ${handUp} (old chance ${swatChance.toFixed(2)})`);
        if (bumpHit ?? (swatChance > 0 && roll() < swatChance)) {
          swatted = true; made = false; swatBy = wall;   // (no swing here: see the protector's swat)
          const at = ball.getAbsolutePosition().clone(), met = slamReach() ? dunkBall().clone() : at; releaseBall(ball);
          ballSim.launch(at, bumpHit ? vec3(deflect(bodyBlocker(wall, true), met)) : c.dir.scale(-2.2).add(new Vector3((Math.random() - 0.5) * 2, 1.3, 0)));
          SoundKit.play('impact', { pitch: 0.7, volume: 0.6 }); SoundKit.play('crowdGroan', { volume: 0.5 });
          ctx.feel?.impact?.(0.5); ctx.juice.shake(0.1, 120);
          wall.tree.beat('bball_block_reach', { fadeSec: 0.06 });
          console.info(`[3V3-DEF] ai swat at the bump chance ${swatChance.toFixed(2)}`);
        } else driveBump(ctx, c, wall, made && kind === 'poster', (1 - k) * flightTotal > 320);
      }
      if (showtime) {
        putHud(ctx, { shotMeterT: showtimeMeterT(k), shotMeterGreen: hudGreen });
        if (showtimeK === null && (showtimePress || k >= SHOWTIME_DEADLINE_K)) {
          const j = showtimePress ? judgeShowtime(k) : 'none'; showtimePress = false; showtimeK = k; showtimeJudge = j; meter3d?.end(j === 'none' ? 'held' : j);
          made = roll() < pressFloored(SHOWTIME_PCT[j], SHOWTIME_PCT.none) * (kind === 'poster' ? Math.max(0.6, c.pct) : 1);   // hoops-p09: a mistimed flush never pays less than no press (hoops.pressFloorOn)
          if (j === 'perfect') { ctx.juice.hitStop(70); ctx.camDirector.pulse(0.7, 0.45); SoundKit.play('crowdCheer', { volume: 0.6 }); }
          putHud(ctx, { banner: j === 'perfect' ? `${picked3.label} — PERFECT!` : j === 'good' ? `${picked3.label}!` : j === 'early' ? 'EARLY — OFF THE FRONT' : j === 'late' ? 'LATE — OFF THE BACK' : picked3.label }); bannerClearLater(ctx, 800);
          console.info(`[3V3-SHOWTIME] flush ${j} at k ${k.toFixed(2)} made ${made}`);
        }
      }
      if (posterVictim && !posterVictim.released && posterVictim.plant && posterVictim.fall && c.bumpK !== null && k > c.bumpK) {   // SHOWTIME: the victim rides the flight
        const ride = posterRide(c.bumpK, POSTER_RELEASE_K, k); const v = posterVictim.body.char.root.position;
        { const r = chestRide(posterVictim.plant, me.char.root.position, c.dir, ride.s); v.x = r.x; v.z = r.z; }   // DUNK-FANATIC: ON my chest, bowled back
        v.y = ride.lift;
        if (!posterVictim.reacted && ride.s > 0.35) { posterVictim.reacted = true; posterVictim.body.tree.beat('bball_contact_react', { fadeSec: 0.14, holdEnd: true }); }
      }
      if (posterVictim && (k >= POSTER_RELEASE_K || (hangLeft > 0 && k >= RIM_HANG.k))) posterVictimRelease(ctx);   // DUNK-FANATIC: down as the ball goes through, BEFORE the hang
      if (!released && !swatted && k >= DRIVE_DUNK.resolveK) {
        const letGo = dunkBallAt(ball, hangMayCome(made, kind, showtime, picked3.flashy)).clone();
        resolved = true; released = true;
        const releasePos = ball.getAbsolutePosition().clone(); releaseBall(ball); releasePos.copyFrom(letGo);   // lane/rig-bar: a body with fingers lets a plain dunk go where every other body does
        if (made) dunkFlush = { releasePos, since: 0, kind: kind === 'poster' ? 'poster' : showtime ? 'showtime' : 'dunk' };
        else { missClank(ctx); ballSim.launch(releasePos, dunkMissVelocity(dunkV, from, RIM)); }   // lane/hoops-shot-core: the miss bounces off the iron where the ring's error put it
        meter3d?.end(made ? 'good' : 'brick');   // (a timed flush already stamped its verdict — end() keeps the first)
        hangLeft = hangWanted(made, kind, showtimeJudge, picked3.flashy); if (dunkFlush) dunkFlush.hung = hangLeft > 0;   // DUNK-FANATIC
      }
      if (k < 1) return;
      meFlightTick = null;   // IMPROVE (2026-10-06) #4: feet-down — the flight is done
      dunking = false; dunkFlight = null; me.landSec = LAND_SEC; driveContest = null; meReach?.set(0);
      ctx.camDirector.holdAir(false);   // CAM-4: feet-down
      if (showtimeCam) { showtimeCam = false; ctx.camDirector.toggle(); ctx.camDirector.snapTo(me.char.root.position, RIM); }   // POLISH: a cut back, not a lerp from the side camera   // SHOWTIME: the follow camera comes back
      putHud(ctx, { shotMeterT: 0 }); meter3d?.end('brick');   // a swat ends the flight with no verdict of its own
      me.tree.beat(SPORT_CLIP.dunkLandCrouch, { fadeSec: 0.08 });   // G5: feet-down is the land crouch
      me.drib.setFacing(me.char.root.rotation.y);
      const fouled = finishFoul; finishFoul = false;
      mic?.release();   // THE MIC: feet-down — the booth may speak again
      if (made) {
        // A DUNK IS WORTH TWO. This awarded 1, left over from the old "1 inside
        // the paint, 2 outside" scale that this file's own header says was
        // already fixed once — "a layup scored LESS than a jumper". The jumper
        // path was corrected to 2s and 3s and the dunk path was not, so the
        // highest-percentage and most spectacular shot in the game stayed worth
        // half a jump shot. A dunk is always inside the arc, so it is a two.
        whistle.basket(); myScore += 2; myScore += evoCardBonus(2, true); evoScored('me', 'dunk');   // lane/hoops-powers
        box.fgm++;   // IMPROVE (2026-10-06) #9
        // WHO went down is decided by the CONTACT now, not by proximity at the moment of scoring. This used
        // to pick whichever body happened to be nearest and knock it over — so a bystander could be
        // "posterized" by a dunk he was not part of, and the man actually contested got nothing. The
        // planted victim (driveBump) is already on the floor by here: he is released at POSTER_RELEASE_K,
        // after the ball is through, which is the order those things actually happen in.
        const posterized = isContactDunk(lastDunkKind);
        SoundKit.play('score', { pitch: 0.9 });
        SoundKit.play('crowdCheer', { volume: posterized ? 0.8 : 0.5 });
        contactPunch(ctx);   // A+ P0: hit-stop + shake + flash + the ONE slam thud + HoopJuice (replaces the bare feel.impact, which was a second thud)
        ctx.camDirector.pulse(posterized ? 1 : 0.6, 0.55);
        EffectsKit.burst(ctx.scene, RIM, 'net');
        // the banner comes from the CONTACT too, so a body bag reads as one — hand-writing 'POSTERIZED!'
        // here meant the hardest finish in the game announced itself as the ordinary one
        if (synergy.active) shockwave(ctx); else if (synergy.add('dunk')) igniteOverdrive(ctx);   // HOOPS KINETIC 3v3: the overdrive dunk lands a shockwave
        const slamCall = posterized ? contactBanner(lastDunkKind) : 'THROWN DOWN!';
        putHud(ctx, { score: myScore, banner: fouled ? `${slamCall.replace(/!+$/, '')} — AND ONE!` : slamCall });
        bannerClearLater(ctx, 1000);
        // THE MIC: the slam and its name — a poster is the biggest call in the run (and the man it went over may have a word)
        micOurs(posterized ? { moment: 'game.poster', priority: 3, side: 0.6, stinger: stingers3, crowd: { moment: 'crowd.erupt', n: 3 } }
          : { moment: 'game.dunk', priority: 2, stinger: stingers3, crowd: { moment: picked3.flashy ? 'crowd.erupt' : 'crowd.cheer', n: 2 } },
        posterized ? wall : null);
        if (fouled && myScore < TARGET_SCORE) mic?.then({ moment: 'game.andone', priority: 2 });
        if (!posterized) { swing('highlight_dunk'); putHud(ctx, { momentum }); }   // 1v1's clean slam (a poster reported at the victim's fall); it reported nothing
        if (myScore >= TARGET_SCORE) { ended = true; SoundKit.play('whistle'); micEnd('WIN'); ctx.end('WIN', myScore, endStats()); return; }
        later(400, () => ftAfter(fouled ? 'and_one' : null, false, () => void opponentPossession(ctx)));   // hoops-shot-content
      } else {
        SoundKit.play('miss');
        SoundKit.play('crowdGroan', { volume: 0.4 });
        // the clank and the loose ball fired at the resolve (k 0.55), off the front of the iron — BIOMECH-HOOPS-WAVE1 G6
        if (fouled) {
          putHud(ctx, { banner: 'FOULED AT THE RIM — BALL BACK' });
          mic?.say({ moment: 'game.foul' });   // THE MIC: the whistle
          bannerClearLater(ctx, 900);
          later(900, () => ftAfter('shooting_foul', false, () => resetPossession(true)));   // hoops-shot-content
        } else if (swatted) {   // D1: the ball went loose at the bump
          putHud(ctx, { banner: 'SWATTED AT THE RIM!' });
          mic?.say({ moment: 'game.blocked', priority: 2, crowd: { moment: 'crowd.heckle', n: 2 } }); micTalk(swatBy, 'player.trash.stop'); micSlump();   // THE MIC
          swing(heroSwing({ play: 'block', by: 'foe', on: 'me', dunk: true })); putHud(ctx, { momentum });   // HIS swat is MY turnover (it reported swing('block'): a stop against me credited me); here, so a foul in the air wins (1v1)
          bannerClearLater(ctx, 1000);
          if (shouldSwatStartLiveBoard(true)) { board = { age: 0, contestedCalled: false, shooter: 'me' }; } else { later(900, () => boardAfterMiss(ctx, 'me')); }
        } else {
          putHud(ctx, { banner: kind === 'poster' ? 'STUFFED AT THE RIM!' : 'RATTLED OUT' });
          mic?.say({ moment: 'game.miss', crowd: { moment: 'crowd.groan', n: 1 } }); micSlump();   // THE MIC
          bannerClearLater(ctx, 800);
          later(900, () => boardAfterMiss(ctx, 'me'));
        }
      }
    };
  }

  // ── HOOPS-MOVE-KIT-A (2026-09-08): M1 the gather, M2 the bump + the floor contact, M3 the finish ────────────────────
  /** Move my body by a planar wish this frame (the court clamp / navmesh as the free run does). */
  function moveMe(wish: Vector3, dt: number): void {
    me.char.root.position.addInPlace(wish.scale(dt));
    if (!threeVenue?.constrain(me.char.root.position)) clampToHalfCourt(me.char.root.position, 8, 15);
  }
  /** M1: the jumper's gather (the 1v1's): a moving body plants on the authored gather clip while the meter runs; a set body
   *  rises at once; contested with the stick pulled off the rim, a step-back. */
  function startRise(ctx: ModeContext, contest: number, mx: number, my: number): void {
    const toRim = RIM_FLOOR.subtract(me.char.root.position); toRim.y = 0; toRim.normalize();
    const plan = planGather(me.drib.vel, me.char.root.position, RIM_FLOOR, contest, Math.max(stickBack01(mx, -my, toRim), stepbackWindow > 0 ? 1 : 0));   // the step-back dribble's window
    meterStart(contest, currentShot?.style ?? 'jumper', plan.sec);
    if (plan.sec > 0) {
      gather = { plan, t: 0 };
      me.shotWin = 'gather'; me.shotSec = 0;
      const gatherClip = gatherClipFor(plan.kind);   // hoops-shot-content: a step-back gathers on its own clip (1v1's; it played the pull-up's here)
      const clipSec = me.char.animator.durationOf(gatherClip) ?? 0.3;
      me.tree.beat(gatherClip, { holdEnd: true, fadeSec: 0.06, speedRatio: clipSec / plan.sec });
      SoundKit.play('whoosh', { pitch: 1.0, volume: 0.2 });
      console.info(`[3V3-MOVE] gather ${plan.kind} ${plan.sec.toFixed(2)} s from ${plan.v0.length().toFixed(1)} m/s`);
    } else { gather = null; beginRise(); }
    putHud(ctx, { shotType: gatherLabel(plan.kind, currentShot?.label ?? 'JUMPER') });
  }
  function beginRise(kind?: GatherKind): void {
    me.shotWin = 'load'; me.shotSec = 0;
    const rc = riseClipFor(kind, me.char.animator);   // hoops-shot-content: a step-back rises on its own release (same green: paced on its own release key)
    const clipSec = me.char.animator.durationOf(rc.clip) ?? 1.0;
    const greenInRise01 = (shotMeter.greenCenter01 * shotMeter.durationSec - shotMeter.gatherSec) / shotMeter.riseSec;
    // hoops-p04 (routed from phase 1: the ball rose 14 frames after the press, riding the jumper's load dip): the rise is entered at the
    // clip's RISE (anim/opponentMotion CAPTURE_RISE_START_01, as the 3PT shooter's is) and paced from there, so the release still lands on
    // the green; `hoops.jumperFromRiseOn` 0 = the clip from its first frame, as before
    const rise01 = jumperFromRiseOn() ? Math.min(riseStartOf(me.char.animator, rc.clip, 0), rc.release01) : 0;
    const sync = syncedShotSpeed(clipSec, shotMeter.riseSec, greenInRise01, rc.release01 - rise01);
    riseHop = new JumperRise(shotMeter.riseSec, greenInRise01, JUMPER_HOP_APEX, sync);   // lane/h3-handler (#314 port): DEFENSE-LOOK's hop, leaving the floor after the load, the apex at the release
    me.tree.hold(rc.clip, { speedRatio: sync, fadeSec: 0.08, from01: rise01 });
  }
  /** M3: a layup / floater — the ball into the finishing hand, the finish clip paced to the green, the stride and the hop. */
  function startFinish(ctx: ModeContext, style: FinishStyle, contest: number, defenderPos: Vector3 | null, sideIn?: 'left' | 'right', preSec = 0): void {
    // HOOPS-MOVE-KIT-B M5: a hook shoots with the hand AWAY from him (the off shoulder is the shield) — and the shield is
    // worth something before the ball leaves: the contest that reaches the meter is cut. Wave 2: `sideIn` is the hand the
    // FOOTWORK ended on and `preSec` the meter it already spent — the clip is paced to what is left before the green.
    const side = sideIn ?? (style === 'layup' ? pickLayupSide(me.char.root.position, RIM_FLOOR, me.char.root.rotation.y, defenderPos)
      : style === 'hook' ? pickHookSide(me.char.root.position, RIM_FLOOR, me.char.root.rotation.y, defenderPos)
      : style === 'reverse' ? reverseSide(me.char.root.position, RIM_FLOOR, me.char.root.rotation.y, me.drib.vel) : 'right');
    if (carries.get(me)?.pickingUp) carries.get(me)!.pickUp(hoopsHand(me.char, side));   // hoops-gather G1: a pick-up still waiting for the bounce takes the finishing hand
    else { carries.get(me)?.update(0, 0, false);
    gatherBallToHand(ball, me.char.skeleton, hoopsHand(me.char, side)); }   // HOOPS MOTION phase 3: the finishing hand AS DRAWN, gathered (was rig-named: the inside hand)
    if (preSec <= 0) meterStart(style === 'hook' ? hookShield(contest) : contest, style);
    // M4: the fade's escape line — off the defender when he is on me, straight off the rim otherwise
    const plan = planFinish(style, side, shotMeter.durationSec, shotMeter.greenCenter01,
      // the DIRECTION of the fade reaches the body here (see 1v1) — a baseline fade slides across, not back
      style === 'fadeaway' ? postFadeAway(me.char.root.position, RIM_FLOOR, defenderPos, currentShot?.drift ?? 'none') : undefined, preSec);
    finish = { plan, t: 0, released: false };
    posting = false;
    if (style === 'reverse') banked = bankPoint(me.char.root.position, RIM, BOARD_NORMAL);   // M11/M12: a reverse is laid off the glass
    me.shotWin = style === 'fadeaway' ? 'fade' : style === 'hook' ? 'hook' : 'gather'; me.shotSec = 0;
    me.tree.beat(plan.clip, { holdEnd: true, fadeSec: 0.06, speedRatio: plan.speedRatio });
    SoundKit.play('whoosh', { pitch: 1.1, volume: 0.25 });
    putHud(ctx, { shotType: FINISH_LABEL[style][side] });
    console.info(`[3V3-MOVE] finish ${style} ${side} release ${plan.releaseSec.toFixed(2)} s hop ${plan.hopSec.toFixed(2)} s`);
  }
  function stepFinish(dt: number): void {
    if (!finish) return;
    finish.t += dt;
    const k = finish.t / finish.plan.hopSec;
    // HOOPS-MOVE-KIT-B M4: a fadeaway does not stride at the rim — it GIVES GROUND, ballistically, from the push-off to
    // feet-down (fadeDrift), which is the separation the shot exists to buy.
    const prevFootXZ = { x: me.char.root.position.x, z: me.char.root.position.z };
    moveMe(finish.plan.style === 'fadeaway' ? fadeDrift(finish.plan) : finishStride(finish.plan.style, me.char.root.position, RIM_FLOOR, finish.released), dt);
    const isPlanted = !finish.released && me.char.root.position.y <= 0.02 && k < 0.25;
    meFootClamper.apply(selectVisualBodyNode(me.char), prevFootXZ, { x: me.char.root.position.x, z: me.char.root.position.z }, me.char.root.rotation.y, isPlanted);
    me.char.root.position.y = finishHopY(finish.plan.style, k);
    if (k < 1) return;
    me.char.root.position.y = 0;
    if (me.shotWin === 'fade' || me.shotWin === 'hook') { me.shotWin = 'follow'; me.shotSec = 0; }   // the lean / the sweep holds to feet-down, then the follow-through
    meFootClamper.reset();
    finish = null;
    me.tree.release();
    me.drib.setFacing(me.char.root.rotation.y);
  }
  // ── HOOPS-MOVE-KIT-B wave 2 (2026-09-08): M7–M14 (the 1v1's, body for body) ───────────────────────────────────────
  /** M7 / M10 / M11: the face-up read at the squeeze — a drive across the rim finishes REVERSE off the glass, a body in
   *  the way in the paint is a RUNNING HOOK over him, a protected rim is a FLOATER over the length. */
  function faceUpRead(defenderPos: Vector3 | null): PostShot {
    if (isReverseFinish(me.char.root.position, RIM_FLOOR, me.drib.vel)) return 'reverse';
    const onMe = defenderPos ? distXZ(me.char.root.position, defenderPos) : Infinity;
    // he is on my HIP: hook over him. He is waiting AT the rim: float it over him. Same read, two shots — and the order
    // matters (with the hook first it took every floater in the paint).
    if (onMe <= HOOK_ON_ME && runningHook(me.drib.vel, me.char.root.position, RIM_FLOOR, defenderPos)) return 'hook';
    // the floater over length only takes shots that were NOT layups: inside the layup band a drive still finishes at the
    // rim (KIT-A M3 — the contest and the block are what punish driving into a chest, not a silent style swap)
    if (distXZ(me.char.root.position, RIM_FLOOR) >= 2.2 && rimProtected(me.char.root.position, RIM_FLOOR, defenderPos)) return 'floater';
    return 'none';
  }
  /** M8 / M13 / M14: the FOOTWORK squeezes — a step-through inside the pump window, a euro when the stick sells a side
   *  against help, a hop step off an explosive gather. Each is a GatherPlan with real legs that ends IN a finish. */
  function startFootwork(ctx: ModeContext, mx: number, my: number, defenderPos: Vector3 | null, force?: { hopVel?: Vector3 }): boolean {   // H2e: `force.hopVel` (see 1v1)
    if (whistle.dead) return false;   // lane/rig-bar-whistle
    const contest = contestLevel(me.char.root.position, defenderPos);
    const yaw = me.char.root.rotation.y;
    const dist = distXZ(me.char.root.position, RIM_FLOOR);
    let plan: GatherPlan | null = null;
    // THE POST GAME (2026-09-18, the 1v1's): out of the seal — the drop step, the shimmy fade, or the pump's step-through
    if (force?.hopVel) plan = planHopStep(force.hopVel, me.char.root.position, RIM_FLOOR, hopThen(dist));   // H2e: the player asked for it
    else if (posting) {
      const toRimP = RIM_FLOOR.subtract(me.char.root.position); toRimP.y = 0; toRimP.normalize();
      if (stickAtRim01(mx, -my, toRimP) >= POST_DROP_STICK_MIN) plan = planDropStep(me.char.root.position, RIM_FLOOR, yaw, defenderPos);
      else if (me.slot.intent.sprint && stickBack01(mx, -my, toRimP) >= POST_FADE_STICK_MIN) plan = planShimmyFade(me.char.root.position, RIM_FLOOR);
      else if (pumpWindow > 0 && defenderPos && dist < 5.4) plan = planStepThrough(me.char.root.position, RIM_FLOOR, yaw, defenderPos);
      if (!plan) return false;
      posting = false;
    }
    else if (pumpWindow > 0 && defenderPos && dist < 5.4) plan = planStepThrough(me.char.root.position, RIM_FLOOR, yaw, defenderPos);
    else if (euroAvailable(me.drib.vel, me.char.root.position, RIM_FLOOR, defenderPos)) {
      const sell = euroSell(mx, -my, yawTo(me.char.root.position, RIM_FLOOR));   // H2 leftovers: across the line to the rim, not the facing (see 1v1)
      let sellAt = sell;
      if (!sellAt && !force && shotSelectOn('3v3')) {   // lane/game-shots: the euro off the wing (the 1v1's)
        const ch = selectShot(shotSituation3(defenderPos, contest, mx, my), classifyShot(me.char.root.position, me.drib.vel, RIM, contest), null);
        if (ch.pick === 'euro' && ch.euroSell) { sellAt = ch.euroSell; console.info(`[3V3-SHOT] pick euro sell ${sellAt} (${ch.why})`); }
      }
      { const sell = sellAt; if (sell) plan = planEuro(me.char.root.position, RIM_FLOOR, yaw, sell, rimProtected(me.char.root.position, RIM_FLOOR, defenderPos) ? 'floater' : 'layup'); }   // the stick's sell, else the game's
    }
    // H2e (owner): THE SKIP GATHER — the stick held AWAY from him with no help in the lane (see 1v1)
    if (!plan && !posting && skipAvailable(me.drib.vel, me.char.root.position, RIM_FLOOR)) {
      const lineYaw = yawTo(me.char.root.position, RIM_FLOOR);   // across the line to the rim, not the facing (see 1v1)
      const away = skipAwaySide(mx, -my, lineYaw, me.char.root.position, defenderPos);
      if (away) plan = planSkipGather(me.drib.vel, me.char.root.position, RIM_FLOOR, away, lineYaw);
    }
    // M13: the explosive two-foot gather. The face-up READS beat it — a body on my hip is a hook over him, a body sitting
    // at the rim is a floater over him, a drive across the rim is a reverse — because hopping into a chest is not a move.
    // With none of those on, an explosive squeeze is a HOP STEP. (Without this order the hop swallowed every driving
    // squeeze at full stick: 5 of 5 running-hook attempts; with the order inverted it never fired at all in 1v1, where
    // the on-ball defender is on the line the whole way.)
    const read = faceUpRead(defenderPos);
    const onMeNow = defenderPos ? distXZ(me.char.root.position, defenderPos) : Infinity;
    // lane/game-shots: a drive still attacking with a body ahead in the runner's band goes up as the RUNNER, not a hop into him
    const runnerAhead = !force?.hopVel && shotSelectOn('3v3') && selectShot(shotSituation3(defenderPos, contest, mx, my), classifyShot(me.char.root.position, me.drib.vel, RIM, contest), 'pullup').pick === 'runner';
    const hopBeaten = read === 'reverse' || read === 'floater' || (read === 'hook' && onMeNow <= HOOK_ON_ME) || runnerAhead;
    // … and a stick pulled AWAY from the rim is asking for a STEP-BACK (KIT-A M1) or a FADE, never a hop: a hop step goes
    // forward by definition (measured: the KIT-A step-back scenario came out HOP STEP in 3v3).
    const toRimNow = new Vector3(RIM_FLOOR.x - me.char.root.position.x, 0, RIM_FLOOR.z - me.char.root.position.z).normalize();
    const pullingBack = stickBack01(mx, -my, toRimNow) >= STEPBACK_STICK_BACK_MIN;
    if (!plan && !hopBeaten && !pullingBack && me.slot.intent.sprint && dist < HOP_RANGE && me.drib.vel.length() > 2.0) {
      plan = planHopStep(me.drib.vel, me.char.root.position, RIM_FLOOR, dist < 2.8 ? 'layup' : 'rise');
    }
    if (!plan) return false;
    if ((plan.kind === 'euro' || plan.kind === 'hop') && comboDunkOn()) {   // hoops-gather G4: the turbo held, fast, the last plant in range — the footwork's dunk
      const end = gatherEnd(me.char.root.position, plan.legs), sp = Math.max(me.drib.vel.length(), force?.hopVel?.length() ?? 0), onMe = defenderPos ? distXZ(me.char.root.position, defenderPos) : Infinity;
      if (comboDunkThen({ sprint: !!me.slot.intent.sprint, turbo01: turbo.t01, speed: sp, rimDistAfter: Math.hypot(end.x - RIM_FLOOR.x, end.z - RIM_FLOOR.z) }))
        plan.dunk = comboDunkPick(plan.kind, { speed: sp, lateral01: 0, contest01: onMe < 1.5 ? 0.6 : 0, poster: false, momentum01: mbus.score01, roll });
    }
    shooting = true;
    if (plantWeightOn() && phase6AudioAllowed('threevthree')) {
      const g = SoundKit.phase6Graph();
      if (g) p6PlantSynth.play(g.ctx, g.sfx, { surface: resolveCourtSurface(ctx.location), grade: 'good', speed01: 0.65, kind: 'takeoff', actorId: '3v3-me' });
    }
    shotContest = plan.kind === 'shimmy' ? contest * SHIMMY_CONTEST_CUT : contest;
    pumpWindow = 0; endDeadDribble();   // hoops-gather: the step-through (or any footwork) is the dead dribble's own way on: the feet go
    { const c = carries.get(me); if (c) c.pickUp(hoopsHand(me.char)); else gatherToShootingHand(); }   // hoops-gather G1: the carry's pick-up (reads the bounce behind hoops.pickupReadOn; off = the update(0, 0, false) + gather it replaced)   // (U14: the footwork's gather is the right hand's too)
    currentShot = plan.then === 'rise' ? classifyShot(me.char.root.position, me.drib.vel, RIM, contest) : { style: plan.then as ShotStyle, label: gatherLabel(plan.kind, 'FINISH'), pctMod: plan.then === 'floater' ? 1.0 : 1.18, drift: 'none' };
    if (plan.then === 'rise' && isFinishStyle(currentShot.style)) plan.then = currentShot.style;   // ACROBATIC LAYUPS (2026-09-18): a hop that classifies as a finish ends IN it (the 1v1's)
    meterStart(contest, currentShot.style, plan.sec);
    gather = { plan, t: 0 };
    if (plan.dunk) { shooting = false; dunking = true; shotMeter.active = false; putHud(ctx, { shotMeterT: 0 }); }   // hoops-gather G4: no shot to meter — the footwork runs to its take-off
    me.shotWin = 'footwork'; me.shotSec = 0;
    // THE EURO'S CLIP FOLLOWS THE SIDE IT SELLS. This picked by `plan.kind` alone, so a euro that sold LEFT still
    // played the sell-right shape and the body went one way while the move went the other. `plan.side` is the
    // CROSSING hand, so the sell is its opposite.
    const clip = plan.kind === 'stepthrough' ? 'bball_step_through'
      : plan.kind === 'hop' ? 'bball_hop_step'
      : plan.kind === 'shimmy' ? 'bball_shimmy'
      : plan.kind === 'dropstep' ? (plan.side === 'left' ? 'bball_drop_step_left' : 'bball_drop_step')
      : plan.kind === 'skip' ? `bball_skip_gather_${plan.side ?? 'right'}`   // H2e
      : plan.side === 'left' ? 'bball_euro_step' : 'bball_euro_step_left';
    const clipSec = me.char.animator.durationOf(clip) ?? plan.sec;
    me.tree.beat(clip, { holdEnd: true, fadeSec: 0.06, speedRatio: clipSec / plan.sec });
    SoundKit.play('whoosh', { pitch: 1.15, volume: 0.3 });
    putHud(ctx, { shotType: gatherLabel(plan.kind, currentShot.label) });
    console.info(`[3V3-MOVE] footwork ${plan.kind} ${plan.sec.toFixed(2)} s → ${plan.then} ${plan.side ?? ''} travel ${gatherTravel(plan).toFixed(2)} m`);
    aiContestLoad();
    return true;
  }
  /** M8: the PUMP FAKE — the trigger came up before the meter had run PUMP_MAX_SEC. The shot is off, and a contesting
   *  body inside range can LEAVE ITS FEET (he bit), which opens the step-through window. */
  /** hoops-gather: the dead dribble ends with the possession (the ball left me) or a reset. */
  function endDeadDribble(): void { if (!deadDribble) return; deadDribble = false; me.drib.pause(false); carries.get(me)?.setHold(0); }
  function pumpFake(ctx: ModeContext, near: Body | null): void {
    shooting = false; gather = null; currentShot = null;
    shotMeter.active = false;
    me.shotWin = 'pump'; me.shotSec = 0;
    pumpWindow = STEP_THROUGH_SEC;
    pumpHoldFor = pumpHoldSec(me.char.animator.durationOf('bball_pump_fake')); if (pumpHoldFor > 0) carries.get(me)?.settlePickUp();
    if (pumpEndsDribbleOn()) { deadDribble = true; carries.get(me)?.settlePickUp(); me.drib.pause(true); carries.get(me)?.setHold(1); console.info('[3V3-MOVE] the pump ended the dribble'); }   // hoops-gather (owner 2026-11-17)   // hoops-gather: the pump keeps the ball (a pick-up still reading is taken now)
    me.tree.beat('bball_pump_fake', { fadeSec: 0.06 });
    SoundKit.play('whoosh', { pitch: 1.3, volume: 0.25 });
    // hoops-p09: he leaves his feet when he is flying at you (closing out, or already in the air); a man sitting back does not bite. No roll
    const pumpRead = near && moveReadOn() ? readTheMan(manReadOf(near, null)) : null;
    const bit = !!near && near.stunSec === 0 && !near.floored && distXZ(me.char.root.position, near.char.root.position) <= PUMP_BITE_RANGE
      && (pumpRead ? pumpRead.why === 'committed' || pumpRead.why === 'offBalance'
        : roll() < PUMP_BITE_CHANCE);   // dice-off: hoops.moveReadOn 0
    if (bit && near) { near.stunSec = PUMP_BITE_STUN; near.tree.beat('bball_block_reach'); SoundKit.play('whoosh', { pitch: 0.9, volume: 0.4 }); }
    putHud(ctx, { shotType: '', shotMeterT: 0, banner: bit ? 'BIT THE PUMP!' : 'PUMP FAKE' });
    if (bit) mic?.say({ moment: 'game.bite', crowd: { moment: 'crowd.ooh', n: 1 } });   // THE MIC
    bannerClearLater(ctx, 500);   // IMPROVE (2026-10-06) #10: on the mode's clock, on the banner channel
    console.info(`[3V3-MOVE] pump fake bit ${bit}`);
  }

  // ── HOOPS-MOVE-KIT-B (2026-09-08): M4–M6's path (the seal) and M6 (the pivot) ──────────────────────────────────────
  /** The POST-UP: L1/LT held with a body to back down inside the post band seals him — the BACK to the basket (slewed), the
   *  authored seal HELD, the stick a slow back-down / a shuffle along the lane instead of a drive. Swing it ACROSS the body
   *  and it is a quick spin off his shoulder (M6). */
  function updatePost(ctx: ModeContext, dt: number, mx: number, my: number, defPos: Vector3 | null): boolean {
    if (stepbackWindow > 0) return false;   // THE 2K PRO STICK: L2 over a step-back dribble is the modifier, not the plant (the 1v1's)
    const mayPlant = driftPress.mayPlant(!!me.slot.intent.brace, threesDeckOn());   // lane/touch-3v3: the plant zeroed a drift's speed on its own frame
    const plant = mayPlant && !!me.slot.intent.brace && !shooting && !dunking && !finish && !gather && !passFlight.active;
    // HOOPS-MOVE-KIT-B M9: L1 is PLANT YOUR FOOT — the seal inside the band with a body, TRIPLE THREAT anywhere else
    // (the stick swung across turns you on the planted foot; across and back is a reverse pivot). No travel either way.
    const want = plant && canPostUp(me.char.root.position, RIM_FLOOR, defPos);
    if (plant && !want) {
      if (posting) { posting = false; me.tree.releaseHold(); }
      if (me.drib.vel.length() < PIVOT_MAX_SPEED && spinCooldown <= 0) {
        const pv = pivotFrom(mx, -my, me.char.root.rotation.y);
        if (pv) { startSpin(ctx, defPos, pv.side, pv); return true; }
      }
      me.drib.vel.scaleInPlace(0);
      return true;
    }
    if (want && !posting) latStart('post', 'post');   // CO-3: the post-up hold starts this frame
    if (want !== posting) {
      posting = want;
      if (posting) { me.tree.hold('bball_post_up', { fadeSec: 0.12 }); SoundKit.play('whoosh', { pitch: 0.7, volume: 0.2 }); console.info('[3V3-MOVE] post up'); }
      else me.tree.releaseHold();
    }
    if (!posting) return false;
    // the quick spin is read against the LANE (the post's own facing), not the body's transient yaw: through the turn-around
    // into the seal the live yaw sweeps past perpendicular, and a stick held straight at the rim read as fully lateral
    // there — every back-down fired a spin one frame in (measured). And a seal that has not settled cannot spin out of
    // itself yet.
    const seal = postYaw(me.char.root.position, RIM_FLOOR);
    const settled = Math.abs(Math.atan2(Math.sin(me.char.root.rotation.y - seal), Math.cos(me.char.root.rotation.y - seal))) < 0.6;
    const side = postSpinSide(mx, -my, seal);
    if (settled && side && spinCooldown <= 0) { startSpin(ctx, defPos, side); return true; }
    const yaw = slewYaw(me.char.root.rotation.y, seal, FACE_RIM_RATE, dt);
    me.char.root.rotation.y = yaw; me.drib.setFacing(yaw);
    const toRim = RIM_FLOOR.subtract(me.char.root.position); toRim.y = 0; toRim.normalize();
    const wish = postWish(mx, -my, toRim);
    me.drib.vel.copyFrom(wish);   // the seal IS the velocity (the movement layer would otherwise store a full-stick drive)
    moveMe(wish, dt);
    return true;
  }
  /** M6: the SPIN — the foot plants on his side, the body swings a full eased turn around it while the root ARCS out the
   *  far side on the exit line, and the exit hands the drive its speed back so the move ends IN a finish. */
  function startSpin(ctx: ModeContext, defPos: Vector3 | null, side?: 'left' | 'right', pivotRead?: { side: 'left' | 'right'; reverse: boolean }): void {
    if (spin || shooting || dunking || finish || gather) return;
    // M9: a PIVOT is the same machinery with a shorter sweep and NO travel — the planted foot never moves
    const plan = pivotRead ? planPivot(me.char.root.position, me.char.root.rotation.y, pivotRead.side, pivotRead.reverse)
      : planSpin(me.char.root.position, me.char.root.rotation.y, RIM_FLOOR, defPos, side);
    spin = { plan, t: 0, beat: !!pivotRead };
    spinClip = pivotRead ? `bball_pivot_v2_${pivotFreeFoot(pivotRead.side, pivotRead.reverse)}` : spinClipFor(carries.get(me), me.char.animator);   // H2b (plan §4.16): the v2 pivot, named by the free foot
    spinCooldown = SPIN_COOLDOWN_SEC;
    posting = false;
    // HOOPS MOTION phase 4b (plan §4.14, U7/U19): the spin's ball is its PULL (the hand change) on the carry — the carries loop ticks it
    // through the turn while it runs (`!c.move`); the pivot keeps its held ball (§4.16)
    const pulled = !pivotRead && requestMove(meHost(), { move: 'spin', decide: { kind: 'none' }, clip: null, path: 'spin' }).ball !== 'none';
    if (!pulled) {
      carries.get(me)?.update(0, 0, false);
      if (!ball.parent) gatherBallToHand(ball, me.char.skeleton, carries.get(me)?.handBone ?? hoopsHand(me.char));
    }
    const clipSec = me.char.animator.durationOf(spinClip) ?? plan.sec;
    me.tree.beat(spinClip, { holdEnd: true, fadeSec: 0.06, speedRatio: clipSec / plan.sec });
    SoundKit.play('whoosh', { pitch: pivotRead ? 0.95 : 1.25, volume: pivotRead ? 0.2 : 0.35 });
    if (pivotRead) bannerFlash(ctx, pivotRead.reverse ? 'REVERSE PIVOT' : 'PIVOT', 400);   // IMPROVE (2026-10-06) #10
    console.info(`[3V3-MOVE] ${pivotRead ? (pivotRead.reverse ? 'reverse pivot' : 'front pivot') : 'spin'} ${plan.side} yaw ${plan.yaw0.toFixed(2)} sweep ${(plan.sweep * 180 / Math.PI).toFixed(0)}°`);
  }
  /** lane/improve-hoops-2 phase 4d (hoops/oneRule spinShotCutsHalf): a shot pressed in the spin's second half ends it where the body is —
   *  facing as it faces now, the exit's speed handed back as at the spin's own end — so the shot starts this frame. 1v1 has the same. */
  function cutSpin(): void {
    if (!spin) return;
    const yaw = spinYaw(spin.plan, Math.min(spin.t, spin.plan.sec));
    me.char.root.rotation.y = yaw; me.drib.setFacing(yaw);
    me.drib.vel.copyFrom(spin.plan.exit.scale(SPIN_EXIT_SPEED));
    console.info(`[3V3-MOVE] spin cut by the shot at ${(spin.t / spin.plan.sec).toFixed(2)}`);
    spin = null;
    me.tree.release();
  }
  function stepSpin(ctx: ModeContext, dt: number): void {
    if (!spin) return;
    spin.t += dt;
    const t = Math.min(spin.t, spin.plan.sec);
    const target = spinPos(spin.plan, t);
    me.char.root.position.x = target.x; me.char.root.position.z = target.z;
    if (!threeVenue?.constrain(me.char.root.position)) clampToHalfCourt(me.char.root.position, 8, 15);
    me.char.root.rotation.y = spinYaw(spin.plan, t);
    if (!spin.beat && t >= spin.plan.sec * SPIN_BEAT_K) {
      spin.beat = true;
      ctx.feel?.impact?.(0.22); ctx.juice.shake(0.05, 90);
      SoundKit.play('whoosh', { pitch: 0.85, volume: 0.45 });
      const near = nearestLiveFoe();
      const beaten = !!near && distXZ(near.char.root.position, me.char.root.position) <= SPIN_TRIGGER_RANGE + 0.5;
      if (beaten && near) { near.stunSec = SPIN_STUN_SEC; near.tree.beat('bball_contact_react', { fadeSec: 0.06 }); }
      putHud(ctx, { banner: beaten ? 'SPIN — BLOW BY!' : 'SPIN!' });
      if (beaten) mic?.crowd('crowd.ooh', 1);   // THE MIC: the stands (no booth moment for a spin)
      bannerClearLater(ctx, 500);   // IMPROVE (2026-10-06) #10
      console.info(`[3V3-MOVE] spin shoulder clear beaten ${beaten}`);
    }
    if (spin.t < spin.plan.sec) return;
    const exitYaw = spin.plan.stepOut ? spinYaw(spin.plan, spin.plan.sec) : Math.atan2(spin.plan.exit.x, spin.plan.exit.z);   // H2b (plan §4.14): no end snap — the step-out is the loop's turn
    me.char.root.rotation.y = exitYaw;
    me.drib.setFacing(exitYaw);
    if (spin.plan.stepOut) me.drib.turnTo(Math.atan2(spin.plan.exit.x, spin.plan.exit.z));   // H2b: the step-out, turned on the way out
    // M6 the spin comes out INTO the drive; M9 a pivot is a turn in place — it hands nothing back
    me.drib.vel.copyFrom(spinClip === 'bball_pivot' ? new Vector3(0, 0, 0) : spin.plan.exit.scale(SPIN_EXIT_SPEED));
    spin = null;
    me.tree.release();
  }

  /** M2: the bodies meet in the dunk's flight — hit-stop micro, the thud, the shove or the knockdown at the contact. */
  function driveBump(ctx: ModeContext, c: DriveContest, wall: Body, floorHim: boolean, banner: boolean): void {
    // PORTED ONTO ContactDunk (2026-09-13). 3v3 had a local poster that knocked the NEAREST body down
    // wherever it happened to be standing, which is "dunked beside" — the exact thing the shared module's
    // header says it exists to fix. It also had no `body_bag` at all: `DriveDunkKind` is none|dunk|poster,
    // so the hardest contested finish in the game read the same as an ordinary one.
    const kind = dunkKindFor({ strength01: c.strength01, set: c.set, present: true });
    lastDunkKind = kind;
    ctx.juice.hitStop(contactHitStopMs(kind));
    ctx.juice.shake(kind === 'body_bag' ? 0.13 : 0.08, kind === 'body_bag' ? 150 : 110);
    ctx.feel?.impact?.(kind === 'body_bag' ? 0.5 : 0.3);
    SoundKit.play('impact', { pitch: kind === 'body_bag' ? 0.82 : 0.95, volume: kind === 'body_bag' ? 0.7 : 0.55 });
    EffectsKit.burst(ctx.scene, wall.char.root.position.add(new Vector3(0, 1.0, 0)), 'dust');

    if (isContactDunk(kind) && !wall.floored) {
      // CHEST TO CHEST: planted BETWEEN me and the ring and squared at me, held through the flight. The
      // shove used to push him off the drive line, so by the flush the slam landed beside a bystander.
      const plant = posterPlant(RIM_FLOOR, me.char.root.position);
      wall.char.root.position.copyFrom(plant.spot);
      wall.char.root.rotation.y = plant.faceYaw;
      wall.stunSec = Math.max(wall.stunSec, 1.2);
      wall.tree.beat('bball_hand_up', { holdEnd: true, fadeSec: 0.05 });   // he is CONTESTING it, arms up
      posterVictim = { body: wall, kind, released: false, plant: plant.spot.clone(), fall: posterFall(RIM_FLOOR, plant.spot, kind), reacted: false };   // SHOWTIME: he rides the flight from here
      console.info(`[3V3-CONTACT] ${kind} — victim planted chest to chest`);
    } else {
      const shove = bumpShove(c);
      if (floorHim) {
        wall.stunSec = 1.4; wall.floored = true;
        wall.tree.beat(SPORT_CLIP.karateKnockdown, { settleTo: { clip: 'karate_floor_hold' } });
      SoundKit.play('thud', { volume: 0.8 });   // a body hits the floor; a floor does not ring
      } else if (!wall.floored) {
        wall.stunSec = Math.max(wall.stunSec, 0.35);
        wall.tree.beat('bball_contact_react', { fadeSec: 0.06 });
      }
      wall.char.root.position.addInPlace(shove.scale(0.16));
      console.info(`[3V3-CONTACT] drive bump ${kind} strength ${c.strength01.toFixed(2)} set ${c.set} floor ${floorHim} shove ${shove.length().toFixed(1)}`);
    }
    if (banner) {
      putHud(ctx, { banner: contactBanner(kind) });
      bannerClearLater(ctx, kind === 'body_bag' ? 1100 : 500);   // IMPROVE (2026-10-06) #10
    }
  }

  /** The victim of a contact dunk goes down at the FLUSH, not at the bump — the ball is through first. */
  function posterVictimRelease(ctx: ModeContext): void {
    if (!posterVictim || posterVictim.released) return;
    posterVictim.released = true;
    const v = posterVictim.body;
    const fall = posterFall(RIM_FLOOR, v.char.root.position, posterVictim.kind);
    v.floored = true;
    v.stunSec = posterVictim.kind === 'body_bag' ? 2.1 : 1.5;
    v.tree.beat(SPORT_CLIP.karateKnockdown, { settleTo: { clip: 'karate_floor_hold' } });
      SoundKit.play('thud', { volume: 0.8 });   // a body hits the floor; a floor does not ring
    v.char.root.position.addInPlace(fall.scale(0.16));
    swing('posterize');
    putHud(ctx, { momentum });
    EffectsKit.burst(ctx.scene, v.char.root.position.add(new Vector3(0, 0.3, 0)), 'dust');
    SoundKit.play('crowdCheer', { volume: 0.7 });
    console.info(`[3V3-CONTACT] ${posterVictim.kind} victim goes down, fall ${fall.length().toFixed(1)}`);
    posterVictim = null;
    victimSlide = fall.lengthSquared() > 1e-4 ? { body: v, dir: fall.clone().normalize(), left: VICTIM_SLIDE.dist } : null;   // DUNK-FANATIC: he goes down AND clears the landing
  }
  // ── HOOPS-MOVE-KIT-A amendment: the DEFENSE contest package (D1–D3) ────────────────────────────────────────────────
  function clearDefense(): void {
    bumpAge = Infinity; foeBlockAt = -1; foeBlocker = null; foeDunkFlight = null; driveStolen = false;
    if (foeHandUp) { foeHandUp.tree.releaseHold(); foeHandUp = null; }
    if (meHandUp) { meHandUp = false; me.tree.releaseHold(); }
    for (const f of foes) if (f.jumpAge !== Infinity) { f.jumpAge = Infinity; f.char.root.position.y = 0; }
  }
  /** O2: a shot is up — every defender inside BOX_OUT_RANGE of the rim seals his man, the shooting team crashes; on THEIR shot my
   *  teammates seal the nearest foes and I seal with L1. */
  function startBoxOut(whose: 'mine' | 'theirs'): void {
    boxingOut = true;
    const allies = allyPositions();
    for (const f of foes) {
      const db = foeBrain(f); if (!db) continue;
      if (whose === 'mine') { const m = db.mark !== null ? allies[db.mark] ?? null : null; db.boxOut(m && distXZ(m, RIM_FLOOR) < BOX_OUT_RANGE + 2 && distXZ(f.char.root.position, RIM_FLOOR) < BOX_OUT_RANGE ? m : null); }
      else db.boxOut(null);
    }
    for (const m of mates) {
      const mb = mateBrain(m); if (!mb) continue;
      if (whose === 'mine') { mb.boxOut(null); mb.setJob('crash'); }
      else { const nf = foes.reduce<Body | null>((b, f) => !b || distXZ(f.char.root.position, m.char.root.position) < distXZ(b.char.root.position, m.char.root.position) ? f : b, null); mb.boxOut(nf && distXZ(m.char.root.position, RIM_FLOOR) < BOX_OUT_RANGE ? nf.char.root.position : null); }
    }
    console.info(`[3V3-OFF] box out (${whose === 'mine' ? 'they seal, we crash' : 'we seal, they crash'})`);
    // IMPROVE (2026-10-06) #7: the box-out line is the hint's own (tickHint reads the shot in the air)
  }
  /** The ball is someone's again: nobody is chasing it. */
  function endChase(): void {
    for (const f of foes) foeBrain(f)?.chaseBall(null);
    for (const m of mates) mateBrain(m)?.chaseBall(null);
  }
  function endBoxOut(): void {
    if (!boxingOut) return;
    boxingOut = false;
    for (const f of foes) foeBrain(f)?.boxOut(null);
    for (const m of mates) { const mb = mateBrain(m); if (mb) { mb.boxOut(null); if (mb.job === 'crash' || mb.job === 'boxout') mb.setJob('space'); } }
  }
  /**
   * The miss meets the iron it earned (ported from 1v1's HOOPS-LIVE-BALL).
   *
   * Every miss in here used to be `new Vector3((Math.random()-0.5)*3, 2.5, 1.5)` — the ball never
   * touched the ring, so a short shot and a long one rebounded identically and told the shooter
   * nothing. Short is the front iron and comes BACK at the shooter; long is the back iron and runs
   * AWAY; a contested shot misses short. With six bodies on the floor this matters more than in 1v1,
   * because where the ball goes is what decides who had a chance at it.
   */
  function deflectMiss(shooterPos: Vector3, q01: number, short: number, lateral: number, play: RimPlay | null = null, mine = false): void {
    if (play) {
      // RIM PLAY (2026-09-18): the flight ended ON the iron and the dwell already showed the miss — the ball leaves from
      // wherever the dwell left it, with the play's exit (the touches rang the iron as they happened)
      ballSim.launch(ball.position.clone(), play.exitVel.clone());
      if (play.kind === 'airball') SoundKit.play('crowdGroan', { volume: 0.3 });
      console.info(`[3V3-RIM] ${play.kind} — ${play.label}`);
      if (mine && play.label && ctx0) putHud(ctx0, { banner: play.label });   // Phase 9: 1v1 already names the iron on a miss; 3v3 only logged it
      return;
    }
    const toShooter = shooterPos.subtract(RIM); toShooter.y = 0;
    const r = resolveRim(RIM, toShooter, forcedMissProfile(q01, { short, lateral }), 0.06);
    ballSim.launch(r.contact, r.outVel);
    SoundKit.play('rattle', { volume: 0.32 });   // the iron, not a generic thump
    console.info(`[3V3-RIM] ${r.kind} — ${r.label}`);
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
    const v = rimDecidesExact(RIM, toShooter, pct, q01, { short, lateral });   // lane/hoops-shot-core: exact at every pct (RimForAll) — identical inside [0.005, 0.995]
    console.info(`[3V3-RIM] ring ${v.made ? 'YES' : 'no'} radial ${v.radial.toFixed(3)} m at pct ${pct.toFixed(2)}`);
    console.info(`[3V3-RIM] plan ${v.play.kind}${v.play.duration ? ` ${v.play.duration.toFixed(2)} s` : ''}`);
    return v;
  }
  function rimPlayFor(shooterPos: Vector3, made: boolean, q01: number, short: number, lateral: number): RimPlay {
    const toShooter = shooterPos.subtract(RIM); toShooter.y = 0;
    const prof = made ? forcedMakeProfile(q01, { short, lateral }) : maybeAirball(forcedMissProfile(q01, { short, lateral }), q01);
    const play = planRimPlay(RIM, toShooter, prof, made);
    console.info(`[3V3-RIM] plan ${play.kind}${play.duration ? ` ${play.duration.toFixed(2)} s` : ''}`);
    return play;
  }
  /** …and the touches while it is there: the iron's rattle and the ring's spring, the glass's thud. */
  function rimTouches(a: ShotArc): void {
    const playKind: RimPlayKind = a === mateArc ? activeMatePlayKind : activeArcPlayKind;
    let bounceIdx = 0;
    for (const t of a.takeTouches()) {
      if (rimNetSfxOn() && phase6AudioAllowed('threevthree')) {
        const g = SoundKit.phase6Graph();
        if (g) {
          const out = mapRimPlayToAudio(a.play?.kind ?? (t.on === 'glass' ? 'glass_out' : 'front_iron'), t.on);
          if (out) playRimNetOutcome(g.ctx, g.sfx, out, { strength01: t.strength01, bounceIndex: bounceIdx++, dedupKey: `3v3:${t.on}` });
        }
        if (t.on !== 'glass') { hoopJuice?.graze(); shotClock.rimTouch(); }
        continue;
      }
      if (t.on === 'glass') { const gk = glassKissSound(); SoundKit.play(gk.name, gk.opts); rimNetFeel?.apply('backboard'); console.info(`[3V3-RIM] glass kiss`); }   // hoops-items + phase4 #23
      else { const rn = rimNetFeel?.apply(playKind) ?? null; if (!rn || rn.allowIronSound) SoundKit.play('rattle', { volume: rn ? rn.ironRingVolume : 0.18 + t.strength01 * 0.22, ...(rn ? { pitch: rn.ironRingPitch } : {}) }); hoopJuice?.graze(); shotClock.rimTouch(); }   // lane/hoops-shot-core + phase4 #23
    }
  }
  /** All six bodies as the loose ball sees them — a floored or stunned body cannot go up for it. */
  function reboundBodies(): BodyRef[] {
    const mk = (id: string, b: Body, boxing: boolean): BodyRef => ({
      id, pos: b.char.root.position, radius: 0.34, reachY: 2.15,
      boxingOut: boxing, unavailable: b.floored || b.stunSec > 0 || mateDunkFlight?.body === b,   // hoops.mateDunk: he cannot take the board off his own miss before he is down (it put him on the floor from 1.1 m up in one frame)
    });
    return [
      mk('me', me, !!me.slot.intent.brace),
      ...mates.map((m, i) => mk(`mate${i}`, m, !!mateBrain(m)?.boxing)),
      ...foes.map((f, i) => mk(`foe${i}`, f, !!foeBrain(f)?.boxing)),
    ];
  }

  /**
   * THE LIVE BOARD — the ball is in play off the iron and one of six bodies comes down with it.
   *
   * boardWinner read the ball's position once to compare distances, added a seal bonus and rolled a
   * die. Now the ball bounces off chests on the way down and is secured by whoever physically reaches
   * it, so crashing the glass and sealing your man are positions rather than modifiers.
   * boardAfterMiss survives as the stall guard.
   */
  function liveBoard(ctx: ModeContext, dt: number): void {
    if (!board) return;
    board.age += dt;
    const bodies = reboundBodies();
    // EVERY AI BODY GOES FOR IT. Without this the brains held their seals and crash lanes while the ball
    // rolled away: measured 8-19 m from the ball on all six bodies, and the board fell through to the
    // dice roll. The crash lane is a guess about where a rebound lands; the ball is where it actually is.
    const at = ballSim.pos;
    for (const f of foes) if (!f.floored && f.stunSec <= 0) foeBrain(f)?.chaseBall(at);
    for (const m of mates) if (!m.floored && m.stunSec <= 0) mateBrain(m)?.chaseBall(at);

    const hit = ballVsBodies(ballSim.prevPos as Vector3, ballSim.pos, ballSim.vel, ballSim.radius, bodies);
    if (hit) {
      ballSim.vel.copyFrom(hit.outVel);
      ballSim.pos.copyFrom(hit.contact);
      ball.position.copyFrom(ballSim.pos);
      SoundKit.play('impact', { pitch: 1.1, volume: 0.22 });
      console.info(`[3V3-BOARD] tipped off ${hit.body.id}`);
    }

    // OUT OF PLAY — the REF calls it now, reading the handbook, exactly as 1v1 does. The bodies are
    // clamped inside the court and the ball is not, so waiting for someone to reach it could only ever
    // time out; what changed is that the mode no longer decides the consequence. It reports the fact (the
    // ball left the floor, and who shot it) and carries out the call.
    if (ballOutOfPlay(ballSim.pos, HOOPS_BALL_BOUNDS)) {
      // nobody is carrying during a live board, so the team that shot IS the offence for this call
      const shooter: 'me' | 'foe' = board.shooter === 'foe' ? 'foe' : 'me';
      const call = judge('out_of_bounds', { offense: shooter, shooter });
      board = null; endChase(); endBoxOut(); ballSim.stop();
      console.info(`[3V3-REF] ${call.id} → ${call.ball}`);
      if (call.whistle) SoundKit.play('whistle');
      putHud(ctx, { banner: `${call.banner} — ${call.ball === 'me' ? 'YOUR BALL' : 'THEIR BALL'}` });
      bannerClearLater(ctx, 800);
      mic?.say({ moment: 'game.foul' });   // THE MIC: the whistle (out off the board)
      if (call.ball === 'me') resetPossession(true); else void opponentPossession(ctx);
      return;
    }

    const r = resolvePickup(ballSim.pos, ballSim.vel, bodies);
    if (r.contested && !board.contestedCalled) {
      board.contestedCalled = true;
      putHud(ctx, { banner: 'CONTESTED BOARD!' });
      bannerClearLater(ctx, 600);
    }
    if (r.winner && r.bobbled) {
      ballSim.vel.copyFrom(bobbleVelocity(ballSim.vel));
      console.info(`[3V3-BOARD] bobbled by ${r.winner.id} — still live`);
      return;
    }
    if (r.winner) {
      const team: 'me' | 'foe' = r.winner.id.startsWith('foe') ? 'foe' : 'me';
      const putback = boardOutcome(team, board.shooter) === 'putback';
      // HOOPS-10PHASE-2 phase 8: THE TIP-IN. Caught right at/near the rim off your own miss, it goes straight
      // back up in one motion — every other board still falls through to the ordinary dribble/gather/shoot loop
      // below, unchanged. A missed tip attempt changes nothing: the ball is already secured the same way any
      // other board is, this only adds a NEW instant-make outcome on the rare right-under-the-rim catch.
      // H2e (owner): THE PUTBACK DUNK — my own offensive board at the iron with R2 held goes straight back up as a slam (3v3: the hero's)
      if (r.winner.id === 'me' && putbackDunkOn({ offensive: putback, atIron: isTipInEligible(ballSim.pos, RIM, true), who: 'me', sprintHeld: !!me.slot.intent.sprint, roll })) {
        board = null; endChase(); endBoxOut(); ballSim.stop();
        giveBallTo('me');   // live: nobody goes back to the check — the play is still going
        startDunk(ctx, 'standing', nearestLiveFoe()?.char.root.position ?? null, PUTBACK_DUNK);
        console.info('[3V3-BOARD] PUTBACK DUNK by me');
        return;
      }
      // H2 leftovers: THE AI'S PUTBACK SLAM — a mate's or a foe's own offensive board at the iron goes back up as a slam PUTBACK_AI_DUNK
      // of the time (1v1's rival rule): a mate through his oop's flight, a foe through the rival's real dunk flight (my swat and my body
      // in the lane still count)
      if (r.winner.id !== 'me' && putbackDunkOn({ offensive: putback, atIron: isTipInEligible(ballSim.pos, RIM, true), who: 'foe', sprintHeld: false, roll })) {
        board = null; endChase(); endBoxOut(); ballSim.stop();
        if (team === 'me') {
          const idx = r.winner.id === 'mate0' ? 0 : 1;
          giveBallTo(r.winner.id === 'mate0' ? 'mate0' : 'mate1'); lastPasserWasMe = false;
          mateShooting = false;   // the shot this board came off is over (only a reset cleared it; a putback after his own miss found it still up)
          void teammateShoots(ctx, mates[idx], idx, 'putback');
        } else foePutbackSlam(ctx, foes[Number(r.winner.id.slice(3))]);
        console.info(`[3V3-BOARD] PUTBACK DUNK by ${r.winner.id}`);
        return;
      }
      if (putback && isTipInEligible(ballSim.pos, RIM, true)) {
        const winnerBody = r.winner.id === 'me' ? me : r.winner.id.startsWith('mate') ? mates[Number(r.winner.id.slice(4))] : foes[Number(r.winner.id.slice(3))];
        const opponents = (team === 'me' ? foes : [me, ...mates]).map((b) => b.char.root.position);
        const nearestOpp = opponents.reduce<Vector3 | null>((best, p) =>
          !best || Vector3.Distance(p, winnerBody.char.root.position) < Vector3.Distance(best, winnerBody.char.root.position) ? p : best, null);
        const contest = contestLevel(winnerBody.char.root.position, nearestOpp);
        if (roll() < tipInMakeChance(contest)) {
          board = null; endChase(); endBoxOut(); ballSim.stop();
          winnerBody.tree.beat('bball_score_celebrate', { fadeSec: 0.2 });
          const v = netExitVelocity('layup');
          ballSim.launch(RIM.clone(), new Vector3(v.x, v.y, v.z));
          SoundKit.play('score');
          if (rimNetSfxOn() && phase6AudioAllowed('threevthree')) {
            const g = SoundKit.phase6Graph();
            if (g) playRimNetOutcome(g.ctx, g.sfx, 'swish', { strength01: 0.7, dedupKey: '3v3:tipin-swish' });
          } else {
            SoundKit.play('swish', { volume: 0.6 });
          }
          EffectsKit.burst(ctx.scene, RIM, 'net');
          console.info(`[3V3-BOARD] TIP-IN by ${r.winner.id} contest ${contest.toFixed(2)}`);
          if (team === 'me') {
            myScore += evoC.points(2); evoScored(r.winner.id === 'me' ? 'me' : r.winner.id, 'make');   // lane/hoops-powers
            if (r.winner.id === 'me') { box.fga++; box.fgm++; }   // IMPROVE (2026-10-06) #9: MY tip-in is a shot and a make (a mate's is his)
            putHud(ctx, { score: myScore, banner: 'TIP IN!' });
            bannerClearLater(ctx, 700);
            swing(heroSwing({ play: 'make', by: 'me' })); putHud(ctx, { momentum });
            if (myScore >= TARGET_SCORE) { ended = true; SoundKit.play('whistle'); micEnd('WIN'); ctx.end('WIN', myScore, endStats()); return; }
            resetPossession(true);
          } else {
            foeScore += evoC.points(2); evoScored(evoId(winnerBody), 'make');   // lane/hoops-powers
            putHud(ctx, { foeScore, banner: 'THEIR TIP IN!' });
            bannerClearLater(ctx, 700);
            if (foeScore >= TARGET_SCORE) { ended = true; SoundKit.play('whistle'); micEnd('LOSS'); ctx.end('LOSS', myScore, endStats()); return; }
            void opponentPossession(ctx);
          }
          return;
        }
        // a missed tip attempt falls through to the ordinary board-secured flow below, unchanged
      }
      board = null;
      endChase();
      endBoxOut();
      ballSim.stop();
      console.info(`[3V3-BOARD] ${r.winner.id} secures it${r.contested ? ' (contested)' : ''}${putback ? ' — OFFENSIVE, play on' : ''}`);
      putHud(ctx, {
        banner: team === 'me'
          ? (putback ? 'OFFENSIVE BOARD — PUT IT BACK!' : r.contested ? 'YOU RIP IT AWAY — YOUR BALL' : 'YOUR BOARD')
          : (putback ? 'THEIR OFFENSIVE BOARD — CONTEST IT!' : 'THEIR BOARD'),
      });
      bannerClearLater(ctx, 700);
      if (team === 'me') resetPossession(true); else void opponentPossession(ctx);
      return;
    }

    if (board.age > 4) {
      const why = bodies.map((x) => `${x.id} d=${Math.hypot(ballSim.pos.x - x.pos.x, ballSim.pos.z - x.pos.z).toFixed(2)}${x.unavailable ? '!' : ''}`).join(' ');
      console.info(`[3V3-BOARD] nobody came down with it (${why}) — falling back to the race`);
      const shot: 'me' | 'foe' = board.shooter === 'foe' ? 'foe' : 'me';
      board = null;
      endChase();
      boardAfterMiss(ctx, shot);
    }
  }

  /** O2: the board is a race — the nearest body names the favourite, a seal is worth a body length, the bounce jitters it. */
  function boardAfterMiss(ctx: ModeContext, shooter?: 'me' | 'foe'): void {
    const bodies: BoardBody[] = [
      { team: 'me', pos: me.char.root.position, boxing: !!me.slot.intent.brace },
      ...mates.map((m) => ({ team: 'me' as const, pos: m.char.root.position, boxing: !!mateBrain(m)?.boxing })),
      ...foes.map((f) => ({ team: 'foe' as const, pos: f.char.root.position, boxing: !!foeBrain(f)?.boxing })),
    ];
    // hoops-p06 (phase 6): no die — the ball's bounce spot, the seal and a jump that is up (hoops/rebound). Knob 0: boardWinner's dice exactly
    const jumps = [myJumpAge, ...mates.map((m) => m.jumpAge), ...foes.map((f) => f.jumpAge)];
    const winner = boardBounceOn()
      ? boardPick(bodies.map((b, i) => ({ team: b.team, pos: b.pos, boxing: b.boxing, jumpAge: jumps[i] })), ball.getAbsolutePosition(), ballSim.active ? ballSim.vel : Vector3.Zero(),
        { boxEdge: BOARD_BOX_EDGE, jumpWindowSec: HAND_UP_SEC, shooter }).team
      : boardWinner(bodies, ball.getAbsolutePosition());
    endBoxOut();
    console.info(`[3V3-OFF] board → ${winner}`);
    putHud(ctx, { banner: winner === 'me' ? (me.slot.intent.brace ? 'BOXED OUT — YOUR BOARD' : 'YOUR BOARD') : 'THEIR BOARD' });
    bannerClearLater(ctx, 700);
    if (winner === 'me') resetPossession(true); else void opponentPossession(ctx);
  }
  /** The nearest foe who is still ON HIS FEET — stunned or not (a body you have frozen is still a body to step past). */
  function nearestFoeAny(): Vector3 | null {
    const b = foes.reduce<Body | null>((best, f) => f.floored ? best : !best || distXZ(f.char.root.position, me.char.root.position) < distXZ(best.char.root.position, me.char.root.position) ? f : best, null);
    return b ? b.char.root.position : null;
  }
  /**
   * One handle move, rendered.
   *
   * The DECISION is shared with 1v1 (HandleSystem.resolveHandleMove) — the chain, the window, the odds and
   * the hard-break threshold all live there. What is here is 3v3's own rendering: its nearest defender out
   * of three rather than one man, its clips, its banners.
   */
  /** The defender's ankles, from any move's outcome — doMove's and the stick's alike (Phase 4). */
  function reactToBreak(ctx: ModeContext, outcome: MoveOutcome, foe: Body | null, move: HandleMove, moveDir: 'left' | 'right' = 'right', readMs = 0): void {   // H2c: `readMs` (see 1v1)
    if (outcome.broke === 'none' || !foe) return;

    swing('ankle_break');
    putHud(ctx, { momentum });
    SoundKit.play('impact', { pitch: 0.8, volume: 0.5 });
    SoundKit.play('crowdCheer', { volume: 0.55 });
    EffectsKit.burst(ctx.scene, foe.char.root.position.add(new Vector3(0, 0.2, 0)), 'dust');
    if (outcome.broke === 'hard') {
      // the same knockdown + floor hold every other body-down in this mode uses — one way down, one way up
      foe.floored = true;
      foe.stunSec = ANKLE_BREAK_STUN_SEC * 1.8;
      foe.tree.beat(ANKLE_SLIP_CLIP, { settleTo: { clip: 'karate_floor_hold' } });   // H2c: HE SLIPPED, HE WAS NOT PUNCHED (1v1's since 09-17; 3v3 still played the karate knockdown)
      SoundKit.play('thud', { volume: 0.8 });   // a body hits the floor; a floor does not ring
      ctx.feel?.impact?.(0.55);
      ctx.juice.shake(0.09, 140);
      putHud(ctx, { banner: 'ANKLES!' });
      mic?.say({ moment: 'game.ankles', priority: 3, side: 0.6, crowd: { moment: 'crowd.erupt', n: 3 } }); micTalk(foe, 'player.beaten');   // THE MIC: he is on the floor
      bannerClearLater(ctx, 1100);
    } else {
      foe.stunSec = ANKLE_BREAK_STUN_SEC;
      { const f0 = foe; const stumble = (): void => { if (!f0.floored) f0.tree.beat(ANKLE_STUMBLE_CLIP); }; if (readMs > 16) later(readMs, stumble); else stumble(); }   // H2c: the STUMBLE, as 1v1's (it played the contact react), when the ball crosses (plan 4f)
      // THE BITE (Phase 6): his feet went with the fake — the root lunges toward the side the ball LEFT, under the stumble
      if (foe) { const f = me.drib.facing; const right = new Vector3(Math.cos(f), 0, -Math.sin(f)); const bite = right.scale(moveDir === 'right' ? -1 : 1);
        victimSlide = { body: foe, dir: bite, left: ANKLE_BITE.dist, mps: ANKLE_BITE.mps }; console.info(`[3V3-HANDLE] bite ${moveDir === 'right' ? 'left' : 'right'} ${ANKLE_BITE.dist} m`); }
      ctx.feel?.impact?.(0.35);
      putHud(ctx, { banner: outcome.tier === 'highlight' ? 'ANKLES!' : "SHOOK 'EM!" });
      // THE MIC: a highlight break is the ankles call; a plain shake only moves the stands
      if (outcome.tier === 'highlight') { mic?.say({ moment: 'game.ankles', priority: 2, side: 0.3, crowd: { moment: 'crowd.erupt', n: 2 } }); micTalk(foe, 'player.beaten'); }
      else mic?.crowd('crowd.ooh', 1);
      bannerClearLater(ctx, 800);
    }
    console.info(`[3V3-HANDLE] ${move} chain ${chain.length} ${outcome.broke} odds ${outcome.odds.toFixed(2)}`);
  }

  /** HOOPS MOTION phase 4b: the hero as the handle renderer sees it (anim/handleMotion) — his carry, his tree's beat, his impulse (forward
   *  along the facing, lateral + toward the athlete's right). */
  /** hoops-p09 (one rulebook): what this defender is doing at my press, in my frame — off balance (in his jump, or in his reach),
   *  coming at me, or moving across me — for a move's read (hoops/rulebook readTheMan). */
  function manReadOf(f: Body, moveSide: 'left' | 'right' | null): ManRead {
    return ratedManRead(manReadFrom(me.char.root.position, me.char.root.rotation.y, f.char.root.position, f.vel, f.jumpAge < JUMP_SEC || !!f.reach?.showing, moveSide), rated.tuning);   // hoops-builder: the Handle rating's lean line
  }
  function meHost(): HandleHost {
    return {
      carry: carries.get(me) ?? null, flow: meFlow,   // hoops-moves: the combo window (anim/comboFlow)
      beat: (clip, o) => me.tree.beat(clip, o),
      // HOOPS-TWO-HAND-CROSS (DR-3): the move REDIRECTS the travel (rotated toward its side, eased over CUT_BLEND_SEC) — it was added
      impulse: (forward, lateral) => { me.drib.redirect(forward, lateral, me.char.root.rotation.y); },
    };
  }
  /** HOOPS MOTION phase 4b (U14, S6): a shot's or a footwork's gather takes the ball to the RIGHT hand as drawn (1v1's gatherToShootingHand). */
  function gatherToShootingHand(): void {
    if ((ball.metadata as { felReleased?: boolean } | undefined)?.felReleased) return;
    const p = ball.parent;
    if (p && p !== findBone(me.char.skeleton, 'LeftHand')?.getTransformNode() && p !== findBone(me.char.skeleton, 'RightHand')?.getTransformNode()) return;
    gatherBallToHand(ball, me.char.skeleton, hoopsHand(me.char));
  }
  /** `cutSide`: the left-stick reversal's (plan §3.4). */
  function doMove(ctx: ModeContext, move: HandleMove, dirHint?: 'left' | 'right', cutSide?: 'left' | 'right', variant?: 'slide'): boolean {   // H1: false when the handle refused it   // H2: `variant` 'slide' = the BTB slide   // STICK HANDLE
    if (deadDribble) return false;   // hoops-gather (owner 2026-11-17): the pump ended the dribble
    const foe = nearestLiveFoe();
    // HOOPS MOTION phase 4b: the render is 1v1's (anim/handleMotion): this mode's own decision first (its read, and no roll: Math.random, as
    // today), then the clip — WITH OR WITHOUT a live foe (U17: the clip played only `if (foe)`) — the ball's path, and the impulse signed by
    // the move (U18). The side is the ball's end side (the other hand for a crossing move), not "away from the man".
    const turboMove = !!me.slot.intent.sprint;   // MOVE PACE: on the turbo the move SNAPS
    const lastMove = chain.last;   // H2: the double moves read the move before this one
    const r = requestMove(meHost(), {
      move, hint: dirHint, cutSide, turbo: turboMove, impulse: variant !== 'slide',   // H2: the slide's body is its hop (below), not the impulse
      path: move === 'steezo_roll' ? 'momentum_btb' : undefined,   // the roll's wrap here; startSpin's pull is its way back
      decide: { kind: 'resolve', run: () => resolveHandleMove(move, chain, handle, {
        present: !!foe,
        closing: !!foe && foe.char.root.position.subtract(me.char.root.position).length() > 0
          && facingCos(foe.char.root.rotation.y, foe.char.root.position, me.char.root.position) > 0,
        set: !!foe && foe.speed01 < 0.1,
        man: foe ? manReadOf(foe, moveSideFor(meHost(), { move, hint: dirHint, cutSide, path: move === 'steezo_roll' ? 'momentum_btb' : undefined })) : undefined,   // hoops-p09: the read, not the roll
        within: !!foe && distXZ(me.char.root.position, foe.char.root.position) < SHAKE_RANGE,
      }, Math.random, MOVES_UNLOCKED_GATE) },   // H2: owned at the unlock gate, priced at the player's handle
      clipFor: variant === 'slide' ? (d) => `bball_btb_slide_${d}` : undefined,
    });
    if (!r.owned || !r.outcome) return false;        // not in my hands yet — the gate IS the upgrade
    const outcome = r.outcome;
    { const dbl = !outcome.restarted ? doubleMoveOf(lastMove, move) : null; if (dbl) { bannerFlash(ctx, dbl.label, 700); console.info(`[3V3-HANDLE] double move ${dbl.id} (${lastMove} → ${move}, chain ${outcome.chain.length})`); } }   // H2: the double moves
    if (variant === 'slide') {   // H2 THE BTB SLIDE: the body hops sideways the way the ball went, the chest kept on him (a space move)
      const toRimL = RIM_FLOOR.subtract(me.char.root.position); toRimL.y = 0;
      me.drib.slide(r.endHand, toRimL.x, toRimL.z, turboMove);
      console.info(`[3V3-HANDLE] btb slide ${r.endHand} at ${me.drib.vel.length().toFixed(1)} m/s`);
    }
    chain = outcome.chain;

    // THE MOVE ITSELF — see the note in 1v1's doMove. Twelve moves shared the tree's one crossover state, so
    // nothing here had a body of its own. (Phase 4b: the side is the ball's end side.)
    const moveDir: 'left' | 'right' = r.clipDir;   // Phase 6: the bite needs the move's side after this block
    // …the BITE keeps its phase-3 side (4b review F3; plan §3.7: the bite slide is gameplay, unchanged): the side named, else away from him
    const biteDir: 'left' | 'right' = dirHint ?? (foe ? sideAwayFrom(me.char.root.position, me.char.root.rotation.y, foe.char.root.position) : 'right');
    console.info(`[3V3-HANDLE] move ${move} ${moveDir} → ${r.clip ?? 'mode-owned'}${r.twin ? ` (same-hand twin ${r.rendered})` : ''} ball ${r.ball} ${r.startHand[0].toUpperCase()}→${r.endHand[0].toUpperCase()}`);

    // hoops-gather G3: A CROSSING ESCAPE IN A TRAP reads both men (hoops/response/escapeRead trapEscape): through an open gap it SPLITS
    // them (both late); into the closed side, a trapper inside his reach on the side the ball goes, it is STRIPPED (the owner's rule,
    // 2026-11-12); to an open side, a man who bit is late. hoops.trapReadOn 0 (shipped): as before.
    if (trapReadOn() && carrierId === 'me' && move !== 'off_the_head' && moveImpulse(move).lateral !== 0 && teamD.doubler !== null
      && defenderBrains[teamD.doubler]?.mark === 0) {
      const men = foes.filter((f) => f.stunSec <= 0 && !f.floored && distXZ(f.char.root.position, me.char.root.position) < SHAKE_RANGE)
        .sort((a, b) => distXZ(a.char.root.position, me.char.root.position) - distXZ(b.char.root.position, me.char.root.position)).slice(0, 2);
      if (men.length) {
        const v = trapEscape(me.char.root.position, me.char.root.rotation.y, moveDir, men.map((f) => ({ at: f.char.root.position, read: manReadOf(f, moveDir) })));
        if (v.kind === 'strip') { console.info(`[3V3-HANDLE] trap escape ${move} ${moveDir}: into the closed side — stripped`); stripBall(ctx, men[v.by], 'INTO THE TRAP — STRIPPED!'); return true; }
        const late = v.kind === 'split' ? men : v.beat.map((i) => men[i]);
        for (const f of late) f.stunSec = Math.max(f.stunSec, escapeLateSec());
        if (v.kind === 'split') { bannerFlash(ctx, 'SPLIT THE TRAP!', 800); if (trapSqueezeOn()) squeeze = { men: [...men], left: squeezeSec() }; }
        console.info(`[3V3-HANDLE] trap escape ${move} ${moveDir}: ${v.kind}${v.kind === 'open' ? ` (${late.length} late)` : ''}`);
      }
    }
    // OFF THE HEAD resolves here, not through the ankle-break roll: it is the one move where the ball
    // leaves your hands, so it is the one move that can lose it. Same rule in 1v1.
    if (move === 'off_the_head' && carrierId === 'me' && foe && !foe.floored && foe.stunSec <= 0) {
      const odds = offTheHeadOdds({
        handle,
        dist: distXZ(me.char.root.position, foe.char.root.position),
        facingCos: facingCos(foe.char.root.rotation.y, foe.char.root.position, me.char.root.position),
        defenderSpeed: foe.speed01 * 6,
      });
      SoundKit.play('whoosh', { pitch: 1.35, volume: 0.4 });
      // hoops-p09: it comes off clean when the odds are on your side (≥ 0.5: in range, square to you, not moving fast), else it is lost
    const clean = moveReadOn() ? odds >= 0.5
      : odds > 0 && Math.random() < odds;   // dice-off: hoops.moveReadOn 0
    if (clean) {
        foe.stunSec = Math.max(foe.stunSec, 0.8);
        foe.tree.beat('bball_contact_react');
        SoundKit.play('impact', { pitch: 1.2, volume: 0.55 });
        SoundKit.play('crowdCheer', { volume: 0.8 });
        EffectsKit.burst(ctx.scene, foe.char.root.position.add(new Vector3(0, 1.5, 0)), 'sparks');
        ctx.feel?.impact?.(0.5);
        ctx.juice.shake(0.1, 150);
        putHud(ctx, { banner: 'OFF THE HEAD!' });
        mic?.crowd('crowd.erupt', 2);   // THE MIC: the stands (no booth moment for it; the ankles call would be wrong)
        bannerClearLater(ctx, 1100);
        console.info(`[3V3-HANDLE] off the head — CLEAN (odds ${odds.toFixed(2)})`);
      } else {
        const dir = offTheHeadLoose(me.char.root.position, foe.char.root.position);
        const from = ball.getAbsolutePosition().clone();
        releaseBall(ball);
        ballSim.launch(from, new Vector3(dir.x * 5.5, 1.2, dir.z * 5.5));
        board = { age: 0, contestedCalled: false, shooter: 'me' };
        SoundKit.play('miss');
        putHud(ctx, { banner: 'OFF THE HEAD — LOST IT' });
        mic?.say({ moment: 'game.stolen', crowd: { moment: 'crowd.groan', n: 1 } }); micSlump();   // THE MIC: lost it
        bannerClearLater(ctx, 1000);
        console.info(`[3V3-HANDLE] off the head — MISSED (odds ${odds.toFixed(2)})`);
      }
      return true;
    }

    if (outcome.restarted) return true;
    // the body goes where the move says (see 1v1) — one shot. Phase 4b: applied by the renderer above (impulseFor, signed by the move — U18),
    // where this block applied moveImpulse away from him (and to the right with no man)
    if (r.impulse) console.info(`[3V3-HANDLE] impulse ${move} forward ${r.impulse.forward.toFixed(1)} lateral ${r.impulse.lateral.toFixed(1)} (${r.impulse.lateral >= 0 ? 'right' : 'left'})`);
    if (outcome.tier !== 'single') {
      SoundKit.play('whoosh', { pitch: 1.1 + chain.length * 0.12, volume: 0.35 });
      ctx.feel?.impact?.(0.08 * chain.length);
    }
    reactToBreak(ctx, outcome, foe, move, biteDir, r.ball === 'started' ? readBeatMs(carries.get(me)?.move) : 0);
    // H2c (owner decision 3): the read that did NOT break him still moves him — a look and a small real effect (core/DefenderReact)
    if (outcome.broke === 'none' && foe) {
      if (lungesOn(move)) defReactOn(foe, lungeFor(defGeoFor(foe), move, biteDir));
      else if (move === 'yoyo') defReactOn(foe, shadeToward(defGeoFor(foe), r.endHand));
      else if (move === 'hesi') defReactOn(foe, standUpOn(defGeoFor(foe), foeCloseMem[foes.indexOf(foe)] ?? 0));
    }
    return true;
  }
  /** H2c: the geometry a defender's read takes (core/DefenderReact). */
  function defGeoFor(f: Body): DefReadGeometry { return { handler: me.char.root.position, handlerYaw: me.char.root.rotation.y, defender: f.char.root.position, live: f.stunSec <= 0 && !f.floored }; }
  /** H2c: start a defender's reaction — his mover takes the step (the defenders' loop), his tree the beat. */
  function defReactOn(f: Body, r: DefReaction | null): void {
    if (!r || f.floored) return;
    f.react = r;
    const clip = reactClip(r, sideOfVector(f.char.root.rotation.y, r.dir));   // the lunge's side: the athlete's side he steps to
    if (clip) f.tree.beat(clip, { fadeSec: 0.06 });
    console.info(`[3V3-DEF] react ${r.kind}${r.tune.dist > 0 ? ` ${r.tune.dist} m` : ''}${clip ? ` → ${clip}` : ''}`);
  }

  function nearestLiveFoe(): Body | null {
    return foes.reduce<Body | null>((best, f) => f.stunSec > 0 || f.floored ? best : !best || distXZ(f.char.root.position, me.char.root.position) < distXZ(best.char.root.position, me.char.root.position) ? f : best, null);
  }
  /** lane/hoops-online SIDE BY SIDE: P2's body's controls — his pad (or the keyboard) through P1's camera (one screen, one frame of
   *  reference) once he has tipped off; the AI brain until then, and always without a P2. */
  function sbsSource(ctx: ModeContext, ai: AISource): { poll(dt: number): Intent } {
    return {
      poll: (dt: number): Intent => {
        if (!sbs?.headToHead) return ai.poll(dt);
        const i = sbs.p2Source.poll(dt);
        const f = ctx.camDirector.forwardFlat(), r = ctx.camDirector.rightFlat();
        const wx = f.x * i.moveY + r.x * i.moveX, wz = f.z * i.moveY + r.z * i.moveX;
        return { ...i, moveX: wx, moveY: -wz };
      },
    };
  }
  /** lane/hoops-online SIDE BY SIDE: P2 defending — Square held is his hand up, Triangle his block jump (the AI's reads stand down). */
  function sbsDefence(): void {
    const b = sbsBody;
    if (!b) return;
    const i = b.slot.intent;
    const can = b.stunSec === 0 && !b.floored && b.jumpAge === Infinity;
    const want = carrierId !== 'foeTeam' && can && !!i.contest;
    if (want && foeHandUp !== b) { if (foeHandUp) foeHandUp.tree.releaseHold(); foeHandUp = b; foeHandUpLeft = 60; b.tree.hold('bball_hand_up', { fadeSec: 0.1 }); }
    else if (!want && foeHandUp === b) { foeHandUp = null; foeHandUpLeft = 0; b.tree.releaseHold(); }
    if (i.jump && can) {
      if (foeHandUp === b) foeHandUp = null;
      if (foeBlocker === b) { foeBlocker = null; foeBlockAt = -1; }
      b.jumpAge = 0; b.tree.beat('bball_block_reach');
      console.info('[3V3-SBS] P2 block jump');
    }
  }
  /** D1/D3: the nearest defender's read on my load — a hand up inside range facing me, or a block jump timed to the green. */
  function aiContestLoad(atGather = true): void {
    aiReadPending = false;
    const near = nearestLiveFoe();
    if (!near) return;
    if (h2h() && near === sbsBody) return;   // lane/hoops-online SIDE BY SIDE: P2 contests with his own hands (sbsDefence)
    const dist = distXZ(near.char.root.position, me.char.root.position);
    const facing = facingCos(near.char.root.rotation.y, near.char.root.position, me.char.root.position);
    // HOOPS-DEPTH S5: out of range at the gather the read stays pending, and the nearest closeout gets it during the shot
    const read = aiShotRead(dist, facing, atGather, roll);
    if (atGather) console.info(`[3V3-DEF] ai reads my load at ${dist.toFixed(2)} m facing ${facing.toFixed(2)}: ${read}`);
    if (read === 'pending') { aiReadPending = true; return; }
    if (read === 'block') {
      // hoops-p02: timed to the release it expects, never before it could have read the shot (its reaction by tier — hoops/blocks)
      foeBlocker = near; foeBlockAt = blockDiceOn() ? Math.max(0.05, shotMeter.greenCenter01 * shotMeter.durationSec - 0.15) : aiBlockJumpAtSec(shotMeter.greenCenter01 * shotMeter.durationSec, aiReactMs(runTierNow) / 1000);
      console.info(`[3V3-DEF] ai block jump armed at ${foeBlockAt.toFixed(2)} s`);
    } else if (read === 'handUp') {
      if (foeHandUp) foeHandUp.tree.releaseHold();
      foeHandUp = near; foeHandUpLeft = shotMeter.durationSec + 0.6;
      near.tree.hold('bball_hand_up', { fadeSec: atGather ? 0.1 : 0.08 });
      console.info(`[3V3-DEF] ai hand up ${atGather ? 'at' : 'LATE, on the closeout, at'} ${dist.toFixed(2)} m`);
    } else if (!atGather) console.info(`[3V3-DEF] ai closed out to ${dist.toFixed(2)} m, no hand`);
  }
  // ── HOOPS KINETIC 3v3 (2026-09-18) ──────────────────────────────────────────────────────────────────────────────
  /** The defender's press on an arriving driver: over him, the ball stripped on the way, landing running the other way. */
  function parryVault(ctx: ModeContext): void {
    const d = driver; if (!d) return;
    const dir = d.char.root.position.subtract(me.char.root.position); dir.y = 0; dir.normalize();
    vault = { from: me.char.root.position.clone(), dir, t: 0 }; myJumpAge = 0;
    me.tree.beat('bball_block_reach');
    d.stunSec = PARRY.stunSec; d.tree.beat('bball_contact_react', { fadeSec: 0.08 });
    evoStole('me', evoId(driver)); driveStolen = true; box.steals++; swing('steal'); putHud(ctx, { momentum });   // IMPROVE (2026-10-06) #9
    mic?.say({ moment: 'game.steal', priority: 2, crowd: { moment: 'crowd.erupt', n: 2 } });   // THE MIC: over him and the ball with it
    const from = ballWorld().clone(); releaseBall(ball);
    ballSim.launch(from, dir.scale(2.2).add(new Vector3(0, 1.2, 0)));   // ahead of the vault: where I land
    kin.parries++; if (synergy.add('parry')) igniteOverdrive(ctx);
    bannerFlash(ctx, 'PARRY-VAULT — STRIPPED!'); SoundKit.play('impact', { pitch: 1.5, volume: 0.5 }); ctx.juice.hitStop(50); ctx.juice.flash('#ffffff', 60); ctx.feel?.impact?.(0.4);
    console.info('[3V3-KIN] parry-vault');
  }
  /** Running parallel to the driver at speed, the poke is a lateral strike: the ball knocked down MY line. */
  function driveBySteal(ctx: ModeContext): void {
    const d = driver; if (!d) return;
    d.stunSec = DRIVE_BY.stunSec; d.tree.beat('bball_contact_react', { fadeSec: 0.08 });
    me.tree.beat('bball_steal_reach', { fadeSec: 0.1 });
    evoStole('me', evoId(driver)); driveStolen = true; box.steals++; swing('steal'); putHud(ctx, { momentum });   // IMPROVE (2026-10-06) #9
    mic?.say({ moment: 'game.steal', priority: 2, crowd: { moment: 'crowd.ooh', n: 2 } });   // THE MIC
    const from = ballWorld().clone(); releaseBall(ball);
    const along = me.drib.vel.clone(); along.y = 0; if (along.lengthSquared() < 1e-3) along.set(0, 0, 1); along.normalize();
    ballSim.launch(from, along.scale(DRIVE_BY.knockM).add(new Vector3(0, 1.0, 0)));
    kin.driveBys++; if (synergy.add('driveBy')) igniteOverdrive(ctx);
    bannerFlash(ctx, 'DRIVE-BY STEAL!'); SoundKit.play('impact', { pitch: 1.3, volume: 0.45 }); ctx.juice.hitStop(40); ctx.feel?.impact?.(0.35);
    console.info('[3V3-KIN] drive-by steal');
  }
  /** The gauge is full: 15 s of an infinite turbo, faster mates, and a shockwave under every dunk. */
  function igniteOverdrive(ctx: ModeContext): void {
    kin.ignitions++; box.overdrives++;   // IMPROVE (2026-10-06) #9 (kin is the dev seam's, and outlives a run)
    putHud(ctx, { banner: 'SYNERGY OVERDRIVE!', synergy: 0, overdrive: SYNERGY.overdriveSec }); bannerClearLater(ctx, 1100);
    SoundKit.play('crowdCheer', { volume: 0.6 }); ctx.juice.flash('#fbbf24', 90); ctx.juice.hitStop(60); ctx.feel?.impact?.(0.5); ctx.camDirector.pulse(0.6, 0.5);
    // THE MIC: the stands at once; the booth after the call for the play that filled the gauge (it ignites inside that play)
    mic?.crowd('crowd.erupt', 2); mic?.then({ moment: 'game.overdrive', priority: 2 });
    console.info('[3V3-KIN] synergy overdrive');
  }
  /** An overdrive dunk lands a SHOCKWAVE: every rival near the rim is put on the floor. */
  function shockwave(ctx: ModeContext): void {
    const hit = shockVictims(RIM_FLOOR, foes.map((f) => f.char.root.position));
    for (const i of hit) { const f = foes[i]; if (f.floored) continue; f.stunSec = SYNERGY.shockStunSec; f.tree.beat('bball_contact_react', { fadeSec: 0.08 }); }
    if (!hit.length) return;
    kin.shocks++; EffectsKit.burst(ctx.scene, RIM_FLOOR.clone(), 'dust'); bannerFlash(ctx, 'SHOCKWAVE!', 700); ctx.juice.shake(0.12, 160);
    console.info(`[3V3-KIN] shockwave: ${hit.length} down`);
  }

  /** D1: BLOCKED at the release — the ball knocked loose from my hand, low, back the way it came. */
  function blockedShot(ctx: ModeContext, by: Body, hitVel: Vector3 | null = null): void {   // hoops-p02: `hitVel` — the ball off his hand (hoops/blocks deflect)
    const from = ball.getAbsolutePosition().clone(); releaseBall(ball);
    const away = me.char.root.position.subtract(by.char.root.position); away.y = 0; away.normalize();
    ballSim.launch(from, hitVel ?? away.scale(2.2).add(new Vector3((Math.random() - 0.5) * 1.5, 1.0, 0)));
    gather = null; me.shotWin = 'release'; me.shotSec = 0;
    if (finish) finish.released = true; else me.tree.beat('bball_follow_through', { fadeSec: 0.2 });
    SoundKit.play('impact', { pitch: 0.75, volume: 0.55 }); SoundKit.play('crowdGroan', { volume: 0.4 });
    ctx.feel?.impact?.(0.4); ctx.juice.shake(0.08, 100);
    putHud(ctx, { shotType: '', shotMeterT: 0, banner: by.jumpAge <= HAND_UP_SEC ? 'BLOCKED!' : 'BLOCKED — HAND IN THE SHOT!' });
    mic?.say({ moment: 'game.blocked', priority: 2, crowd: { moment: 'crowd.heckle', n: 1 } }); micTalk(by, 'player.trash.stop'); micSlump();   // THE MIC
    evoBlocked(evoId(by), 'me');   // lane/hoops-powers
    swing(heroSwing({ play: 'block', by: 'foe', on: 'me' })); putHud(ctx, { momentum });   // my shot sent back: 1v1's miss (it reported nothing)
    bannerClearLater(ctx, 900);
    console.info('[3V3-DEF] blocked at the release');
    startBoxOut('mine');
    if (shouldSwatStartLiveBoard(true)) { board = { age: 0, contestedCalled: false, shooter: 'me' }; } else { later(900, () => boardAfterMiss(ctx, 'me')); }
  }
  /** D2: a defender takes the ball — knocked LOOSE from my hand toward him, the reach on him; the possession follows once it
   *  settles (it used to warp straight to the rival's possession). */
  function stripBall(ctx: ModeContext, by: Body, banner: string): void {
    if (whistle.dead) return;   // lane/rig-bar-whistle
    SoundKit.play('impact', { pitch: 1.2, volume: 0.35 });
    by.tree.beat('bball_steal_reach', { fadeSec: 0.14 });
    parkCarries();
    const from = ball.getAbsolutePosition().clone(); releaseBall(ball);
    const toFoe = by.char.root.position.subtract(me.char.root.position); toFoe.y = 0; toFoe.normalize();
    ballSim.launch(from, toFoe.scale(1.6).add(new Vector3(0, 1.2, 0)));
    putHud(ctx, { banner }); bannerClearLater(ctx, 900);
    mic?.say({ moment: 'game.stolen', crowd: { moment: 'crowd.groan', n: 1 } }); micTalk(by, 'player.trash.stop'); micSlump();   // THE MIC
    evoStole(evoId(by), String(carrierId));   // lane/hoops-powers
    swing(heroSwing({ play: 'steal', by: 'foe', on: carrierId === 'me' ? 'me' : 'mate' })); putHud(ctx, { momentum });   // taken off ME: a turnover (it reported nothing); off a mate, not my meter
    console.info(`[3V3-DEF] strip by the ai: ${banner}`);
    later(750, () => void opponentPossession(ctx));
  }
  /** H2 leftovers: THEIR PUTBACK SLAM — their possession from the catch at the iron (opponentPossession's own set-up, no drive), straight
   *  into driverDunk's flight with the putback slam. */
  function foePutbackSlam(ctx: ModeContext, body: Body): void {
    if (ended) return;
    possessionToken++;
    goaltendCalled = false; foeShotScored = false; carrierId = 'foeTeam'; myJumpAge = Infinity; foeShotBlocked = false; mateShooting = false; foeShotPoints = 2;
    parkCarries();
    gatherBallToHand(ball, body.char.skeleton, carries.get(body)?.handBone ?? hoopsHand(body.char));
    driver = body; driveK = 0; driveStolen = false; bumpAge = Infinity; driverDribbling = false;
    void driverDunk(ctx, body, PUTBACK_DUNK);
  }
  /** D1: the rival THROWS IT DOWN an open lane — a real flight I can SWAT with a timed jump inside range while he is in the
   *  air; a body in his path is bumped, and floored if he finishes through it. */
  function driverDunk(ctx: ModeContext, shooter: Body, force?: HoopsDunk): Promise<void> {   // H2 leftovers: `force` — the putback slam
    return new Promise<void>((done) => {
      const tok = possessionToken;
      const toDunkHandD = dunkHandPass(ball, shooter.char.skeleton);   // DUNK MOTION phase 11: his dunking hand too
      const from = shooter.char.root.position.clone();
      const landing = new Vector3(RIM.x, 0, RIM.z + DRIVE_DUNK.landAheadZ);
      const meDist = distXZ(me.char.root.position, shooter.char.root.position);
      const inLane = meDist < 1.5 && meStunSec === 0 && !meFloored;
      const c = contestDrive(from, landing, meStunSec > 0 || meFloored ? null : me.char.root.position, me.drib.vel, inLane ? 'poster' : 'dunk');
      if (c.bumpK !== null) c.bumpK = driveDunkKFor(c.bumpK, from, RIM, landing, DRIVE_DUNK.resolveK);   // DUNK-FANATIC: the bump on the flight's clock (the eased approach reaches his spot early)
      // PASS-1: the dunk's contest (half his distance read + my grounded hand + a fresh jump) from hoops/shotReport ('threeRivalDunk'), moved verbatim
      const contest = shotReport({ site: 'threeRivalDunk', shooter: shooter.char.root.position, defender: me.char.root.position,
        ground: { dist: meDist, facingCos: facingCos(me.char.root.rotation.y, me.char.root.position, shooter.char.root.position), handUp: meHandUp }, jumpAge: myJumpAge }).contest;
      const dunkVF = dunkVerdict(RIM, from, contestedPct(c.pct, contest), contest); let made = dunkVF.made;   // lane/hoops-shot-core: the RING decides the dunk (RimForAll), the rate kept — was `Math.random() < pct`
      let swatted = false, bumped = false, resolved = false;
      // the rival dunks out of the same book. His showtime gate is the INVERSE of my momentum: when the game is
      // getting away from me is exactly when he starts throwing 360s, which is what a run feels like from the
      // wrong end of it.
      const theirDir = shooter.vel.clone(); theirDir.y = 0;
      // A CLOCKED DRIVE HAS NO VELOCITY VECTOR to speak of (0–1.4 m/s as a by-product), so every rival dunk here was
      // the picker's standing-start answer — POWER SLAM, ten times in ten (measured). The drive's nominal speed is
      // what he actually arrived at; the vocabulary opens on it the way it does for the 1v1 rival.
      const theirSpeed = Math.max(theirDir.length(), driveMps);
      if (theirDir.lengthSquared() < 1e-4) { const d = RIM_FLOOR.subtract(shooter.char.root.position); d.y = 0; if (d.lengthSquared() > 1e-4) theirDir.copyFrom(d.normalize()); }
      const toRimT = RIM_FLOOR.subtract(shooter.char.root.position); toRimT.y = 0;
      const theirLateral = theirSpeed > 0.1 && toRimT.lengthSquared() > 1e-4
        ? Math.min(1, Math.abs(theirDir.x * toRimT.normalize().z - theirDir.z * toRimT.x) / theirSpeed)
        : 0;
      const theirDunk = force ?? pickHoopsDunk({
        speed: theirSpeed, lateral01: theirLateral, contest01: contest,
        poster: inLane, momentum01: 1 - mbus.score01, roll,
      });
      shooter.tree.beat(theirDunk.clip, { holdEnd: true, speedRatio: dunkSpeedRatio(theirDunk, DRIVE_DUNK.flightMs / 1000) });
      console.info(`[3V3-DUNK] rival ${theirDunk.label} (${theirDunk.clip}) speed ${theirSpeed.toFixed(1)}`);
      startBoxOut('theirs');
      SoundKit.play('whoosh', { pitch: 0.85 });
      console.info(`[3V3-DEF] rival dunk ${inLane ? 'poster' : 'open'} contest ${contest.toFixed(2)} pct ${contestedPct(c.pct, contest).toFixed(2)} bumpK ${c.bumpK === null ? 'none' : c.bumpK.toFixed(2)} dist ${distXZ(me.char.root.position, shooter.char.root.position).toFixed(2)} jumpAge ${myJumpAge === Infinity ? 'none' : myJumpAge.toFixed(2)}`);   // suite pass: where WAS the defender when the flight started
      let flightMs = 0, handShift = 0, freezeMs = 0, slowMs = 0;
      // IMPROVE (2026-10-06) #4: stepped from update() (foeFlightTick), on real ms between updates — a pause holds his flight in the air
      foeFlightTick = (realMs: number): void => {
        if (possessionToken !== tok) { foeFlightTick = null; foeDunkFlight = null; foeReaches.get(shooter)?.set(0); done(); return; }
        const fdt = realMs / 1000;
        let scale = 1;
        if (freezeMs > 0) { freezeMs -= realMs; scale = 0; }
        else if (slowMs > 0) { slowMs -= realMs; scale = BUMP_SLOW; }
        flightMs += realMs * scale;
        toDunkHandD(flightMs / 1000);
        const k = Math.min(1, flightMs / DRIVE_DUNK.flightMs);
        { if (ball.parent && k <= DRIVE_DUNK.resolveK) handShift = stepShift(handShift, handShiftTarget(handForward(from, RIM, shooter.char.root.position, slamPlayBall(ball)?.at ?? dunkBallAt(ball, false)), k, DRIVE_DUNK.resolveK)); const p = driveDunkPos(from, RIM, { x: RIM.x, z: RIM.z + DRIVE_DUNK.landAheadZ }, k, DRIVE_DUNK.resolveK, handShift); shooter.char.root.position.x = p.x; shooter.char.root.position.z = p.z; }   // DUNK-FANATIC
        shooter.char.root.position.y = driveDunkY(k);
        shooter.char.root.rotation.y = slewYaw(shooter.char.root.rotation.y, flightYaw(from, shooter.char.root.position, RIM) + (theirDunk.reverse ? Math.PI : 0), FACE_RIM_RATE * (theirDunk.reverse ? 2 : 1), fdt);
        foeDunkFlight = { k, made: resolved ? made && !swatted : null };
        foeReaches.get(shooter)?.fly(k, false, false); foeReaches.get(shooter)?.set(rimReachWeight(k, DRIVE_DUNK.resolveK, swatted));   // hoops.slamReach
        // hoops-p02: in the hand read, my hand ON his ball this frame (hoops/blocks), between the takeoff and the resolve
        const mySwat = blockDiceOn() ? null : k >= SWAT_K_FROM && k <= SWAT_K_TO && handOnBall(meBlocker(), dunkBall());
        if (!swatted && !resolved && (mySwat ?? jumpSwats(k, myJumpAge, Math.min(distXZ(me.char.root.position, shooter.char.root.position), distXZ(me.char.root.position, ball.getAbsolutePosition()))))) {
          swatted = true; made = false; box.blocks++; evoBlocked('me', evoId(shooter));   // IMPROVE (2026-10-06) #9   // lane/hoops-powers
          const at = ball.getAbsolutePosition().clone(), met = slamReach() ? dunkBall().clone() : at; releaseBall(ball);
          const away = shooter.char.root.position.subtract(me.char.root.position); away.y = 0; away.normalize();
          ballSim.launch(at, mySwat ? vec3(deflect(meBlocker(), met)) : away.scale(-2.5).add(new Vector3((Math.random() - 0.5) * 2, 1.5, 0)));   // hoops-p02: where my hand hit it
          SoundKit.play('impact', { pitch: 0.7, volume: 0.6 }); SoundKit.play('crowdCheer', { volume: 0.7 });
          ctx.feel?.impact?.(0.5); ctx.juice.hitStop(50); ctx.juice.shake(0.1, 120);
          EffectsKit.burst(ctx.scene, at, 'sparks');
          putHud(ctx, { banner: 'REJECTED AT THE RIM!' });
          mic?.say({ moment: 'game.block', priority: 3, side: 0.5, crowd: { moment: 'crowd.erupt', n: 3 } });   // THE MIC: a swat on his dunk, the call before the gauge's
          swing(heroSwing({ play: 'block', by: 'me', on: 'foe' })); putHud(ctx, { momentum });   // MY block: it reported nothing
          if (synergy.add('block')) igniteOverdrive(ctx);
          shooter.tree.beat('bball_contact_react', { fadeSec: 0.06, holdEnd: true }); ctx.camDirector.pulse(0.8, 0.5);   // DUNK-FANATIC: he takes the hit in the air
          console.info(`[3V3-DEF] swat at k ${k.toFixed(2)} jumpAge ${myJumpAge.toFixed(2)}`);
        }
        if (!bumped && !swatted && c.bumpK !== null && k >= c.bumpK) {
          bumped = true; freezeMs = 45; slowMs = BUMP_SLOW_SEC * 1000;
          ctx.juice.hitStop(45); ctx.juice.shake(0.08, 110); ctx.feel?.impact?.(0.3);
          SoundKit.play('impact', { pitch: 0.95, volume: 0.55 });
          if (made && inLane) { meStunSec = 1.4; meFloored = true; meHandUp = false; me.tree.beat(SPORT_CLIP.karateKnockdown, { settleTo: { clip: 'karate_floor_hold' } }); SoundKit.play('thud', { volume: 0.8 }); }
          else if (!meFloored && meStunSec === 0) { meStunSec = 0.3; meHandUp = false; me.tree.beat('bball_contact_react', { fadeSec: 0.06 }); }
          me.char.root.position.addInPlace(bumpShove(c).scale(0.16));
          console.info(`[3V3-DEF] rival dunk bump strength ${c.strength01.toFixed(2)} floorMe ${made && inLane}`);
        }
        if (posterVictim && k >= POSTER_RELEASE_K) posterVictimRelease(ctx);
      if (!resolved && !swatted && k >= DRIVE_DUNK.resolveK) {
          resolved = true;
          const releasePos = dunkBallAt(ball, false).clone(); releaseBall(ball);
          if (made) dunkFlush = { releasePos, since: 0, kind: inLane ? 'poster' : 'dunk' };
          else { missClank(ctx); ballSim.launch(releasePos, dunkMissVelocity(dunkVF, from, RIM)); }   // lane/hoops-shot-core: the miss bounces off the iron where the ring's error put it
        }
        if (k < 1) return;
        foeFlightTick = null;   // IMPROVE (2026-10-06) #4
        foeReaches.get(shooter)?.set(0); foeDunkFlight = null; driver = null;
        shooter.tree.beat(SPORT_CLIP.dunkLandCrouch, { fadeSec: 0.08 });
        if (made && whistle.waves('foe')) { bannerFlash(ctx, 'NO BASKET', 900); console.info('[3V3-REF] no basket: the whistle came first'); done(); return; }
        if (made) {
          whistle.basket(); foeScore += 2; foeShotScored = true; foeScore += evoCardBonus(2, true); evoScored(evoId(shooter), 'dunk');   // lane/hoops-powers
          SoundKit.play('score', { pitch: 0.9 }); SoundKit.play('crowdGroan', { volume: 0.5 });
          contactPunch(ctx);
          EffectsKit.burst(ctx.scene, RIM, 'net');
          putHud(ctx, { foeScore, banner: inLane ? 'POSTERIZED — THEY THREW IT DOWN ON YOU' : 'THEY THREW IT DOWN' });
          bannerClearLater(ctx, 1000);   // IMPROVE (2026-10-06) #7 #10: the clear on the mode's clock; the hint follows the state (tickHint)
          // THE MIC: their slam (on me, the stands go up for it anyway); the dunker chirps now and then
          micTheirs({ moment: 'game.rival.dunk', priority: 2, crowd: { moment: inLane ? 'crowd.erupt' : 'crowd.ooh', n: 2 } }, shooter);
          if (foeScore >= TARGET_SCORE) { ended = true; SoundKit.play('whistle'); micEnd('LOSS'); ctx.end('LOSS', myScore, endStats()); done(); return; }
          later(meFloored ? 1600 : 1000, () => resetPossession(true));
        } else {
          if (!swatted) { SoundKit.play('miss'); putHud(ctx, { banner: 'THEY RATTLED IT OUT' }); mic?.crowd('crowd.cheer', 1); }   // THE MIC: the stands like the stop
          bannerClearLater(ctx, 900);   // IMPROVE (2026-10-06) #7 #10: the clear on the mode's clock; the hint follows the state (tickHint)
          if (shouldSwatStartLiveBoard(swatted)) { board = { age: 0, contestedCalled: false, shooter: 'foe' }; } else { later(900, () => boardAfterMiss(ctx, 'foe')); }
        }
        done();
      };
    });
  }
  /** M2: a hard / foul contact on the floor between two bodies (the momentum exchange already happened in resolveBodyContact). */
  function onBodyContact(ctx: ModeContext, attacker: Body, victim: Body, closing: number, attackerSpeed: number, severity: 'hard' | 'foul'): void {
    const mine = attacker === me || victim === me;
    if (severity === 'foul' && victim === me && finish && isFoe(attacker) && !finishFoul) {
      // fouled IN THE AIR on a finish: the attempt plays out — a make is an and-one, a miss the ball back
      finishFoul = true; SoundKit.play('whistle');
      bannerFlash(ctx, 'FOUL!', 400);
      console.info(`[3V3-CONTACT] foul in the air (${closing.toFixed(1)} m/s) — and-one pending`);
      return;
    }
    if (closing < HARD_CONTACT_SPEED || !mine) return;   // AI-on-AI bumps exchange momentum silently — the read is the one I feel
    const onBall = carrierId === 'me' && !shooting && !finish && !dunking && !passFlight.active;
    if (severity === 'foul' && onBall && attacker === me && attackerSpeed >= FOUL_CLOSING_SPEED && isFoe(victim) && victim.stunSec === 0 && victim.vel.length() < 1.0) {
      // a sprint THROUGH a set defender is a CHARGE (a foul-speed contact on offense was never read)
      SoundKit.play('whistle');
      bannerFlash(ctx, 'CHARGE — THEIR BALL', 1000);
      mic?.say({ moment: 'game.foul' }); micSlump();   // THE MIC: the whistle
      swing('turnover'); putHud(ctx, { momentum });   // 1v1's charge: I ran through a set body and lost it (it reported nothing)
      console.info(`[3V3-CONTACT] charge ${closing.toFixed(1)} m/s into a set body`);
      void opponentPossession(ctx);
      return;
    }
    // D2: any hard / foul contact with the handler opens the strip window — mine on defense (the poke connects inside it),
    // the AI's on my possession (a set defender I bump strips me on his roll)
    if (carrierId === 'foeTeam' && driver && (attacker === driver || victim === driver) && (attacker === me || victim === me) && myBumpOpens(attacker === driver)) bumpAge = 0;   // hoops-play: he ran into me (knob hoops.myStripHandOn; off = any contact)
    if (severity === 'hard' && onBall && attacker === me && attackerSpeed >= 4.0 && performance.now() - lastBumpStripAt > 2500 && (lastBumpStripAt = performance.now()) > 0 && isFoe(victim) && victim.stunSec === 0 && !victim.floored
      // hoops-p02: on the bump his hand still has to GET to the ball (hoops/steals: reach and my body's shield; the palm loose); the roll behind hoops.stealDiceOn
      && (stealDiceOn() ? aiBumpStrips(victim.vel.length() < 1.0, facingCos(victim.char.root.rotation.y, victim.char.root.position, me.char.root.position), roll)
        : victim.vel.length() < 1.0 && facingCos(victim.char.root.rotation.y, victim.char.root.position, me.char.root.position) >= HAND_UP_FACING_COS && aiStripLands(victim.char.root.position, me.char.root.position, ballWorld(), true).lands)) {
      stripBall(ctx, victim, 'STRIPPED ON THE BUMP!');
      return;
    }
    // HOOPS-MOVE-KIT-B M6: he did not take it — a drive that MEETS a body still in front of it spins off him
    // a body met at speed ARMS the spin (the stick swung across throws it) — never with the shot trigger already down: a
    // committed squeeze is a shot, not a pivot
    if (onBall && !spin && spinCooldown <= 0 && me.slot.intent.actionHeld <= 0.02 && (attacker === me || victim === me)) {
      const other = attacker === me ? victim : attacker;
      if (isFoe(other) && spinOffContact(me.drib.vel, me.char.root.position, me.char.root.rotation.y, other.char.root.position)) spinArmed = SPIN_ARM_SEC;
    }
    if (severity === 'foul' && onBall && victim === me && isFoe(attacker) && attackerSpeed >= FOUL_CLOSING_SPEED && !whistle.dead && !whistle.scored) {
      // a defender running THROUGH the handler at foul speed — the ball back
      SoundKit.play('whistle');
      bannerFlash(ctx, 'FOUL ON THE DEFENDER — BALL BACK', 1000);
      mic?.say({ moment: 'game.foul' });   // THE MIC: the whistle
      console.info(`[3V3-CONTACT] foul ${closing.toFixed(1)} m/s by the defender`);
      handOver(600, 'foe', () => resetPossession(true));
      return;
    }
    // the hit reads on the body that took it; never a floored / stunned one, never a body inside a held beat (a react cut a held
    // follow-through, measured on 1v1), never me while I shoot or finish
    let react = false;
    const varied = resolveContactReaction(attacker.char.root.position, victim.char.root.position, victim.char.root.rotation.y, closing, HARD_CONTACT_SPEED);
    const reactClip = varied ? varied.baseClip : 'bball_contact_react';
    if (victim !== me && victim.stunSec === 0 && !victim.floored && !victim.tree.busy) { victim.tree.beat(reactClip, { fadeSec: 0.06 }); contactReacts.get(victim)?.trigger(varied); react = true; }
    else if (victim === me && !shooting && !finish && !dunking && !gather && me.shotWin === 'none' && !me.tree.busy) { me.tree.beat(reactClip, { fadeSec: 0.06 }); contactReacts.get(me)?.trigger(varied); react = true; }
    if (mine) { SoundKit.play('impact', { pitch: 1.0, volume: 0.3 }); ctx.feel?.impact?.(0.25); ctx.juice.shake(0.05, 80); }
    console.info(`[3V3-CONTACT] hard ${attacker === me ? 'me' : isFoe(attacker) ? 'foe' : 'mate'} → ${victim === me ? 'me' : isFoe(victim) ? 'foe' : 'mate'} ${closing.toFixed(1)} m/s react ${react}`);
  }

  // ── A+ P0 CONTACT-lite (PM brief THREEVTHREE-A-PLUS-P0, 2026-09-06; mirrors 1v1's ade7c3f) ─────────────────────
  // The dunk contest's CONTACT orchestra is the ceiling; 3v3 takes the lite cut: one make punch, one miss clank.
  // No hang slowMo (3v3 has no hang latch), no FOV gather, no land settle, no trail phases.
  /** The dunk make's flush frame: hit-stop, shake, white-gold flash, ONE slam thud, and the hoop answers. Latched once per attempt. */
  function contactPunch(ctx: ModeContext): void {
    if (contactLatch) return;
    contactLatch = true;
    ctx.juice.hitStop(70);
    ctx.juice.shake(0.12, 140);
    ctx.juice.flash('#fff6dd', 120);
    SoundKit.play('impact', { pitch: 0.7, volume: 0.8 });
    hoopJuice?.punch();
    console.info('[3V3-JUICE] dunk contact punch');
  }
  /** The dunk miss / stuff: a light metallic clank with a small feel hit — never the make's punch, never HoopJuice. */
  function missClank(ctx: ModeContext): void {
    hoopJuice?.graze();   // hoops detail pass: the miss rattles the iron and the net (no flash)
    ctx.feel?.impact?.(0.4);
    SoundKit.play('impact', { pitch: 1.35, volume: 0.45 });
    console.info('[3V3-JUICE] dunk miss clank');
  }

  // ── THE MIC (2026-09-24) ─────────────────────────────────────────────────────────────────────────────────────────
  /** A body's voice on the floor (the players map): mate0 / mate1, foe0..foe2; the hero has none. */
  function micWho(b: Body | null): string | undefined {
    if (!b || b === me) return undefined;
    const fi = foes.indexOf(b);
    return fi >= 0 ? `foe${fi}` : mates.includes(b) ? `mate${mates.indexOf(b)}` : undefined;
  }
  /** A player's word after the booth's call — occasional, so the floor talks without it becoming spam. */
  function micTalk(b: Body | null, moment: string, chance = 0.4): void {
    const who = micWho(b);
    if (who && Math.random() < chance) mic?.then({ who, moment });
  }
  /** Every frame: the mic's clock, the welcome on the first live frame, and now and then an open mate calling for it. No
   *  filler and no idle crowd: the game clock never stops, so a run has no dead time to fill. */
  function micTick(ctx: ModeContext): void {
    if (!mic) return;
    mic.update();
    mic.score(myScore, foeScore, TARGET_SCORE, timeLeft);   // lane/hoops-sound: the booth and the court music read the score and the clock
    if (!micOpened && ctx.phase() === 'playing') {
      // the welcome to this court, then what the run is (to 21, a 90 s clock: said on a 90 s game only, hoops-flow) — once the voices are in (the 1v1's gate: a call
      // made before the banks land is let go), and not at all if they arrive after the run is under way. PRIORITY 1: the ball
      // is live on this frame and the welcome runs ~9 s, so at priority 2 it swallowed every priority-2 call under it (the
      // opening dunk, three, steal, block — equal priority is only queued inside the last 1.2 s); now a real play cuts in.
      micLiveAt ??= performance.now();
      if (mic.ready) {
        micOpened = true;
        mic.say({ moment: 'intro.court', priority: 1, crowd: { moment: 'crowd.hype', n: 2 } });
        if (introNamesClock(gameSec)) mic.then({ moment: 'game.intro.threes', priority: 1 });   // hoops-flow: its recorded lines say "ninety seconds" — only on a 90 s game
        micMateAt = performance.now() + 15000;   // the mates let the welcome finish
      } else if (performance.now() - micLiveAt > 6000) micOpened = true;
    }
    if (carrierId === 'me' && !shooting && !mateShooting && !dunking && !passFlight.active && !board && performance.now() >= micMateAt) {
      micMateAt = performance.now() + 5000 + Math.random() * 4000;
      const open = mates.findIndex((m) => Math.min(...foes.map((f) => distXZ(f.char.root.position, m.char.root.position))) > 3);
      if (open >= 0 && Math.random() < 0.4) mic.say({ who: `mate${open}`, moment: 'player.callball' });
    }
  }
  /** My team scored: the call and the stands, the run, game point, and a word from the man it went past. The winning bucket
   *  is micEnd's (at the end site, before ctx.end), so it skips the ordinary call. `ev` null = counted, not called. */
  function micOurs(ev: MicEvent | null, beaten: Body | null = null): void {
    if (!mic) return;
    micRunUs++; micCold = 0;
    if (myScore >= TARGET_SCORE) return;
    if (ev) mic.say(ev);
    micTalk(beaten, 'player.beaten');
    if (micRunUs === 3 || micRunUs === 6) mic.then({ moment: 'game.run', priority: 2, crowd: { moment: 'crowd.cheer', n: 2 } });
    micGamePoint();
  }
  /** They scored: the call, the run broken, their game point, and the scorer's chirp. Their winner is micEnd's. */
  function micTheirs(ev: MicEvent, shooter: Body | null): void {
    if (!mic) return;
    micRunUs = 0;
    if (foeScore >= TARGET_SCORE) return;
    mic.say(ev);
    micTalk(shooter, 'player.trash.score');
    micGamePoint();
  }
  /** One bucket from 21 (a two wins it; the other side only ever scores twos), once per side. */
  function micGamePoint(): void {
    if (!micPointUs && myScore >= TARGET_SCORE - 2 && myScore < TARGET_SCORE) { micPointUs = true; mic?.then({ moment: 'game.point', tags: ['side:us'], priority: 2, crowd: { moment: 'crowd.hype', n: 2 } }); }
    if (!micPointThem && foeScore >= TARGET_SCORE - 2 && foeScore < TARGET_SCORE) { micPointThem = true; mic?.then({ moment: 'game.point', tags: ['side:them'], priority: 2 }); }
  }
  /** A bad stretch of mine (a miss, a turnover): the third in a row is called once, until the next bucket. The meter's own
   *  'cold' is only its decay, which is not a slump. */
  function micSlump(): void { if (++micCold === 3) mic?.then({ moment: 'momentum.cold', priority: 1 }); }
  /** The Game-Breaker meter climbing (only a climb). It fires inside the play that raised it, so it follows that play's call. */
  function micTier(tier: MomentumTier, prev: MomentumTier): void {
    const rank: Record<MomentumTier, number> = { cold: 0, warming: 1, hot: 2, on_fire: 3 };
    // not inside my dunk's flight: a poster's own climb (the victim's fall, mid-flight) is drowned by the poster call anyway (the
    // AI's swat of it used to report swing('block') here, a wrong-side climb; it is my turnover at feet-down now, a fall)
    if (!mic || ended || dunking || rank[tier] <= rank[prev]) return;
    // every tier, not just warming: the meter decays 2.2/s, so a hot stretch dips under 45 and a steal puts it back — "he's hot"
    // on every re-cross was the same call every ~10 s (the 1v1's 20 s per moment)
    const moment = tier === 'on_fire' ? 'momentum.fire' : tier === 'hot' ? 'momentum.hot' : 'momentum.warming';
    const t = performance.now() / 1000;
    if (t - (micTierAt[moment] ?? -Infinity) < 20) return;
    micTierAt[moment] = t;
    mic.then(moment === 'momentum.fire' ? { moment, priority: 2, side: 0.4, crowd: { moment: 'crowd.erupt', n: 2 } } : { moment, priority: 1 });
  }
  /** The result, at every end site BEFORE ctx.end: the harness stops ticking the mode in that frame, so this is the last call
   *  (a sidekick answer or an outro would wait on a tick that never comes); the audio plays on after the end. */
  function micEnd(verdict: 'WIN' | 'LOSS' | 'DRAW'): void {
    if (!mic) return;
    mic.release(); mic.hush();   // a buzzer inside my dunk's flight must not be held
    mic.score(myScore, foeScore, TARGET_SCORE, timeLeft);   // lane/hoops-sound: the final score, before the result is called
    mic.say(verdict === 'WIN' ? { moment: 'game.win', priority: 3, crowd: { moment: 'crowd.erupt', n: 3 } }
      : verdict === 'LOSS' ? { moment: 'game.loss', priority: 3, crowd: { moment: 'crowd.groan', n: 2 } }
      : { moment: 'game.draw', priority: 3, crowd: { moment: 'crowd.ooh', n: 2 } });
    // the last word: park it. The dunk flight, the rival's drive and his dunk run on onBeforeRender (and the drive's await), which
    // the harness keeps rendering after ctx.end — a flight landing after the buzzer still fired its crowd and queued its calls, and
    // one that reached 21 (my dunk, or his make after the drive's await) ran micEnd again: the buzzer's verdict hushed for another
    micParked = mic; mic = null;
  }

  // ── IMPROVE (2026-10-06) #1: THE SWING ────────────────────────────────────────────────────────────────────────────────
  /** The cut-off driver kicks it to the open man: the ball flies (a chest pass led to where the receiver is going), the ring goes to
   *  the receiver, and update() steps it (foeSwingTick). */
  function throwSwing(ctx: ModeContext, from: Body, to: Body): void {
    foeSwings++;
    driver = null; driveK = 0; driverDribbling = false;
    parkCarries();
    const start = ball.getAbsolutePosition().clone(); releaseBall(ball);
    foePass.start(start, leadPoint(start, to.char.root.position, to.vel, PASS_SPEED.chest).add(new Vector3(0, 1.2, 0)), 'chest', 1); passBody(from.tree, 'chest');
    foePassFrom = from; foePassTo = to; foePassTok = possessionToken; foePassAge = 0;
    SoundKit.play('uiTick', { pitch: 1.3, volume: 0.35 });
    ctx.juice.callout('THE SWING — CLOSE OUT', MARK_COLOR.driver, 520);
    console.info(`[3V3-DEF] the swing: foe${foes.indexOf(from)} cut off → foe${foes.indexOf(to)} (open ${openness(to.char.root.position, allyPositions()).toFixed(1)} m, swing ${foeSwings}/${knobs.maxPasses})`);
  }
  /** Every update while their swing is in the air: a body of mine on its line picks it off (SWING_PICK_M, planar — the ball flies at
   *  chest height — once it is out of the passer's hands); caught, the receiver carries the possession on. */
  function foeSwingTick(ctx: ModeContext, dt: number): void {
    if (!foePass.active) return;
    if (possessionToken !== foePassTok || carrierId !== 'foeTeam') { foePass.active = false; foePassTo = null; foePassFrom = null; return; }
    foePassAge += dt;
    if (foePassAge > 0.12) {
      for (let i = 0; i < 1 + mates.length; i++) {
        const b = bodiesAll[i];
        const down = b === me ? meStunSec > 0 || meFloored : b.stunSec > 0 || b.floored;
        if (!down && Math.hypot(b.char.root.position.x - ball.position.x, b.char.root.position.z - ball.position.z) / evoC.passPickK(evoId(foePassFrom)) < SWING_PICK_M) { pickSwing(ctx, b); return; }   // lane/hoops-powers: HIVE LINK's pass is harder to jump
      }
    }
    if (!foePass.step(dt, ball.position)) return;
    const to = foePassTo; if (to) { evoC.passDone(1); evoFoeAssist = evoId(foePassFrom); }   // lane/hoops-powers: MOVE THE BALL, the assist's man
    foePassTo = null; foePassFrom = null;
    if (to) void opponentPossession(ctx, { receiver: to });
  }
  /** hoops-p03: one of their handlers' kit moves on his body — the handle renderer (no decision, no impulse: the planner moves him); a
   *  crossing move's ball path runs on his carry (the poke's read, hoops/steals driveStrip). `side` is the lane-frame side (+ = the right of
   *  his line to the rim). */
  function foeMoveBeat(b: Body, move: KitMove, side: 1 | -1): void {
    const mv = KIT_RENDER[move]; if (!mv) return;
    const p = b.char.root.position; const dir = new Vector3(RIM.x - p.x, 0, RIM.z - p.z); if (dir.lengthSquared() < 1e-6) return; dir.normalize();
    const hint = bodySide(dir, new Vector3(-dir.z * side, 0, dir.x * side));
    requestMove({ carry: carries.get(b) ?? null, beat: (clip, o) => b.tree.beat(clip, o) }, { move: mv, hint, decide: { kind: 'none' }, clip: mv === 'spin' ? 'bball_spin' : undefined, fadeSec: 0.12, speedRatio: 1, path: crossesHand(move) ? undefined : false });
  }
  /** My team reads the swing: the ball into the picker's hands, the stop called, and the ball ours from the check. */
  function pickSwing(ctx: ModeContext, by: Body): void {
    evoStole(evoId(by), evoId(foePassFrom));   // lane/hoops-powers
    foePass.active = false; foePassTo = null; foePassFrom = null;
    gatherBallToHand(ball, by.char.skeleton, carries.get(by)?.handBone ?? hoopsHand(by.char));
    by.tree.beat('bball_catch', { fadeSec: 0.05 });
    if (by === me) { box.steals++; swing('steal'); putHud(ctx, { momentum }); }   // a mate's pick is the team's (the gauge), not my meter's
    if (synergy.add('steal')) igniteOverdrive(ctx);
    SoundKit.play('impact', { pitch: 1.3, volume: 0.4 }); SoundKit.play('crowdCheer', { volume: 0.5 });
    bannerFlash(ctx, by === me ? 'PICKED OFF THE SWING!' : 'YOUR MATE JUMPS THE SWING!', 900);
    mic?.say({ moment: 'game.steal', priority: 2, crowd: { moment: 'crowd.cheer', n: 2 } });
    console.info(`[3V3-DEF] swing picked off by ${by === me ? 'me' : `mate${mates.indexOf(by)}`}`);
    later(550, () => resetPossession(true));
  }
  /** NB-3 (lane/hoops-overtime): level at the horn — OVERTIME. The horn re-arms on a fresh game clock, the banner says the rule, and the
   *  next possession is a fresh check (OVERTIME_BALL), which also restarts ELITE's shot clock (it reads the possession token). */
  function startOvertime(ctx: ModeContext): void {
    overtimes++; buzzer = false; timeLeft = overtimeSec();
    otBannerHold = 0; bannerFlash(ctx, overtimes > 1 ? `${periodLabel(overtimes)} — NEXT BUCKET WINS` : OVERTIME_BANNER, OVERTIME_BANNER_MS);
    otBannerHold = modeClock + OVERTIME_BANNER_MS / 1000;
    putHud(ctx, { time: Math.ceil(timeLeft), period: periodLabel(overtimes) });
    mic?.crowd('crowd.hype', 2);   // the stands feel it (audio only: no momentum report, so no shot odds move)
    console.info(`[3V3-RULES] overtime ${overtimes} at ${myScore}–${foeScore}: next bucket wins (${timeLeft}s, ${OVERTIME_BALL === 'me' ? 'our' : 'their'} ball)`);
    if (OVERTIME_BALL === 'me') resetPossession(true); else void opponentPossession(ctx);
  }
  /** Their possession. IMPROVE (2026-10-06) #1: `cont` = the same possession carried on by a SWING — the receiver of their kick-out is
   *  the new ball-handler (no check, no chatter); he shoots it off the catch when he is open out there, else he attacks. */
  /** lane/hoops-shot-core: ELITE's shot clock ran out on my team's ball — the Ref's call, and their ball (the out-of-bounds path's shape). */
  function shotClockViolation(ctx: ModeContext): void {
    const call = judge('shot_clock', { offense: 'me' });
    if (call.whistle) SoundKit.play('whistle');
    console.info(`[3V3-REF] ${call.id} → ${call.ball}`);
    putHud(ctx, { banner: `${call.banner} — THEIR BALL` });
    bannerClearLater(ctx, 900);
    mic?.say({ moment: 'game.foul' }); micSlump();
    void opponentPossession(ctx);
  }
  async function opponentPossession(ctx: ModeContext, cont?: SwingCatch): Promise<void> {
    if (ended) return;
    if (!cont && hoopsFx?.deadBall(() => opponentPossession(ctx))) return;   // vis-hoops-court: their ball is the other dead ball (a swing's catch, `cont`, is not one)
    possessionToken++;
    for (const f of foes) f.reach?.reset();   // #273 T-A: a showing reach ends with the possession
    dropBoard();   // HOTFIX (2026-09-24): their ball ends any board still live (see dropBoard)
    goaltendCalled = false; foeShotScored = false;   // …and again for theirs: the latch is per SHOT, not per game
    carrierId = 'foeTeam';
    myJumpAge = Infinity; foeShotBlocked = false;
    mateShooting = false;   // HOOPS MOTION phase 3b: their ball ends my mate's shot (his make or a lost board brings us here)
    foeShotPoints = 2;      // IMPROVE (2026-10-06) #2: until a release says otherwise
    // IMPROVE (2026-10-06) #7: the defence line is the hint's own now (tickHint)
    if (!cont) {
      foeSwings = 0;   // #1: a new possession's swings
      // THE MIC: their ball. The booth sets the stop only when it has the air (priority 0: it never cuts or queues), a mate talks
      // the D, the stands chant for one — each now and then, because this happens every other possession
      if (Math.random() < 0.5) mic?.say({ moment: 'game.check', priority: 0 });
      if (Math.random() < 0.3) mic?.say({ who: Math.random() < 0.5 ? 'mate0' : 'mate1', moment: 'player.defense' });
      if (Math.random() < 0.3) mic?.crowd('crowd.defense', 1);
    }
    // the drive beat is watchable AND contestable: your positioning sets
    // the make%, and a timed block jump at the release erases it outright
    // lane/improve-hoops-2 phase 10: a human on their team brings it up, as the hero brings up mine (no human: the random pick, as before)
    const humanUp = !cont ? foes.find((f) => humanOffence(f)) : undefined;
    const shooter = cont ? cont.receiver : humanUp ?? foes[Math.floor(Math.random() * foes.length)];
    const humanDrive = humanOffence(shooter);
    // IMPROVE (2026-10-06) #6: THE MAN WITH THE BALL IS NAMED AT THE CHECK — the pink ring under him (tickCues) and the call; he was a
    // random one of three and the hint said only "stay tight"
    if (!cont) ctx.juice.callout('THEY HAVE IT — STAY IN FRONT', MARK_COLOR.driver, 650);
    // #1: the swing's receiver, OPEN out there, lets it go off the catch (threevthreeRules.catchAndShoot) — a pull-up where he stands
    const pullUp = !!cont && !humanDrive && catchAndShoot(openness(shooter.char.root.position, allyPositions()), distXZ(shooter.char.root.position, RIM_FLOOR), knobs, Math.random());
    // hoops-p03: their possession is a team's OFFENCE on bodies (hoops/teamOffense3v3; null = the release's one drive). A catch-and-shoot
    // keeps its standing release; a swing's catch is the same possession's next touch.
    const team = pullUp || humanDrive ? null : teamOff();   // (phase 10: a human's possession is his, not the planner's)
    if (team && !cont) team.beginPossession();
    teamDriver = null; teamExposure = 0;
    const t0 = performance.now();
    const from = shooter.char.root.position.clone();
    // the ball rides the driver's hand (lock carry-forward: AI drives were
    // bodies without a ball — visible if you looked for it)
    parkCarries();
    // HOOPS MOTION phase 3: into his right hand (the one drawn there), and he DRIBBLES the drive — his carry runs until the tell
    carries.get(shooter)?.reset();
    gatherBallToHand(ball, shooter.char.skeleton, carries.get(shooter)?.handBone ?? hoopsHand(shooter.char));
    if (cont) shooter.tree.beat('bball_catch', { fadeSec: 0.05 });   // #1: the catch
    driver = shooter; driveK = 0; driveStolen = false; bumpAge = Infinity; driverDribbling = !pullUp;   // BIOMECH-HOOPS-WAVE1: the foe loop feeds his tree (the dribble run) and faces him at the rim; the AI drive skips him
    const tok = possessionToken;
    // THE DRIVE READS THE DEFENDER (owner, 2026-09-16). It used to be a straight lerp from where he started to
    // the rim, so where you stood changed nothing: measured, a defender who planted and held it for 10.3 s never
    // saw the driver inside 2.70 m. He was not avoiding you — he had a line and took it, and every rule that
    // needs the bodies to meet was a coincidence of geometry.
    //
    // Now he decides ONCE what to do about you, and the read is the rulebook's own: a SET body is one you go
    // around (through it is a charge and a turnover); a MOVING body is one you go through (that foul is his).
    // So planting early finally does something, and it is the thing the handbook says it does.
    const driveEnd = pullUp ? from.clone() : new Vector3(RIM.x, 0, RIM.z + 0.9);   // #1: a catch-and-shoot goes nowhere
    const driveDir = driveEnd.subtract(from); driveDir.y = 0;
    const driveLen = driveDir.length() || 1; driveDir.scaleInPlace(1 / driveLen);
    const meSet = me.drib.vel.length() < 0.6 && carrierId === 'foeTeam';
    const intent = driveIntent({ defenderSet: meSet || takingCharge, aggression: nerve(foeStanding()).aggression, roll });
    let drivePlanted = takingCharge;   // was he SET when the driver committed? that is what the call turns on
    let contactDone = false;
    // THE OTHER TEAM FEELS THE SCORE NOW, and the two halves of Nerve go on two different mechanisms
    // because that is the only way the invariant survives contact with a game (see core/Nerve.ts).
    //   aggression -> the lane they will take it up in. Down and late they attack the rim on a lane they
    //                 would normally pass up; protecting a lead they wait for a clean one.
    //   mistake    -> the jumper they settle for instead goes in less often.
    const foeNrv = nerve(foeStanding());
    // THE FINISH MIX (suite pass, 2026-09-16). An open lane was ALWAYS a dunk — ten drives, ten slams (measured) — and a
    // rival who only ever dunks is a highlight reel, not a basketball player. Open: a dunk or a layup, on a roll the
    // showtime nerve tilts; contested at the rim: a layup; further out: the jumper.
    const decideFinish = (): 'dunk' | 'layup' | 'jumper' => {
      if (pullUp) return 'jumper';   // IMPROVE (2026-10-06) #1: off the catch
      const nearestAlly = Math.min(...allyPositions().map((p) => distXZ(p, shooter.char.root.position)));
      const lane = 1.6 / Math.max(0.6, foeNrv.aggression);        // pressing takes it up in traffic
      const openLane = nearestAlly > lane || (nearestAlly > lane * 0.69 && roll() < 0.5);
      if (openLane && roll() < DUNK_SHARE * Math.max(0.6, foeNrv.aggression)) return 'dunk';
      const atRim = distXZ(shooter.char.root.position, RIM_FLOOR) < 2.4;
      return openLane || atRim ? 'layup' : 'jumper';
    };
    // THE TELL (2026-09-17). The finish used to be decided and its clip started AT the release, so the man guarding
    // him had nothing to read — the seam said 'gather' for the lab, the screen showed a dribble run to the end. Now the
    // finish is decided GATHER_TELL_SEC before the release and its wind-up plays from there: the dunk's charge gather,
    // the layup's gather stride, the jumper's rise. That is the block's window, and now you can see it.
    let tellPlan: 'dunk' | 'layup' | 'jumper' | null = null;
    // THE DRIVE TAKES AS LONG AS THE DISTANCE (suite pass, 2026-09-16). It was a fixed 1100 ms whatever the start —
    // 6 m in 1.1 s is a 5.5 m/s teleport nobody can drop back on, 2 m in 1.1 s a jog — so the defender's read was
    // decided by where the rival happened to catch it. A sprint drive is DRIVE_MPS, and the clock is the distance.
    driveSec = Math.min(1.6, Math.max(0.8, driveLen / DRIVE_MPS));
    // (3b review) …FROM THE SPEED HE HAS. The profile started from a stand, so a defender who was backpedalling or chasing a board at
    // 2.5–4.5 m/s when his team won it stopped dead (or reversed) in one frame. His velocity along the drive seeds the profile (a
    // reversal brakes through zero at the AI's accel; the clock lengthens by what the brake takes), his velocity across it the bend
    const v0Along = shooter.mover ? shooter.mover.vel.x * driveDir.x + shooter.mover.vel.z * driveDir.z : 0;
    const v0Across = shooter.mover ? shooter.mover.vel.x * driveDir.z - shooter.mover.vel.z * driveDir.x : 0;
    driveSec = driveSecFor(driveLen, driveSec, v0Along);
    if (pullUp) driveSec = GATHER_TELL_SEC + 0.15;   // IMPROVE (2026-10-06) #1: the catch, the rise (the tell is the block's window), the release
    driveMps = pullUp ? 0 : driveLen / driveSec;
    console.info(`[3V3-DEF] drive intent ${intent} (defender ${meSet || takingCharge ? 'set' : 'moving'}) ${driveLen.toFixed(1)} m in ${driveSec.toFixed(2)} s`);
    // HOOPS MOTION phase 3b: the path's distance ramps at the AI's accel from his stand to a cruise that still arrives at driveSec (it
    // was a lerp: 0 → 2–5.4 m/s in one frame), and the bend round the man in the way follows its target at a limited speed and
    // acceleration (it stepped the moment he entered the corridor)
    // The drive's clock runs on the FRAME's dt (the engine's, not scaled by a hit-stop — the drive never froze for one), as every other
    // body's motion does: read off performance.now() inside the before-render pass it repeated a frame now and then and caught up on the
    // next — a stop and a double step (measured on base2's drives and this step's; the dt-driven bodies beside him never stalled)
    const bendFollow = new AccelFollower(); bendFollow.reset(0, v0Across); let driveT = Math.max(0, (performance.now() - t0) / 1000);
    // IMPROVE (2026-10-06) #1: the swing's read — once, the first time a defender cuts the drive off inside the read window
    let kickRolled = false, kickTo: Body | null = null;
    // THE TELL, as a step both drives take (hoops-p03: the team offence's gather is the same beat): the finish is decided GATHER_TELL_SEC
    // before the release and its wind-up plays from there
    const tellAt = (plan: 'dunk' | 'layup' | 'jumper', k: number): void => {
      driverDribbling = false;   // HOOPS MOTION phase 3: the gather — his carry parks the ball into his hand for the finish
      tellPlan = plan;
      const side = rivalFinishHand(shooter, tellPlan);
      // hoops-p04: the wind-up is PACED to the release (hoops/releaseTiming): the jumper entered at its rise, its release key on the tell's
      // last frame — it played from its first frame at speed 1, so the ball left at the dip, at the chest (phase 2's routed finding)
      const toSec = Math.max(0.05, driveSec * (1 - k));
      const pace = tellPlan === 'jumper' ? jumperPace(shooter.char.animator, toSec) : tellPlan === 'layup' ? finishPace('layup', toSec) : null;
      shooter.tree.beat(tellPlan === 'dunk' ? 'dunk_charge_gather' : tellPlan === 'layup' ? FINISH_CLIP.layup[side] : 'jumpshot', { fadeSec: 0.08, holdEnd: tellPlan !== 'jumper', ...(pace ? { speedRatio: pace.speedRatio, from01: pace.from01 } : {}) });
      console.info(`[3V3-DEF] rival gather ${tellPlan} at k ${k.toFixed(2)} (${(driveSec * (1 - k)).toFixed(2)} s to the release)`);
    };
    // THE BODIES MEET (the drive's charge / blocking foul), as a step both drives take — see the call site in the release's drive
    const meetBodies = (k: number): void => {
      contactDone = true; if (whistle.scored) return;   // lane/rig-bar-dead: a basket ends the play
      const id = drivePlanted ? 'charge' : 'blocking_foul';
      const call = judge(id, { offense: 'foe', fouled: drivePlanted ? 'me' : 'foe' });
      if (call.whistle) SoundKit.play('whistle');
      me.tree.beat(ANKLE_STUMBLE_CLIP, { fadeSec: 0.06 });
      shooter.tree.beat(ANKLE_STUMBLE_CLIP, { fadeSec: 0.06 });
      ctx.feel?.impact?.(0.4); ctx.juice.shake(0.08, 120);
      console.info(`[3V3-REF] ${call.id} on the drive at k ${k.toFixed(2)} (defender ${drivePlanted ? 'set' : 'moving'}) → ${call.ball}`);
      putHud(ctx, { banner: `${call.banner} — ${call.ball === 'me' ? 'YOUR BALL' : 'THEIR BALL'}` });
      mic?.say({ moment: 'game.foul', crowd: { moment: call.ball === 'me' ? 'crowd.cheer' : 'crowd.groan', n: 1 } });   // THE MIC: the whistle
      if (drivePlanted) { swing('steal'); putHud(ctx, { momentum }); }   // I DREW the charge: my ball (1v1's and the half-court charge's steal; it reported nothing)
      bannerClearLater(ctx, 1000);
      driveStolen = true;   // the drive is over either way; the award decides who restarts
      handOver(700, drivePlanted ? 'foe' : 'me', () => (call.ball === 'me' ? resetPossession(true) : void opponentPossession(ctx)));
    };
    if (team) { team.beginTouch({ fresh: !cont, intent }); driveSec = 1; driveMps = 0; }   // hoops-p03: the seams' gather read (driveK ≥ 1 − GATHER_TELL_SEC / driveSec) is the planner's k
    if (humanDrive) { driveSec = 1; driveMps = 0; }   // phase 10: the seams' gather read is the human's own (k 0.5 until he goes up, then the tell's last GATHER_TELL_SEC)
    /** lane/improve-hoops-2 phase 10: a human team-mate of the driver presses pass — the ball is kicked to him (he called for it). */
    const humanCaller = (): Body | null => foes.find((f) => f !== shooter && f.stunSec === 0 && !f.floored && pressOf(f).pass) ?? null;
    /** phase 10: the finish a human's press asks for, as the hero's would read: at the rim a dunk with the turbo, else a layup; out
     *  there the jumper. assumption: the 3v3 rival's own dunk-gate numbers (2.4 m, DUNK_SHARE's lane) stand in for the hero's. */
    const humanFinish = (): 'dunk' | 'layup' | 'jumper' => {
      const atRim = distXZ(shooter.char.root.position, RIM_FLOOR) < 2.4;
      if (!atRim) return 'jumper';
      return shooter.slot.intent.sprint || shooter.slot.intent.turbo ? 'dunk' : 'layup';
    };
    await new Promise<void>((res) => {
      if (humanDrive) {
        // lane/improve-hoops-2 phase 10 (net.remoteOffence): THE REMOTE HUMAN WITH THE BALL. His stick moves him (the mover his off-ball
        // feet already run on), his pass button throws to the team-mate his stick points at, his shot button goes up — the tell, the
        // contest, the block and every finish after this are the rival's own, as for the AI's drive. The make is still the rival's
        // model (aiRelease / rivalReleasePct): he chooses WHEN, his tier's hand decides how it goes (said in the lane report).
        let upAt = -1, tSec = 0;
        driverDribbling = true;
        console.info(`[3V3-NET] foe${foes.indexOf(shooter)} (a remote human) has the ball`);
        foeDriveTick = (fdt: number): void => {
          if (driveStolen || possessionToken !== tok) { foeDriveTick = null; res(); return; }
          tSec += fdt;
          const root = shooter.char.root.position;
          if (upAt < 0) {
            const pr = pressOf(shooter);
            const it = shooter.slot.intent;
            if (pr.pass) {
              const others = foes.filter((f) => f !== shooter && f.stunSec === 0 && !f.floored);
              const k = remotePassTarget(root, { x: it.moveX, z: -it.moveY }, others.map((o) => o.char.root.position), RIM_FLOOR);
              if (k >= 0) { kickTo = others[k]; console.info(`[3V3-NET] foe${foes.indexOf(shooter)} (a remote human) passes to foe${foes.indexOf(kickTo)}`); foeDriveTick = null; res(); return; }
            }
            if (pr.shot) {
              upAt = tSec; driveK = 1 - GATHER_TELL_SEC; tellAt(humanFinish(), driveK);
              console.info(`[3V3-NET] foe${foes.indexOf(shooter)} (a remote human) goes up: ${tellPlan}`);
              return;
            }
            shooter.mover?.observe(root, fdt);
            const v = shooter.mover ? shooter.mover.stepIntent(fdt, it).vel : new Vector3(0, 0, 0);
            root.x += v.x * fdt; root.z += v.z * fdt;
            if (!threeVenue?.constrain(root)) clampToHalfCourt(root, 8, 15);
            driveK = 0.5; driveMps = Math.hypot(v.x, v.z);
            if (takingCharge) drivePlanted = true;
            return;
          }
          driveK = Math.min(1, 1 - GATHER_TELL_SEC + (tSec - upAt)); driveMps = 0;   // the tell's beat to the release (driveSec 1: k in seconds)
          if (driveK >= 1) { foeDriveTick = null; res(); }
        };
        return;
      }
      // hoops-p03 (1v1/3v3 phase 3): THEIR OFFENCE ON BODIES (hoops/teamOffense3v3) — the handler is a body on his mover (the hero's accel and
      // brake), the planner probes, calls a screen (the screener's TeammateBrain job, Aware3v3), swings it, attacks; the tell, the contact
      // rule and every finish below are the release's. `hoops.teamOffenseOn` 0 = the release's one drive (the tick after this one).
      if (team) {
        const others = foes.filter((f) => f !== shooter);
        let screener: Body | null = null, screenSaid = false;
        foeDriveTick = (fdt: number): void => {
          if (driveStolen || possessionToken !== tok) { foeDriveTick = null; res(); return; }
          { const caller = !tellPlan ? humanCaller() : null; if (caller) { kickTo = caller; console.info(`[3V3-NET] foe${foes.indexOf(caller)} (a remote human) calls for it`); foeDriveTick = null; res(); return; } }   // phase 10
          const root = shooter.char.root.position;
          shooter.mover?.observe(root, fdt);   // the body is where it is (a bump, the court's clamps)
          const sc = screener ? aware.screenOf(screener) : null;
          if (screener && sc?.phase === 'set' && !screenSaid) { screenSaid = true; console.info(`[3V3-AI] screen set by foe${foes.indexOf(screener)} for foe${foes.indexOf(shooter)}`); }
          const st = team.step(fdt, { handler: root, handlerVel: shooter.mover?.vel ?? root, mates: others.map((o) => o.char.root.position), defenders: allyPositions(), rim: RIM_FLOOR,
            screen: screener ? { idx: others.indexOf(screener), phase: sc?.phase ?? 'done', at: screener.char.root.position } : null,
            mateCutting: others.map((o) => aware.job(o) === 'cut') });   // lane/game-ai-teams: who is cutting (the handler's cutter read)
          if (st.action) console.info(`[3V3-AI] rival action ${st.action} (foe${foes.indexOf(shooter)} at ${team.elapsed.toFixed(1)} s)`);
          if (st.move) foeMoveBeat(shooter, st.move, st.moveSide);
          if (st.callScreen >= 0) { screener = others[st.callScreen] ?? null; if (screener && !aware.callScreen(screener)) screener = null; }
          if (st.pass >= 0) { kickTo = others[st.pass] ?? null; foeDriveTick = null; res(); return; }
          const v = shooter.mover ? shooter.mover.track(fdt, st.wish).vel : new Vector3(st.wish.x, 0, st.wish.z);
          root.x += v.x * fdt; root.z += v.z * fdt;
          driveK = st.k; driveMps = Math.hypot(v.x, v.z); teamDriver = shooter; teamExposure = st.exposure;
          if (st.gather) tellAt(st.gather === 'pullup' ? 'jumper' : decideFinish(), st.k);
          if (takingCharge) drivePlanted = true;
          if (!contactDone && st.phase === 'attack' && intent === 'through' && bodiesMet(root, me.char.root.position, BODY_STANDOFF)) { meetBodies(st.k); foeDriveTick = null; res(); return; }
          if (st.release) { foeDriveTick = null; res(); }
        };
        return;
      }
      // IMPROVE (2026-10-06) #4: STEPPED FROM update() (foeDriveTick) on the game's dt — it ran on onBeforeRender, which the harness
      // keeps rendering through a pause: a drive could finish, and score, behind the pause card
      foeDriveTick = (fdt: number): void => {
        if (driveStolen || possessionToken !== tok) { foeDriveTick = null; res(); return; }   // D2: the poke took it / the possession moved on
        { const caller = !tellPlan && !pullUp ? humanCaller() : null; if (caller) { kickTo = caller; console.info(`[3V3-NET] foe${foes.indexOf(caller)} (a remote human) calls for it`); foeDriveTick = null; res(); return; } }   // phase 10
        driveT += fdt;
        const k = Math.min(1, driveT / driveSec);
        driveK = k;
        if (!tellPlan && k >= 1 - GATHER_TELL_SEC / driveSec) tellAt(decideFinish(), k);
        if (pullUp) { if (k >= 1) { foeDriveTick = null; res(); } return; }   // #1: the catch-and-shoot stands where he caught it
        // IMPROVE (2026-10-06) #1: THE SWING. Every rival possession was one man driving alone to the rim; now a driver CUT OFF (a
        // body of mine on his line, threevthreeRules.cutOff) with an open team-mate and a clear lane (kickTarget) kicks it out, on the
        // tier's chance, up to the tier's swings a possession. Rolled once a drive, the first time he is cut off inside the window.
        if (!kickRolled && !tellPlan && foeSwings < knobs.maxPasses && k >= KICK_READ_FROM_K && k <= KICK_READ_TO_K && cutOff(shooter.char.root.position, driveDir, allyPositions())) {
          kickRolled = true;
          const others = foes.filter((f) => f !== shooter && f.stunSec === 0 && !f.floored);
          const pick = kickTarget(shooter.char.root.position, others.map((o) => o.char.root.position), allyPositions());
          if (pick >= 0 && Math.random() < knobs.kickChance) { kickTo = others[pick]; foeDriveTick = null; res(); return; }
          console.info(`[3V3-DEF] cut off at k ${k.toFixed(2)} — ${pick >= 0 ? 'he keeps it' : 'nobody open'}`);
        }
        // drive AT the rim, not 5m short of it (was x*0.6, z to RIM.z+2.2 —
        // the same short drive 1v1 shipped; a drive that never arrives makes
        // your positioning irrelevant and the block dance unreachable)
        const u = driveFraction(k * driveSec, driveSec, driveLen, undefined, v0Along);   // HOOPS MOTION phase 3b: the clock is k, the distance ramps (from his own speed)
        const baseX = from.x + (driveEnd.x - from.x) * u;
        const baseZ = from.z + (driveEnd.z - from.z) * u;
        // …and BEND it around the man in the way (or do not, if he chose to go through him)
        const bend = bendFollow.step(driveLateral({ at: { x: baseX, z: baseZ }, defender: me.char.root.position, dir: driveDir, k, intent }), fdt);
        shooter.char.root.position.x = baseX + driveDir.z * bend;
        shooter.char.root.position.z = baseZ - driveDir.x * bend;
        if (takingCharge) drivePlanted = true;   // he got set before the bodies met

        // THE BODIES MEET. This is the moment the charge and the blocking foul have both been waiting for — one
        // rule for a planted defender, its mirror for one still moving into him.
        // …but not on the FIRST FRAME. Measured: three fouls called at k 0.01, 0.02 and 0.65 — the first two are
        // not collisions at all, they are the possession reset happening to leave the two of us adjacent, and they
        // fire before a defender could possibly plant, which is why every one of them came out a blocking foul and
        // a charge stayed impossible. Contact has to happen DURING the drive to be contact.
        if (!contactDone && k >= CONTACT_MIN_K && intent === 'through' && bodiesMet(shooter.char.root.position, me.char.root.position, BODY_STANDOFF)) {
          meetBodies(k);
          foeDriveTick = null;   // IMPROVE (2026-10-06) #4
          res();
          return;
        }
        if (k >= 1) { foeDriveTick = null; res(); }
      };
    });
    // HOOPS MOTION phase 3: the drive is over — his dribble is parked (the ball gathered into his hand) before a release, a dunk's
    // hand pass or a loose ball takes it
    driverDribbling = false; carries.get(shooter)?.update(0, 0, false);
    if (contactDone) return;
    if (possessionToken !== tok) return;
    if (kickTo && !driveStolen && team) { team.notePass(); console.info(`[3V3-AI] rival action swing_pass (foe${foes.indexOf(shooter)} → foe${foes.indexOf(kickTo)} at ${team.elapsed.toFixed(1)} s)`); }   // hoops-p03: a team pass counts
    if (kickTo && !driveStolen) { throwSwing(ctx, shooter, kickTo); return; }   // IMPROVE (2026-10-06) #1
    if (driveStolen) {
      // D2: the ball knocked LOOSE from his hand toward me; the possession follows once it settles
      driveStolen = false;
      parkCarries();
      const from = ball.getAbsolutePosition().clone(); releaseBall(ball);
      const toMe = me.char.root.position.subtract(shooter.char.root.position); toMe.y = 0; toMe.normalize();
      ballSim.launch(from, toMe.scale(1.8).add(new Vector3(0, 1.0, 0)));
      shooter.tree.beat('bball_contact_react', { fadeSec: 0.08 });
      SoundKit.play('impact', { pitch: 1.3, volume: 0.4 }); SoundKit.play('crowdCheer', { volume: 0.5 });
      putHud(ctx, { banner: bumpAge <= BUMP_STRIP_WINDOW_SEC ? 'STRIPPED ON THE BUMP!' : 'PICKED THEIR POCKET!' });
      bannerClearLater(ctx, 900);   // IMPROVE (2026-10-06) #7 #10: the clear on the mode's clock; the hint follows the state (tickHint)
      driver = null;
      later(750, () => resetPossession(true));
      return;
    }
    const plan = tellPlan ?? (humanDrive ? humanFinish() : decideFinish());   // a drive too short for a tell decides here
    if (plan === 'dunk') { await driverDunk(ctx, shooter); return; }
    const finishStyle: 'layup' | 'jumper' = plan;
    // THE BLOCK — a timed jump in range at this exact release moment
    // hoops-p02: MY HAND MEETS HIS BALL (hoops/blocks) — the ball's own arc over its first frames against my reach on my jump; the old
    // window ("jumped ≤ 0.4 s ago, within 1.5 m") stays behind hoops.blockDiceOn
    const myRead = blockDiceOn() ? null : meetsRelease(meBlocker(), releaseFrom(ballWorld(), 0, finishStyle), RIM, finishStyle);   // from where it leaves his hand (blocks.releaseFrom)
    if (myRead) console.info(`[3V3-DEF] my block read on his ${finishStyle}: ${myRead.hit ? 'HIT' : 'miss'} gap ${myRead.gap.toFixed(2)} at ${myRead.t.toFixed(2)} s ball y ${myRead.at.y.toFixed(2)} reach ${myRead.reachTop.toFixed(2)} dist ${distXZ(me.char.root.position, shooter.char.root.position).toFixed(2)} jumpAge ${myJumpAge === Infinity ? 'none' : myJumpAge.toFixed(2)}`);
    if (myRead ? myRead.hit : checkBlock(me.char.root.position, shooter.char.root.position, myJumpAge)) {
      foeShotBlocked = true; box.blocks++; evoBlocked('me', evoId(shooter));   // IMPROVE (2026-10-06) #9   // lane/hoops-powers
      SoundKit.play('impact', { pitch: 0.7, volume: 0.6 });
      SoundKit.play('crowdCheer', { volume: 0.6 });
      ctx.feel?.impact?.(0.5);
      EffectsKit.burst(ctx.scene, shooter.char.root.position.add(new Vector3(0, 1.6, 0)), 'sparks');
      shooter.tree.beat('bball_contact_react');
      releaseBall(ball); ballSim.launch(ball.getAbsolutePosition(), myRead ? vec3(deflect(meBlocker(), myRead.at, myRead.t)) : new Vector3((Math.random() - 0.5) * 4, 2, 3));   // BIOMECH-HOOPS-WAVE1 G6: a blocked ball goes loose   // hoops-p02: where my hand hit it
      putHud(ctx, { banner: 'REJECTED!' });
      mic?.say({ moment: 'game.block', priority: 2, side: 0.4, crowd: { moment: 'crowd.erupt', n: 2 } });   // THE MIC: the call before the gauge's
      swing(heroSwing({ play: 'block', by: 'me', on: 'foe' })); putHud(ctx, { momentum });   // MY block: it reported nothing
      if (synergy.add('block')) igniteOverdrive(ctx);
      bannerClearLater(ctx, 900);   // IMPROVE (2026-10-06) #7 #10: the clear on the mode's clock; the hint follows the state (tickHint)
      later(1000, () => resetPossession(true));
      return;
    }
    // distXZ: this is the contest that sets their make%, and the shooter is off the floor while it is read — a 3-D
    // distance counted his rise as separation and quietly handed him an easier shot the higher he got (same fault as
    // checkBlock, same fix).
    const nearestD = Math.min(...allyPositions().map((p) => distXZ(p, shooter.char.root.position)));
    // D3: my grounded hand-up inside range, facing him, contests on top of the distance
    // hoops-p02: ONE CONTEST MODEL (hoops/contest) — the most any of my team puts on him (my hand and my jump count now; they did not);
    // `ground` (the hand) also feeds rivalReleasePct's own contested bite, as before
    // PASS-1: both reads now live in hoops/shotReport ('threeRivalRelease'), moved verbatim — the same numbers
    const rep = shotReport({ site: 'threeRivalRelease', nearestDist: nearestD,
      ground: { dist: distXZ(me.char.root.position, shooter.char.root.position), facingCos: facingCos(me.char.root.rotation.y, me.char.root.position, shooter.char.root.position), handUp: meHandUp },
      bodies: [me, ...mates].filter((b) => b.stunSec === 0 && !b.floored && (b !== me || (meStunSec === 0 && !meFloored))).map((b) => contestBody(b, shooter.char.root.position)) });
    const ground = rep.ground;
    const defenseFactorOld = rep.oldContest;
    const oneRead = rep.parts;
    const evoR = evoAiShot(shooter, [me, ...mates].filter((b) => b.stunSec === 0 && !b.floored), finishStyle, rep.contest, foeNrv.mistake);   // lane/hoops-powers: his evolution, my team's guard
    const defenseFactor = evoR.contest;
    // IMPROVE (2026-10-06) #3: the base is the tier's (PRO: the shipped 0.62 layup / 0.5 jumper — a layup at the rim goes in more often
    // than a pull-up, contested the same way); #1 a catch-and-shoot reads its distance (threevthreeRules.rivalReleasePct)
    const rPct = rivalReleasePct({ style: finishStyle, pullUp, distToRim: distXZ(shooter.char.root.position, RIM_FLOOR), defenseFactor, ground, mistake: evoR.mistake }, knobs);   // lane/hoops-shot-core: the ring decides it below (was `Math.random() < rPct`)
    // #2: A THREE IS THREE. Their makes (and a goaltend on their shot) always added 2, wherever he let it go
    const points = rivalPoints(finishStyle, isThree(shooter.char.root.position, RIM));
    foeShotPoints = points;
    console.info(`[3V3-DEF] rival release ${finishStyle}${pullUp ? ' (off the catch)' : ''} worth ${points} contest ${defenseFactor.toFixed(2)}${oneRead ? ` (old ${defenseFactorOld.toFixed(2)}; d ${oneRead.dist.toFixed(2)} h ${oneRead.hand.toFixed(2)} j ${oneRead.jump.toFixed(2)} c ${oneRead.closeout.toFixed(2)})` : ''} handUp ${ground > 0} dist ${distXZ(me.char.root.position, shooter.char.root.position).toFixed(2)} jumpAge ${myJumpAge === Infinity ? 'none' : myJumpAge.toFixed(2)}`);
    if (ground > 0) { putHud(ctx, { banner: 'CONTESTED — HAND UP!' }); }
    releaseBall(ball);                                          // the shot leaves the hand
    // BIOMECH-HOOPS-WAVE1: the rival's jumper flows into the held follow-through (G5) and the ball FLIES (G6)
    if (finishStyle === 'layup') {
      if (!tellPlan) { const side = rivalFinishHand(shooter, 'layup'); shooter.tree.beat(FINISH_CLIP.layup[side], { fadeSec: 0.08, holdEnd: true }); }   // the tell already started it
    } else if (tellPlan) shooter.tree.beat('bball_follow_through', { fadeSec: 0.2 });   // the rise played from the tell; this is the release
    else shooter.tree.beat('jumpshot', { onSettle: () => shooter.tree.beat('bball_follow_through', { fadeSec: 0.2 }) });
    shooter.shotWin = 'release'; shooter.shotSec = 0;
    // the contest my team put on him decides how he misses: a hand in his face is short off the front
    mateMiss = {
      from: shooter.char.root.position.clone(), team: 'foe',
      quality01: Math.max(0.15, 0.85 - defenseFactor * 0.5),
      short: defenseFactor * 0.8, lateral: (Math.random() - 0.5) * 0.9,
    };
    // hoops-p09 ONE RULEBOOK: he releases on MY meter with his tier's hand (core/SharedShot aiRelease), decided by the same rule as mine;
    // the tier's rate table (threevthreeRules.rivalReleasePct) behind hoops.aiSharedShotOn 0
    const fRel = aiSharedShotOn() ? aiRelease({ who: runTierNow, style: finishStyle, contest: defenseFactor, distM: distXZ(shooter.char.root.position, RIM_FLOOR), mistake: evoR.mistake, odds: '3v3' }, Math.random) : null;
    if (fRel) { const ms = missShapeFor(fRel.quality, defenseFactor); mateMiss.quality01 = ms.quality01; mateMiss.short = ms.short; console.info(`[3V3-RIM] rival release ${finishStyle} ${fRel.quality} ${(fRel.offsetSec * 1000).toFixed(0)} ms off, green ±${(fRel.halfSec * 1000).toFixed(0)} ms (${runTierNow} hand)`); }
    const rv = fRel && skillShotOn() ? rimFromRelease(RIM, flatFrom(mateMiss.from), fRel.verdict.made, fRel.verdict.closeness, mateMiss.quality01, { short: mateMiss.short, lateral: mateMiss.lateral })
      : fRel ? rimVerdictFor(mateMiss.from, fRel.ratePct, mateMiss.quality01, mateMiss.short, mateMiss.lateral)   // dice-off: hoops.skillShotOn 0
      : rimVerdictFor(mateMiss.from, rPct, mateMiss.quality01, mateMiss.short, mateMiss.lateral); const made = rv.made;   // dice-off: hoops.aiSharedShotOn 0   // lane/hoops-shot-core: on the ring
    console.info(`[3V3-RIM] rival shot ${made ? 'IN' : 'out'} (${points})`);   // hoops-p09: the rival's verdict on one line (the probes count it)
    activeMatePlayKind = rv.play.kind;
    ballReleaseBlender.begin(finishStyle === 'layup' ? 'layup' : 'jumper', ball.getAbsolutePosition(), 0.6, 0.55, 0.25); ballReleaseBlender.follow(ctx.scene, ball, [shooter.char]);
    mateArc.start(ball.getAbsolutePosition(), RIM, made, finishStyle, alteredApex(defenseFactor), null, rv.play);   // RIM PLAY
    startBoxOut('theirs');   // O2: my team seals their bodies while the ball is up
    if (made) {
      whistle.basket(); foeScore += points; foeShotScored = true; foeScore += evoCardBonus(points); evoScored(evoId(shooter), points === 3 ? 'three' : 'make');   // IMPROVE (2026-10-06) #2   // lane/hoops-powers
      SoundKit.play('crowdGroan', { volume: 0.4 });
      // your defence is graded on their makes (same contract as 1v1)
      const what = points === 3 ? 'THEY HIT THE THREE' : 'THEY SCORE';
      putHud(ctx, {
        foeScore,
        banner: defenseFactor >= 0.5 ? `${what} — THROUGH THE CONTEST`
          : defenseFactor <= 0.15 ? `${what} — LEFT WIDE OPEN` : what,
      });
      // THE MIC: called at the release, where it is decided and banked (the banner says it there too)
      micTheirs({ moment: 'game.rival.make', crowd: { moment: 'crowd.groan', n: 1 } }, shooter);
    } else {
      SoundKit.play('impact', { pitch: 0.9, volume: 0.3 });
      putHud(ctx, { banner: 'STOP!' }); evoStop([me, ...mates], shooter.char.root.position);   // lane/hoops-powers: my team's stop
      ctx.feel?.impact?.(0.2);
      mic?.crowd('crowd.cheer', 1);   // THE MIC: the stands like the stop (no booth moment for their miss)
    }
    bannerClearLater(ctx, 800);   // IMPROVE (2026-10-06) #7 #10: the clear on the mode's clock; the hint follows the state (tickHint)
    if (foeScore >= TARGET_SCORE) { ended = true; SoundKit.play('whistle'); micEnd('LOSS'); ctx.end('LOSS', myScore, endStats()); return; }
    // HOTFIX (2026-09-24): THEIR MISS IS THE LIVE BOARD'S, as a team-mate's already is (teammateShoots). This scheduled
    // boardAfterMiss 900 ms after the release as well — but the arc flies 0.4–0.9 s plus its rim play, and its own miss branch
    // sets a LIVE board for the same shot. Two owners for one outcome: the dice race handed the ball out while it was still in
    // the air (or off the iron with six bodies going for it), and the live board kept running into the next possession. The
    // board decides a miss (liveBoard, with its own stall guard); a goaltend decides its own; only a make is scheduled here.
    if (made) later(900, () => resetPossession(true));
  }
})();

// HUD fields: foeScore, target, ast, shotMeterT, time, shotType, and NEW
// turbo (0-100 — small fuel bar, same treatment as 1v1's).
