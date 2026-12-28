// DunkMode v5 — REPLACES the M52 file. The comprehensive contest upgrade.
// Everything from v3/v4 is kept unchanged (props, 3-judge scorecard, hype,
// rim-cam cut, chain meter, watchdogs, replay) and four contest-craft
// systems land on top:
//   STYLE TAPS — mid-air, before the SLAM window opens, tap STYLE (B) up
//     to twice: each tap pumps DIFFICULTY (+1.2) but SHRINKS the SLAM
//     window 25% — showboating is real risk for real reward.
//   VARIETY MEMORY — the judges remember. Repeating a style+prop combo
//     you've already thrown scores 20% lower difficulty ("seen it");
//     every FRESH combo gets a +0.5 difficulty nod. Four dunks now demand
//     four ideas, exactly like a real contest.
//   THE NEED — on your final-round dunks the HUD shows the score you NEED
//     to pass the rival's projected pace — the walk-off pressure number
//     every televised final round runs on.
//   RIM HANG — after a flush, HOLD SLAM (A) to hang on the rim: held long
//     enough it pays +1 style ("HANG TIME!") before the judges reveal.
// All additions are animation-independent on purpose (E25/M51-safe).

import { rivalForNight, rivalIntro, takeNextRival, rivalById, type DunkRival } from '../core/DunkRivals';
import { mountModeCrowd, type ModeCrowd } from '../visual/crowd/modeCrowd';   // w3-crowds (A9.9)
import { rosterBodyUrl } from '../core/athleteRoster';
import {
  freshStakes, call as callTrick, spendAttempt, attemptsLeft, canRetry,
  stakesScale, callLanded, stakesLabel, callPreview, type Stakes,
} from '../core/DunkStakes';
import { nextPropCategory, stepPropInCategory, guestSlamFactor, idleTip, trickInput, PROP_CATEGORY_LABEL, RUNWAY_TIPS, WHOLE_TEACH, WHOLE_TIP, SCOOP_TEACH, SCOOP_TIP, stickCallsRight, type PropCategory, type PropRing } from '../core/DunkAssist';   // IMPROVE (2026-10-06)
import { readWalkOut, saveWalkOut, countPlay, musicCredential, type WalkOut } from '../music/WalkOut';
import { resolveWalkOut, walkOutLine, type WalkOutCue } from '../music/WalkOutCue';
// PIPELINES (2026-10-06): the walk-out plays on the MUSIC bus, from your song or a soundtrack hype track, credited.
import { WalkOutPlayer } from '../music/WalkOutSource';
import { StudioLibrary } from '../music/StudioLibrary';
import { Color3, Color4, MeshBuilder, Space, StandardMaterial, Tools, Vector3, type Mesh } from '@babylonjs/core';
import { TransformNode } from '@babylonjs/core';
import { dressBall } from '../visual/meshyProps';
import { OFF_FLOOR } from '../visual/contactShadow';   // lane/motion-dunks: a hang is not a new floor
import { setBodyFlown } from '../anim/footGlide';   // lane/motion-dunks: no foot of a whole take's stands in the air
import { setPlantingSeated } from '../anim/FootPlanting';
import type { AbstractMesh, AnimationGroup, Camera, Observer, ParticleSystem, PBRMaterial, Scene } from '@babylonjs/core';
import { mirrorGroupsInPlace, mirrorSide } from '../anim/groupMirror';   // DUNK MOTION phase 8: the right-handed dunker
import { planGather, fitGather, gatherFitDist, gatherProgress, gatherSpeedAt, gatherDistAt, GATHER_CLIP_SEC, GATHER_BRAKE_FROM } from '../core/DunkGatherRun';   // …and push 1-2 at speed
import { type SpawnedCharacter } from '../core/CharacterLibrary';
import { CharacterPipeline } from '../core/characterPipeline';
import type { BodyView, ModeContext, ModeDefinition } from '../core/ModeHarness';
import type { FelInput } from '../core/InputBus';
import type { BodyEvent } from '@/lib/pose/BodyReader';
import { DUNK_BODY, DunkBodyBinder, DUNK_FULL_RISE_M, DUNK_RUN_HOLD } from '@/lib/move/dunkBody';
import { fetchVerifiedJumpCm } from '@/lib/dunk/verifiedJumpClient';
import { loadJumps } from '@/lib/jump/historyStore';   // dunk-flagship Phase 9: READ ONLY, and only for a verified adult (DunkUnlocks.verifiedVertical)   // dunk-flagship Phase 5: the verified real jump
import { BallSim } from '../core/BallPhysics';
import { firstNight, nextNight, cardWon, cardVerdict, dunkOffDecide, dunkOffRuleLine, dunkOffByLine, type NightState, type DunkOffCard } from '../core/ContinuousNight';   // TRY-ONBOARD G1: the GO AGAIN ledger
import { neverBindPose } from '../anim/importSanitizer';
import { installSafePlay, SPORT_CLIP } from '../anim/clipRegistry';
import { MOCAP_DUNK, DUNK_FINISH_VARIETY } from '../nexus/dressingFlags';
import { attachBallToHand, polishDribbleHand, releaseBall, runHandOffPath, handOffK, clankOffRim, palmOffsetOf, HAND_OFF_BLEND, EASTBAY_PASSES, handOffSpecAt, type HandOffSpec } from '../anim/ballRig';
import { Matrix, Quaternion } from '@babylonjs/core';
import { bindFrame, type BindFrame } from '../anim/bindFrame';
import { mountBallCarry, type BallCarry } from '../anim/ballCarry';
import { mountAnimPolish, type AnimPolishHandle } from '../anim/animPolish';   // lane/anim-polish (owner 2026-12-07)
import { DEFAULT_DRIBBLE } from '../anim/Dribble';
import { LEGS, legPose, easeLegPose, cloneLegPose, arcHeight, arcTopT, carryU, slamBufferSec, ARC_TOP_FRAC, PLANT_SEC, WINDMILL_RELEASE_T, GATHER_LEAD_SEC, FOOT_PITCH_CAP, atPalm, type LegPose } from '../core/DunkLegs';
import { EASTBAY_TIMING as EB } from '../anim/authored/timing';
import { TAKE_OFF_ONE_CATCH } from '../anim/authored/dunkTakeoff';   // DUNK MOTION phase 7
import { EASTBAY_TIMING, DUNK_TIMING } from '../anim/authored/timing';
import { HOOPS_STRIDE } from '../core/StrideMatch';   // THE GATHER STRIDE (2026-09-18): the runway loop paces to the run
import { carryTo } from '../anim/carryTo';
import { armChain, reachArm, shapeReach, limitElbowSwing, forgetElbowSwing, anatomicalElbowPole, type ArmChain } from '../anim/HandIK';
import type { LimbDrag } from '../anim/LimbDrag';      // DUNK MOTION phase 3: overlap / follow-through on the limbs, the seams eased
import { MotionLayers } from '../anim/motionLayers';   // HOOPS MOTION phase 3c: the drag, the wrists and the hinged arm are built there (lifted from here, unchanged)
import { WristLayer, wristFor, pronateToward } from '../anim/WristLayer';   // DUNK MOTION phase 3: the wrists cock, snap and relax   // A+ P8 H1: the hang wrist reach
import { lagToward, jamWeight, hangHold, jamRootStep, jamFollowExtra, WRIST_LAG_TAU, HANG_MAX_SEC } from '../core/DunkHands';
import { SWEPT_CONTACT_ON, metOnTheWay, jamIronStep, heldAtTheIron, dunkHooks, type DunkHookWho } from '../core/DunkContact';   // CONTACT-RIM-SOUND: contact by geometry only; onContact / onMiss
import { FLUSH_HINT, FlushHintGate, airDropVelocity } from '../core/DunkNoPress';   // DUNK-NO-PRESS-MISS: the no-press air miss; the take-off hint
import { CourtMovement, CUT_COST_HOOPS, DEFAULT_MOVEMENT, GEARS_HOOPS } from '../core/CourtMovement';
import { startFlush, stepFlush, sweptTouch, clearOfIron, ringDistance, type FlushState } from '../core/RimFlush';   // DUNK-BALL-ARMS-RIM: the made ball over the lip, down the ring, out of the net   // DUNK-HANDS-RIM: the wrist lag, the jam, the iron contact, the hang
import { hitStop as feelHitStop } from '../core/gameFeel';   // DUNK-HANDS-RIM H3: the mode's own clock stops on the iron too (the harness scales dt by it)
import { frameAbove } from '../anim/TwoBoneIK';
import { chainDeltaToRef, localDeltaToRef, forwardByToRef, rotateInFrame as rotateInFrameOf, computeWorldMatricesDown } from '../core/DunkFrameSpace';   // DUNK-GARBAGE: the posture copy's frame-space math, no per-call allocation
import { BodyMotion, dynamicPose } from '../core/DynamicPosture';   // the runway answers its MOTION
import { POSTURE, posturePose, chestAimCorrection, hipYawStrip, easePose, clonePose, lowPassK, wrapRad, clamp, POSTURE_TAU, AIM_TAU, AIM_SPLIT, EYES_SPLIT, HEAD_YAW_CAP, HEAD_PITCH_CAP, type PosturePose, type PostureWindow, type PostureInput } from '../core/DunkPosture';   // DUNK-POSTURE: the Posture Poses layer
import type { PlayOpts } from '../anim/CharacterAnimator';
import { DunkReplayRecorder, pausableDelay } from '../scene/DunkReplayCam';
import { ReplaySkipGate, replaySkipOn } from '../core/replaySkip';   // hoops-flow (owner 2026-11-12): any press skips the cut (knob hoops.replaySkipOn)
import { SoundKit } from '../audio/SoundKit';
import { refuse } from '../core/Refusal';   // MECHANICS PASS: a press that cannot act is answered
import { SlamLatch, TakeoffEcho, type LaunchCause } from '../core/slamPress';   // HOTFIX (2026-09-24): the take-off's A is not the slam
import { VenueKit } from '../visual/VenueKit';
import { mountPlayerRing, type PlayerRingHandle } from '../visual/PlayerRing';   // PLAYER RING (2026-09-17): stamina at the feet, the creator glyph over the head
import { readPlayerIcon } from '../visual/playerIcon';
import { mountVenue, type VenueHandle } from '../core/NexusVenue';  // M74
import { EffectsKit, applyTrail, type TrailLevel } from '../visual/EffectsKit';
import { HoopJuice } from '../visual/HoopJuice';
import { LobMarker } from '../visual/LobMarker';   // DUNK-FLAGSHIP (b)
import { mountShotMeter3D, type ShotMeter3DHandle } from '../visual/ShotMeter3D';   // THE SLAM METER (owner, 2026-09-18)
import { applyOceanCourt } from '../visual/CourtSurface';
import { applyVeniceDunkLookPass } from '../visual/veniceSurroundVisibility';
import { DUNK_CONFIG as CFG } from './modeConfigs';
import { readDisplaySetting } from '@/lib/controller-link/tvMode';   // TV MODE: the slam window widens on a mirrored display
import { LAND_LEAD_SEC, LAND_ABSORB_DEEP, LAND_ABSORB_MIN_MPS, LAND_ABSORB_INTENSITY, timeToFloor, OOP_LOB_FLIGHT_SEC, OOP_WINDUP_SEC, OOP_LATE_CATCH_CLIP_T, whiffWhy, GLASS_RUN_CATCH_CLIP_T, GLASS_RELEASE_MIN_M, SELF_LOB_RELEASE_Y, glassThrowDue, OOP_GLASS_PASSER_X, OOP_GLASS_PASSER_FROM_RIM_M, OOP_GLASS_HIT_OVER_RIM_M, OOP_BOUNCE_FLIGHT_SEC, LOB_FRAME_LIFT, REAL_JUMP_PERSONAL, SLAM_BIG_FROM, personalFullRiseM, riseToPower, LOB_FRAME_TAU, oopThrowDue, RUNWAY_STRIDE_MPS, RUNWAY_STRIDE_SCALE, RUNWAY_RATE_MIN, RUNWAY_RATE_MAX, slamImpact, SLAM_HITSTOP_BIG_MS, SLAM_SHAKE_BIG } from '../core/DunkFlagship';   // DUNK-FLAGSHIP: the pass's numbers (feel-panel knobs)
import { TWO_HAND_UP_ON, TWO_HAND_FROM, TWO_HAND_EASE_SEC, secondWristAt, slamVariantOf, playSwitchBlocked, SLAM_VARIANTS, SLAM_VARIANTS_ON, SLAM_POWER_ON, REVERSE_TURN_RATE, REVERSE_CONTACT_FROM, REVERSE_JAM_LIFT, REVERSE_TURN_FROM, REVERSE_COMMIT_SEC, type SlamVariant } from '../core/DunkSlamVariant';   // DUNK-FLAGSHIP Phase 7: the finish called with the slam (knob, off)
import { FINISH_OVER_RING, OVER_RING, overRingOn, overRingAim, overRingLeg, overRingHoldsBody, overRingFollows, overRingSideStep, overRingDeepStep, overRingDefers, armRoomZ, ARM_ROOM_ON, IRON_GUARD_ON, IRON_GUARD, ironGuardR, ironGuardIn, reverseWay, reverseWithin, REVERSE_WAY, type OverRingLeg } from '../core/DunkOverRing';   // DUNK-FLAGSHIP P11: the hand carries the ball over the ring (knob, off)
import { feel } from '../../feel-panel/feel';
import { buildCaptureClip, captureMovesLevel } from '../anim/captureClip';   // motion-bar
import { CAPTURED_MOVES } from '../anim/authored/capturedMoves';
import { AUT_TAKE, WHOLE_AUT_ON, gapLeft, SCOOP_LOB, WHOLE_LOB_SCOOP_ON, LOB_SCOOP_LEAD, LOB_SCOOP_MIN_FLIGHT, lobMeetSec, SCAN_RING_M, SCOOP_360, WHOLE_SCOOP_ON, BETWEEN_LEGS, CELEB_FROM_CROUCH, WHOLE_DUNK_ON, joinAt, slamBounceMps, slowFor, wholeCamSpot, wholeBody, worldRate, type WholeBody } from '../core/WholeDunk';   // lane/motion-dunks: the owner's dunk as one take
import { ArmRoom, givenBack, roomFor } from '../anim/armRoom';   // motion-bar: a long arm at the ring
import { rimCutSpot, RIM_CUT_OFFSET, clearOfHoop, runUpTune, tuneKey, dunkFramingOn } from '../core/dunkCamFraming';   // CAMERA TIP: cam.dunkFraming (default off)
import { mqVenP1On } from '../core/mqVenice/flags';   // MQ-VEN P1: fel.mq.venice.p1.inputLedger (default off)
import { InputLedger, exposeDunkLedger, type LedgerSnap } from '../core/mqVenice/inputLedger';   // MQ-VEN P1: the input ledger
import { DUNK_BACKBOARD_Z } from '../visual/venuePropSets';
import { DunkFlight, DunkSpin, TURN_EASE, AUT_360, SPIN_720, SPIN_720_UPGRADE_BY, type SpinRecord, runwayTrickFor, cueOf, cueVerdict, cueFireAt, cueLastAt, CUE_BEAT_LABEL, SPIN_RESOLVE_T, runwayTeachLine, CATCH_DIFFICULTY, DUNK_TRICK_ID_BY_CLIP, type RunwayTrick, type DunkTrick } from '../core/DunkSystem';
import { GLASS_CLEAR_ON, glassCatchBeat, paneLobVelocity, lobVelocity, lobFlightTime, runTimeToLine, runTimeToLineGather, type GatherStride, canCatch, LOB_CATCH_CLIP_T, glassLobVelocity, bounceLobVelocity, bounceLobMinTime, bounceOntoVelocity, rimRing, FLOOR_E, FLOOR_FRICTION, GLASS_E_N, GLASS_E_T, type V3 } from '../core/DunkLob';
import { OBSTACLE_SPECS, OBSTACLE_KINDS, PROP_CAM, clipsObstacle, heightAt, nextObstacle, propCamSpot, propCutDue, isDubble, DUBBLE_HEAD_TOP, DUBBLE_APEX_M, dubbleArc, dubbleArcPower, type ObstacleKind } from '../core/DunkObstacles';
// DUNK PARKOUR (owner brief 2026-09-18): the glass rebound on the runway (a vector-transfer launch), the two launches, the
// backboard double-launch, the overdrive dunk. Pure in core/DunkParkour.
import { GLASS, wallRunMiss, launchProfile, doubleLaunchAllowed, DOUBLE_LAUNCH, overdriveDunk, cornerPanes, paneRebound, BUS_RUN, busRunPose, alongPane, busRunDone, cornerRideFor, type CornerRide, type GlassPane } from '../core/DunkParkour';
import { SKY, skyTierFor, skyTapAllowed, skyTapRefusal, type SkyTier } from '../core/SkyTier';
import { readSeasonLane, specialOpen, specialLockLine, SPECIAL_PROPS, type SeasonLane } from '../core/SeasonSpecials';   // SEASON SPECIALS (owner, 2026-09-18): the PRO lane's   // THE SKY TIER (owner, 2026-09-18): a blimp / a rocket / … over the lane, per court
import { copyKitModel } from '../visual/VenueProps';   // FIRST-DUNK-BUDGET: the corner bus and tent share the venue's one download
import { mergeByMaterial } from '../scene/mergeByMaterial';   // IMPROVE (2026-10-06): the station and the sky tier, one draw per material
import { runwayTrickById, DUNK_TRICKS, slamReadout, slamExecution, signatureFor, landingDustScale, netSplashScale, NET_SPLASH_DROP, type SlamReadout } from '../core/DunkSystem';
import { dunkCard, slamIsClean } from '../core/DunkCard';
import { missBeat } from '../core/MissFlavour';
import { spawnDunkObstacle, type DunkObstacle } from './dunkObstacleProps';
import { LOST_FOUND_HANDOFF, BETWEEN_LEGS_HANDOFF, BEHIND_BACK_SWAP, DOUBLE_EASTBAY_FIRST, DOUBLE_EASTBAY_SECOND, FRONT_SWAP_AT, FRONT_SWAP_BLEND } from '../anim/authored/dunkTricks';
import { boneNode } from '../anim/boneLookup';
import { applyInertialBlend } from '../anim/inertialize';   // AF-1: inertial clip transitions, behind the anim.inertial knob (default off)
import { takeoffFor, takeoffTell, rangeLabel } from '../core/DunkApproach';
import { runBackOffered, runBackReady, runBackHint, bloopLine, type MissKind } from '../core/DunkRunItBack';   // dunk-next phase 8: the blooper and RUN IT BACK
import { gradePump, pumpOpen, pumpMsAt, pumpEndsAt, pumpRefusalLine, PUMP_MIN_MS } from '../core/DunkHangPump';   // dunk-next phase 8: the hang pump
import { takeoffRead, encodeTakeoff, ZONE_HEX, MARK_W, MARK_D, MARK_Y, MARK_ALPHA, type TakeoffInputs, type TakeoffRead, type TakeoffZone } from '../core/DunkTakeoffRead';   // dunk-next phase 7: the live take-off read
import { NightMemory, dunkElements, originalityLine, freshTip, SHOWPIECE, type Dunker, type OriginalityRead } from '../core/DunkOriginality';   // dunk-next phase 2: the night remembers who showed what first
import { spinBody, spinProgress, smoothSpot } from '../core/DunkSpinBody';
import { spinBodyOn } from '../anim/authored/turnBody';   // lane/motion-dunks: the 360 family with the owner's body
import { emptyCard, addAttempt, forWire, nightReport } from '@/lib/mp/dunkCard';
import {
  judgeDunk, ScoreReveal, CrowdEnergy, BAND_TOTAL, JUDGE_COUNT, REVEAL_ORDER,
  PERFECT_TOTAL, perJudgeAvg, type JudgeScore,
} from '../core/JudgePanel';
import { MomentumBus } from '../core/MomentumBus';
import type { RivalSituation } from '../core/RivalNerve';   // the rival feels the contest too (his nerve is read in core/DunkRivalSim.rollRivalAttempt)
import { rivalSlamOffset, rivalPressAt } from '../core/RivalPlay';
import { DUNK_CHALLENGES, nextChallenge, checkChallenge, challengeLine, challengeChip, challengeCard, type DunkChallenge } from '../core/DunkChallenges';   // dunk-next phase 6: set pieces on the practice runway
import { emptyUnlocks, loadUnlocks, saveUnlocks, refOpen, needLine, nextUnlockLine, recordNightWon, recordChallenge, devUnlockOverride, allOpen, withVerifiedJump, jumpRoadLine, verifiedVertical, type UnlockState, type DunkUnlock } from '../core/DunkUnlocks';   // dunk-next phase 6: what winning opens, on the device
import { newField, bookCard, cutField, cutTiebreak, placeOf, highlightSituation, simFinal, encodeField, fieldTotal, nightFormat, isStakedRun, cardDunks, PLAYER_ID, FIELD_SIZE, FINALISTS, type FieldDunker, type NightFormat } from '../core/DunkField';   // dunk-next phase 5: the four-dunker night (casual nights only: owner 2026-10-06)
import { rollRivalAttempt, simRivalDunk, DEFAULT_RIVAL_RUNUP, type RivalAttempt, type RivalRunUp, type RivalDunkResult, type RivalJudgeContext } from '../core/DunkRivalSim';   // dunk-next phase 4: a rival's dunk, judged without flying it
import { beatsCrossed, gradeTrickPress, flightFlow, encodeBeatStrip, BEAT_ORDER, BEAT_TOL_SEC, BEAT_TICK_PITCH, BEAT_TICK_VOLUME, type BeatGrade, type BeatMark, type SlamZone } from '../core/DunkBeats';   // dunk-next phase 1: the flight is a four-beat bar
import { motionPolicy } from '@/lib/a11y/reducedMotion';   // WAVE 3: the orbit angle is camera travel
import { showCuts, cutsSec, POSTER_SEC, announcerCall, CELEBRATIONS, CELEB_BY_DPAD, seedOf, type CelebId } from '../core/DunkCuts';   // DUNK MOTION phase 12: the made dunk's show
import {
  DUNK_LAND_ABSORB_CLIP, CELEB_BLEND_SEC, pickLiveCelebration, holdEndMs, celebStartMs, clipFor, type RotCelebId,
} from '../core/DunkLandCelebrate';
import { LAND_ABSORB_DEEP_CLIP } from '../anim/authored/dunkLandAbsorb';
import { mountLandingAbsorb, type LandingAbsorbHandle } from '../anim/LandingAbsorb';   // DUNK SWITCH-ON: the deep landing absorb
import { PhoneFlashes } from '../visual/PhoneFlashes';
import { mountRimFx, type RimFxHandle } from '../hoops/RimFx';   // vis-hoops-dunk: the rim's light on a make (visual only)
import { tierFromAccuracy } from '../hoops/hoopsLook';
import { mountJudgesTable, type JudgesTableHandle } from '../hoops/JudgesTable';   // vis-hoops-dunk: the five judges' cards, in the court
import { setCinematic } from '../hoops/cinematic';
import { DUNK_COURT } from '../hoops/courtLayout';
import { landMarks, plantMarks, stampCourt } from '../hoops/courtMarks';
import { ModeMic } from '../audio/mic/ModeMic';   // THE MIC (2026-09-24): the court's MC, the sidekick, the crowd and the rivals, on the mic
import { dunkStingers } from '../audio/mic/names';
import { DUNK_RIVAL_VOICES } from '../audio/mic/cast';   // DUNK MOTION phase 11: the rival's pad decides like a player
import { soundtrackFirstDunkIn } from '@/lib/soundtrack/client';
import { phoneSkinFirstDunkIn } from '@/lib/babylon/core/phoneSkinMap';   // lane/phone-skin2048: /try's KTX2 skin waits for dunk 1 (FDB-4)
import { dunk1OnTry, heldForDunk1 } from '@/lib/babylon/core/firstDunkHold';   // lane/trydunk-bytes: /try's contest preload waits for dunk 1 (FDB-4)
import { createFlightGate } from './flightGate';   // PERF-834-LCP (b): no late-asset work between takeoff and the slam   // FDB-2: /try's soundtrack waits for dunk 1 (policy.holdsForFirstDunk)
import { isStaticControlsHint } from '../ui/staticControls';   // DUNK-LIVE-TIMING-FIX LP-04: the runway's default line is static (the harness blanks it in play)
import { HOOP } from '../core/courtDims';   // HOOP-UNIFY step 1: the glass box and the ring read the shared dims (values unchanged)
import { createContestDefer, isQuietDunkPhase, whenQuietBeat, DUNK_PRELOAD_SET_ON, PRELOAD_CAP_MS, PRELOAD_BURSTS, PRELOAD_WARM_CLEAR, finalistCandidates } from './dunkContestDefer';   // RUNUP-STALL-1
import { Onlookers } from '../visual/Onlookers';   // RUNUP-STALL-2 (a): the preload waits for the rail's bodies
import { warmSceneShaders } from '../core/warmShaders';   // RUNUP-STALL-2 (a)
import { setMaskOnePerFrame } from '../core/bodyMask';   // RUNUP-STALL-4 (knob dunk.preloadSet)
import { prefetchRivalBody } from './dunkRivalPrefetch';   // DEMO-MODELS-1 item 3
import { demoModelFlags } from '../core/demoModels';   // DEMO-MODELS-1

type Phase = 'approach' | 'charge' | 'cinematic' | 'resolve' | 'judging' | 'rivalTurn' | 'fieldCut' | 'contestOver';   // fieldCut: dunk-next phase 5 (the highlights, the cut)
/** Venice DualShock pad (2026-09-05): a miss is one beat, not the full judged reveal — the next run-up follows at once. */
const MISS_BEAT_MS = 1400;
/** HOLD = RUN: the hold ramps the athlete toward the rim at up to the max run (7 m/s) and launches at the gather line. */
const HOLD_RUN_MAX = 7, HOLD_RUN_RAMP = 6, AIR_LEAN_RAD = 0.32, AIR_DRIFT = 0.8;
/**
 * THE CURVED APPROACH (DUNK MOTION phase 7; owner, 2026-09-23: "have the model curve their approach. have the body able to open
 * up to the side, look at takeoff posture and in flight body mechanics").
 *
 * The hold-run drove STRAIGHT down the rim's line, and it pulled any offset back onto it at up to 2 m/s, so every dunker arrived
 * square to the iron, bolt upright, and left the floor already facing it. A real dunker runs a J (a "banana"): out on the
 * ball-hand side, then curving in over the last strides so the plant comes in ACROSS the rim at an angle, the body LEANING into
 * the curve the way any runner banks a bend, and the hips and chest OPEN to the rim through the rise instead of starting there.
 * The curve turns run speed into rotation you can see, and it is how the take-off reads as an athlete's rather than a sled's.
 *
 * The hold-run's lateral target is the J (curveOffset); the stick still steers on top of it. The body banks with the real
 * lateral acceleration of the path (atan(a/g), capped), the bank carries off the floor and unwinds through the rise, the flight
 * is a STRAIGHT line from the plant to the rim (a jump cannot curve), and the root opens onto the rim over the rise rather than
 * snapping to it. The judges score the angle the PLAYER chose: the curve's own offset is taken out of the approach read.
 */
const CURVE_WIDE_M = 1.6, CURVE_LINE_M = 0.8, CURVE_FROM_M = 5.5;
/** The most the whole body leans into the curve, and how fast the lean follows the path. */
const RUN_BANK_MAX = 14 * Math.PI / 180, RUN_BANK_TAU = 0.12;
/** The flight opens onto the rim at this yaw rate through the rise (the old FACE_RIM_RATE 6 squared it up in ~0.25 s). */
const FACE_RIM_RATE_RISE = 2.6;
/** THE GATHER STRIDE (owner 2026-09-18, "fix the gathers and the approaches in the dunk mode"). The hold-run sprinted at up to
 *  7 m/s INTO the takeoff line and the flight then carried at its own ~1.9 m/s from the launch frame — a wall at the line, the
 *  crouch of the launch clip playing while the root was already rising. The last stride is a GATHER now: inside
 *  GATHER_STRIDE_SEC of the line (never under GATHER_MIN_M) the run eases (GATHER_EASE_SEC) to the flight's carry speed and
 *  the charge-gather clip loads the legs ON THE FLOOR, so the launch clip's crouch lands on a body already gathered. */
const GATHER_STRIDE_SEC = 0.3, GATHER_MIN_M = 1.1, GATHER_EASE_SEC = 0.16;
/** How far the plant step keeps rolling toward the rim over PLANT_SEC (≈ the carry speed × the plant: no dead stop at the line). */
const PLANT_DRIFT_M = 0.14;
/** DUNK MOTION phase 8 (owner: "make the off the dribble approach look fluid, look at examples of elite dunkers"). The gather may
 *  start up to this much further out than its natural distance, to begin ON the push foot with the last bounce at the palm. */
const GATHER_LOCK_EARLY = 1.3;
/** The dribble's phase when the take-off foot strikes (0 = the palm): locked there, the last bounce reaches the hand in the push's
 *  own stance — the pick-up and the push are one beat, and the ball arm pumps with the gait instead of against it. */
const PHI_AT_STRIKE = 0.9;
/** Owner: "have them dribble on approach if you move the stick". Under this the approach stops dribbling (once the ball is back
 *  in the hand) and carries it; any stick or RUN starts the bounce again. */
const DRIBBLE_MOVE_MPS = 0.5, DRIBBLE_STOP_SEC = 0.35;
/** Owner, 2026-09-23: "curve the approach only when you decide to press … the top button. make the movement normal elsewhere"
 *  (decision: triangle commits). The J needs this much runway left to bend in. */
const CURVE_COMMIT_MIN_M = 2.4;
/** The dribble's arms let go this fast when push 1-2 takes the ball (the clip's arms own the push). */
const GATHER_LET_GO_SEC = 0.06;
/** The palm comes over the ball this fast from the press (the swing to the iron), and lets it go this slowly after (the follow-through). */
const PALM_OVER_IN_SEC = 0.22, PALM_OVER_OUT_SEC = 0.25;
/** The fastest the forearm turns the palm (a flush's pronation, not a whip). */
const PALM_TURN_RATE_DEG = 720;
/** The fastest a forearm turns on its own axis (the hinged arm: a flip becomes a turn at this rate). */
const ARM_TWIST_RATE_DEG = 800;   // (0.1 s from the press turned the forearm 110° in six frames: 19 forearm whips, p9f)
/** The push is this long after the take-off foot strikes (the foot behind the hips, the clips' first pose). The last strides
 *  stretch or quicken — never more than STRIDE_ADJUST_MAX — so that push lands on the gather's own moment: a jumper's check-mark
 *  steps. Without it the gather started on the push foot in 1 run of 8 (p8b) and crossfaded a stride out of phase. */
const PUSH_AFTER_STRIKE = 0.1, STRIDE_ADJUST_MAX = 0.2;
/** lane/motion-dunks (anim.spinBodyOn, new, on trial): the 360 family on his scoop. */
const MILL_360_ID = 'windmill360', /** the windmill's arm: his own from this life on, all of it this long before the ring (s) */ MILL_ARM_FROM = 0.9, MILL_ARM_BY = 0.05, /** the second turn of the 720 ends this long after the top of his hang (s) */ MORE_PAST_TOP = 0.02, /** his head leans off the net as he goes past it (rad) */ HEAD_ASIDE = 0.18;   // (new, on trial)
const smoothSpan = (x: number, a: number, b: number): number => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
/** lane/motion-dunks, the whole take (new, on trial): the ball meets the ring this long after the slam's window closes (s), this far over its
 *  middle and short of it (m); a standing man's hips (m); both palms on the ball this long as it changes hands (s); the run's speed where
 *  the take's last stride picks him up (m/s, the owner's own at 2.8 m from the ring); how far from the ring his pose is taken up (m: the
 *  push foot is on the floor in the run and in the take); how fast the ball leaves the net away from his side (m/s); in a hang the wrist this far under the iron, the shoulder this much of his own arm under it and this far out from the board side. */
const BETWEEN_LEGS_ID = 'betweenlegs', WHOLE_RING_AFTER_SEC = 0.02, WHOLE_CALL_BY = 0.5, WHOLE_FEET_OFF_SEC = 0.12, WHOLE_JOIN_MPS = 5.2, WHOLE_PREP_M = 3.35, WHOLE_OVER_RING_M = 0.11, WHOLE_SHORT_OF_MIDDLE_M = 0.05, WHOLE_STAND_M = 0.95, WHOLE_PASS_SEC = 0.045, WHOLE_BALL_ASIDE_MPS = 0.9, WHOLE_GRIP_M = 0.14, WHOLE_ARM_REACH = 1, WHOLE_BACK_M = 0.06;
/** The take's slam hand is brought to the ring by about 0.45 m; more than this and it is not the slam hand (a guard, no feel number). */
const WHOLE_NUDGE_MAX_M = 0.8;
/** How hard the bounce is pulled onto the stride (per second of phase error): a whole bounce out is back in ~a third of a second. */
const DRIBBLE_LOCK_GAIN = 3;
/** The tucked off arm of a 360 (clip degrees: X pitch, Y yaw, Z roll) and how far the tuck may pull the clip's own arm. */
const SPIN_TUCK_DEG: [number, number, number] = [-18, 26, 34];
const SPIN_TUCK_WEIGHT = 0.55;
/** DUNK MOTION phase 8 (2026-09-23, owner: "switch the model handedness to right hand"). The spawn resets the importer's mirror,
 *  so a body renders as its model's mirror image: the rig's RIGHT hand is the one on the screen's LEFT (groupMirror.ts), and
 *  the dunk family was authored around RightHand — a left-handed dunker. Now the hero's dunk_* clips are mirrored at spawn
 *  and the ball rides the rig's LEFT hand, the one that renders as the right. Every hand below that means THE BALL HAND or
 *  THE OFF HAND goes through hs() / hand(); a name that means a rig side (the arm chains, ebState, ikSideK) stays literal. */
const RIGHT_HANDED = true;
/** The rig side that plays the role `side` had on the left-handed dunker ('Right' = the ball side the clips were authored on). */
const hs = (side: 'Left' | 'Right'): 'Left' | 'Right' => (RIGHT_HANDED ? (side === 'Left' ? 'Right' : 'Left') : side);
const hand = (n: 'LeftHand' | 'RightHand'): 'LeftHand' | 'RightHand' => (RIGHT_HANDED ? mirrorSide(n) as 'LeftHand' | 'RightHand' : n);
/** World-x offsets measured on the left-handed dunker facing −z (the catch points, the off hand's gather) flip with the body. */
const HX = RIGHT_HANDED ? -1 : 1;
/** DUNK MOTION phase 10b: the kick-up's ball sits this far above the instep on the kicking foot (a ball's radius less the shoe). */
const BALL_R_KICK = 0.1;
/** A frame-space degree triplet (X pitch, Y yaw, Z roll) across the sagittal plane: the pitch stays, the yaw and roll turn. */
const mirrorDeg = (d: [number, number, number]): [number, number, number] => (RIGHT_HANDED ? [d[0], -d[1], -d[2]] : d);
const SPIN_TUCK = mirrorDeg(SPIN_TUCK_DEG);
/** The runway loop's rate follows the run (the loop ran at one rate from a 2 m/s drift to a 7 m/s sprint: foot slide). */
const strideRate = (mps: number): number => Math.max(0.7, Math.min(1.6, mps / HOOPS_STRIDE.run));
/** HOOPS-DEPTH S8 (2026-09-23): the runway loop. The dunker runs up DRIBBLING, and the shared `run` (SPORT_CLIP.moveLoop) has the
 *  arms of a sprinter with nothing in the hands — straight at the elbow on 631 of 733 approach frames (body smoke). The hoops
 *  dribble run (its capture, 78_06, on the hero) is the one the 1v1 drives on (7 straight-armed frames in 732). Paced against the
 *  authored run reference (HOOPS_STRIDE.run 3.6). */
const RUNWAY_LOOP = 'bball_dribble_run';
/** TEMP, until phase 8 re-cuts the runway (HOOPS MOTION 2b review, 2026-09-25). 2b plays the capture at its real 0.66 s cycle for
 *  the hoops modes (it was squeezed into 0.6 s). On the dunk runway that moved the loop's phase at the gather hand-over, and the
 *  contest measured it (dunkmotion/P13-VCLOCK-2B.md, the 21 dunks phase 1 shares, run twice on the final clock): severe pops 17 → 28
 *  and 32, the new ones RightArm pops of 5–6k°/s on the runway → gather blend. So the runway keeps its pre-2b pace, like the seven
 *  TEMP clip pins: the capture plays 0.66 / 0.6 faster here, which is a 0.6 s cycle at rate 1, and the pace against 3.6 is
 *  unchanged. With the pin, twice: 11 and 12. Phase 8 measures its dunks against p13-vclock-2b-a/-b, taken with this pin. */
const RUNWAY_PIN = 0.66 / 0.6;
// Dunk play tip (2026-09-07): a full stick runs at APPROACH_SPEED (the hold-run ramps past it to HOLD_RUN_MAX); the
// flight eases the facing onto the rim at FACE_RIM_RATE per second.
const APPROACH_SPEED = 6, FACE_RIM_RATE = 6;
/** The look-orbit deflection a runway beat borrows (a 3/4 view of the kick / the cartwheel / the toss). */
const BEAT_LOOK_X = 0.6;
/** The facing slews to the travel direction at this rate (rad/s): a stick flick reads as a turn, not a snap (~0.3 s for 180°). */
const TURN_RATE = 10;
/** With no auto-drift a pull-back backs off the runway; it stops this far behind the start line. */
const RETREAT_Z = CFG.startZ + 1.5;
/** Keep the Euler yaw in (−π, π] — the slews would otherwise accumulate turns (measured 522° after two strafes). */
const wrapYaw = (y: number): number => Math.atan2(Math.sin(y), Math.cos(y));
const STYLES = ['power', 'flashy', 'sig'] as const;
type Style = (typeof STYLES)[number];
// DUNK-CONTROL-JUICE (2026-09-08): the prop cycle — nothing, a passer's lob, your own lob, and three things to dunk OVER
// (the owner's sedan, a race barrier, a crate). d-pad: up = none, right = alley-oop, left = self-lob, down = the next
// obstacle; X cycles the whole ring. The obstacles are real meshes with hitboxes read off the geometry (dunkObstacleProps).
// DUNK-GLASS-BOUNCE (2026-09-08): two more self-lobs on the ring — OFF THE GLASS (the toss goes at the backboard and comes
// back off it to the hand: WDA "Off The Backboard") and the BOUNCE LOB (thrown down into the floor, up to the hand: WDA
// "Bounce Ball"; from standing it is the bounce-BOUNCE with a RUN cue). d-pad left cycles the lob family.
const PROPS = ['none', 'alleyoop', 'oopglass', 'oopbounce', 'oopcorner', 'oopalien', 'selflob', 'offglass', 'bounce', 'car', 'barrier', 'crate', 'tetris', 'ladder', 'bike', 'bikeroll', 'skate', 'skateroll', 'row3', 'row5', 'wall', 'kangaroo', 'dubble1', 'dubble2', 'dubble3', 'dubble4', 'dubble5', 'dubble6', 'dubble7', 'dubble8', 'dubble9', 'dubble10'] as const;   // DUNK MOTION phase 10: the DUBBLE UP over 1–10
type Prop = (typeof PROPS)[number];
const OBSTACLE_PROPS = new Set<string>(OBSTACLE_KINDS);
const obstacleKindOf = (p: Prop): ObstacleKind | null => (OBSTACLE_PROPS.has(p) ? (p as ObstacleKind) : null);
// FLASHY ALLEY-OOPS (owner, 2026-09-16: "add flashy alley oops"). The oop was one thing — a teammate throws it straight
// up and you catch it. The passer can do everything the SELF-lob can: off the glass, or down off the floor. Three oops
// on the d-pad's right now, and they are worth what they cost to catch.
const OOP_PROPS = ['alleyoop', 'oopglass', 'oopbounce', 'oopcorner', 'oopalien'] as const;   // DUNK PARKOUR: the oop off the corner ride; ORBIT: the lob out of the saucer
type OopProp = (typeof OOP_PROPS)[number];
const isOop = (p: Prop): p is OopProp => (OOP_PROPS as readonly string[]).includes(p);
const nextOop = (p: Prop): OopProp => (isOop(p) ? OOP_PROPS[(OOP_PROPS.indexOf(p) + 1) % OOP_PROPS.length] : 'alleyoop');
const LOB_PROPS = ['selflob', 'offglass', 'bounce'] as const;
type LobProp = (typeof LOB_PROPS)[number];
const lobPropOf = (p: Prop): LobProp | null => (p === 'selflob' || p === 'offglass' || p === 'bounce' ? p : null);
const nextLobProp = (p: Prop): LobProp => { const k = lobPropOf(p); return k ? LOB_PROPS[(LOB_PROPS.indexOf(k) + 1) % LOB_PROPS.length] : 'selflob'; };
/** IMPROVE (2026-10-06): THE RING BY FAMILY. X stepped all 32 props one press at a time (ten of them DUBBLE 1–10), so the crate or the
 *  kangaroo was 10–20 presses away. X steps the families now (core/DunkAssist); the d-pad picks inside one. */
const propCategory = (p: Prop): PropCategory => p === 'none' ? 'plain' : isOop(p) ? 'oop' : lobPropOf(p) ? 'lob' : isDubble(p) ? 'dubble' : SPECIAL_PROPS.has(p) ? 'special' : 'obstacle';
const PROP_RING: PropRing<Prop> = { all: PROPS, categoryOf: propCategory };

const STYLE_CLIP: Record<Style, string> = {
  // POWER launch plays the user's real motion capture when MOCAP_DUNK is on
  // (feature-retargeted 'dunk_mocap'); flips back to the authored launch clip
  // instantly via NEXT_PUBLIC_MOCAP_DUNK=false. Flashy/sig are untouched.
  power: MOCAP_DUNK ? 'dunk_mocap' : SPORT_CLIP.dunkLaunchPower,
  // DUNK-CONTROL-JUICE: FLASHY launched on the ROUNDHOUSE (a karate kick) — now the authored takeoff, both hands thrown
  // overhead, which flows into the held hang; the finish picked at resolve carries the flash.
  flashy: SPORT_CLIP.dunkLaunchPower, sig: SPORT_CLIP.dunkLaunchSig,
};
const STYLE_LABEL: Record<Style, string> = { power: 'POWER', flashy: 'FLASHY', sig: 'SIGNATURE' };
// the obstacle labels and bonuses come from the SPEC TABLE, so a new prop is one entry there and not four (2026-09-16)
const PROP_LABEL: Record<Prop, string> = { none: 'NO PROP', alleyoop: 'ALLEY-OOP', oopglass: 'OOP OFF THE GLASS', oopbounce: 'BOUNCE OOP', oopcorner: 'OOP OFF THE BUS', oopalien: 'LOB FROM THE ALIENS', selflob: 'SELF-LOB', offglass: 'OFF THE GLASS', bounce: 'BOUNCE LOB',
  ...Object.fromEntries(OBSTACLE_KINDS.map((k) => [k, OBSTACLE_SPECS[k].label])) } as Record<Prop, string>;
const STYLE_TIER: Record<Style, number> = { power: 3, flashy: 5.5, sig: 8 };
// EVERY PROP NEEDS A BONUS HERE: the trailing `as Record<Prop, number>` cast silences the missing-key error, and a missing one
// is `undefined` → the card's DIFF reads NaN (measured 2026-09-18, the alien lob's first run).
const PROP_BONUS: Record<Prop, number> = { none: 0, alleyoop: 2, oopglass: 3.2, oopbounce: 3.6, oopcorner: 3.8, oopalien: 4.2, selflob: 1.5, offglass: 2.5, bounce: 2.5,
  ...Object.fromEntries(OBSTACLE_KINDS.map((k) => [k, OBSTACLE_SPECS[k].bonus])) } as Record<Prop, number>;
/** Where the ball hand is at the lob's catch beat (LOB_CATCH_CLIP_T), relative to the root, per launch clip — measured on the
 *  live rig with the reach off through the rise (DUNK-SOFTS-NAMED probe, hand − root at clip 0.62): the mocap POWER gather
 *  holds both hands overhead and a touch behind; the authored FLASHY takeoff has them up and level; the SIG eastbay's ball
 *  hand is already down at the knee. The old single (−0.12, 1.9, −0.3) was tuned against a reach that pulled the hand 0.7 m
 *  forward at the beat — and flipped the arm doing it. */
/** DUNK MOTION phase 7: the one-foot take-off's ball hand at the catch beat (its own key, as the power offset is the capture's). */
const CATCH_ONE = new Vector3(TAKE_OFF_ONE_CATCH[0] * HX, TAKE_OFF_ONE_CATCH[1], TAKE_OFF_ONE_CATCH[2]);
const CATCH_HAND_OFFSET: Record<Style, Vector3> = {
  // DUNK MOTION phase 5: the POWER capture is the JUMP now (the plant → the ball up the front → overhead and cocked by the apex); at
  // the catch beat its ball hand is over the head, a touch behind (the pose key at clip 0.62, as the old value was the old key's)
  power: new Vector3(0.18 * HX, 1.97, -0.14), flashy: new Vector3(0.30 * HX, 1.35, 0.08), sig: new Vector3(0.01 * HX, 0.97, 0.04),
};
/** A queued takeoff leaves this many clip seconds before the runway beat's last key, inside the crossfade. */
const BEAT_TAKEOFF_LEAD = 0.12;
/** A beat that ends inside this many metres of the takeoff line launches out of its last pose (no run loop in between). */
const LAUNCH_OUT_OF_BEAT_M = 1.0;
/** The self-lob prop tosses itself this far before the takeoff line when the runner has not thrown it by hand. */
const AUTO_LOB_AHEAD_M = 2.6;
/* (DUNK-GLASS-BOUNCE's AUTO_GLASS_AHEAD_M 3.8 — the off-glass prop's fixed throw distance — is gone: Phase 4 throws it when its predicted
 *  throw meets the board (glassPropDue). Its note, measured on the hang beat at an older run, no longer held: see core/DunkFlagship.) */
/** The off-glass lob is aimed at the HANG beat (the hand still overhead, the body near its apex), not the rise: measured on
 *  the flight's own catch point, a rise-beat throw released inside 0.5 m of the line passes the iron's front lip by 5 cm
 *  or under it (a CLANK on two of three runs); at the hang beat the same release meets the board 3.5–3.8 m up with
 *  0.3–0.5 m over the iron, and a throw 2 m+ out sails over the board's top (OVER THE GLASS, honest). */
const GLASS_CATCH_CLIP_T = 0.8;
/** The corner-billboard oop's catch beat: the plain oop's (the rise runs at the real rate; a catch deep in the hang met a hand
 *  that the slow-mo had not brought there yet — LOST at 1.38 three of three, measured). The throw leaves on the cinematic's
 *  first frame instead, so the mirror path off the sign has the whole rise to fly. */
const CORNER_CATCH_CLIP_T = LOB_CATCH_CLIP_T;
/** The highest a toss onto a prop's top may go (the last hop's apex); beyond it the throw reads as a rocket, not a lob. */
const ENV_TOSS_APEX_CAP = 6.5;
/** The judges see the ball come off something that is not the floor (a car roof, a crate). */
const ENV_BOUNCE_DIFFICULTY = 1;
/** The standing bounce lob is thrown on the ball's own clock: the RUN cue lands when the hold-run (the pad's 2 → 7 m/s
 *  ramp from standing) plus the flight's catch beat exactly fills what is left of the flight. */
const RUN_CUE_MARGIN_SEC = 0.05;
/** The anim windows — one clip owner per window, logged on every change. */
type Win = 'run' | 'gather' | 'takeoff' | 'hang' | 'contact' | 'land';

const DUNKS_PER_ROUND = 2;
/** The re-aimed lob's shortest flight to the catch (a shorter one would need a cannon). */
const LOB_REAIM_MIN_SEC = 0.35;
// (DUNK MOTION phase 11: the rival's scripted hop — RIVAL_HOP_MS, RIVAL_RUNUP_MS, RIVAL_AT_RIM_K, RIVAL_FLUSH_K_MAX, RIVAL_FINISH_KEY_01 —
//  is gone: he runs the player's own attempt pipeline on an AI pad, see rivalRound)
const TOTAL_ROUNDS = 2;
// Every threshold below is derived from the panel, never a bare number. The D1
// bug was exactly this: the judge total was written as a literal tuned to a
// 3-judge ceiling, so moving to five judges would have silently made an
// eruption routine. Derived, they follow the panel wherever it goes.
const CHAIN_THRESHOLD = BAND_TOTAL.approval;   // 40/50 — an "approval" dunk keeps a chain alive
const MONSTER_AVG = 9.6;                       // per-judge avg for the heaviest momentum weight
const FLAT_AVG = 6.35;                         // per-judge avg that reads as a dud to the panel
// Rival pace per dunk, measured from the simulated rival's score distribution
// (~8.5 a card). The player's NEED is quoted against it in the final round.
const RIVAL_PACE = Math.round(7.6 * JUDGE_COUNT);
// The rival's blow rate now comes from `RivalNerve.BASE_BLOWN` and moves with the situation — a rival
// going for one misses more, a rival protecting a lead misses less. The old flat constant lived here.
// ── A+ P8 athlete hands (PM brief VENICE-DUNK-A-PLUS-P8, 2026-09-07) ─────────────────────────────────────────────
/** H1: from the hang rise the ball hand reaches for the rim — weight eased 0 → HAND_IK_MAX over HAND_IK_LAG_SEC of CLIP time
 *  (the hang slow-mo stretches the lag with the flight), held through a make's flush, let go at CONTACT / the clank / a clip. */
const HAND_IK_MAX = 0.6, HAND_IK_LAG_SEC = 0.12, HAND_IK_RIM_UP = 0.08, REACH_POLE_CAP = Math.PI / 2, HAND_IK_FROM = EASTBAY_TIMING.carryUp - 0.05;
/** Dev probes only: `?noreach=1` on /dev/mode/dunk plays the clips with no wrist reach (to tell a clip's own snap from the IK's). */
/** DUNK-POSTURE S3: through the JAM (the slam press → CONTACT) the ball hand sits ON the iron, not 60 % of the way there. */
const HAND_IK_MAX_JAM = 0.95;
const RIM_AIM_OFF = process.env.NODE_ENV === 'development' && typeof location !== 'undefined' && /[?&]norimaim=1/.test(location.search);   // DUNK-BALL-ARMS-RIM dev A/B
const REACH_OFF = process.env.NODE_ENV === 'development' && typeof location !== 'undefined' && /[?&]noreach=1/.test(location.search);
/** Dev (rig only): `?verifiedJumpCm=<n>` stands in for GET /api/dunk/verified-jump (no server on the rig). The knob still has
 *  to be on; a production build has no such override (NODE_ENV is fixed at build time). */
const DEV_VERIFIED_JUMP_CM = process.env.NODE_ENV === 'development' && typeof location !== 'undefined' ? (location.search.match(/[?&]verifiedJumpCm=([\d.]+)/)?.[1] ?? null) : null;
/** Dev: `?prop=<id>` starts the night on that prop (the motion probe's Dubble Up runs). */
const DEV_PROP = process.env.NODE_ENV === 'development' && typeof location !== 'undefined' ? (location.search.match(/[?&]prop=([a-z0-9]+)/)?.[1] ?? null) : null;
/** DUNK MOTION phase 10 — THE DUBBLE UP: the ball hand starts down for the ball this far before the helper; it takes it within this gap
 *  (or as the body passes him); the legs open this far around his head. */
const DUBBLE_REACH_FROM_M = 1.1, DUBBLE_REACH_LEAD_SEC = 0.55, DUBBLE_GRAB_M = 0.26, STRADDLE_DEG = 34;
/** Dev probes only: `?noposture=1` plays the clips with no Posture Poses layer (the before / after of DUNK-POSTURE). */
const POSTURE_OFF = process.env.NODE_ENV === 'development' && typeof location !== 'undefined' && /[?&]noposture=1/.test(location.search);
/** Dev: `?finish=windmill|tomahawk|hang` forces a make's finish (the probe proves the windmill's in-hand sweep without a frame-perfect tap). */
const FINISH_FORCE = process.env.NODE_ENV === 'development' && typeof location !== 'undefined' ? (/[?&]finish=(windmill|tomahawk|hang)/.exec(location.search)?.[1] ?? null) : null;
/** DUNK-POSTURE: the clavicle key signs, measured on the shipped hero (rig-diag 2026-09-08): +Z lifts the LEFT clavicle and
 *  drops the right, +Y pulls the left clavicle BACK and the right forward — so a `shrug` / `forward` is mirrored per side. */
const CLAVICLE_SIGN = { Left: { shrug: 1, forward: -1 }, Right: { shrug: -1, forward: 1 } } as const;
/** H5: the root's fall from the release height (the arc's own rate at the release, ~2.6 m/s) — feet-down is where the land clip plays.
 *  Measured before: the root froze at the resolve height (~0.23 m) and the idle loop played there through the judging. */
/** DUNK MOTION phase 11 (was a constant FALL_SPEED 2.6 m/s): the drop off the iron under gravity (capped — a body does not fall faster than a 1.3 m drop lands it), and
 *  the beat on the floor before the replay rolls. */
const GRAVITY = 9.81, FALL_SPEED_MAX = 5.2, LIVE_LAND_BEAT_MS = 380;

// Judges + staged reveal + crowd energy now live in the SHARED JudgePanel
// (lib/babylon/core/JudgePanel.ts) — DunkDuelMode drinks from the same well.

/** How long the night card is deaf to buttons — long enough that a press already in
 *  flight when it lands cannot skip it, short enough that it never feels stuck. */
const CARD_SETTLE_SEC = 0.7;
/** Seconds of run-up kept in front of the takeoff, so the replay has a beat of context before the leap. */
const REPLAY_LEAD_IN_SEC = 0.55;

const BUDGET_SEC: Record<Phase, number> = {
  // TRY-ONBOARD G1: the card has NO budget. It used to be 999 s because it lasted the
  // 40 ms before ctx.end tore the mode down; on a continuous night the guest sits on it
  // for as long as they like, and a tripped watchdog with no case for this phase logs a
  // warning every frame from minute seventeen on.
  approach: 30, charge: 5, cinematic: 4, resolve: 3, judging: 6, rivalTurn: 8, fieldCut: 14, contestOver: Infinity,
};

export const DunkMode: ModeDefinition = (() => {
  // FIRST-DUNK-BUDGET (2026-10-17): `rival` is null until his body arrives with the contest set (bringRival), after dunk 1
  let player: SpawnedCharacter, rival: SpawnedCharacter | null = null, teammate: SpawnedCharacter | null = null;
  let dunkVenue: VenueHandle | null = null;  // M74
  let obstacle: DunkObstacle | null = null, obstacleToken = 0;   // DUNK-CONTROL-JUICE: a real mesh with a sampled hitbox
  let ball: AbstractMesh, ballSim: BallSim, replay: DunkReplayRecorder;
  let feet: { L: TransformNode | null; R: TransformNode | null } = { L: null, R: null };   // the clear test reads the FEET
  let win: Win = 'run';                       // the anim window in charge of the body
  // ── the lob (self-lob / kick-up / cartwheel toss / the alley-oop pass): one real arc, one fair catch ──
  const lob = { live: false, thrown: false, caught: false, lost: false, label: '', kind: 'plain' as 'plain' | 'glass' | 'bounce' | 'corner', glass: false, over: false, bounces: 0, wantBounces: 0, env: '' as string, clanked: false, t: 0, due: 0, catchT: LOB_CATCH_CLIP_T, why: '' as string, runCueAt: -1, runCued: false };
  let bodyRT = 0, handRT = 0;   // Phase 5: RUN's pull from the body (onBody) and from a hand (pad, keys, touch)
  let personalRiseM: number | null = null;   // Phase 5: the full rise from the athlete's verified best jump (m), when the knob is on
  let lobFrameLift = 0; const _lobObj = new Vector3();   // Phase 4: the runway camera's objective lifted with a lob in the air
  let glassArmed = false;   // Phase 4: Y + up (or Y on the glass prop) asked for the glass throw; it goes on the run when due
  let whiffGap = Infinity; const whiffD = new Vector3(), whiffFwd = new Vector3();   // Phase 4: the ball's nearest pass by the hand
  // DUNK-GLASS-BOUNCE: the backboard's front face (read off the venue's board mesh at load; the regulation fallback) and the
  // iron as twelve small colliders — the lob is swept against both every step
  const glass = { z: CFG.rimZ - HOOP.BOARD_FACE_TO_RIM_CENTRE_M, xMin: -HOOP.BOARD_W / 2, xMax: HOOP.BOARD_W / 2, yMin: CFG.rimHeight - HOOP.BOARD_BOTTOM_BELOW_RIM_M, yMax: CFG.rimHeight + HOOP.BOARD_TOP_ABOVE_RIM_M, found: false };
  const RIM_RING = rimRing({ x: 0, y: CFG.rimHeight, z: CFG.rimZ }, SCAN_RING_M).map((p) => new Vector3(p.x, p.y, p.z));
  const RIM_IRON_R = 0.03;
  const RIM_RING_AT = { x: 0, y: CFG.rimHeight, z: CFG.rimZ };
  // ── runway tricks (thrown during the hold-run) ──
  let runwayBeat: RunwayTrick | null = null, runwayT = 0, runwayReleased = false, runwayToken = 0;
  let runwayLabels: string[] = [], runwayDifficulty = 0, launchQueued = false;
  let teachHint = '';   // the runway's move list, pushed to the HUD only when it changes
  let lineHint = '';   // IMPROVE (2026-10-06): the last near-the-line hint sent (the approach writes it on change only)
  let runwayIds: string[] = [];                  // what was thrown, for the signature table (labels are for people)
  let airTrick: { trick: DunkTrick; t0: number; rate: number } | null = null;   // the mid-air trick in flight (its own hand-off clock; `rate` = its clip's pace)
  let catchBlend = 1; const catchFrom = new Vector3(), catchWorld = new Vector3(), _invHand = Matrix.Identity();   // a caught ball eases from where the hand met it into the palm (80 ms), no snap
  let catchPending = false;   // DUNK-SOFTS-NAMED: the hand-local start is solved after this frame's animation + reach (update() sees last frame's hand — 0.3 m stale mid wind-up)
  let activeHandOff: { spec: HandOffSpec; t: number } | null = null;   // the transfer in progress (the reach crossfades on it; the ball is re-placed after the IK)
  let ikSideK = 0;                            // the reach: 0 = the right arm, 1 = the left, blended across a hand-off
  /** DUNK MOTION phase 10b: the eastbay's two passes (ballRig.EASTBAY_PASSES) — into the off hand up the front, back under the thigh
   *  to the dunking hand — on the right-handed body. */
  const EASTBAY_HANDOFFS: HandOffSpec[] = EASTBAY_PASSES.map((sp) => ({ ...sp, from: hand(sp.from), to: hand(sp.to) }));
  const LOST_FOUND_SPEC: HandOffSpec = { at: LOST_FOUND_HANDOFF, from: hand('RightHand'), to: hand('LeftHand') };
  // BETWEEN THE LEGS is a transfer too — the ball passes under the lead thigh and comes up in the other
  // hand. Without this the clip mimes a swap the ball never makes, which is worse than no clip at all:
  // the body says one thing and the object in it says another.
  // DUNK MOTION phase 10b: to the DUNKING hand — the off hand takes it up the front (FRONT_SWAP_SEC), the transfer hands it back
  const FRONT_SWAP: HandOffSpec = { at: FRONT_SWAP_AT, from: hand('RightHand'), to: hand('LeftHand'), blend: FRONT_SWAP_BLEND };
  const BETWEEN_LEGS_SPECS: HandOffSpec[] = [FRONT_SWAP, { at: BETWEEN_LEGS_HANDOFF, from: hand('LeftHand'), to: hand('RightHand') }];
  /**
   * DUNK MOTION phase 4 (2026-09-23): EVERY pass a named dunk throws, in that trick's own clip seconds. The comment above
   * was written for between the legs, and the rule it states was only ever kept for two tricks. The phase-1 recordings
   * found the ball in the RIGHT hand from take-off to the rim through the called eastbay, the behind-the-back and the
   * double eastbay: the clip's left hand carried nothing up to the iron while the ball rode the right hand down by the hip.
   */
  const TRICK_HANDOFFS: Record<string, HandOffSpec[]> = {
    lostfound: [LOST_FOUND_SPEC], betweenlegs: BETWEEN_LEGS_SPECS,
    eastbay: EASTBAY_HANDOFFS,
    behindback: [FRONT_SWAP, { at: BEHIND_BACK_SWAP, from: hand('LeftHand'), to: hand('RightHand') }],
    doubleeastbay: [{ at: DOUBLE_EASTBAY_FIRST, from: hand('RightHand'), to: hand('LeftHand') }, { at: DOUBLE_EASTBAY_SECOND, from: hand('LeftHand'), to: hand('RightHand') }],
  };
  /**
   * DUNK MOTION phase 4: the flight's two waiting clips, in the hand the ball is in. The generic two-hand `dunk_score_hang`
   * was both — what every flight flowed into when its clip ran out (through a 0.05 s fade), and the finish of 15 of the 16
   * named dunks — so a one-handed dunk hung with two, and a ball in the left hand flushed with the right hand's pose.
   */
  const CARRY = { Right: 'dunk_carry_up', Left: 'dunk_carry_up_left', Both: 'dunk_carry_up_two' } as const;
  const FLUSH = { Right: 'dunk_flush_one', Left: 'dunk_flush_left', Both: 'dunk_flush_two' } as const;
  // DUNK MOTION phase 10b: the scorpion ends LOADED (the ball behind the ducked head, the heels up) and waits in that shape for the
  // SLAM — flowed into the carry-up, the carry stood the body up and the jam was a plain one-hander (measured, p10b-base)
  const WAITING_CLIPS = new Set<string>([CARRY.Right, CARRY.Left, CARRY.Both, SPORT_CLIP.dunkScoreHang, 'dunk_scorpion']);
  /** Called tricks that jam in their own shape (phase 10b): the scorpion goes over the back of the ducked head. */
  const TRICK_FLUSH: Record<string, string> = { scorpion: 'dunk_flush_scorpion' };
  /** The flow into the carry-up is a real blend now (LimbDrag eases the seam as well; the finish-supersedes-the-hang snap
   *  the 0.05 s fade was guarding against was fixed at the animator, which fades a clip out from the weight it HAS). */
  const CARRY_FLOW_FADE_SEC = 0.18;
  /** A trick is paced so its shape is COMPLETE on the slam's beat (the window's centre), not 0.2–0.45 s early with a
   *  waiting clip filling the gap. The eastbay is authored on the flight's own clock: its flush pose is its extend key. */
  // phase 10b: the scorpion is READY at its loaded key (0.5) — the rest is the hold it waits in; paced on its whole 0.8 it ran 1.6×
  // and the swing from the hip up behind the head happened inside the crossfade
  const TRICK_READY_AT: Record<string, number> = { eastbay: EB.extend, scorpion: 0.5 };
  const TRICK_RATE_MIN = 0.8, TRICK_RATE_MAX = 1.35;
  let trail: ParticleSystem | null = null;   // juice soft #5
  let fovCam: Camera | null = null, fovBase = 0, fovT = 0, fovOn = false;   // juice soft #4
  let settleLatch = false;                    // juice soft #3
  let settleArmed = false, settleArmAt = 0;   // A+ P4: the settle waits for feet-down, not the flush frame
  let lobMarker: LobMarker | null = null;     // DUNK-FLAGSHIP (b): where the lob meets the hand, and its shadow on the floor
  let hoopJuice: HoopJuice | null = null;     // juice LOOK: rim spring, net squash, hoop flash on the make
  let rimFx: RimFxHandle | null = null;       // vis-hoops-dunk: the ring of light, the sparks and the net's glow on a make
  let stands: ModeCrowd | null = null;       // w3-crowds (A9.9): the boardwalk crowd
  let judgesTable: JudgesTableHandle | null = null;   // vis-hoops-dunk: the judges' table, its cards flip as the panel reveals them
  // THE SLAM METER (owner, 2026-09-18: "put a shot meter … make it trigger on layups and dunks"): the bar beside the
  // dunker's head rides the CLIP clock with the slam window drawn green — the same window slamNow grades by. The span
  // runs a little past the window's close so the green sits near the top the way a jumper's does.
  let meter3d: ShotMeter3DHandle | null = null; let meterSpan = 1.5;
  function slamWindowNow(): number { return slamWindowBase() * (1 - styleTaps * 0.25) * flight.slamWindowScale; }
  function slamGreen(): { center: number; half: number } { return { center: EASTBAY_TIMING.extend / meterSpan, half: slamWindowNow() / 2 / meterSpan }; }
  let phase: Phase = 'approach';
  let phaseSec = 0;
  let style: Style = 'power';
  let prop: Prop = 'none';
  let charge = 0, clipTime = 0, qteHit = false, qteWindowOpen = false, qteAccuracy = 0;
  /** CONTROLLER-TRY-FIX: this attempt's jam came up SHORT OF THE IRON (set beside its `qteHit = false`), so the miss says that, not a timing
   *  word — a CLEAN-graded press that falls short is not TOO EARLY (C3, run4 log l.94-102). Cleared with qteHit on every attempt. */
  let shortOfIron = false;
  let ring: PlayerRingHandle | null = null;   // PLAYER RING
  const NET_THROW_MIN = 4, NET_THROW_MAX = 12;   // NET EXIT (2026-09-17): m/s down the net — a loose slam drops it, a perfect one fires it (and it bounces off the floor and away)
  let sinceRelease = 0, releasePos = new Vector3();
  // DUNK-POSTURE-LEGS: the PERFECT windmill keeps the ball through the sweep — finish-clip seconds to the release (−1 = released on the press)
  let finishRelease = -1, finishT = 0, finishRate = 1;
  // DUNK-POSTURE-LEGS: the runway dribble (ballCarry) and its gather into the plant; the off hand's reach onto the ball
  let dribble: BallCarry | null = null, gatherLatched = false, pendingBeat: RunwayTrick | null = null;
  let polish: AnimPolishHandle | null = null;   // lane/anim-polish: the dunker's drawn pose's last word (anim/animPolish)
  let gatherStride = false;   // THE GATHER STRIDE: the last stride into the line is on
  /** DUNK MOTION phase 8: push 1-2's own clock — clip time, its rate, where it started and the speeds it runs between. */
  let gatherRun: { tau: number; rate: number; dist: number; v0: number; vEnd: number; z0: number } | null = null;
  /** …the take-off foot's strikes (the stride's clock) and the dribble's lock to it; how long the approach has stood still. */
  const strideClock = { planted: false, at: -1, period: 0.55, lockHz: 0 };
  let strideAdjust = 1;
  let stillFor = 0;
  let llPose: LegPose = cloneLegPose(LEGS.stance);   // LL: this frame's feet, eased between windows
  let styleTaps = 0;                          // mid-air showboat taps (max 2)
  let aHeld = false, hangSec = 0;             // rim-hang tracking
  let runUpPeak = 0;                          // fastest approach speed (m/s) this attempt
  let gatherHeld = false;                     // GATHER (L2) through the run: both feet, by choice (2026-09-19)
  // P5: the body's run / gather / take-off / slam, delivered as the same presses. Reset with each attempt.
  const dunkBody = new DunkBodyBinder();
  let bodySlamClip: number | null = null;
  let launchCarry = 1;                        // the foot's carry through the plant (DunkParkour.launchProfile)
  let launchFoot: 'one' | 'two' = 'two';      // which foot left the floor, for the flight and the card
  let gatherTold = '';                        // the last tell shown, so the HUD is not rewritten every frame
  // DUNK PARKOUR: when the run last rebounded off the glass (a launch inside GLASS.carrySec of it is a vector launch), the
  // backboard double-launch (once a flight) and the apex it adds, the glass panels along the runway
  // THE CORNER PROPS (owner: no glass on the sidelines — the hoopbus parked across one front corner, an event tent with the
  // scene's sign across the other; their faces are the rebound / wall-run surfaces the pure panes describe)
  let vectorAt = -1e9, vectorWallRun = false, doubleLaunched = false, doubleLaunchLift = 0, sideProps: TransformNode[] = [], panes: GlassPane[] = [];
  // FIRST-DUNK-BUDGET (2026-10-17): the corner panes that have their prop parked on them. The props load after dunk 1 now, and
  // a face nobody can see is not one the run rebounds off or wall-runs along: each pane counts once its prop stands on it.
  let parkedPanes: GlassPane[] = [];
  // THE SKY TIER: what hangs over the lane in this court, and whether the dunker has tapped off it this flight
  let skyTier: SkyTier | null = null, skyRoot: TransformNode | null = null, skyTapped = false, skyBob = 0, skyKick = 0;
  // THE BACKBOARD (owner, 2026-09-18): L1 with the d-pad UP is the flip OFF THE TOP OF THE BOARD; L1 HELD after the kick is a RUN
  // across the glass. A sky tap's drop is a backflip into a rim hang. The flips are a pitch layer on the root, like the swing's roll.
  let boardTopFlip = false, boardRan = false, l1DownAt = -1;
  // THE BUS WALL RUN (owner, 2026-09-18: "try a wall run dunk off the bus"): a shallow run into the hoopbus goes up its side and
  // along it to the front end, and the jump off it is the takeoff (core/DunkParkour BUS_RUN)
  let busRun: { t: number; s: number; pane: GlassPane; speed: number } | null = null, busLaunch: { x0: number; y0: number } | null = null, busRan = false;
  let rideMissAt = -1e9;                      // the near-miss tell is throttled: one word per approach, not per frame
  let ride: CornerRide = cornerRideFor(undefined);   // what is parked across the right corner (the hoopbus; a shuttle in Orbit)
  const propLabel = (p: Prop): string => PROP_LABEL[p].replace('THE BUS', `THE ${ride.short}`);
  // SEASON SPECIALS: the animals, the sky tap, the board-top flip and the backboard run are the PRO lane's — read once at
  // load (the dev url can override); until it answers the specials are locked, never silently open
  let seasonLane: SeasonLane = 'guest';
  const specialsOpen = () => specialOpen(seasonLane);
  function pitchFlip(ctx: ModeContext, fromT: number, sec: number): void {
    const obs = ctx.scene.onBeforeRenderObservable.add(() => {
      const u = Math.min(1, Math.max(0, (clipTime - fromT) / sec));
      player.root.rotation.x = -Math.sin(u * Math.PI) * Math.PI * (u < 0.5 ? 1 : 1);   // over the top and back: a full turn read as a flip
      player.root.rotation.x = -u * Math.PI * 2;
      if (u >= 1 || phase !== 'cinematic') { player.root.rotation.x = 0; ctx.scene.onBeforeRenderObservable.remove(obs); }
    });
  }
  /** ORBIT's left corner (owner, 2026-09-18: "replace the red tent with a space station"): a station module — the pressurised
   *  can along the pane, a docking ring at the rim end, radiator wings on a truss ABOVE it. The can is the longest axis on
   *  purpose: parkOnPane scales a prop's longest side to the pane, so wings wider than the module would shrink the whole
   *  station (measured: an 8.2 m wing span scaled it to 61%). */
  function buildSpaceStation(scene: Scene): TransformNode {
    const root = new TransformNode('dunk_station', scene);
    const shell = VenueKit.paint(scene, 'station_shell_m', '#e8edf3', 0.25, 0.45), trim = VenueKit.paint(scene, 'station_trim_m', '#8d9aa8', 0.55, 0.4), panel = VenueKit.paint(scene, 'station_panel_m', '#1b2f6b', 0.25, 0.3), gold = VenueKit.paint(scene, 'station_gold_m', '#e0ad4c', 0.7, 0.35), dark = VenueKit.paint(scene, 'station_dark_m', '#2b3038', 0.3, 0.6);
    const add = (m: Mesh, mat: PBRMaterial, x: number, y: number, z: number): Mesh => { m.parent = root; m.position.set(x, y, z); m.material = mat; m.isPickable = false; m.receiveShadows = true; return m; };
    const can = add(MeshBuilder.CreateCylinder('station_can', { diameter: 1.9, height: 4.4, tessellation: 22 }, scene), shell, 0, 1.45, 0); can.rotation.x = Math.PI / 2;
    for (const z of [-2.2, 2.2]) add(MeshBuilder.CreateCylinder('station_cap', { diameter: 1.95, height: 0.22, tessellation: 22 }, scene), trim, 0, 1.45, z).rotation.x = Math.PI / 2;
    for (const z of [-1.1, 0.4]) add(MeshBuilder.CreateTorus('station_band', { diameter: 2.0, thickness: 0.1, tessellation: 22 }, scene), trim, 0, 1.45, z).rotation.x = Math.PI / 2;
    const dock = add(MeshBuilder.CreateCylinder('station_dock', { diameterTop: 1.0, diameterBottom: 1.4, height: 0.55, tessellation: 20 }, scene), trim, 0, 1.45, 2.6); dock.rotation.x = Math.PI / 2;
    add(MeshBuilder.CreateTorus('station_ring', { diameter: 1.15, thickness: 0.13, tessellation: 20 }, scene), gold, 0, 1.45, 2.9).rotation.x = Math.PI / 2;
    for (const z of [-0.6, 0.9]) add(MeshBuilder.CreateBox('station_port', { width: 0.34, height: 0.34, depth: 0.06 }, scene), dark, 0.92, 1.75, z).rotation.y = Math.PI / 2;
    add(MeshBuilder.CreateBox('station_truss', { width: 0.14, height: 0.14, depth: 4.2 }, scene), trim, 0, 2.75, -0.2);
    for (const z of [-1.6, 1.1]) {   // the radiator wings, both inside the module's own length
      for (const sx of [-1, 1]) {
        add(MeshBuilder.CreateBox('station_wing', { width: 1.7, height: 0.07, depth: 1.15 }, scene), panel, sx * 1.05, 2.75, z);
        add(MeshBuilder.CreateBox('station_wingedge', { width: 1.74, height: 0.11, depth: 0.09 }, scene), gold, sx * 1.05, 2.75, z - 0.58);
        add(MeshBuilder.CreateCylinder('station_wingarm', { diameter: 0.09, height: 0.35, tessellation: 8 }, scene), trim, sx * 0.2, 2.75, z).rotation.z = Math.PI / 2;
      }
    }
    for (const [x, z] of [[-0.7, 1.5], [0.7, 1.5], [-0.7, -1.5], [0.7, -1.5]] as const) add(MeshBuilder.CreateCylinder('station_leg', { diameter: 0.15, height: 1.0, tessellation: 10 }, scene), trim, x, 0.5, z);
    void [can, dock];
    mergeByMaterial(root);   // IMPROVE (2026-10-06)
    return root;
  }
  /** The court's own thing in the sky, from primitives, hung with its underside at SKY.underY over the lane. */
  function buildSkyTier(scene: Scene, tier: SkyTier, z: number): TransformNode {
    const root = new TransformNode('dunk_sky', scene); root.position.set(0, SKY.underY, z);
    const body = VenueKit.paint(scene, 'sky_body_m', tier.color, 0.12, 0.6), acc = VenueKit.paint(scene, 'sky_acc_m', tier.accent, 0.35, 0.5), dark = VenueKit.paint(scene, 'sky_dark_m', '#33383f', 0.05, 0.8);
    const add = (m: Mesh, mat: PBRMaterial, x: number, y: number, zz: number): Mesh => { m.parent = root; m.position.set(x, y, zz); m.material = mat; m.isPickable = false; return m; };
    if (tier.kind === 'saucer') {
      // ORBIT's ALIEN CRAFT (owner, 2026-09-18): a lobed saucer — the lens hull, a glass dome, the lobes around the rim and the
      // belly ring the lob drops out of. Its LOWEST point is the hull's underside at y 0 (the root hangs at SKY.underY).
      const hull = add(MeshBuilder.CreateSphere('sky_hull', { diameter: 1, segments: 20 }, scene), body, 0, 0.45, 0); hull.scaling.set(5.2, 0.9, 4.2);
      const dome = add(MeshBuilder.CreateSphere('sky_dome', { diameter: 2.1, segments: 16 }, scene), acc, 0, 0.7, 0); dome.scaling.y = 0.85;
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI * 2) / 8; const lobe = add(MeshBuilder.CreateSphere('sky_lobe', { diameter: 0.62, segments: 10 }, scene), acc, Math.sin(a) * 2.35, 0.42, Math.cos(a) * 1.9); lobe.scaling.y = 0.6; }
      add(MeshBuilder.CreateTorus('sky_ring', { diameter: 2.4, thickness: 0.16, tessellation: 24 }, scene), acc, 0, 0.12, 0);
      add(MeshBuilder.CreateCylinder('sky_port', { diameterTop: 1.5, diameterBottom: 0.9, height: 0.22, tessellation: 20 }, scene), dark, 0, 0.1, 0);
      for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3; const fin = add(MeshBuilder.CreateBox('sky_rfin', { width: 0.08, height: 1.2, depth: 0.9 }, scene), acc, Math.sin(a) * 0.85, 0.75, Math.cos(a) * 0.85); fin.rotation.y = a; }
      add(MeshBuilder.CreateCylinder('sky_nozzle', { diameterTop: 0.7, diameterBottom: 1.0, height: 0.4, tessellation: 16 }, scene), dark, 0, 0.2, 0);
    } else if (tier.kind === 'balloon') {
      const env = add(MeshBuilder.CreateSphere('sky_env', { diameter: 3.4, segments: 16 }, scene), body, 0, 3.4, 0); env.scaling.y = 1.15;
      add(MeshBuilder.CreateBox('sky_basket', { width: 1.1, height: 0.7, depth: 1.1 }, scene), dark, 0, 0.35, 0);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const r = add(MeshBuilder.CreateCylinder('sky_rope', { diameter: 0.04, height: 1.6 }, scene), acc, sx * 0.5, 1.5, sz * 0.5); r.rotation.x = sz * 0.25; r.rotation.z = -sx * 0.25; }
    } else {
      // the treehouse — and the last kind, so it is the fallback. (The Rooftop's water tower stood here until
      // 2026-09-19: owner, "take out the water tower". The Rooftop hangs nothing now, like Venice.)
      add(MeshBuilder.CreateBox('sky_deck', { width: 3.4, height: 0.3, depth: 2.4 }, scene), body, 0, 0.15, 0);
      add(MeshBuilder.CreateBox('sky_hut', { width: 2.2, height: 1.6, depth: 1.6 }, scene), dark, 0, 1.1, -0.3);
      const roof = add(MeshBuilder.CreateCylinder('sky_roof', { diameterTop: 0, diameterBottom: 3.0, height: 1.0, tessellation: 4 }, scene), acc, 0, 2.4, -0.3); roof.rotation.y = Math.PI / 4;
      for (const sx of [-1, 1]) add(MeshBuilder.CreateBox('sky_rail', { width: 0.06, height: 0.7, depth: 2.4 }, scene), acc, sx * 1.65, 0.65, 0);
    }
    mergeByMaterial(root);   // IMPROVE (2026-10-06): the root keeps swaying (update) — only the parts under it are one mesh per material
    return root;
  }

  // THE RIM SWING (owner: "be able to swing off the rim and off the backboard"): with the SLAM held through the contact the body
  // hangs; the stick swings it under the rim (a pendulum about the iron), and letting go at the swing's reach is a flourish.
  // The BACKBOARD SWING is L1 in the hang beat (after the rise's kick): a pivot off the glass for a little more lift.
  let swingAng = 0, swingVel = 0, swingPeak = 0, hangBase: Vector3 | null = null, boardSwung = false;
  const vectorLive = () => performance.now() - vectorAt < GLASS.carrySec * 1000;
  const launchMult = () => launchProfile(isDubble(prop) ? 'two' : takeoffFor(runUpPeak, gatherHeld), vectorLive(), vectorWallRun).apexMult;
  /** The glass: the run reflects off it with the speed kept — the launch that follows is a vector launch. */
  function tryGlass(ctx: ModeContext, vx: number, vz: number): void {
    if (performance.now() - vectorAt < 600) return;   // one rebound per contact
    const r = paneRebound(player.root.position.x, player.root.position.z, vx, vz, parkedPanes);
    if (!r) {
      // A NEAR MISS IS TOLD NOW. Running past the ride's face at speed used to be silence, so there was nothing to
      // correct — the same line caught it one attempt and missed the next with no word either way.
      const miss = wallRunMiss(player.root.position.x, player.root.position.z, vx, vz, parkedPanes);
      if (miss && performance.now() - rideMissAt > 1200) {
        rideMissAt = performance.now();
        flash(ctx, miss === 'slow' ? `TOO SLOW FOR THE ${ride.short} — hold the run into it`
          : miss === 'flat' ? `TOO FLAT FOR THE ${ride.short} — angle into its side`
          : `TOO SQUARE FOR THE ${ride.short} — cut across its face, do not hit it head-on`, 900);
      }
      return;
    }
    if (r.pane.side > 0 && r.wallRun) { startBusRun(ctx, r.pane, Math.hypot(vx, vz)); return; }   // THE BUS WALL RUN
    vectorAt = performance.now(); vectorWallRun = false;   // the tent's shallow hit is a rebound (the wall run is the bus's)
    player.root.position.x += r.pane.nx * GLASS.pushM; player.root.position.z += r.pane.nz * GLASS.pushM;
    stickReboundX = Math.sign(r.v.x);   // the next strides carry the reflected x until the stick says otherwise
    stickReboundUntil = performance.now() + 380;
    runUpPeak = Math.max(runUpPeak, Math.hypot(vx, vz));
    SoundKit.play('impact', { pitch: r.wallRun ? 1.2 : 1.5, volume: 0.45 }); ctx.feel?.impact?.(0.25); ctx.juice.flash('#a5f3fc', 50); ctx.camDirector.pulse(0.35, 0.3);
    EffectsKit.burst(ctx.scene, player.root.position.add(new Vector3(-r.pane.nx * 0.5, 1.2, -r.pane.nz * 0.5)), 'sparks');
    const what = r.pane.side > 0 ? ride.name : ride.kind === 'shuttle' ? 'THE STATION' : 'THE TENT';
    flash(ctx, `KICKED OFF ${what} — the jump carries it`, 700);
    console.info(`[DUNK-PARKOUR] rebound off ${what.toLowerCase()} at (${player.root.position.x.toFixed(2)}, ${player.root.position.z.toFixed(2)}) v (${vx.toFixed(1)}, ${vz.toFixed(1)})`);
  }
  /** Up the side of the hoopbus and along it: the run owns the body until the front end, where launchDunk takes it. */
  function startBusRun(ctx: ModeContext, pane: GlassPane, speed: number): void {
    if (busRun || busRan) return;
    busRun = { t: 0, s: alongPane(pane, player.root.position.x, player.root.position.z), pane, speed: Math.max(BUS_RUN.speedMin, speed) };
    runUpPeak = Math.max(runUpPeak, busRun.speed);
    endRunwayBeat(true); runwayBeat = null;
    playClip(runLoop(), { loop: true }); player.animator.setPlaybackScale(runLoop(), runwayRate(busRun.speed)); setWin('run');
    SoundKit.play('impact', { pitch: 1.2, volume: 0.45 }); ctx.feel?.impact?.(0.25); ctx.juice.flash('#a5f3fc', 50); ctx.camDirector.pulse(0.35, 0.3);
    EffectsKit.burst(ctx.scene, player.root.position.add(new Vector3(-pane.nx * 0.5, 1.0, -pane.nz * 0.5)), 'sparks');
    flash(ctx, `WALL RUN ON ${ride.name} — off the front of it`, 800); ctx.setHud({ hint: `RUNNING THE ${ride.short} — the jump is at its front end` });
    console.info(`[DUNK-PARKOUR] bus wall run from s ${busRun.s.toFixed(2)} at (${player.root.position.x.toFixed(2)}, ${player.root.position.z.toFixed(2)}) ${busRun.speed.toFixed(1)} m/s`);
  }
  function busRunTick(ctx: ModeContext, dt: number): void {
    if (!busRun) return;
    busRun.t += dt; busRun.s += busRun.speed * dt;
    const p = busRunPose(busRun.pane, busRun.s, busRun.t);
    player.root.position.set(p.x, p.y, p.z);
    faceVel(new Vector3(p.fx, 0, p.fz).scale(busRun.speed), dt);
    player.root.rotation.z = BUS_RUN.bank * Math.min(1, busRun.t / BUS_RUN.riseSec);   // banked into the panels (the bus is on his left)
    runwayVel.x = p.fx * busRun.speed; runwayVel.z = p.fz * busRun.speed;
    if (busRunDone(busRun.s, busRun.t)) launchDunk(ctx);
  }
  /** Park a prop across a corner pane: its long side on the pane's line, its body behind it. */
  function parkOnPane(root: TransformNode, pane: GlassPane, longM: number): void {
    const { min, max } = root.getHierarchyBoundingVectors(true);
    const ex = max.x - min.x, ez = max.z - min.z;
    const longIs = ex >= ez ? 'x' : 'z';
    const k = longM / Math.max(0.01, longIs === 'x' ? ex : ez);
    root.scaling.setAll(k);
    const wide = (longIs === 'x' ? ez : ex) * k;
    const tx = -pane.nz, tz = pane.nx;
    root.rotation.y = Math.atan2(tx, tz) + (longIs === 'x' ? Math.PI / 2 : 0);
    root.position.set(pane.cx - pane.nx * (wide / 2 + 0.05), -min.y * k, pane.cz - pane.nz * (wide / 2 + 0.05));
  }
  // THE SIGN + BILLBOARD over the tent came out 2026-09-18 (owner: "remove the sign, keep the bus"); the corner oop plays off the bus.
  let stickReboundX = 0, stickReboundUntil = 0;
  let launchSpeed01 = 0;                      // run-up speed as a 0..1 budget input
  let launchTag = '';                          // JUDGE TRANSPARENCY: the takeoff the panel saw (SPEED LAUNCH / POWER LAUNCH / BILLBOARD REBOUND → … / CORNER WALL RUN → …)
  let obstacleClipped = false;                // caught the prop mid-flight — the dunk is dead
  let toppling = false;                       // the prop goes over with you
  const usedCombos = new Set<string>();       // variety memory: "style_prop" combos thrown
  let round = 1, dunkInRound = 0;
  let night = 1;                              // TRY-ONBOARD G1: which card of a continuous Flight Night this is
  let playerTotal = 0, rivalTotal = 0, hype = 0, chain = 0;
  // THE CARD (2026-09-13, owner: "in multiplayer we should see other peoples dunk and score"). A challenge
  // has only ever carried a NUMBER — CompetitionMatch stores player1Score/player2Score and nothing else — so
  // staking a run against somebody told you they got 214 and not one thing about what they threw. The card
  // is the description of each attempt, small enough to ride in the JSON payload MatchEvent already has.
  let card = emptyCard();
  let makes = 0, misses = 0, bestChain = 0;   // PACK #3: the proof card's make/miss line
  let nightShort = 0;   // CONTROLLER-TRY-FIX: tonight's scored misses that came up short of the iron (the night report's advice)
  /** Every card the player has posted tonight — P8: the standard the rival is watching, not just the scoreboard. */
  const playerCards: number[] = [];
  /** The player's average card so far (0 before the first one). */
  const playerPace = (): number => (playerCards.length ? playerCards.reduce((a, c) => a + c, 0) / playerCards.length : 0);
  let lastScores: JudgeScore[] = [];
  let lastJudgeWhy = '', lastDifficulty = 0, lastExecution = 0, lastStyleScore = 0;   // HOOPS-TO-75 HP-1: timing line after the cards
  let finishing = false;
  let ended = false;                          // soft-OPEN #3: ctx.end / resultSink once — the watchdog and rivalRound's own end can both reach advanceAfterRivalTurn
  let rivalClipToken = 0;                     // soft-OPEN #3: the rival's clip chains carry the same token guard as the player's
  let rimCamCut = false;                     // broadcast cut latch (per attempt)
  let verdictCamSet = false;                 // the portrait for the confer, placed once per attempt
  let rivalCamCut = false;
  let runHeld = 0;                           // the RUN trigger's LIVE value: a hold that began before the runway opened still counts
  let runPressWas = false;                   // MECHANICS PASS: the RUN hold's press edge (a held trigger streams values)                   // the rival's own broadcast cut, once per his turn
  let hangSlowMoLatch = false;               // JuiceKit.slowMo once per attempt (hang only)
  let contactLatch = false;                  // contactPunch once per attempt (the make's flush frame)
  // ── DUNK-BODY-MID (2026-09-09): the SLAM input contract ──────────────────────────────────────────────────────────
  // A IS THE SLAM BUTTON, and the slam window is 0.24–0.28 clip seconds wide (0.28 base, taxed by every trick) around
  // clip 1.25 — about 14 rendered frames. Before this a press that arrived even three frames early was simply DROPPED,
  // and if a d-pad direction was still held from the trick it had just thrown, that press was spent as a SECOND trick
  // and came back as a refusal banner. Measured on the eye's dump at 99109f7: the windmill fired at clip 0.83, the slam
  // press landed at 0.93 (0.20 s before the window opened at 1.13), the recognizer read it as another windmill, the air
  // budget refused it — `[DUNK-CUE] refused windmill @0.93: air` — and the flight resolved as "WINDMILL — MISSED".
  // The trick had landed. The slam was never seen. Now: the SLAM CUE opens a buffer's width before the window, a press
  // inside it is HELD and fires on the frame the window opens (scored as the early press it was), and a press that
  // resolves to a trick which cannot fire falls through to that buffer instead of a banner.
  const SLAM_BUFFER_SEC = 0.22;              // how early a SLAM press still counts (clip seconds) — the least; slamBufferSec reaches back to the top of the arc
  const SLAM_APEX_T = arcTopT(EASTBAY_TIMING.extend, ARC_TOP_FRAC);   // DUNK MOTION phase 9: the top is at the rim now (clip ~0.94 reaches 98 %)   // clip 0.70: the top of the jump the runway hint names (98 % of the height; the apex is 0.80)
  let slamSeen = false;                      // an A press reached the flight at all (the miss banner names WHAT missed)
  /** HOOPS-DEPTH phase 10 (2026-09-23): THE FIRST SLAM PRESS DECIDES. The buffer kept the NEWEST press, so a masher (8 presses a
   *  second) always had one inside the window: the mechanics probe had MASH 60 / 76 / 38 against DELIBERATE 31 (the owner's
   *  anti-mash bar is a release bar). A slam is ONE release, as in 2K: the first A of the flight is the slam, early or not, and
   *  every later A in that flight is ignored. (HOTFIX 2026-09-24: the rule lives in core/slamPress's SlamLatch now, unchanged,
   *  so it can be driven without Babylon; it also holds the press waiting for the window.) */
  const slamLatch = new SlamLatch();
  /** HOTFIX (2026-09-24): the A that took off is the take-off's, never the slam. The keyboard's take-off is the Space release,
   *  which InputBus sends as R 0 and then an A (tagged `src: 'space'`), and a pad's A on the run is the take-off itself: either A
   *  reached the flight as its FIRST press, was held, and was refused TOO EARLY at the window, and the real slam was then
   *  ignored. The same for the "tap JUMP" that lands just after the line has launched the run on its own. */
  const slamEcho = new TakeoffEcho();
  let slamCueOn = false;                     // the SLAM read is up: the buffer's edge through the window's close
  let beatCalled = false;                    // slamBeat 'beat' is published once a flight, ON the beat the card scores against (no word, no tick: DUNK-NO-PRESS-MISS)
  // DUNK-NO-PRESS-MISS (b): "Press to flush" — one static line from take-off until the first slam press, the slam cue or the
  // resolve, rate limited per guest (core/DunkNoPress FlushHintGate). It asks for the same A press; nothing new is read.
  const flushGate = new FlushHintGate();
  let flushHintUp = false;
  function dropFlushHint(ctx: ModeContext): void { if (flushHintUp) { flushHintUp = false; ctx.setHud({ hint: '' }); } }
  // ── A+ P8 athlete hands ──
  const arms: { Left: ArmChain | null; Right: ArmChain | null } = { Left: null, Right: null };   // H1: built once at spawn
  let handIkT = 0;                            // H1: 0..1 ease of the wrist reach
  let handIkObs: Observer<Scene> | null = null, ikScene: Scene | null = null;
  let offFloorObs: { remove: () => void } | null = null;   // lane/motion-dunks: his floor shadow through a hang
  let hingeObs: Observer<Scene> | null = null; let motion: MotionLayers | null = null;   // DUNK MOTION phase 9: the arms' last writer (HandIK.hingeArmApply, through MotionLayers)
  const handIkTarget = new Vector3(), handIkPole = new Vector3();
  let clipToken = 0;                          // H5: a superseded clip's onEnd chain is dead (Babylon fires it on stop() too)
  // ── DUNK-HANDS-RIM (2026-09-08): the hands and the rim ──
  // Measured on 7a4cb80 (probe _dunk-hands-rim-probe, six makes): the flight parks the root 0.6 m in front of the rim, out of
  // the arm's reach — the ball hand never got nearer than 0.37 m to the iron at the jam's 0.95 weight, the ball left the palm
  // there and LERPED the last 0.45 m on its own (24–27 floating frames), and CONTACT (the hit-stop, the thud, the hoop) fired
  // when the ball was through the NET, 470 ms after the press (1150 ms with the windmill's sweep). Now the ball rides the
  // palm into the iron: the wrist target LAGS in (τ WRIST_LAG_TAU), the jam weight eases up (jamWeight), the root follows
  // through JAM_FOLLOW_M, the ball lets go on the frame it meets the ring (by geometry, CONTACT-RIM-SOUND — never on a timeout) and THAT is the
  // contact beat — the punch, the ring's dip, the net. SLAM held through the contact is a real rim hang (hangHold).
  const lagTarget = new Vector3(), _reachT = new Vector3(), _reachFwd = new Vector3(), _reachWant = new Vector3(); let lagLive = false;   // H1: the reach point the wrist trails — seeded from the clip's own hand when the reach comes on
  const _guardAt = new Vector3(), _revFrom = new Vector3(), _revAt = new Vector3(), _revSh = new Vector3(); const _heldSh = new Quaternion(), _heldEl = new Quaternion(); const GIVE_BACK_RADPS = 36; let heldArm: ArmChain | null = null, heldK = 0, revLed = false, revTurnedAt = -1, guardM = 0, guardInM = 0, guardOver = false;   // lane/motion-dunks: how far out the ball is held from the iron, and whether it is over it already
  const _againAt = new Vector3(), AIM_EASE_SEC = 0.1; let againW = 0;   // lane/motion-dunks: where the ball was aimed this frame, and with what weight
  let jamSec = -1;                            // seconds into the JAM (the press, or the windmill's release) — −1 outside it
  let jamContact = false;                     // the ball met the iron this attempt (released there, CONTACT fired)
  // DUNK-BALL-ARMS-RIM (2026-09-14): the make's ball goes over the lip and DOWN THROUGH the ring (RimFlush), out of the net to the
  // floor; from there — and after a clank — it is a LOOSE ball the sim keeps bouncing through the replay's aftermath, the judges
  // and the rival's turn. Measured on 8586f1e: the old lerp slid the ball through the iron and parked it, still, 0.6 m under the
  // ring for 74–171 frames; a miss froze mid-bounce 0.4–0.9 m off the floor the moment the attempt ended.
  let flush: FlushState | null = null, looseBall = false;
  const jamPrevBall = new Vector3(); let jamPrevLive = false;   // last jam frame's ball (the swept touch)
  const FLUSH_BEAT_SEC = 0.47;                // the verdict's beat after the contact (the old flush's length — the replay and the card keep their timing)
  let hangOn = false, hangHeldSec = 0;        // the rim hang: SLAM held through the contact — the body stays on the rim, the ring stays pulled
  // The follow-through + the pull-up: measured after the first pass (JAM_FOLLOW 0.2, no lift) the hand still stopped 0.33 m off
  // the iron at a full reach and a late press met the ring from 0.28 m UNDER it (root y 0.95). A dunker pulls himself up on the
  // iron: the root eases to JAM_Y (only ever up) and 0.3 m further in over the jam — from there the arm reaches the ring.
  const JAM_FOLLOW_M = 0.3, JAM_FOLLOW_TAU = 0.07, JAM_Y = 1.15, JAM_LIFT_TAU = 0.08, JAM_DROP_TAU = 0.1, JAM_Y_LEFT_EXTRA = 0.15;
  const RIM_RADIUS = 0.225;
  let airHeld = false;                        // H5: an aerial clip (finish / trick) holds its last frame until feet-down
  let landAbsorb: LandingAbsorbHandle | null = null;   // DUNK SWITCH-ON: the deep landing's leg absorb (mounted on the first deep landing)
  let landingClip: string = DUNK_LAND_ABSORB_CLIP;   // DUNK-LAND-CELEBRATE: feet-first absorb on every Flight Night landing
  let aerialClip: string = SPORT_CLIP.dunkScoreHang;     // the finish chosen at resolve (the replay re-plays it)
  let dropToFloor = false;                    // H5: the root falls to the floor (a miss from the release; a make after the replay)
  let dropVy = 0, liveLandAt = -1, liveHoldMs = LIVE_LAND_BEAT_MS;   // DUNK MOTION phase 11: the drop's speed (gravity), and when the feet came down live
  let liveCeleb: CelebId | null = null, liveCelebActive = false, liveCelebTimer: ReturnType<typeof setTimeout> | null = null, lastRotCeleb: RotCelebId | null = null;
  let landDriftVz = 0;   // DUNK-LAND-CELEBRATE: a decaying share of the approach speed through the absorb
  // DUNK MOTION phase 12: the triple cut is on (the pose replay owns the body — the old re-fly stands aside); the celebration the
  // player threw on the d-pad after the make; the stands' phones
  let cutting = false, celebPick: CelebId | null = null, phoneFlashes: PhoneFlashes | null = null;
  const cutSkip = new ReplaySkipGate(null);   // hoops-flow: a trigger pulled during the cut is the cut's until it is let go
  // THE MIC (owner, 2026-09-24: "add a MC announcer on the mic at the events so it has better commentary and audio"): the court's
  // MC calls the night — the welcome, who is up, the run, the make with the dunk's name, the judges' number, the misses, the rival,
  // the rounds, the winner — the sidekick answers the big ones, the stands shout, and the rival talks. Silent from take-off to the
  // iron (the beat ticks are the player's to hear; only the crowd reacts to a trick in the air).
  let mic: ModeMic | null = null, micOpened = false, micFiller = false;
  let soundGapUntil = 0;   // DUNK MOTION phase 12: the building holds its breath from the SLAM to the iron
  let celebFace: Vector3 | null = null;   // phase 12: the celebration is for the crowd — he turns to the court (and the verdict camera) for it
  /**
   * DUNK MOTION phase 11 — THE LANDING IS LIVE (the decode's "after": the hand lets go and the body drops, absorbing with bent knees
   * and the arms coming down in front — or it keeps the rim and swings under it). The make went straight to the replay with the
   * dunker still hanging at the rim, and he fell to the floor five seconds later, after it, at a constant 2.6 m/s. Now: off the iron
   * (or out of the hang), the drop under gravity in the flush's own let-go (arms down in front) and the brace legs, the land clip at
   * feet-down, a beat on the floor — and then the replay, which ends where he stands.
   */
  function cancelLiveCeleb(): void {
    if (liveCelebTimer) { clearTimeout(liveCelebTimer); liveCelebTimer = null; }
    liveCelebActive = false; liveCeleb = null; liveHoldMs = LIVE_LAND_BEAT_MS; landDriftVz = 0;
  }
  function startLiveCeleb(ctx: ModeContext, celeb: CelebId): void {
    if (liveCelebActive || finishing) return;
    liveCelebActive = true;
    const cz = CELEBRATIONS[celeb];
    { const away = player.root.position.subtract(rim); away.y = 0; if (away.lengthSquared() < 0.01) away.set(0, 0, 1); celebFace = player.root.position.add(away.normalize().scale(6)); }
    const from = whole.slam ? CELEB_FROM_CROUCH[cz.clip] ?? 0 : 0, cg = playClip(cz.clip, { fadeSec: from ? 0.3 : CELEB_BLEND_SEC, onEnd: () => playClip(SPORT_CLIP.idle, { loop: true }) });
    if (from && cg) cg.goToFrame(cg.from + from * (cg.targetedAnimations[0]?.animation.framePerSecond ?? 30));
    console.info(`[DUNK-CELEB] live ${celeb} (${cz.clip})${celebPick ? ' — thrown on the d-pad' : ''}`);
    if (cz.by) ctx.setHud({ call: `${cz.label} — ${cz.by!.toUpperCase()}` });
    if (celeb === 'spiderman' || celeb === 'itsover') SoundKit.play('crowdCheer', { volume: 0.55 });
    mic?.then({ moment: 'dunk.celeb', tags: [`celeb:${celeb}`] });
  }
  function liveLandThenJudge(ctx: ModeContext): void {
    if (finishing) return;
    if (player.root.position.y > 0.02) { if (whole.on) return; if (!dropToFloor) { dropToFloor = true; dropVy = 0; console.info(`[HANDS] off the iron — the drop from ${player.root.position.y.toFixed(2)} m`); } return; }
    if (liveLandAt < 0) {
      liveLandAt = performance.now(); phaseSec = 0; landingClip = DUNK_LAND_ABSORB_CLIP;
      landDriftVz = Math.max(-0.35, Math.min(0.35, holdRunSpeed * 0.12));
      if (airHeld) landNow();
      if (qteHit) {
        liveCeleb = pickLiveCelebration({ made: true, chosen: turn === 'player' ? celebPick : null, rivalId: turn === 'rival' ? foe.id : null, total: turn === 'rival' ? BAND_TOTAL.approval : 35, bands: BAND_TOTAL, seed: seedOf(`${round}:${dunkInRound}`), lastRot: lastRotCeleb });
        if (liveCeleb === 'roar' || liveCeleb === 'toosmall' || liveCeleb === 'itsover') lastRotCeleb = liveCeleb;
        liveHoldMs = holdEndMs(true, liveCeleb);
        if (liveCeleb) liveCelebTimer = later(() => startLiveCeleb(ctx, liveCeleb!), celebStartMs());
      } else liveHoldMs = holdEndMs(false, null);
      console.info('[HANDS] feet down, live'); return;
    }
    if (performance.now() - liveLandAt >= liveHoldMs) { liveLandAt = -1; cancelLiveCeleb(); void finishAttempt(ctx, true); }
  }
  let replayClipNow = 0;                      // DUNK-BALL-ARMS-RIM: the replayed flight's clip second (the reach gate)
  let replaying = false, replayAir = false, replayAerial = false, replayAirSec = 0, replayAerialAt = 0, replayPrevY = 0;   // H5: replay re-drive
  let launchRealMs = 0, resolveRealMs = 0, clipTimeAtResolve = 0;   // the live flight's real timing, for the replay's clip rate
  /** The contact and the ball through the net, on the recorder's clock (seconds). The replay ends on the net —
   *  everything after it is the body parked at rim height for the verdict beat, which played back as a motionless
   *  hero (measured: 0.9 s of it, arms inside a centimetre). 0 = it did not happen this attempt. */
  let flushRealSec = 0, netRealSec = 0;
  const rim = new Vector3(0, CFG.rimHeight, CFG.rimZ);
  const ebState = { inLeftHand: false };
  let stickX = 0, stickY = 0, stickUpInAir = false;   // (lane/motion-dunks: the stick was last pushed up after the feet left)
  // DUNK-SOFTS-NAMED (2026-09-08): the d-pad direction as it is physically held (any phase) and a trick button tapped before
  // the rise, kept for the rise — a direction held from the run-up or a tap as the feet left the floor was a silent nothing
  let heldDpad: 'up' | 'down' | 'left' | 'right' | null = null;
  let heldDpadKey = false;   // DUNK-GLASS-BOUNCE: the keyboard's arrows are the L stick (ArrowUp = run) — they never pick a runway variant
  let dpadPick: { dir: 'up' | 'down' | 'left' | 'right'; fired: boolean } | null = null;   // a pad d-pad held in the approach: the prop cycles on its RELEASE unless Y threw a variant under it
  // DUNK-BIOMECH (2026-09-08): a trick pressed before its cue beat is ARMED and fires on the beat (it replaces the pre-rise
  // queue: every trick has a named beat now, not just "the rise"); the 360's turn is a yaw LAYER on the hips the mode drives
  // from the cue (DunkSpin) — never authored into a clip, so no crossfade can leave it half-turned at the slam
  let armedAir: DunkTrick | null = null;
  // dunk-next phase 1 — THE FOUR-BEAT BAR (core/DunkBeats): RISE · HANG · PRE · SLAM, heard as a rising tick and drawn as the beat strip.
  // This flight's last beat crossed, its tricks as the strip shows them (the beat each went off on and how it was thrown), the grade an
  // ARMED trick was pressed with (it fires on its beat later), how the slam landed, and the strip last sent (the HUD hears changes only).
  let beatAt = -1, beatMarks: BeatMark[] = [], armedGrade: BeatGrade | null = null, beatSlam: SlamZone | null = null, beatStripSent = '';
  /** On the beat is BEAT_TOL_SEC either side, widened by the TV factor exactly as the slam window is (a mirrored picture is late). */
  const beatTol = (): number => BEAT_TOL_SEC * tvFactor;
  // ── dunk-next phase 8: THE HANG PUMP (core/DunkHangPump) ──────────────────────────────────────────────────────────────────────
  // RUN pressed again in the hang (RT · Space · the phone's RUN): the flight clock slows a little (the hang is longer in real time) and
  // the judges see it. Its slow is cut to end before THIS flight's slam read opens, so no part of the slam window is ever slowed.
  let pumpUsed = false, pumpStyle = 0, pumpCueUp = false, runDownWas = false;
  const PUMP_CUE = 'HANG PUMP — HIT RUN ON THE HANG';
  /** The clip second this flight's SLAM read opens: the window's edge less the buffer's reach (the update's own sums). Tricks and
   *  style taps only narrow the window later in the flight, so this is the earliest it can be. */
  function slamReadAtNow(): number {
    const openAt = EASTBAY_TIMING.extend - slamWindowNow() / 2;
    return openAt - slamBufferSec(openAt, SLAM_APEX_T, SLAM_BUFFER_SEC);
  }
  function hangPump(ctx: ModeContext): void {
    if (phase !== 'cinematic' || turn !== 'player') return;
    if (clipTime < EASTBAY_TIMING.rise) return;   // the take-off's own RUN coming back up is not a pump (and says nothing)
    const read = slamReadAtNow();
    const v = gradePump(clipTime, { tol: beatTol(), used: pumpUsed, slamReadAt: read });
    if (!v.ok) { refuse(ctx, pumpRefusalLine(v.why)); console.info(`[DUNK-PUMP] refused @${clipTime.toFixed(2)}: ${v.why} (slam read @${read.toFixed(2)})`); return; }
    pumpUsed = true; pumpStyle = v.style;
    ctx.juice.slowMo(v.slow, v.ms, { gameplay: true });   // the rise's own mechanism: the flight clock rides it, reduced motion keeps it whole
    SoundKit.play('whoosh', { pitch: 0.75, volume: 0.4 });
    if (v.grade === 'clean') SoundKit.play('uiTick', { pitch: 2.1, volume: 0.3 });
    ctx.camDirector.pulse(0.35, 0.4); ctx.feel?.impact?.(0.15);
    hype = Math.min(100, hype + (v.grade === 'clean' ? 3 : 1));
    flash(ctx, v.grade === 'clean' ? 'HANG PUMP · ON THE BEAT' : 'HANG PUMP', 650);
    if (pumpCueUp) { pumpCueUp = false; ctx.setHud({ hint: '' }); }
    console.info(`[DUNK-PUMP] ${v.grade} @${clipTime.toFixed(2)} (${Math.round(v.offsetSec * 1000)} ms off the hang) · ${v.slow}× for ${v.ms} ms → over @${pumpEndsAt(clipTime, v.ms).toFixed(2)}, the slam read @${read.toFixed(2)} · style +${v.style}`);
  }
  function pushBeats(ctx: ModeContext): void {
    const s = encodeBeatStrip({ at: beatAt, marks: beatMarks, slam: beatSlam, perfect: flightFlow(beatMarks, beatSlam).perfect });
    if (s !== beatStripSent) { beatStripSent = s; ctx.setHud({ beats: s }); }
  }
  // dunk-next phase 2 — ORIGINALITY (core/DunkOriginality): what the night has been shown and by whom (made dunks only, both dunkers),
  // where this flight left the floor (the range and the side are part of the idea), and the standing tips with the fresh-tonight line
  const nightMemory = new NightMemory();
  let launchRange = 0, launchSide = 'HEAD-ON';
  let standingTips: readonly string[] = RUNWAY_TIPS;
  /** The standing tips, rebuilt only when the night's memory changes (never per frame). */
  function refreshTips(): void { standingTips = [...RUNWAY_TIPS, freshTip(nightMemory, DUNK_TRICKS)]; if (feel('anim.wholeDunkOn', WHOLE_DUNK_ON) >= 0.5) standingTips = [...standingTips, WHOLE_TIP, ...(feel('anim.wholeScoopOn', WHOLE_SCOOP_ON) >= 0.5 ? [SCOOP_TIP] : [])]; }
  function clearBeats(ctx: ModeContext): void {
    beatAt = -1; beatMarks = []; armedGrade = null; beatSlam = null;
    if (beatStripSent !== '') { beatStripSent = ''; ctx.setHud({ beats: '' }); }
  }
  const spin = new DunkSpin();
  let spinPeak = 0, spinStepMax = 0;
  const armRoom = new ArmRoom();   // motion-bar
  let hipsNode: TransformNode | null = null, hipsBf: BindFrame | null = null;
  /** DUNK MOTION phase 3: the limb follower and the wrists (flight only: bodyW fades them in at the take-off, out on the floor). */
  let limbDrag: LimbDrag | null = null, wristLayer: WristLayer | null = null, bodyW = 0, lastBallHand: 'Left' | 'Right' = hs('Right');
  /** Drawn-frame counter for the reach's elbow-swing limit, and that limit (the dribble's 720°/s leaves the flush's own fast swing
   *  alone and stops the solver's 100°+ one-frame roll). */
  let ikFrame = 0; const REACH_SWING_RATE_DEG = 720;
  const hipsBindInv = Quaternion.Identity(), hipsRaw = Quaternion.Identity(), hipsOut = Quaternion.Identity(); let hipsLayered = false;
  let liveTricks: { clip: string; t0: number; speed: number }[] = [], liveSpin: SpinRecord = { turns: 0, from: 0, until: 0 };   // this attempt's air tricks, for the replay
  // ── DUNK-POSTURE (2026-09-08): the Posture Poses layer — see core/DunkPosture.ts ──────────────────────────────────
  // The clips key the hips and ONE spine bone: the thoracic chain, the clavicles and the head were never authored and held
  // whatever the run loop last left them (a mid-stride twist) for the whole flight. This layer owns them per window,
  // squares the chest to the rim (the spin subtracted), puts the eyes on the iron and strips the clip's own hip yaw.
  interface PpNode { n: TransformNode; raw: Quaternion; out: Quaternion; layered: boolean; bindChain: Quaternion }
  let ppFrame: TransformNode | null = null;
  const ppNodes: { spine: PpNode | null; spine1: PpNode | null; spine2: PpNode | null; neck: PpNode | null; head: PpNode | null; Left: PpNode | null; Right: PpNode | null; offArm: PpNode | null } = { offArm: null, spine: null, spine1: null, spine2: null, neck: null, head: null, Left: null, Right: null };
  const llNodes: { LeftFoot: PpNode | null; RightFoot: PpNode | null; LeftToeBase: PpNode | null; RightToeBase: PpNode | null } = { LeftFoot: null, RightFoot: null, LeftToeBase: null, RightToeBase: null };
  const llPitch = { Left: 0, Right: 0 };   // the eased ankle correction per side (rad)
  let ppSign: 1 | -1 = 1;                     // world yaw per frame-space yaw (−1 under a mirrored import root)
  let ppPose: PosturePose = clonePose(POSTURE.stance), ppWindow: PostureWindow = 'stance', ppTrick: string | null = null;
  /** DUNK MOTION phase 5: how open the chest is with the arms (0 at the shoulder, 1 a hand 0.55 m over it), and the most it opens. */
  let ppOpen = 0; const REACH_OPEN_DEG = 14;
  // DYNAMIC POSTURE on the RUNWAY only. The flight windows are choreography — rise / hang / extend / jam / brace
  // are paced to the flight clock and DynamicPosture's allowlist refuses them — but the approach is locomotion:
  // it ramps up to speed and it strafes between the obstacles, so it should lean and bank like a body running.
  const runMotion = new BodyMotion();
  /** This frame's runway velocity, for the posture tracker (the flight writes nothing here). */
  const runwayVel = { x: 0, z: 0 };
  let ppAim = 0, ppHeadYaw = 0, ppHeadPitch = 0, ppClipHipYaw = 0, ppChestYaw = 0;   // smoothed corrections (rad) and the readouts
  let ppOverride: PosturePose | null = null;  // dev probes: a stance forced on the rig (calibration)
  let replayRateNow = 0.5, replayTrickIdx = 0, replaySpinYaw = 0;
  let lookX = 0, lookY = 0, lookSeen = false; // R stick → the director's look orbit (Dunk play tip 2026-09-07)
  let holdRunSpeed = 0, airLean = 0;          // pad: hold-run speed this attempt; smoothed air lean from the stick
  const flight = new DunkFlight();               // Phase 6: trick-input flight
  const reveal = new ScoreReveal();              // Phase 7: staged judge reveal
  const crowd = new CrowdEnergy();               // Phase 7: building voice
  let revealed: JudgeScore[] = [];               // cards shown so far
  let momentum = new MomentumBus();            // Phase 6: shared Game-Breaker
  // YOUR TRACK IS WHAT PLAYS WHEN YOU WALK OUT.
  //
  // The Music Room brief names this as the first of three bindings and says, in capitals, that the room is
  // not the point without them. It was never built: before today DunkMode referenced WalkOut zero times and
  // `musicCredential` was consumed by nothing but its own test. The producer shipped; the consumer did not.
  //
  // The audio is the library's own rendered mixdown -- synthesised by SynthKit, so there is nothing
  // licensed here and nothing to ship. `resolveWalkOut` decides whether there is anything to play at all
  // (the song can have been deleted after it was chosen); this end only owns the element.
  let walkOut: WalkOut | null = null;
  let walkCue: WalkOutCue | null = null;
  // PIPELINES (2026-10-06): `new Audio()` at 0.45 played past SoundKit's buses (no music slider, no MC duck, the menu
  // soundtrack on top). WalkOutPlayer plays the same song through playOnMusicBus (−7 dB, music focus claimed), and with
  // no song of your own, an approved soundtrack hype track, credited on the HUD.
  const walkPlayer = new WalkOutPlayer();
  let walkCounted = false;                       // one play per night, counted when audio actually starts
  function startWalkOut(): void {
    walkPlayer.start(walkCue, () => {
      // COUNTED WHERE IT HAPPENS, and only if it actually started. An autoplay block is not a play, and
      // an engagement number that counts intentions is not an engagement number.
      if (walkCounted || !walkOut || !walkCue) return;
      walkCounted = true;
      walkOut = countPlay(walkOut); saveWalkOut(walkOut);
      StudioLibrary.countPlay(walkCue.songId);
    });
  }
  function stopWalkOut(): void { walkPlayer.stop(); }
  // WHAT THIS DUNK COST YOU TO GET. Three attempts, a growing penalty, and an optional called shot
  // (owner decisions, 2026-09-14). The rules live in core/DunkStakes.ts, including the invariant that
  // calling must never be strictly better than not calling; this end only holds the ledger and the input.
  let stakes: Stakes = freshStakes();
  // WHO YOU ARE FACING TONIGHT. The rival was situational (RivalNerve) but never SOMEBODY -- no name, no
  // style, nothing that changed when you came back. The roster walks rather than rolls, so night 2 is a
  // different opponent instead of a coin-flip that can hand you the same one twice.
  let foe: DunkRival = rivalForNight(1);
  let trickLabels: string[] = [];                // this attempt's thrown tricks
  // TV MODE (CONTROLLER-UNIVERSAL-MULTI, 2026-09-14). Mirroring to a TV delays the PICTURE, not the pad, so a player who
  // presses on what they see presses late. The host's TV MODE toggle widens the slam window by the display factor
  // (tvMode.ts, 1.35x) exactly as 3PT widens its release bands. Read once per jump at takeoff, never inside one — and
  // 1.0 with TV MODE off, so the direct-display window is the tuned 0.28 s byte for byte. Every read of the base window
  // (open/close, the scoring half, the hang pace to the resolve) goes through the one helper so they cannot disagree.
  let tvFactor = 1;
  // IMPROVE (2026-10-06): A GUEST'S FIRST JUMPS. The same kind of factor, for the same reason the TV one exists: the window a first-time
  // player meets is widened on their first two jumps (core/DunkAssist.guestSlamFactor, TUNED 1.4× → 1.2× → 1×) and is the tuned window
  // from the third on. Read at takeoff with the TV factor, never inside a jump; the rival's jumps are always 1×.
  let guestFactor = 1, playerJumps = 0;
  function slamWindowBase(): number { return CFG.qteWindowSec * tvFactor * guestFactor; }
  // IMPROVE (2026-10-06): the PRACTICE RUNWAY (free dunks: no judges, no rival, no attempt spent), the runway's standing tips, the
  // judges' reveal hurried by a held A, and the rim-hang prompt from the press to the iron.
  let practice = false;
  const PRACTICE_CHIP = 'PRACTICE · R1 TO LEAVE';
  let runwayHint = '', idleSec = 0, idleTipShown: string | null = null;   // runwayHint: the runway's own line, which a standing tip gives back
  const propMemory: Partial<Record<PropCategory, Prop>> = {};
  let revealHold = false, revealTail = -1;   // revealTail: seconds left of the beat after the reveal ends (−1 = none pending)
  const REVEAL_HOLD_SPEED = 3, REVEAL_TAIL_SEC = 0.4;
  let hangPrompt = false;
  const HANG_PROMPT = 'HOLD SLAM — HANG ON THE RIM';
  /** The attempt chip: the stakes on a judged dunk, PRACTICE on the practice runway. */
  function attemptChip(): string { return practice ? PRACTICE_CHIP : stakesLabel(stakes, calledLabel()); }
  const propAllowed = (p: Prop): boolean => !(p === 'oopalien' && skyTier?.kind !== 'saucer') && !(SPECIAL_PROPS.has(p) && !specialsOpen()) && refOpen('prop', p, unlocks);   // (dunk-next phase 6: + the won-nights ladder)
  const propLockLine = (p: Prop): string => !refOpen('prop', p, unlocks) ? [needLine('prop', p, unlocks), stakedRun() ? '' : jumpRoadLine('prop', p, unlocks)].filter(Boolean).join(' ') : p === 'oopalien' ? 'NO ALIENS OVER THIS COURT' : specialLockLine(p as 'kangaroo');
  function togglePractice(ctx: ModeContext): void {
    practice = !practice;
    if (!practice) challenge = null;   // dunk-next phase 6: a challenge lives on the practice runway
    ctx.setHud({ attempt: attemptChip(), challenge: challengeHud() });
    flash(ctx, practice ? 'PRACTICE RUNWAY — free dunks: no judges, no rival · R1 to go back' : 'BACK TO THE CONTEST', 1400);
    SoundKit.play('uiTick', { pitch: practice ? 1.5 : 0.9 });
    console.info(`[DUNK-PRACTICE] ${practice ? 'on' : 'off'}`);
  }

  /** IMPROVE (2026-10-06): THE MODE'S LIFE, for the deferred callbacks. The retry, the advance and the judges' beats were timeouts
   *  that checked only `phase === 'judging'` — still true after dispose — so leaving mid-reveal ran resetForNextAttempt on disposed
   *  meshes. `dispose` bumps the generation; a callback scheduled under an older one does nothing. */
  let modeGen = 0;
  function later(fn: () => void, ms: number): ReturnType<typeof setTimeout> { const gen = modeGen; return setTimeout(() => { if (gen === modeGen) fn(); }, ms); }
  const alive = (gen: number): boolean => gen === modeGen;

  function setPhase(p: Phase): void { phase = p; phaseSec = 0; if (typeof window !== 'undefined' && (window as { __FEL_QA__?: unknown }).__FEL_QA__) console.info(`[DUNK-PHASE] ${p}`); }   // QA trace only (agent bridge on)
  function setWin(w: Win): void { if (win === w) return; win = w; console.info(`[DUNK-WIN] ${w}`); }
  // DUNK-SOFTS-NAMED (2026-09-08): ONE banner channel. Every banner used to be `setHud({ banner }) + setTimeout(clear)`, so
  // a stale timeout from an earlier flash blanked whatever came after it (measured: LOST THE SELF-LOB's 1.2 s clear landed
  // on the MISSED verdict; a trick flash's clear cut the make's name). A flash clears only itself; a held line stays until
  // the next banner replaces it.
  let bannerSeq = 0;
  function flash(ctx: ModeContext, text: string, ms = 0): void {
    const id = ++bannerSeq;
    if (mqVenP1On()) mqL().answered(text);   // MQ-VEN P1
    ctx.setHud({ banner: text });
    if (ms > 0) setTimeout(() => { if (id === bannerSeq) ctx.setHud({ banner: '' }); }, ms);
  }
  function clearBanner(ctx: ModeContext): void { bannerSeq++; ctx.setHud({ banner: '' }); }
  /** A press that cannot do what it asked says why — never a silent nothing. */
  function refuse(ctx: ModeContext, why: string): void { if (mqVenP1On()) mqL().refused(why); SoundKit.play('uiTick', { pitch: 0.6, volume: 0.35 }); flash(ctx, why, 700); }
  // MQ-VEN P1 (fel.mq.venice.p1.inputLedger, default OFF): every dunk-path press gets one verdict (core/mqVenice/inputLedger.ts). The ledger
  // is made on first use, so with the switch off there is none; every call to it in this file sits behind mqVenP1On().
  let mqLedger: InputLedger | null = null;
  const mqL = (): InputLedger => (mqLedger ??= exposeDunkLedger(new InputLedger(), typeof window !== 'undefined' ? window : null, process.env.NODE_ENV));
  const mqSnap = (): LedgerSnap => ({ phase, clip: clipTime, turn, ai: aiFeeding, latch: slamLatch.committed, cutting, hold: revealHold, style, prop, practice, armed: armedAir?.id ?? null, tricks: trickLabels.length, runway: runwayLabels.length, beat: runwayBeat?.id ?? null, glass: glassArmed, taps: styleTaps, celeb: celebPick, pump: pumpUsed, curve: curveSide, queued: launchQueued, dbl: doubleLaunched, swung: boardSwung, ran: boardRan, sky: skyTapped, dubble: dubbleAir?.id ?? null });
  /** This attempt's named tricks, runway first — the flash, the make and the miss all read the same name. */
  const namedTricks = (): string => [...runwayLabels, ...trickLabels].join(' → ');
  /** The takeoff line for this attempt: the plain runway's gather line, or the obstacle's own (a car is a long jump). */
  const gatherLine = (): number => { const k = obstacleKindOf(prop); return k ? rim.z + OBSTACLE_SPECS[k].takeoffFromRim : CFG.gatherZ; };
  /** THE GATHER STRIDE as the lob timing sees it (the run eases to the flight's carry over the last stride). */
  /** DUNK MOTION phase 8: the speed push 1-2 ends at — the plant's own roll (PLANT_DRIFT_M over PLANT_SEC, by the foot), so the run,
   *  the plant and the flight are one continuous speed. */
  const gatherEndSpeed = (): number => (PLANT_DRIFT_M * launchProfile(footNow(), vectorLive(), vectorWallRun).carryMult) / PLANT_SEC;
  const gatherStrideSpec = (): GatherStride => {
    const vEnd = gatherEndSpeed();
    return { strideSec: GATHER_STRIDE_SEC, minM: GATHER_MIN_M, easeSec: GATHER_EASE_SEC, carryMps: Math.abs(rim.z + FLUSH_Z_AHEAD - gatherLine()) / Math.max(0.2, EASTBAY_TIMING.extend - PLANT_SEC),
      planDist: (v: number) => Math.max(GATHER_MIN_M, planGather(v, vEnd).dist), planSec: (d: number, v: number) => fitGather(d, v, vEnd).sec };
  };
  /** The run's time to the take-off line: a gather under way knows its own (its clip's remainder at its rate). */
  const timeToLine = (dist: number, v: number): number => (gatherRun ? (GATHER_CLIP_SEC - gatherRun.tau) / gatherRun.rate : runTimeToLineGather(dist, v, HOLD_RUN_MAX, HOLD_RUN_RAMP, gatherStrideSpec()));
  /** The take-off foot — the push foot of push 1-2 (the gather clips plant the rig's Left; mirrored, the Right). */
  const takeoffFoot = (): TransformNode | null => (hs('Left') === 'Left' ? feet.L : feet.R);
  const otherFoot = (): TransformNode | null => (hs('Left') === 'Left' ? feet.R : feet.L);
  /** The push: the take-off foot on the floor BEHIND the hips, the other swinging through — the gather clips' first pose. */
  function pushFootReady(): boolean {
    const f = takeoffFoot(), o = otherFoot(); if (!f || !o || !hipsNode) return false;
    const fp = f.getAbsolutePosition(), op = o.getAbsolutePosition(), hp = hipsNode.getAbsolutePosition();
    const sp = Math.hypot(runwayVel.x, runwayVel.z); if (sp < 0.5) return false;
    return fp.y < 0.13 && op.y > 0.15 && ((fp.x - hp.x) * runwayVel.x + (fp.z - hp.z) * runwayVel.z) / sp < -0.03;
  }
  /** The stride's clock off the take-off foot's strikes, and the dribble locked to it: one bounce a stride, the ball at the palm
   *  in the push's stance (PHI_AT_STRIKE). Only while running — a walk keeps the dribble's own pace. */
  function strideTick(speedMps: number): void {
    const f = takeoffFoot(); if (!f) return;
    const down = f.getAbsolutePosition().y < 0.13, now = performance.now() / 1000;
    if (down && !strideClock.planted && now - strideClock.at > 0.25) {
      if (strideClock.at > 0 && now - strideClock.at < 1.2) strideClock.period += (Math.min(1, Math.max(0.3, now - strideClock.at)) - strideClock.period) * 0.5;
      strideClock.at = now;
    }
    strideClock.planted = down;
    // the bounce held ON the stride every frame (a correction once a stride never caught up on a three-stride run: the ball was on the
    // floor at the push, p8dbg): the target phase runs one bounce a stride from PHI_AT_STRIKE at the take-off foot's strike
    if (dribble?.active && speedMps > 2.5 && strideClock.at > 0 && now - strideClock.at < 2 * strideClock.period) {
      const P = strideClock.period, target = PHI_AT_STRIKE + (now - strideClock.at) / P;
      let err = target - dribble.phase; err -= Math.round(err);   // (−0.5, 0.5]: + = the ball behind the feet
      strideClock.lockHz = Math.min(2, Math.max(0.5, 1 + DRIBBLE_LOCK_GAIN * P * err)) / P;
    } else strideClock.lockHz = 0;
  }

  /** Where the flight lands the body at the flush: the rim's front edge. */
  const FLUSH_Z_AHEAD = 0.6;
  const ballHandNode = (): TransformNode | null => boneNode(player.skeleton, ebState.inLeftHand ? 'LeftHand' : 'RightHand');
  /** DUNK MOTION phase 8: the ball is in the OFF hand (after a pass) — the rig's Right on the right-handed dunker. */
  const inOffHand = (): boolean => ebState.inLeftHand !== (hs('Right') === 'Left');
  const feetY = (): number => {
    let y = player.root.position.y;
    for (const f of [feet.L, feet.R]) if (f) { f.computeWorldMatrix(true); y = Math.max(y, Math.min(y + 2, f.getAbsolutePosition().y)); }
    // the lowest foot, never below the root: the feet are what clears the mesh
    let lo = Infinity;
    for (const f of [feet.L, feet.R]) if (f) lo = Math.min(lo, f.getAbsolutePosition().y);
    return Number.isFinite(lo) ? Math.max(player.root.position.y, lo - 0.05) : y;
  };

  // ── Dunk play tip (2026-09-07): camera-relative stick, facing from velocity ──
  /** The L stick as a world velocity: up = the camera's flat forward, right = its flat right, magnitude = speed. */
  // IMPROVE (2026-10-06): the per-frame vectors of the run and the flight are scratch — stickVel, the charge's facing, the meter's
  // head point and the camera's zero velocity each allocated every frame. Each is read inside the frame it is written, never kept.
  const _stickW = new Vector3(), _faceV = new Vector3(), _meterHead = new Vector3();
  const ZERO_VEL: Readonly<Vector3> = Vector3.Zero();   // never written: the director only reads the velocity it is handed
  function stickVel(ctx: ModeContext): Vector3 {
    const mag = Math.hypot(stickX, stickY);
    if (mag < 0.08) return _stickW.setAll(0);
    const k = (mag > 1 ? 1 / mag : 1) * APPROACH_SPEED;   // a keyboard diagonal is (1, 1) — cap the magnitude at one stick
    const f = ctx.camDirector.forwardFlat(), r = ctx.camDirector.rightFlat();
    return _stickW.set((r.x * stickX - f.x * stickY) * k, 0, (r.z * stickX - f.z * stickY) * k);   // up is −y on every source
  }
  /** HOOPS-DEPTH S1: the approach's locomotion model — the hoops gears (walk under `walkStick`, jog, HOLD = sprint), the
   *  loaded first step, the stop that scales with pace and the cut cost, on the dunk's own top speed. `stickVel` gives the
   *  camera-relative WORLD intent; the model takes stick space (+Y = −Z), so the world vector is folded back through the
   *  same top speed. Reset with the attempt (`approachMove.stop()`). */
  const approachMove = new CourtMovement({ ...DEFAULT_MOVEMENT, maxSpeed: APPROACH_SPEED, gears: GEARS_HOOPS, cutCost: CUT_COST_HOOPS });
  function approachStep(stickWorld: Vector3, dt: number): Vector3 {
    const st = approachMove.update(dt, stickWorld.x / APPROACH_SPEED, -stickWorld.z / APPROACH_SPEED, runHeld > 0.02);
    return st.vel;
  }
  /** Face the way we move (OneVOne / KarateEndless); a still hero keeps his last heading. Slewed at TURN_RATE (shortest
   *  arc) so a flick is a turn, not a snap. The root yaws by Euler — a rotationQuaternion (the replay's) would silently
   *  win over rotation.y, so it is cleared here. */
  function faceVel(v: Vector3, dt: number): void {
    if (v.x * v.x + v.z * v.z < 0.05) return;
    if (player.root.rotationQuaternion) player.root.rotationQuaternion = null;
    const want = Math.atan2(v.x, v.z);
    const d = Math.atan2(Math.sin(want - player.root.rotation.y), Math.cos(want - player.root.rotation.y));
    player.root.rotation.y = wrapYaw(player.root.rotation.y + Math.sign(d) * Math.min(Math.abs(d), TURN_RATE * dt));
  }
  /** Ease the Euler yaw toward a world point (k = fraction this frame). */
  function faceToward(target: Vector3, k: number): void {
    const want = Math.atan2(target.x - player.root.position.x, target.z - player.root.position.z);
    let d = want - player.root.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));   // the short way round
    player.root.rotation.y = wrapYaw(player.root.rotation.y + d * Math.min(1, k));
  }
  /** DUNK-FLAGSHIP Phase 7: the yaw still to turn (rad) before the back is square to the iron. */
  function reverseLeft(): number {
    const want = Math.atan2(rim.x - player.root.position.x, rim.z - player.root.position.z) + Math.PI;
    const d = want - player.root.rotation.y;
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
  }
  /** The REVERSE's turn: away from the iron at REVERSE_TURN_RATE, the short way round. */
  function faceAwayStep(dt: number): void {
    const want = Math.atan2(rim.x - player.root.position.x, rim.z - player.root.position.z) + Math.PI;
    let d = want - player.root.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const step = REVERSE_TURN_RATE * dt;
    player.root.rotation.y = wrapYaw(player.root.rotation.y + (Math.abs(d) <= step ? d : Math.sign(d) * step));
  }

  function clearProps(): void {
    obstacle?.dispose(); obstacle = null; obstacleToken++;
    // THE DISAPPEARING BALL (owner, 2026-09-19: "the ball needs to not glitch and disappear").
    // The oop passer holds the contest ball in his hand — the ball mesh is PARENTED to his hand bone — and disposing a
    // node in Babylon disposes its descendants. So every prop change that cleared the passer disposed the ball with
    // him, and the re-attach on the next line ran against a dead mesh. Measured with the dunk lab: on oopglass,
    // oopbounce, oopcorner and oopalien the scene held NO mesh named 'ball' for the whole attempt (343 of 343
    // samples), while plain and obstacle props — which have no passer — were clean.
    // Detach first: setParent(null) keeps the ball's world transform, and setupProp hands it back to the player.
    if (teammate && ball) releaseBall(ball);
    // IMPROVE (2026-10-06): ONE PASSER, KEPT. Every oop pick spawned a whole NPC (spawnNpc) and every prop change threw him away, so
    // scrolling the ring past the oops hitched on each. He is hidden and kept now (the ball is out of his hand first, above), and the
    // next oop shows him again where that oop needs him.
    if (teammate) { teammate.root.setEnabled(false); if (sparePasser && sparePasser !== teammate) sparePasser.dispose(); sparePasser = teammate; teammate = null; }
  }
  let sparePasser: SpawnedCharacter | null = null;
  /** IMPROVE (2026-10-06): THE PICK SETTLES BEFORE THE PROP IS BUILT. Each press of the prop ring ran setupProp (dispose + rebuild the
   *  obstacle, or the passer) — so scrolling five props built five. The build waits PROP_SETUP_DEBOUNCE_MS after the last press; the
   *  run (beginRun) and a runway beat take a pending build at once, so nothing launches over a prop that is not there yet. */
  const PROP_SETUP_DEBOUNCE_MS = 250;
  let propSetupTimer: ReturnType<typeof setTimeout> | null = null;
  function queuePropSetup(ctx: ModeContext): void {
    if (propSetupTimer) clearTimeout(propSetupTimer);
    propSetupTimer = later(() => { propSetupTimer = null; void setupProp(ctx); }, PROP_SETUP_DEBOUNCE_MS);
  }
  function flushPropSetup(ctx: ModeContext): void {
    if (!propSetupTimer) return;
    clearTimeout(propSetupTimer); propSetupTimer = null;
    void setupProp(ctx);
  }

  async function setupProp(ctx: ModeContext): Promise<void> {
    if (propSetupTimer) { clearTimeout(propSetupTimer); propSetupTimer = null; }   // a direct build supersedes a queued one
    clearProps();
    dribble?.update(0, 0, false); gatherLatched = false; gatherStride = false; gatherRun = null;
    if (!lob.live && ball && player) attachBallToHand(ball, player.skeleton, hand('RightHand'));   // DUNK-SOFTS-NAMED: a prop change hands the ball back (the passer had it)
    const kind = obstacleKindOf(prop);
    if (kind) {
      const token = ++obstacleToken;
      try {
        const o = await spawnDunkObstacle(ctx.scene, kind, rim, 'dunk_obstacle', CFG.heroUrl);   // the TETRIS stack uses the game's own bodies
        if (token !== obstacleToken || ctx.scene.isDisposed) { o.dispose(); return; }   // the prop changed under the load
        obstacle = o;
        if (phase === 'charge') o.start();   // IMPROVE (2026-10-06): built after the run began (a pick flushed by beginRun) — it rolls as beginRun would have started it
        if (o.dubble && ball) {   // DUNK MOTION phase 10: THE DUBBLE UP — the ball goes on the helper's head; the runner comes in empty-handed
          dribble?.update(0, 0, false); releaseBall(ball); ballSim.stop(); ball.setParent(o.dubble.ballAnchor); ball.position.setAll(0); ball.setEnabled(true);
          console.info(`[DUBBLE] ${o.spec.label}: the ball on the helper's head, ${(o.dubble.holderZ - rim.z).toFixed(2)} m out · take-off ${o.spec.takeoffFromRim.toFixed(2)} m`);
        }
      } catch { /* scene gone */ }
      return;
    }
    if (prop === 'oopalien') {   // THE ALIENS THROW IT (owner, 2026-09-18: "lob from the aliens") — no passer stands on the floor;
      // the ball waits in the saucer's belly port until the rise
      releaseBall(ball); ballSim.stop();
      ball.position.set(skyRoot ? skyRoot.position.x : 0, SKY.underY - 0.18, skyRoot ? skyRoot.position.z : gatherLine() - SKY.zAhead);
      ball.setEnabled(true);
      console.info('[HANDS] ball → the saucer');
      return;
    }
    if (isOop(prop)) {   // every oop variant needs the passer standing there
      const token = ++obstacleToken;
      // the billboard oop's passer stands on the RUNWAY side of the line near the centre: the corner signs face up the runway, and
      // from the rim side there is no bank (the solve refuses a throw from behind the face)
      const passerAt = prop === 'oopcorner' ? new Vector3(4.0, 0, gatherLine() + 5.0) : prop === 'oopglass' ? new Vector3(OOP_GLASS_PASSER_X, 0, CFG.rimZ + OOP_GLASS_PASSER_FROM_RIM_M) : new Vector3(-3.4, 0, CFG.rimZ + 1.6);   // Phase 4: the glass oop's passer at the elbow (from the wing its mirror point is off the board)   // the billboard oop: down the left side, so the mirror line meets the sign near its centre (from x −1.2 it crossed 3 m off it, measured)
      if (sparePasser) {   // IMPROVE (2026-10-06): the kept passer, shown again where this oop wants him
        teammate = sparePasser; sparePasser = null;
        teammate.root.position.copyFrom(passerAt); teammate.root.setEnabled(true);
        teammate.animator.play(SPORT_CLIP.teammateIdle, { loop: true });
      } else {
        const npc = await CharacterPipeline.spawnNpc(ctx.scene, CFG.heroUrl, { position: passerAt, tint: '#22d3ee', startClip: SPORT_CLIP.teammateIdle });
        if (token !== obstacleToken || ctx.scene.isDisposed) {   // the prop changed under the load — never let the passer take the ball with him
          if (ball) releaseBall(ball);
          if (!ctx.scene.isDisposed && !sparePasser) { neverBindPose(npc.animator, SPORT_CLIP.teammateIdle); installSafePlay(npc.animator, 'dunk-teammate'); npc.root.setEnabled(false); sparePasser = npc; } else npc.dispose();   // IMPROVE (2026-10-06): kept for the next oop
          return;
        }
        teammate = npc;
        neverBindPose(teammate.animator, SPORT_CLIP.teammateIdle);
        installSafePlay(teammate.animator, 'dunk-teammate');
      }
      // DUNK-SOFTS-NAMED: the passer holds the ball from the moment he is picked — the dunker runs up empty-handed and the
      // ball never jumps to the far palm at the takeoff (it sat in the dunker's hand until the launch frame: a 3.4 m pop)
      if (!lob.live && (phase === 'approach' || phase === 'charge')) { attachBallToHand(ball, teammate.skeleton, 'RightHand'); console.info('[HANDS] ball → passer'); }
    }
  }

  /**
   * DUNK MOTION phase 11 (owner, 2026-09-23: "fix the rivals dunk, it needs to look like one of the users attempts or like another
   * person was playing"). Everything the attempt pipeline hangs on a BODY — the arm chains, the feet, the hips' turn layer, the
   * posture chain, the limb followers and wrists, the dribble, the hinged arms, the replay's recorder, the hero the camera guards —
   * in one place, so the rival's turn can hand the SAME pipeline to the rival's body (swapBodies) and he dunks the way a player
   * does: the run on the stick, push 1-2, the take-off, his tricks, the slam on a timing of his own, the flush, the replay.
   */
  /**
   * The rival's body: the person this rival IS (DunkRivals `body`), set up exactly the way the one rival body always was.
   * ASSET-POLISH (2026-10-05): every rival spawned on the shared hero URL with no tint, so the roster seeded all five on
   * `opponent-0` from a two-body cast, and TY, PILOT, ZO and STACK all wore CASS's face. A missing body key falls back to
   * the old path rather than failing the load.
   */
  async function spawnRivalBody(ctx: ModeContext, who: DunkRival): Promise<SpawnedCharacter> {
    // spawnNpc is explicit: the rival must NEVER wear the player's identity, or you end up dunking against yourself.
    const body = await CharacterPipeline.spawnNpc(ctx.scene, rosterBodyUrl(who.body) ?? CFG.heroUrl, {
      position: new Vector3(3.2, 0, CFG.rimZ + 3), startClip: SPORT_CLIP.idle,
      // A baked roster body: kit/skin/hair/shoes are in the GLB. No jersey tint wash; that used to clone the hero as a twin.
    });
    neverBindPose(body.animator, SPORT_CLIP.idle);
    installSafePlay(body.animator, 'dunk-rival');
    applyInertialBlend(body.animator);   // AF-1: off (the knob's default) leaves the rival linear
    // DUNK MOTION phase 11: the rival is right-handed too (owner: "every dunk, every body") — and he dunks through the player's own
    // pipeline on his turn, so he needs the same mirrored family
    if (RIGHT_HANDED) {
      const groups = (body.animator as unknown as { groups: Map<string, AnimationGroup> }).groups;
      const done = mirrorGroupsInPlace([...groups.values()].filter((g) => g.name.startsWith('dunk_')), body.skeleton);
      console.info(`[DUNK-HAND] the rival right-handed: ${done.length} dunk clips mirrored`);
    }
    ctx.groundLock?.track(body.root, body.skeleton);
    console.info(`[DUNK-RIVAL] ${who.name} walks out as ${who.body}`);
    return body;
  }
  /** GO AGAIN's new rival gets their own body. Loading is async and the night starts on the next frame, so the old body
   *  stays until the new one is ready, and the swap only lands on the PLAYER's turn: swapBodies() trades `player` and
   *  `rival` during the rival's dunks, and replacing `rival` then would dispose the player. */
  let rivalSwapToken = 0;
  async function swapRivalBody(ctx: ModeContext, who: DunkRival): Promise<void> {
    const token = ++rivalSwapToken;
    let next: SpawnedCharacter;
    const kept = takeFinalistBody(ctx, who.id);   // RUNUP-STALL-2b: the preload (knob on) already set this finalist up, hidden
    if (kept) next = kept;
    else try { next = await spawnRivalBody(ctx, who); } catch (e) { console.error('[DUNK-RIVAL] body swap failed; keeping the current body', e); return; }
    while (turn !== 'player' && token === rivalSwapToken && !ctx.scene.isDisposed) await new Promise((r) => setTimeout(r, 250));
    if (token !== rivalSwapToken || ctx.scene.isDisposed) { ctx.groundLock?.untrack(next.root); next.dispose(); return; }
    const old = rival;
    if (old) { next.root.position.copyFrom(old.root.position); next.root.rotation.y = old.root.rotation.y; }   // (none yet: he stands where he spawned)
    rival = next;
    if (old) { ctx.groundLock?.untrack(old.root); old.dispose(); }
    rivalClipToken++; rivalClip(SPORT_CLIP.idle, { loop: true });
  }

  // ── FIRST-DUNK-BUDGET (2026-10-17): THE CONTEST SET ────────────────────────────────────────────────────────────────────
  // Dunk 1 loads what dunk 1 needs — the court, the hoop, the ball and you (PM: "before dunk 1, load only the Venice court, the
  // ball, the hoop and one player"). The first download was ~25 MB, and a phone on 4G was still pulling it when the load timer
  // failed it. The rest comes once your first dunk is in: his body first (his turn follows your second dunk), then the venue's
  // dressing and its onlookers, the corner bus and tent, the booth's voices and a catalogue walk-out. A guest who leaves after
  // one dunk never downloads it.
  let contestSetStarted = false;
  // PERF-834-LCP (b): every late step waits while a dunk is in the air (takeoff → the slam / finishAttempt) — see flightGate.ts
  const flightGate = createFlightGate(() => phase === 'cinematic' || (phase === 'resolve' && !finishing), () => !ended);
  let rivalArrival: Promise<void> | null = null;
  let awaitingRival = false;   // his turn is up and his body is still on its way: the judging beat holds (rivalRound)
  const contestDefer = createContestDefer();   // RUNUP-STALL-1: a set asked for mid-dunk waits for the landing (update() starts it)
  const dunkQuiet = (): boolean => isQuietDunkPhase(phase) && !replaying;   // only rivalTurn/fieldCut/contestOver, no replay running
  let contestHisTurn = false;   // RUNUP-STALL-1 v3: his turn is up (rivalRound) and needs his body: the set starts now, between dunks
  function startContestSet(ctx: ModeContext): void {
    if (contestSetStarted || ctx.scene.isDisposed) return;
    // DEMO-MODELS-1 item 3: the set is about to queue (not a quiet beat), so with DUNK_RIVAL_PREFETCH_ENABLED on his body FILE is
    // fetched now, network only (dunkRivalPrefetch.ts has the root cause); off, nothing is fetched, as before
    if (!contestHisTurn && !dunkQuiet()) void prefetchRivalBody(rosterBodyUrl(foe.body), demoModelFlags().rivalPrefetch);
    if (!contestHisTurn && !contestDefer.ask(dunkQuiet())) { console.info('[DUNK-BUDGET] not a quiet beat — the contest set waits for one'); return; }
    contestSetStarted = true;
    console.info('[DUNK-BUDGET] dunk 1 is in — the contest set loads now (his body first)');
    // FDB-2 (2026-10-17): the same moment on the page's own clock. AM's run counted CASS's body (rivals/jinx.glb) "before dunk 1",
    // but it is the line after this one — requested 2.3 ms after the console line (measured, prod build) — and a harness that
    // stamps the console line when its own process receives it can land later than the request. Resource Timing's startTime
    // and this mark share one clock: a request with startTime >= the mark's is after dunk 1.
    try { performance.mark('fel:dunk1-in'); } catch { /* no User Timing: the console line still says it */ }
    // FDB-2 (PM, 2026-10-17): the menu soundtrack's first song (a 0.43–0.51 MB preview) waited on /try for this moment; it starts now
    soundtrackFirstDunkIn();
    phoneSkinFirstDunkIn();   // lane/phone-skin2048 (FDB-4): on /try the phone's 2048 KTX2 skin map loads only now
    rivalArrival = bringRival(ctx);
    void rivalArrival.finally(() => whenQuietBeat(dunkQuiet, () => ctx.scene.isDisposed)).then(() => {   // RUNUP-STALL-1: and what follows him waits for a quiet beat
      if (ctx.scene.isDisposed) return;
      // the venue's set and the corner props in one breath: the tent and the bus are each one download, shared (copyKitModel)
      void dunkVenue?.mountDressing();
      void readVerifiedVertical(ctx);   // dunk-flagship Phase 9: the verified jump's road on the ladder (after dunk 1, out of the air)
      parkCornerProps(ctx);
      mic?.loadAudio();
      if (!walkCue) void walkPlayer.prepare(null, (line) => ctx.setHud({ walkOutNow: line })).then(() => { if (!ended && !ctx.scene.isDisposed) startWalkOut(); });
    });
  }
  /** His body, tried again (backing off) until it lands: on a dead line the night waits at his turn instead of failing. */
  let rivalBringing: Promise<void> | null = null;   // RUNUP-STALL-2: one load of his body at a time (the preload and the contest set share it)
  async function bringRival(ctx: ModeContext): Promise<void> {
    if (rivalBringing) return rivalBringing;
    rivalBringing = bringRivalOnce(ctx);
    try { await rivalBringing; } finally { rivalBringing = null; }
  }
  async function bringRivalOnce(ctx: ModeContext): Promise<void> {
    for (let tries = 0; !rival && !ctx.scene.isDisposed; tries++) {
      await flightGate.clear();   // PERF-834-LCP (b): no request starts in a flight (a retry lands after the slam)
      try {
        // spawnNpc is explicit: the rival must NEVER wear the player's identity, or you end up dunking against yourself.
        rival = await spawnRivalBody(ctx, foe);
      } catch (e) {
        const wait = Math.min(8000, 1000 * 2 ** tries);
        console.warn(`[DUNK-BUDGET] the rival's body did not load (try ${tries + 1}) — again in ${wait} ms`, e);
        await new Promise((r) => setTimeout(r, wait));
      }
    }
    // PERF-834-LCP (b): the rest of the contest set (dressing, bus, tent, voices, walk-out) rides on this promise — it starts after a slam
    await flightGate.clear();
  }
  // ── RUNUP-STALL-2 (a): THE PRELOAD (feel knob dunk.preloadSet, default off) ────────────────────────────────────────────
  // Knob on: behind the contest intro on the first runway, his body, then the venue dressing and its five onlookers (one a
  // frame), then every shader the scene will draw, the slam's sparks and confetti included. The run is held (beginRun)
  // until it is all in, or PRELOAD_CAP_MS passes. The contest set still starts after dunk 1 (its mark, its soundtrack, its
  // corner props and voices); his body and the onlookers are already here by then, so it has nothing heavy left to set up.
  let preloadHold = false;
  async function preloadContestSet(ctx: ModeContext): Promise<void> {
    if (preloadHold || ctx.scene.isDisposed) return;
    // lane/trydunk-bytes (FDB-4: the guest's bar of record, < 8,000,000 B before dunk 1): on /try the preload waits for the first dunk
    // (firstDunkHold, released at the contest set's fel:dunk1-in mark with the soundtrack and the 2048 skin), and the guest's first
    // runways are not held for it: dunk 1 has the court, the hoop, the ball and you, as FIRST-DUNK-BUDGET shipped it. Every other
    // page, /play/dunk included, preloads here at once, as before.
    if (heldForDunk1()) {
      console.info('[DUNK-PRELOAD] /try: the contest loads once the first dunk is in');
      await dunk1OnTry();
      if (preloadHold || ctx.scene.isDisposed) return;
    }
    preloadHold = true;
    setMaskOnePerFrame(ctx.scene, true);   // RUNUP-STALL-4: each body's mask fitting on its own frame (this scene, knob on)
    dunkVenue?.paceDressing?.();   // RUNUP-STALL-4: the venue's dressing jobs one a frame
    const t0 = performance.now();
    console.info('[DUNK-PRELOAD] the contest loads behind the intro (his body, the onlookers, the shaders)');
    // RUNUP-STALL-3: a frame between the heavy steps (each body, the particles, each shader batch), and the card's bar
    const frame = (): Promise<void> => nextFrameOf(ctx);
    let lifted = false;   // lane/dunk-card: once the hold has lifted (all in, or the cap), the card is gone and the steps still loading write no progress
    const progress = (f: number): void => { if (!lifted) ctx.setHud({ preloadReady: Math.round(Math.max(0, Math.min(1, f)) * 100) / 100 }); };
    progress(0);
    const work = (async () => {
      await bringRival(ctx);
      if (ctx.scene.isDisposed) return;
      progress(0.15); await frame();
      await dunkVenue?.mountDressing();
      progress(0.2); await frame();
      await Onlookers.settled(ctx.scene);
      if (ctx.scene.isDisposed) return;
      progress(0.5); await frame();
      await prespawnFinalists(ctx);   // RUNUP-STALL-2b: both possible finalists, hidden (their shaders warm below with the rest)
      for (const b of [rival, ...finalistBodies.values()]) { if (!b || ctx.scene.isDisposed) continue; await frame(); motionFor(b); }   // RUNUP-STALL-5: his and the finalists' motion layers, one body a frame (the swaps reuse them)
      if (ctx.scene.isDisposed) return;
      progress(0.65);
      // phase1-close (perf.dunkWarmClear): a warm burst's particles are taken out once the frame that drew them ends (its shader is in by then)
      const warmClear = feel('perf.dunkWarmClear', PRELOAD_WARM_CLEAR) >= 0.5 ? EffectsKit.clearWarmBursts(ctx.scene, (at) => at.y < -50) : null;
      for (const kind of PRELOAD_BURSTS) { await frame(); EffectsKit.burst(ctx.scene, new Vector3(0, -60, 0), kind, 0.05); }   // the slam's particles, under the court: one kind a frame
      await frame();
      warmClear?.dispose();
      progress(0.7);
      const pairs = await warmSceneShaders(ctx.scene);   // RUNUP-STALL-3: WARM_BATCH pairs a frame on the scene's own clock
      progress(1);
      console.info(`[DUNK-PRELOAD] in after ${Math.round(performance.now() - t0)} ms (${pairs} shader pairs)`);
    })();
    try { await Promise.race([work, new Promise<void>((r) => setTimeout(r, PRELOAD_CAP_MS))]); }
    catch (e) { console.warn('[DUNK-PRELOAD] failed; the set loads between rounds', e); }
    finally { preloadHold = false; }
    lifted = true;   // lane/dunk-card: past the cap the work keeps loading (its result still lands) but never re-shows the card
    if (!ctx.scene.isDisposed) ctx.setHud({ preloadReady: null });   // RUNUP-STALL-3: the card goes with the hold
  }
  /** RUNUP-STALL-3: resolves on the scene's next frame (at once on a disposed scene). */
  function nextFrameOf(ctx: ModeContext): Promise<void> {
    return new Promise((r) => { if (ctx.scene.isDisposed) r(); else ctx.scene.onBeforeRenderObservable.addOnce(() => r()); });
  }
  // ── RUNUP-STALL-2b: THE FINALISTS, SET UP AHEAD (knob dunk.preloadSet; only the preload fills this) ─────────────────────
  // AM's c9e199db trace: the cut's walk-out (finishCut → swapRivalBody) set up a whole body (431 + 338 ms) at the start of your
  // final run-up. With the knob on, the preload spawns both rivals who can walk out, hidden and off the ground lock, one at
  // a time; the swap takes the one who made the cut and the other goes. Knob off: the map stays empty and the swap spawns.
  const finalistBodies = new Map<string, SpawnedCharacter>();
  async function prespawnFinalists(ctx: ModeContext): Promise<void> {
    for (const id of finalistCandidates(field, foe.id, PLAYER_ID)) {
      if (finalistBodies.has(id) || ctx.scene.isDisposed) continue;
      await nextFrameOf(ctx);   // RUNUP-STALL-3: one body a frame
      try {
        const body = await spawnRivalBody(ctx, rivalById(id));
        ctx.groundLock?.untrack(body.root);
        body.root.setEnabled(false);
        if (ctx.scene.isDisposed) { body.dispose(); return; }
        finalistBodies.set(id, body);
      } catch (e) { console.warn(`[DUNK-PRELOAD] finalist ${id} did not set up — the cut spawns him`, e); }
    }
  }
  /** The hidden finalist for `id`, shown and back on the ground lock; the other hidden finalists are dropped. Null: spawn him. */
  function takeFinalistBody(ctx: ModeContext, id: string): SpawnedCharacter | null {
    const body = finalistBodies.get(id) ?? null;
    if (!body) return null;
    finalistBodies.delete(id);
    dropFinalistBodies(ctx);
    body.root.setEnabled(true);
    ctx.groundLock?.track(body.root, body.skeleton);
    console.info(`[DUNK-PRELOAD] ${id} walks out on the body the preload set up`);
    return body;
  }
  function dropFinalistBodies(ctx: ModeContext | null): void {   // null: the mode is going (its ground lock with it)
    for (const body of finalistBodies.values()) { ctx?.groundLock?.untrack(body.root); body.dispose(); }
    finalistBodies.clear();
  }
  /** The corner props: the bus (Orbit's shuttle) across the right corner, the tent across the left. A face counts for the
   *  rebound and the wall run once its prop stands on it (parkedPanes) — nobody kicks off a bus they cannot see. */
  function parkCornerProps(ctx: ModeContext): void {
    const scene = ctx.scene;
    // ORBIT parks a SPACE SHUTTLE where every other court parks the hoopbus (owner, 2026-09-18: "make the bus a space shuttle
    // in the space one", then his own Meshy export: "swap that shuttle in for the other one" — baked to 6.4 m by scripts/meshy/bake-prop.py)
    const rideKey = ride.kind === 'shuttle' ? 'shuttle' : 'hoopbus';
    void copyKitModel(scene, 'meshy', rideKey, `dunk_${rideKey}`).then(async (r) => {
      await flightGate.clear();   // PERF-834-LCP (b): a prop that lands mid-flight parks after the slam
      if (scene.isDisposed) return;
      parkOnPane(r, panes[0], 6.4); sideProps.push(r); parkedPanes.push(panes[0]);
      const { max } = r.getHierarchyBoundingVectors(true); console.info(`[DUNK-PARKOUR] ${rideKey} parked on the right corner (roof ${max.y.toFixed(2)} m)`);
    }).catch((e) => console.warn(`[DUNK-PARKOUR] ${rideKey} did not load`, e));
    if (ride.kind !== 'shuttle') void copyKitModel(scene, 'racing', 'tent', 'dunk_tent').then(async (root) => {
      await flightGate.clear();   // PERF-834-LCP (b)
      if (scene.isDisposed) return;
      parkOnPane(root, panes[1], 4.2); sideProps.push(root); parkedPanes.push(panes[1]);
      console.info('[DUNK-PARKOUR] tent on the left corner (no sign)');
    }).catch((e) => console.warn('[DUNK-PARKOUR] tent did not load', e));
  }
  // RUNUP-STALL-5 (2026-10-30, knob dunk.preloadSet): THE SWAP BETWEEN TURNS. AM's desktop gate on 99d89dd5 had two 77 ms tasks,
  // judging → approach (rivalRound → swapBodies) and judging → fieldCut (endRivalTurn → swapBodies): each swap re-ran bindBody,
  // whose MotionLayers.forBody reads the new dunker's hand meshes' skinned vertices for the wrist axis (handPointsFromMeshes).
  // With the knob on, a body's layers are built once (the preload builds his and the finalists') and a swap reuses them, reset.
  // Off: built on every bind, exactly as before.
  const motionByBody = new WeakMap<object, MotionLayers>();
  const motionCacheOn = (): boolean => feel('dunk.preloadSet', DUNK_PRELOAD_SET_ON) >= 0.5;
  /** Knob on: this body's layers from an earlier bind (or the preload), reset; null (always, knob off): bindBody builds them. */
  function motionReused(b: typeof player): MotionLayers | null {
    if (!motionCacheOn()) return null;
    const hit = motionByBody.get(b.skeleton) ?? null;
    hit?.reset();
    return hit;
  }
  /** Knob on: keep the layers bindBody built for this body. */
  function motionKeep(b: typeof player, m: MotionLayers): void { if (motionCacheOn()) motionByBody.set(b.skeleton, m); }
  /** The preload: build a body's layers ahead of its first bind (knob on: the preload is the only caller). */
  function motionFor(b: typeof player): MotionLayers {
    const hit = motionReused(b); if (hit) return hit;
    const m = MotionLayers.forBody(b.skeleton, { bind: bindFrame(b.skeleton), meshes: b.root.getChildMeshes(false).filter((m) => !!m.skeleton && m.getTotalVertices() > 0) as never, wrists: true });
    motionKeep(b, m); return m;
  }
  function bindBody(ctx: ModeContext): void {
    // A+ P8 H1: the arm chains once (the eastbay's left hand carries the ball after the hand-off); the reach is applied
    // AFTER the clips evaluate, on top of the frame's pose — the slot the dribble's HandIK and foot planting use
    arms.Left = armChain(player.skeleton, 'Left'); arms.Right = armChain(player.skeleton, 'Right');
    if (!arms.Right) console.warn('[FEL-DUNK] no Right arm chain on this rig — the hang wrist reach is off');
    feet = { L: boneNode(player.skeleton, 'LeftFoot'), R: boneNode(player.skeleton, 'RightFoot') };   // DUNK-CONTROL-JUICE: the clear test's feet
    // DUNK-BIOMECH: the hips carry the trick spin as a yaw layer (bind-relative, the clips' own degree convention)
    hipsNode = boneNode(player.skeleton, 'Hips'); hipsBf = bindFrame(player.skeleton); hipsLayered = false;
    if (hipsNode) { const b = hipsBf.bind.get(hipsNode)?.q ?? Quaternion.Identity(); hipsBindInv.copyFrom(b).invertInPlace(); } else console.warn('[FEL-DUNK] no Hips node on this rig — the 360 turn is off');
    if (!feet.L || !feet.R) console.warn('[FEL-DUNK] no foot bones on this rig — the obstacle clear reads the root');
    setupPosture();   // DUNK-POSTURE: the thoracic chain, the clavicles and the head, and the frame's yaw sense
    // HOOPS MOTION phase 3c: the limb followers, the wrists (their axis off the body's own hand mesh) and the hinged arms are built by
    // MotionLayers.forBody — this construction, lifted so every hoops body can mount the same layers; the contest calls them from the
    // same places as before (applyLimbDrag / applyWrists / the hinge observer below)
    const reusedMotion = motionReused(player);   // RUNUP-STALL-5: with dunk.preloadSet on, a body's layers are built once (null: build)
    if (reusedMotion) motion = reusedMotion; else
    motion = MotionLayers.forBody(player.skeleton, { bind: hipsBf, arms, meshes: player.root.getChildMeshes(false).filter((m) => !!m.skeleton && m.getTotalVertices() > 0) as never, wrists: true });
    limbDrag = motion.drag; wristLayer = motion.wrists;
    motionKeep(player, motion);   // RUNUP-STALL-5 (knob on only)
    if (ikScene && handIkObs) ikScene.onAfterAnimationsObservable.remove(handIkObs);
    // lane/motion-dunks: on the iron (or up in the whole take) his floor shadow stays on the floor; after 1.6 s it lit up under his feet in the air
    { const sc = ctx.scene, o = sc.onAfterAnimationsObservable.add(() => { const r = player?.root, own = (whole.on || (hangOn && whole.slam)) && (r?.position.y ?? 0) > 0.02, up = hangOn || own; if (r && own !== whole.flown) { whole.flown = own; setBodyFlown(r, own); setPlantingSeated(player.skeleton, own); }   // (and no foot of his is planted up there, nor under a hang after it: they stood still in the air while the body moved)
      if (r && !!r.metadata?.[OFF_FLOOR] !== up) r.metadata = { ...r.metadata, [OFF_FLOOR]: up }; }); offFloorObs?.remove(); offFloorObs = { remove: () => { sc.onAfterAnimationsObservable.remove(o); } }; }
    ikScene = ctx.scene; handIkObs = ctx.scene.onAfterAnimationsObservable.add(() => { handIkApply(); if (hangOn && whole.w > 0 && !replaying) wholeDraw(); });
    dribble?.dispose();
    dribble = mountBallCarry({ scene: ctx.scene, ball, root: player.root, skeleton: player.skeleton, side: hs('Right'), params: { ...DEFAULT_DRIBBLE, hzIdle: 1.8, hzFast: 2.8 } });
    // DUNK MOTION phase 9 (owner: "fix the orientation of the joints" · "fix the off arm on all the dunks"): THE HINGED ARM, after every
    // writer of the arms (registered after the dribble's own IK): the elbow bends about its hinge, the forearm's twist turns no faster
    // than a forearm does — the one-frame twist flips (92° at the slam's press, 90° on the gather's off arm) become turns
    if (hingeObs) ctx.scene.onAfterAnimationsObservable.remove(hingeObs);
    hingeObs = ctx.scene.onAfterAnimationsObservable.add(() => { if (MOTION_OFF || !player || whole.w > 0.5) return; const dt = motionDt(); motion?.applyHinges(dt, ikFrame, ARM_TWIST_RATE_DEG); });
    // DUNK-BALL-ARMS-RIM: the replay puts the ball back in what it rode — the hand it was in, the body while it dribbled
    replay?.dispose(); replay = new DunkReplayRecorder(ctx.scene, player.root, ball, ctx.camera as never, () => (ball.parent ? ball.parent as TransformNode : dribble?.active ? player.root : null));
    // DUNK MOTION phase 12: the recorder keeps the body's pose as DRAWN (the hips first — they carry the clips' height)
    { const nodes = player.skeleton.bones.map((b) => b.getTransformNode()).filter((n): n is TransformNode => !!n);
      const hi = nodes.findIndex((n) => /Hips/.test(n.name)); if (hi > 0) nodes.unshift(...nodes.splice(hi, 1));
      replay.setPoseNodes(nodes); }

    // lane/anim-polish: the dunker's planted feet on the run-up and his free hand on the ball (drawn only, put back after the draw); the
    // head stays the posture's (the iron). Mounted last: after the dribble, the hand IK and the hinge.
    // A PLAIN BUG (lane/motion-dunks, 2026-12-25): a skinned part is culled by a box that stays where the part stands on the floor, so with the
    // knees up under the rim the camera kept the legs and lost the SHOES (bare stumps for 0.3 s, today's body and today's moves). He is always
    // in the contest's picture, so his parts are always drawn (as heroOne.ts has it for the finished body).
    for (const m of player.root.getChildMeshes(false)) if (m.skeleton) m.alwaysSelectAsActiveMesh = true;
    wholeStop(); whole.w = 0; whole.hung = 0; wholeObs?.remove(); wholeObs = null;
    // (the one take alone, built here for the player: the other captured moves stay behind anim.captureMovesOn)
    const takes = (player.animator as unknown as { groups: Map<string, AnimationGroup> }).groups;
    if (feel('anim.wholeDunkOn', WHOLE_DUNK_ON) >= 0.5 && !takes.has(BETWEEN_LEGS.clip)) { const g = buildCaptureClip(ctx.scene, player.skeleton, BETWEEN_LEGS.clip, CAPTURED_MOVES[BETWEEN_LEGS.clip]); if (g) { player.animator.register(g); if (RIGHT_HANDED) mirrorGroupsInPlace([g], player.skeleton); } }   // (built after the dunk clips were mirrored at load: unmirrored, his other arm went up and the ball went through the side of the net)
    whole.body = feel('anim.wholeDunkOn', WHOLE_DUNK_ON) >= 0.5 ? wholeBody(player.skeleton, BETWEEN_LEGS, CAPTURED_MOVES[BETWEEN_LEGS.clip], takes.get(BETWEEN_LEGS.clip)) : null;
    whole.first = whole.body; whole.scoop = null; whole.prev = null;
    if (whole.body && feel('anim.wholeScoopOn', WHOLE_SCOOP_ON) >= 0.5) {   // the 360 scoop: a second take for him to go over to
      if (!takes.has(SCOOP_360.clip)) { const g = buildCaptureClip(ctx.scene, player.skeleton, SCOOP_360.clip, CAPTURED_MOVES[SCOOP_360.clip]); if (g) { player.animator.register(g); if (RIGHT_HANDED) mirrorGroupsInPlace([g], player.skeleton); } }
      whole.scoop = wholeBody(player.skeleton, SCOOP_360, CAPTURED_MOVES[SCOOP_360.clip], takes.get(SCOOP_360.clip));
    }
    whole.aut = null;
    if (whole.body && feel('anim.wholeAutOn', WHOLE_AUT_ON) >= 0.5) {   // AUT 360: its own take
      if (!takes.has(AUT_TAKE.clip)) { const g = buildCaptureClip(ctx.scene, player.skeleton, AUT_TAKE.clip, CAPTURED_MOVES[AUT_TAKE.clip]); if (g) { player.animator.register(g); if (RIGHT_HANDED) mirrorGroupsInPlace([g], player.skeleton); } }
      whole.aut = wholeBody(player.skeleton, AUT_TAKE, CAPTURED_MOVES[AUT_TAKE.clip], takes.get(AUT_TAKE.clip));
    }
    whole.lob = null; lobScoop.called = false; lobScoop.on = false;
    if (whole.body && feel('anim.wholeLobScoopOn', WHOLE_LOB_SCOOP_ON) >= 0.5) {   // the 360 scoop off a lob: its own take
      if (!takes.has(SCOOP_LOB.clip)) { const g = buildCaptureClip(ctx.scene, player.skeleton, SCOOP_LOB.clip, CAPTURED_MOVES[SCOOP_LOB.clip]); if (g) { player.animator.register(g); if (RIGHT_HANDED) mirrorGroupsInPlace([g], player.skeleton); } }
      whole.lob = wholeBody(player.skeleton, SCOOP_LOB, CAPTURED_MOVES[SCOOP_LOB.clip], takes.get(SCOOP_LOB.clip));
    }
    if (whole.body) { const sc = ctx.scene, o = sc.onBeforeAnimationsObservable.add(() => { whole.lob?.restore(); whole.scoop?.restore(); whole.aut?.restore(); whole.first?.restore(); }); wholeObs = { remove: () => { sc.onBeforeAnimationsObservable.remove(o); } }; console.info('[DUNK-WHOLE] the take is on this body'); }
    polish?.dispose(); polish = mountAnimPolish({ scene: ctx.scene, skeleton: player.skeleton, root: player.root, ball, tag: 'me', role: () => 'carrier', onBall: () => true, guideHand: () => guideHandOn(), dribbleHand: () => polishDribbleHand(player.skeleton, dribble?.active ? dribble.handBone : null) });
    ctx.camDirector.snapTo(player.root.position, rim);
    ctx.heroRef.current = player.root;
  }
  // ── lane/motion-dunks: THE WHOLE TAKE (core/WholeDunk, knob anim.wholeDunkOn, ships 1) ─────────────────────────────────────────────
  // From the call in the air to the end of the landing the body and its way through the air are one take of the owner's, at life speed; the
  // world slows round him. The run, the take-off and every other dunk are today's, untouched: nothing here moves before the between-the-legs
  // goes off as the flight's first trick, or is called in the last strides (then those strides and the take-off are his too).
  // `on` = the root goes his way; `w` = how much of the drawn pose is his (it goes back to the clips when another trick is called or the
  // take is over).
  const whole = { body: null as WholeBody | null, on: false, /** his feet are told that he is off the floor */ flown: false, slam: false, w: 0, arm: 0, want: 0, life: 0, min: 1, x0: 0, from: 0, held: -1, rate: null as { set: (v: number) => void; end: () => void } | null, off: new Vector3(), go: 1, ring: RIM_RADIUS, root: new Vector3(), yaw: 0, roll: 0, /** this flight may go over to it */ ok: false, /** called in the last strides, before the feet leave */ ground: false, /** the take chosen on the ground (null = the between-the-legs) */ pick: null as WholeBody | null, /** called in the air: the turn his take had already made on the floor, given back over the rise (rad) */ turn: 0, /** the 720: a second whole turn on top of the take's, from this life on (rad, 0 = none) */ more: 0, moreFrom: 0, /** the 360 windmill: its own arms to just before the ring */ mill: false, /** off one foot: the 360s may go over to his scoop */ one: false, /** the between-the-legs, the scoops, and the take he is leaving for the lob's (with its own clock and place) */ first: null as WholeBody | null, scoop: null as WholeBody | null, lob: null as WholeBody | null, aut: null as WholeBody | null, prev: null as { b: WholeBody; life: number; x0: number; from: number } | null, inSec: 0.12, /** where today's jump had him against the take, given up from life `l0` on */ gap: new Vector3(), l0: 0, /** the life at which the take is as high as he was at the call (0 = its own height) */ ly: 0, /** seconds since he went back to today's jump */ back: -1, /** how far he hangs from the one hand (0..1) */ hung: 0 };
  const _wh = new Vector3(), _whHips = new Vector3(), _whA = new Vector3(), _whB = new Vector3(), _whInv = new Matrix();
  const _grip = new Vector3(), _whUp = new Vector3();
  let wholeObs: { remove: () => void } | null = null, hangSlowEnd: (() => void) | null = null;   // (the hang's own slow motion, ended when a take brings its own)
  /** The 360 called while his lob is in the air: `called` on the run, `on` from the take-off line; `met` = how far the ball has eased into the palm. */
  const lobScoop = { called: false, on: false, met: 1 };
  const _lobAt = new Vector3(), _lobB = new Vector3();
  const wholeWanted = (foot: 'one' | 'two' = 'two'): boolean => !!whole.body && turn === 'player' && footNow() === foot && !obstacle && (!lob.live || lobScoop.called) && !isOop(prop) && !isDubble(prop) && !busRun && feel('anim.wholeDunkOn', WHOLE_DUNK_ON) >= 0.5;
  /** Where the take puts his hips in the world at `life` (the runway comes at the ring along −z, so his left is +x). */
  function wholeAt(life: number, out: Vector3): Vector3 {
    const b = whole.body!, t = b.take; b.way(life, _wh);
    if (whole.ly > 0 && life < t.ring) {   // called with today's jump already higher: his height comes in on the take's rise where it is as high, and meets it again at the ring (held level till then, he hovered)
      const x = _wh.x, z = _wh.z, u = clamp((life - t.off) / (t.ring - t.off), 0, 1), a = Math.max(0, 2 - (t.ring - t.off) / (t.ring - whole.ly)); b.way(whole.ly + (t.ring - whole.ly) * (a * u + (1 - a) * u * u), _wh); _wh.x = x; _wh.z = z;
    }
    const k = clamp((life - whole.from) / Math.max(0.05, b.take.off - whole.from), 0, 1);
    return out.set(rim.x + _wh.x + whole.x0 * (1 - k * k * (3 - 2 * k)) + whole.off.x, _wh.y + whole.off.y, rim.z - _wh.z + whole.off.z);
  }
  /** THE CALL: the between-the-legs or the 360 goes off, and the jump he is in goes over to the take where its feet have just left the floor. What today's
   *  jump had over it (it goes up sooner, further out) is given up along the rise, so the ring is met where the take meets it. */
  function ownTake(id: string): WholeBody | null { return id === BETWEEN_LEGS_ID ? whole.first : id === SCOOP_360.trick ? whole.scoop : id === AUT_360.id ? whole.aut : (id === SPIN_720.id || id === MILL_360_ID) && spinBodyOn() ? whole.scoop : null; }
  /** THE 720 IS HIS SCOOP WITH A SECOND TURN ON TOP (anim.spinBodyOn): the same body and way to the ring, one more whole turn of the root the way he turns, begun and ended at rest. */
  function wholeTwice(): void {
    const b = whole.body!, y = player.root.rotation.y; b.pose(whole.life, 1, null); const a = hipsYaw(); b.pose(whole.life + 0.05, 1, null); const way = wrapRad(hipsYaw() - a) < 0 ? 1 : -1; b.restore(); player.root.rotation.y = y;
    whole.more = way * Math.PI * 2; whole.moreFrom = whole.life; console.info(`[DUNK-WHOLE] a second turn on the scoop from ${whole.life.toFixed(2)} s`);
  }
  /** Which way the hips face across the thighs (world yaw, rad). */
  function hipsYaw(): number {
    const l = boneNode(player.skeleton, 'LeftUpLeg'), r = boneNode(player.skeleton, 'RightUpLeg'); if (!l || !r) return 0;
    l.computeWorldMatrix(true); r.computeWorldMatrix(true); const a = l.getAbsolutePosition(), c = r.getAbsolutePosition(); return Math.atan2(a.x - c.x, a.z - c.z);
  }
  function wholeCall(ctx: ModeContext, b: WholeBody | null, id = ''): void {
    const h = hipsNode?.getAbsolutePosition(); if (!b || !h || !(whole.ok || (whole.one && b === whole.scoop)) || whole.on || lob.live || clipTime > WHOLE_CALL_BY) return; whole.body = b; whole.more = 0; whole.mill = id === MILL_360_ID; whole.prev = null; whole.inSec = 0.12;
    const t = b.take, p = player.root, ry = p.rotation.y, rz = p.rotation.z, hx = h.x, hy = h.y, hz = h.z;
    p.rotation.set(0, Math.PI, 0); p.computeWorldMatrix(true); wholeAim(ctx);
    whole.ly = 0; let ly = t.off; while (ly < t.slowTo && wholeAt(ly, _whHips).y < hy) ly += 0.005; whole.ly = ly > t.off ? Math.min(ly, t.ring - 0.5 * (t.ring - t.off)) : 0;
    whole.life = whole.l0 = t.off; wholeAt(t.off, _whHips); whole.gap.set(hx - _whHips.x, hy - _whHips.y, hz - _whHips.z); whole.off.copyFrom(whole.gap); wholeAt(t.off, _whHips);
    whole.root.set(p.position.x - _whHips.x, p.position.y - Math.max(0, _whHips.y - WHOLE_STAND_M), p.position.z - _whHips.z); whole.yaw = Math.atan2(Math.sin(ry - Math.PI), Math.cos(ry - Math.PI)); whole.roll = rz; p.rotation.set(0, ry, rz); p.computeWorldMatrix(true);
    // A TURNING DUNK HAS TURNED ALREADY as his feet leave (the scoop 115 degrees, on the floor): gone over to in the air that was a third of a turn in a
    // tenth of a second. The take starts from the way he faces, and the missing turn is made up over the rise, in the turn's own direction.
    whole.turn = 0; if (b !== whole.first) { const faced = hipsYaw(); player.root.rotation.set(0, Math.PI, 0); player.root.computeWorldMatrix(true); b.pose(t.off, 1, _whHips); whole.turn = wrapRad(faced - hipsYaw()); b.restore(); p.rotation.set(0, ry, rz); p.computeWorldMatrix(true); }
    whole.min = slowFor(t, t.off, Math.max(0.05, EASTBAY_TIMING.extend + slamWindowBase() / 2 + WHOLE_RING_AFTER_SEC - clipTime));
    hangSlowEnd?.(); hangSlowEnd = null; whole.back = -1; whole.on = true; whole.slam = true; whole.go = 1; whole.want = 1; whole.w = 0.01; whole.arm = 0; whole.held = -1; whole.rate?.end(); whole.rate = ctx.juice.worldRate();
    console.info(`[DUNK-WHOLE] called @${clipTime.toFixed(2)}, ${whole.gap.y.toFixed(2)} m over it and ${whole.gap.z.toFixed(2)} m further out · slowest ${whole.min.toFixed(2)} · ring drawn ${whole.ring.toFixed(3)} · hand to the ring by ${b.nudge.x.toFixed(2)} ${b.nudge.y.toFixed(2)} ${b.nudge.z.toFixed(2)}`);
  }
  /** The ball meets the ring exactly: where his palm has it at that moment, against the top of the ring the player sees. */
  function wholeAim(ctx: ModeContext): void {
    const b = whole.body!, t = b.take; b.nudge.set(0, 0, 0); whole.off.set(0, 0, 0); whole.l0 = 0; whole.ly = 0;
    whole.x0 = 0; whole.from = 0; wholeAt(t.ring, _whHips); b.pose(t.ring, 1, _whHips); wholePalm(hs('Right'), _whA); if (t.both) { wholePalm(hs('Left'), _whB); Vector3.LerpToRef(_whA, _whB, 0.5, _whA); } b.restore();
    b.nudge.set(rim.x - _whA.x, rim.y + WHOLE_OVER_RING_M - _whA.y, _whA.z - (rim.z + WHOLE_SHORT_OF_MIDDLE_M));
    if (b.nudge.length() > WHOLE_NUDGE_MAX_M) console.warn(`[DUNK-WHOLE] the slam hand is ${b.nudge.length().toFixed(2)} m off the ring in this take: a wrong hand?`);
    const m = ctx.scene.meshes.find((x) => /(^|_)rim$/i.test(x.name) && x.name !== 'juice_rim' && x.isEnabled() && Vector3.Distance(x.getAbsolutePosition(), rim) < 0.2), e = m?.getBoundingInfo().boundingBox.extendSizeWorld.x ?? 0; whole.ring = m && !m.isVisible ? SCAN_RING_M : e > 0.2 && e < 0.6 ? e - 0.03 : RIM_RADIUS;   // the ring the player sees: the scanned hoop's when it stands in for the drawn one (which is hidden then, and half as wide again)
  }
  /** Where both his palms are when he meets a lob, in the world: the take says it, wherever he jumped from. */
  function lobMeetPoint(out: Vector3): Vector3 {
    const a = whole.lob!, p = player.root, was = _lobB.copyFrom(p.position), ry = p.rotation.y, b = whole.body, x0 = whole.x0, from = whole.from, off = whole.off.clone();
    whole.body = a; whole.x0 = 0; whole.from = 0; whole.off.set(0, 0, 0); a.nudge.set(0, 0, 0); p.position.set(rim.x, 0, rim.z); p.rotation.y = Math.PI; p.computeWorldMatrix(true);
    wholeAt(a.take.meet!, _whHips); a.pose(a.take.meet!, 1, _whHips); wholePalm('Right', _whA); wholePalm('Left', _whB); Vector3.LerpToRef(_whA, _whB, 0.5, out); a.restore();
    whole.body = b; whole.x0 = x0; whole.from = from; whole.off.copyFrom(off); p.position.copyFrom(was); p.rotation.y = ry; p.computeWorldMatrix(true); return out;
  }
  /** The ball in the air is thrown again from where it is, to be at his hands `sec` from now. */
  function lobTo(sec: number, why: string): void {
    const to = lobMeetPoint(_lobAt), v = lobVelocity(ballSim.pos, to, sec); ballSim.launch(ballSim.pos.clone(), new Vector3(v.x, v.y, v.z)); lob.due = lob.t + sec; lobMarker?.aim(to);
    console.info(`[LOB] the 360 scoop, ${why}: to his hands at (${to.x.toFixed(2)},${to.y.toFixed(2)},${to.z.toFixed(2)}) in ${sec.toFixed(2)} s`);
  }
  /** RIGHT + B WHILE HIS OWN LOB IS IN THE AIR, up to the take-off: this ball is met early, in the push, and it is the 360 scoop. True =
   *  the press was for that. */
  function callLobScoop(ctx: ModeContext): boolean {
    if (!whole.lob || !lob.live || lob.kind !== 'plain' || lob.glass || lob.clanked || lob.caught || !ballSim.active || (phase !== 'approach' && phase !== 'charge') || turn !== 'player' || footNow() !== 'two' || obstacle || busRun || isOop(prop)) return false;
    if (lobScoop.called) return true;
    const first = whole.first!, meet = lobMeetSec(first.take, whole.lob.take, joinAt(first.take, first.data.way!, first.data.fps, gatherLine() - rim.z)), left = lob.due - lob.t - lob.catchT + meet;
    if (left < LOB_SCOOP_MIN_FLIGHT) { refuse(ctx, 'TOO LATE FOR THE 360 — CALL IT WHILE THE BALL GOES UP'); return true; }
    lobScoop.called = true; lob.catchT = meet; lobTo(left, 'called');
    console.info(`[DUNK-CUE] 360 called off the lob, ${left.toFixed(2)} s before the ball (${meet.toFixed(2)} s after the line)`); flash(ctx, '360 ARMED · OFF THE LOB', 700); SoundKit.play('uiTick', { pitch: 1.4, volume: 0.3 }); return true;
  }
  /** In the crouch he goes over from the run-in's take to the one that meets the ball. */
  function wholeToLob(): void {
    const a = whole.lob, b = whole.body; if (!a || !b || a === b || !whole.on || whole.want <= 0) return;
    const t = a.take, life = t.off - (b.take.off - whole.life), p = player.root, was = _lobB.copyFrom(p.position);
    if (lob.live) lobTo(Math.max(0.05, t.meet! - life), 'in the crouch');
    whole.prev = { b, life: whole.life, x0: whole.x0, from: whole.from };
    whole.body = a; whole.x0 = 0; whole.from = 0; whole.off.set(0, 0, 0); a.nudge.set(0, 0, 0);
    p.position.set(rim.x, 0, rim.z); p.rotation.set(0, Math.PI, 0); p.computeWorldMatrix(true); wholeAt(t.ring, _whHips); a.pose(t.ring, 1, _whHips); wholePalm(hs('Right'), _whA); a.restore();
    a.nudge.set(rim.x - _whA.x, rim.y + WHOLE_OVER_RING_M - _whA.y, _whA.z - (rim.z + WHOLE_SHORT_OF_MIDDLE_M));
    whole.life = life; whole.min = slowFor(t, life, Math.max(0.05, EASTBAY_TIMING.extend + slamWindowBase() / 2 + WHOLE_RING_AFTER_SEC - clipTime));
    wholeAt(life, _whHips); whole.root.set(was.x - _whHips.x, was.y - Math.max(0, _whHips.y - WHOLE_STAND_M), was.z - _whHips.z); whole.yaw = 0; whole.w = 0.01; whole.arm = 0; whole.held = -1; whole.l0 = 0; whole.ly = 0; whole.roll = 0; whole.inSec = LOB_SCOOP_LEAD + t.meet!;
    p.position.copyFrom(was); p.computeWorldMatrix(true); lobScoop.on = true; lobScoop.met = 1;
    console.info(`[DUNK-WHOLE] over to the lob scoop at ${life.toFixed(2)} s @${clipTime.toFixed(2)} · slowest ${whole.min.toFixed(2)} · hand to the ring by ${a.nudge.x.toFixed(2)} ${a.nudge.y.toFixed(2)} ${a.nudge.z.toFixed(2)}`);
  }
  /** DOWN + B IN THE LAST STRIDES, going up off two feet: the dunk is chosen on the ground, so the strides and the take-off are the take's as
   *  well. (On the rest of the run that press is still the kick-up.) As with a trick armed in the air, the first press is the one that goes. */
  function groundCall(ctx: ModeContext, e: FelInput): boolean {
    const spun = (heldDpad === 'right' || (!heldDpad && stickCallsRight(stickX, stickY))) && !!whole.scoop;   // the 360 the same way (RIGHT + B), once it is his own take: his first quarter of the turn is made on the floor
    if (e.t !== 'button' || !e.pressed || e.btn !== 'B' || (heldDpad !== 'down' && !spun) || phase !== 'charge' || !gatherRun || runwayBeat || launchQueued) return false;
    if (whole.ground) return true; if (!wholeWanted() && !(spun && spinBodyOn() && wholeWanted('one'))) return false;   // (off one foot too, with the family's own switch: called on the floor he goes up off two, as in his take)
    whole.ground = true; whole.pick = spun ? whole.scoop : null; flash(ctx, spun ? '360' : 'BETWEEN THE LEGS', 600);
    console.info(`[DUNK-WHOLE] called on the ground, ${(player.root.position.z - gatherLine()).toFixed(2)} m before the line at ${holdRunSpeed.toFixed(1)} m/s`); return true;
  }
  /** …his pose is taken up while the same foot is on the floor in both, before the line, his place still the run's. */
  function wholePrep(): void {
    const b = whole.body, dist = player.root.position.z - rim.z; if (!(whole.ground || lobScoop.called) || !b || !gatherRun || dist > WHOLE_PREP_M) return;
    const own = whole.pick ?? whole.first; if (own && b !== own) { if (whole.w <= 0) { whole.body = own; whole.prev = null; whole.inSec = 0.12; } return; }   // (the last flight was a scoop's)
    whole.life = joinAt(b.take, b.data.way!, b.data.fps, dist); if (whole.want > 0) return;
    b.nudge.set(0, 0, 0); whole.off.set(0, 0, 0); whole.root.set(0, 0, 0); whole.yaw = 0; b.way(whole.life, _wh); whole.want = 1; whole.w = 0.01; whole.arm = 0; whole.held = 0; whole.from = whole.life; whole.x0 = (hipsNode ?? player.root).getAbsolutePosition().x - rim.x - _wh.x;
  }
  /** …and at the line his way is the take's. */
  function wholeStart(ctx: ModeContext): void {
    if (whole.first) whole.body = (whole.ground ? whole.pick : null) ?? whole.first; whole.prev = null; whole.inSec = 0.12; whole.turn = whole.more = 0; whole.mill = false;
    const b = whole.body!, t = b.take, dist = player.root.position.z - rim.z, prepped = whole.want > 0, x0 = whole.x0, from = whole.from;
    whole.root.set(0, 0, 0); whole.yaw = 0; whole.roll = 0; player.root.rotation.set(0, Math.PI, 0); player.root.computeWorldMatrix(true); wholeAim(ctx);
    whole.life = joinAt(t, b.data.way!, b.data.fps, dist); b.way(whole.life, _wh); whole.from = prepped ? from : whole.life; whole.x0 = prepped ? x0 : player.root.position.x - rim.x - _wh.x;
    whole.min = slowFor(t, whole.life, EASTBAY_TIMING.extend + slamWindowBase() / 2 + WHOLE_RING_AFTER_SEC);
    whole.on = true; whole.slam = true; whole.go = 1; whole.want = 1; if (!prepped) { whole.w = 0; whole.arm = 0; whole.held = 0; } whole.rate?.end(); whole.rate = ctx.juice.worldRate();
    console.info(`[DUNK-WHOLE] joined at ${whole.life.toFixed(2)} s, ${dist.toFixed(2)} m out · slowest ${whole.min.toFixed(2)} · ring drawn ${whole.ring.toFixed(3)} · hand to the ring by ${b.nudge.x.toFixed(2)} ${b.nudge.y.toFixed(2)} ${b.nudge.z.toFixed(2)}`);
  }
  /** The way he hangs: straight up, or the swing's own (the root rolls with it). */
  function wholeUp(out: Vector3): Vector3 { player.root.computeWorldMatrix(true); return Vector3.TransformNormalToRef(Vector3.UpReadOnly, player.root.getWorldMatrix(), out).normalize(); }
  /** THE HANG after a whole take: the hand on the front iron and the arm long under it (it held the middle of the ring with a bent elbow). */
  function wholeHang(dt: number): void {
    const a = arms[hs('Right')]; if (!a || !hangBase) return;
    const sh = a.shoulder.getAbsolutePosition(); _grip.set(rim.x + whole.ring * 0.24, rim.y - WHOLE_GRIP_M, rim.z + whole.ring * 0.97);
    whole.hung = Math.min(1, hangHeldSec / 0.3); whole.hung *= whole.hung * (3 - 2 * whole.hung); wholeUp(_whUp);   // the body under that hand (WholeBody.hang), along the swing when he swings
    const el = a.elbow.getAbsolutePosition(), arm = WHOLE_ARM_REACH * (Vector3.Distance(sh, el) + Vector3.Distance(el, a.hand.getAbsolutePosition())), l = Math.sqrt(arm * arm - WHOLE_BACK_M * WHOLE_BACK_M);   // his own arm, all but straight
    const k = 1 - Math.exp(-dt / 0.12); hangBase.x += (_grip.x - _whUp.x * l - sh.x) * k; hangBase.y += (_grip.y - _whUp.y * l - sh.y) * k; hangBase.z += (_grip.z + WHOLE_BACK_M - sh.z) * k;
    player.root.position.z = hangBase.z;
  }
  /** …and off the iron he comes down as in the take: its own fall from the height he hangs at, and its landing. */
  function wholeFall(): void {
    const b = whole.body, h = hipsNode?.getAbsolutePosition(); if (!b || !h) return;
    whole.off.set(0, 0, 0); whole.l0 = 0; whole.ly = 0; whole.roll = 0; let l = b.take.ring; while (l < b.take.down && wholeAt(l, _whHips).y > h.y) l += 0.005;
    whole.off.set(h.x - _whHips.x, 0, h.z - _whHips.z); whole.life = l; whole.on = true; whole.want = 1; whole.w = 0.01; whole.arm = 0; whole.go = 0;
    wholeAt(l, _whHips); const p = player.root; whole.root.set(p.position.x - _whHips.x, p.position.y - Math.max(0, _whHips.y - WHOLE_STAND_M), p.position.z - _whHips.z); whole.yaw = Math.atan2(Math.sin(p.rotation.y - Math.PI), Math.cos(p.rotation.y - Math.PI));   // the hanging pose keeps its place while the take's fades in over it
    console.info(`[DUNK-WHOLE] off the iron into the fall at ${l.toFixed(2)} s, hips ${h.y.toFixed(2)} m`);
  }
  function wholeStop(): void { whole.on = false; whole.want = 0; whole.rate?.end(); whole.rate = null; }
  /** Another trick on top of it: he goes back to today's jump, from where he is, never away from the ring. */
  function wholeBack(): void {
    if (!whole.on) return; whole.gap.copyFrom(player.root.position); whole.back = 0; whole.slam = false; wholeStop(); console.info(`[DUNK-WHOLE] back to the jump @${clipTime.toFixed(2)}`);
  }
  /** The take goes on: its own clock, the world's speed, and the root where his hips are. */
  function wholeTick(ctx: ModeContext, dt: number): void {
    const b = whole.body; if (!b) return;
    if (lobScoop.called && whole.on && whole.body === whole.first && whole.life >= whole.body!.take.off - (SCOOP_LOB.off + LOB_SCOOP_LEAD)) wholeToLob();
    if (lobScoop.on && whole.on && whole.body === whole.lob && !lob.caught && whole.life > SCOOP_LOB.off + 0.16) wholeBack();   // the ball was not met
    if (armedAir && !whole.on && phase === 'cinematic' && trickLabels.length === 0 && clipTime >= WHOLE_FEET_OFF_SEC) wholeCall(ctx, ownTake(armedAir.id), armedAir.id);   // armed early, and an armed trick is not taken back: he goes over as the feet leave the floor, where the two jumps are nearly one
    whole.w = clamp(whole.w + (whole.want > 0 ? dt / whole.inSec : -dt / 0.22), 0, 1); whole.arm = whole.want > 0 ? Math.min(1, whole.arm + dt / (whole.body === whole.lob ? whole.inSec : 0.2)) : Math.min(whole.arm, whole.w); if (whole.mill && whole.want > 0) whole.arm = clamp((whole.life - MILL_ARM_FROM) / (b.take.ring - MILL_ARM_BY - MILL_ARM_FROM), 0, 1);   // (the windmill's circle is its own clip's; his arm for the ring)
    if (!hangOn && (whole.w >= 1 || !whole.on)) whole.hung = 0;   // the take has him again (or he is done)
    if (whole.back >= 0) {   // (today's jump has set the root for this frame)
      const p = player.root.position, k = clamp(whole.back / 0.35, 0, 1), e = k * k * (3 - 2 * k), z = whole.gap.z; whole.gap.z = Math.min(z, z + (p.z - z) * e);
      p.set(whole.gap.x + (p.x - whole.gap.x) * e, whole.gap.y + (p.y - whole.gap.y) * e, whole.gap.z); whole.back = phase === 'cinematic' ? whole.back + dt : -1;
    }
    if (!whole.on) return;
    const t = b.take; whole.go = Math.min(1, whole.go + dt / 0.15); whole.life = Math.min(t.end, whole.life + dt * whole.go * worldRate(t, whole.life, whole.min)); whole.rate?.set(worldRate(t, whole.life, whole.min));
    if (whole.prev) { if (whole.w >= 1 || whole.want === 0) whole.prev = null; else whole.prev.life = Math.min(whole.prev.b.take.ring, whole.prev.life + dt * worldRate(t, whole.life, whole.min)); }
    if (whole.l0 > 0) { const left = gapLeft(t, whole.l0, whole.life); whole.gap.scaleToRef(left, whole.off); if (left <= 0) whole.l0 = 0; }
    wholeAt(whole.life, _whHips);
    player.root.position.set(_whHips.x, whole.life >= t.down ? 0 : Math.max(0, _whHips.y - WHOLE_STAND_M), _whHips.z);
    const left = whole.go < 1 || whole.w < 1 ? 1 - whole.w * whole.w * (3 - 2 * whole.w) : 0; player.root.position.addInPlace(_wh.copyFrom(whole.root).scaleInPlace(left));
    const du = clamp((whole.life - t.off) / (t.slowTo - t.off), 0, 1), owed = whole.turn * (1 - du * du * (3 - 2 * du)) * (1 - left), mu = clamp((whole.life - whole.moreFrom) / (t.slowTo + MORE_PAST_TOP - whole.moreFrom), 0, 1), more = whole.more * (1 - mu * mu * (3 - 2 * mu));   // (it comes in as his pose does: today's pose already faces that way)
    player.root.rotation.set(0, Math.PI + whole.yaw * left + owed + more, whole.life > t.ring ? player.root.rotation.z * Math.max(0, 1 - dt * 8) : whole.roll * left);   // (a rim swing's lean goes on the way down)
    if (whole.life >= t.end - 0.02) wholeStop();
  }
  function wholePalm(side: 'Left' | 'Right', out: Vector3): Vector3 {
    const n = arms[side]!.hand; n.computeWorldMatrix(true); return Vector3.TransformCoordinatesToRef(palmOffsetOf(ball, `${side}Hand`) as Vector3, n.getWorldMatrix(), out);
  }
  /** The take he is leaving, whole, on its own way: the other is laid over it. */
  function wholeLeave(p: NonNullable<typeof whole.prev>): void {
    const { body, x0, from } = whole; whole.body = p.b; whole.x0 = p.x0; whole.from = p.from; wholeAt(p.life, _whHips); whole.body = body; whole.x0 = x0; whole.from = from;
    player.root.computeWorldMatrix(true); p.b.pose(p.life, 1, _whHips);
  }
  /** His pose over the clips', and the ball in the hand that has it. */
  function wholeDraw(): void {
    const b = whole.body; if (!b || whole.w <= 0 || !arms.Left || !arms.Right) return;
    const sm = (u: number): number => u * u * (3 - 2 * u), k = sm(whole.w); if (whole.prev) wholeLeave(whole.prev); if (whole.on || phase === 'charge') wholeAt(whole.life, _whHips); player.root.computeWorldMatrix(true); b.pose(whole.life, k, _whHips, sm(whole.arm)); if (b === whole.scoop) b.headAside(HEAD_ASIDE * k * smoothSpan(whole.life, b.take.ring - 0.14, b.take.ring - 0.02) * (1 - smoothSpan(whole.life, b.take.ring + 0.12, b.take.down)), rim);   // (once it is over the hips leave the place it left them, not a jump)
    if (!ball.parent || whole.want === 0) return;
    let i = 0; while (i < b.take.ball.length - 1 && whole.life >= b.take.ball[i + 1][0]) i++;
    const side = hs(b.take.ball[i][1]), other = side === 'Left' ? 'Right' : 'Left';
    if (whole.held !== i) { whole.held = i; attachBallToHand(ball, player.skeleton, `${side}Hand`); ebState.inLeftHand = side === 'Left'; console.info(`[HANDS] whole: the ball in the ${b.take.ball[i][1].toLowerCase()} hand @${whole.life.toFixed(2)}`); }
    wholePalm(side, _whA);
    const since = i > 0 ? whole.life - b.take.ball[i][0] : 9, until = i < b.take.ball.length - 1 ? b.take.ball[i + 1][0] - whole.life : 9, near = Math.min(since, until);   // both palms are on it as it changes hands
    if (b.take.both) { wholePalm(other, _whB); Vector3.LerpToRef(_whA, _whB, 0.5 * (qteHit && whole.life > b.take.ring ? Math.max(0, 1 - (whole.life - b.take.ring) / 0.1) : 1), _whA); }
    else if (near < WHOLE_PASS_SEC) { wholePalm(other, _whB); Vector3.LerpToRef(_whA, _whB, 0.5 * (1 - near / WHOLE_PASS_SEC), _whA); }
    if (lobScoop.met < 1) { lobScoop.met = Math.min(1, lobScoop.met + (ikScene?.getEngine().getDeltaTime() ?? 16) / 100); Vector3.LerpToRef(catchWorld, _whA, sm(lobScoop.met), _whA); }   // (a lob: from where the hands met it into the palm)
    arms[side]!.hand.getWorldMatrix().invertToRef(_whInv); Vector3.TransformCoordinatesToRef(_whA, _whInv, ball.position); ball.computeWorldMatrix(true);
  }
  const def: ModeDefinition = {
    modeId: 'dunk', mood: 'goldenHour', camPreset: 'contest',  // Phase 8: cinematic, not broadcast
    // P5: the body drives this game. Claims keep the floor from also pressing; onBody speaks the pad the contest already reads.
    body: DUNK_BODY,
    onBody(ctx: ModeContext, ev: BodyEvent, _view: BodyView): boolean {
      if (phase !== 'approach' && phase !== 'charge' && phase !== 'cinematic') return false;
      const act = dunkBody.see(ev);
      // Phase 5: THE TAKE-OFF'S POWER IS YOUR JUMP over a full rise — the fixed 0.70 m (lib/move/dunkBody, unchanged), or, with the
      // knob on, your own VERIFIED best jump (only a verified adult's saved Quick Screen; never in ranked / staked / paid: feel()).
      if (ev.kind === 'takeoff' && act.now.some((e) => e.t === 'trigger' && e.side === 'R')) {
        const personal = personalRiseM != null && feel('dunk.realJumpPersonal', REAL_JUMP_PERSONAL) >= 0.5;
        const full = personal ? personalRiseM! : DUNK_FULL_RISE_M, power = riseToPower(dunkBody.heightM, full);
        for (const e of act.now) if (e.t === 'trigger' && e.side === 'R') e.value = Math.max(DUNK_RUN_HOLD, power);
        console.info(`[DUNK-BODY] take-off: rise ${dunkBody.heightM.toFixed(2)} m → power ${power.toFixed(2)} (full rise ${full.toFixed(2)} m, ${personal ? 'your verified jump' : 'fixed'})`);
      }
      for (const e of act.now) { if (e.t === 'trigger' && e.side === 'R') bodyRT = e.value; def.onInput(ctx, e); }   // Phase 5: the body's RUN, kept apart
      if (act.slamClip !== null) bodySlamClip = act.slamClip;
      return act.took;
    },
    // CrowdEnergy owns this venue's voice (the hush before an attempt, the roar on a flush), which is
    // better than a meter-driven bed -- see ModeDefinition.ownsCrowd.
    ownsCrowd: true,

    async load(ctx: ModeContext) {
      // Phase 5: the verified real jump, read once (knob on only; a guest or an unverified account reads null — the fixed mapping)
      if (feel('dunk.realJumpPersonal', REAL_JUMP_PERSONAL) >= 0.5) {
        if (DEV_VERIFIED_JUMP_CM) personalRiseM = personalFullRiseM(Number(DEV_VERIFIED_JUMP_CM));
        else void fetchVerifiedJumpCm().then((cm) => { personalRiseM = personalFullRiseM(cm); console.info(`[DUNK-BODY] verified jump: ${cm == null ? 'none — the fixed mapping' : `${cm} cm`}`); });
      }
      // ONE BUS PER MOUNT, OWNED BY THE HARNESS. This mode built its own, which worked and was
      // INAUDIBLE: the crowd swell and the tier sting are bound to the harness's bus, and there was
      // exactly one onTierChange subscriber in the game. Same reports, same weights, now heard.
      momentum = ctx.momentum;
      // the walk-out is resolved ONCE at mount against the live library: a song deleted since it was
      // chosen resolves to null, and the card must not print a title nobody can hear.
      // ASSET-POLISH (2026-10-05): the next rival after the last one faced, remembered across visits. This was
      // rivalForNight(night) with night always 1 on a load, so every visit opened on CASS.
      foe = takeNextRival();
      walkOut = readWalkOut(); walkCounted = false;
      walkCue = resolveWalkOut(walkOut, walkOut ? StudioLibrary.get(walkOut.songId) : null);
      // PIPELINES: no song → a soundtrack track. FIRST-DUNK-BUDGET: that track is the catalogue's (a download) and comes with the
      // contest set; your own song is a local mixdown and walks out now, as it always did.
      contestSetStarted = false; rivalArrival = null; awaitingRival = false;
      contestDefer.reset();
      rivalBringing = null; preloadHold = false;
      if (walkCue) void walkPlayer.prepare(walkCue, (line) => ctx.setHud({ walkOutNow: line }));
      // M74: try Nexus venue first; fallback to VenueKit if no spec
      // FIRST-DUNK-BUDGET: the venue's dressing (its CC0 set, the parked bus and sedan, the onlookers) waits for the contest set
      dunkVenue = mountVenue(ctx, 'basketball_dunk', { keepGameplayCamera: true, location: ctx.location, deferDressing: true });
      if (!dunkVenue) { VenueKit.buildCourt(ctx.scene); applyOceanCourt(ctx.scene, 'venice'); }
      findGlass(ctx.scene);
      // DUNK PARKOUR: the corner props — the hoopbus across the right front corner, the event tent (with the scene's sign) across
      // the left; their faces are what the run rebounds off / wall-runs along (the pure panes in core/DunkParkour)
      for (const p of sideProps) p.dispose(); sideProps = [];
      panes = cornerPanes(GLASS.halfX, gatherLine());
      parkedPanes = [];
      // THE SKY TIER: the court's own thing over the lane (a rocket in Orbit, a balloon at Blossom, …), its underside a surface for R1;
      // Venice hangs nothing (the blimp is out — owner: "the grey thing on top of the hoop, its an eye sore")
      skyRoot?.dispose(); skyTier = skyTierFor(ctx.location); skyRoot = skyTier ? buildSkyTier(ctx.scene, skyTier, gatherLine() - SKY.zAhead) : null; skyTapped = false;
      void readSeasonLane().then((lane) => { seasonLane = lane; console.info(`[DUNK-SEASON] lane ${lane} — specials ${specialOpen(lane) ? 'OPEN' : 'LOCKED'}`); ctx.setHud({ specials: lane === 'guest' ? null : specialOpen(lane) ? 'PRO' : 'LOCKED' }); });   // TRY-AGE-PLACEHOLDER-1: a guest is shown no pass chip
      console.info(skyTier ? `[DUNK-SKY] ${skyTier.tag} over the lane (underside ${SKY.underY} m)` : '[DUNK-SKY] nothing over this lane');
      ride = cornerRideFor(ctx.location);
      if (ride.kind === 'shuttle') {   // ORBIT's other corner (owner, 2026-09-18: "replace the red tent with a space station")
        // built, not downloaded: it stands from the first dunk (the shuttle across the other corner comes with the contest set)
        const st = buildSpaceStation(ctx.scene); parkOnPane(st, panes[1], 5.0); sideProps.push(st); parkedPanes.push(panes[1]);
        st.freezeWorldMatrix(); for (const m of st.getChildMeshes()) m.freezeWorldMatrix();   // IMPROVE (2026-10-06): parked for good — static from here
        console.info('[DUNK-PARKOUR] space station on the left corner');
      }
      // spawnPlayer, not CharacterLibrary.spawn — this is the route that applies
      // the player's own identity: closet wardrobe colours, skin tone, and body
      // proportions from a body scan. Football, BoardRun and TimingSport all used
      // it; the dunk contest did not, so nothing a player picked in the Closet
      // ever showed up in the mode that IS the guest onboarding path. The kit
      // colours below stay as the designed fallback for anyone with no identity
      // saved (every guest on /try), and identity overrides them when there is
      // one. Now that the body is skinned, the scan's buildScale/reachScale
      // actually reshape the mesh instead of scaling rigid parts.
      player = await CharacterPipeline.spawnPlayer(ctx.scene, CFG.heroUrl, {
        position: new Vector3(0, 0, CFG.startZ), yawRad: Math.PI, startClip: SPORT_CLIP.idle,
        // The hero wears the player's SAVED look (appearanceBridge via the
        // shared spawn layer) — the hardcoded M110 kit is gone: 'use my skin'
        // means the Closet's skin plays.
      });
      neverBindPose(player.animator, SPORT_CLIP.idle);
      installSafePlay(player.animator, 'dunk-player');
      applyInertialBlend(player.animator);   // AF-1: off (the knob's default) leaves the player linear
      // DUNK MOTION phase 8: RIGHT-HANDED — the dunk family (authored and captured) mirrored onto the other side of this body
      if (RIGHT_HANDED) {
        const groups = (player.animator as unknown as { groups: Map<string, AnimationGroup> }).groups;
        const done = mirrorGroupsInPlace([...groups.values()].filter((g) => g.name.startsWith('dunk_')), player.skeleton);
        console.info(`[DUNK-HAND] right-handed: ${done.length} dunk clips mirrored`);
      }
      ring?.dispose(); ring = mountPlayerRing(ctx.scene, player.root, { color: '#ffd75e', icon: readPlayerIcon() });   // PLAYER RING: the contest's gold
      ctx.groundLock?.track(player.root, player.skeleton);
      // FIRST-DUNK-BUDGET: the rival's body comes with the contest set (bringRival), after dunk 1 — his turn is after two of yours
      if (rival) { ctx.groundLock?.untrack(rival.root); rival.dispose(); rival = null; }
      dunkVenue?.hidePlaceholders();  // M74: drop stand-ins now that real chars are in

      ball = MeshBuilder.CreateSphere('ball', { diameter: 0.24 }, ctx.scene);
      (ball.metadata ??= {}).felPalmMirrorLeft = true;   // DUNK-BALL-ARMS-RIM: the left hand's palm is the right's mirror (ballRig.palmOffsetOf)
      void dressBall(ball, 'basketball');   // Meshy ball skin rides the physics sphere (visual only)
      ballSim = new BallSim(ball, 0.12);
      // DUNK-POSTURE-LEGS (A2/A3): the runway is a DRIBBLE — the ball leaves the palm and bounces beside the runner, the ball arm
      // pumps on it (ballCarry, the 1v1's), gathered into two hands a stride before the plant. The runtime rig's right is its
      // local −x (the import mirror is reset at spawn) — ballCarry reads the side off the shoulder now (HOOPS-DEPTH S8), so the
      // bounce side is NOT negated here any more (it used to be, and 1v1 / 3v3, which were not, dribbled across the chest).
      bindBody(ctx);   // DUNK MOTION phase 11: every per-body hook of the attempt pipeline, on the dunker (the rival's turn rebinds it)
      attachBallToHand(ball, player.skeleton, hand('RightHand'));
      ctx.objectiveRef.current = rim;
      SoundKit.startAmbient('stadium');
      EffectsKit.ambient(ctx.scene, 'venice');
      trail?.dispose(); trail = EffectsKit.ballTrail(ctx.scene, ball); trailKey = ''; trailOn = true; setTrail('soft');   // IMPROVE (2026-10-06): a reload never stacks a second trail
      hoopJuice?.dispose(); hoopJuice = new HoopJuice(ctx.scene, rim);
      lobMarker?.dispose(); lobMarker = new LobMarker(ctx.scene);
      rimFx?.dispose(); rimFx = mountRimFx(ctx.scene, rim, (ctx.scene.metadata as { felTier?: string } | null)?.felTier);   // vis-hoops-dunk
      judgesTable?.dispose(); judgesTable = mountJudgesTable(ctx.scene, DUNK_COURT.judgesAt, DUNK_COURT.judgesFace, JUDGE_COUNT);   // vis-hoops-dunk
      stands?.dispose(); stands = mountModeCrowd(ctx, 'dunk');   // w3-crowds: the boardwalk crowd either side of the rim's line; it hears the dunks
      (ctx.scene.metadata ??= {}).felHoops = { rimFx, judgesTable, probe: () => ({ phase, clipTime, turn }) };   // for the rig's probes (read only)
      phoneFlashes?.dispose(); phoneFlashes = new PhoneFlashes(ctx.scene, new Vector3(rim.x, 0, rim.z + 5));   // DUNK MOTION phase 12
      // FIRST-DUNK-BUDGET: the booth's words now (its captions), its voices (~6 MB) with the contest set
      mic?.dispose(); mic = new ModeMic(ctx, { groups: ['dunk', 'names'], court: ctx.location, players: { ...DUNK_RIVAL_VOICES }, deferAudio: true }); micOpened = false; micFiller = false;
      meter3d?.dispose(); meter3d = mountShotMeter3D(ctx.scene);
      // `dunkRival` because a probe cannot find the opponent by looking: the nearest body to the hero at floor height is
      // as often a courtside spectator, and one has been measured by mistake before. The mode knows which body it is.
      if (process.env.NODE_ENV === 'development') { const dev = (window as unknown as { __FEL_DEV__?: { hoopJuiceUsed?: unknown; dunkPosture?: unknown; dunkRival?: unknown } }).__FEL_DEV__; if (dev) { dev.hoopJuiceUsed = hoopJuice.used; dev.dunkPosture = postureDevHandle; dev.dunkRival = () => rival?.root ?? null; } }   // OOM-HYGIENE: the handle is gone once the harness is disposed (a load that resolves after an unmount)
      // Venice LOOK: KEEP/HIDE, palm tip ~10m, golden-haze (no GLB edits).
      // Court locations (docs/SPEC-COURT-LOCATIONS.md): the Venice look (golden sky, surround palms) is Venice's own —
      // under any other location the location's environment stands, so the pass steps aside.
      if (!ctx.location || ctx.location === 'venice') await applyVeniceDunkLookPass(ctx.scene);

      ({ night, round, dunkInRound, playerTotal, rivalTotal, makes, misses, bestChain } = firstNight());
      nightMemory.reset(); refreshTips();   // dunk-next phase 2: a new night has seen nothing
      dunkOff = 0; dunkOffPlayer = 0; dunkOffRival = 0; dunkOffCards = { player: null, rival: null }; nightBest = { player: 0, rival: 0 }; dunkOffBy = '';   // dunk-next phase 3 (+ endless dunk-offs)
      hype = 0; chain = 0; finishing = false; ended = false; rivalClipToken = 0; card = emptyCard();
      style = 'power'; prop = DEV_PROP && (PROPS as readonly string[]).includes(DEV_PROP) ? (DEV_PROP as Prop) : 'none'; rimCamCut = false;   // (dev ?prop=: the probe's Dubble Up runs) hangSlowMoLatch = false; contactLatch = false;
      dunkHooks.reset();   // CONTACT-RIM-SOUND: the hooks latch per attempt, reset with contactLatch (DUNK-MODE-PLAN §11.2 H2)
      styleTaps = 0; hangSec = 0; aHeld = false; usedCombos.clear(); momentum.reset(); flight.reset();
      runUpPeak = 0; launchSpeed01 = 0; obstacleClipped = false; toppling = false; gatherHeld = false; gatherTold = '';
      dunkBody.reset(); bodySlamClip = null; bodyRT = 0;
      vectorAt = -1e9; vectorWallRun = false; doubleLaunched = false; doubleLaunchLift = 0; boardSwung = false; hangBase = null; swingAng = 0; skyTapped = false; boardTopFlip = false; boardRan = false; l1DownAt = -1; busRun = null; busLaunch = null; busRan = false;
        // (ASSET-POLISH: no second pick here. This one ran after the rival had spawned and put `foe` back to night 1,
        // CASS, so the name on the card never matched the body that walked out.)
    stakes = freshStakes();
      practice = false; playerJumps = 0; guestFactor = 1; flushGate.reset(); flushHintUp = false; revealTail = -1; revealHold = false; hangPrompt = false; idleSec = 0; idleTipShown = null; lineHint = ''; for (const k of Object.keys(propMemory)) delete propMemory[k as PropCategory];   // IMPROVE (2026-10-06): a new mount is a new guest
      resetLob(); resetRunway(); win = 'run';
      setPhase('approach');
      if (walkCue) startWalkOut();   // FIRST-DUNK-BUDGET: a catalogue walk-out starts with the contest set (startContestSet)
      if (prop !== 'none') void setupProp(ctx);   // (dev ?prop=: the first attempt of the night stands on it too)
      ctx.setHud({
        round: `${round}/${TOTAL_ROUNDS}`, dunkNum: `${dunkInRound + 1}/${DUNKS_PER_ROUND}`, nightCard: null, nightNum: night,
        score: playerTotal, rivalScore: rivalTotal, style: STYLE_LABEL[style], prop: propLabel(prop), hype: 0, chain: 0,
        // F4 (review): this was a 130-character run-on naming six controls. The first run needs two.
        hint: (runwayHint = 'HOLD to run · tap JUMP at the line · press to flush'),   // DUNK-NO-PRESS-MISS (c): the beat call is gone from the copy
        // one line, phrased by the module: a mode must not invent its own wording for somebody's track
        // FIRST-DUNK-BUDGET: a catalogue walk-out credits itself when it comes (with the contest set) — the last mount's pick is not tonight's
        walkOutNow: walkOutLine(walkCue),
        attempt: stakesLabel(stakes, calledLabel()),
        rivalName: foe.name,
        dunkOff: '', nightDunkOff: '', beats: '', rivalSkip: false, takeoff: '', runBack: false,   // dunk-next: a reload starts with no dunk-off, no beat strip, no skip chip, no take-off read, no RUN IT BACK
      });
      if (turn === 'player' && isStaticControlsHint(runwayHint)) ctx.setHud({ hint: liveRunwayHint() });   // DUNK-LIVE-TIMING-FIX LP-04: input is live (setPhase('approach')), so is the run line
      startField(ctx);   // dunk-next phase 5: tonight's four dunkers
      if (feel('dunk.preloadSet', DUNK_PRELOAD_SET_ON) >= 0.5) void preloadContestSet(ctx);   // RUNUP-STALL-2 (a): knob on only
      readUnlocks(); challenge = null; ctx.setHud({ challenge: '', nightUnlock: '' });   // dunk-next phase 6: the device's ladder
    },

    onInput(ctx: ModeContext, e: FelInput) {
      SoundKit.unlock();
      slamEcho.see();   // HOTFIX (2026-09-24): a new input — first, before anything in here can launch
      if (mqVenP1On()) mqL().see(e, mqSnap(), performance.now());   // MQ-VEN P1: the press's ledger line opens here
      // dunk-next phase 5: the highlights reel and the cut are the broadcast's — A or B goes straight to the cut, nothing else is read
      if (phase === 'fieldCut') { if (e.t === 'button' && e.pressed && (e.btn === 'A' || e.btn === 'B')) finishCut(ctx); return; }
      // IMPROVE (2026-10-06): THE PAD SKIPS THE CUT, AND HURRIES THE JUDGES. The triple cut listened only for a tap or Space, so a pad or a
      // phone controller sat through every replay and was told "THE JUDGES ARE SCORING"; A or B ends it now. A held through the reveal
      // (or held on from the skip) runs the judges' beats REVEAL_HOLD_SPEED× — the next run-up follows the reveal's own end.
      // dunk-next phase 4: on HIS turn, B (the K key, the host's SKIP chip) goes straight to his card — see skipRivalDunk
      if (!aiFeeding && turn === 'rival' && e.t === 'button' && e.btn === 'B' && e.pressed) { skipRivalDunk(ctx); return; }
      // hoops-flow (owner 2026-11-12, knob hoops.replaySkipOn): ANY press ends the cut — every button, the d-pad, a trigger pulled (the
      // crossing: a seated pad re-sends its trigger every frame) — and the press is the cut's, never a prop pick or a run.
      // A still hurries the judges (held); a d-pad press still throws your celebration as well (DUNK MOTION phase 12: it is called through
      // the cut). 0: A or B only, as before. Sticks stay the run's (state).
      if (!aiFeeding && e.t !== 'stick') {
        const v = cutSkip.see(e, cutting && replaySkipOn());
        if (v === 'skip') { replay.stop(); if (e.t === 'button' && e.btn === 'A') revealHold = true; console.info('[DUNK-SHOW] triple cut skipped (any press)'); if (e.t !== 'dpad') return; }
        if (v === 'drop') return;
      }
      if (!aiFeeding && e.t === 'button' && (e.btn === 'A' || e.btn === 'B')) {
        if (e.pressed && cutting) { replay.stop(); if (e.btn === 'A') revealHold = true; console.info('[DUNK-SHOW] triple cut skipped on the pad'); return; }
        if (e.btn === 'A') { if (!e.pressed) revealHold = false; else if (phase === 'judging' && reveal.active) { revealHold = true; return; } }
      }
      // DUNK MOTION phase 11: on the rival's turn the runway is HIS — the AI's pad is the only one read; the player's presses are
      // answered, never obeyed (his analog streams are dropped quietly)
      if (turn === 'rival' && !aiFeeding) {
        if ((e.t === 'button' || e.t === 'dpad') && e.pressed) refuse(ctx, "RIVAL'S TURN · B SKIPS TO HIS CARD");
        return;
      }
      if (e.t === 'stick' && e.side === 'L') { const up = stickIsUp(); stickX = e.x; stickY = e.y; if (!stickIsUp()) stickUpInAir = false; else if (!up) stickUpInAir = phase === 'cinematic'; }
      if (e.t === 'dpad') { if (e.pressed) { heldDpad = e.dir; heldDpadKey = e.src === 'key'; } else if (heldDpad === e.dir) heldDpad = null; }
      if (e.t === 'stick' && e.side === 'R') { lookX = e.x; lookY = e.y; if (!lookSeen && (Math.abs(e.x) > 0.12 || Math.abs(e.y) > 0.12)) { lookSeen = true; console.info('[LOOK] R stick live'); } }   // LOOK: read at last (it was emitted and dropped)

      // TRY-ONBOARD G1: on a CONTINUOUS night the card is a beat, not a wall — any
      // button on it is GO AGAIN. Nothing else in the mode reads input here, so the
      // gate returns: a stale hold or a d-pad direction never leaks into night N+1.
      // (START never reaches a mode — the harness spends it on pause.)
      if (phase === 'contestOver') {
        // …but not on the button that was already travelling. A guest ends their last
        // dunk mashing SLAM, and without this the card is dismissed by a press thrown
        // before it existed — the one screen that tells them how the night went, gone
        // in the same frame it arrived. The card has to be READ before it can be left.
        if (e.t === 'button' && e.pressed && phaseSec >= CARD_SETTLE_SEC) goAgain(ctx);
        return;
      }

      // SCORECARD CONTROLS, ROUND 2 (2026-09-15). The contest's OWN waiting phases answered nothing: SLAM and a trick
      // direction pressed while the judges scored, through the replay, or on the rival's turn went into the floor — 4 of
      // 18 SLAM presses and 3 of 8 d-pad presses silent in the rc13 capture, and nothing on screen tells the player the
      // contest simply is not his right now. RUN already said this (the trigger path below); now every input does.
      // DUNK MOTION phase 12: after a MAKE the d-pad throws your celebration (up the roar, right "it's over", down Ruffin's Spider-Man
      // splits, left too small) — through the landing and the triple cut
      if (liveLandAt >= 0 && e.t === 'button' && e.pressed && phase === 'resolve' && qteHit) {
        liveLandAt = -1; cancelLiveCeleb(); void finishAttempt(ctx, true); return;
      }
      if (e.t === 'dpad' && e.pressed && turn === 'player' && (phase === 'resolve' || phase === 'judging') && qteHit && !celebPick) {
        if (!refOpen('celebration', CELEB_BY_DPAD[e.dir], unlocks)) { refuse(ctx, needLine('celebration', CELEB_BY_DPAD[e.dir], unlocks)); return; }   // dunk-next phase 6: yours to call once it is open
        celebPick = CELEB_BY_DPAD[e.dir]; flash(ctx, `${CELEBRATIONS[celebPick].label}!`, 700); SoundKit.play('uiTick', { pitch: 1.5, volume: 0.35 });
        console.info(`[DUNK-CELEB] thrown on the d-pad: ${celebPick}`);
        return;
      }
      // dunk-next phase 8: RUN IT BACK — A on a retryable miss (a press before RUN_BACK_MIN_MS is the slam still being thrown: swallowed)
      if (e.t === 'button' && e.pressed && e.btn === 'A' && phase === 'judging' && runBackAt >= 0) { runItBack(ctx); return; }
      if ((e.t === 'button' || e.t === 'dpad') && e.pressed && (phase === 'rivalTurn' || phase === 'judging' || phase === 'resolve')) {
        refuse(ctx, phase === 'rivalTurn' ? "RIVAL'S TURN" : practice ? 'PRACTICE — THE NEXT RUN IS COMING' : 'THE JUDGES ARE SCORING');
        return;
      }
      // A trick direction belongs to the FLIGHT; on the runway the d-pad is the prop picker, and it fires on the release.
      // Tapped during the run-up it can pick nothing, so it says where tricks live instead of going quiet.
      if (e.t === 'dpad' && e.pressed && phase === 'charge') refuse(ctx, 'TRICKS IN THE AIR — PICK THE PROP BEFORE THE RUN');

      // SCORECARD CONTROLS (2026-09-15): the STYLE and PROP pickers belong to the runway; pressed anywhere else they did
      // nothing and said nothing (2 of 9 presses each in the rc14 capture)
      if (e.t === 'button' && (e.btn === 'B' || e.btn === 'X') && e.pressed && phase !== 'approach' && phase !== 'cinematic' && !qteWindowOpen) {
        refuse(ctx, e.btn === 'B' ? 'PICK THE STYLE ON THE RUNWAY' : 'PICK THE PROP ON THE RUNWAY');
      }
      // IMPROVE (2026-10-06): R1 on the runway is the PRACTICE RUNWAY (read nowhere else on the runway; Shift — the keyboard's tagged
      // boost R1 — is not it, `e` is)
      if (e.t === 'button' && e.btn === 'R1' && e.pressed && e.src !== 'key' && phase === 'approach' && turn === 'player') togglePractice(ctx);
      if (e.t === 'button' && e.btn === 'B' && e.pressed && phase === 'approach') {
        style = STYLES[(STYLES.indexOf(style) + 1) % STYLES.length];
        ctx.setHud({ style: STYLE_LABEL[style] });
        SoundKit.play('uiTick');
      }
      // CALL YOUR DUNK (owner decision: optional, with a bonus). Land what you called and the panel pays
      // more; fail it and it costs more than never calling.
      //
      // L1, NOT A FACE BUTTON. All four faces are spoken for on the runway — A jumps, B cycles the style,
      // X picks the prop, and Y is the SELF-LOB runway trick (line ~655, `phase === 'approach' && btn ===
      // 'Y'`). Putting the call on Y would have fired both the call and the lob off one press. L1 is read
      // nowhere in this mode.
      //
      // The cycle passes through NOT CALLED on its way round, so backing out is one more press rather than
      // a trap: a player who scrolls past the one they wanted can reach "no call" again without taking a
      // run they did not want to take.
      // dunk-next phase 6: on the PRACTICE runway L1 picks a CHALLENGE (a call has no judges to pay it there); in the contest it is the call
      if (e.t === 'button' && e.btn === 'L1' && e.pressed && e.src !== 'key' && phase === 'approach' && practice && turn === 'player') cycleChallenge(ctx);
      else if (e.t === 'button' && e.btn === 'L1' && e.pressed && phase === 'approach') {
        const i = stakes.called ? DUNK_TRICKS.findIndex((t) => t.id === stakes.called) : -1;
        const next = i + 1 >= DUNK_TRICKS.length ? null : DUNK_TRICKS[i + 1].id;
        stakes = callTrick(stakes, next);
        ctx.setHud({ attempt: attemptChip() });
        // the bet is PRICED now, not dared -- see DunkStakes.callPreview. IMPROVE (2026-10-06): and it says how to throw it
        const calledT = stakes.called ? DUNK_TRICKS.find((t) => t.id === stakes.called) : undefined;
        // dunk-next phase 2: …and whether the night has seen it (a call is a plan, and the panel pays the dunk nobody has shown)
        const seenTonight = calledT ? nightMemory.shown(`trick:${calledT.id}`) : false;
        flash(ctx, stakes.called ? `${callPreview(calledLabel(), calledT ? trickInput(calledT) : undefined)} · ${seenTonight ? 'SEEN TONIGHT' : 'FRESH TONIGHT'}` : 'NO CALL', stakes.called ? 1800 : 1100);
        SoundKit.play('uiTick', { pitch: stakes.called ? 1.3 : 0.9 });
      }
      // d-pad cycles PROP during approach (up=none, right=alley-oop,
      // down=obstacle); the SAME d-pad, held during the mid-air cinematic
      // phase, arms a TRICK COMBO instead — two different jobs on two
      // different phases, never both at once.
      // Pad: X cycles the prop the way the d-pad picks it — one button, no dead bind on the diamond.
      if (e.t === 'button' && e.btn === 'X' && e.pressed && phase === 'approach') {
        // IMPROVE (2026-10-06): X steps the FAMILY (no prop → oops → lobs → obstacles → Dubble Up → specials), landing on the one last
        // picked in it; a family that is locked here (the specials off the PRO lane) is passed over and named, as the ring always did
        const pick = nextPropCategory(prop, PROP_RING, propAllowed, propMemory);
        for (const locked of pick.passed) refuse(ctx, propLockLine(locked));
        prop = pick.prop; propMemory[pick.category] = prop;
        if (pick.category !== 'plain') flash(ctx, `${PROP_CATEGORY_LABEL[pick.category]} · D-PAD picks inside`, 900);
        ctx.setHud({ prop: propLabel(prop) });
        SoundKit.play('uiTick', { pitch: 1.3 });
        queuePropSetup(ctx);   // IMPROVE (2026-10-06): built once the pick settles
      }
      // Keyboard hotfix (2026-09-07): the arrows are the L stick now (InputBus) — ArrowUp RUNS at the rim, it no longer
      // picks the prop; the pad's d-pad, the touch d-pad and X still do. The keyboard arrows keep arming the mid-air
      // trick direction below (flight.feedInput sees every d-pad event), so nothing on the keyboard is lost.
      // DUNK-GLASS-BOUNCE: the pick lands on the d-pad's RELEASE — a direction HELD while Y is tapped throws that variant standing
      // (up = off the glass, down = the bounce lob, onto the prop when one stands there) and leaves the prop alone
      if (e.t === 'dpad' && e.pressed && e.src !== 'key' && phase === 'approach') dpadPick = { dir: e.dir, fired: false };
      if (e.t === 'dpad' && !e.pressed && e.src !== 'key' && dpadPick && dpadPick.dir === e.dir) {
        const pick = dpadPick; dpadPick = null;
        if (!pick.fired && phase === 'approach') {
          // IMPROVE (2026-10-06): DOWN steps inside the obstacle-type family the prop is in (the obstacles, the Dubble Up run, the specials —
          // X picks the family) instead of walking all 23 of them; from any other family it opens the obstacles where it always did
          const fam = propCategory(prop);
          prop = e.dir === 'up' ? 'none' : e.dir === 'right' ? nextOop(prop) : e.dir === 'left' ? nextLobProp(prop)
            : fam === 'obstacle' || fam === 'dubble' || fam === 'special' ? stepPropInCategory(prop, PROP_RING, (p) => propAllowed(p) || !refOpen('prop', p, unlocks)) : nextObstacle(null);   // left cycles SELF-LOB → OFF THE GLASS → BOUNCE LOB (phase 6: a laddered prop is stepped ONTO, so it can be named below)
          while (prop === 'oopalien' && skyTier?.kind !== 'saucer') { refuse(ctx, 'NO ALIENS OVER THIS COURT'); prop = nextOop(prop); }   // the alien lob is the saucer's (Orbit)
          while (SPECIAL_PROPS.has(prop) && !specialsOpen()) { refuse(ctx, specialLockLine(prop as 'kangaroo')); prop = nextObstacle(obstacleKindOf(prop)); }   // SEASON SPECIALS: the animals skip past a free lane, named
          // dunk-next phase 6: a prop still on the won-nights ladder is passed over and NAMED with what opens it (bounded: the plain oop and
          // the first of every family are always open, so the walk ends on one; a walk that somehow does not lands on no prop)
          for (let guard = 0; !propAllowed(prop) && guard < PROPS.length; guard++) { refuse(ctx, propLockLine(prop)); prop = isOop(prop) ? nextOop(prop) : stepPropInCategory(prop, PROP_RING, propAllowed); }
          if (!propAllowed(prop)) prop = 'none';
          propMemory[propCategory(prop)] = prop;
          ctx.setHud({ prop: propLabel(prop) });
          SoundKit.play('uiTick', { pitch: 1.3 });
          queuePropSetup(ctx);
        }
      }
      // ── RUNWAY TRICKS (DUNK-CONTROL-JUICE): a bare face button while RUN is held — the stick steers, so no direction.
      // Y = SELF-LOB (also standing, in the approach), B = KICK-UP, X = BACK HANDSPRING (it tosses the lob itself), X + down = CARTWHEEL, A = DOUBLE-UP
      // inside the last stretch before the takeoff line at a real run; A anywhere else on the run = jump from here.
      // DUNK MOTION phase 8 (decision "triangle commits"): a BARE Y on the run is the attempt — the J bends in. Y + up / down keeps the
      // glass and bounce lobs; standing, Y is still the self-lob.
      if (e.t === 'button' && e.pressed && e.btn === 'B' && heldDpad === 'right' && callLobScoop(ctx)) { if (dpadPick && dpadPick.dir === 'right') dpadPick.fired = true; return; }   // lane/motion-dunks: the 360 off a lob is called while the ball is up
      const yHeldDir = heldDpad && !heldDpadKey && (heldDpad === 'up' || heldDpad === 'down');
      if (groundCall(ctx, e)) { /* lane/motion-dunks: the between-the-legs, chosen in the last strides */ }
      else if (e.t === 'button' && e.pressed && e.btn === 'Y' && phase === 'charge' && !yHeldDir) commitCurve(ctx);
      else if (e.t === 'button' && e.pressed && (phase === 'charge' || (phase === 'approach' && e.btn === 'Y'))) {
        // DUNK-GLASS-BOUNCE: Y with the d-pad HELD up = off the glass, down = the bounce lob (pad / touch; the keyboard's arrows
        // are the stick); a bare Y throws the variant the PROP ring picked, or the plain self-lob
        const held = heldDpad && !heldDpadKey && (heldDpad === 'up' || heldDpad === 'down') ? heldDpad : null;
        // Y + up/down picks the lob variant (off the glass, off the bounce); B + up is the BACKFLIP (owner, 2026-09-16); X + down is Jus
        // Fly's CARTWHEEL (phase 10b). A direction with no variant on that button falls back to the plain trick (runwayTrickFor), so a
        // held stick-hand never turns a kick-up into something else.
        const variant = e.btn === 'Y' ? (held ?? (prop === 'offglass' ? 'up' : prop === 'bounce' ? 'down' : null)) : held;
        if (held && dpadPick && dpadPick.dir === held) dpadPick.fired = true;   // the d-pad was the variant, not a prop pick
        const rt = runwayTrickFor(e.btn, variant);
        // DUNK MOTION phase 10 (owner decision): A on the run is the TAKE-OFF — over the Dubble Up's helper, or from wherever you are. The
        // runway's two-foot hop was a misreading of "double-up" and is gone.
        if (e.btn === 'A' && phase === 'charge') {
          if (!runwayBeat) launchDunk(ctx, 'press');
        } else if (rt && !runwayBeat) {
          const glassCharging = phase === 'charge';   // dunk P4: which live line the armed off-glass throw shows
          // DUNK-SOFTS-NAMED: a runway trick that cannot happen says so (it used to be a silent nothing)
          if (isOop(prop)) refuse(ctx, `${rt.label} — THE PASSER HAS THE BALL`);
          else if (lob.thrown) refuse(ctx, `${rt.label} — THE BALL IS ALREADY UP · CATCH IT`);
          else if (rt.id === 'bounce' && phase === 'charge' && !bounceFits()) refuse(ctx, 'BOUNCE LOB — TOO CLOSE TO THE LINE · THROW IT STANDING');   // a bounce needs ~1 s of air: on the run it has to leave as the run starts
          // Phase 4: THE GLASS THROW IS ARMED, NOT THROWN. Standing it could not be caught (a mid-board hit is a ~0.8 s flight; the
          // run in from the runway's start is ~1.4 s before the catch beat even starts — LOST on every standing sweep run), and on the
          // run its moment is narrow. Asked for anywhere, it goes up on the run at the moment its throw meets the board (glassPropDue).
          else if (rt.id === 'offglass' && !glassArmed) { glassArmed = true; flash(ctx, 'OFF THE GLASS — IT GOES UP ON THE RUN', 900); ctx.setHud({ hint: glassCharging ? 'OFF THE GLASS — KEEP RUNNING' : 'OFF THE GLASS — HOLD RT TO RUN' }); console.info('[LOB] off-glass armed: it goes up on the run'); }
          else if (rt.id !== 'offglass') startRunwayBeat(ctx, rt);
        }
      }
      // TRICK COMBOS (THPS2-style) — mid-air, hold a d-pad direction and tap
      // A/B/Y to throw a named trick (windmill, 360, eastbay, tomahawk,
      // between-the-legs). Each plays its own clip, pumps difficulty, and
      // taxes the slam window. Two before the window = COMBO dunk. Any B
      // press that ISN'T a recognized combo (no direction held, or a
      // direction that has no B trick) falls through to the plain STYLE TAP
      // showboat below instead — one press always does exactly one thing.
      // A trick needs AIR under it. The gate used to be "in the cinematic
      // phase and the slam window isn't open", which includes frame zero — so a
      // trick armed the instant the jump released played out while the dunker
      // was still leaving the floor, nowhere near the rim. An eastbay is a
      // thing you do at the basket; thrown at ankle height it reads as a
      // glitch. EASTBAY_TIMING.rise is when the rig is actually off the ground.
      // DUNK-SOFTS-NAMED: the direction feeds the recognizer whenever it moves in the air (it used to be gated on the rise
      // with the buttons, so a direction held from the run-up was never seen); a trick button tapped BEFORE the rise waits
      // for the rise and fires there — the trick the player asked for, at the beat it belongs to.
      if (phase === 'cinematic' && e.t === 'dpad' && e.pressed) flight.recognizer.feed(e);
      if (mqVenP1On() && phase === 'cinematic' && e.t === 'dpad' && e.pressed) mqL().take('trick-direction');   // MQ-VEN P1
      // DUNK-BIOMECH: every trick has a cue window — early = ARMED (fires on its beat), late = refused with a banner
      if (phase === 'cinematic' && e.t === 'button' && e.pressed && (e.btn === 'B' || e.btn === 'X' || e.btn === 'Y') && qteWindowOpen && !qteHit) {
        // not the slam button, thrown after the jam's beat opened: say so rather than swallowing it
        refuse(ctx, 'TOO LATE FOR A TRICK — THE JAM IS ON YOU');
      }
      // …and the same courtesy for the two shoulder moves. The parkour ride and the backboard both gate on
      // `!qteWindowOpen`, so a press during the jam did nothing and said nothing — the one thing this pass has been
      // removing everywhere else. They are genuinely too late at that point; being too late is not the same as
      // being ignored.
      if (phase === 'cinematic' && e.t === 'button' && e.pressed && (e.btn === 'R1' || e.btn === 'L1') && qteWindowOpen && !qteHit) {
        refuse(ctx, e.btn === 'L1' ? 'NO GLASS FROM HERE — FINISH IT' : 'NO RIDE LEFT — FINISH IT');
      }
      // HOTFIX (2026-09-24, BASELINE.md:245): the take-off's own A is not the slam. launchDunk moves the phase to 'cinematic' on the
      // spot, so the A that jumped (a pad's A on the run: this same event; the keyboard's Space release: the A InputBus sends right
      // after its R 0) came on down to airButton and was buffered as the SLAM at flight clock 0 — refused TOO EARLY at the window,
      // and, the first press deciding, every real slam after it ignored. Read AFTER the launch above (core/slamPress TakeoffEcho):
      //   'takeoff' / 'late' — the A that jumped, or the "tap JUMP" landing just after the line launched the run itself. It still
      //     arms a trick under a fresh direction (the rival throws his first at clip 0.06); it is never the slam.
      //   'space' — the Space coming up (tagged by InputBus) before the SLAM read is up: the run key, not an air press at all. Once
      //     the read is up (slamCueOn: the buffer's reach through the window) letting go of Space IS a slam press, as it always was.
      const echoA = phase === 'cinematic' ? slamEcho.of(e, performance.now(), slamCueOn) : null;
      if (mqVenP1On() && echoA) mqL().echo(echoA);   // MQ-VEN P1: the take-off's own A is spent, not silent
      if (echoA === 'space') console.info(`[DUNK-SLAM] the Space release's own A @${clipTime.toFixed(2)} — the run key, not the slam`);
      if (phase === 'cinematic' && e.t === 'button' && e.pressed && (e.btn === 'A' || e.btn === 'B' || e.btn === 'X' || e.btn === 'Y') && !qteWindowOpen && echoA !== 'space') airButton(ctx, e, echoA !== null);   // X reads in the air
      // THE SKY TIER (owner, 2026-09-18): R1 in the air is the tap off whatever hangs over the lane — a second lift and the drop into
      // the slam; honest only inside the window with the hand up to its underside (a full run, a rebound or a backboard kick gets there)
      if (phase === 'cinematic' && e.t === 'button' && e.pressed && e.btn === 'R1' && !qteWindowOpen) {
        if (!skyTier) refuse(ctx, 'NOTHING OVER THIS LANE');   // Venice: no tier, no tap
        else if (!specialsOpen()) refuse(ctx, specialLockLine('skyTap'));   // SEASON SPECIALS
        else if (skyTapAllowed(clipTime, skyTapped, player.root.position.y)) {
          skyTapped = true; doubleLaunchLift += SKY.apexAdd; runwayDifficulty += SKY.difficulty; runwayLabels.push(`OFF THE ${skyTier.tag}`); hype = Math.min(100, hype + SKY.hype); skyKick = 1;
          SoundKit.play('impact', { pitch: 1.2, volume: 0.5 }); ctx.feel?.impact?.(0.35); ctx.camDirector.pulse(0.6, 0.45);
          EffectsKit.burst(ctx.scene, new Vector3(player.root.position.x, SKY.underY - 0.1, player.root.position.z), 'sparks');
          pitchFlip(ctx, clipTime + 0.05, 0.55);   // the drop is a BACKFLIP, and the rim takes a hang (the contact below)
          flash(ctx, `${skyTier.call} — DROP FLIP · HANG`, 800); console.info(`[DUNK-SKY] tap off the ${skyTier.tag} @${clipTime.toFixed(2)} root y ${player.root.position.y.toFixed(2)} → drop flip`);
        } else refuse(ctx, skyTapRefusal(clipTime, skyTapped, player.root.position.y, skyTier.tag));
      }
      // THE BACKBOARD RUN: L1 held after the kick (≥ 0.22 s) runs the dunker ACROSS the glass — the root slides to the other side of
      // the board with a little more lift, once a flight
      if (phase === 'cinematic' && e.t === 'button' && !e.pressed && e.btn === 'L1' && l1DownAt >= 0) {
        const held = (performance.now() - l1DownAt) / 1000; l1DownAt = -1;   // REAL seconds: the hang's slow-mo stalls the clip clock (a 400 ms hold read 0.2 clip s, measured)
        if (held >= 0.22 && doubleLaunched && !boardRan && clipTime < 0.95 && !specialsOpen()) refuse(ctx, specialLockLine('boardRun'));   // SEASON SPECIALS
        else if (held >= 0.22 && doubleLaunched && !boardRan && clipTime < 0.95) {
          boardRan = true; doubleLaunchLift += 0.25; runwayDifficulty += 0.8; runwayLabels.push('RAN THE BACKBOARD'); hype = Math.min(100, hype + 8);
          const x0 = player.root.position.x, x1 = Math.max(-0.8, Math.min(0.8, -x0 || 0.8)), t0 = clipTime;
          const obs = ctx.scene.onBeforeRenderObservable.add(() => { const u = Math.min(1, (clipTime - t0) / 0.4); player.root.position.x = x0 + (x1 - x0) * (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2); player.root.rotation.z = Math.sin(u * Math.PI) * 0.25 * Math.sign(x1 - x0 || 1); if (u >= 1 || phase !== 'cinematic') { player.root.rotation.z = 0; ctx.scene.onBeforeRenderObservable.remove(obs); } });
          SoundKit.play('whoosh', { pitch: 1.1, volume: 0.45 }); ctx.feel?.impact?.(0.2); ctx.camDirector.pulse(0.4, 0.4);
          flash(ctx, 'RAN THE BACKBOARD', 700); console.info(`[DUNK-PARKOUR] backboard run @${clipTime.toFixed(2)} x ${x0.toFixed(2)} → ${x1.toFixed(2)}`);
        }
      }
      if (phase === 'cinematic' && e.t === 'button' && e.pressed && e.btn === 'L1' && !qteWindowOpen) {   // DUNK PARKOUR: the backboard double-launch in the rise
        l1DownAt = performance.now();
        // OFF THE TOP OF THE BACKBOARD (owner, 2026-09-18): the d-pad UP with L1 in the rise vaults the dunker to the board's top and
        // BACKFLIPS off it — a big second lift, the flip as a pitch layer; whatever trick is armed still fires on its beat (the variants)
        const upHeld = heldDpad === 'up' && !heldDpadKey;
        if (upHeld && !specialsOpen() && doubleLaunchAllowed(clipTime, doubleLaunched)) refuse(ctx, `${specialLockLine('boardTopFlip')} — the kick is yours (L1 alone)`);   // SEASON SPECIALS
        else if (upHeld && doubleLaunchAllowed(clipTime, doubleLaunched)) {
          doubleLaunched = true; boardTopFlip = true; doubleLaunchLift = DOUBLE_LAUNCH.apexAdd + 0.85; runwayDifficulty += 1.2; runwayLabels.push('OFF THE TOP OF THE BOARD'); hype = Math.min(100, hype + 12);
          pitchFlip(ctx, clipTime + 0.12, 0.6);
          SoundKit.play('impact', { pitch: 1.4, volume: 0.55 }); ctx.feel?.impact?.(0.4); ctx.camDirector.pulse(0.7, 0.5);
          EffectsKit.burst(ctx.scene, new Vector3(player.root.position.x, glass.yMax, glass.z), 'sparks');
          flash(ctx, 'OFF THE TOP OF THE BACKBOARD — BACKFLIP', 800); console.info(`[DUNK-PARKOUR] board-top backflip @${clipTime.toFixed(2)}`);
        } else if (doubleLaunchAllowed(clipTime, doubleLaunched)) {
          doubleLaunched = true; doubleLaunchLift = DOUBLE_LAUNCH.apexAdd; hype = Math.min(100, hype + 8);
          SoundKit.play('impact', { pitch: 1.3, volume: 0.5 }); ctx.feel?.impact?.(0.3); ctx.camDirector.pulse(0.5, 0.4);
          EffectsKit.burst(ctx.scene, player.root.position.add(new Vector3(0, 1.6, 0)), 'sparks');
          flash(ctx, 'BACKBOARD KICK — DOUBLE LAUNCH', 700); console.info(`[DUNK-PARKOUR] double-launch @${clipTime.toFixed(2)}`);
        } else if (!boardSwung && clipTime > DOUBLE_LAUNCH.toT && clipTime < 0.95) {
          // THE BACKBOARD SWING: past the rise, a pivot off the glass — a little more lift, a roll flourish, a point of difficulty
          boardSwung = true; doubleLaunchLift += 0.2; hype = Math.min(100, hype + 6); styleTaps = Math.min(2, styleTaps + 1);
          const t0 = clipTime; const obs = ctx.scene.onBeforeRenderObservable.add(() => { const u = Math.min(1, (clipTime - t0) / 0.35); player.root.rotation.z = Math.sin(u * Math.PI) * 0.45; if (u >= 1 || phase !== 'cinematic') { ctx.scene.onBeforeRenderObservable.remove(obs); player.root.rotation.z = 0; } });
          SoundKit.play('impact', { pitch: 1.1, volume: 0.45 }); ctx.feel?.impact?.(0.25); ctx.camDirector.pulse(0.4, 0.35);
          flash(ctx, 'BACKBOARD SWING', 700); console.info(`[DUNK-PARKOUR] backboard swing @${clipTime.toFixed(2)}`);
        } else refuse(ctx, doubleLaunched && boardSwung ? 'THE BOARD IS SPENT' : doubleLaunched ? 'BACKBOARD SWING IN THE HANG' : 'BACKBOARD KICK IN THE RISE');
      }   // (X reads in the air now: it carries the chain pieces, 2026-09-16)

      // GATHER (L2) — the player's call on the foot. Held through the run it plants both; let go and a run fast
      // enough leaves off one. It is read live so the tell can change under the thumb, and it is answered outside the
      // runway like every other press rather than swallowed.
      if (e.t === 'trigger' && e.side === 'L') {
        const now = e.value > 0.5;
        if (now !== gatherHeld) {
          if (mqVenP1On()) mqL().gather(now, mqSnap(), performance.now(), e.src ?? 'pad');   // MQ-VEN P1
          gatherHeld = now;
          if (phase === 'charge' || phase === 'approach') {
            if (mqVenP1On()) mqL().take('gather-call');   // MQ-VEN P1
            const tell = takeoffTell(runUpPeak, gatherHeld);
            if (tell !== gatherTold) { gatherTold = tell; ctx.setHud({ hint: tell }); }
          } else if (now) refuse(ctx, phase === 'cinematic' ? 'THE FEET HAVE LEFT THE FLOOR' : 'GATHER ON THE RUN');
        }
      }

      if (e.t === 'trigger' && e.side === 'R') {
        // Phase 5: THE BODY'S RUN IS NOT LET GO BY AN IDLE PAD. The body's RT reaches this handler from onBody, past the bus's arbiter,
        // and a seated pad re-sends its own trigger every frame (InputBus.pollPads) — an idle one, 0, one frame after the body's
        // jog started the run: "RUN let go", the take-off on the first step (measured on the rig: every body dunk launched at the
        // top of the runway). RUN is the deeper of the hand's and the body's pull, as the arbiter folds them; pad-only, it is the
        // pad's exactly.
        if (e.src !== 'body') handRT = e.value;
        const rt = Math.max(handRT, bodyRT);
        if (mqVenP1On()) mqL().run(rt, mqSnap(), performance.now(), e.src ?? 'pad');   // MQ-VEN P1: RUN down / up
        // MECHANICS PASS (2026-09-15): RUN (RT) was silent 6 of 6 when held outside the runway — through the judges, the
        // replay, the rival's turn. The first press of a hold is answered with what the contest is doing.
        if (rt > 0.5 && !runPressWas && phase !== 'approach' && phase !== 'charge' && phase !== 'cinematic' && !(phase === 'judging' && runBackAt >= 0)) {
          refuse(ctx, phase === 'rivalTurn' ? "RIVAL'S TURN" : phase === 'judging' || phase === 'resolve' ? 'THE JUDGES ARE SCORING' : 'WAIT');
        }
        runPressWas = rt > 0.5;
        { const down = rt > 0, edge = down && !runDownWas; runDownWas = down;   // dunk-next phase 8: RUN again in the air is the pump; on a miss, RUN IT BACK
          if (edge && phase === 'cinematic') hangPump(ctx); else if (edge && phase === 'judging' && runBackAt >= 0) runItBack(ctx); }
        runHeld = rt;
        if (phase === 'approach' && rt > 0.02) beginRun(ctx);
        if (phase === 'charge') {
          charge = Math.max(charge, rt);
          ctx.setHud({ charge: Math.round(charge * 100) });
          if (rt === 0) { console.info(`[DUNK-LAUNCH] RUN let go (${e.src ?? 'pad'}) — the take-off`); launchDunk(ctx, 'press'); }
        }
      }

      // SLAM needs the ball: a lob still in the air cannot be flushed (the catch is what puts it in the hand)
      if (e.t === 'button' && e.btn === 'A' && e.pressed && qteWindowOpen && !lob.live && !echoA) { if (phase === 'cinematic' && slamLatch.press(clipTime, true) === 'spent') console.info(`[DUNK-SLAM] a second press @${clipTime.toFixed(2)} ignored — the first press decides`); else { readSlamVariant(); slamNow(ctx, clipTime); } }
      // PHONE CONTROLS (2026-09-15): SLAM tapped on the runway did nothing and said nothing (the phone check: SLAM SILENT)
      else if (e.t === 'button' && e.btn === 'A' && e.pressed && (phase === 'approach' || phase === 'charge')) refuse(ctx, 'SLAM AT THE TOP OF THE JUMP');
      // RIM HANG — hold SLAM through the flush to hang on the iron
      if (e.t === 'button' && e.btn === 'A') aHeld = e.pressed;
    },

    update(ctx: ModeContext, dt: number) {
      if (contestDefer.tick(dunkQuiet())) startContestSet(ctx);   // RUNUP-STALL-1: the set asked for mid-dunk starts on the first quiet beat
      if (mqVenP1On()) mqL().frame(mqSnap(), dt, performance.now(), phase === 'cinematic' ? player.root.position.y - launchY0 : 0);   // MQ-VEN P1
      // A RUN HELD THROUGH THE WAIT STILL COUNTS (2026-09-19). The run started on a trigger EVENT inside the approach,
      // so a finger already down when the runway opened — held through the judges' card and the rival's turn, which is
      // exactly what a player does between attempts — produced no event and no run: the attempt launched off a walk
      // with no gather and blew. Measured in the lab: attempt 3 of every set, every set, `run → dunk_launch →
      // dunk_finish_blown` with the gather clip missing. The runway now looks at the trigger it can already see.
      frameStartZ = player.root.position.z;   // DUNK-FLAGSHIP (a): the take-off frame's plant reads how far the run already went this frame
      rivalDrive(ctx);   // DUNK MOTION phase 11: the rival's pad (a no-op on the player's turn)
      micTick(ctx);
      if (phase === 'approach' && runHeld > 0.02) beginRun(ctx);
      meter3d?.update(dt);
      rimFx?.update(dt); judgesTable?.update(dt);   // vis-hoops-dunk
      if (lobMarker && ball) lobMarker.update(dt, ball.getAbsolutePosition(), lob.live ? groundUnderBall() : 0, player.root.rotation.y + Math.PI);   // DUNK-FLAGSHIP (b)
      ctx0 = ctx;
      fovTick(dt); settleTick(ctx);
      // A+ P5: the fov pinch starts on the APPROACH — inside 3.6 m (horizontal) of the rim during the run, not at takeoff
      if ((phase === 'approach' || phase === 'charge') && !fovOn && Math.hypot(player.root.position.x - rim.x, player.root.position.z - rim.z) <= 3.6) fovGather(ctx);
      phaseSec += dt;
      watchdog(ctx);
      hype = Math.max(0, hype - dt * 1.5);       // slow decay between dunks

      // R stick: orbit / pitch on the RUNWAY (approach + charge run) — the flight's own framing (rimCamCut) and the
      // verdict never inherit it; a centred (or gated-off) stick springs the orbit back to the mode's composition.
      const lookOn = phase === 'approach' || phase === 'charge';
      // DUNK-SOFTS-NAMED: a runway beat (the kick-up's leg, the cartwheel, the toss) swings the follow camera to a 3/4 view
      // for its length — from dead behind the runner the kick was hidden by the body; the orbit springs back as it does
      // for a released stick, and the takeoff's resetLook still drops whatever is left
      const beatLook = runwayBeat && Math.abs(lookX) < 0.12 ? BEAT_LOOK_X : 0;
      ctx.camDirector.look(lookOn ? lookX + beatLook : 0, lookOn ? lookY : 0, dt);
      // Dunk play tip (2026-09-07) — ROOT CAUSE of the "inverted stick": the hero NEVER yawed (rotation.y sat at π
      // while the velocity went wherever it went) and the loco was `(stickX·4, 0, −max(0,−stickY)·5 − 2)`: a
      // centred stick crawled him at the rim at 2 m/s in the IDLE clip (a slide), and stick-right pushed world +x —
      // which is screen-LEFT when the follow camera looks down −Z (Babylon is left-handed). Now the stick is
      // camera-relative (up = the camera's forward = the rim, right = screen right), its magnitude is the speed,
      // and the facing follows the velocity every approach / charge frame (the OneVOne / KarateEndless pattern).
      // HOOPS-DEPTH S1 (2026-09-23): THE APPROACH HAS WEIGHT. The stick used to be a flat 6 m/s the frame it moved and zero
      // the frame it let go (stickVel × APPROACH_SPEED: no ramp, no stop, no gears — measured: speed mean 0.51 / peak 6.0
      // with nothing between), while 1v1 / 3v3 ride CourtMovement's walk / jog / sprint gears, the loaded first step,
      // the speed-scaled stop and the cut cost. The runway now rides the same model: a soft stick walks, a pushed one
      // jogs, HOLD (RUN) is the sprint that hands the charge its speed; a cut at pace is paid for. The charge's own
      // hold-run ramp (holdRunSpeed) is untouched — it starts from whatever pace the approach reached.
      const stickWorld = stickVel(ctx);
      const vel = phase === 'approach' && !busRun ? approachStep(stickWorld, dt) : stickWorld;
      if (busRun && (phase === 'approach' || phase === 'charge')) busRunTick(ctx, dt);   // THE BUS WALL RUN owns the body
      if (phase === 'approach' && !busRun) {
        player.root.position.addInPlaceFromFloats(vel.x * dt, vel.y * dt, vel.z * dt);
        player.root.position.z = Math.max(gatherLine(), Math.min(RETREAT_Z, player.root.position.z));   // the runway: takeoff line … a step behind the start
        player.root.position.x = Math.max(-6, Math.min(6, player.root.position.x));
        if (performance.now() < stickReboundUntil) player.root.position.x += stickReboundX * 3.5 * dt;   // DUNK PARKOUR: the reflected stride
        tryGlass(ctx, vel.x, vel.z);
        faceVel(vel, dt);
        // THE RUN-UP IS PART OF THE DUNK. Peak approach speed feeds the air
        // budget at launch — a walk-up has less air, and less air means fewer
        // tricks fit before the slam window. Live 08's whole ramp, in one number.
        runUpPeak = Math.max(runUpPeak, Math.hypot(vel.x, vel.z));
        const moving = Math.hypot(vel.x, vel.z) > 0.5;
        if (!runwayBeat) { playClip(moving ? runLoop() : SPORT_CLIP.idle, { loop: true }); setWin('run'); if (moving) player.animator.setPlaybackScale(runLoop(), runwayRate(Math.hypot(vel.x, vel.z))); }   // a runway beat owns the body until it ends; the loop paces to the run
        // IMPROVE (2026-10-06): pushed on CHANGE only — inside 0.2 m of the line this wrote the hint every frame (a React render a
        // frame; the move-list note below already says not to). Leaving the strip forgets it, so coming back says it again.
        if (player.root.position.z <= gatherLine() + 0.2) {
          const line = runUpPeak < 3.5 ? 'HOLD to run — come in FASTER: the run-up buys your air' : 'HOLD to run — then tap jump';
          if (line !== lineHint) { lineHint = line; ctx.setHud({ hint: line }); }
        } else lineHint = '';
        // IMPROVE (2026-10-06): THE RUNWAY TEACHES WHILE YOU STAND. The opening line has room for run / jump / slam only; the prop picker,
        // the L1 call, the Y self-lob and the practice runway were taught nowhere a standing player could read them. Stood still on the
        // runway (not at the line), the hint cycles one tip at a time (core/DunkAssist.idleTip); the first step gives the runway its line back.
        const standing = turn === 'player' && !moving && !runwayBeat && runHeld <= 0.02 && player.root.position.z > gatherLine() + 0.2;
        if (standing) {
          idleSec += dt;
          const tip = idleTip(idleSec, standingTips);   // dunk-next: the fifth line counts what the night has not seen
          if (tip && tip !== idleTipShown) { idleTipShown = tip; ctx.setHud({ hint: tip }); }
        } else {
          idleSec = 0;
          if (idleTipShown) { idleTipShown = null; if (player.root.position.z > gatherLine() + 0.2) ctx.setHud({ hint: liveRunwayHint() }); }   // DUNK-LIVE-TIMING-FIX LP-04: the live line, not the blanked static one
        }
      }

      if (phase === 'charge' && !busRun) {
        // HOLD = RUN (pad acceptance #2): ramp to the max run, curve toward the rim's x, let the stick steer,
        // and launch the moment the gather line is reached. runUpPeak keeps feeding the air budget.
        {   // THE GATHER STRIDE — DUNK MOTION phase 8: push 1-2 at the runner's own speed (DunkGatherRun). It eased to the flight's carry
          // the moment it began, so the last 0.4 s crawled at 2 m/s with the penultimate foot on the floor 470 ms (measured, p8a). Now the
          // run is kept into the penultimate, braked across it into the plant's own speed, and the clip paced so the steps cover
          // the ground under them — a ~0.12 s penultimate at a sprint, the book's staccato. It starts ON the push foot when it can.
          const distNow = player.root.position.z - gatherLine();
          const vEnd = gatherEndSpeed(), plan = planGather(holdRunSpeed, vEnd);
          // DUNK-FLAGSHIP (a): never later than the gather can be FIT at its fastest pace. A gather that starts inside
          // gatherFitDist needs a clip rate over GATHER_RATE_MAX, fitGather clamps it, and the clamped profile starts BELOW the
          // run — measured on the rig: 7.0 → 5.98 m/s in one frame at a full sprint (the run's top speed reaches the line first
          // between two frames 0.12 m apart). Starting one frame's travel before that keeps the speed continuous into push 1-2.
          const due = distNow <= Math.max(GATHER_MIN_M, plan.dist * 0.85, gatherFitDist(holdRunSpeed, vEnd) + holdRunSpeed * dt);
          const onFoot = distNow <= plan.dist * GATHER_LOCK_EARLY && pushFootReady() && (!dribble?.active || atPalm(dribble.phase, 0.16));
          // THE CHECK-MARK STEPS (phase 8): the gait's last strides quicken or stretch so the push foot arrives when the gather is due
          let adjust = 1;
          if (!gatherStride && !runwayBeat && strideClock.at > 0) {
            const tDue = (distNow - plan.dist) / Math.max(0.5, holdRunSpeed), P = strideClock.period, now = performance.now() / 1000;
            if (tDue > 0.02 && tDue < 1.1) {
              let tPush = strideClock.at + P + PUSH_AFTER_STRIKE - now; while (tPush < 0.02) tPush += P;
              const tPushN = tPush + Math.max(0, Math.round((tDue - tPush) / P)) * P;
              adjust = Math.min(1 + STRIDE_ADJUST_MAX, Math.max(1 - STRIDE_ADJUST_MAX, tPushN / tDue));
            }
          }
          strideAdjust += (adjust - strideAdjust) * lowPassK(dt, 0.08);
          if (!gatherStride && !runwayBeat && !launchQueued && (due || onFoot)) {
            gatherStride = true; setWin('gather');
            const fit = fitGather(distNow, holdRunSpeed, vEnd);
            gatherRun = { tau: 0, rate: fit.rate, dist: distNow, v0: holdRunSpeed, vEnd, z0: player.root.position.z };
            // DUNK MOTION phase 7: PUSH 1-2 — two real steps (the long penultimate, the plant), off one foot or closing to two
            playClip(footNow() === 'two' ? 'dunk_gather_two' : 'dunk_gather_one', { fadeSec: 0.08, speedRatio: fit.rate, onEnd: () => {} });
            console.info(`[DUNK-LL] gather stride at ${distNow.toFixed(2)} m, ${holdRunSpeed.toFixed(1)} → ${vEnd.toFixed(1)} m/s over ${fit.sec.toFixed(2)} s (x${fit.rate.toFixed(2)}, penultimate ${(0.2 / fit.rate).toFixed(2)} s)${onFoot && !due ? ' · on the push foot' : ''}`);
          }
          if (!gatherStride) holdRunSpeed = Math.min(HOLD_RUN_MAX, holdRunSpeed + dt * HOLD_RUN_RAMP);
        }
        // stick-right steers screen-right (the camera's right in world x), and the facing follows the run
        // DUNK MOTION phase 7: the auto-steer follows the J (out on the ball-hand side, curving in) instead of the rim's own line
        // DUNK MOTION phase 8 (owner: "curve the approach only when you decide to press … the top button. make the movement normal
        // elsewhere"): the run goes where the stick points; after triangle the J pulls it in, from where it was committed
        const dzLine = player.root.position.z - gatherLine();
        const lineX = vectorLive() ? rim.x
          : curveSide ? rim.x + curveOffset(dzLine) + curveErr0 * Math.pow(Math.min(1, Math.max(0, dzLine / Math.max(0.1, curveFromD))), 1.5)
          : null;
        const steer = (whole.ground ? 0 : ctx.camDirector.rightFlat().x * stickX * 3) + (lineX == null ? 0 : Math.max(-2.2, Math.min(2.2, (lineX - player.root.position.x) * 1.2)));
        player.root.position.x = Math.max(-6, Math.min(6, player.root.position.x + steer * dt + (performance.now() < stickReboundUntil ? stickReboundX * 3.5 * dt : 0)));
        tryGlass(ctx, steer, -holdRunSpeed);   // DUNK PARKOUR: into the glass at an angle on the hold-run
        // a runway beat (a toss, a kick, a cartwheel, the hop) runs under the body at its own pace
        let runNow = holdRunSpeed * (runwayBeat ? runwayBeat.runScale : 1);
        if (gatherRun && !runwayBeat && (whole.ground || lobScoop.called)) {   // lane/motion-dunks: he runs on into the take at its own speed, instead of braking into today's plant
          const d = player.root.position.z - gatherLine(); holdRunSpeed += (WHOLE_JOIN_MPS - holdRunSpeed) * (1 - Math.exp(-dt / 0.06)); runNow = holdRunSpeed;
          gatherRun.tau = Math.max(gatherRun.tau, GATHER_CLIP_SEC * (1 - clamp(d / Math.max(0.01, gatherRun.dist), 0, 1))); player.root.position.z = Math.max(gatherLine() - 1e-4, player.root.position.z - runNow * dt);
        } else if (gatherRun && !runwayBeat) {
          // DUNK MOTION phase 8: push 1-2 on its own clock — the plant lands ON the line as the clip ends, at the plant's own speed
          const g = gatherRun;
          g.tau = Math.min(GATHER_CLIP_SEC, g.tau + dt * g.rate);
          runNow = (g.dist * g.rate * gatherSpeedAt(g.tau, g.v0, g.vEnd)) / Math.max(1e-6, gatherDistAt(GATHER_CLIP_SEC, g.v0, g.vEnd));
          holdRunSpeed = runNow;
          player.root.position.z = g.tau >= GATHER_CLIP_SEC ? gatherLine() - 1e-4 : g.z0 - g.dist * gatherProgress(g.tau, g.v0, g.vEnd);
        } else player.root.position.z -= runNow * dt;
        wholePrep();   // lane/motion-dunks
        faceVel(_faceV.set(steer, 0, -runNow), dt);
        // DUNK MOTION phase 7: THE LEAN INTO THE BEND — the whole body, from the feet (atan of the path's lateral acceleration over g,
        // capped), eased. Babylon's roll: +rotation.z tips the head toward the root's local −x, which in world is (−cos ψ, 0, sin ψ).
        {
          const ax = dt > 0 ? (steer - prevRunVx) / dt : 0, az = dt > 0 ? (-runNow - prevRunVz) / dt : 0; prevRunVx = steer; prevRunVz = -runNow;
          const sp = Math.hypot(steer, runNow) || 1, fx = steer / sp, fz = -runNow / sp;
          const aLat = ax * -fz + az * fx;   // across the path, + to its left-hand normal (−fz, fx)
          const yaw = player.root.rotation.y, tipX = -Math.cos(yaw), tipZ = Math.sin(yaw);
          const toward = Math.sign((-fz * tipX + fx * tipZ) * aLat) * Math.min(RUN_BANK_MAX, Math.atan2(Math.abs(aLat), 9.81));
          runBank += (toward - runBank) * lowPassK(dt, RUN_BANK_TAU);
          player.root.rotation.z = runBank;
        }
        // the posture tracker: the run ramping up is a forward lean, the strafe between obstacles is a bank
        runwayVel.x = steer; runwayVel.z = -runNow;
        runMotion.update(steer, -runNow, player.root.rotation.y, dt);
        runUpPeak = Math.max(runUpPeak, Math.hypot(steer, holdRunSpeed));
        if (!runwayBeat && !gatherStride) { setWin('run'); player.animator.setPlaybackScale(runLoop(), runwayRate(holdRunSpeed) * strideAdjust); }
        // THE RUNWAY TEACHES ITS MOVES (owner, 2026-09-16). Everything a player can throw on the run is a bare face
        // button under a held trigger — undiscoverable — and this pass added three more. The hold-run hint is the move
        // list now, and it turns into DOUBLE-UP the moment the double-up is actually on. Only pushed on CHANGE: a HUD
        // write every frame is a React render every frame.
        if (!runwayBeat) {
          const line = runwayTeachLine({ distToLine: player.root.position.z - gatherLine(), speed: holdRunSpeed, ballThrown: lob.thrown, committed: curveSide !== 0, dubble: isDubble(prop), also: wholeWanted() ? (whole.scoop ? `${WHOLE_TEACH} · ${SCOOP_TEACH}` : WHOLE_TEACH) : undefined });
          if (line !== teachHint && turn === 'player') { teachHint = line; ctx.setHud({ hint: line }); }   // (phase 11: the move list is the player's — the rival's turn keeps his line)
        }
        // the SELF-LOB prop tosses itself ahead of the takeoff when the runner has not thrown it by hand
        // DUNK-FLAGSHIP (b): THE ALLEY-OOP IS A LOB — the passer throws while the dunker is still running, so the ball hangs over
        // the rim for the run and the jump to meet it (core/DunkFlagship; it used to be a 0.35 s bullet thrown after the take-off)
        if (prop === 'alleyoop' && teammate && !lob.thrown && !runwayBeat) {
          const tf = timeToLine(Math.max(0, player.root.position.z - gatherLine()), holdRunSpeed) + LOB_CATCH_CLIP_T;
          const flightSec = feel('dunk.oopLobFlightSec', OOP_LOB_FLIGHT_SEC);
          // Phase 3: the passer WINDS UP first (OOP_WINDUP_SEC before the release, the toss clip's own arm swing; the ball rides his
          // hand through it) — a throw on the clip's first frame left before his arm had moved
          if (!oopWound && oopThrowDue(tf - LOB_CATCH_CLIP_T, LOB_CATCH_CLIP_T, flightSec + OOP_WINDUP_SEC)) { oopWound = true; teammate.animator.play(SPORT_CLIP.teammateToss, {}); }
          if (oopThrowDue(tf - LOB_CATCH_CLIP_T, LOB_CATCH_CLIP_T, flightSec)) {
            if (!oopWound) { oopWound = true; teammate.animator.play(SPORT_CLIP.teammateToss, {}); }
            throwLob(ctx, ball.getAbsolutePosition().clone(), 'ALLEY-OOP', tf);
            SoundKit.play('whoosh', { pitch: 1.05, volume: 0.5 });   // Phase 3: the release is heard …
            flash(ctx, 'ALLEY-OOP — GO GET IT', 800);                // … and read
            console.info(`[LOB] the passer lobs it on the run: ${tf.toFixed(2)} s to the catch beat`);
          }
        }
        // Phase 4: THE PASSER'S GLASS OOP GOES UP ON THE RUN TOO — wound up, then thrown when the run left plus the rise beat is the
        // flight that meets the board OOP_GLASS_HIT_OVER_RIM_M over the iron (it used to leave during the rise on the standing solve)
        if (prop === 'oopglass' && teammate && !lob.thrown && !runwayBeat) {
          const runLeft = timeToLine(Math.max(0, player.root.position.z - gatherLine()), holdRunSpeed);
          const from = ball.getAbsolutePosition(), tG = oopGlassFlight(from);
          if (tG != null) {
            if (!oopWound && oopThrowDue(runLeft, GLASS_RUN_CATCH_CLIP_T, tG + OOP_WINDUP_SEC)) { oopWound = true; teammate.animator.play(SPORT_CLIP.teammateToss, {}); }
            if (oopThrowDue(runLeft, GLASS_RUN_CATCH_CLIP_T, tG)) {
              if (!oopWound) { oopWound = true; teammate.animator.play(SPORT_CLIP.teammateToss, {}); }
              throwGlassLob(ctx, from.clone(), runLeft + GLASS_RUN_CATCH_CLIP_T, false, Math.max(0.5, from.z - rim.z), GLASS_RUN_CATCH_CLIP_T);
              SoundKit.play('whoosh', { pitch: 1.05, volume: 0.5 });
              flash(ctx, 'OFF THE GLASS — GO GET IT', 800);
            }
          }
        }
        // Phase 4: the passer's BOUNCE oop on the run as well — one bounce, thrown when the run left plus the rise beat is its flight
        if (prop === 'oopbounce' && teammate && !lob.thrown && !runwayBeat) {
          const runLeft = timeToLine(Math.max(0, player.root.position.z - gatherLine()), holdRunSpeed);
          const from = ball.getAbsolutePosition(), min = bounceLobMinTime(v3(from), v3(catchPointNow()), 1);
          if (min != null) {
            const tB = Math.max(OOP_BOUNCE_FLIGHT_SEC, min + RUN_CUE_MARGIN_SEC);
            if (!oopWound && oopThrowDue(runLeft, LOB_CATCH_CLIP_T, tB + OOP_WINDUP_SEC)) { oopWound = true; teammate.animator.play(SPORT_CLIP.teammateToss, {}); }
            if (oopThrowDue(runLeft, LOB_CATCH_CLIP_T, tB)) {
              if (!oopWound) { oopWound = true; teammate.animator.play(SPORT_CLIP.teammateToss, {}); }
              throwBounceLob(ctx, from.clone(), runLeft + LOB_CATCH_CLIP_T, false, Math.max(0.5, from.z - rim.z));
              SoundKit.play('whoosh', { pitch: 1.05, volume: 0.5 });
              flash(ctx, 'OFF THE BOUNCE — GO GET IT', 800);
            }
          }
        }
        if (prop === 'selflob' && !lob.thrown && !runwayBeat && player.root.position.z <= gatherLine() + AUTO_LOB_AHEAD_M) startRunwayBeat(ctx, runwayTrickFor('Y')!);
        // DUNK-GLASS-BOUNCE: the off-glass prop throws where the geometry says (Phase 4: glassPropDue); the bounce prop throws as the
        // run starts (a single bounce is a ~1 s throw — from standing, Y throws the bounce-BOUNCE with a RUN cue)
        if ((prop === 'offglass' || glassArmed) && !lob.thrown && !runwayBeat && !pendingBeat && glassPropDue()) { glassArmed = false; startRunwayBeat(ctx, runwayTrickById('offglass')); }   // Phase 4: when its throw would meet the board
        if (prop === 'bounce' && !lob.thrown && !runwayBeat && !pendingBeat && phaseSec >= 0.05) startRunwayBeat(ctx, runwayTrickById('bounce'));
        if (turn === 'player') liveTakeoff(ctx);   // dunk-next phase 7: where he would leave the floor, and on which foot
        const line = gatherLine();
        if (player.root.position.z <= line) {
          player.root.position.z = line;
          if (mqVenP1On() && !runwayBeat) mqL().autoWhy('gather-line');   // MQ-VEN P1
          if (runwayBeat) launchQueued = true;   // the beat lands first (the hop's crouch IS the takeoff pose)
          else launchDunk(ctx);
        }
      }
      if (runwayBeat) runwayTick(ctx, dt);
      // DUNK-POSTURE-LEGS (A2/A3): the runway dribble — on while the ball is the runner's (no lob up, no passer, no beat owning the
      // body), at the run's cadence; GATHERED a stride before the line: the bounce that is at the palm inside GATHER_LEAD_SEC of
      // the takeoff line is the last one, the ball stays in the hand (push 1-2's clip brings the off hand to it) and the
      // takeoff owns it from there. A stick run that never holds RUN dribbles on the spot / down the runway the same way.
      if (dribble) {
        const onRunway = phase === 'approach' || phase === 'charge';
        const ballOurs = !lob.live && !lob.thrown && !isOop(prop) && !isDubble(prop) && !runwayBeat && !launchQueued;   // (the Dubble Up: the ball is on the helper's head)
        const distToLine = player.root.position.z - gatherLine();
        const speed01 = phase === 'charge' ? Math.min(1, holdRunSpeed / HOLD_RUN_MAX) : Math.min(1, Math.hypot(vel.x, vel.z) / APPROACH_SPEED);
        // DUNK MOTION phase 8: the last bounce is caught AS push 1-2 begins (the gather starts on it) — caught earlier, the run capture's
        // arm swung the held ball 0.33 m up and back down before the gather took it (p8a); the penultimate is the latest it can wait
        if (onRunway && ballOurs && !gatherLatched && phase === 'charge' && gatherStride && (!dribble.active || atPalm(dribble.phase, 0.16) || (gatherRun?.tau ?? 1) >= GATHER_BRAKE_FROM) && distToLine < Infinity) { gatherLatched = true; console.info(`[DUNK-LL] gather at ${distToLine.toFixed(2)} m (phase ${dribble.phase.toFixed(2)})`); }
        const wasActive = dribble.active;
        // DUNK MOTION phase 8 (owner: "dribble on approach if you move the stick"): standing still, the bounce stops once the ball is
        // back in the hand; the stick or RUN starts it again. Running, it is locked to the stride (strideTick).
        const runMps = phase === 'charge' ? holdRunSpeed : Math.hypot(vel.x, vel.z);
        stillFor = phase === 'charge' || runMps > DRIBBLE_MOVE_MPS ? 0 : stillFor + dt;
        if (onRunway) strideTick(runMps);
        // Phase 4: A GLASS THROW ON THE WAY IS CARRIED, NOT DRIBBLED. Its window on the board is narrow (~0.5 m of the run at a sprint)
        // and a beat waits for the ball to reach the palm: mid-bounce the throw left up to 0.43 s late — at the line, under the iron
        // (measured: a CLANK on 2 of 7 sweep runs). The bounce stops at the next palm moment and the ball rides the hand to the throw.
        const glassCarry = (prop === 'offglass' || glassArmed) && phase === 'charge' && !lob.thrown && !runwayBeat && (!dribble.active || atPalm(dribble.phase, 0.08));
        const wantBounce = onRunway && ballOurs && !gatherLatched && !glassCarry && (stillFor === 0 || (dribble.active && (stillFor < DRIBBLE_STOP_SEC || !atPalm(dribble.phase, 0.08))));
        const pickUp = dribble.active && !wantBounce ? ball.getAbsolutePosition().clone() : null;
        // the gather's pick-up lets the dribble's arms go in 0.06 s (the shot's 0.14 s held both arms at their bounce pose 0.1 s into
        // push 1-2, so the two-foot swing reached BACK a beat after the push instead of on it — p8i close-up)
        dribble.update(dt, speed01, wantBounce, strideClock.lockHz > 0 ? strideClock.lockHz : undefined, gatherLatched && footNow() === 'two' ? GATHER_LET_GO_SEC : undefined);   // (the quick let-go is the two-foot swing's: off one it snapped both arms, p9g)
        // the pick-up EASES into the palm from where the ball was (the lob's own 80 ms catch) — it was teleported 0.27 m (p8b)
        if (pickUp && ball.parent) { catchWorld.copyFrom(pickUp); catchPending = true; catchBlend = 0; }
        if (pendingBeat && onRunway && !runwayBeat) { if (!dribble.active || atPalm(dribble.phase, 0.12)) { const rt = pendingBeat; pendingBeat = null; startRunwayBeat(ctx, rt); } } else if (pendingBeat && !onRunway) pendingBeat = null;
        if (dribble.active !== wasActive) console.info(`[DUNK-LL] dribble ${dribble.active ? 'on' : 'off'}`);
      }
      if (lob.live && phase !== 'cinematic' && phase !== 'resolve') stepLob(ctx, dt);   // the lob flies in real time on the runway
      if (phase === 'cinematic') {
        // Hang mid-flight slow-mo: JuiceKit owns animationTimeScale; gate clip advance to it.
        const animScale = ctx.scene.animationTimeScale ?? 1;
        const prevClip = clipTime;
        clipTime += dt * (Number.isFinite(animScale) && animScale > 0 ? animScale : 1);
        if (whole.on) clipTime = prevClip + dt;   // (a whole take: the flight's clock is the wall's, the world slows round it)
        // P5: the body's finish, on the flight clock. The press is the same A the window already grades.
        if (bodySlamClip !== null && clipTime >= bodySlamClip) {
          bodySlamClip = null;
          def.onInput(ctx, { t: 'button', btn: 'A', pressed: true, src: 'body' });
        }
        // dunk-next phase 1: THE BAR COUNTS IN — a soft rising tick on each beat (the slam is the fourth, untick'd since DUNK-NO-PRESS-MISS dropped its NOW! call), the strip's pip lit
        for (const b of beatsCrossed(prevClip, clipTime)) {
          beatAt = BEAT_ORDER.indexOf(b);
          if (b !== 'slam') SoundKit.play('uiTick', { pitch: BEAT_TICK_PITCH[b], volume: BEAT_TICK_VOLUME });
          pushBeats(ctx);
        }
        if (!hangSlowMoLatch && prevClip < EASTBAY_TIMING.rise && clipTime >= EASTBAY_TIMING.rise) {
          if (!whole.on) {   // (a whole take slows the world itself)
            hangSlowMoLatch = true;
            ctx.juice.slowMo(0.4, 400, { gameplay: true }); hangSlowEnd = ctx.juice.endLastSlowMo;   // HOTFIX (2026-09-24): the flight clock above rides this — reduced motion keeps it whole, so the slam window never moves
          }
          hangSlowMoLatch = true;
          ctx.camDirector.pulse(0.4, 0.45); // ~13% soft push-in; rimCamCut stays the one hard cut
          setTrail('hang');   // A+ P6: the trail brightens at the hang rise, not at takeoff
        }
        if (clipTime >= EASTBAY_TIMING.rise) setWin('hang');
        // THE WINDOW USED TO CANCEL THE DUNK YOU CALLED (2026-09-19). An armed trick could only fire while the slam
        // window was shut, so on a short flight — the window opens early — the called dunk simply never happened and
        // nothing said why: measured in the lab, 2 of 6 called tricks had no [DUNK-CUE] line at all. The window is
        // the JAM's beat, not a cancel: an armed trick still fires inside it while the jam is unthrown and the
        // trick's own last beat is still ahead. Once the jam is away the flight belongs to the finish.
        if (armedAir && clipTime >= cueFireAt(armedAir)
            && (!qteWindowOpen || (!qteHit && clipTime <= cueLastAt(armedAir)))) {
          const a = armedAir; armedAir = null; fireTrick(ctx, a, 'armed');
        }
        { const was = spin.yaw, turning = spin.record.turns !== 0; spin.update(clipTime);   // the momentum-led turn rides the flight's own clock (the hang slow-mo stretches both)
          // phase 10b: the turn's own telemetry — how far it went and its biggest single-frame step (the 720 is two turns in one window)
          if (turning) { spinPeak = Math.max(spinPeak, Math.abs(spin.yaw)); if (spin.yaw !== 0) spinStepMax = Math.max(spinStepMax, Math.abs(spin.yaw - was)); }
          if (turning && spin.record.turns === 0) { console.info(`[DUNK-CUE] spin landed: ${(spinPeak * 180 / Math.PI).toFixed(0)}° turned, peak step ${(spinStepMax * 180 / Math.PI).toFixed(1)}°/frame`); spinPeak = 0; spinStepMax = 0; } }
        // ── the lob: the ball flies in CLIP time through the hang (the slow-mo stretches both), the catch is the hand ──
        if (lob.live) {
          stepLob(ctx, dt * (Number.isFinite(animScale) && animScale > 0 ? animScale : 1));
          const hand = ballHandNode();
          if (hand && clipTime >= 0.12) {   // through the slam window too: a late catch leaves less time to slam, and that is the trade
            hand.computeWorldMatrix(true);
            const hp = hand.getAbsolutePosition();
            if (lobScoop.on && whole.body === whole.lob && whole.life < SCOOP_LOB.meet! - 0.008) { /* the 360 scoop off a lob: the hands are not there yet */ }
            else if (canCatch(hp, ball.position)) catchLob(ctx);
            else {   // Phase 4: the nearest pass, for the whiff's reason
              const g = Vector3.Distance(hp, ball.position);
              if (g < whiffGap) { whiffGap = g; ball.position.subtractToRef(hp, whiffD); whiffFwd.set(rim.x - player.root.position.x, 0, rim.z - player.root.position.z); }
            }
          }
        }
        // ── hand-offs: the eastbay's under-the-leg pass (the SIG style) and the lost-and-found's behind-the-back one ──
        activeHandOff = null;
        if (!lob.live && !(whole.on && whole.want > 0)) {
          const specs = airTrick ? TRICK_HANDOFFS[airTrick.trick.id] : undefined;
          if (airTrick && specs) {
            // the trick's OWN clip seconds (it is paced to the slam — phase 4), and the pass whose beat is still ahead or under way
            const t = (clipTime - airTrick.t0) * airTrick.rate;
            const spec = handOffSpecAt(specs, t);
            activeHandOff = { spec, t };
            if (runHandOffPath(ball, player.skeleton, t, spec, ebState)) console.info(`[HANDS] handoff ${spec.from[0]}→${spec.to[0]} ${airTrick.trick.id} @${t.toFixed(2)}`);
          } else if (style === 'sig') {
            const spec = handOffSpecAt(EASTBAY_HANDOFFS, clipTime);
            activeHandOff = { spec, t: clipTime };
            if (runHandOffPath(ball, player.skeleton, clipTime, spec, ebState)) console.info(`[HANDS] handoff ${spec.from[0]}→${spec.to[0]} eastbay @${clipTime.toFixed(2)}`);
          }
        }
        ikSideK = activeHandOff ? handOffK(activeHandOff.t, activeHandOff.spec) : (ebState.inLeftHand ? 1 : 0);
        // A+ P8 H4: the ball stays parented to the ball hand through the hang — a lost parent that is not a release re-attaches
        if (!lob.live && !ball.parent && !ball.metadata?.felReleased) { attachBallToHand(ball, player.skeleton, ebState.inLeftHand ? 'LeftHand' : 'RightHand'); console.info('[HANDS] ball re-attached'); }
        // DUNK-POSTURE-LEGS: the PLANT — the root holds on the floor at the line for PLANT_SEC while the launch clip's loaded
        // crouch plays with the feet ON the floor, then the same arc to the same rim point at the same beat (arcK / carryU)
        // DUNK-CONTROL-JUICE: a real jump — the height is a parabola (off the floor faster than the old sine), the forward
        // carry is CONSTANT SPEED from the takeoff to the rim's front edge at the extension, whatever the takeoff distance
        // (a car is a 4.3 m jump, the plain runway 2.8 m). Before, an exponential pull (1.6/s) front-loaded the carry and
        // got 86% of the way from one fixed gather line — a car's near door was under the feet 0.2 s after takeoff.
        player.root.position.y = (obstacle?.dubble ? dubbleHeight(clipTime) : arcHeight(clipTime, EASTBAY_TIMING.extend)) * apexFor();
        // DUNK-FLAGSHIP Phase 2: the height the runway stood the root at (0.028 m on the night's first run — the spawn's; 0 after a
        // reset) is eased out over the plant instead of dropped on the take-off frame (measured: a 2.8 cm root step, the hips 1.8–3.4)
        if (launchY0 !== 0) { const k = Math.min(1, clipTime / PLANT_SEC); player.root.position.y += launchY0 * (1 - k * k * (3 - 2 * k)); }   // DUNK MOTION phase 9: the top AT the rim (DunkLegs.arcHeight) · phase 10: the Dubble Up's own curve
        const u = carryU(clipTime, EASTBAY_TIMING.extend);
        // THE PLANT MOVES (2026-09-18): the root used to stand dead still at the line for PLANT_SEC (measured: 2.0 m/s → 0.0 → 1.9 m/s
        // on consecutive frames — the wall at the takeoff). The gather step keeps rolling through the plant (PLANT_DRIFT_M over the
        // plant), and the carry runs from where the plant ended to the same rim point on the same beat.
        const carryDir = Math.sign(rim.z + FLUSH_Z_AHEAD - launchZ) || -1;
        // THE FOOT DECIDES HOW MUCH RUN SURVIVES THE PLANT: a one-foot takeoff barely breaks stride (carry 1.6),
        // a two-foot gather plants and spends the run going up instead (0.45). Same line, two different bodies.
        // DUNK-FLAGSHIP (a): the drift is counted from the FIRST flight frame. The launch runs inside the frame the run reached the line,
        // and that frame's flight step then rolled the plant on as well — two steps in one frame (measured: 2.1 → 4.2 → 2.2 m/s at the
        // take-off frame). The plant still rolls PLANT_DRIFT_M by the end of the plant, so everything after it is unchanged.
        // …and on that first frame the plant makes up the rest of the frame's step at its own speed (the run's last frame only covered
        // what was left to the line: measured 2.35 → 1.13 → 2.24 m/s with the drift simply delayed)
        if (plantClip0 < 0) { plantClip0 = clipTime; plantLead = Math.max(0, (PLANT_DRIFT_M * launchCarry / PLANT_SEC) * dt - Math.abs(frameStartZ - launchZ)); }
        // (the drift stops exactly where the carry starts, PLANT_SEC on the flight clock — run one frame past it, both moved the body
        // on that frame: measured 2.24 → 3.9 → 1.7 m/s at +0.1 s)
        const plantFrom = launchZ + carryDir * (plantLead + PLANT_DRIFT_M * launchCarry * Math.max(0, Math.min(clipTime, PLANT_SEC) - plantClip0) / PLANT_SEC);
        player.root.position.z = plantFrom + (rim.z + FLUSH_Z_AHEAD - plantFrom) * u;
        // DUNK MOTION phase 7: a STRAIGHT line from the plant to the rim (a jump cannot curve — the old pull toward rim.x bent the
        // flight's ground path); the stick's drift rides on top and fades by the flush, so the contact math is untouched
        player.root.position.x = launchX + (rim.x - launchX) * u + airDriftX * (1 - u);
        if (busLaunch) {   // off the bus: 2 m off the centre line and a metre up — the x is driven to the iron on the carry, the height fades by the extension
          player.root.position.x = busLaunch.x0 + (rim.x - busLaunch.x0) * Math.min(1, u * 1.15);
          player.root.position.y += busLaunch.y0 * Math.max(0, 1 - clipTime / EASTBAY_TIMING.extend);
        }
        // Pad acceptance #2: the stick is alive in the hang — a body lean and a small drift before contact;
        // the pull to rim.x above (1.6/s) still wins by the flush, so the contact math is untouched.
        airLean += (stickX - airLean) * Math.min(1, dt * 8);
        // the curve's bank carries off the floor and unwinds through the rise (DUNK MOTION phase 7)
        player.root.rotation.z = -airLean * AIR_LEAN_RAD + launchBank * Math.max(0, 1 - clipTime / 0.55);
        airDriftX += airLean * AIR_DRIFT * dt;
        // an angled run-up launches yawed off the iron: the body OPENS onto it through the rise (phase 7: slower there, so the
        // turn is something the hips and chest do in the air rather than a snap at the take-off), square by the hang
        if (reverseOnTheWayUp(dt)) faceAwayStep(dt);   // DUNK-FLAGSHIP Phase 7b: a REVERSE is turned on the way up, not at the iron
        else faceToward(rim, dt * (clipTime < EASTBAY_TIMING.rise + 0.35 ? FACE_RIM_RATE_RISE : FACE_RIM_RATE));

        wholeTick(ctx, dt);   // lane/motion-dunks: with the whole take on, the root goes the owner's way instead (nothing above it is kept)

        // THE PROP IS PHYSICAL. Crossing the obstacle with your feet below
        // its top is not a scoring penalty — the dunk DIES at the chair,
        // mid-flight, whatever the slam timing was going to be. The jump
        // peaks at 1.05 + charge*0.55, so the chair (1.35m) demands a real
        // charge; the old check (y + 1.0 at the flush, deep past the prop)
        // could never clip anything — measured: "CLIPPED THE PROP" had never
        // displayed, the prop was wallpaper.
        // DUNK-CONTROL-JUICE: the FEET against the MESH — the lowest foot bone under the sampled top of the car / barrier /
        // crate at the body's z. A tucked jump clears what a stiff one clips; the car is a long jump from its own takeoff line.
        if (obstacle && !obstacleClipped) {
          const fy = feetY(), px = player.root.position.x - rim.x, pz = player.root.position.z;
          const h = heightAt(obstacle.profile, px, pz);
          if (h > 0 && !obstacleOver) { obstacleOver = true; console.info(`[DUNK-PROP] over ${obstacle.spec.label}: feet ${fy.toFixed(2)} vs top ${h.toFixed(2)}`); }
          if (h > 0) obstacleMargin = Math.min(obstacleMargin, fy - h);
          if (clipsObstacle(obstacle.profile, fy, px, pz, obstacle.spec.clearance)) {
            obstacleClipped = true; setTrail('off');   // juice soft #5: a clipped air kills the trail
            // deep under the top = ran into its side: bounced back to the floor in front of it; a shin's worth = onto the top
            const deep = h - fy > 0.45 || obstacle.spec.topples;
            clipFloorY = deep ? 0 : h; clipBackZ = deep ? Math.max(pz, obstacle.nearZ + 0.4) : pz;
            console.info(`[DUNK-PROP] CLIPPED ${obstacle.spec.label}: feet ${fy.toFixed(2)} under ${h.toFixed(2)} at z ${pz.toFixed(2)} — ${deep ? 'bounced off it' : 'landed on it'}`);
            clipBlown(ctx);
          } else if (h === 0 && obstacleOver && !obstacleCleared && pz < obstacle.farZ && (!obstacle.dubble || dubblePassed)) {
            obstacleCleared = true; onObstacleCleared(ctx);
          }
        }
        if (obstacle?.dubble && !obstacleClipped) dubbleTick(ctx, dt);   // DUNK MOTION phase 10: over the helper, the grab

        // BROADCAST RIM-CAM CUT: one hard cut to a baseline angle as the
        // rise crests, exactly like the wide→under-basket cut on TV. One
        // snapTo, latched; the normal follow resumes on resolve.
        // DUNK-SOFTS-NAMED: a named air trick pulls the cut forward to its own first frame — the scorpion / hide & seek /
        // lost & found played their whole shape under the follow camera from behind and the cut arrived for the flush only
        // DUNK-CAR-CLIP (2026-09-14): OVER AN OBSTACLE THE CUT IS A SIDE-ON PROP CAM, AND IT COMES AT THE NEAR EDGE.
        //
        // The rim cut below lands at clip 0.69; a car is a 4.3 m jump and the body is still over its roof then (measured:
        // root z −7.92 against the car's −6.74 … −8.82). From the cut on, the car had 0 of 8 box corners on screen, and the
        // clear call fires past the far edge at clip ~1.0 — so "OVER THE CAR!" always played over a shot of the rim with no
        // car in it (the eye's HARD: the call with no car under the body). The rim cam also sat 0.5 m off the car's bumper.
        // A car jump reads from the SIDE: the roof, the daylight under the shoes, the rim beyond. One fixed shot (PROP_CAM),
        // cut as the body reaches the near edge, held through the flush (the aim tracks the dunker, pulled toward the rim).
        if (!rimCamCut && obstacle && !obstacleClipped && propCutDue(player.root.position.z, obstacle.nearZ)) {
          rimCamCut = true;
          const spot = propCamSpot(obstacle, rim), at = new Vector3(spot.x, spot.y, spot.z);
          console.info(`[DUNK-CAM] prop cut @${clipTime.toFixed(2)} (z ${player.root.position.z.toFixed(2)}, ${obstacle.spec.label} ${obstacle.nearZ.toFixed(2)} … ${obstacle.farZ.toFixed(2)}) from (${at.x.toFixed(1)}, ${at.y.toFixed(1)}, ${at.z.toFixed(1)})`);
          ctx.camDirector.setFixed(at, PROP_CAM.aimH, true);
          ctx.camDirector.update(player.root.position, ZERO_VEL as Vector3, rim);   // aim on the cut frame, not the next
        }
        if (!rimCamCut && !obstacle && (clipTime >= EASTBAY_TIMING.extend * 0.55 || airTrick)) {
          rimCamCut = true; console.info(`[DUNK-CAM] rim cut @${clipTime.toFixed(2)}`);
          // REVIEW F2 (2026-09-14): THE CUT HELD A POINT AND LET THE DUNKER LEAVE THE FRAME.
          //
          // `snapTo(baseline, playerPos)` reads its FIRST argument as the subject, so this framed a fixed
          // spot 2.6 m off the rim and treated the dunker as an angle hint — and then the camera was held
          // for the rest of the flight ("no per-frame follow"), while he travelled another 1.4 m and rose.
          // The review's own screenshot is the result: at the flush, the backboard is half out of the left
          // edge and the dunker is away to the right. The money shot of a dunk contest showed a man jumping
          // NEAR a hoop.
          //
          // A broadcast rim-cam holds its POSITION and pans. `setFixed` is exactly that: the camera sits
          // still and `update()` aims at the subject lerped toward the objective, so the dunker AND the rim
          // stay in shot for the whole flight. Placed low and to the baseline side, which is where the
          // under-basket camera actually lives.
          { const c = rimCutSpot(rim, camAspect(ctx)); ctx.camDirector.setFixed(new Vector3(c.at.x, c.at.y, c.at.z), c.aimH, true); }   // CAMERA TIP: knob off = rim + (2.9, 1.15, 1.9), 1.5
          if (whole.on || (spinBodyOn() && spin.active)) { const w = wholeCamSpot(rim, RIM_CUT_OFFSET, camAspect(ctx)); ctx.camDirector.setFixed(new Vector3(w.at.x, w.at.y, w.at.z), w.aimH, true); }   // lane/motion-dunks: his feet and the pass under the leg in the picture
        }

        // alley-oop: teammate releases the toss partway through the rise;
        // ball arcs from their hand to the player's, deterministic timing —
        // cannot desync, cannot stall.
        // DUNK-CONTROL-JUICE: the alley-oop is a real pass now — the teammate's toss arcs to the catch point in clip time and
        // the dunker's hand has to meet it (it used to LERP head-high and parent itself to the palm on a timer)
        if (prop === 'oopalien' && !lob.thrown && clipTime >= 0.02) throwAlienLob(ctx, Math.max(0.45, LOB_CATCH_CLIP_T - clipTime));
        if (isOop(prop) && teammate && !lob.thrown) {
          if (clipTime >= 0.02) teammate.animator.play(SPORT_CLIP.teammateToss, {});   // the passer winds up as the dunker leaves the floor
          if (prop === 'oopcorner' && clipTime >= 0.02) {   // DUNK PARKOUR: the billboard oop leaves at once — the bank needs the whole rise
            throwCornerLob(ctx, ball.getAbsolutePosition().clone(), Math.max(0.45, CORNER_CATCH_CLIP_T - clipTime));
          } else if (prop === 'oopglass' && clipTime >= 0.02) {
            // Phase 4: the dunker left before the passer's glass throw was due — off the glass if a throw to the hang beat still meets
            // the board from here, else a plain lob to it (said: NO TIME FOR THE GLASS); the standing solve this used ignored the clock
            const from = ball.getAbsolutePosition().clone(), tf = Math.max(LOB_REAIM_MIN_SEC, GLASS_CATCH_CLIP_T - clipTime);
            const g = glassLobVelocity(v3(from), v3(catchPointNow(GLASS_CATCH_CLIP_T)), glass.z, tf);
            if (g && onGlass(g.hit)) throwGlassLob(ctx, from, tf, false, Math.max(0.5, from.z - rim.z), GLASS_CATCH_CLIP_T);
            else { throwLob(ctx, from, 'ALLEY-OOP', tf, GLASS_CATCH_CLIP_T); flash(ctx, 'NO TIME FOR THE GLASS — ALLEY-OOP', 800); }
            SoundKit.play('whoosh', { pitch: 1.05, volume: 0.5 });
          } else if (prop === 'oopbounce' && clipTime >= 0.02) {
            // Phase 4: left before the passer's bounce: one bounce to the hang beat if it still fits, else a plain lob to it (said)
            const from = ball.getAbsolutePosition().clone(), tf = Math.max(LOB_REAIM_MIN_SEC, GLASS_CATCH_CLIP_T - clipTime), tB = LOB_CATCH_CLIP_T - clipTime;
            const min = bounceLobMinTime(v3(from), v3(catchPointNow()), 1);   // (throwBounceLob aims at the rise beat's catch)
            if (min != null && min <= tB) throwBounceLob(ctx, from, tB, false, Math.max(0.5, from.z - rim.z));
            else { throwLob(ctx, from, 'ALLEY-OOP', tf, GLASS_CATCH_CLIP_T); flash(ctx, 'NO TIME FOR THE BOUNCE — ALLEY-OOP', 800); }
            SoundKit.play('whoosh', { pitch: 1.05, volume: 0.5 });
          } else if (prop === 'alleyoop' && clipTime >= 0.02) {
            // DUNK-FLAGSHIP Phase 3: THE EARLY TAKE-OFF STILL GETS A LOB. A take-off before the run-throw was due (A early, RT let go
            // early) used to wait for 90 % of the rise and fire a 0.35 s bullet (measured 13–14 m/s at the hand, the top BELOW the
            // catch). The passer lets go on the take-off frame instead, aimed at the hang beat (OOP_LATE_CATCH_CLIP_T, the off-glass
            // lob's measured-reachable beat) — the whole rise to fly, so it drops into the hand from above
            const lateT = feel('dunk.oopLateCatchClipT', OOP_LATE_CATCH_CLIP_T);
            throwLob(ctx, ball.getAbsolutePosition().clone(), 'ALLEY-OOP', Math.max(LOB_REAIM_MIN_SEC, lateT - clipTime), lateT);
            SoundKit.play('whoosh', { pitch: 1.05, volume: 0.5 });
            console.info(`[LOB] the dunker left early — the passer lobs it on the take-off, catch beat ${lateT.toFixed(2)}`);
          } else if (clipTime >= EASTBAY_TIMING.rise * 0.9) {
            // the passer can throw everything the self-lob can, and the SAME solvers run it — a lob off the glass is a
            // lob off the glass whoever let go of it
            const from = ball.getAbsolutePosition().clone();
            const t = Math.max(0.35, LOB_CATCH_CLIP_T - clipTime);
            const out = Math.max(0.5, from.z - rim.z);
            if (prop === 'oopglass') throwGlassLob(ctx, from, t + GLASS_CATCH_CLIP_T, true, out);
            else if (prop === 'oopbounce') throwBounceLob(ctx, from, t + LOB_CATCH_CLIP_T, true, out);
            else throwLob(ctx, from, 'ALLEY-OOP', t);
          }
        }

        if (flushHintUp && slamSeen) dropFlushHint(ctx);   // DUNK-NO-PRESS-MISS: the first slam press (bufferSlam latched it) ends "Press to flush"
        const wasOpen = qteWindowOpen, wasCue = slamCueOn;
        flight.update(dt * (!whole.on && Number.isFinite(animScale) && animScale > 0 ? animScale : 1));   // the air budget burns in CLIP time — the hang slow-mo stretched the flight but not the budget, so a second trick was refused for air the player could see
        const window = slamWindowBase() * (1 - styleTaps * 0.25) * flight.slamWindowScale;
        const openAt = EASTBAY_TIMING.extend - window / 2, closeAt = EASTBAY_TIMING.extend + window / 2;
        qteWindowOpen = clipTime >= openAt && clipTime <= closeAt;
        if (meter3d) { meter3d.green(slamGreen()); meter3d.set(clipTime / meterSpan, _meterHead.copyFrom(player.root.position).addInPlaceFromFloats(0, 1.72, 0)); }
        // DUNK-BODY-MID: the SLAM READ and the accepted input are the same thing. The window is ~14 rendered frames wide;
        // the call used to appear on its opening frame, so the honest reaction — press when you see it — arrived after the
        // press that would have worked. The cue lifts a buffer's width early and every press from there is taken.
        // CLOTHING-SOFT-RESIDUAL R2: the buffer (and the SLAM! read with it) reaches back to the top of the arc — "SLAM at the top"
        // dunk-next phase 8: THE PUMP CUE — up while a pump would pay and still has room before the slam read; down before the read lifts
        { const want = turn === 'player' && !pumpUsed && pumpOpen(clipTime) && pumpMsAt(clipTime, slamReadAtNow()) >= PUMP_MIN_MS;
          if (want !== pumpCueUp) { pumpCueUp = want; ctx.setHud({ hint: want ? PUMP_CUE : flushHintUp ? FLUSH_HINT : '' }); } }   // DUNK-NO-PRESS-MISS: the take-off line comes back under a pump cue that goes down
        const holdSec = slamBufferSec(openAt, SLAM_APEX_T, SLAM_BUFFER_SEC);
        slamCueOn = !lob.live && clipTime >= openAt - holdSec && clipTime <= closeAt;
        // THE BEAT IS MACHINE-READABLE (CLOTHING-SOFT-RESIDUAL R2, 2026-09-21). `slamBeat` names where the flight is against
        // the SLAM window — 'cue' (the read is up, a press is held for the window), 'open' (inside it), 'beat' (its centre,
        // the NOW! call), '' (none) — and the play HUD mirrors it as `data-fel-slam` on its root. The QA eye's "ontime" runs
        // pressed SLAM a fixed 400 ms after letting go of RUN, which landed at clip 0.39–0.54 on the RISE: 574–770 ms before
        // the window, refused TOO EARLY every time, and then filed the frames as "through-rim". A harness that wants an
        // on-time press waits for this to read 'beat' and presses then (scripts/probes/_r2-ontime-probe.mts); nothing about
        // the window itself moved.
        if ((slamCueOn || (qteWindowOpen && lob.live)) && !(wasCue || wasOpen)) { flushHintUp = false; ctx.setHud({ hint: lob.live ? 'CATCH IT!' : 'SLAM — OR WAIT FOR THE BEAT', slamPulse: true, slamBeat: lob.live ? 'catch' : 'cue' }); }   // the slam cue takes the line from "Press to flush"
        // P2 (2026-09-16): THE BEAT ITSELF IS AUDIBLE. The read lifts at the top of the arc and every press from there
        // is taken, which is right — a 14-frame window is not a reaction test. But a player who only ever sees one
        // signal can never learn where the perfect beat is: they press on the read, take their 25-40 %, and have no way
        // to find the other 60. The window's own opening now has a tell of its own — a word and a tick — so the beat
        // can be learned by ear the way a rhythm game teaches one.
        // …BUT THE LOUD WORD HAS TO LAND ON THE BEAT, NOT BEFORE IT (owner, 2026-09-19).
        // "NOW!" fired on the window's OPENING frame while the card scores the press against the window's CENTRE, so a
        // player who does exactly what the prompt says is half a window early — every time. Measured with the lab
        // pressing the frame the word appeared: 107 ms, 108 ms, 110 ms, 122 ms EARLY across every run tonight, and
        // "0 slams on time" in every single report.
        // DUNK-NO-PRESS-MISS (c) (PM call, 2026-10-22): THE WORD AND THE TICK ARE GONE — the 'WINDOW OPEN' tell, the 'NOW!' call and
        // both their ticks. A call at the moment to press is a QTE, and the dunk is not one: the static "Press to flush" at take-off
        // replaces it, and the window opening has no on-screen cue. The window, its grading and the A press are unchanged; the
        // machine-readable slamBeat ('open', 'beat' — `data-fel-slam`, never drawn) still names where the flight is for a harness.
        if (qteWindowOpen && !wasOpen && !lob.live) ctx.setHud({ slamBeat: 'open' });
        if (!lob.live && !beatCalled && clipTime >= EASTBAY_TIMING.extend && clipTime <= closeAt) {
          beatCalled = true;
          ctx.setHud({ slamBeat: 'beat' });
        }
        if (!slamCueOn && !qteWindowOpen && (wasCue || wasOpen)) ctx.setHud({ slamPulse: false, slamBeat: '' });
        // a press the buffer was holding fires on the frame the window opens — its execution is scored from where the finger was
        // (resolveDunk moves the phase; the resolve block below picks the jam up on this same frame. The hold is measured from the
        // window's EDGE, not the frame that crossed it: a press at the top missed by one frame's overshoot, 316 ms against 310)
        // A PRESS TOO EARLY EVEN FOR THE BUFFER USED TO VANISH. The review measured three attempts out of
        // six that scored nothing and explained nothing, and this is the purest case: the finger moved, the
        // buffer could not hold it that long, and the game said nothing at all. It says so now. The press is
        // still let go — this is feedback, not a second chance.
        if (qteWindowOpen && !wasOpen && !lob.live) {
          const held = slamLatch.open(openAt, holdSec);
          if (held && 'slamAt' in held) slamNow(ctx, held.slamAt);
          else if (held) {
            // DUNK-LIVE-TIMING-FIX LP-01(d): the refused press goes on the strip where it was (cue / early), never as a 'miss' under a TOO EARLY
            // banner. The strip only: slamTiming stays null, so the miss's sound (missBeat) and the chip are as before. The press was at openAt − tooEarlySec.
            beatSlam = slamReadout(openAt - held.tooEarlySec, EASTBAY_TIMING.extend, 0, window / 2).zone; pushBeats(ctx);
            refuse(ctx, `TOO EARLY — ${Math.round(held.tooEarlySec * 1000)} ms BEFORE THE WINDOW`);
          }
        }
        if (clipTime >= closeAt) { meter3d?.end(lob.live ? 'brick' : 'late'); if (lob.live) lostLob(ctx); else resolveDunk(ctx); }   // the hand never met the toss — a miss, the ball bounces away
      }

      if (phase !== 'cinematic' && (whole.on || whole.w > 0)) wholeTick(ctx, dt);
      if (phase === 'resolve') {
        player.root.rotation.z *= Math.max(0, 1 - dt * 6);   // the air lean settles on the landing
        // DUNK-BIOMECH contact facing latch: the root keeps easing onto the rim bearing through the flush / the clank and a
        // turn the flight ended early (the prop, a lost lob) unwinds to rim-facing before the feet come down
        if (!replaying && !whole.on) { if (finishVariant === 'reverse') faceAwayStep(dt); else faceToward(rim, dt * FACE_RIM_RATE); }   // DUNK-FLAGSHIP Phase 7: the reverse turns its back to the iron
        sinceRelease += dt;
        if (finishRelease >= 0) {   // DUNK-POSTURE-LEGS: the ball rides the windmill's sweep and leaves at the top of it
          finishT += dt;
          // DUNK-HANDS-RIM: the top of the sweep starts the JAM — the ball stays in the palm and the reach carries it the rest of the
          // way to the iron (it used to let go here, 0.45 m short, and float in)
          if (finishT * finishRate >= finishRelease) { finishRelease = -1; jamSec = 0; jamContact = false; jamPrevLive = false; console.info(`[HANDS] windmill top at ${finishT.toFixed(2)} s (${ball.getAbsolutePosition().y.toFixed(2)} m) — the jam carries it in`); }
        }
        // a clipped dunk drops the dunker where the prop caught him, and the
        // prop goes over — the failure has to READ as contact, not a teleport
        if (obstacleClipped) {
          // the dunker drops where the prop caught him: back onto the floor in front of a side he ran into, onto the top he
          // caught with his feet, the floor past a toppled barrier / crate
          player.root.position.y = Math.max(clipFloorY, player.root.position.y - 6 * dt);
          player.root.position.z += (clipBackZ - player.root.position.z) * Math.min(1, dt * 6);
        }
        if (qteHit) {
          if (aHeld) hangSec += dt;               // rim hang builds while SLAM stays held
          // DUNK-HANDS-RIM: the JAM — the ball in the palm, the body following through into the iron, the contact on the frame the
          // ball meets the ring (or the short timeout); the release is FROM the hand at the iron, never a float
          if (jamSec >= 0 && !jamContact && !obstacleClipped) {
            jamSec += dt;
            if (!replaying && !whole.on) {
              // DUNK-CAR-CLIP R2: a ball still further out than an on-time carry (a late press's finish) carries the body that much further in
              ball.computeWorldMatrix(true);
              const jamExtra = finishVariant === 'reverse' ? 0 : jamFollowExtra(Math.hypot(ball.getAbsolutePosition().x - rim.x, ball.getAbsolutePosition().z - rim.z));   // DUNK-FLAGSHIP Phase 7: never on the REVERSE — its ball is BEHIND the head, so a ball far from the iron is not a body short of it (measured: the carry-in parked the hips under the ring, the ball 0.8 m off the iron)
              // DUNK-FLAGSHIP P11 (knob `dunk.finishOverRing`, off = the shipped lines, on the else branches): this frame's leg of the
              // over-the-ring path (null on the jam's first frame), then a follow-through that stops short of the shipped one
              const rootWasZ = player.root.position.z;   // lane/motion-dunks
              const overRing = finishOverRing();
              if (overRing) overLeg = overRingLeg(jamSec <= dt ? null : overLeg, ball.getAbsolutePosition(), rim, RIM_RADIUS, ballSim.radius, overRingJamSec());
              if (overRing && jamSec <= dt) overRootX0 = player.root.position.x;   // where the jam found the body (the sideways slide's anchor)
              if (overRing) { if (overRingFollows(overLeg)) player.root.position.z += (rim.z + FLUSH_Z_AHEAD - JAM_FOLLOW_M + OVER_RING.followBackM - jamExtra - player.root.position.z) * Math.min(1, dt / JAM_FOLLOW_TAU); player.root.position.x += overRingSideStep(overLeg, ball.getAbsolutePosition().x, rim.x, player.root.position.x, overRootX0, dt, JAM_FOLLOW_TAU); player.root.position.z += overRingDeepStep(overLeg, ball.getAbsolutePosition().z, rim.z, player.root.position.z, rim.z + FLUSH_Z_AHEAD - JAM_FOLLOW_M + OVER_RING.followBackM - jamExtra, dt, JAM_FOLLOW_TAU); }
              else player.root.position.z += (rim.z + FLUSH_Z_AHEAD - JAM_FOLLOW_M - jamExtra - player.root.position.z) * Math.min(1, dt / JAM_FOLLOW_TAU);
              if (overRing && finishVariant !== 'reverse' && feel('dunk.armRoomOn', ARM_ROOM_ON) >= 0.5) {   // lane/motion-dunks: never so deep that the arm has no room to bring the ball over
                const arm = arms[inOffHand() ? 'Left' : hs('Right')]; if (arm) { arm.shoulder.computeWorldMatrix(true); player.root.position.z = armRoomZ(rootWasZ, player.root.position.z, arm.shoulder.getAbsolutePosition().z, rim.z); }
              }
              // the pull-up on the iron (never down); the LEFT-hand carry (the eastbay after its pass) pulls up further — the pass leaves
              // that palm facing down with the ball riding UNDER the wrist, 0.15 m lower than the right hand's palm-out carry
              const jamY = JAM_Y + (inOffHand() ? JAM_Y_LEFT_EXTRA : 0) + (finishVariant === 'reverse' ? REVERSE_JAM_LIFT : 0);   // DUNK-FLAGSHIP Phase 7: the turned body's reach over the head tops out lower
              // DUNK-CAR-CLIP R2: …and a body still ABOVE the jam height comes DOWN onto the iron. An early press the buffer fired at
              // the window's open edge (clip 1.11) resolves at the top of the arc — root 1.44 against 1.15 on time — and "never down"
              // held the ball 0.33 m over the ring until the 0.28 s timeout let it go 0.35 m off the iron and the flush floated it in
              // (the QA eye's "early windmill ≠ rim"). A slam comes down on the rim; the drop eases slower than the pull-up so it
              // reads as the body dropping onto the iron, not a snap.
              // DUNK-FLAGSHIP P11 (knob, off = the shipped line below): over the ring the body does not come DOWN onto the iron until the ball
              // is over the hole — it holds its height through the lift and the way in (it is still pulled UP to the jam height from under it)
              if (overRing && player.root.position.y > jamY && overRingHoldsBody(overLeg, ball.getAbsolutePosition().y - rim.y, ballSim.radius)) { /* held */ }
              else if (overRing && overLeg === 'down') player.root.position.y = Math.max(jamRootStep(player.root.position.y, jamY, dt, JAM_LIFT_TAU, JAM_DROP_TAU), player.root.position.y - OVER_RING.downDropMps * dt);
              else player.root.position.y = jamRootStep(player.root.position.y, jamY, dt, JAM_LIFT_TAU, JAM_DROP_TAU);
            }
            ball.computeWorldMatrix(true);
            const bp = ball.getAbsolutePosition();
            // motion-bar: a slam the window has judged good is never lost to the shape of a captured clip (a 360 and a reverse held the ball
            // 0.1-0.2 m from the ring until the 0.6 s limit called them short): that near for that long, the hand puts it in from there
            if (whole.on ? whole.life >= whole.body!.take.ring : captureMovesLevel() >= 2 && heldAtTheIron(bp, rim, jamSec)) bp.set(rim.x, rim.y + ballSim.radius * 0.5, rim.z);
            // lane/motion-dunks (knob dunk.sweptContactOn): a ball that went down past the iron between two frames was at it, however long the frame: the same question, on the way
            if (jamPrevLive && !whole.on && !(finishVariant === 'reverse' && reverseLeft() > Math.PI - REVERSE_CONTACT_FROM) && feel('dunk.sweptContactOn', SWEPT_CONTACT_ON) >= 0.5) { const at = metOnTheWay(jamPrevBall, { ball: bp, rim, rimRadius: RIM_RADIUS, ballRadius: ballSim.radius, sincePress: jamSec, centred: true }); if (at) bp.set(at.x, at.y, at.z); }
            // CONTACT-RIM-SOUND: the contact is GEOMETRIC — the 0.28 s timeout no longer lets the ball go wherever it is; a jam that
            // has not met the iron by JAM_SHORT_SEC is SHORT OF THE IRON (a miss, no contact, no punch)
            // DUNK-FLAGSHIP Phase 7: the reverse meets the iron once its back is to it (the turn is ~0.2 s; the short timeout is 0.6)
            const ironStep = finishVariant === 'reverse' && reverseLeft() > Math.PI - REVERSE_CONTACT_FROM ? null : jamIronStep({ ball: bp, rim, rimRadius: RIM_RADIUS, ballRadius: ballSim.radius, sincePress: jamSec, centred: true });
            // DUNK-FLAGSHIP P11: with the knob on, a ball at the iron but still OUTSIDE the ring is not let go yet — the hand is carrying it
            // over (core/DunkOverRing: up to OVER_RING.giveUpSec, then it is let go there as shipped). Off: never held.
            const overHolds = ironStep?.kind === 'contact' && finishOverRing() && overRingDefers(bp, rim, RIM_RADIUS, ballSim.radius, jamSec);
            if (overHolds) { jamPrevBall.copyFrom(bp); jamPrevLive = true; }
            else if (ironStep?.kind === 'contact') {
              // DUNK-BALL-ARMS-RIM: let go where the ball TOUCHED the iron on this frame's travel, not where the frame left it (in the metal)
              // …and out of the metal when it was already in it a frame ago (a low catch under the front rim: no clear frame to rewind to)
              const touch = clearOfIron(jamPrevLive ? sweptTouch(jamPrevBall, bp, rim, RIM_RADIUS, ballSim.radius) : bp, rim, RIM_RADIUS, ballSim.radius);
              releaseBall(ball); ball.position.set(touch.x, touch.y, touch.z);
              jamContact = true; flushRealSec = performance.now() / 1000; releasePos.copyFrom(ball.position); sinceRelease = 0; flush = startFlush(ball.position, rim, RIM_RADIUS, ballSim.radius, NET_THROW_MIN + (NET_THROW_MAX - NET_THROW_MIN) * Math.max(0, Math.min(1, qteAccuracy)));   // NET EXIT: a clean slam spits it out
              console.info(`[HANDS] iron contact ${(jamSec * 1000).toFixed(0)} ms into the jam: ball ${Vector3.Distance(bp, rim).toFixed(2)} m from the rim centre (${bp.y.toFixed(2)} m) · iron ${ringDistance(bp, rim, RIM_RADIUS).toFixed(3)} m (last frame ${jamPrevLive ? ringDistance(jamPrevBall, rim, RIM_RADIUS).toFixed(3) : '—'}) → let go at ${ringDistance(touch, rim, RIM_RADIUS).toFixed(3)} · flat ${Math.hypot(touch.x - rim.x, touch.z - rim.z).toFixed(3)} m of the ring's ${RIM_RADIUS}`);
              // CONTACT-RIM-SOUND: the CONTACT is this frame — the hand with the ball at the iron by geometry — and only this frame. (A jam
              // that timed out used to let go short of it, 9 cm of daylight on a late slam, and punch later from the flush step.)
              setWin('contact'); contactPunch(ctx); dunkHooks.contact(aerialClip, ironStep.quality, tierFromAccuracy(qteAccuracy, aHeld), hookWho());
              // THE HANG'S CAP COUNTS FROM THE CONTACT, not the press (2026-09-18): the jam takes ~1.0 s from the slam to the iron, so a
              // slam held from the beat arrived at the ring with hangSec already at the 1 s cap and the hang never engaged (measured:
              // 'slam up 0.95 s after the press' on an ON TIME slam). Held on the contact = a hang; the tick caps it from here.
              console.info(`[HANDS] contact: slam ${aHeld ? 'held' : 'up'} ${hangSec.toFixed(2)} s after the press`);
              if (hangPrompt) { hangPrompt = false; ctx.setHud({ hint: '' }); }   // IMPROVE (2026-10-06): the prompt's job ends on the iron
              if (aHeld || skyTapped) { if (whole.on) wholeStop(); hangOn = true; hangHeldSec = 0; hoopJuice?.hold(true); console.info(`[HANDS] rim hang${skyTapped && !aHeld ? ' (the drop hangs)' : ''}`); }   // THE SKY TIER: the drop-in flip hangs on its own   // SLAM still held on the contact = a hang (a tap that overlaps it is a 20 ms pull, released with the tap)
            } else if (ironStep?.kind === 'short') {
              // CONTACT-RIM-SOUND: SHORT OF THE IRON — the jam never reached the rim. The ball drops off the hand, the body falls, and the
              // attempt resolves as a miss on the clank path below; no contact, no punch, no flush
              const away = new Vector3(bp.x - rim.x, 0, bp.z - rim.z); if (away.lengthSquared() > 1e-6) away.normalize(); else away.set(0, 0, 1);
              const shortAt = jamSec;
              releaseBall(ball); ball.position.copyFrom(bp); releasePos.copyFrom(bp); ballSim.launch(bp.clone(), new Vector3(away.x * 1.2, 0.4, away.z * 1.2)); looseBall = true;
              shortOfIron = true; qteHit = false; jamSec = -1; sinceRelease = 0; dropToFloor = true; dropVy = 0; setTrail('off'); armSettle();
              console.info(`[HANDS] short of the iron ${shortAt.toFixed(2)} s after the press: iron ${ringDistance(bp, rim, RIM_RADIUS).toFixed(3)} m — a miss, no contact`);
              dunkHooks.miss('short', hookWho());
              flash(ctx, 'SHORT OF THE IRON', 900);
            } else { jamPrevBall.copyFrom(bp); jamPrevLive = true; }
          }
          if (jamContact) {
            if (flush && flush.phase !== 'free') {
              const st = stepFlush(flush, rim, RIM_RADIUS, ballSim.radius, dt);
              ball.position.set(st.pos.x, st.pos.y, st.pos.z);
              if (st.phase === 'free') { const aside = whole.slam ? (player.root.position.x > rim.x ? -1 : 1) * WHOLE_BALL_ASIDE_MPS : 0; ballSim.launch(ball.position.clone(), new Vector3(st.vel.x + aside, st.vel.y, st.vel.z + Math.abs(aside) * 0.5)); looseBall = true; netRealSec = performance.now() / 1000; console.info(`[HANDS] through the net ${(sinceRelease * 1000).toFixed(0)} ms after the contact`); }
            }
            const through = sinceRelease > FLUSH_BEAT_SEC;
            if (hangOn) {
              hangHeldSec += dt;
              // THE RIM SWING: the stick drives a pendulum under the rim; the body rolls with it and the hips swing out
              if (!hangBase) { hangBase = player.root.position.clone(); swingAng = 0; swingVel = 0; swingPeak = 0; }
              swingVel += (stickX * 18 - swingAng * 9 - swingVel * 2.5) * dt;   // the stick wins: a push reaches the swing's clamp inside ~0.2 s
              swingAng = Math.max(-0.6, Math.min(0.6, swingAng + swingVel * dt));
              swingPeak = Math.max(swingPeak, Math.abs(swingAng));
              player.root.rotation.z = -swingAng * 0.8;
              player.root.position.x = hangBase.x + Math.sin(swingAng) * 0.55; player.root.position.y = hangBase.y - (1 - Math.cos(swingAng)) * 0.55;
              if (whole.slam) wholeHang(dt);
              if (!hangHold(aHeld || (skyTapped && hangHeldSec < HANG_MAX_SEC), hangHeldSec, HANG_MAX_SEC + (skyTapped ? 0.8 : 0))) {   // a high-tier drop hangs longer
                hangOn = false; hoopJuice?.hold(false); console.info(`[HANDS] hang release after ${hangHeldSec.toFixed(2)} s`);
                console.info(`[DUNK-PARKOUR] rim swing peak ${swingPeak.toFixed(2)} rad`);
                if (swingPeak > 0.25) { styleTaps = Math.min(2, styleTaps + 1); hype = Math.min(100, hype + 8); flash(ctx, `RIM SWING${swingPeak > 0.5 ? ' · BIG' : ''}`, 700); SoundKit.play('crowdCheer', { volume: 0.4 }); }
                hangBase = null; if (whole.slam) wholeFall();
              }
            }
            else {
              // DUNK MOTION phase 11: nobody floats at the iron — the hand leaves it and the body is falling on that frame (it held the
              // jam's height for the whole flush beat, ~0.5 s); the ball's own flush through the net runs on without it
              if (!whole.on && !dropToFloor && !finishing && liveLandAt < 0 && player.root.position.y > 0.02) { dropToFloor = true; dropVy = 0; console.info(`[HANDS] off the iron — the drop from ${player.root.position.y.toFixed(2)} m`); }
              if (through) liveLandThenJudge(ctx);   // off the iron, down, feet on the floor — THEN the replay
            }
          }
        } else {
          if (sinceRelease > 1.2) void finishAttempt(ctx, false);   // the clanked ball is a loose ball (stepped below)
        }
      }

      if (phase !== 'cinematic' && !replaying) { if (spin.active) { const y = spin.settle(dt); if (!spin.active) console.info(`[DUNK-CUE] spin settled ${y.toFixed(2)} rad`); } if (phase !== 'resolve') player.root.rotation.z *= Math.max(0, 1 - dt * 6); }
      obstacle?.tick(dt);
      if (lob.live && phase === 'resolve') stepLob(ctx, dt);   // a lost lob keeps bouncing through the miss beat
      // DUNK-BALL-ARMS-RIM: a loose ball (out of the net, off the rim) keeps its physics in every phase until a hand takes it; the
      // replay owns it while it plays (the sim holds its state and picks up where the replay's last frame left the ball)
      if (looseBall && !ball.parent && !lob.live && !replaying) ballSim.step(dt, 0, FLOOR_E, FLOOR_FRICTION);
      if (whole.slam && qteHit && looseBall && ballSim.bounced) ballSim.vel.y = Math.min(ballSim.vel.y, slamBounceMps(ballSim.radius));   // lane/motion-dunks: off the floor to the waist, not back up through the net
      // ── A+ P8 athlete hands: the replay's clips, the fall to feet-down, the reach weight ──────────────────────────
      if (replaying && !cutting) {
        // H5: the replay re-flies the recorded root at 0.5× for up to 8 s — the clips re-fly with it: the run on the floor, the
        // launch clip from the replayed takeoff (at the live flight's own clip rate: the hang slow-mo stretched it), the finish
        // where the live flight resolved. Before: idle_stand flew the whole replay.
        const y = player.root.position.y;
        if (!replayAir && y > 0.05 && replayPrevY <= 0.05) {
          replayAir = true; replayAirSec = 0; replayAerial = false; replayClipNow = PLANT_SEC;
          const liveSec = Math.max(0.2, (resolveRealMs - launchRealMs) / 1000);
          // DUNK-POSTURE-LEGS: the recorded root leaves the floor PLANT_SEC into the live clip — the replay's clip starts there
          const liveAir = Math.max(0.2, liveSec - PLANT_SEC);
          replayAerialAt = liveAir / 0.5;
          // DUNK-SOFTS-NAMED: the replayed launch clip runs out before the finish is due → it flows into the held hang, as the live
          // flight does (measured: 15 clip-less frames on the replay of every make — a frozen pose mid-replay)
          const replayRate = Math.max(0.2, 0.5 * Math.max(0.2, clipTimeAtResolve - PLANT_SEC) / liveAir);
          replayRateNow = replayRate; replayTrickIdx = 0; replaySpinYaw = 0;
          const rg = playClip(launchClip(), { speedRatio: replayRate, fadeSec: 0.25, onEnd: () => { if (replaying && replayAir && !replayAerial) { playClip(carryClip(), { speedRatio: replayRate, fadeSec: CARRY_FLOW_FADE_SEC, onEnd: () => {} }); console.info('[HANDS] replay launch → carry'); } } });
          rg?.goToFrame(PLANT_SEC * 30);   // the clip's plant already happened on the floor
          console.info('[HANDS] replay air');
        } else if (!replayAir) playClip(runLoop(), { loop: true });
        if (replayAir) {
          replayAirSec += dt;
          // DUNK-BIOMECH: the replay re-fires the live tricks and the live turn on the replayed flight's clock (the replay used to
          // re-fly only launch → hang → finish, so a 360 replayed as a plain jump) — same facing as live, Euler yaw from the recorder
          const replayClipT = replayAirSec * replayRateNow + PLANT_SEC; replayClipNow = replayClipT;
          while (replayTrickIdx < liveTricks.length && !replayAerial && replayClipT >= liveTricks[replayTrickIdx].t0) { const lt = liveTricks[replayTrickIdx++]; playAir(lt.clip, replayRateNow * lt.speed); console.info(`[HANDS] replay trick ${lt.clip}`); }
          replaySpinYaw = replayAerial ? 0 : DunkSpin.yawAt(liveSpin, replayClipT);
          if (!replayAerial && replayAirSec >= replayAerialAt) { replayAerial = true; replaySpinYaw = 0; playAir(aerialClip, 0.5); console.info('[HANDS] replay aerial'); }
        }
        replayPrevY = y;
      }
      // H5: the fall — a miss from the release height, a make once the replay hands the root back (the chair's own drop stays)
      if (whole.on && dropToFloor) { if (whole.life >= whole.body!.take.down) { dropToFloor = false; dropVy = 0; } } else if (dropToFloor && !replaying && !obstacleClipped) {
        // DUNK MOTION phase 11: the drop FALLS (from rest at the iron, gravity) — a constant 2.6 m/s floated a 1.2 m drop down over 0.46 s
        dropVy = Math.min(FALL_SPEED_MAX, dropVy + GRAVITY * dt);
        player.root.position.y = Math.max(0, player.root.position.y - dropVy * dt);
        // DUNK-FLAGSHIP Phase 2: the absorb fades in over the fall's last LAND_LEAD_SEC (core/DunkFlagship) — fully in at touchdown
        if (airHeld && player.root.position.y > 0) { const tf = dropVy >= FALL_SPEED_MAX - 1e-6 ? player.root.position.y / dropVy : timeToFloor(player.root.position.y, dropVy, GRAVITY); if (tf <= feel('dunk.landLeadSec', LAND_LEAD_SEC)) landNow(Math.max(0.04, tf)); }   // (at the fall's speed cap it no longer accelerates: height / speed)
        if (player.root.position.y <= 0) { dropToFloor = false; dropVy = 0; }
      }
      if (liveLandAt >= 0 && landDriftVz !== 0 && !replaying) {
        player.root.position.z += landDriftVz * dt;
        landDriftVz *= Math.max(0, 1 - dt * 3.5);
        if (Math.abs(landDriftVz) < 0.01) landDriftVz = 0;
      }
      // H5: feet-down — the land clip plays when the body is back on the floor, never on the hit frame and never in the air
      const floorY = obstacleClipped ? clipFloorY : 0;
      if (airHeld && !replaying && phase !== 'cinematic' && player.root.position.y <= floorY + 0.05) landNow();
      // H1: the reach weight — up from the hang rise (in clip time), held through a make's flush to CONTACT, down otherwise
      // DUNK-SOFTS-NAMED: the reach starts at the CARRY-UP (the extension toward the iron), not the rise — through the rise and
      // the mocap's wind-up the hand swings past the shoulder and a reach toward the rim whipped it (0.8 m/frame measured;
      // the clip alone moves 0.22 m/frame), so the catch and the wind-up ride the clip's own hand now
      // DUNK MOTION phase 4: the reach waits for the called trick's SHAPE to finish — at 60 % from the carry-up it pulled the ball
      // arm to the rim through the tomahawk's cock-back and the windmill's top, the moments that make those dunks what they are
      const reachFrom = airTrick ? Math.max(HAND_IK_FROM, airTrick.t0 + (TRICK_READY_AT[airTrick.trick.id] ?? player.animator.durationOf(airTrick.trick.clip) ?? 0.8) / airTrick.rate - 0.08) : HAND_IK_FROM;
      const reachWant = (phase === 'cinematic' && clipTime >= reachFrom && !obstacleClipped)
        || (phase === 'resolve' && qteHit && (!contactLatch || hangOn) && !obstacleClipped && finishRelease < 0)   // DUNK-HANDS-RIM: on through the jam to the iron, held through a hang
        || (replaying && replayAir && (replayAerial || replayClipNow >= HAND_IK_FROM));   // DUNK-BALL-ARMS-RIM: the replay reaches on the live flight's clip beat — on from the replay's first airborne frame, the reach whipped the arms 0.31–0.36 m a frame toward a rim 2 m away
      const ikScale = ctx.scene.animationTimeScale ?? 1;
      const ikStep = dt * (phase === 'cinematic' && Number.isFinite(ikScale) && ikScale > 0 ? ikScale : 1) / HAND_IK_LAG_SEC;
      const prevIk = handIkT;
      handIkT = reachWant ? Math.min(1, handIkT + ikStep) : Math.max(0, handIkT - ikStep);
      if (prevIk === 0 && handIkT > 0) { console.info('[HANDS] reach on'); lagLive = false; } else if (prevIk > 0 && handIkT === 0) { console.info('[HANDS] reach off'); lagLive = false; }

      // THE SKY TIER sways, and rocks when it is tapped
      if (skyRoot) { skyBob += dt; skyKick = Math.max(0, skyKick - dt * 1.4); skyRoot.position.y = SKY.underY + Math.sin(skyBob * 0.9) * 0.08 + skyKick * 0.25; skyRoot.rotation.z = Math.sin(skyBob * 0.6) * 0.03 + Math.sin(skyKick * Math.PI) * 0.12; skyRoot.rotation.y = Math.sin(skyBob * 0.35) * 0.05; }
      // the building breathes with the contest every frame
      crowd.update(dt, Math.min(1, hype / 100), chain, momentum.tier === 'on_fire');
      SoundKit.setAmbientLevel(performance.now() < soundGapUntil ? 0.03 : crowd.level);   // (phase 12: the sound gap before the impact)

      if (phase === 'judging') {
        for (const beat of reveal.update(dt * (revealHold ? REVEAL_HOLD_SPEED : 1))) {   // IMPROVE (2026-10-06): A held hurries the judges
          if (beat.kind === 'confer') {
            judgesTable?.clear();   // vis-hoops-dunk: the last dunk's cards come down
            ctx.setHud({ hint: 'THE JUDGES CONFER…' });
            mic?.say({ moment: 'dunk.judges', priority: 2 });
            SoundKit.play('uiTick', { pitch: 0.7, volume: 0.3 });
          } else if (beat.kind === 'card' && beat.judge) {
            revealed = [...revealed, beat.judge];
            ctx.setHud({ judgeReveal: revealed });
            judgesTable?.flip(Math.max(0, REVEAL_ORDER.indexOf(beat.judge.name)), beat.judge.name, beat.judge.score);   // vis-hoops-dunk: the same card, on the table
            SoundKit.play('uiTick', { pitch: 1 + beat.judge.score * 0.06, volume: 0.5 });
            ctx.feel?.impact?.(0.12);
          } else if (beat.kind === 'drum') {
            ctx.setHud({ hint: "PRIME'S CARD…" });
            SoundKit.play('uiTick', { pitch: 0.9, volume: 0.4 });
            SoundKit.play('uiTick', { pitch: 0.95, volume: 0.35 });
          } else if (beat.kind === 'total') {
            if (dunkOff > 0) ctx.setHud({ dunkOff: dunkOffChip() });   // dunk-next: the dunk-off's card lands with the panel's number
            ctx.setHud({
              slamTiming: slamTiming?.label ?? '',
              breakdown: `DIFF ${lastDifficulty.toFixed(1)} · EXEC ${lastExecution.toFixed(1)} · STYLE ${lastStyleScore.toFixed(1)}`,
              judgeWhy: lastJudgeWhy,
            });
            // THE 50. Raising the ceiling to 50 only means something if the game
            // KNOWS what a 50 is — it is the most recognisable call in the whole
            // event, and a perfect card sweep that scrolled by as an ordinary
            // eruption would waste the entire point of this change.
            const perfect = beat.total === PERFECT_TOTAL;
            // DUNK PARKOUR: a perfect on a hard dunk is an OVERDRIVE — the board goes, the building shakes
            const overdrive = perfect || overdriveDunk(qteAccuracy, lastScores.length ? lastScores.reduce((a, j) => a + j.score, 0) / lastScores.length * 0.8 : 0);
            if (overdrive) { for (let i = 0; i < 3; i++) EffectsKit.burst(ctx.scene, new Vector3(rim.x, rim.y + 0.5 + i * 0.3, rim.z - 0.6), 'glitch', 2); ctx.juice.shake(0.22, 300); ctx.juice.flash('#ffffff', 110); console.info('[DUNK-PARKOUR] OVERDRIVE — the board shatters'); }
            ctx.setHud({ hint: '', judgeReveal: revealed, banner: perfect ? 'FIFTY! · OVERDRIVE' : overdrive ? 'OVERDRIVE DUNK' : '' });
            // THE MIC reads the number (a fifty gets its own call, the sidekick and the whole building)
            if (perfect) mic?.say({ moment: 'dunk.fifty', priority: 3, side: 0.6, crowd: { moment: 'crowd.erupt', n: 3 } });
            else mic?.say({ moment: 'stinger', stinger: [`num:${beat.total}`], priority: 3, crowd: beat.band === 'eruption' ? { moment: 'crowd.erupt', n: 2 } : undefined });
            ctx.camDirector.pulse(perfect ? 1.4 : beat.band === 'eruption' ? 1 : beat.band === 'hush' ? 0.15 : 0.4, 0.6);
            if (perfect) {
              // A 50 has to SOUND like a 50. An eruption already plays a cheer
              // at full volume, so pitch alone would not separate the rarest
              // call in the event from a merely great dunk. Layer it: the cheer
              // stacks, the building keeps going, and the whistle cuts through.
              SoundKit.play('crowdCheer', { volume: 1 });
              SoundKit.play('crowdCheer', { volume: 0.9, pitch: 1.15 });
              SoundKit.play('score', { pitch: 1.5 });
              SoundKit.play('whistle', { volume: 0.5 });
              setTimeout(() => SoundKit.play('crowdCheer', { volume: 0.85, pitch: 0.95 }), 420);
              crowd.level = 1;
              SoundKit.setAmbientLevel(1);
              ctx.feel?.impact?.(0.8);
              for (const dy of [1.6, 2.2, 2.8]) {
                EffectsKit.burst(ctx.scene, player.root.position.add(new Vector3(0, dy, 0)), 'confetti');
              }
              setTimeout(() => ctx.setHud({ banner: '' }), 2000);
            } else if (beat.band === 'eruption') {
              SoundKit.play('crowdCheer', { volume: 1 });
              SoundKit.play('score', { pitch: 1.3 });
              ctx.feel?.impact?.(0.5);
              EffectsKit.burst(ctx.scene, player.root.position.add(new Vector3(0, 2, 0)), 'confetti');
            } else if (beat.band === 'hush') {
              SoundKit.play('crowdGroan', { volume: 0.6 * crowd.level + 0.2 });
            } else {
              SoundKit.play('crowdCheer', { volume: 0.4 * crowd.level + 0.2 });
            }
          }
        }
        // IMPROVE (2026-10-06): the advance follows the REVEAL'S OWN END (plus its beat), on the mode's clock — it was a wall-clock
        // timeout of the reveal's full length, which a hurried reveal could not shorten and a paused game could not stop
        if (revealTail >= 0 && !reveal.active) { revealTail -= dt; if (revealTail < 0) { revealHold = false; void advanceAfterJudging(ctx); } }
      }

      if (phase === 'rivalTurn') {
        // REVIEW (2026-09-14): "the rival dunks offscreen" — he was framed by the gameplay follow camera
        // while the player got a broadcast cut, so his run was a number appearing rather than something you
        // watched him do. He gets the same under-basket cut now: you have to SEE what you are chasing, or
        // the deficit on the HUD is just arithmetic.
        if (!rivalCamCut) {
          rivalCamCut = true;
          ctx.camDirector.setFixed(new Vector3(rim.x + 2.9, 1.15, rim.z + 1.9), 1.5, true);
        }
        ctx.camDirector.update((rival ?? player).root.position, ZERO_VEL as Vector3, rim);
      } else if (phase === 'cinematic' && rimCamCut) {
        // The position is fixed; the AIM tracks. This is the half that was missing — the camera used to
        // hold both and the subject walked out of frame. See the cut above.
        ctx.camDirector.update(player.root.position, ZERO_VEL as Vector3, rim);
      } else if (phase === 'judging') {
        if (celebFace && !replaying) faceToward(celebFace, dt * 7);   // DUNK MOTION phase 12: he turns to the crowd to celebrate
        // THE VERDICT. The camera used to be left entirely undriven here, so it
        // froze on whatever angle the replay cam happened to end on — for the
        // full 5.1s of the reveal, which is the mode's dramatic peak. A NULL
        // objective gives a clean hero framing with nothing else pulling on it:
        // the dunker, waiting on his card, which is the shot the broadcast cuts
        // to. Anything else in frame (the ball is the obvious candidate, and it
        // is wherever it bounced) drags the composition somewhere arbitrary.
        // REVIEW (2026-09-14): filmed during the confer, this CROPPED him — the hero cut off at the bottom
        // of frame with the rim half out at the left. A null objective gives the follow preset's own
        // distance and height, and that preset is tuned for gameplay, not for a man standing still waiting
        // on a card. Same class of mistake as the rim cut: the right framing for one phase is the wrong one
        // for another. A fixed three-quarter portrait, placed off his shooting shoulder.
        if (!verdictCamSet) {
          verdictCamSet = true;
          const away = player.root.position.subtract(rim); away.y = 0;
          if (away.lengthSquared() < 0.01) away.set(0, 0, 1); else away.normalize();
          const side = new Vector3(-away.z, 0, away.x);
          ctx.camDirector.setFixed(
            player.root.position.add(away.scale(3.1)).add(side.scale(1.7)).add(new Vector3(0, 1.75, 0)),
            1.25, true,
          );
        }
        ctx.camDirector.update(player.root.position, ZERO_VEL as Vector3, null);
      } else if (phase === 'resolve') {
        // THE LANDING IS NOT THE FLIGHT (2026-09-15). The rim cut is a FIXED camera under the basket aimed at the iron,
        // and 'resolve' fell through to the generic branch below — which only re-AIMS a fixed camera, so the verdict
        // beat was filmed from the rim with the dunker on the floor cropped at the bottom edge. Every capture's mid
        // frame since rc10 is that shot, and the Visuals review has charged it as "hero cropped at the frame edge".
        // The judging beat already learned this; the beat before it needs the same release.
        const wholeShot = rimCamCut && whole.slam && (hangOn || (whole.on && whole.life < whole.body!.take.down));   // lane/motion-dunks: a whole take is one shot from the cut to the floor
        if (rimCamCut && !wholeShot) { rimCamCut = false; ctx.camDirector.mode = 'follow'; }
        ctx.camDirector.update(player.root.position, ZERO_VEL as Vector3, wholeShot ? rim : null);
      } else if (phase === 'contestOver') {
        // TRY-ONBOARD G1: the night card sits on a LIVE shot. The camera used to be
        // left undriven in this phase — which was harmless when the phase was the last
        // 40 ms before ctx.end tore the stage down, and is a frozen frame now that a
        // guest can sit on the card as long as they like. Same framing the verdict
        // uses: the dunker, waiting, with nothing else pulling on the composition.
        ctx.camDirector.update(player.root.position, ZERO_VEL as Vector3, null);
      } else {
        // ALWAYS frame against the RIM, never the ball.
        //
        // This used the ball as the objective for every phase except the
        // approach — but through the launch and most of the flight the ball is
        // IN THE DUNKER'S OWN HAND, so subject and objective are the same point.
        // fitTwo then degenerates: the separation is ~0, the back-vector falls
        // through to a fixed world +z, and the camera whips in behind the hero
        // instead of holding a shot of the attack. Measured as 1-2
        // [FEL-FRAME] hero-off-screen lines per contest, every run, always
        // mid-flight.
        //
        // This is the same failure the convergence protocol records against 3PT
        // — "objective was the ball in the shooter's own hands" — which is
        // exactly why the protocol names it. The rim is what the player is
        // attacking and what the shot should be composed against.
        // Phase 4: …and a LOB IN THE AIR ON THE RUNWAY lifts that objective with the ball (eased): the standing self-lob from the
        // top of the runway tops out ~6.4 m up and the runner-and-rim framing (aim ~2.4 m) lost it for half its flight (measured:
        // in frame 59–64 % of the flight). The rim stays the objective; only its height follows the ball.
        const want = lob.live && !lob.caught && (phase === 'approach' || phase === 'charge') ? Math.max(0, ball.getAbsolutePosition().y - rim.y) * LOB_FRAME_LIFT : 0;
        lobFrameLift += (want - lobFrameLift) * lowPassK(dt, LOB_FRAME_TAU);
        ctx.camDirector.update(player.root.position, vel, lobFrameLift > 0.01 ? _lobObj.copyFrom(rim).addInPlaceFromFloats(0, lobFrameLift, 0) : rim);
      }
      if (dunkFramingOn()) camFramingStep(ctx);   // CAMERA TIP (knob on only): the run-up overlay, and the hoop keep-out after a dunk
      else if (camTuneKey) { camTuneKey = ''; ctx.camDirector.tuneFollow(null); }   // the knob turned back off: today's preset again
    },

    dispose() {
      modeGen++;   // IMPROVE (2026-10-06): every deferred retry / advance / reveal callback scheduled before this is void
      cancelLiveCeleb();
      skyRoot?.dispose(); skyRoot = null;   // THE SKY TIER
      hoopJuice?.dispose(); hoopJuice = null;
      lobMarker?.dispose(); lobMarker = null;
      rimFx?.dispose(); rimFx = null; judgesTable?.dispose(); judgesTable = null;   // vis-hoops-dunk
      stands?.dispose(); stands = null;   // w3-crowds
      phoneFlashes?.dispose(); phoneFlashes = null;
      mic?.dispose(); mic = null;   // THE MIC stops with the mode
      meter3d?.dispose(); meter3d = null;
      trail?.dispose(); trail = null; trailKey = '';   // IMPROVE (2026-10-06): the ball trail was made at load and never disposed
      dribble?.dispose(); dribble = null;
      polish?.dispose(); polish = null;   // lane/anim-polish
      if (ikScene && handIkObs) ikScene.onAfterAnimationsObservable.remove(handIkObs);   // A+ P8 H1
      offFloorObs?.remove(); offFloorObs = null;
      if (ikScene && hingeObs) ikScene.onAfterAnimationsObservable.remove(hingeObs); hingeObs = null;
      handIkObs = null; ikScene = null; handIkT = 0; landAbsorb?.dispose(); landAbsorb = null;
      ring?.dispose(); ring = null;
      takeoffMark?.dispose(); takeoffMark = null; takeoffMat?.dispose(); takeoffMat = null; takeoffSent = ''; takeoffZone = null;   // dunk-next phase 7
      player?.dispose(); rival?.dispose(); replay?.dispose(); ball?.dispose();
      stopWalkOut(); walkCue = null; walkOut = null;
      clearProps(); SoundKit.stopAmbient(); feet = { L: null, R: null };
      sparePasser?.dispose(); sparePasser = null;   // IMPROVE (2026-10-06): the kept passer goes with the mode
      dropFinalistBodies(null);   // RUNUP-STALL-2b: unused hidden finalists go with the mode
      dunkVenue?.dispose(); dunkVenue = null;  // M74
      for (const p of sideProps) p.dispose(); sideProps = [];
    },
  };

  function watchdog(ctx: ModeContext): void {
    if (phaseSec <= BUDGET_SEC[phase] || finishing || awaitingRival) return;
    console.warn(`[FEL-DUNK] watchdog tripped in phase "${phase}" after ${phaseSec.toFixed(1)}s — auto-resolving`);
    switch (phase) {
      case 'approach':
        player.root.position.set(0, 0, gatherLine());
        ctx.setHud({ hint: 'HOLD to run — then tap jump · LOOK stick orbits the camera' });
        phaseSec = 0;
        break;
      case 'charge': launchDunk(ctx); break;
      case 'cinematic': resolveDunk(ctx); break;
      case 'resolve': void finishAttempt(ctx, qteHit); break;
      case 'judging': void advanceAfterJudging(ctx); break;
      case 'rivalTurn': if (rival) { rival.root.position.set(3.2, 0, CFG.rimZ + 3); rival.root.rotation.y = 0; } void advanceAfterRivalTurn(ctx); break;   // soft-OPEN #3: the rival is parked + idled by the advance
      case 'fieldCut': finishCut(ctx); break;   // dunk-next phase 5: the highlights never hold the night
    }
  }

  // --- M111: performance/timing-driven dunk finish selection -----------------
  // Aerial finish is chosen by QTE TIMING (how well the slam was timed); landing
  // is chosen by PERFORMANCE (the 3-judge total). Gated by DUNK_FINISH_VARIETY —
  // set NEXT_PUBLIC_DUNK_FINISH_VARIETY=false to instantly restore prior behavior.
  /**
   * THE FINISH BELONGS TO THE DUNK YOU CALLED (P4, 2026-09-16).
   *
   * This used to choose a NAMED DUNK from the slam's accuracy alone: call a SCORPION, time it well, and the flush
   * played `dunk_finish_tomahawk` and the banner shouted TOMAHAWK! — at the exact moment the camera is closest to the
   * body. Measured in the lab: `scorpion → dunk_scorpion → dunk_finish_tomahawk`. The project already has a rule
   * against a move playing another move's motion (anim/recognisable); naming the other move out loud is worse.
   *
   * A called trick keeps its own shape through the flush. The accuracy-picked flourish is still there for a PLAIN
   * dunk — earning a windmill by timing a bare dunk perfectly is a reward, and it lies about nothing, because the
   * player called nothing. Quality on a called dunk lives where it belongs now: the card, the rim hang, the room.
   */
  function pickAerialFinish(hit: boolean, acc: number, leftHand = false, called: string | null = null): string {
    if (!DUNK_FINISH_VARIETY) return hit ? SPORT_CLIP.dunkScoreHang : SPORT_CLIP.jumpLand;
    if (!hit) return SPORT_CLIP.dunkFinishBlown;      // mistimed / whiffed slam
    if (FINISH_FORCE) return FINISH_FORCE === 'windmill' ? SPORT_CLIP.dunkFinishWindmill : FINISH_FORCE === 'tomahawk' ? SPORT_CLIP.dunkFinishTomahawk : SPORT_CLIP.dunkScoreHang;
    // DUNK-HANDS-RIM: the windmill and the tomahawk are authored RIGHT-armed — with the ball in the LEFT hand (the eastbay after
    // its under-the-leg pass) the right arm swept while the ball rode the left, and the left arm's reach to the iron was capped
    // by the anti-flip shaping from the finish's own pose (measured: the ball 0.16 m under the ring on the timeout). The
    // left-hand carry finishes on the two-hand hang, which its jam carries to the iron.
    // DUNK MOTION phase 4 (2026-09-23): the finish is the FLUSH the flight is already carrying, in the hand the ball is in.
    // It used to be a whole second dunk: the called windmill and tomahawk were thrown by the trick and then thrown AGAIN
    // here, and a perfectly-timed plain flight became a "WINDMILL!" that started at rim height — a 0.6 s capture paced to
    // 0.57× (its release beat was written for the old 0.85 s clip), the body parked 0.95 s in the air while the arm turned.
    // Every other named dunk finished on the generic two-hand hang, a one-hand dunk flushed with two.
    void acc;
    if (leftHand) return FLUSH.Left;
    if (finishVariant && !called) return SLAM_VARIANTS[finishVariant].clip;   // DUNK-FLAGSHIP Phase 7: the finish the stick called
    if (called && TRICK_FLUSH[called]) return TRICK_FLUSH[called];
    if (called || lob.caught) return FLUSH.Right;
    return launchFoot === 'one' ? FLUSH.Right : FLUSH.Both;   // the plain flight flushes the way it went up (phase 7): one hand off one foot, two off two
  }
  function finishBanner(hit: boolean, acc: number, leftHand = false, called: string | null = null): string {
    if (!DUNK_FINISH_VARIETY || !hit || leftHand) return '';
    if (finishVariant && !called) return `${SLAM_VARIANTS[finishVariant].label}!`;   // DUNK-FLAGSHIP Phase 7: named, never renamed
    if (called || lob.caught) return '';                    // the trick's (or the prop's) own banner already named it; never rename a dunk
    // DUNK MOTION phase 4: the banner names what the body DID — a plain flight is a two-hand flush, never a windmill it did not throw
    const hands = launchFoot === 'one' ? 'ONE-HAND' : 'TWO-HAND';
    if (acc >= 0.85) return `${hands} HAMMER!`;
    if (acc >= 0.55) return `${hands} FLUSH!`;
    return '';
  }
  /** The last named air trick of this flight — the dunk the player actually called. */
  const calledAirTrick = (): string | null => flight.attempt.tricks.length ? flight.attempt.tricks[flight.attempt.tricks.length - 1].id : null;
  function pickLanding(_total: number): string { return DUNK_LAND_ABSORB_CLIP; }

  /** The jump's height this attempt: the charge and the run-up buy it (the duel's factor), the double-up hop adds to it. */
  /** An obstacle that needs a bigger jump gets one — the take-off line already moves back for it, and the arc moves with it. */
  function apexLift(): number { const k = obstacleKindOf(prop); return k ? (OBSTACLE_SPECS[k].apexLift ?? 0) : 0; }
  function apexFor(): number { if (isDubble(prop)) return DUBBLE_APEX_M + doubleLaunchLift; return ((1.05 + charge * 0.55) * (0.85 + launchSpeed01 * 0.3) + apexLift()) * launchMult() + doubleLaunchLift; }   // DUNK PARKOUR: the launch's multiplier and the double-launch's lift
  /** The jump a toss on the runway is aimed at: the charge the hold will have reached by the takeoff, the run-up so far. */
  let chargeAtLaunch = 0;
  /** DUNK MOTION phase 10: the Dubble Up's flight height (0..1 of DUBBLE_APEX_M) at clip `t` — explosive through the helper, the top at the rim. */
  function dubbleHeight(t: number): number {
    const endZ = rim.z + FLUSH_Z_AHEAD, helperZ = obstacle?.dubble?.holderZ ?? endZ;
    const uH = (launchZ - helperZ) / Math.max(0.1, launchZ - endZ);
    const u = (t - PLANT_SEC) / Math.max(0.1, EASTBAY_TIMING.extend - PLANT_SEC);
    if (u <= 0) return 0;
    return u >= 1 ? arcHeight(t, EASTBAY_TIMING.extend) : dubbleArc(u, dubbleArcPower(uH));
  }
  function apexPredicted(): number { if (isDubble(prop)) return DUBBLE_APEX_M; return ((1.05 + Math.max(charge, chargeAtLaunch) * 0.55) * (0.85 + Math.min(1, Math.max(runUpPeak, holdRunSpeed) / 7) * 0.3) + apexLift()) * launchMult() + doubleLaunchLift; }
  let plantClip0 = -1, plantLead = 0, frameStartZ = 0, launchY0 = 0, oopWound = false;   // DUNK-FLAGSHIP (a): the flight clock of the first flight frame (the plant's drift starts there)
  let launchZ = CFG.gatherZ;                  // where the flight left the floor (the carry is measured from here)
  let launchX = 0, launchBank = 0, airDriftX = 0;   // DUNK MOTION phase 7: the flight's straight line starts here; the curve's bank carries off the floor; the stick's drift
  /** DUNK MOTION phase 7: which side of the rim's line the J comes from this run (+1 / −1 world x; 0 = a straight run), the bank. */
  let curveSide = 0, runBank = 0, prevRunVx = 0, prevRunVz = 0;
  /** DUNK MOTION phase 8: where the J was committed (distance to the line) and the runner's offset from the J's own line there. */
  let curveFromD = 0, curveErr0 = 0;
  /** Triangle on the run: the attempt. The J bends in from wherever the runner is, onto its own line by the take-off. */
  function commitCurve(ctx: ModeContext): void {
    if (curveSide || busRun || vectorLive() || gatherStride || runwayBeat) return;
    const d = player.root.position.z - gatherLine();
    if (d < CURVE_COMMIT_MIN_M) { refuse(ctx, 'TOO CLOSE TO BEND IT IN — RELEASE TO GO UP'); return; }
    curveSide = ballHandSide(); curveFromD = d;
    curveErr0 = player.root.position.x - (rim.x + curveOffset(d));
    console.info(`[DUNK-RUN] J committed at ${d.toFixed(2)} m (from x ${player.root.position.x.toFixed(2)}, the J's side ${curveSide > 0 ? '+x' : '−x'})`);
    teachHint = '';   // the run's hint drops GO UP
  }
  /** The J's lateral offset from the rim's line at `dToLine` metres before the take-off line: wide far out, curving in. */
  function curveOffset(dToLine: number): number {
    if (!curveSide) return 0;
    const d = Math.max(0, dToLine);
    const k = d >= CURVE_FROM_M ? 1 : 1 - (1 - d / CURVE_FROM_M) ** 2;
    return curveSide * (CURVE_LINE_M + (CURVE_WIDE_M - CURVE_LINE_M) * k);
  }
  /** The world side the ball hand is on (the J comes from there: the ball on the outside of the bend, the take-off foot inside). */
  function ballHandSide(): number {
    const a = arms[hs('Right')]; if (!a) return 1;
    player.root.computeWorldMatrix(true); a.shoulder.computeWorldMatrix(true);
    return Math.sign(a.shoulder.getAbsolutePosition().x - player.root.position.x) || 1;
  }
  let obstacleOver = false, obstacleCleared = false, obstacleMargin = Infinity;   // the clear, once per attempt
  /** DUNK MOTION phase 10 — the Dubble Up in the air: the ball taken, the hand's reach for it, the straddle, the helper passed, a trick
   *  pressed before the grab (it fires on the grab). */
  let dubbleGrabbed = false, dubbleReachK = 0, straddleK = 0, dubblePassed = false; let dubbleAir: DunkTrick | null = null;
  /** The last slam's timing verdict, shown on the card. Null until a slam is pressed this attempt. */
  let slamTiming: SlamReadout | null = null;
  /** DUNK-FLAGSHIP Phase 7: the finish the stick called on the live slam press (knob `dunk.slamVariants`, off) — and the one the
   *  resolve settled on (null on a called trick, a left-hand carry or a miss: a called trick keeps its own flush). */
  let slamVariant: SlamVariant | null = null, finishVariant: SlamVariant | null = null;
  /** DUNK-FLAGSHIP Phase 7b: the REVERSE's turn, started on the way up (the stick held back from the hang, nothing called) */
  let reverseCommitSec = 0, reverseTurning = false;
  /** The second, earlier read of the stick (Phase 7b, the coordinator's decision): from the hang until the slam window opens, the
   *  stick held BACK for REVERSE_COMMIT_SEC with no air trick called or armed starts the turn away from the iron. The slam press
   *  still decides the finish (readSlamVariant): back at the press is the REVERSE; anything else turns him back square (the
   *  resolve faces the iron). Knob off: never. The d-pad tricks are not read here, and a trick thrown after it stops it. */
  function reverseOnTheWayUp(dt: number): boolean {
    if (reverseTurning) return true;
    const calling = turn === 'player' && !lob.live && !obstacle && !qteWindowOpen && clipTime >= REVERSE_TURN_FROM && !flight.attempt.tricks.length && !armedAir
      && slamVariantOf(slamVariantsOn(), stickX, stickY) === 'reverse';
    reverseCommitSec = calling ? reverseCommitSec + dt : 0;
    if (reverseCommitSec >= REVERSE_COMMIT_SEC) { reverseTurning = true; console.info(`[DUNK-SLAM] reverse: the turn away from the iron starts @${clipTime.toFixed(2)}`); }
    return reverseTurning;
  }
  let clipFloorY = 0, clipBackZ = 0;          // where a clipped dunker comes down (the top he caught, or the floor before the side he hit)

  /** DUNK-BODY-MID: the SLAM lands. Called on the press inside the window, and from the window's opening frame for a
   *  press the buffer was holding — an early press is scored as the early press it was, never dropped. `at` is the clip
   *  second the FINGER moved, not the frame this runs on. */
  /** DUNK-FLAGSHIP Phase 7: the STICK held at the live slam press, inside the window — back is the REVERSE, up the TWO-HAND POWER.
   *  Read here and nowhere else: a buffered press (made before the window) never reaches this line, and the air tricks are the
   *  d-pad's, read only while the window is shut (airButton). */
  function readSlamVariant(): void {
    if (phase !== 'cinematic' || turn !== 'player' || slamVariant) return;
    slamVariant = slamVariantOf(slamVariantsOn(), stickX, stickY, feel('dunk.slamPower', SLAM_POWER_ON) >= 0.5);
    if (slamVariant) console.info(`[DUNK-SLAM] variant ${SLAM_VARIANTS[slamVariant].label} (stick ${stickX.toFixed(2)}, ${stickY.toFixed(2)})`);
  }
  function slamNow(ctx: ModeContext, at: number): void {
    if (phase !== 'cinematic' || lob.live) return;
    slamSeen = true;   // the latch has the press (SlamLatch.press / .open) — HOTFIX (2026-09-24)
    dropFlushHint(ctx);   // DUNK-NO-PRESS-MISS: the first press ends "Press to flush"
    const center = EASTBAY_TIMING.extend;
    const window = slamWindowBase() * (1 - styleTaps * 0.25) * flight.slamWindowScale;
    // The execution curve is ONE curve over the whole accepted press — late of centre it falls across the window's own
    // half, early of centre across that half PLUS the buffer. A press is scored by how far it was from the perfect
    // beat, and being earlier is always worth less than being later-but-still-early; a two-branch version (a flat floor
    // for a buffered press) put a cliff on the window's opening edge where pressing one frame EARLIER scored better.
    // P2 (2026-09-16): the curve's early reach is the BUFFER'S OWN reach, so the invitation and the scoring can never
    // disagree again. It used to fall to zero a fixed SLAM_BUFFER_SEC before the window while the buffer reached all
    // the way back to the top of the arc — so the game raised SLAM, took the press, flushed the dunk, and paid 0 %.
    const half = window / 2;
    const openAt = center - half;
    const reach = slamBufferSec(openAt, SLAM_APEX_T, SLAM_BUFFER_SEC);
    qteAccuracy = slamExecution(at, center, half, reach);
    meter3d?.end(qteAccuracy >= 0.85 ? 'perfect' : qteAccuracy >= 0.5 ? 'good' : at < center ? 'early' : 'late');
    // P3: THE RIM IS HONEST. Every accepted press used to flush, so the only miss in the mode was never pressing, and
    // the card carried the entire difference between a great dunk and a flinch. A jam thrown at the iron before you
    // have got there hits iron — only the earliest sliver of the buffer (execution under RIM_CLEAN) does.
    qteHit = slamIsClean(qteAccuracy);
    const early = Math.max(0, openAt - at);   // how far in front of the window the finger actually was
    // AND NOW THE PLAYER IS TOLD. This exact information went to console.info and nowhere else, which is the
    // single loudest complaint in the review: three attempts out of six scored nothing and explained nothing.
    slamTiming = slamReadout(at, center, qteAccuracy, half);
    beatSlam = slamTiming.zone; pushBeats(ctx);   // dunk-next: the fourth beat, on the strip
    if (mqVenP1On()) mqL().slam(at, slamTiming.zone);   // MQ-VEN P1
    if (early > 0) console.info(`[DUNK-SLAM] buffered press @${at.toFixed(2)} fired at the window (${(early * 1000).toFixed(0)} ms early, execution ${qteAccuracy.toFixed(2)})`);
    // every accepted press, on the record (CLOTHING-SOFT-RESIDUAL R2): the probe names its frames by THIS, not by hope
    console.info(`[DUNK-SLAM] press @${at.toFixed(2)} · window ${openAt.toFixed(2)}–${(center + half).toFixed(2)} centre ${center.toFixed(2)} · ${slamTiming.zone} ${Math.round((at - center) * 1000)} ms · execution ${qteAccuracy.toFixed(2)} · ${qteHit ? 'CLEAN' : 'IRON'}`);
    // DUNK-POSTURE S3: the slam resolves ON THE PRESS. It used to wait for the window to close (clip 1.41 — the body
    // 0.3 m off the floor on the way down), so the ball left a hand at chest height and lerped 2.7 m up into the iron on
    // its own; the "jam" the eye saw was a reach forward at knee height. Pressed inside the window the hand IS at the
    // rim (the extension rides the top of the arc); the release, the finish and the flush follow from there, the root
    // hangs at that height until the replay hands it back (the rim hang), the accuracy read above is unchanged.
    // DUNK MOTION phase 12 — THE SPEED RAMP AND THE SOUND GAP: a clean slam slows the world into the iron and the building goes quiet
    // for it; the contact (contactPunch) snaps both back — the thud, then the roar
    if (qteHit) { soundGapUntil = performance.now() + 480; ctx.juice.slowMo(0.55, 240); }
    resolveDunk(ctx);
    // IMPROVE (2026-10-06): THE RIM HANG, SAID. It happens only if SLAM is still held when the ball meets the iron, ~1 s after this
    // press, and nothing on screen ever said so. From the press to the contact the line says it (resolveDunk just cleared the hint).
    if (qteHit && turn === 'player' && !skyTapped && (phase as Phase) === 'resolve') { hangPrompt = true; ctx.setHud({ hint: HANG_PROMPT }); }
  }
  /** DUNK-BODY-MID: a SLAM press the window has not opened for yet. Held (the newest press wins) and fired on the frame
   *  it opens, if it is still inside SLAM_BUFFER_SEC by then. A press earlier than that is a genuine mistime — it is
   *  logged and let go, never turned into a banner for a trick the player did not ask for. */
  function bufferSlam(takeoffEcho = false): void {
    if (phase !== 'cinematic' || lob.live) return;
    // HOTFIX (2026-09-24): the take-off's own A (core/slamPress: the jump's, or a late "tap JUMP" after the line) is not the attempt's press
    if (takeoffEcho) { console.info(`[DUNK-SLAM] the take-off's own A @${clipTime.toFixed(2)} — not the slam`); return; }
    if (slamLatch.press(clipTime, false) === 'spent') { console.info(`[DUNK-SLAM] a second press @${clipTime.toFixed(2)} ignored — the first press decides`); return; }
    slamSeen = true;   // (DUNK-NO-PRESS-MISS: the flight's next frame takes "Press to flush" down for it)
    if (mqVenP1On()) mqL().buffered(clipTime);   // MQ-VEN P1
    console.info(`[DUNK-SLAM] buffered @${clipTime.toFixed(2)} (window opens @${(EASTBAY_TIMING.extend - slamWindowBase() * (1 - styleTaps * 0.25) * flight.slamWindowScale / 2).toFixed(2)})`);
  }

  /** The two-hand slam's stick. */
  function stickIsUp(): boolean { return slamVariantOf(true, stickX, stickY) === 'power'; }
  /** lane/motion-dunks: the 360 thrown with the two-hand slam's stick (up) is AUT 360: both hands stay on the ball. Only while its switch is on, off two feet, as
   *  the flight's first trick, by WHOLE_CALL_BY, and only with a stick pushed up in the air: one still held up from the run throws the 360 it always threw. */
  function autAsked(t: DunkTrick): boolean {
    return t.id === 'spin360' && !!whole.aut && whole.ok && trickLabels.length === 0 && !armedAir && clipTime <= WHOLE_CALL_BY && stickUpInAir && stickIsUp();
  }
  /** A trick button in the air: the cue table decides — before the trick's beat it is ARMED (fires on the beat), inside
   *  its window it fires now, after its last beat it is refused with a banner. A bare button (no direction) after the rise
   *  is the style tap. DUNK-BIOMECH (2026-09-08): a 360 tapped at the carry-up used to spin through the flush.
   *  `takeoffEcho`: this A is the take-off's own (core/slamPress) — it may still arm a trick, it is never the slam. */
  function airButton(ctx: ModeContext, e: FelInput, takeoffEcho = false): void {
    const isA = e.t === 'button' && e.btn === 'A';
    // DUNK MOTION phase 10: the Dubble Up's trick is thrown WITH the ball — pressed before the grab, it fires on the grab
    // (read NOW, while the direction is held — replayed at the grab the d-pad was long released and nothing matched: the trick never fired)
    if (!isA && obstacle?.dubble && !dubbleGrabbed && phase === 'cinematic') { const t = flight.peek(e); if (t) { dubbleAir = t; console.info(`[DUBBLE] ${t.id} waits for the grab`); } return; }
    const asked = flight.peek(e), trick = asked && autAsked(asked) ? AUT_360 : asked;   // lane/motion-dunks
    // DUNK-BODY-MID: A IS THE SLAM. Three presses used to be swallowed here — a bare A (nothing matched, nothing
    // happened), an A under a direction the last trick had already spent, and an A under a direction whose trick could
    // no longer fire. All three are the player asking to slam; all three go to the buffer now. Only a FRESH direction
    // (pressed since the last trick fired) still speaks for the trick, and only B / Y — which are not the slam button —
    // still earn a refusal banner when their beat has passed.
    if (!trick || (isA && flight.recognizer.dirSpent)) {
      if (clipTime >= EASTBAY_TIMING.rise) styleTap(ctx, e);
      if (isA) { if (trick) console.info(`[DUNK-CUE] ${trick.id}'s direction is spent — the press is the SLAM`); bufferSlam(takeoffEcho); }
      return;
    }
    // DUNK MOTION phase 10b — THE 720: the 360 thrown AGAIN — twice before the rise, or once more while the first turn is still going
    if (trick.id === 'spin360' && !isA) {
      if (armedAir?.id === 'spin360') {
        armedAir = SPIN_720; armedGrade = gradeTrickPress(SPIN_720, clipTime, beatTol()); console.info(`[DUNK-CUE] armed 720 @${clipTime.toFixed(2)} → fires @${cueFireAt(SPIN_720).toFixed(2)}`);
        flash(ctx, `720 ARMED · ${CUE_BEAT_LABEL[cueOf(SPIN_720).fire]}`, 600); SoundKit.play('uiTick', { pitch: 1.6, volume: 0.3 });
        return;
      }
      if (airTrick?.trick.id === 'spin360' && spin.active) {
        if (spinProgress(spin.record, clipTime) <= SPIN_720_UPGRADE_BY && clipTime <= cueLastAt(SPIN_720)) { upgradeTo720(ctx, gradeTrickPress(SPIN_720, clipTime, beatTol())); return; }
        refuse(ctx, 'TOO LATE FOR THE 720 — THROW THE 360 AGAIN EARLIER IN THE TURN');
        return;
      }
      if (mqVenP1On() && airTrick?.trick.id === 'spin720') mqL().spent('two-turns-a-flight');   // MQ-VEN P1
      if (airTrick?.trick.id === 'spin720') return;   // two turns is the whole flight's worth
    }
    // a second whole-body turn cannot start on top of one still turning (it restarted the yaw layer: a visible snap)
    if (!isA && cueOf(trick).facing === 'spinThrough' && spin.active && (spin.record.turns !== 0)) { refuse(ctx, 'ONE TURN AT A TIME — LET IT LAND'); return; }
    const v = cueVerdict(trick, clipTime), cue = cueOf(trick);
    if (v === 'early') {
      if (mqVenP1On() && armedAir) mqL().spent('one-cue-armed');   // MQ-VEN P1
      if (armedAir) return;   // one cue armed at a time — the first press is the one that fires
      if (takeoffEcho || e.t !== 'button' || !e.pressed) return;   // HOOPS-TO-75: only a deliberate press arms a trick — not the take-off echo or a held stick
      armedAir = trick;
      armedGrade = gradeTrickPress(trick, clipTime, beatTol());   // dunk-next: a press just in front of its beat is ON it (it fires there)
      console.info(`[DUNK-CUE] armed ${trick.id} @${clipTime.toFixed(2)} → fires @${cueFireAt(trick).toFixed(2)} (${cue.fire}) · ${armedGrade.grade}`);
      flash(ctx, `${trick.label} ARMED · ${CUE_BEAT_LABEL[cue.fire]}`, 600);
      SoundKit.play('uiTick', { pitch: 1.4, volume: 0.3 });
      return;
    }
    if (v === 'late') {
      console.info(`[DUNK-CUE] late ${trick.id} @${clipTime.toFixed(2)} (window ${cueFireAt(trick).toFixed(2)}–${cueLastAt(trick).toFixed(2)})`);
      if (isA) { bufferSlam(takeoffEcho); return; }   // the beat has gone; the button in his hand is still the slam
      refuse(ctx, `TOO LATE FOR THE ${trick.label} — ARM IT BY ${CUE_BEAT_LABEL[cue.last]}`);
      return;
    }
    fireTrick(ctx, trick, 'window', gradeTrickPress(trick, clipTime, beatTol()));
  }
  /** The named trick fires: the air budget pays for it (or says why not), its body plays, a spinThrough trick starts the
   *  turn that resolves rim-facing by SPIN_RESOLVE_T whatever flight is left (momentum-led: later = quicker). */
  function fireTrick(ctx: ModeContext, trick: DunkTrick, how: 'window' | 'armed', grade: BeatGrade | null = null): void {
    if (reverseTurning) { reverseTurning = false; reverseCommitSec = 0; console.info('[DUNK-SLAM] reverse: the turn stops — a trick was called'); }   // DUNK-FLAGSHIP Phase 7b
    const g = how === 'armed' ? armedGrade : grade; if (how === 'armed') armedGrade = null;   // dunk-next: how it was thrown (none = held for a grab: neutral)
    const got = flight.take(trick);
    if (!got) {
      // the run-up didn't buy the air that trick needs (or two are already in the air) — SAY so, or it reads as a dropped input
      // SAY WHAT WOULD HAVE BOUGHT IT (2026-09-16). "TWO TRICKS A FLIGHT" is a rule; a player who has just been refused
      // a third wants to know what buys one. The budget is the run-up and the style called, so name both.
      if (flight.refusal === 'limit') refuse(ctx, flight.capacity < 3 ? 'TWO TRICKS A FLIGHT — MORE RUN-UP AND A BIGGER STYLE BUYS A THIRD' : 'THREE TRICKS A FLIGHT — SLAM IT');
      else if (flight.rejectedForAir) { flight.rejectedForAir = false; refuse(ctx, 'NOT ENOUGH AIR — come in faster'); }
      console.info(`[DUNK-CUE] refused ${trick.id} @${clipTime.toFixed(2)}: ${flight.refusal ?? 'phase'}`);
      return;
    }
    trickLabels.push(trick.label);
    // dunk-next phase 1: the trick goes on the strip under the beat it went off on, graded — ON THE BEAT pays execution at the card
    const onBeat = g?.grade === 'onbeat';
    beatMarks = [...beatMarks, { beat: g?.beat ?? cueOf(trick).fire, label: trick.label, grade: g?.grade ?? 'early' }]; pushBeats(ctx);
    if (onBeat) { SoundKit.play('uiTick', { pitch: 2.1, volume: 0.3 }); hype = Math.min(100, hype + 2); }
    const firstTonight = !nightMemory.shown(`trick:${trick.id}`);   // dunk-next phase 2: the stands have not seen this one tonight
    flight.recognizer.spend();            // DUNK-BODY-MID: one direction, one trick — the next A under this same hold is the SLAM
    const rate = trickRate(trick);
    airTrick = { trick, t0: clipTime, rate };   // the trick's own clock (its hand-offs are keyed to it)
    liveTricks.push({ clip: trick.clip, t0: clipTime, speed: rate });
    console.info(`[DUNK-TRICK] air ${trick.id} @${clipTime.toFixed(2)} (${how}, cue ${cueOf(trick).fire}→${cueOf(trick).last}) · ${g?.grade ?? 'held'}${g ? ` ${Math.round(g.offsetSec * 1000)} ms off the ${g.beat}` : ''}`);
    const cue = cueOf(trick);
    if (cue.facing === 'spinThrough' && cue.turns) {
      spin.start(cue.turns * HX, clipTime, SPIN_RESOLVE_T, spinBodyOn() ? TURN_EASE : undefined); liveSpin = spin.record;   // phase 8: the mirror image turns the other way
      console.info(`[DUNK-CUE] spin ${cue.turns} turn(s) @${clipTime.toFixed(2)} → rim-facing by ${SPIN_RESOLVE_T.toFixed(2)}`);
    }
    { const own = trickLabels.length !== 1 ? null : ownTake(trick.id);   // lane/motion-dunks
      if (whole.on && trickLabels.length === 1 && (whole.body!.take.trick === trick.id || whole.body === own)) { /* he is in it already */ } else if (own) wholeCall(ctx, own, trick.id); else wholeBack();
      if (trick.id === SPIN_720.id && whole.on && whole.body === whole.scoop) wholeTwice(); }
    playAir(trick.clip, rate);   // A+ P8 H5: a trick that ends in the air holds its last frame · DUNK MOTION phase 4: paced to the slam's beat
    hype = Math.min(100, hype + 6);
    SoundKit.play('whoosh', { pitch: 1.1 + trick.difficulty * 0.08, volume: 0.45 });
    SoundKit.play('crowdCheer', { volume: 0.3 + trick.difficulty * 0.05 });
    mic?.crowd('crowd.ooh', (trickLabels.length > 1 ? 2 : 1) + (firstTonight ? 1 : 0));   // the stands gasp at the trick (the booth holds) — louder for a new one
    EffectsKit.burst(ctx.scene, player.root.position.add(new Vector3(0, 1.8, 0)), 'sparks');
    flash(ctx, (trickLabels.length > 1 ? `COMBO: ${trickLabels.join(' → ')}!` : `${trick.label}!`) + (onBeat ? ' · ON THE BEAT' : '') + (firstTonight ? ' · NEW' : ''), 700);
    ctx.camDirector.pulse(trickLabels.length > 1 ? 0.7 : 0.45, 0.5);
  }
  /** DUNK MOTION phase 10b: the 360 carries on into a second turn — the same slot in the flight, the turn extended from where the body
   *  is and as fast as it is going (DunkSpin.extend), the body tucked tighter for the second revolution. */
  function upgradeTo720(ctx: ModeContext, g: BeatGrade | null = null): void {
    if (!flight.upgrade('spin360', SPIN_720)) return;
    const i = trickLabels.lastIndexOf('360'); if (i >= 0) trickLabels[i] = SPIN_720.label;
    if (whole.on && spinBodyOn() && whole.body === whole.scoop) wholeTwice(); else wholeBack();   // lane/motion-dunks: two turns are today's
    // dunk-next: the strip's 360 becomes the 720, graded by the press that threw it again (the second turn is the one that counts)
    const m = beatMarks.map((x) => x.label).lastIndexOf('360');
    if (m >= 0) { beatMarks = beatMarks.map((x, k) => (k === m ? { beat: g?.beat ?? x.beat, label: SPIN_720.label, grade: g?.grade ?? x.grade } : x)); pushBeats(ctx); }
    spin.extend(HX, clipTime, SPIN_RESOLVE_T); liveSpin = spin.record;
    const rate = trickRate(SPIN_720);
    airTrick = { trick: SPIN_720, t0: clipTime, rate };
    liveTricks.push({ clip: SPIN_720.clip, t0: clipTime, speed: rate });
    console.info(`[DUNK-TRICK] air spin720 @${clipTime.toFixed(2)} (the 360 thrown again: 2 turns, rim-facing by ${SPIN_RESOLVE_T.toFixed(2)})`);
    playAir(SPIN_720.clip, rate, 0.12);
    hype = Math.min(100, hype + 8);
    SoundKit.play('whoosh', { pitch: 1.1 + SPIN_720.difficulty * 0.08, volume: 0.5 });
    SoundKit.play('crowdCheer', { volume: 0.55 });
    flash(ctx, trickLabels.length > 1 ? `COMBO: ${trickLabels.join(' → ')}!` : '720!', 700);
    ctx.camDirector.pulse(0.6, 0.5);
  }
  /** DUNK MOTION phase 4: the pace that lands this trick's flush pose on the window's centre (a touch before it), clamped so a
   *  body never visibly speeds up or slows down by more than a third. */
  function trickRate(trick: DunkTrick): number {
    const ready = TRICK_READY_AT[trick.id] ?? player.animator.durationOf(trick.clip) ?? 0.8;
    const left = EB.extend - 0.04 - clipTime;
    return left <= 0.25 ? TRICK_RATE_MAX : clamp(ready / left, TRICK_RATE_MIN, TRICK_RATE_MAX);
  }
  function styleTap(ctx: ModeContext, e: FelInput): void {
    if (e.t === 'button' && e.btn === 'B' && e.pressed && styleTaps < 2) {
      // STYLE TAPS — mid-air showboating before the SLAM window opens: +1.2 difficulty each, SLAM window shrinks 25% per tap (max 2)
      styleTaps++;
      SoundKit.play('whoosh', { pitch: 1.6, volume: 0.35 });
      ctx.feel?.impact?.(0.1);
      EffectsKit.burst(ctx.scene, player.root.position.add(new Vector3(0, 1.4, 0)), 'sparks');
      flash(ctx, `+STYLE TAP x${styleTaps}`, 450);
    }
  }

  /** `cause`: the player's own press launched it (RUN let go, A on the run) or the mode did (the line, a beat, the bus, the
   *  watchdog) — after an automatic launch the player's "tap JUMP" is still coming, and is not the slam (core/slamPress). */
  // ── dunk-next phase 7: THE LIVE TAKE-OFF READ (core/DunkTakeoffRead) ─────────────────────────────────────────────────────────
  // Owner, 2026-10-06: "while running up, show where you'll leave the floor and on which foot (a marker on the floor + a small HUD read)".
  // The read is the take-off you would get going up NOW (A on the run, or letting go of RUN, leaves from the feet; held to the line, the
  // line is now when you get there), computed by the function launchDunk judges with — the chip is what the card gets. The mark is a
  // bar across the run at the feet, coloured by the zone (the stripe gold, the elbow cyan, the paint white); at the take-off it stays
  // on the floor where he left, through the flight and the replay, until the next attempt.
  let takeoffMark: Mesh | null = null, takeoffMat: StandardMaterial | null = null, takeoffSent = '', takeoffZone: TakeoffZone | null = null;
  /** TUNED (dunk-next phase 7): the tick when the read crosses into another zone on the run — the beat bar's rising scale, quieter. */
  const ZONE_TICK_PITCH: Readonly<Record<TakeoffZone, number>> = { rim: 1.0, paint: 1.1, elbow: 1.25, stripe: 1.45 }, ZONE_TICK_VOLUME = 0.16;
  function takeoffInputs(): TakeoffInputs {
    const p = player.root.position;
    return { x: p.x, z: p.z, rimX: rim.x, rimZ: rim.z, jOffsetX: curveOffset(p.z - gatherLine()), runUpPeak, gatherHeld, forceTwo: isDubble(prop) };
  }
  function placeTakeoffMark(r: TakeoffRead): void {
    const scene = player.root.getScene();
    if (!takeoffMark) {
      takeoffMark = MeshBuilder.CreateGround('dunk_takeoff_mark', { width: MARK_W, height: MARK_D }, scene);
      takeoffMat = new StandardMaterial('dunk_takeoff_mark_m', scene);
      takeoffMat.disableLighting = true; takeoffMat.alpha = MARK_ALPHA; takeoffMat.backFaceCulling = false;
      takeoffMark.material = takeoffMat; takeoffMark.isPickable = false;
    }
    if (takeoffZone !== r.zone && takeoffMat) takeoffMat.emissiveColor = Color3.FromHexString(ZONE_HEX[r.zone]);
    takeoffMark.position.set(player.root.position.x, MARK_Y, player.root.position.z);
    takeoffMark.rotation.y = player.root.rotation.y;   // across the run, whichever way it bends
    takeoffMark.setEnabled(true);
  }
  /** Every frame of the player's run: the mark under the feet, the chip on change only (a few writes a run), a tick on a new zone. */
  function liveTakeoff(ctx: ModeContext): void {
    const r = takeoffRead(takeoffInputs());
    const was = takeoffZone;
    placeTakeoffMark(r);
    takeoffZone = r.zone;
    const s = encodeTakeoff(r);
    if (s === takeoffSent) return;
    if (takeoffSent && was && was !== r.zone) SoundKit.play('uiTick', { pitch: ZONE_TICK_PITCH[r.zone], volume: ZONE_TICK_VOLUME });
    takeoffSent = s; ctx.setHud({ takeoff: s });
  }
  function clearTakeoff(ctx: ModeContext): void {
    takeoffMark?.setEnabled(false); takeoffZone = null;
    if (takeoffSent) { takeoffSent = ''; ctx.setHud({ takeoff: '' }); }
  }

  function launchDunk(ctx: ModeContext, cause: LaunchCause = 'auto'): void {
    bodyRT = 0;   // Phase 5: the body's run ends at the take-off (RUN in the air and RUN IT BACK are the hand's again)
    if (phase === 'cinematic') return;
    const fromBus = !!busRun;   // DUNK-FLAGSHIP Phase 2: the bus launch carries its own height (busLaunch.y0)
    if (runwayBeat) endRunwayBeat(true);   // a toss / kick / cartwheel still running gives the body to the takeoff (no run loop in between — the launch clip crossfades out of the beat)
    runwayBeat = null; launchQueued = false;
    if (busRun) {   // THE BUS WALL RUN: the jump off the front of the bus — from up its side, the flight a diagonal to the iron
      busLaunch = { x0: player.root.position.x, y0: player.root.position.y }; busRan = true; busRun = null; player.root.rotation.z = 0;
      vectorAt = performance.now(); vectorWallRun = true; doubleLaunchLift += BUS_RUN.apexAdd; runwayDifficulty += BUS_RUN.difficulty; runwayLabels.push(`RAN THE ${ride.short}`); hype = Math.min(100, hype + BUS_RUN.hype);
      console.info(`[DUNK-PARKOUR] off the bus at (${busLaunch.x0.toFixed(2)}, ${busLaunch.y0.toFixed(2)}, ${player.root.position.z.toFixed(2)})`);
    }
    // THE RUNWAY'S TEACHING LINE ENDS AT THE RUNWAY (caught in the hang frame, 2026-09-16): "DOUBLE-UP — tap A" was
    // still sitting under the dunker in mid-air, offering a move that is no longer available and standing where the
    // flight's own read is about to appear. The runway teaches; the air reads.
    teachHint = ''; ctx.setHud({ hint: '' });
    // DUNK-NO-PRESS-MISS (b): "Press to flush" from take-off — the player's attempts only, never the rival's turn or a replay
    flushHintUp = flushGate.take({ rival: turn !== 'player', replay: replaying, nowSec: performance.now() / 1000 });
    if (flushHintUp) ctx.setHud({ hint: FLUSH_HINT });
    mic?.hold(4);   // THE MIC: nothing from the booth through the flight — the rhythm ticks are the player's (released on the iron)
    stampCourt(ctx.scene, plantMarks(player.root.position, player.root.rotation.y, launchSpeed01));   // vis-hoops-dunk: the plant foot's scuff (visual only)
    setPhase('cinematic'); setWin('takeoff');
    { const f = readDisplaySetting().factor; if (f !== tvFactor) console.info(`[DUNK] TV MODE slam window x${f.toFixed(2)}`); tvFactor = f; }
    guestFactor = turn === 'player' ? guestSlamFactor(playerJumps++) : 1;   // IMPROVE (2026-10-06): a guest's first jumps (see slamWindowBase)
    if (guestFactor !== 1) console.info(`[DUNK] first jumps: slam window x${guestFactor.toFixed(2)}`);
    plantClip0 = -1; plantLead = 0; launchY0 = fromBus ? 0 : player.root.position.y; launchZ = player.root.position.z; airTrick = null; obstacleOver = false; obstacleCleared = false; obstacleMargin = Infinity;
    dubbleGrabbed = false; dubbleReachK = 0; straddleK = 0; dubblePassed = false; dubbleAir = null;
    launchX = player.root.position.x; launchBank = runBank; runBank = 0; airDriftX = 0;   // DUNK MOTION phase 7
    activeHandOff = null; ikSideK = 0;
    slamVariant = null; finishVariant = null; reverseCommitSec = 0; reverseTurning = false;   // DUNK-FLAGSHIP Phase 7: a variant is one slam's
    clipTime = 0; qteHit = false; qteWindowOpen = false; qteAccuracy = 0; shortOfIron = false; ebState.inLeftHand = hs('Right') === 'Left';
    meterSpan = EASTBAY_TIMING.extend + slamWindowNow() / 2 + 0.16; meter3d?.begin(slamGreen());
    // the broadcast cut is per-attempt: hand the follow camera back or the next runway is shot from the rim
    ctx.camDirector.mode = 'follow';
    rimCamCut = false; verdictCamSet = false; rivalCamCut = false; hangSlowMoLatch = false; contactLatch = false; styleTaps = 0; hangSec = 0; trickLabels = []; obstacleClipped = false;
    dunkHooks.reset();   // CONTACT-RIM-SOUND: the hooks latch per attempt, reset with contactLatch (DUNK-MODE-PLAN §11.2 H2)
    slamLatch.clear(); slamSeen = false; slamCueOn = false; beatCalled = false;   // DUNK-BODY-MID: the slam buffer is per attempt
    settleLatch = false; settleArmed = false; setTrail('soft');   // A+ P5/P6: no gather at takeoff, the runway trail stays soft through it
    airHeld = false; dropToFloor = false; dropVy = 0; liveLandAt = -1; replaying = false; replayAir = false; launchRealMs = performance.now();   // A+ P8
    jamSec = -1; jamContact = false; flushRealSec = 0; netRealSec = 0; hangOn = false; hangHeldSec = 0; lagLive = false; hoopJuice?.hold(false);   // DUNK-HANDS-RIM
    console.info('[JUICE-SOFT] launch');
    ctx.camDirector.resetLook();   // the takeoff → rimCamCut framing never inherits a look orbit
    ctx.setHud({ bannerHigh: true });   // DUNK-CAR-CLIP R2: the flight's banners ride at the top of the frame, clear of the rim (finishAttempt puts them back)
    launchSpeed01 = Math.min(1, runUpPeak / 7);
    // THE LOB RE-AIMS AT THE LAUNCH (2026-09-18): a runway toss is timed on a PREDICTED launch, and the beat's real end, the gather
    // stride and the line all move it (measured: the cartwheel's self-lob arrived 0.12 s after the hand on every run — LOST).
    // Once the flight clock exists the catch point and its beat are exact, so a plain lob still in the air is re-thrown from
    // where it is to arrive on the catch beat (a ball already close to the catch keeps its arc: nothing to fix).
    if (lobScoop.called && lob.live) console.info('[LOB] the 360 scoop keeps its own aim');
    else if (lob.live && !lob.caught && !lob.lost && lob.kind === 'plain' && !lob.glass && ballSim.active) {
      const from = ballSim.pos.clone();
      // DUNK-FLAGSHIP Phase 3: the oop keeps its own timing. A take-off just after the passer let go (measured: 6 frames, 1.5 m
      // short of the line) used to squeeze a 0.99 s lob onto the 0.62 beat — a second, flatter throw (0.88 s, top 0.09 m). The
      // re-aim now takes whichever catch beat is nearer the flight the throw still had left (the on-time run arrives with ~0.6 s:
      // unchanged), so an early take-off catches on the hang beat, as a take-off before the throw does.
      const late = prop === 'alleyoop' ? feel('dunk.oopLateCatchClipT', OOP_LATE_CATCH_CLIP_T) : LOB_CATCH_CLIP_T;
      const left = lob.due - lob.t;
      const catchT = late > LOB_CATCH_CLIP_T && left >= (LOB_CATCH_CLIP_T + late) / 2 ? late : LOB_CATCH_CLIP_T;
      const to = catchPointNow(catchT);
      const tf = Math.max(LOB_REAIM_MIN_SEC, catchT - 0.03);
      const gap = Vector3.Distance(from, to);
      if (gap > 0.35) {
        const v = lobVelocity(from, to, tf);
        ballSim.launch(from, new Vector3(v.x, v.y, v.z)); lobMarker?.aim(to);
        console.info(`[LOB] re-aimed at the launch: ${gap.toFixed(2)} m to the catch in ${tf.toFixed(2)} s (beat ${catchT.toFixed(2)}, the throw had ${left.toFixed(2)} s left)`);
      }
    }
    // Phase 4: THE GLASS LOB RE-AIMS AT THE LAUNCH TOO. It was thrown on a PREDICTED take-off and never corrected (the plain lob is),
    // so a run that left early or late met a ball that was not there. When the throw's own clock is off the real one by more than
    // two frames, it is re-solved from where it is: still on its way to the board, off the same glass (if that still meets the
    // board); already off it, the rest of its arc. A throw that was on time is left alone (no kink).
    if (lob.live && !lob.caught && !lob.lost && lob.kind === 'glass' && ballSim.active) {
      const from = ballSim.pos.clone(); let later = false;
      if (!lob.glass && feel('dunk.glassClearOn', GLASS_CLEAR_ON) >= 0.5) {   // lane/motion-dunks: over the iron, not up through it
        const beat = glassCatchBeat(v3(from), (c) => v3(catchPointNow(c)), glass.z, (h) => h.x >= glass.xMin && h.x <= glass.xMax && h.y >= glass.yMin && h.y <= glass.yMax, RIM_RING_AT, SCAN_RING_M, lob.catchT, GLASS_CATCH_CLIP_T, 0.03);
        if (beat !== null && beat > lob.catchT) { console.info(`[LOB] glass lob met ${(beat - lob.catchT).toFixed(2)} s later, over the iron`); lob.catchT = beat; later = true; }
      }
      const to = catchPointNow(lob.catchT);
      const tf = Math.max(LOB_REAIM_MIN_SEC, lob.catchT - 0.03), left = lob.due - lob.t;
      if (later || Math.abs(left - tf) > 2 / 60) {
        if (!lob.glass) {
          const g = glassLobVelocity(v3(from), v3(to), glass.z, tf);
          const onBoard = !!g && g.hit.x >= glass.xMin && g.hit.x <= glass.xMax && g.hit.y >= glass.yMin && g.hit.y <= glass.yMax;
          if (g && onBoard) { ballSim.launch(from, new Vector3(g.v.x, g.v.y, g.v.z)); lobMarker?.aim(to); }
          console.info(`[LOB] glass lob re-aimed at the launch: ${onBoard ? `off the glass at ${g!.hit.y.toFixed(2)} m` : 'no board from here — left as thrown'}, ${tf.toFixed(2)} s to the catch (the throw had ${left.toFixed(2)} s left)`);
        } else {
          const v = lobVelocity(from, to, tf);
          ballSim.launch(from, new Vector3(v.x, v.y, v.z)); lobMarker?.aim(to);
          console.info(`[LOB] glass lob re-aimed off the glass at the launch: ${tf.toFixed(2)} s to the catch (the throw had ${left.toFixed(2)} s left)`);
        }
      }
    }
    // Phase 4: …and the bounce lob: its bounces still to come re-solved from where it is, or the rest of its arc once they are done
    if (lob.live && !lob.caught && !lob.lost && lob.kind === 'bounce' && ballSim.active) {
      const from = ballSim.pos.clone(), to = catchPointNow(lob.catchT);
      const tf = Math.max(LOB_REAIM_MIN_SEC, lob.catchT - 0.03), left = lob.due - lob.t, n = lob.wantBounces - lob.bounces;
      if (Math.abs(left - tf) > 2 / 60) {
        const b = n >= 1 ? bounceLobVelocity(v3(from), v3(to), tf, n >= 2 ? 2 : 1) : null;
        const v = n >= 1 ? (b ? b.v : null) : lobVelocity(from, to, tf);
        if (v) { ballSim.launch(from, new Vector3(v.x, v.y, v.z)); lobMarker?.aim(to); }
        console.info(`[LOB] bounce lob re-aimed at the launch: ${v ? `${n >= 1 ? `${n} bounce${n > 1 ? 's' : ''} to go` : 'off its last bounce'}` : 'no fit from here — left as thrown'}, ${tf.toFixed(2)} s to the catch (the throw had ${left.toFixed(2)} s left)`);
      }
    }
    console.info(`[DUNK-LAUNCH] (${cause}) charge ${charge.toFixed(2)} run ${runUpPeak.toFixed(1)} apex ${apexFor().toFixed(2)} from z ${launchZ.toFixed(2)} to line ${gatherLine().toFixed(2)}${lob.live ? ' lob live' : ''}`);
    // The run-up, not the stick at the release instant: during the charge the
    // stick is usually neutral, so the old `hypot(stickX, stickY)` read ~0 and
    // EVERY dunk launched as a walk-up. Peak measured approach speed is the
    // approach. (Max run is ~7 m/s; the mode auto-drifts at 2.)
    launchSpeed01 = Math.min(1, runUpPeak / 7);
    // FREE APPROACH (owner decision 2026-09-03): where you came from and how
    // you left the floor are judged, as in the real contest. The angle is read
    // from where you actually are; one-foot needs a real run.
    // HOW FAR OUT HE LEFT THE FLOOR is the third thing judged now. It was judged nowhere before, so the
    // free-throw-line dunk -- the most iconic moment the event has -- paid exactly what a standing dunk
    // paid. XZ only: the rim is 3.05 m up and counting that would make every dunk read as "from range".
    // dunk-next phase 7: ONE read — the take-off the run was showing (core/DunkTakeoffRead: DunkApproach's angle, foot and range off
    // the feet; DUNK MOTION phase 7: the J's own offset is the mode's, not the player's — a straight hold-run still reads head-on)
    const tread = takeoffRead(takeoffInputs());
    const takeoffRange = tread.rangeM;
    const approach = tread.read;
    if (turn === 'player') { placeTakeoffMark(tread); ctx.setHud({ takeoff: '' }); takeoffSent = ''; }   // the mark stays where he left the floor; the strip takes the HUD
    const prof = launchProfile(approach.takeoff, vectorLive(), vectorWallRun);   // DUNK PARKOUR: the foot's launch, and the corner prop if it was just used
    console.info(`[DUNK-PARKOUR] ${prof.label} apex x${prof.apexMult.toFixed(2)} +${prof.difficulty.toFixed(1)} diff`);
    launchTag = prof.label; launchCarry = prof.carryMult; launchFoot = approach.takeoff;
    launchRange = takeoffRange; launchSide = approach.label.split(' · ')[0];   // dunk-next phase 2: where it left the floor is part of the idea
    flight.launch(Math.min(1, charge * 0.5 + launchSpeed01 * 0.5), STYLE_TIER[style], approach.difficulty + prof.difficulty);
    // dunk-next phase 4: HIS run-up, measured — a skipped (or highlight) dunk is judged off the take-off the AI pad really makes
    if (turn === 'rival') rivalRunUp = { charge, launchSpeed01, approachDifficulty: approach.difficulty + prof.difficulty, foot: approach.takeoff, rangeM: takeoffRange, side: launchSide, launchTag };
    armedAir = null; spin.reset(); liveTricks = []; liveSpin = { turns: 0, from: 0, until: 0 };
    beatAt = -1; beatMarks = []; armedGrade = null; beatSlam = null; pushBeats(ctx);   // dunk-next: a fresh bar, the strip up before the rise
    pumpUsed = false; pumpStyle = 0; pumpCueUp = false;   // dunk-next phase 8: one pump a flight
    if (heldDpad) flight.recognizer.feed({ t: 'dpad', dir: heldDpad, pressed: true });   // a direction held through the takeoff is still held
    if (launchSpeed01 < 0.3 && charge > 0.4) flash(ctx, 'WALK-UP — short air', 900);
    else if (approach.difficulty > 0 || vectorLive()) flash(ctx, `${vectorLive() ? (vectorWallRun ? `OFF THE ${ride.short} RUN · ` : 'OFF THE REBOUND · ') : ''}${approach.label}${approach.angleDeg >= 10 ? ` · ${approach.angleDeg}°` : ''}`, 900);
    dribble?.update(0, 0, false); gatherLatched = false; gatherStride = false; gatherRun = null; finishRelease = -1;   // DUNK-POSTURE-LEGS: the dribble is parked (the ball back in the palm) before the takeoff takes it
    if (prop === 'oopalien') { /* the ball waits in the saucer (setupProp put it there) */ }
    else if (isOop(prop) && !lob.thrown) { if (teammate) attachBallToHand(ball, teammate.skeleton, 'RightHand'); else releaseBall(ball); }   // (DUNK-FLAGSHIP (b): an oop lobbed on the run is already in the air)   // the ball rides the passer's palm until the toss (it used to wait at his idle hand and teleport 0.87 m up on the throw)
    else if (isDubble(prop)) { /* the ball waits on the helper's head: the grab is the hand's job (dubbleTick) */ }
    else if (!lob.live) attachBallToHand(ball, player.skeleton, hand('RightHand'));   // a lob already in the air stays there — the catch is the hand's job
    // the track plays you OUT; it does not play under the dunk. The crowd owns the flight.
    stopWalkOut();
    SoundKit.play('whoosh', { pitch: 0.85 });
    // Soft-OPEN #2 (2026-09-07, measured by fel-full-app-50 + this probe): the launch clip (dunk_mocap 1.3 s) ran out ~3 frames
    // BEFORE the resolve, so for 34–50 ms NO clip played on the athlete — a held pose (pose Δ 0.000) that the finish then
    // crossfaded out of. A launch clip that ends while the flight is still in the air now flows into the held hang; the
    // resolve's finish supersedes it (the token guard kills this chain once superseded). Ends at the flush → nothing here.
    whole.ok = wholeWanted(); whole.slam = false; whole.back = -1; whole.one = !whole.ok && spinBodyOn() && wholeWanted('one'); const floor = whole.ground && (whole.ok || (whole.one && whole.pick === whole.scoop));   // lane/motion-dunks: this flight may go over to the take, if it is called
    lobScoop.called = lobScoop.called && lob.live && whole.ok; if (lobScoop.called) { wholeStart(ctx); lobTo(Math.max(0.12, lobMeetSec(whole.first!.take, SCOOP_LOB, whole.life)), 'at the line'); }
    else if (floor) wholeStart(ctx); else whole.want = 0;
    if (whole.ground) { whole.ground = false; armedAir = DUNK_TRICKS.find((t) => t.id === (whole.pick?.take.trick ?? BETWEEN_LEGS_ID))!; whole.pick = null; armedGrade = gradeTrickPress(armedAir, clipTime, beatTol()); }   // chosen on the ground: it goes off on its beat, as one armed in the air
    playClip(launchClip(), { speedRatio: 1, onEnd: () => { if (phase === 'cinematic') { const c = carryClip(); console.info(`[HANDS] launch → ${c}`); playAir(c, carryRateToResolve(c), CARRY_FLOW_FADE_SEC); } } });
    // HOTFIX (2026-09-24): stamped LAST, once the launch's own work is done — a first launch that hitches (clips, the lob re-aim)
    // must not age the echo of an A pressed in the same frame as the take-off
    if (mqVenP1On()) mqL().launch(cause, performance.now());   // MQ-VEN P1: LaunchCause
    slamEcho.launched(performance.now(), cause);
  }

  /** The dunk dies at the prop: clip it mid-flight and the attempt is blown
   *  on contact — clank, stumble, the chair goes over, judges score what they
   *  saw (the miss path), crowd drops. This is the contest's signature risk. */
  function clipBlown(ctx: ModeContext): void {
    toppling = true; obstacle?.hit();
    SoundKit.play('impact', { pitch: 0.6, volume: 0.6 }); console.info('[JUICE-SFX] impact chair');   // the prop is the miss's one hit (missClank skips)
    SoundKit.play('crowdGroan', { volume: 0.7 });
    ctx.feel?.impact?.(0.6);
    resolveDunk(ctx);   // qteHit is false → the clank path; judging follows (the MISSED line is the resolve's)
  }

  /** Why the attempt died, for the banner: the toss the hand never met, the prop the feet caught, or the iron.
   *  DUNK-BODY-MID: the miss is named after WHAT MISSED. This used to return the attempt's trick list, so a windmill that
   *  had landed perfectly read as "WINDMILL — MISSED" — the one line the eye saw on the flight where the trick fired and
   *  the SLAM press was eaten (99109f7). The trick is what you did; the slam is what you missed. The name still leads,
   *  because the judges scored it and the card names it, but it no longer wears the failure. */
  /** DUNK-LIVE-TIMING-FIX LP-04: the runway line as the host will see it. The default line is a static button map, which the harness blanks
   *  in play (staticControls.ts) and the READY card shows, so the runway shows the live run line instead (on the scan's LIVE list). The
   *  practice / dunk-off / final-round lines are live already and pass through. The watchdog's line stays the fallback. */
  const RUN_LIVE_HINT = 'HOLD to run — then tap jump';
  function liveRunwayHint(): string { return isStaticControlsHint(runwayHint) ? RUN_LIVE_HINT : runwayHint; }
  /** dunk-next phase 8: what went wrong, as the booth's blooper hears it — missWhy's own reading, in four words. */
  function missKind(): MissKind {
    if (obstacleClipped) return 'prop';
    if (lob.live || lob.lost) return 'lob';
    if (shortOfIron) return 'short';   // CONTROLLER-TRY-FIX: the jam fell short of the rim — the booth's iron lines, no timing word
    if (slamTiming?.zone === 'late') return 'late';   // DUNK-LIVE-TIMING-FIX LP-01(b): a late iron miss is called late, as the strip and the chip read it
    return slamSeen ? 'early' : 'noSlam';
  }
  function missWhy(): string {
    if (obstacleClipped) return `CAUGHT THE ${obstacle?.spec.label ?? 'PROP'}`;   // the prop ended it, whatever the toss was doing
    if (lob.live || lob.lost) return lob.clanked ? `${lob.label} OFF THE IRON` : lob.over ? `${lob.label} OVER THE GLASS` : `LOST THE ${lob.label}${lob.why ? ` · ${lob.why}` : ''}`;   // Phase 4: and where it went
    // Every press inside the accepted window (the buffer's edge through the close) is a MAKE, so a miss with a press on
    // the record is a press that came in front of it — say that, not "off the iron": it is the one thing the player can fix.
    const named = namedTricks();
    // CONTROLLER-TRY-FIX (C3): the jam came up short of the rim — whatever the press's grade (a CLEAN press can fall short), say that
    // first: SHORT OF THE IRON — MISSED, the branch's own word (its 900 ms flash), never TOO EARLY or LATE.
    if (shortOfIron) { const s = 'SHORT OF THE IRON'; return named ? `${named} · ${s}` : s; }
    // DUNK-LIVE-TIMING-FIX LP-01(a): a press inside the window more than ~0.7 of its half past the beat is iron too (execution under
    // RIM_CLEAN). The strip and the chip read that zone (slamReadout) as LATE, so the banner does too: one verdict — LATE — MISSED, the
    // mirror of TOO EARLY (PM copy, 2026-10-28).
    if (slamTiming?.zone === 'late') { const late = 'LATE'; return named ? `${named} · ${late}` : late; }
    const why = slamSeen ? 'THREW IT AT THE IRON TOO EARLY' : 'NO SLAM';
    return named ? `${named} · ${why}` : why;
  }
  function resolveDunk(ctx: ModeContext): void {
    if (phase === 'resolve') return;
    setPhase('resolve');
    sinceRelease = 0;
    if (!beatSlam) { beatSlam = 'miss'; pushBeats(ctx); }   // dunk-next: the flight ended without a slam on the strip
    qteWindowOpen = false;
    // DUNK-CAR-CLIP R2: the flush is filmed from the flight's cut. This used to snapTo the behind-the-back follow on the resolve —
    // one frame before the CONTACT — while the director stayed in 'fixed' and eased straight back to the cut over ~0.5 s: a whip
    // away and back at the money shot, and the frame at the iron was a head-height shot from behind with the grass behind the rim,
    // where the dunker reads as STANDING on the court (the QA eye's "early windmill on court"). A resolve with no cut (a clip
    // before it) is still in the follow and keeps the snap.
    if (!rimCamCut) ctx.camDirector.snapTo(player.root.position, rim);
    rimCamCut = false;
    ctx.setHud({ slamPulse: false, hint: '', slamBeat: '' });   // DUNK-SOFTS-NAMED: no SLAM! / CATCH IT! left standing under the verdict
    flushHintUp = false;   // DUNK-NO-PRESS-MISS: "Press to flush" went with the line above
    releasePos.copyFrom(ball.getAbsolutePosition());
    finishVariant = turn === 'player' && slamVariant && qteHit && !lob.live && !inOffHand() && !calledAirTrick() ? slamVariant : null;   // DUNK-FLAGSHIP Phase 7
    if (slamVariant && !finishVariant) console.info(`[DUNK-SLAM] variant ${SLAM_VARIANTS[slamVariant].label} not taken (${!qteHit ? 'a miss' : calledAirTrick() ? 'the called trick keeps its flush' : 'the ball is in the off hand'})`);
    aerialClip = pickAerialFinish(qteHit, qteAccuracy, inOffHand(), calledAirTrick()); resolveRealMs = performance.now(); clipTimeAtResolve = clipTime;
    // DUNK-POSTURE-LEGS (L3a): the PERFECT windmill keeps the ball in the hand through the cock-back and the sweep and lets go at
    // the top of it (WINDMILL_RELEASE_T into the finish); every other finish releases on the press as before
    finishRelease = qteHit && !lob.live && aerialClip === SPORT_CLIP.dunkFinishWindmill ? WINDMILL_RELEASE_T : -1; finishT = 0;
    // the finish is paced so it ends with the flush (release + the 0.47 s flush), never a held clip-less pose before CONTACT
    finishRate = finishRelease >= 0 ? Math.min(1, (player.animator.durationOf(aerialClip) ?? 0.85) / (finishRelease + 0.5)) : 1;
    if (lob.live) { setTrail('off'); armSettle(); }   // the lost lob is already bouncing — no clank, the miss is the ball on the floor
    // DUNK-NO-PRESS-MISS (a): NO PRESS, NO IRON. The flight never threw the ball at the rim, so it does not clank off it: it drops
    // away in the air (core/DunkNoPress airDropVelocity, TUNE), with no graze, no ring or net, no thud — onMiss('noSlam')
    else if (missKind() === 'noSlam') { releaseBall(ball); const v = airDropVelocity(releasePos, rim, RIM_RADIUS, ballSim.radius); ballSim.launch(releasePos, new Vector3(v.x, v.y, v.z)); looseBall = true; missAir(ctx); setTrail('off'); armSettle(); dunkHooks.miss('noSlam', hookWho()); if (turn === 'player') flushGate.noteNoSlam(); }
    else if (!qteHit) { releaseBall(ball); ballSim.launch(releasePos, clankOffRim(ball, rim)); looseBall = true; missClank(ctx); setTrail('off'); armSettle(); dunkHooks.miss('rim', hookWho()); }   // juice soft #2, #5; A+ P4
    else if (finishRelease < 0) { jamSec = 0; jamContact = false; jamPrevLive = false; }   // DUNK-HANDS-RIM: a make keeps the ball IN THE PALM — the jam carries it to the iron and lets go there (the windmill's sweep starts its jam at the top)
    armedAir = null; armedGrade = null;
    if (spin.active) console.info(`[DUNK-CUE] contact latch: turn still ${spin.yaw.toFixed(2)} rad at the resolve — settling`);
    if (!qteHit) dropToFloor = true;   // A+ P8 H5: a miss falls from the release height — feet-down is where the stumble lands
    // DUNK-SOFTS-NAMED: the miss reads the frame it happens — the lost lob, the prop, or the iron, under the dunk's name — and
    // the line holds until the panel's number replaces it (the three miss paths used to flash three different banners whose
    // clears raced the verdict, with 1.2 s of nothing on a plain clank)
    if (!qteHit) flash(ctx, `${missWhy()} — MISSED`);
    else { const banner = finishBanner(qteHit, qteAccuracy, inOffHand(), calledAirTrick()); if (banner) flash(ctx, banner); }
    playAir(aerialClip, finishRate);   // A+ P8 H5: holds its last frame in the air; the land clip is feet-down's, the idle loop is the land's
  }

  // ── DUNK MOTION phase 10: THE DUBBLE UP in the air ──────────────────────────────────────────────────────────────────
  /** Over the helper: the legs open around his head, the ball hand comes down onto the ball and takes it, and the hips must pass over
   *  his head (a straddle — the feet go either side of him, so the clear is the HIPS against his head, not the feet). */
  function dubbleTick(ctx: ModeContext, dt: number): void {
    const d = obstacle!.dubble!; const dz = player.root.position.z - d.holderZ;   // + = still coming (the runway is +z of the rim)
    const want = Math.max(0, 1 - Math.max(0, Math.abs(dz) - 0.35) / 0.45);
    straddleK += (want - straddleK) * lowPassK(dt, 0.06);
    if (!dubbleGrabbed) {
      // the hand starts down for the ball by TIME, not distance: a long line crosses the ground at 5 m/s, and 1.1 m before him was 0.2 s —
      // the grab came after the body had passed him, 0.3–0.8 m from the ball (measured over 5 and 10)
      const carryMps = Math.abs(launchZ - (rim.z + FLUSH_Z_AHEAD)) / Math.max(0.2, EASTBAY_TIMING.extend - PLANT_SEC);
      if (dz < Math.max(DUBBLE_REACH_FROM_M, carryMps * DUBBLE_REACH_LEAD_SEC)) dubbleReachK = Math.min(1, dubbleReachK + dt / 0.14);
      const arm = arms[hs('Right')];
      if (arm) {
        arm.hand.computeWorldMatrix(true); ball.computeWorldMatrix(true);
        const gap = Vector3.Distance(arm.hand.getAbsolutePosition(), ball.getAbsolutePosition());
        if (gap < DUBBLE_GRAB_M || dz < -0.1) grabDubble(ctx, gap);
      }
    }
    if (!dubblePassed && dz <= 0) {
      dubblePassed = true; hipsNode?.computeWorldMatrix(true);
      const hy = hipsNode ? hipsNode.getAbsolutePosition().y : player.root.position.y + 0.96;
      if (hy < DUBBLE_HEAD_TOP + 0.04) {
        obstacleClipped = true; setTrail('off'); clipFloorY = 0; clipBackZ = Math.max(player.root.position.z, d.holderZ + 0.5);
        console.info(`[DUBBLE] CLIPPED the helper: hips ${hy.toFixed(2)} under his head ${DUBBLE_HEAD_TOP.toFixed(2)}`);
        clipBlown(ctx);
      } else {
        console.info(`[DUBBLE] over the helper: hips ${hy.toFixed(2)} vs his head ${DUBBLE_HEAD_TOP.toFixed(2)}`);
        // the single helper has no line behind him: he IS the clear; a line is cleared by its own hitbox once it is all behind the body
        if (!obstacleCleared && (obstacle!.spec.bodyCount ?? 1) <= 1) { obstacleCleared = true; onObstacleCleared(ctx); }
      }
    }
  }
  function grabDubble(ctx: ModeContext, gap: number): void {
    ball.computeWorldMatrix(true); const bw = ball.getAbsolutePosition().clone();
    attachBallToHand(ball, player.skeleton, hand('RightHand')); ebState.inLeftHand = hand('RightHand') === 'LeftHand';
    catchWorld.copyFrom(bw); catchPending = true; catchBlend = 0;   // eased from where the hand met it into the palm (the lob's own catch)
    dubbleGrabbed = true; dubbleReachK = 0;
    flash(ctx, 'DUBBLE UP!', 700); SoundKit.play('whoosh', { pitch: 1.2, volume: 0.6 }); hype = Math.min(100, hype + 8);
    console.info(`[DUBBLE] grabbed off his head (gap ${gap.toFixed(2)} m) @${clipTime.toFixed(2)}`);
    if ((obstacle?.spec.bodyCount ?? 1) <= 1) fireDubbleTrick(ctx);   // a single helper: the trick goes with the ball (a line waits for its clear)
  }
  /** THE DUBBLE UP'S TRICK goes with the ball, and over a line only once the line is behind the body: fired at the grab (and over the
   *  helper) its shape — one leg up, one hanging — put the low foot into the standing heads (clipped over 5 and 10, measured). Its timing
   *  is the Dubble Up's, not the cue table's: it only has to start before the slam window opens. */
  function fireDubbleTrick(ctx: ModeContext): void {
    if (!dubbleAir) return; const t = dubbleAir; dubbleAir = null;
    if (phase !== 'cinematic' || qteWindowOpen) { refuse(ctx, `TOO LATE FOR THE ${t.label}`); return; }
    console.info(`[DUBBLE] ${t.id} goes with the ball @${clipTime.toFixed(2)}`);
    fireTrick(ctx, t, 'window');
  }
  /** The ball hand down onto the TOP of the ball on the helper's head (it takes it from above), eased in over the approach to him. */
  function applyDubbleReach(): void {
    if (dubbleReachK <= 0.001 || dubbleGrabbed || !obstacle?.dubble || REACH_OFF) return;
    const side = hs('Right'), arm = arms[side]; if (!arm) return;
    ball.computeWorldMatrix(true); player.root.computeWorldMatrix(true);
    arm.shoulder.computeWorldMatrix(true); arm.elbow.computeWorldMatrix(true); arm.hand.computeWorldMatrix(true);
    const sh = arm.shoulder.getAbsolutePosition(), el = arm.elbow.getAbsolutePosition(), hd = arm.hand.getAbsolutePosition();
    const k = dubbleReachK * dubbleReachK * (3 - 2 * dubbleReachK);
    _reachT.copyFrom(ball.getAbsolutePosition()); _reachT.y += 0.1;
    const want = hd.add(_reachT.subtract(hd).scale(k));
    _reachFwd.set(0, 0, 1).applyRotationQuaternionInPlace(player.root.absoluteRotationQuaternion); _reachFwd.y = 0; _reachFwd.normalize();
    handIkPole.set(side === 'Left' ? -0.7 : 0.7, -0.2, -0.5).applyRotationQuaternionInPlace(player.root.absoluteRotationQuaternion);
    const pole = anatomicalElbowPole(handIkPole, sh, want, Vector3.Up(), _reachFwd);
    const shaped = shapeReach(sh, el, hd, want, pole, undefined, REACH_POLE_CAP * k);
    reachArm(arm, shaped.target, shaped.pole, 1);
    limitElbowSwing(arm, motionDt(), ikFrame, REACH_SWING_RATE_DEG);
  }
  /** The straddle: each thigh swung out about the body's forward line, the way the foot goes AWAY from the other (checked, not assumed). */
  function applyStraddle(): void {
    if (straddleK <= 0.01 || MOTION_OFF) return;
    const ang = (STRADDLE_DEG * Math.PI / 180) * straddleK * straddleK * (3 - 2 * straddleK);
    player.root.computeWorldMatrix(true);
    _reachFwd.set(0, 0, 1).applyRotationQuaternionInPlace(player.root.absoluteRotationQuaternion); _reachFwd.y = 0; _reachFwd.normalize();
    const lf = feet.L, rf = feet.R; if (!lf || !rf) return;
    for (const [side, ft, other] of [['Left', lf, rf], ['Right', rf, lf]] as const) {
      const ul = boneNode(player.skeleton, `${side}UpLeg`); if (!ul) continue;
      ft.computeWorldMatrix(true); other.computeWorldMatrix(true);
      const apart0 = Vector3.Distance(ft.getAbsolutePosition(), other.getAbsolutePosition());
      ul.rotate(_reachFwd, ang, Space.WORLD);
      const walk = (n: TransformNode) => { n.computeWorldMatrix(true); for (const c of n.getChildTransformNodes(true)) walk(c); }; walk(ul);
      if (Vector3.Distance(ft.getAbsolutePosition(), other.getAbsolutePosition()) < apart0) { ul.rotate(_reachFwd, -2 * ang, Space.WORLD); walk(ul); }
    }
  }

  // ── A+ P8 athlete hands (PM brief VENICE-DUNK-A-PLUS-P8, 2026-09-07) ─────────────────────────────────────────────
  /** DUNK-BALL-ARMS-RIM: where the reach sends the ball this frame — the centre over the ring once the ball is above the iron
   *  (or already inside the ring), otherwise a point in front of the front rim and over it, so the ball never climbs through it. */
  /** DUNK-FLAGSHIP P11: the over-the-ring finish is on (the knob; never in ranked, staked or paid play — lib/feel-panel's gate). Read here and nowhere else. */
  const finishOverRing = (): boolean => !switchBlocked() && finishVariant !== 'reverse' && overRingOn(feel('dunk.finishOverRing', FINISH_OVER_RING));
  /** DUNK SWITCH-ON: a staked, ranked or challenge run — the play-changing switches are off there whatever their default. The REVERSE
   *  keeps its own finish (Phase 7b's): measured with everything on, it met the iron inside the ring 4/5 over the ring (one at 483 ms)
   *  against 5/5 on its own finish (P10, 67–350 ms) — the owner's rule: on where it passes. */
  const switchBlocked = (): boolean => typeof location !== 'undefined' && playSwitchBlocked(location.search);
  /** DUNK SWITCH-ON (owner 2026-11-10): the slam variants are ON by default — and OFF in a staked, ranked or challenge run whatever
   *  the default (the card there is the integrity cap's: no new finish, no new difficulty). The feel panel's own gate already keeps
   *  overrides out of those runs; this keeps the new DEFAULT out of them too. */
  const slamVariantsOn = (): boolean => !switchBlocked() && feel('dunk.slamVariants', SLAM_VARIANTS_ON) >= 0.5;
  /** …and the jam's clock for its path: negative while the push is not allowed yet (the REVERSE still turning its back to the iron). */
  const overRingJamSec = (): number => (finishVariant === 'reverse' && reverseLeft() > Math.PI - REVERSE_CONTACT_FROM ? -1 : jamSec);
  /** …and the leg of the path the jam is on (core/DunkOverRing: lift → in → down, forward only), stepped once a frame in the jam. */
  let overLeg: OverRingLeg | null = null, overRootX0 = 0;
  const _aim = { x: 0, y: 0, z: 0 };
  function rimApproachAim(bw: Vector3 | null): { x: number; y: number; z: number } {
    const c = ballSim.radius + 0.01;
    _aim.x = rim.x; _aim.y = rim.y + ballSim.radius + 0.02; _aim.z = rim.z;
    if (!bw || RIM_AIM_OFF) return _aim;
    // DUNK-FLAGSHIP P11 (knob `dunk.finishOverRing`, off = everything below, as shipped): through the jam, up in front of the rim, in over it, down through the middle
    if (finishOverRing() && !replaying && phase === 'resolve' && qteHit && jamSec >= 0 && !jamContact && overLeg) return overRingAim(overLeg, bw, rim, RIM_RADIUS, ballSim.radius, _aim);
    const dx = bw.x - rim.x, dz = bw.z - rim.z, r = Math.hypot(dx, dz);
    // DUNK MOTION phase 9: over the MIDDLE of the ring the hand pushes the ball down THROUGH it (the flush), not onto it
    if (r <= RIM_RADIUS - c + 0.02 && phase === 'resolve' && qteHit) { _aim.y = rim.y - 0.06; return _aim; }
    if (bw.y >= rim.y + 0.02 || r <= RIM_RADIUS - c || r >= RIM_RADIUS + c + 0.25) return _aim;   // over the ring's plane, inside it, or still well short: straight in
    const ux = r > 1e-3 ? dx / r : 0, uz = r > 1e-3 ? dz / r : 1, out = RIM_RADIUS + c + 0.01;
    _aim.x = rim.x + ux * out; _aim.y = rim.y + c * 0.8; _aim.z = rim.z + uz * out;
    return _aim;
  }
  /** H1: on top of the frame's clip pose (after-animations) the ball hand reaches for the rim with the eased weight, so the
   *  wrist LAGS the root into the iron instead of riding the clip rigidly. Pole: outward and slightly back, the dribble's own.
   *  Rotations only (shoulder / elbow) — never a bone translation, never a scale (TwoBoneIK's node-space solve). */
  /** motion-bar (with the owner's own dunks, knob anim.captureMovesOn at 2): the drawn body hangs lower from the top of the jump until the
   *  ball is down, so the ball arm is long at the ring. The root, the ball's way, the hang and the window are untouched. */
  let roomTop = 0, roomFromY = 0;   // the most it was lowered by this flight, and the root's height there
  function armRoomTick(): void {
    if (!hipsNode) return;
    const y = player.root.position.y, from = EASTBAY_TIMING.carryUp - 0.1;
    if (replaying ? !replayAir : y <= 0.02 || !airHeld) { roomTop = 0; roomFromY = 0; }
    const live = phase === 'cinematic' ? clipTime >= from : phase === 'resolve' && qteHit && ((jamSec >= 0 && !jamContact) || hangOn);
    const rep = replayAir && (replayAerial || replayClipNow >= from) && y >= roomFromY * 0.9;
    let want = 0, on = (replaying ? rep : live) && !obstacleClipped && !(lob.live && !lob.caught) && finishVariant !== 'reverse' && captureMovesLevel() >= 2;
    armRoom.lift(hipsNode);
    const arm = on ? arms[ball.parent && ball.parent === arms.Left?.hand ? 'Left' : ball.parent && ball.parent === arms.Right?.hand ? 'Right' : ikSideK > 0.5 ? 'Left' : 'Right'] : undefined;
    if (arm) {
      arm.shoulder.computeWorldMatrix(true); arm.elbow.computeWorldMatrix(true); arm.hand.computeWorldMatrix(true);
      const sh = arm.shoulder.getAbsolutePosition(), el = arm.elbow.getAbsolutePosition(), hd = arm.hand.getAbsolutePosition();
      _reachWant.set(sh.x, rim.y + ballSim.radius, sh.z);   // (the height only: how near the ring he is, is the flight's)
      want = roomFor(sh, _reachWant, Vector3.Distance(sh, el) + Vector3.Distance(el, hd));
    } else on = false;
    if (!on) want = givenBack(roomTop, roomFromY, y);
    armRoom.step(hipsNode, want, clamp((ikScene?.getEngine().getDeltaTime() ?? 16) / 1000, 0, 0.05), !on);
    if (on) { roomTop = armRoom.drop; roomFromY = Math.max(0.06, y); }
  }
  /** lane/motion-dunks (knob dunk.armRoomOn): THE BALL GOES WHERE THE HAND WAS AIMED. The reach aims the ball by its place in the palm before the solve; the solve, the
   *  elbow's limit and the palm's settle then turn the forearm, and the ball with it, 0.2-0.4 m off the point on the dunks whose trick ends at the press: it circled in front
   *  of the ring until the time ran out. Last of all, from the press to the iron, the arm puts the ball itself there (anim/carryTo); eased in from the press. */
  function ballToAim(): void {
    const ws = againW; againW = 0; if (ws <= 0 || phase !== 'resolve' || jamSec < 0 || jamContact || replaying || switchBlocked() || feel('dunk.armRoomOn', ARM_ROOM_ON) < 0.5) return;
    const arm = ball.parent === arms.Left?.hand ? arms.Left : ball.parent === arms.Right?.hand ? arms.Right : null; if (!arm) return;
    const k = clamp(jamSec / AIM_EASE_SEC, 0, 1); if (k < 1) { ball.computeWorldMatrix(true); Vector3.LerpToRef(ball.getAbsolutePosition(), _againAt, k, _againAt); }
    carryTo(arm, ball, _againAt);
  }
  /** lane/motion-dunks (knob dunk.ironGuardOn): …and round the iron, never through it (core/DunkOverRing ironGuardR): the arm holds the ball out in front till it is over. */
  function roundTheIron(): void {
    const dt = clamp((ikScene?.getEngine().getDeltaTime() ?? 16) / 1000, 0, 0.05), arm = ball.parent === arms.Left?.hand ? arms.Left : ball.parent === arms.Right?.hand ? arms.Right : null;
    const live = !!arm && turn === 'player' && !replaying && !lob.live && !whole.on && !switchBlocked() && !obstacleClipped && (phase === 'cinematic' || (phase === 'resolve' && qteHit && jamSec >= 0 && !jamContact)) && feel('dunk.ironGuardOn', IRON_GUARD_ON) >= 0.5
      && (airTrick?.trick.id !== 'behindback' || feel('dunk.armRoomOn', ARM_ROOM_ON) >= 0.5);   // (behind the back goes in off the front lip 0.07 s after the press: held out, its hand would wait 0.4 s as the others do, till dunk.armRoomOn is on)
    if (!live || !arm) { guardM = guardInM = 0; guardOver = revLed = false; handFromIron(dt); return; }
    arm.hand.computeWorldMatrix(true); ball.computeWorldMatrix(true); const b = ball.getAbsolutePosition(), dx = b.x - rim.x, dz = b.z - rim.z, r = Math.hypot(dx, dz), y = b.y - rim.y;
    if (phase === 'resolve' && finishVariant === 'reverse') {   // the reverse: over the middle while he turns, then straight down (core/DunkOverRing reverseWay)
      if (!revLed) { revLed = true; revTurnedAt = -1; _revFrom.copyFrom(_revAt); }
      else if (heldArm === arm && arm.shoulder.rotationQuaternion && arm.elbow.rotationQuaternion) { arm.shoulder.rotationQuaternion.copyFrom(_heldSh); arm.elbow.rotationQuaternion.copyFrom(_heldEl); arm.hand.computeWorldMatrix(true); }   // (on from its own last frame: the clip's arm rolls over up there)
      if (revTurnedAt < 0 && jamSec >= REVERSE_WAY.waitSec && reverseLeft() <= Math.PI - REVERSE_CONTACT_FROM) revTurnedAt = jamSec;
      if (reverseWay(_revFrom, jamSec, revTurnedAt < 0 ? -1 : jamSec - revTurnedAt, _guardAt)) {
        const sh = arm.shoulder.getAbsolutePosition(), el = arm.elbow.getAbsolutePosition(); reverseWithin(_guardAt, sh.subtractToRef(rim, _revSh), (Vector3.Distance(sh, el) + Vector3.Distance(el, b)) * 0.99); _guardAt.addInPlace(rim); carryTo(arm, ball, _guardAt); heldHand(arm); return; }
    } else { revLed = false; _revAt.set(dx, y, dz); }
    if (phase === 'cinematic' && clipTime < EASTBAY_TIMING.rise) guardOver = false; else if (r < IRON_GUARD.r && y >= IRON_GUARD.y + IRON_GUARD.gap) guardOver = true;
    // …and down through the ring clear of the bar's inside (it went down 26 cm from the middle, 2-4 cm into the bar, and the release then set it back out on top of the iron)
    const over = guardOver || (phase === 'resolve' && overLeg === 'down'), inBy = phase === 'resolve' && r < IRON_GUARD.r && (over || finishVariant === 'reverse') ? Math.max(0, r - ironGuardIn(y)) : 0; guardInM = Math.max(inBy, guardInM * Math.exp(-dt / IRON_GUARD.letGoSec));
    const need = over || finishVariant === 'reverse' || dz <= 0 ? 0 : Math.max(0, ironGuardR(y) - r); guardM = Math.max(need, guardM * Math.exp(-dt / IRON_GUARD.letGoSec)); const by = guardM - Math.min(guardInM, r); if (Math.abs(by) < 1e-3 || r < 1e-3) { if (heldK > 0) heldHand(arm); return; }
    _guardAt.set(rim.x + dx / r * (r + by), b.y, rim.z + dz / r * (r + by)); carryTo(arm, ball, _guardAt); heldHand(arm);
  }
  /** …and the arm it held is given back to the clip over a fifth of a second, joint by joint: let go on one frame, the hand jumped 0.2-0.3 m as the ball left it. */
  function heldHand(arm: ArmChain): void { const a = arm.shoulder.rotationQuaternion, b = arm.elbow.rotationQuaternion; if (a && b) { _heldSh.copyFrom(a); _heldEl.copyFrom(b); heldArm = arm; heldK = 1; } }
  /** `now` goes the share `k` of the way from `was` (the last frame's), at most `most` rad; `was` is left on it. Returns how far apart they were. */
  function easeJoint(was: Quaternion, now: Quaternion, k: number, most: number): number {
    const off = 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(was, now)))); Quaternion.SlerpToRef(was, now, Math.min(k, off > 1e-4 ? most / off : 1), was); now.copyFrom(was); return off;
  }
  /** The reverse's guide hand comes off the ball as he turns his back to the ring (anim/animPolish guideHand, drawn only). */
  const guideHandOn = (): boolean => !(phase === 'resolve' && finishVariant === 'reverse' && turn === 'player' && !replaying && !switchBlocked() && feel('dunk.ironGuardOn', IRON_GUARD_ON) >= 0.5);
  function handFromIron(dt: number): void {
    const arm = heldArm, a = arm?.shoulder.rotationQuaternion, b = arm?.elbow.rotationQuaternion; if (heldK <= 0 || !arm || !a || !b || phase !== 'resolve' || replaying || hangOn || whole.on) { heldK = 0; heldArm = null; return; }
    heldK = Math.max(1e-3, heldK - dt / 0.2); const k = Math.min(1, dt / 0.2 / heldK);   // (from where the last frame left it: blended from the held pose itself, the arm changed sides as the clip swung past its opposite)
    const left = Math.max(easeJoint(_heldSh, a, k, GIVE_BACK_RADPS * dt), easeJoint(_heldEl, b, k, GIVE_BACK_RADPS * dt));
    if (heldK <= 1e-3 && left < GIVE_BACK_RADPS * dt) { heldK = 0; heldArm = null; }
    arm.shoulder.computeWorldMatrix(true); arm.elbow.computeWorldMatrix(true); arm.hand.computeWorldMatrix(true);
  }
  function handIkApply(): void {
    // DUNK-HANDS-RIM H4: the jam weight EASES from the hang's reach to the jam's over JAM_RAMP_SEC (it stepped 0.6 → 0.95 on the press frame)
    const wMax = phase === 'resolve' && qteHit && (!contactLatch || hangOn) && !obstacleClipped && finishRelease < 0 ? jamWeight(jamSec, HAND_IK_MAX, HAND_IK_MAX_JAM) : HAND_IK_MAX;
    const w = wMax * handIkT * handIkT * (3 - 2 * handIkT);
    if (!player) return;
    ikFrame++;
    if (whole.w >= 1 && whole.arm >= 1 && !replaying && !hangOn) { limbDrag?.reset(); wristLayer?.reset(); wholeDraw(); return; }   // his own body, whole: no other layer has a say
    applyLimbDrag();       // DUNK MOTION phase 3: first, on the clips' own values — every layer after it writes on top
    postureTick();         // DUNK-POSTURE: this frame's stance (eased between windows) — the spin layer reads its hip-yaw keep
    applySpinLayer();
    armRoomTick();         // motion-bar: room for a long arm, before the reach
    applyPostureLayer();   // DUNK-POSTURE: thoracic / clavicles / head, the rim-locked chest aim, the eyes — before the reach
    if (whole.hung > 0 && whole.body && !replaying) whole.body.hang(whole.hung, hs('Right'), wholeUp(_whUp));   // lane/motion-dunks: hung from that hand, before the reach
    applyWrists();         // DUNK MOTION phase 3: before the reach, which aims the BALL through this frame's palm
    applyPalm();           // DUNK MOTION phase 9: the palm over the ball through the jam, so the reach aims the ball the flush holds
    applyDubbleReach();    // DUNK MOTION phase 10: the hand down onto the ball on the helper's head
    applyStraddle();       // …and the legs open around him

    // (DUNK MOTION phase 8: the off hand's IK onto the ball through the gather is gone. It dates from the one-crouch gather that had no
    // hands of its own; push 1-2's clips author both hands now — on the ball off one foot, swinging off two — and the reach fought
    // them: 4–10 off-arm rolls of 4000–8700°/s a run (p8d–p8h), 2 with it off.)
    // (the Dubble Up: no reach for the iron until the ball is off the helper's head — over a long line he is passed at the carry-up, and the
    // rim reach pulled the ball hand up away from the ball it was going down for: the grab came after him, 0.8 m from the ball)
    if (w > 0.001 && !REACH_OFF && !(obstacle?.dubble && !dubbleGrabbed)) {
      player.root.computeWorldMatrix(true);
      // DUNK-HANDS-RIM H1: the wrist LAGS into the iron — the reach point is a first-order lag (τ WRIST_LAG_TAU, on the flight's
      // own clock through the hang slow-mo) from the clip's hand where the reach came on toward the rim, so the hand trails the
      // body in and decelerates onto the ring instead of riding the weight ramp rigidly
      if (!lagLive) { const seedArm = arms[ikSideK > 0.5 ? 'Left' : 'Right'] ?? arms[hs('Right')]; if (seedArm) { seedArm.hand.computeWorldMatrix(true); lagTarget.copyFrom(seedArm.hand.getAbsolutePosition()); } else lagTarget.set(rim.x, rim.y + HAND_IK_RIM_UP, rim.z); lagLive = true; }
      { const lagScale = phase === 'cinematic' ? (ikScene?.animationTimeScale ?? 1) : 1; const lagDt = (ikScene?.getEngine().getDeltaTime() ?? 16) / 1000 * (Number.isFinite(lagScale) && lagScale > 0 ? lagScale : 1);
        // the reach point is where the BALL goes: resting on the ring (its centre a radius + 2 cm over the rim's centre line) —
        // DUNK-BALL-ARMS-RIM: and it comes OVER the front of the ring. A ball in the palm under the ring's height and inside the
        // iron's shadow aims first at a point just in front of and above the front rim; the straight line to the centre ran it
        // up through the underside of the iron (measured on a late slam: 4–6 frames inside the metal before the contact)
        const over = rimApproachAim(ball.parent ? ball.getAbsolutePosition() : null);
        lagToward(lagTarget, over, lagDt, WRIST_LAG_TAU, lagTarget); }
      handIkTarget.copyFrom(lagTarget);
      if (hangOn && whole.slam && hangHeldSec > 0) { const k = Math.min(1, hangHeldSec / 0.15); Vector3.LerpToRef(lagTarget, _grip, k * k * (3 - 2 * k), handIkTarget); }   // lane/motion-dunks: a hang holds the iron
      // DUNK-CONTROL-JUICE: the reach crossfades between the arms across a hand-off (ikSideK) — a one-frame arm swap moved
      // both hands 0.66 m and threw the ball 0.9 m with them (measured on the eastbay's under-the-leg pass)
      for (const side of ['Right', 'Left'] as const) {
        const ws = w * (side === 'Left' ? ikSideK : 1 - ikSideK);
        const arm = arms[side]; if (!arm || ws <= 0.001) continue;
        handIkPole.set(side === 'Left' ? -0.7 : 0.7, -0.2, -0.5).applyRotationQuaternionInPlace(player.root.absoluteRotationQuaternion);
        // DUNK-SOFTS-NAMED: the weight lives in the TARGET, not in a rotation slerp — the hand is solved at full weight toward
        // the point `ws` of the way from the clip's hand to the rim, the elbow's twist capped in proportion (shapeReach). The
        // old partial-weight slerp flipped the arm 60° in one frame whenever the mocap wind-up put the hand behind the
        // shoulder (aim / pole deltas near ±180°: hand 3.40 → 2.92 m in 17 ms, POWER only); the pull it gave is kept.
        arm.shoulder.computeWorldMatrix(true); arm.elbow.computeWorldMatrix(true); arm.hand.computeWorldMatrix(true);
        const sh = arm.shoulder.getAbsolutePosition(), el = arm.elbow.getAbsolutePosition(), hd = arm.hand.getAbsolutePosition();
        // DUNK-HANDS-RIM H4: the arm that CARRIES the ball is aimed so the BALL meets the iron — the wrist target is pulled back
        // by this frame's palm offset (ball − hand, world), so the ball's centre goes where the reach point is and the hand
        // rides under it (measured before: the wrist ON target with the ball 0.14 m under the ring on the eastbay's left hand)
        _reachT.copyFrom(handIkTarget);
        // IMPROVE (2026-10-06): the ToRef forms — `.subtract` / `.add` / `.scale` made four vectors per arm per frame through the reach
        if (ball.parent === arm.hand) { ball.computeWorldMatrix(true); _reachT.subtractInPlace(ball.getAbsolutePosition()).addInPlace(hd); }
        if (ball.parent === arm.hand) { againW = ws; Vector3.LerpToRef(ball.getAbsolutePosition(), handIkTarget, ws, _againAt); }
        const want = _reachT.subtractToRef(hd, _reachWant).scaleInPlace(ws).addInPlace(hd);
        // DUNK MOTION phase 9: the reach's elbow where an elbow can point (out and back was right for a low arm, backward for one
        // going up to the iron — the elbow trailed behind the hand into the flush)
        _reachFwd.set(0, 0, 1).applyRotationQuaternionInPlace(player.root.absoluteRotationQuaternion); _reachFwd.y = 0; _reachFwd.normalize();
        handIkPole.copyFrom(anatomicalElbowPole(handIkPole, sh, want, Vector3.Up(), _reachFwd));
        const shaped = shapeReach(sh, el, hd, want, handIkPole, undefined, REACH_POLE_CAP * ws);
        reachArm(arm, shaped.target, shaped.pole, 1);
        limitElbowSwing(arm, motionDt(), ikFrame, REACH_SWING_RATE_DEG);   // DUNK MOTION: no one-frame upper-arm roll at full extension
      }
    } else { if (arms.Right) forgetElbowSwing(arms.Right); if (arms.Left) forgetElbowSwing(arms.Left); }
    secondHand();   // lane/motion-dunks: …and the other one beside it, in a two-hand slam
    applyPalm(true);   // …and a small settle after the reach (its re-solve can hand back some of the forearm's turn)
    ballToAim(); roundTheIron();
    // the ball is placed AFTER the reach with this frame's hand matrices — the palm-to-palm blend never lags the arms
    if (whole.w > 0 && !replaying && !hangOn) { wholeDraw(); return; }
    if (activeHandOff && phase === 'cinematic' && !lob.live) runHandOffPath(ball, player.skeleton, activeHandOff.t, activeHandOff.spec, ebState);
    if (catchPending && ball.parent) {   // where the hand met the ball, in the frame of the hand that is about to be rendered — the ease starts from there, not one frame of hand motion away
      catchPending = false; const hand = ball.parent as TransformNode; hand.computeWorldMatrix(true); hand.getWorldMatrix().invertToRef(_invHand); Vector3.TransformCoordinatesToRef(catchWorld, _invHand, catchFrom); ball.position.copyFrom(catchFrom);
    }
    if (catchBlend < 1 && ball.parent) { catchBlend = Math.min(1, catchBlend + (ikScene?.getEngine().getDeltaTime() ?? 16) / 80); const k = catchBlend * catchBlend * (3 - 2 * catchBlend); Vector3.LerpToRef(catchFrom, palmOffsetOf(ball, (ball.parent as TransformNode).name) as Vector3, k, ball.position); }
  }
  /** lane/motion-dunks: the SECOND HAND of the TWO-HAND POWER, on the ball from the way up to the iron while the stick is up (knob dunk.twoHandUpOn, ships 0).
   *  Only the free arm moves: the ball, the arm that has it, the window and the finish are as they were. */
  let secondK = 0; const _second = new Vector3();
  function secondHand(): void {
    const holder = ball.parent as TransformNode | null, side = holder && arms.Left && holder === arms.Left.hand ? 'Left' : holder && arms.Right && holder === arms.Right.hand ? 'Right' : null;
    const up = turn === 'player' && phase === 'cinematic' && clipTime >= TWO_HAND_FROM && !slamVariant && slamVariantOf(slamVariantsOn(), stickX, stickY, feel('dunk.slamPower', SLAM_POWER_ON) >= 0.5) === 'power';
    const on = !!side && !replaying && !lob.live && !inOffHand() && !calledAirTrick() && !obstacle && (up || (phase === 'cinematic' && slamVariant === 'power') || (phase === 'resolve' && finishVariant === 'power' && qteHit && !hangOn)) && feel('dunk.twoHandUpOn', TWO_HAND_UP_ON) >= 0.5;
    secondK = clamp(secondK + (on ? 1 : -1) * ((ikScene?.getEngine().getDeltaTime() ?? 16) / 1000) / TWO_HAND_EASE_SEC, 0, 1); if (secondK <= 0) return;
    const own = arms[side ?? hs('Right')], arm = arms[(side ?? hs('Right')) === 'Left' ? 'Right' : 'Left']; if (!own || !arm) return;
    for (const n of [own.shoulder, arm.shoulder, arm.elbow, arm.hand, ball]) n.computeWorldMatrix(true);
    const sh = arm.shoulder.getAbsolutePosition(), el = arm.elbow.getAbsolutePosition(), hd = arm.hand.getAbsolutePosition(), at = secondWristAt(ball.getAbsolutePosition(), own.shoulder.getAbsolutePosition(), sh), k = secondK * secondK * (3 - 2 * secondK);
    if (side) _second.set(at.x, at.y, at.z);   // (the ball gone, the hand eases off from where it last had it)
    const want = _reachT.copyFrom(_second).subtractInPlace(hd).scaleInPlace(k).addInPlace(hd);
    _reachFwd.set(0, 0, 1).applyRotationQuaternionInPlace(player.root.absoluteRotationQuaternion); _reachFwd.y = 0; _reachFwd.normalize();
    handIkPole.copyFrom(anatomicalElbowPole(handIkPole, sh, want, Vector3.Up(), _reachFwd));
    const shaped = shapeReach(sh, el, hd, want, handIkPole, undefined, REACH_POLE_CAP * k); reachArm(arm, shaped.target, shaped.pole, 1); limitElbowSwing(arm, motionDt(), ikFrame, REACH_SWING_RATE_DEG);
  }
  // ── DUNK MOTION phase 3 (2026-09-23): the limbs a beat behind their clips, and the wrists ─────────────────────────────
  // DUNK MOTION phase 9 (owner: "common sense how you would complete the dunk"): THE HAND COMES OVER THE BALL. From the press to the
  // iron and through it, the ball hand's forearm turns the palm over the ball (down, a touch toward the ring) — it was under the
  // ball at every contact (the wrist 7–36 cm below the ball's centre) and the ball dropped through the ring past it
  let palmK = 0; const _palmWant = new Vector3(); const palmTurn = { Left: 0, Right: 0 };
  /** `settle`: the second pass after the reach — a small correction on top of the turn already made this frame, not a new turn. */
  function applyPalm(settle = false): void {
    const holder = ball.parent as TransformNode | null;
    const side = holder && arms.Left && holder === arms.Left.hand ? 'Left' : holder && arms.Right && holder === arms.Right.hand ? 'Right' : null;
    // from the slam window opening (the arm starts over the top on the way to the iron), not the press — the press is ~0.1 s before the iron
    const on = !!side && !obstacleClipped && ((phase === 'cinematic' && qteWindowOpen) || (phase === 'resolve' && qteHit && (jamSec >= 0 || jamContact)));
    palmK = clamp(palmK + (on ? motionDt() / PALM_OVER_IN_SEC : -motionDt() / PALM_OVER_OUT_SEC), 0, 1);
    if (!side || palmK <= 0.001 || MOTION_OFF) { palmTurn.Left = 0; palmTurn.Right = 0; return; }
    const arm = arms[side]!; ball.computeWorldMatrix(true);
    const bp = ball.getAbsolutePosition();
    _palmWant.set(rim.x - bp.x, 0, rim.z - bp.z); const l = _palmWant.length(); if (l > 1e-4) _palmWant.scaleInPlace(0.35 / l);
    _palmWant.y = -1; _palmWant.normalize();
    const k = palmK * palmK * (3 - 2 * palmK), step = (PALM_TURN_RATE_DEG * Math.PI / 180) * Math.max(1 / 120, motionDt());
    if (settle) pronateToward(arm.elbow, arm.hand, palmOffsetOf(ball, arm.hand.name) as Vector3, _palmWant, k, 110, 0, step * 0.5);
    else palmTurn[side] = pronateToward(arm.elbow, arm.hand, palmOffsetOf(ball, arm.hand.name) as Vector3, _palmWant, k, 110, palmTurn[side], step);
  }
  /** Dev: `?nomotion=1` turns both off (the A/B). */
  const MOTION_OFF = process.env.NODE_ENV === 'development' && typeof location !== 'undefined' && /[?&]nomotion=1/.test(location.search);
  /** This frame's step on the ANIMATION clock (the hang slow-mo slows the clips, so it slows their followers with them). */
  function motionDt(): number {
    const raw = clamp((ikScene?.getEngine().getDeltaTime() ?? 16) / 1000, 0, 0.05);
    const sc = phase === 'cinematic' ? (ikScene?.animationTimeScale ?? 1) : 1;
    return raw * (Number.isFinite(sc) && sc > 0 ? sc : 1);
  }
  function applyLimbDrag(): void {
    if (!limbDrag) return;
    const flying = !MOTION_OFF && (phase === 'cinematic' || phase === 'resolve' || replaying || (airHeld && player.root.position.y > 0.02));
    const dtR = clamp((ikScene?.getEngine().getDeltaTime() ?? 16) / 1000, 0, 0.05);
    bodyW = clamp(bodyW + (flying ? dtR : -dtR) / 0.15, 0, 1);
    if (bodyW <= 0) { limbDrag.reset(); return; }
    // a lob in the air is caught by a hand where the CLIP puts it on the catch beat (CATCH_HAND_OFFSET was measured on the clip):
    // the ball arm follows its clip exactly until the catch — dragged 30–50 ms behind, it met the ball late or lost it (phase-3 lab)
    const skip = lob.live && !lob.caught ? catchArmBones() : undefined;
    limbDrag.apply(motionDt(), bodyW, skip);
  }
  let catchArm: { side: 'Left' | 'Right'; set: Set<TransformNode> } | null = null;
  function catchArmBones(): Set<TransformNode> {
    const side = ebState.inLeftHand ? 'Left' : 'Right';
    if (catchArm?.side !== side) { const a = arms[side]; catchArm = { side, set: new Set(a ? [a.shoulder, a.elbow] : []) }; }
    return catchArm.set;
  }
  /** The wrist curled round a cuffed ball (the windmill, the 360 windmill, rock the cradle). */
  const WRIST_CUFF = 42;
  const CUFF_TRICKS = new Set(['windmill', 'windmill360', 'cradle']);
  function cuffing(): boolean {
    if (!airTrick || !CUFF_TRICKS.has(airTrick.trick.id) || phase !== 'cinematic') return false;
    const ends = airTrick.t0 + (TRICK_READY_AT[airTrick.trick.id] ?? player.animator.durationOf(airTrick.trick.clip) ?? 0.8) / airTrick.rate;
    return clipTime < ends - 0.06;
  }
  function applyWrists(): void {
    if (!wristLayer) return;
    if (bodyW <= 0) { wristLayer.reset(); return; }
    const want: Partial<Record<'Left' | 'Right', number>> = {}, smooth: Partial<Record<'Left' | 'Right', number>> = {};
    ball.computeWorldMatrix(true);
    const bp = ball.getAbsolutePosition(), holder = ball.parent as TransformNode | null;
    const sinceContact = jamContact && flushRealSec > 0 && !replaying ? performance.now() / 1000 - flushRealSec : null;
    for (const side of ['Left', 'Right'] as const) {
      const arm = arms[side]; if (!arm) continue;
      arm.hand.computeWorldMatrix(true); arm.shoulder.computeWorldMatrix(true);
      const hp = arm.hand.getAbsolutePosition(), sp = arm.shoulder.getAbsolutePosition();
      const holds = holder === arm.hand;
      if (holds) lastBallHand = side;
      const snaps = sinceContact != null && lastBallHand === side;
      want[side] = wristFor({ holds, onBall: !holds && !!holder && Vector3.Distance(hp, bp) < 0.24, aboveShoulder: hp.y - sp.y, sinceContact: snaps ? sinceContact : null, jamming: phase === 'resolve' && qteHit && !jamContact });
      // DUNK MOTION phase 6: the windmill family CUFFS the ball — curled against the forearm through the circle (the cradle is the
      // cuffed windmill by definition) — instead of cocking back under it; from the trick's end the flush's wrist takes over
      if (holds && cuffing()) want[side] = WRIST_CUFF;
      if (snaps && sinceContact! < 0.18) smooth[side] = 0.05;   // a wrist flick, not a teleport (0.03 read 1700°/s — past what a wrist does)
    }
    wristLayer.apply(motionDt(), want, bodyW, smooth);
  }
  /** DUNK-BIOMECH: the trick turn, written onto the hips AFTER the clips evaluate (before the wrist reach, which aims at
   *  the world rim). A yaw about the parent's up in the clips' own bind convention (bindFrame.keyedQ), so +1 turn here is
   *  the same sense a Hips [0, 360, 0] key would be. A held pose (an aerial clip that ended) is not re-written by any
   *  animation, so the layer remembers what it wrote and starts from the clip's own value again — never compounds. */
  function applySpinLayer(): void {
    const n = hipsNode; if (!n || !hipsBf || !n.rotationQuaternion) return;
    const spinYaw = replaying ? replaySpinYaw : spin.yaw;
    const q = n.rotationQuaternion;
    const held = hipsLayered && Math.abs(q.x - hipsOut.x) < 1e-6 && Math.abs(q.y - hipsOut.y) < 1e-6 && Math.abs(q.z - hipsOut.z) < 1e-6 && Math.abs(q.w - hipsOut.w) < 1e-6;
    if (!held) hipsRaw.copyFrom(q);
    // DUNK-POSTURE: the hip-yaw strip — the clip's OWN hip yaw (the mocap gather swings the hips ±35°, the fakes turn them
    // 30°) is read off the clip's value in frame space and only `hipYawKeep` of it survives; the turn is added on top. A
    // function of the clip's value (never of the last write), so a held pose cannot compound it.
    const keep = POSTURE_OFF ? 1 : ppPose.hipYawKeep;
    ppClipHipYaw = keep < 0.999 && ppFrame ? frameYawOf(n, hipsRaw, hipsBindChain) : 0;
    const yaw = spinYaw + hipYawStrip(ppClipHipYaw, keep);
    if (Math.abs(yaw) < 1e-4) { if (held) q.copyFrom(hipsRaw); hipsLayered = false; return; }
    const D = hipsBf.keyedQ(n, Quaternion.RotationAxis(Vector3.Up(), yaw)).multiply(hipsBindInv);
    D.multiplyToRef(hipsRaw, q); hipsOut.copyFrom(q); hipsLayered = true;
    n.computeWorldMatrix(true);   // an in-place quaternion write leaves the cached world matrix stale — the reach and any probe read the turned hips
  }

  // ── DUNK-POSTURE (2026-09-08): the Posture Poses layer ──────────────────────────────────────────────────────────
  // Frame space = the product of the LOCAL rotations from the topmost node down (TwoBoneIK's chainRotation, bindFrame's
  // convention): the space every degree key is written in, so a yaw here is the same sense as a Hips [0, +deg, 0] key and
  // the spin layer's own yaw. World enters only through the root's error to the rim (mapped by ppSign) and the head's
  // elevation to the iron (y is y in every frame).
  const hipsBindChain = Quaternion.Identity();
  const _ppQ = Quaternion.Identity(), _ppD = Quaternion.Identity(), _ppV = new Vector3(), _ppRho = Quaternion.Identity();
  // IMPROVE (2026-10-06): the posture layer's per-joint axis and inverse are scratch — `Vector3.Right().rotateByQuaternionToRef(_ppD,
  // new Vector3())` and `Quaternion.Inverse(bindChain)` made three objects a joint a frame. Each axis is consumed by the very next call.
  // DUNK-GARBAGE (2026-10-16): the inverse, the chain, the parent chain and the forward moved to DunkFrameSpace's scratch; the yaw
  // axis is one constant (RotationAxisToRef only reads it — `Vector3.Up()` made a new one per joint a frame).
  const _ppAxis = new Vector3(), PP_UP = new Vector3(0, 1, 0);
  const _ppK = Quaternion.Identity();   // DUNK-GARBAGE: the stance's keyed pose (bindFrame.keyedToRef — keyed's arithmetic, no garbage)
  /** The bone's own axis (x, y, z in its bind frame) in frame space this frame: `_ppD` must hold the bone's chain × bind⁻¹. */
  const ppAxis = (x: number, y: number, z: number): Vector3 => _ppAxis.set(x, y, z).rotateByQuaternionToRef(_ppD, _ppAxis).normalize();
  /** chain rotation × bind⁻¹ into `_ppD`, without allocating (DUNK-GARBAGE 2026-10-16: the chain too — DunkFrameSpace). */
  const ppDelta = (p: PpNode): void => { chainDeltaToRef(p.n, ppFrame!, p.bindChain, _ppD); };
  /** The frame-space yaw of a node's rotation `local` against its bind chain (the clip's own turn: 0 at bind). */
  function frameYawOf(n: TransformNode, local: Quaternion, bindChain: Quaternion): number {
    localDeltaToRef(n, local, ppFrame!, bindChain, _ppD);
    forwardByToRef(_ppD, _ppV);
    return Math.atan2(_ppV.x, _ppV.z);
  }
  /** The frame-space forward of a node NOW against its bind chain: x/z = the yaw, y = the elevation. */
  function frameForwardOf(p: PpNode, out: Vector3): Vector3 {
    chainDeltaToRef(p.n, ppFrame!, p.bindChain, _ppD);
    return forwardByToRef(_ppD, out);
  }
  /** Rotate a node by `rho` in frame space (q' = Rp⁻¹ ∘ ρ ∘ Rp ∘ q): the node turns about the frame's axis, wherever the
   *  chain above it is — the way the solver writes a world delta back as a local. */
  function rotateInFrame(n: TransformNode, rho: Quaternion): void {
    rotateInFrameOf(n, ppFrame!, rho);
  }
  const qEq = (a: Quaternion, b: Quaternion): boolean => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6 && Math.abs(a.z - b.z) < 1e-6 && Math.abs(a.w - b.w) < 1e-6;
  /** The clip's value this frame — or, on a held pose (no animation rewrote the node), the value it held before this layer
   *  wrote it. The layer's own last write is never mistaken for a clip's: it cannot compound. */
  function ppBase(p: PpNode): Quaternion { const q = p.n.rotationQuaternion!; if (!(p.layered && qEq(q, p.out))) p.raw.copyFrom(q); return p.raw; }
  function ppCommit(p: PpNode): void { p.out.copyFrom(p.n.rotationQuaternion!); p.layered = true; }
  function ppNodeFor(name: string): PpNode | null {
    const n = boneNode(player.skeleton, name); if (!n || !hipsBf) return null;
    if (!n.rotationQuaternion) n.rotationQuaternion = Quaternion.FromEulerVector(n.rotation);
    const b = hipsBf.bind.get(n); const Rp = hipsBf.parentRot.get(n) ?? Quaternion.Identity();
    return { n, raw: n.rotationQuaternion.clone(), out: n.rotationQuaternion.clone(), layered: false, bindChain: b ? Rp.multiply(b.q) : Quaternion.Identity() };
  }
  function setupPosture(): void {
    ppFrame = hipsNode ? frameAbove(hipsNode) : null;
    ppNodes.spine = ppNodeFor('Spine'); ppNodes.spine1 = ppNodeFor('Spine1'); ppNodes.spine2 = ppNodeFor('Spine2'); ppNodes.neck = ppNodeFor('Neck'); ppNodes.head = ppNodeFor('Head');
    ppNodes.Left = ppNodeFor('LeftShoulder'); ppNodes.Right = ppNodeFor('RightShoulder');
    ppNodes.offArm = ppNodeFor(`${hs('Left')}Arm`);   // THE 360's TUCK rides the off arm only — the ball arm carries the ball
    for (const k of ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'] as const) llNodes[k] = ppNodeFor(k);   // DUNK-POSTURE-LEGS: the feet and the toes
    llPose = cloneLegPose(LEGS.stance);
    ppPose = clonePose(POSTURE.stance); ppWindow = 'stance'; ppTrick = null; ppAim = 0; ppHeadYaw = 0; ppHeadPitch = 0;
    if (hipsNode && hipsBf) { const b = hipsBf.bind.get(hipsNode); const Rp = hipsBf.parentRot.get(hipsNode) ?? Quaternion.Identity(); hipsBindChain.copyFrom(b ? Rp.multiply(b.q) : Quaternion.Identity()); }
    // the frame's yaw sense: a +yaw in frame space is a +yaw in world unless the import root reflects (Babylon's glTF
    // (1, 1, −1) root) — read off the frame's own world matrix rather than assumed
    ppSign = ppFrame && ppFrame.getWorldMatrix().determinant() < 0 ? -1 : 1;
    const missing = (['spine', 'spine1', 'spine2', 'neck', 'head', 'Left', 'Right'] as const).filter((k) => !ppNodes[k]);
    if (missing.length) console.warn(`[FEL-DUNK] posture layer: no ${missing.join(' / ')} on this rig — that part of the stance is off`);
    else console.info(`[DUNK-PP] posture layer on (frame ${ppFrame?.name ?? '?'}, yaw sense ${ppSign})`);
  }
  /** This frame's stance: the window on the flight's clock (the replay's own clock when it re-flies), the trick's chest
   *  over it while its body plays, eased between windows so a change is a movement, never a pop. */
  function postureTick(): void {
    const dt = clamp((ikScene?.getEngine().getDeltaTime() ?? 16) / 1000, 0, 0.05);
    const rep = replaying && replayAir;
    const t = rep ? replayAirSec * replayRateNow : clipTime;
    let trick: PostureInput['trick'] = null;
    if (rep) { const lt = liveTricks[replayTrickIdx - 1]; const id = lt ? DUNK_TRICK_ID_BY_CLIP[lt.clip] : undefined; if (lt && id) trick = { id, t0: lt.t0, sec: (player.animator.durationOf(lt.clip) ?? 0.8) / lt.speed }; }
    else if (airTrick) trick = { id: airTrick.trick.id, t0: airTrick.t0, sec: (player.animator.durationOf(airTrick.trick.clip) ?? 0.8) / airTrick.rate };
    const inp: PostureInput = {
      phase: rep ? (replayAerial ? 'resolve' : 'cinematic') : phase === 'approach' || phase === 'charge' || phase === 'cinematic' || phase === 'resolve' ? phase : 'other',
      clipTime: t, made: rep ? true : phase === 'resolve' ? qteHit : null, clipped: obstacleClipped && !rep,
      landed: win === 'land', celebrate: liveCelebActive, trick,
    };
    const { window, pose: authored, trick: trickId } = posturePose(inp);
    // phase 8: the stance table was authored against the left-handed clips — its yaws and rolls turn with the mirror
    const pose: PosturePose = RIGHT_HANDED ? { ...authored, spine1: mirrorDeg(authored.spine1), spine2: mirrorDeg(authored.spine2), neck: mirrorDeg(authored.neck), head: mirrorDeg(authored.head) } : { ...authored };
    if (window !== ppWindow || trickId !== ppTrick) { ppWindow = window; ppTrick = trickId; console.info(`[DUNK-PP] ${window}${trickId ? ' · ' + trickId : ''}`); }
    // Modulated BEFORE the ease, so easePose smooths the MODULATED target rather than chasing a raw one. The
    // allowlist means only 'stance' (the runway) is touched; every flight beat is returned untouched.
    const speed01 = Math.min(1, Math.hypot(runwayVel.x, runwayVel.z) / Math.max(0.1, HOLD_RUN_MAX));
    // motion-bar: the owner's own landing folds at the waist and his slam turns the chest away; the fixed shapes held both upright
    if (captureMovesLevel() >= 2 && (window === 'land' || window === 'jam' || trickId)) pose.weight *= window === 'land' ? 0 : 0.5;
    const dyn = dynamicPose(pose, runMotion.signals(speed01, 0, window !== 'stance'), window);
    ppPose = ppOverride ? clonePose(ppOverride) : easePose(ppPose, dyn, lowPassK(dt, POSTURE_TAU));
    // the feet flatten on the way DOWN (a miss's fall, a make's drop after the replay), not on the feet-down frame
    const legWindow = landingClip === DUNK_LAND_ABSORB_CLIP && (window === 'land' || window === 'celebrate') ? null
      : dropToFloor && !rep && window !== 'land' && window !== 'celebrate' ? 'brace' : window;
    llPose = legWindow ? easeLegPose(llPose, legPose(legWindow, trickId), lowPassK(dt, POSTURE_TAU)) : llPose;
  }
  /** Commit to the runway: the hold drives it toward the rim (the stick steers), the jump loads while you run, and the
   *  launch fires at the gather line — or on release, from wherever you are. Called by the press AND by a hold that was
   *  already down when the runway opened. */
  function beginRun(ctx: ModeContext): void {
    if (phase !== 'approach') return;
    if (preloadHold) { refuse(ctx, 'THE CONTEST IS GETTING READY'); return; }   // RUNUP-STALL-2 (a): knob on, dunk 1 waits for the preload
    if (mqVenP1On()) mqL().take('run');   // MQ-VEN P1
    flushPropSetup(ctx);   // IMPROVE (2026-10-06): a pick still settling is built now (it starts rolling when it lands: setupProp)
    setPhase('charge');
    obstacle?.start();   // a rolling prop comes when you commit to the run (owner, 2026-09-16)
    holdRunSpeed = Math.max(2, runUpPeak);
    // DUNK MOTION phase 7: the J comes from the ball-hand side — unless a parkour line (the glass, the bus) owns the path
    curveSide = 0; curveFromD = 0; curveErr0 = 0; runBank = 0; prevRunVx = 0; prevRunVz = 0; strideAdjust = 1;   // phase 8: the J waits for triangle
    playClip(runLoop(), { loop: true });
    if (turn === 'player') mic?.hush();   // THE MIC: the welcome stops when the player runs (the rival runs at once: his intro plays over it)
    mic?.say({ moment: 'dunk.run', priority: 2, crowd: { moment: 'crowd.hype', n: 2 } });
    ctx.setHud({ hint: turn === 'rival' ? `${foe.name} — ON THE RUN` : 'HOLD — running to the rim · GATHER (L2) to go up off two feet · steer with the stick · release early to jump from here' });   // (phase 11: the controls are the player's)
  }

  function applyPostureLayer(): void {
    if (!ppFrame || !hipsBf || !hipsNode) return;
    const dt = clamp((ikScene?.getEngine().getDeltaTime() ?? 16) / 1000, 0, 0.05);
    const P = ppPose, w = POSTURE_OFF ? 0 : clamp(P.weight, 0, 1);
    const bf = hipsBf;
    // 1) the stance: thoracic, clavicles, head — absolute from bind, the clip's (or the held) value under it by 1 − w
    const stanceW = (p: PpNode | null, deg: [number, number, number], ww: number) => { if (!p) return; const base = ppBase(p); Quaternion.SlerpToRef(base, bf.keyedToRef(p.n, deg, _ppK), ww, _ppQ); p.n.rotationQuaternion!.copyFrom(_ppQ); ppCommit(p); };
    const stance = (p: PpNode | null, deg: [number, number, number]) => stanceW(p, deg, w);
    // 0) the lumbar lean, ADDED to the clip's Spine (a pitch about the bone's own right axis in frame space, +X = forward)
    if (ppNodes.spine && Math.abs(P.lean) * w > 0.05) {
      const sp = ppNodes.spine; const base = ppBase(sp); sp.n.rotationQuaternion!.copyFrom(base);
      ppDelta(sp);
      const axis = ppAxis(1, 0, 0);
      Quaternion.RotationAxisToRef(axis, P.lean * w * Math.PI / 180, _ppRho); rotateInFrame(sp.n, _ppRho); ppCommit(sp);
    } else if (ppNodes.spine) { const sp = ppNodes.spine; const base = ppBase(sp); sp.n.rotationQuaternion!.copyFrom(base); ppCommit(sp); }
    stance(ppNodes.spine1, P.spine1); stance(ppNodes.spine2, P.spine2);
    // DUNK MOTION phase 5: THE CHEST FOLLOWS THE ARMS. The stance is one fixed thoracic shape per flight window, so the upper
    // back held still while the arms went overhead and came down (Spine2 still for 33–55 % of the air once the take-off stopped
    // shaking it). A body reaching overhead extends through the thoracic spine, and flexes as the arms come down through the
    // flush: an extension added in proportion to how far the higher hand is over its shoulder, eased, in the air windows only.
    if (ppNodes.spine1 && ppNodes.spine2) {
      // (not while a lob is in the air: the catch point is measured on the clip's hand, and opening the chest carries the hands
      // ~0.14 m back — every runway lob was LOST with it on)
      const inAir = (ppWindow === 'rise' || ppWindow === 'hang' || ppWindow === 'extend' || ppWindow === 'jam') && !(lob.live && !lob.caught);
      let up = 0;
      if (inAir) for (const side of ['Left', 'Right'] as const) { const a = arms[side]; if (!a) continue; a.hand.computeWorldMatrix(true); a.shoulder.computeWorldMatrix(true); up = Math.max(up, clamp((a.hand.getAbsolutePosition().y - a.shoulder.getAbsolutePosition().y) / 0.55, -0.4, 1)); }
      ppOpen += (up - ppOpen) * lowPassK(dt, 0.1);
      if (Math.abs(ppOpen) > 0.01) {
        for (const [pnode, k] of [[ppNodes.spine1, 0.4], [ppNodes.spine2, 0.6]] as [PpNode, number][]) {
          ppDelta(pnode);
          const axis = ppAxis(1, 0, 0);
          Quaternion.RotationAxisToRef(axis, -REACH_OPEN_DEG * ppOpen * k * w * Math.PI / 180, _ppRho); rotateInFrame(pnode.n, _ppRho); ppCommit(pnode);
        }
      }
    }
    for (const side of ['Left', 'Right'] as const) stance(ppNodes[side], [0, CLAVICLE_SIGN[side].forward * P.forward, CLAVICLE_SIGN[side].shrug * P.shrug]);
    stance(ppNodes.neck, P.neck); stance(ppNodes.head, P.head);
    // 1b) THE BODY AROUND THE 360 (DunkSpinBody): the off arm tucks to drive the turn and opens at the catch to stop it,
    //     the axis leans into the rotation, and the head lets the rim go and finds it again. Only while a turn is live.
    const spinRec = replaying ? null : spin.record;
    // (lane/motion-dunks: his own body turns with its own arm, lean, head and shoulders: the layer lets it, and has the ring again as the turn comes home)
    const ownRec = spinBodyOn() ? (replaying ? liveSpin : spin.record) : null, ownSpot = ownRec?.turns ? smoothSpot(spinProgress(ownRec, replaying ? replayClipNow : clipTime)) : -1;
    const sb = ownSpot >= 0 ? { tuck: 0, tilt: 0, spot: ownSpot } : spinRec ? spinBody(spinProgress(spinRec, clipTime), spinRec.turns) : { tuck: 0, tilt: 0, spot: 1 };
    if (sb.tuck > 0.02 && ppNodes.offArm) {
      // the clip's own arm is still under it: this pulls TOWARD a tucked elbow by the tuck's weight, never replaces it
      stanceW(ppNodes.offArm, SPIN_TUCK, clamp(sb.tuck * SPIN_TUCK_WEIGHT * w, 0, 1));
    }
    if (Math.abs(sb.tilt) > 0.05) {
      for (const [pnode, k] of [[ppNodes.spine1, 0.45], [ppNodes.spine2, 0.55]] as [PpNode | null, number][]) {
        if (!pnode) continue;
        ppDelta(pnode);
        const axis = ppAxis(0, 0, 1);
        Quaternion.RotationAxisToRef(axis, sb.tilt * k * w * Math.PI / 180, _ppRho); rotateInFrame(pnode.n, _ppRho); ppCommit(pnode);
      }
    }
    // 2) the rim-locked chest aim: the chest's frame-space yaw vs where the rim is (the turn subtracted), split over the two
    //    thoracic bones, capped at a hip–shoulder separation, eased so the aim never jitters against the clip
    const rootYaw = player.root.rotationQuaternion ? player.root.rotationQuaternion.toEulerAngles().y : player.root.rotation.y;
    const rootErr = wrapRad(Math.atan2(rim.x - player.root.position.x, rim.z - player.root.position.z) - rootYaw);
    const spinYaw = replaying ? replaySpinYaw : spin.yaw;
    const kAim = lowPassK(dt, AIM_TAU);
    if (ppNodes.spine2) {
      frameForwardOf(ppNodes.spine2, _ppV); ppChestYaw = Math.atan2(_ppV.x, _ppV.z);
      const want = chestAimCorrection(ppChestYaw, spinYaw, rootErr, ppSign) * P.chestAim * w * (ownSpot >= 0 ? ownSpot : 1);
      ppAim += (want - ppAim) * kAim;
      if (Math.abs(ppAim) > 1e-4) {
        const parts: [PpNode | null, number][] = [[ppNodes.spine1, AIM_SPLIT[0]], [ppNodes.spine2, AIM_SPLIT[1]]];
        for (const [p, k] of parts) { if (!p) continue; Quaternion.RotationAxisToRef(PP_UP, ppAim * k, _ppRho); rotateInFrame(p.n, _ppRho); ppCommit(p); }
      }
    }
    // 3) the eyes: the neck and the head turn and tilt toward the iron on top of the chest (a dunker watches the rim, not the
    //    floor) — measured on the head, split over the two bones
    if (ppNodes.head) {
      const hp = ppNodes.head;
      frameForwardOf(hp, _ppV);
      const headYaw = Math.atan2(_ppV.x, _ppV.z), headEl = Math.asin(clamp(_ppV.y, -1, 1));
      hp.n.computeWorldMatrix(true); const hw = hp.n.getAbsolutePosition();
      const el = Math.atan2(rim.y - hw.y, Math.max(0.3, Math.hypot(rim.x - hw.x, rim.z - hw.z)));
      // the spot: through a turn the head holds the rim, loses it as the shoulders pass, and snaps back on
      const eyeW = P.eyes * w * sb.spot;
      const wantYaw = clamp(wrapRad(spinYaw + ppSign * rootErr - headYaw), -HEAD_YAW_CAP, HEAD_YAW_CAP) * eyeW;
      const wantPitch = clamp(el - headEl, -HEAD_PITCH_CAP, HEAD_PITCH_CAP) * eyeW;
      ppHeadYaw += (wantYaw - ppHeadYaw) * kAim; ppHeadPitch += (wantPitch - ppHeadPitch) * kAim;
      const parts: [PpNode | null, number][] = [[ppNodes.neck, EYES_SPLIT[0]], [hp, EYES_SPLIT[1]]];
      for (const [p, k] of parts) {
        if (!p) continue;
        if (Math.abs(ppHeadYaw) > 1e-4) { Quaternion.RotationAxisToRef(PP_UP, ppHeadYaw * k, _ppRho); rotateInFrame(p.n, _ppRho); }
        if (Math.abs(ppHeadPitch) > 1e-4) {
          // pitch about the bone's own right axis in frame space (+X = forward / down in every clip key, so up is −pitch)
          ppDelta(p);
          const axis = ppAxis(1, 0, 0);
          Quaternion.RotationAxisToRef(axis, -ppHeadPitch * k, _ppRho); rotateInFrame(p.n, _ppRho);
        }
        ppCommit(p);
      }
    }
    // 3b) LL — the feet and the toes (DUNK-POSTURE-LEGS): no pose clip keys them, so they held the run loop's last frame through
    //     the flight and the land stood on the toes; an absolute pose per window (0 weight on the runway: the loops own their feet)
    //     The foot's target is a WORLD elevation (0 = the sole flat on the floor whatever the shin does, − = pointed): measured
    //     on the foot's own forward in frame space (y is y in every frame), corrected about its right axis, capped, eased.
    { const L = llPose, wl = POSTURE_OFF ? 0 : clamp(L.weight, 0, 1);
      for (const side of ['Left', 'Right'] as const) {
        const pf = llNodes[`${side}Foot`];
        if (pf) {
          const base = ppBase(pf); pf.n.rotationQuaternion!.copyFrom(base);   // the clip's (or the held) ankle, this frame
          let want = 0;
          if (wl > 0.001) {
            frameForwardOf(pf, _ppV); const el = Math.asin(clamp(_ppV.y, -1, 1));
            want = clamp(L.footPitch * Math.PI / 180 - el, -FOOT_PITCH_CAP * Math.PI / 180, FOOT_PITCH_CAP * Math.PI / 180) * wl;
          }
          llPitch[side] += (want - llPitch[side]) * kAim;
          if (Math.abs(llPitch[side]) > 1e-4) {
            ppDelta(pf);
            const axis = ppAxis(1, 0, 0);
            Quaternion.RotationAxisToRef(axis, -llPitch[side], _ppRho); rotateInFrame(pf.n, _ppRho);   // +X tips the toes down: up is −pitch
          }
          ppCommit(pf);
        }
        if (wl > 0.001) stanceW(llNodes[`${side}ToeBase`], [L.toeCurl, 0, 0], wl);
      }
    }
    // 4) fresh world matrices top-down from the hips (a forced compute reads the parent's CACHED matrix): the reach solves
    //    against this frame's shoulders, the ball rides this frame's hand (DUNK-GARBAGE: the same walk, on pooled child lists)
    computeWorldMatricesDown(hipsNode);
  }
  /** Dev probes (`__FEL_DEV__.dunkPosture`): the live window / stance / corrections, and an override to force a stance. */
  const postureDevHandle = {
    get: () => ({ rim: { x: rim.x, y: rim.y, z: rim.z }, ballRadius: ballSim?.radius ?? 0.12, replayRider: replay?.riderName ?? '', replayRiderLocal: replay ? { x: replay.riderLocal.x, y: replay.riderLocal.y, z: replay.riderLocal.z } : null, handOff: !!activeHandOff, window: ppWindow, trick: ppTrick, pose: ppPose, legs: llPose, phase, clipTime, replaying, lob: { ...lob }, prop, glass: { ...glass }, dribble: dribble ? { active: dribble.active, phase: dribble.phase } : null, gather: gatherLatched, finishRelease, jamSec, jamContact, hangOn, hangSec, handIkT, aimDeg: ppAim * 180 / Math.PI, chestYawDeg: ppChestYaw * 180 / Math.PI, clipHipYawDeg: ppClipHipYaw * 180 / Math.PI, headYawDeg: ppHeadYaw * 180 / Math.PI, headPitchDeg: ppHeadPitch * 180 / Math.PI, sign: ppSign, off: POSTURE_OFF,
      obstacle: obstacle ? { label: obstacle.spec.label, clearance: obstacle.spec.clearance, nearZ: obstacle.nearZ, farZ: obstacle.farZ, peak: obstacle.peak, profile: obstacle.profile } : null, obstacleOver, obstacleCleared, obstacleClipped, obstacleMargin: Number.isFinite(obstacleMargin) ? obstacleMargin : null, rimCamCut }),
    set override(p: PosturePose | null) { ppOverride = p; },
    get override(): PosturePose | null { return ppOverride; },
  };
  /** H5: every player clip goes through here. Babylon raises a group's end observable on stop() as well, so a chained onEnd
   *  used to fire the moment its clip was superseded — measured: the land crouch was cut to idle 150 ms in by the aerial's
   *  own chain. A superseded clip's chain is dead; only a clip that ends on its own runs it (and, with no chain, the idle
   *  loop — neverBindPose's contract, gated the same way). */
  /** HOOPS-DEPTH S8: the runway's loop — the dribbling run when the body owns it (a body built outside the dunk scope keeps `run`). */
  function runLoop(): string {
    const owned = player.animator.clipNames;
    return owned.has(RUNWAY_LOOP) || owned.has('bball_mc_dribble_run') ? RUNWAY_LOOP : SPORT_CLIP.moveLoop;
  }
  /** DUNK-FLAGSHIP (a): the runway loop's pace for a run at `mps` — the shipped pace (strideRate × RUNWAY_PIN for the capture) as one
   *  reference, so the owner can try another through the feel panel (dunk.runwayStrideScale; core/DunkFlagship has the measurement). */
  function runwayRate(mps: number): number {
    if (!player.animator.clipNames.has('bball_mc_dribble_run')) return strideRate(mps) * runwayPin(runLoop());
    return Math.min(RUNWAY_RATE_MAX, Math.max(RUNWAY_RATE_MIN, mps / (RUNWAY_STRIDE_MPS * feel('dunk.runwayStrideScale', RUNWAY_STRIDE_SCALE))));
  }
  /** RUNWAY_PIN when `name` is the runway loop and the body plays its capture (the authored clip keeps its own pace). */
  function runwayPin(name: string): number {
    return name === RUNWAY_LOOP && player.animator.clipNames.has('bball_mc_dribble_run') ? RUNWAY_PIN : 1;
  }
  function playClip(name: string, opts: PlayOpts = {}): AnimationGroup | null {
    // DUNK-HANDS-RIM H5: the idle / rest loop is refused while the body is in the air on a flight — the dunk clip (or its held
    // last frame) owns the body through CONTACT and the fall; feet-down is the only way to the land clip and the idle
    if (opts.loop && name === SPORT_CLIP.idle && (phase === 'cinematic' || phase === 'resolve') && player.root.position.y > 0.05) { console.warn(`[HANDS] idle refused in the air (${phase}, y ${player.root.position.y.toFixed(2)})`); return null; }
    const token = ++clipToken;
    if (opts.loop) { const pin = runwayPin(name); return player.animator.play(name, pin === 1 ? opts : { ...opts, speedRatio: (opts.speedRatio ?? 1) * pin }); }
    return player.animator.play(name, { ...opts, onEnd: () => {
      if (token !== clipToken) return;
      if (opts.onEnd) opts.onEnd(); else player.animator.play(SPORT_CLIP.idle, { loop: true });
    } });
  }
  /** H5: an aerial clip — the finish at resolve, a trick in the hang. Ends on its own in the air → holds its last frame
   *  (nothing else writes the pose; there is no bind pose to fall to); feet-down plays the land clip. */
  /** DUNK-BALL-ARMS-RIM: the flow INTO the hang from a clip that ran out (the launch, a trick) is a short fade. A clip ended on its
   *  own holds its last frame, so the hang's fade reads as a blend from that held pose — but a finish that supersedes the hang
   *  mid-fade restarts the animator's ramp at the hang's FULL weight, and the half-faded pose snapped onto the hang in one frame
   *  (measured: both hands 0.41–0.61 m in a frame on the resolve, the miss's clank and the self-lob's tomahawk, noreach and
   *  noposture alike). A fade that is over before a resolve can land leaves nothing to snap. */
  function playAir(name: string, speedRatio = 1, fadeSec?: number): void {
    airHeld = true;
    playClip(name, { speedRatio, ...(fadeSec != null ? { fadeSec } : {}), onEnd: () => {
      // DUNK-CONTROL-JUICE: a trick that runs out while the flight is still rising flows into the hang (measured: the scorpion
      // left 19 frames with no clip on the body before the finish); the hang itself, or any aerial after the resolve, holds
      if (phase === 'cinematic' && !WAITING_CLIPS.has(name)) { const c = carryClip(); console.info(`[HANDS] ${name} → ${c}`); playAir(c, carryRateToResolve(c), CARRY_FLOW_FADE_SEC); return; }
      // DUNK-BIOMECH: the replay's re-fired trick flows into the hang too (it held a frozen last frame for ~0.5 s of replay — 46 clip-less frames measured)
      if (replaying && replayAir && !replayAerial && !WAITING_CLIPS.has(name)) { const c = carryClip(); console.info(`[HANDS] replay ${name} → ${c}`); playAir(c, replayRateNow, CARRY_FLOW_FADE_SEC); return; }
      if (replaying || player.root.position.y > 0.05) console.info(`[HANDS] hold ${name}`); else landNow();
    } });
  }
  /** The hang paced to last until the resolve (the rival's hop trick): a 0.35 s takeoff flowed into a 0.8 s hang that ran out
   *  0.24 s before the finish — 12 frames with no clip on the body (measured on the duel's plain launch). */
  function carryRateToResolve(clip: string): number {
    const left = Math.max(0.3, EASTBAY_TIMING.extend + slamWindowBase() / 2 + 0.05 - clipTime);
    const hang = player.animator.durationOf(clip) ?? 0.8;
    return Math.max(0.35, Math.min(1, hang / left));
  }
  /** DUNK MOTION phase 4: which carry-up the flight waits in — the plain POWER flight is the owner's capture, which arrives with
   *  BOTH hands overhead; a caught lob or a called trick carries it in the hand it is in. */
  function carryClip(): string {
    // DUNK MOTION phase 7: a plain flight carries the way it left the floor — the one-foot take-off with the ball hand, the two-foot
    // (the owner's capture) with both
    if (!airTrick && !lob.caught) return launchFoot === 'one' ? CARRY.Right : CARRY.Both;
    return inOffHand() ? CARRY.Left : CARRY.Right;
  }
  /** DUNK MOTION phase 7: which foot this run-up is going up off (the L2 gather, or too slow to one-foot, is two). */
  function footNow(): 'one' | 'two' { return isDubble(prop) ? 'two' : takeoffFor(Math.max(runUpPeak, holdRunSpeed), gatherHeld); }   // the Dubble Up goes off two (Chen)
  /** The take-off clip: the POWER flight goes up off the foot the run-up chose — the one-foot take-off (the knee drive, the arm
   *  strike, the lead leg's drop) or the owner's own two-foot capture. Flashy / signature keep their own. */
  function launchClip(): string {
    return style === 'power' && MOCAP_DUNK && launchFoot === 'one' ? 'dunk_take_off_one' : STYLE_CLIP[style];
  }
  /** H5: feet-down — the land clip, then the idle loop. Once per attempt. */
  function landNow(fadeSec?: number): void {
    if (!airHeld) return;
    airHeld = false; setWin('land');
    console.info(`[HANDS] land ${landingClip}${fadeSec !== undefined ? ` (fading in ${Math.round(fadeSec * 1000)} ms before touchdown)` : ''}`);
    // DUNK SWITCH-ON: the deep absorb in its place (knob dunk.landAbsorbDeep, on; 0 = the shipped absorb exactly). Presentation only.
    const deep = landingClip === DUNK_LAND_ABSORB_CLIP && feel('dunk.landAbsorbDeep', LAND_ABSORB_DEEP) >= 0.5;
    const clip = deep ? LAND_ABSORB_DEEP_CLIP : landingClip;
    // …and the legs take the rest of the fall: anim/LandingAbsorb re-solves them after the clip, the feet held where they are, deeper
    // the harder the fall (dropVy, the drop's own speed; a landing at feet-down live has fallen at least that fast)
    if (deep && ikScene && player) { landAbsorb ??= mountLandingAbsorb(ikScene, player.skeleton, player.root, { auto: false, intensity: LAND_ABSORB_INTENSITY }); landAbsorb.impact(Math.max(dropVy, LAND_ABSORB_MIN_MPS)); }
    if (whole.on) { landAbsorb?.dispose(); landAbsorb = null; }   // (a whole take lands on its own legs)
    playClip(clip, { ...(fadeSec !== undefined ? { fadeSec } : {}), onEnd: () => { playClip(SPORT_CLIP.idle, { loop: true }); setWin('run'); } });
  }

  // ── DUNK-CONTROL-JUICE (2026-09-08): runway tricks, the lob, the catch ──────────────────────────────────────────
  function resetLob(): void { lobScoop.called = false; lobScoop.on = false; lobScoop.met = 1; lobMarker?.clear(); oopWound = false; whiffGap = Infinity; glassArmed = false; lob.live = false; lob.thrown = false; lob.caught = false; lob.lost = false; lob.label = ''; lob.kind = 'plain'; lob.glass = false; lob.over = false; lob.bounces = 0; lob.wantBounces = 0; lob.env = ''; lob.clanked = false; lob.t = 0; lob.due = 0; lob.catchT = LOB_CATCH_CLIP_T; lob.why = ''; lob.runCueAt = -1; lob.runCued = false; }
  function resetRunway(): void { teachHint = ''; pendingBeat = null; runwayBeat = null; runwayT = 0; runwayReleased = false; runwayLabels = []; runwayDifficulty = 0; launchQueued = false; airTrick = null; runwayToken++; }
  /** A runway beat owns the body until it ends (the per-frame run / idle loops stand aside); the run keeps going under it. */
  function startRunwayBeat(ctx: ModeContext, rt: RunwayTrick): void {
    // DUNK-POSTURE-LEGS: a beat's clip takes the ball from the PALM — mid-bounce it waits for the ball to come back up (a snap from
    // the floor to the hand was a 0.53 m ball jump on the self-lob's auto-toss)
    if (dribble?.active && !atPalm(dribble.phase, 0.12)) { pendingBeat = rt; return; }
    pendingBeat = null;
    flushPropSetup(ctx);   // IMPROVE (2026-10-06): a toss onto a prop needs the prop that was picked, not the one before it
    dribble?.update(0, 0, false); gatherLatched = false; gatherStride = false; gatherRun = null;
    runwayBeat = rt; runwayT = 0; runwayReleased = false;
    const token = ++runwayToken;
    setWin('gather');
    console.info(`[DUNK-TRICK] runway ${rt.id}`);
    playClip(rt.clip, { fadeSec: 0.08, onEnd: () => { if (token === runwayToken) endRunwayBeat(); } });
    flash(ctx, rt.label, 650);
    runwayLabels.push(rt.label); runwayIds.push(rt.id); runwayDifficulty += rt.difficulty;
    SoundKit.play('whoosh', { pitch: rt.id === 'handspring' || rt.id === 'cartwheel' ? 0.8 : 1.2, volume: 0.4 });
    ctx.camDirector.pulse(0.3, 0.35);
    // the kick-up drops the ball to the foot: it leaves the hand at once and falls ONTO the kicking foot for the contact (DUNK MOTION
    // phase 10b — it used to free-fall to the floor a stride away while the foot kicked the air, and the lob left from the floor)
    if (rt.id === 'kickup') {
      releasePos.copyFrom(ball.getAbsolutePosition()); releaseBall(ball); ballSim.stop();
      kickDropFrom.copyFrom(releasePos).subtractInPlace(player.root.position);
      lob.live = true; lob.thrown = true; lob.label = rt.label;
    }
  }
  const kickDropFrom = new Vector3(), _kickFoot = new Vector3();
  /** Where the kicking foot holds the ball (world): over the instep, a ball's radius up — the right foot, mirrored onto the rig. */
  function kickFootPoint(out: Vector3): Vector3 | null {
    const foot = boneNode(player.skeleton, `${hs('Right')}Foot`), toe = boneNode(player.skeleton, `${hs('Right')}ToeBase`);
    if (!foot) return null;
    foot.computeWorldMatrix(true); out.copyFrom(foot.getAbsolutePosition());
    if (toe) { toe.computeWorldMatrix(true); Vector3.LerpToRef(out, toe.getAbsolutePosition(), 0.6, out); }
    out.y += BALL_R_KICK;
    return out;
  }
  /** Phase 10b: the kick-up's ball, from the hand onto the foot — falling (eased in, like gravity) with the runner, landing on the
   *  instep at the contact. Runs every frame of the beat until the kick. */
  function kickDropTick(rt: RunwayTrick): void {
    if (rt.id !== 'kickup' || runwayReleased || rt.releaseAt == null) return;
    const to = kickFootPoint(_kickFoot); if (!to) return;
    const u = clamp(runwayT / rt.releaseAt, 0, 1), k = u * u;
    const x = player.root.position.x + kickDropFrom.x, y = player.root.position.y + kickDropFrom.y, z = player.root.position.z + kickDropFrom.z;
    ball.position.set(x + (to.x - x) * k, y + (to.y - y) * k, z + (to.z - z) * k);
  }
  const onGlass = (h: V3): boolean => h.x >= glass.xMin && h.x <= glass.xMax && h.y >= glass.yMin && h.y <= glass.yMax;
  /** Phase 4: the glass oop's flight from the passer's hand `from` that meets the board OOP_GLASS_HIT_OVER_RIM_M over the iron on its
   *  way to the rise-beat catch (bisected, as the standing throw's is); null when no such throw meets the board. */
  function oopGlassFlight(from: Vector3): number | null {
    const to = v3(catchPointNow(GLASS_RUN_CATCH_CLIP_T)), f = v3(from), want = rim.y + OOP_GLASS_HIT_OVER_RIM_M;
    let lo = 0.45, hi = 2.5;
    for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; const g = glassLobVelocity(f, to, glass.z, mid); if (!g || g.hit.y < want) lo = mid; else hi = mid; }
    const g = glassLobVelocity(f, to, glass.z, hi);
    return g && onGlass(g.hit) ? hi : null;
  }
  /** When the take-off comes, s from a runway beat's release (`beatLeft` of its clip still to play, `dist` to the line at the
   *  release): on the run, the rest of the beat at its runScale, then the hold-run ramp with the gather (THE GATHER STRIDE: the
   *  beat owns the body until it ends); standing, the stick's run in at 6 m/s, then the hold ramps past it. */
  function runwayLaunchIn(rt: RunwayTrick, holdV: number, dist: number, beatLeft: number, onRun: boolean): number {
    const vEnd = Math.min(HOLD_RUN_MAX, holdV + HOLD_RUN_RAMP * beatLeft);
    const dBeat = rt.runScale * (holdV * beatLeft + 0.5 * (vEnd - holdV) * beatLeft);
    const runTime = onRun
      ? beatLeft + runTimeToLineGather(Math.max(0, dist - dBeat), vEnd, HOLD_RUN_MAX, HOLD_RUN_RAMP, gatherStrideSpec())
      : lobFlightTime(dist, 6.5, false, 0) + 0.15 + beatLeft * (1 - rt.runScale);
    return Math.max(runTime, beatLeft);
  }
  /** Phase 4: how long until the dribble brings the ball back to the palm (s) — a runway beat waits for it (startRunwayBeat). */
  function palmWaitSec(): number {
    if (!dribble?.active) return 0;
    const ph = dribble.phase; if (atPalm(ph, 0.12)) return 0;
    const hz = strideClock.lockHz > 0 ? strideClock.lockHz : 2.8;   // on the run the bounce is locked to the stride; else the fast rate
    return Math.max(0, (1 - 0.12 - ph) / hz);
  }
  /** Phase 4: the OFF THE GLASS prop throws when the throw it would make (the beat started now, released at the clip's key) meets
   *  the glass low enough on the board (core/DunkFlagship glassThrowDue), or at the last release that still clears the iron. */
  function glassPropDue(): boolean {
    const rt = runwayTrickById('offglass'); const rA = rt.releaseAt ?? 0.3;
    const beatLeft = Math.max(0, (player.animator.durationOf(rt.clip) ?? rt.sec) - rA);
    // the beat waits for the ball to come back to the palm (startRunwayBeat's pendingBeat): measured, a throw that ignored the wait
    // left up to a dribble late — past the line, under the iron's lip (CLANK, 2 of 7 sweep runs)
    const w = palmWaitSec(), v0 = Math.min(HOLD_RUN_MAX, holdRunSpeed + HOLD_RUN_RAMP * w);
    const dW = 0.5 * (holdRunSpeed + v0) * w;
    const vRel = Math.min(HOLD_RUN_MAX, v0 + HOLD_RUN_RAMP * rA);
    const dRel = dW + rt.runScale * (v0 * rA + 0.5 * (vRel - v0) * rA);
    const dist = player.root.position.z - gatherLine() - dRel;
    if (dist <= GLASS_RELEASE_MIN_M) return true;
    const tf = runwayLaunchIn(rt, vRel, dist, beatLeft, true) + GLASS_RUN_CATCH_CLIP_T;
    const b = ball.getAbsolutePosition();
    const g = glassLobVelocity({ x: b.x, y: player.root.position.y + SELF_LOB_RELEASE_Y, z: player.root.position.z - dRel }, v3(catchPointNow(GLASS_RUN_CATCH_CLIP_T)), glass.z, tf);
    return glassThrowDue(g ? g.hit.y : Infinity, rim.y, dist);
  }
  function runwayTick(ctx: ModeContext, dt: number): void {
    if (!runwayBeat) return;
    runwayT += dt;
    const rt = runwayBeat;
    kickDropTick(rt);
    if (rt.releaseAt != null && !runwayReleased && runwayT >= rt.releaseAt) {
      runwayReleased = true;
      if (rt.id === 'kickup') { ballSim.stop(); if (kickFootPoint(_kickFoot)) ball.position.copyFrom(_kickFoot); SoundKit.play('uiTick', { pitch: 0.6, volume: 0.5 }); }   // the flick: it leaves from the foot
      const from = ball.getAbsolutePosition().clone();
      // the toss arrives at the catch beat: the run to the takeoff line (slower under the rest of this beat, and the beat must
      // end before the takeoff), then the flight's own catch beat — real seconds on the runway, clip seconds in the air
      // the beat ends when its CLIP ends: the back handspring's clip is shorter than the trick's nominal sec (0.63 vs 0.8 measured), so
      // a toss timed on the nominal beat arrived 0.12 s after the hand — the cartwheel's self-lob LOST on every run
      const beatLeft = (player.animator.durationOf(rt.clip) ?? rt.sec) - runwayT;
      // DUNK-SOFTS-NAMED: the run to the line on the HOLD-RUN RAMP (2 → 7 m/s at 6 m/s²) — the toss was timed at the speed of the
      // throw frame as if it held, so a RUN pressed from standing (the pad's way: no stick pre-run, speed 3.4 at the throw)
      // reached the line 0.6 s before the ball did — the kick-up was caught at 0.81, the self-lob at 0.91, the cartwheel LOST
      const dist = Math.max(0, player.root.position.z - gatherLine());
      // THE GATHER STRIDE (2026-09-18): the beat OWNS the body until it ends (no gather under it), so the run under the beat is the ramp
      // at the beat's runScale, and only the remainder is run with the gather — timing the whole distance on the gather threw the
      // kick-up 0.37 s long and the cartwheel's self-lob 5 m high (both LOST, measured)
      const tLaunch = runwayLaunchIn(rt, holdRunSpeed, dist, beatLeft, phase === 'charge');   // (Phase 4: factored out, unchanged — the glass prop predicts with it)
      chargeAtLaunch = Math.max(charge, Math.min(1, (phaseSec + tLaunch) / 1.1));   // the keyboard's hold ramps over 1.1 s; a pad's depth is what it is
      // Phase 4: on the run the glass lob is caught on the RISE beat (a hang-beat catch from the run met the glass over the board)
      if (rt.id === 'offglass') { const ct = phase === 'charge' ? GLASS_RUN_CATCH_CLIP_T : GLASS_CATCH_CLIP_T; throwGlassLob(ctx, from, tLaunch + ct, phase !== 'charge', dist, ct); }
      else if (rt.id === 'bounce') throwBounceLob(ctx, from, tLaunch + LOB_CATCH_CLIP_T, phase !== 'charge', dist);
      else if (rt.id === 'cartwheel') throwBounceLob(ctx, from, tLaunch + LOB_CATCH_CLIP_T, phase !== 'charge', dist);   // phase 10b: Jus Fly throws it into the floor and takes it off the bounce
      else throwLob(ctx, from, rt.id === 'handspring' ? 'SELF-LOB' : rt.label, tLaunch + LOB_CATCH_CLIP_T);
    }
    // DUNK-SOFTS-NAMED: a queued takeoff leaves while the beat is still playing, so the launch clip crossfades out of its last
    // pose — launched from the beat's END (the hop's crouch, the cartwheel's upright) that pose was already gone and the takeoff
    // faded in from nothing (measured: a 0.49 m hand pop four frames in on the double-up, 0.38 m on the cartwheel)
    if (launchQueued && runwayT >= rt.sec - BEAT_TAKEOFF_LEAD && runwayBeat === rt) { endRunwayBeat(); return; }
    if (runwayT >= rt.sec + 0.1 && runwayBeat === rt) endRunwayBeat();   // the clip's own end normally gets here first
  }
  function endRunwayBeat(forLaunch = false): void {
    if (!runwayBeat) return;
    const was = runwayBeat; runwayBeat = null; runwayToken++;
    console.info(`[DUNK-TRICK] runway ${was.id} done`);
    if (forLaunch) return;   // the takeoff owns the body from here (an early release used to start the run loop under the launch clip: a 0.39 m hand pop on the first frame)
    if (phase === 'charge' || phase === 'approach') {
      // a beat that ends a stride from the line takes off out of its last pose — two frames of run loop and a launch over a
      // fade still in flight popped the hand 0.36 m on the keyboard's cartwheel (its beat ends ~0.9 m out at a 6 m/s start)
      if (mqVenP1On()) mqL().autoWhy('beat-end');   // MQ-VEN P1
      if (launchQueued || (phase === 'charge' && player.root.position.z <= gatherLine() + LAUNCH_OUT_OF_BEAT_M)) launchDunk(ctx0!);
      else { playClip(phase === 'charge' ? runLoop() : SPORT_CLIP.idle, { loop: true }); setWin('run'); }
    }
  }
  let ctx0: ModeContext | null = null;   // the mode context for the beat-end path (the harness hands it to every hook)
  /** The toss: a real arc from `from` to the catch point, timed to arrive with the ball hand. */
  function throwLob(ctx: ModeContext, from: Vector3, label: string, tf: number, catchT = LOB_CATCH_CLIP_T): void {
    const line = phase === 'cinematic' ? launchZ : gatherLine();
    const carry = carryU(catchT, EASTBAY_TIMING.extend);
    const kh = arcHeight(catchT, EASTBAY_TIMING.extend);
    const off = CATCH_HAND_OFFSET[style];
    const to = new Vector3(rim.x + off.x, kh * (phase === 'cinematic' ? apexFor() : apexPredicted()) + off.y, line + (rim.z + FLUSH_Z_AHEAD - line) * carry + off.z);
    const v = lobVelocity(from, to, tf);
    if (ball.parent) { releasePos.copyFrom(ball.getAbsolutePosition()); releaseBall(ball); ball.position.copyFrom(releasePos); }
    ballSim.launch(from, new Vector3(v.x, v.y, v.z));
    lob.live = true; lob.thrown = true; lob.caught = false; lob.lost = false; lob.label = label; catchBlend = 1; catchPending = false;
    lob.t = 0; lob.due = tf; lob.catchT = catchT;   // Phase 3: the throw's own flight, for the launch's re-aim
    lobMarker?.aim(to);
    setTrail('soft');
    console.info(`[LOB] ${label} from (${from.x.toFixed(2)},${from.y.toFixed(2)},${from.z.toFixed(2)}) to (${to.x.toFixed(2)},${to.y.toFixed(2)},${to.z.toFixed(2)}) in ${tf.toFixed(2)} s`);
  }
  /** ORBIT (owner, 2026-09-18: "lob from the aliens"): the saucer drops the oop out of its belly port onto the catch beat. */
  function throwAlienLob(ctx: ModeContext, tf: number): void {
    const from = new Vector3(skyRoot ? skyRoot.position.x : 0, SKY.underY - 0.18, skyRoot ? skyRoot.position.z : gatherLine() - SKY.zAhead);
    throwLob(ctx, from, 'ALIEN OOP', tf);
    skyKick = 1; runwayDifficulty += 0.5;
    SoundKit.play('whoosh', { pitch: 1.5, volume: 0.5 }); ctx.juice.flash('#7cf7a0', 60); ctx.camDirector.pulse(0.4, 0.35);
    EffectsKit.burst(ctx.scene, from, 'sparks');
    flash(ctx, 'THE ALIENS DROP IT — GO GET IT', 800);
  }
  /** DUNK-GLASS-BOUNCE: the flight's catch point for a lob thrown now (throwLob's aim, shared by the glass and bounce throws). */
  function catchPointNow(catchT = LOB_CATCH_CLIP_T): Vector3 {
    const line = phase === 'cinematic' ? launchZ : gatherLine();
    const carry = carryU(catchT, EASTBAY_TIMING.extend);
    const kh = arcHeight(catchT, EASTBAY_TIMING.extend);
    // DUNK MOTION phase 7: the POWER flight's hand is where ITS take-off clip puts it (off one foot or the two-foot capture)
    const foot = phase === 'cinematic' ? launchFoot : footNow();
    const off = style === 'power' && MOCAP_DUNK && foot === 'one' ? CATCH_ONE : CATCH_HAND_OFFSET[style];
    // DUNK MOTION phase 7: the flight's x is a straight line from where the J planted (launchX, or the J's own offset at the line
    // before the take-off) to the rim — no longer the rim's line from the first frame
    const x0 = phase === 'cinematic' ? launchX : rim.x + curveOffset(0);
    return new Vector3(x0 + (rim.x - x0) * carry + off.x, kh * (phase === 'cinematic' ? apexFor() : apexPredicted()) + off.y, line + (rim.z + FLUSH_Z_AHEAD - line) * carry + off.z);
  }
  /** The backboard's front face, read off the venue's board mesh (the Nexus hoop's `board`, VenueKit's `backboard`). */
  function findGlass(scene: Scene): void {
    const boards = scene.meshes.filter((m) => /^(board|backboard)(\.|$)/.test(m.name) && m.getTotalVertices() > 0);
    let best: AbstractMesh | null = null, bestD = Infinity;
    for (const m of boards) { m.computeWorldMatrix(true); const c = m.getBoundingInfo().boundingBox.centerWorld; const d = Math.hypot(c.x - rim.x, c.z - rim.z); if (d < 3 && d < bestD) { best = m; bestD = d; } }
    if (!best) { console.warn(`[FEL-DUNK] no backboard mesh near the rim — the off-glass throw uses the regulation face at z ${glass.z.toFixed(2)}`); return; }
    best.refreshBoundingInfo({}); best.computeWorldMatrix(true);
    const b = best.getBoundingInfo().boundingBox;
    glass.z = b.maximumWorld.z; glass.xMin = b.minimumWorld.x; glass.xMax = b.maximumWorld.x; glass.yMin = b.minimumWorld.y; glass.yMax = b.maximumWorld.y; glass.found = true;
    console.info(`[LOB] glass = ${best.name} face z ${glass.z.toFixed(2)} x ${glass.xMin.toFixed(2)}..${glass.xMax.toFixed(2)} y ${glass.yMin.toFixed(2)}..${glass.yMax.toFixed(2)}`);
  }
  const v3 = (v: Vector3): V3 => ({ x: v.x, y: v.y, z: v.z });
  /** Can a bounce lob thrown NOW (on the run) still bounce once and reach the hand at the catch beat? */
  function bounceFits(): boolean {
    const dist = Math.max(0, player.root.position.z - gatherLine());
    const tf = timeToLine(dist, holdRunSpeed) + LOB_CATCH_CLIP_T;
    const from = ball.getAbsolutePosition(); from.y = Math.max(from.y, 0.7); from.z -= 0.3 * holdRunSpeed * 0.85;
    return bounceLobVelocity(v3(from), v3(catchPointNow()), tf, 1) != null;
  }
  /** The first point along the throw's line (from → the catch) where the prop's sampled top reads as the prop (≥ half its
   *  peak and ≥ 0.6 m), a step in from the edge; null when the line never crosses it. */
  function roofPointAlong(f: V3, c: V3): { x: number; z: number; h: number } | null {
    if (!obstacle) return null;
    const dz = c.z - f.z; if (Math.abs(dz) < 1e-6) return null;
    for (let z = obstacle.nearZ; z >= obstacle.farZ; z -= 0.05) {
      const k = (z - f.z) / dz; if (k <= 0 || k >= 1) continue;
      const x = f.x + (c.x - f.x) * k; const h = heightAt(obstacle.profile, x, z);
      // the car's flank / hood (≥ half its roof, ≥ 0.6 m) is the car too — the roof proper sits past the catch point on the car line
      if (h >= Math.max(0.6, obstacle.peak * 0.5)) { const zz = z - 0.15; const hh = heightAt(obstacle.profile, x, zz); return hh >= h * 0.9 ? { x, z: zz, h: hh } : { x, z, h }; }
    }
    return null;
  }
  /** The floor under the ball: a prop's top when the ball is over it (the same profile the feet are tested against). */
  function groundUnderBall(): number { return obstacle ? Math.max(0, heightAt(obstacle.profile, ballSim.pos.x, ballSim.pos.z)) : 0; }
  /** A standing throw: the run cue lands when the hold-run from here + the catch beat fills what is left of the flight. */
  function armRunCue(tf: number, dist: number, catchT = LOB_CATCH_CLIP_T): void {
    const run = runTimeToLineGather(dist, 2, HOLD_RUN_MAX, HOLD_RUN_RAMP, gatherStrideSpec()) + 0.15;   // the pad's ramp from standing, a beat to react
    lob.runCueAt = Math.max(0, tf - catchT - run); lob.runCued = false;
    console.info(`[LOB] RUN cue in ${lob.runCueAt.toFixed(2)} s (flight ${tf.toFixed(2)} s, run ${run.toFixed(2)} s)`);
    ctx0?.setHud({ hint: 'WAIT FOR IT…' });
  }
  /** OFF THE GLASS: the toss goes AT the board and comes back off it to the catch point on the flight's clock. On the run
   *  the throw's timing is the run's (a throw too near the line meets the iron — a CLANK — and one too far the board's top);
   *  standing, the flight time is picked so the ball meets the glass 0.7 m over the iron and the run is cued to it. */
  function throwGlassLob(ctx: ModeContext, from: Vector3, tf: number, standing: boolean, dist: number, catchT = GLASS_CATCH_CLIP_T): void {
    const to = catchPointNow(catchT);
    let t = tf;
    if (standing) {   // bisect the flight time for a hit 0.7 m over the rim (the mid-board), then cue the run to it
      const want = rim.y + 0.7; let lo = 0.45, hi = 2.5;
      for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; const g = glassLobVelocity(v3(from), v3(to), glass.z, mid); if (!g || g.hit.y < want) lo = mid; else hi = mid; }
      t = hi;
    }
    const g = glassLobVelocity(v3(from), v3(to), glass.z, t);
    if (!g) { console.warn('[LOB] off-glass throw impossible from here — a plain self-lob instead'); throwLob(ctx, from, 'SELF-LOB', tf); return; }
    if (ball.parent) { releasePos.copyFrom(ball.getAbsolutePosition()); releaseBall(ball); ball.position.copyFrom(releasePos); }
    ballSim.launch(from, new Vector3(g.v.x, g.v.y, g.v.z));
    lob.live = true; lob.thrown = true; lob.caught = false; lob.lost = false; lob.label = 'OFF-GLASS LOB'; lob.kind = 'glass'; lob.t = 0; lob.due = t; lob.catchT = catchT; catchBlend = 1; catchPending = false; lobMarker?.aim(to);
    setTrail('soft');
    const onBoard = g.hit.x >= glass.xMin && g.hit.x <= glass.xMax && g.hit.y >= glass.yMin && g.hit.y <= glass.yMax;
    console.info(`[LOB] OFF-GLASS LOB from (${from.x.toFixed(2)},${from.y.toFixed(2)},${from.z.toFixed(2)}) at the glass (${g.hit.x.toFixed(2)},${g.hit.y.toFixed(2)}) @${g.t1.toFixed(2)} s${onBoard ? '' : ' — OFF THE BOARD'} then to (${to.x.toFixed(2)},${to.y.toFixed(2)},${to.z.toFixed(2)}) in ${t.toFixed(2)} s${standing ? ' (standing)' : ''}`);
    if (standing) armRunCue(t, dist, catchT);
  }
  /** DUNK PARKOUR (owner, 2026-09-18: "throw alley oops off that and dunk it"): the passer's toss off a CORNER BILLBOARD — solved
   *  in the sign's own frame (core/DunkLob.paneLobVelocity), flown in the world, reflected by the sign (BallPhysics.sweptPaneHit). */
  function throwCornerLob(ctx: ModeContext, from: Vector3, tf: number): void {
    const to = catchPointNow(CORNER_CATCH_CLIP_T);
    const pane = parkedPanes.reduce<GlassPane | null>((b, p) => !b || Math.hypot(p.cx - from.x, p.cz - from.z) < Math.hypot(b.cx - from.x, b.cz - from.z) ? p : b, null);
    const g = pane ? paneLobVelocity(v3(from), v3(to), pane, tf) : null;
    const along = pane && g ? Math.abs((g.hitWorld.x - pane.cx) * -pane.nz + (g.hitWorld.z - pane.cz) * pane.nx) : Infinity;
    if (!pane || !g || along > pane.half + 0.3 || g.hitWorld.y < 0.3 || g.hitWorld.y > 4.3) {
      console.warn(`[LOB] bus oop impossible from here (${!g ? 'no solve' : `off the sign: along ${along.toFixed(2)} y ${g.hitWorld.y.toFixed(2)}`}) — a plain oop instead`);
      throwLob(ctx, from, 'ALLEY-OOP', Math.max(0.35, tf)); return;
    }
    if (ball.parent) { releasePos.copyFrom(ball.getAbsolutePosition()); releaseBall(ball); ball.position.copyFrom(releasePos); }
    ballSim.launch(from, new Vector3(g.v.x, g.v.y, g.v.z));
    lob.live = true; lob.thrown = true; lob.caught = false; lob.lost = false; lob.label = `${ride.short} OOP`; lob.kind = 'corner'; lob.t = 0; catchBlend = 1; catchPending = false; lobMarker?.aim(to);
    setTrail('soft');
    console.info(`[LOB] BILLBOARD OOP from (${from.x.toFixed(2)},${from.y.toFixed(2)},${from.z.toFixed(2)}) off the ${pane.side > 0 ? 'right' : 'left'} sign at (${g.hitWorld.x.toFixed(2)},${g.hitWorld.y.toFixed(2)},${g.hitWorld.z.toFixed(2)}) @${g.t1.toFixed(2)} s then to (${to.x.toFixed(2)},${to.y.toFixed(2)},${to.z.toFixed(2)}) in ${tf.toFixed(2)} s`);
  }
  /** The BOUNCE LOB: thrown DOWN into the floor and up to the catch point. On the run one bounce on the run's clock (the beat
   *  is refused when it cannot fit); standing, the bounce-BOUNCE on the ball's own clock with a RUN cue — and when a prop's
   *  top lies under the bounce it is the floor: OFF THE CAR. */
  function throwBounceLob(ctx: ModeContext, from: Vector3, tf: number, standing: boolean, dist: number): void {
    const to = catchPointNow();
    const f = v3(from), c = v3(to);
    let b = null as ReturnType<typeof bounceLobVelocity>, t = tf, n: 1 | 2 = 1, floorY = 0;
    if (standing) {
      // the env bounce first: with a prop on the runway the one contact is pinned ONTO its top (the first point along the
      // throw where the sampled profile reads as the roof), the throw on its own clock — a toss up onto the car, back up to
      // the hand; out of reach from here (a near-vertical drop) it falls through to the plain bounce-bounce
      if (obstacle) {
        const roof = roofPointAlong(f, c);
        // a toss over ENV_TOSS_APEX_CAP reads as a rocket; a contact inside 0.35 m / 0.35 s of the catch is the ball falling into
        // the hand before it meets the roof (measured: an 11 m toss "caught" on its way down) — both fall through to the floor
        if (roof) { const bo = bounceOntoVelocity(f, c, roof.z, roof.h, ballSim.radius, FLOOR_E, FLOOR_FRICTION, ENV_TOSS_APEX_CAP); if (bo && bo.tf != null && roof.z - c.z >= 0.35 && bo.tf - bo.times[0] >= 0.35) { b = bo; t = bo.tf; n = 1; floorY = roof.h; } else console.info(`[LOB] the ${obstacle.spec.label}'s top at z ${roof.z.toFixed(2)} is out of reach from here (${bo ? `toss ${bo.apex.toFixed(1)} m, contact ${(roof.z - c.z).toFixed(2)} m / ${(bo.tf! - bo.times[0]).toFixed(2)} s before the catch` : 'no toss under the cap'}) — a floor bounce instead`); }
      }
      if (!b) {
        n = 2; let min = bounceLobMinTime(f, c, 2);
        if (min == null) { n = 1; min = bounceLobMinTime(f, c, 1); }
        if (min != null) { t = Math.max(min + RUN_CUE_MARGIN_SEC, tf); b = bounceLobVelocity(f, c, t, n); }
      }
    } else b = bounceLobVelocity(f, c, tf, 1);
    if (!b) { console.warn('[LOB] bounce lob cannot fit — a plain self-lob instead'); throwLob(ctx, from, 'SELF-LOB', tf); return; }
    if (ball.parent) { releasePos.copyFrom(ball.getAbsolutePosition()); releaseBall(ball); ball.position.copyFrom(releasePos); }
    ballSim.launch(from, new Vector3(b.v.x, b.v.y, b.v.z));
    lob.live = true; lob.thrown = true; lob.caught = false; lob.lost = false; lob.label = n === 2 ? 'BOUNCE-BOUNCE LOB' : 'BOUNCE LOB'; lob.kind = 'bounce'; lob.wantBounces = n; lob.t = 0; lob.due = t; lob.catchT = LOB_CATCH_CLIP_T; catchBlend = 1; catchPending = false; lobMarker?.aim(to);
    setTrail('soft');
    console.info(`[LOB] ${lob.label} from (${from.x.toFixed(2)},${from.y.toFixed(2)},${from.z.toFixed(2)}) ${b.bounces.map((p, i) => `bounce ${i + 1} at (${p.x.toFixed(2)},${p.z.toFixed(2)}) @${b!.times[i].toFixed(2)} s${floorY > 0 ? ` on the ${obstacle?.spec.label} (${floorY.toFixed(2)} m)` : ''}`).join(', ')} then to (${to.x.toFixed(2)},${to.y.toFixed(2)},${to.z.toFixed(2)}) in ${t.toFixed(2)} s, last apex ${b.apex.toFixed(2)}${standing ? ' (standing)' : ''}`);
    if (standing) armRunCue(t, dist);
  }
  /** One step of a live lob on the ball's clock (real seconds on the runway, clip seconds in the air): the floor / a prop's
   *  top under it, the glass, the iron, and the words for each. */
  function stepLob(ctx: ModeContext, dt: number): void {
    if (!lob.live) return;
    lob.t += dt;
    const wasOverProp = obstacle ? heightAt(obstacle.profile, ballSim.pos.x, ballSim.pos.z) : 0;
    const prevZ = ballSim.pos.z;
    const ground = groundUnderBall();
    ballSim.step(dt, ground, FLOOR_E, FLOOR_FRICTION);
    // a ball flying INTO a prop's side (it was beside the prop, now inside its footprint below the top) comes back off the side
    if (obstacle && !wasOverProp) { const h = heightAt(obstacle.profile, ballSim.pos.x, ballSim.pos.z); if (h > 0 && ballSim.pos.y - ballSim.radius < h - 0.02) { ballSim.pos.z = prevZ; ballSim.vel.z = -ballSim.vel.z * 0.5; ballSim.vel.x *= 0.8; ballSim.mesh.position.copyFrom(ballSim.pos); if (!lob.env) { lob.env = obstacle.spec.label; console.info(`[LOB] off the side of the ${obstacle.spec.label}`); flash(ctx, `OFF THE ${obstacle.spec.label}`, 500); SoundKit.play('impact', { pitch: 0.9, volume: 0.4 }); } } }
    if (ballSim.bounced) {
      lob.bounces++;
      if (ground > 0 && obstacle) { lob.env = obstacle.spec.label; runwayDifficulty += ENV_BOUNCE_DIFFICULTY; console.info(`[LOB] BOUNCE ${lob.bounces} off the ${obstacle.spec.label} (${ground.toFixed(2)} m) @${lob.t.toFixed(2)} s`); flash(ctx, `OFF THE ${obstacle.spec.label}!`, 600); SoundKit.play('impact', { pitch: 1.1, volume: 0.45 }); EffectsKit.burst(ctx.scene, ball.getAbsolutePosition(), 'sparks'); ctx.camDirector.pulse(0.25, 0.25); }
      else if (lob.kind === 'bounce') { console.info(`[LOB] BOUNCE ${lob.bounces} @${lob.t.toFixed(2)} s at z ${ballSim.pos.z.toFixed(2)}`); flash(ctx, lob.bounces >= 2 ? 'BOUNCE · BOUNCE' : 'BOUNCE', 450); SoundKit.play('impact', { pitch: 1.4, volume: 0.3 }); }
    }
    // the glass: the front face inside the board, or over / beside it
    if (!lob.glass && !lob.over) {
      const hit = ballSim.sweptPanelHit(glass.z, glass.xMin, glass.xMax, glass.yMin, glass.yMax, GLASS_E_N, GLASS_E_T);
      if (hit) { lob.glass = true; console.info(`[LOB] OFF THE GLASS at (${hit.x.toFixed(2)},${hit.y.toFixed(2)}) @${lob.t.toFixed(2)} s`); flash(ctx, 'OFF THE GLASS!', 600); SoundKit.play('impact', { pitch: 1.6, volume: 0.45 }); EffectsKit.burst(ctx.scene, hit, 'sparks'); ctx.camDirector.pulse(0.3, 0.3); hoopJuice?.punch(); }
      else if (ballSim.prevPos.z >= glass.z + ballSim.radius && ballSim.pos.z < glass.z + ballSim.radius && lob.kind === 'glass') { lob.over = true; const y = ballSim.pos.y; console.info(`[LOB] ${y > glass.yMax ? 'OVER' : 'WIDE OF'} THE GLASS (${ballSim.pos.x.toFixed(2)},${y.toFixed(2)}) @${lob.t.toFixed(2)} s`); flash(ctx, y > glass.yMax ? 'OVER THE GLASS' : 'WIDE OF THE GLASS', 700); SoundKit.play('crowdGroan', { volume: 0.4 }); }
    }
    // the corner billboards (DUNK PARKOUR): the toss off a sign comes back off it
    if (lob.kind === 'corner' && !lob.glass) for (const pn of parkedPanes) {
      const hit = ballSim.sweptPaneHit(pn.cx, pn.cz, pn.nx, pn.nz, pn.half + 0.3, 0.2, 4.3, GLASS_E_N, GLASS_E_T);
      if (hit) { lob.glass = true; runwayDifficulty += 0.6; console.info(`[LOB] OFF THE BUS at (${hit.x.toFixed(2)},${hit.y.toFixed(2)},${hit.z.toFixed(2)}) @${lob.t.toFixed(2)} s`); flash(ctx, `OFF THE ${ride.short}!`, 600); SoundKit.play('impact', { pitch: 1.6, volume: 0.45 }); EffectsKit.burst(ctx.scene, hit, 'sparks'); break; }
    }
    // the iron: a toss through the rim's ring clanks off it
    if (!lob.clanked) for (const c of RIM_RING) { const h = ballSim.sweptHit(c, RIM_IRON_R); if (h) { const n = ballSim.pos.subtract(c); if (n.lengthSquared() < 1e-6) n.set(0, 1, 0); ballSim.deflect(n, 0.55); ballSim.pos.copyFrom(h); ballSim.mesh.position.copyFrom(h); lob.clanked = true; console.info(`[LOB] CLANK off the iron @${lob.t.toFixed(2)} s (${h.x.toFixed(2)},${h.y.toFixed(2)},${h.z.toFixed(2)})`); flash(ctx, 'OFF THE IRON', 600); SoundKit.play('impact', { pitch: 1.2, volume: 0.5 }); break; } }
    // the standing throw's RUN cue
    if (lob.runCueAt >= 0 && !lob.runCued && lob.t >= lob.runCueAt) { lob.runCued = true; if (phase === 'approach') { console.info(`[LOB] RUN! @${lob.t.toFixed(2)} s`); flash(ctx, 'RUN!', 700); ctx.setHud({ hint: 'RUN! HOLD to run — then tap jump' }); SoundKit.play('whoosh', { pitch: 1.3, volume: 0.5 }); ctx.camDirector.pulse(0.3, 0.3); } }
  }
  function catchLob(ctx: ModeContext): void {
    if (!lob.live) return;
    lob.live = false; lob.caught = true;
    ballSim.stop();
    const world = ball.getAbsolutePosition().clone();
    attachBallToHand(ball, player.skeleton, ebState.inLeftHand ? 'LeftHand' : 'RightHand');
    const hand = ballHandNode();
    if (hand) { catchWorld.copyFrom(world); catchPending = true; hand.computeWorldMatrix(true); hand.getWorldMatrix().invertToRef(_invHand); Vector3.TransformCoordinatesToRef(world, _invHand, catchFrom); catchBlend = 0; ball.position.copyFrom(catchFrom); }
    if (lobScoop.on) { catchBlend = 1; catchPending = false; catchWorld.copyFrom(world); lobScoop.met = 0; armedAir = DUNK_TRICKS.find((t) => t.id === 'spin360') ?? null; armedGrade = null; }   // the 360 was called on the run: it fires on its own beat
    runwayDifficulty += CATCH_DIFFICULTY;
    console.info(`[LOB] CAUGHT ${lob.label} @${clipTime.toFixed(2)}`); lobMarker?.end(true);
    ctx.feel?.impact?.(0.15);
    SoundKit.play('whoosh', { pitch: 1.5, volume: 0.35 });
    EffectsKit.burst(ctx.scene, ball.getAbsolutePosition(), 'sparks');
    flash(ctx, `${lob.label} — CAUGHT`, 600);
  }
  function lostLob(ctx: ModeContext): void {
    if (!lob.live) return;
    lob.lost = true;
    lob.why = whiffWhy(Number.isFinite(whiffGap) ? whiffD : null, whiffFwd);
    console.info(`[LOB] LOST ${lob.label} @${clipTime.toFixed(2)} — ${lob.why}${Number.isFinite(whiffGap) ? ` (nearest ${whiffGap.toFixed(2)} m)` : ''}`); lobMarker?.end(false);
    SoundKit.play('crowdGroan', { volume: 0.6 });
    ctx.feel?.impact?.(0.3);
    resolveDunk(ctx);   // no ball in hand → the miss path (its LOST THE … — MISSED line); the lob keeps bouncing
  }
  /** The feet came down past the far edge with the mesh under them: one clean beat, no second slow-mo. */
  function onObstacleCleared(ctx: ModeContext): void {
    if (!obstacle) return;
    console.info(`[DUNK-PROP] CLEARED ${obstacle.spec.label} by ${obstacleMargin.toFixed(2)} m`);
    SoundKit.play('crowdCheer', { volume: 0.35 });
    ctx.camDirector.pulse(0.35, 0.3);
    EffectsKit.burst(ctx.scene, player.root.position.add(new Vector3(0, 0.3, 0)), 'sparks');
    flash(ctx, `OVER THE ${obstacle.spec.label}!`, 700);
    if (obstacle.dubble && dubbleGrabbed) fireDubbleTrick(ctx);   // DUNK MOTION phase 10: the line is behind him — the trick goes now
  }
  /** Soft-OPEN #3 (2026-09-07): the rival's clips get the player's token guard. Its hop launch and verdict clips were raw
   *  `play(clip, { onEnd: idle })` chains — Babylon raises a group's end observable on stop() too, so whenever a verdict clip
   *  superseded a still-playing launch (a longer launch clip, a stalled frame loop) the launch's chain cut the celebrate /
   *  crouch to idle on its first frame. A superseded rival chain is dead; the idle loop follows only a clip that ends on
   *  its own. A loop bumps the token so any pending chain dies with it (the turn-end idle). */
  function rivalClip(name: string, opts: PlayOpts = {}): void {
    const token = ++rivalClipToken;
    const body = rival;
    if (!body) return;   // FIRST-DUNK-BUDGET: not here yet (bringRival)
    if (opts.loop) { body.animator.play(name, opts); return; }
    body.animator.play(name, { ...opts, onEnd: () => {
      if (token !== rivalClipToken) return;
      if (opts.onEnd) opts.onEnd(); else body.animator.play(SPORT_CLIP.idle, { loop: true });
    } });
  }


  /** CONTACT (PM brief VENICE-JUICE-P0, 2026-09-06): console juice on the make's flush frame — one hit-stop, one shake,
   *  one white-gold flash, one rim thud — latched once per attempt so judge cards and FIFTY bursts never re-fire it.
   *  Never a second slow-mo: the hang already spent it at rise. Miss path: nothing here (the clank stays honest). */
  // ── Venice juice soft #2–#5 (PM brief VENICE-JUICE-SOFT, 2026-09-06) ─────────────────────────────────────────────
  /** DUNK-NO-PRESS-MISS (a): the no-press miss — the 'air' flavour (missBeat(null)) with nothing on the iron: no graze (no rim
   *  dip, no net squash), no rattle / clang, no 'impact' thud (a thud reads as a hit) and no feel impact. A soft whoosh (an
   *  existing sound — TUNE pitch / volume) and the crowd's groan. */
  function missAir(ctx: ModeContext): void {
    const beat = missBeat(null);
    SoundKit.play('whoosh', { pitch: 0.7, volume: 0.25 });   // TUNE: the whiff
    SoundKit.play('crowdGroan', { volume: beat.groan });
    ctx.momentum.report({ kind: 'miss', weight: -6 });
    console.info(`[JUICE-SOFT] miss ${beat.flavour} (no press) — no iron`);
  }
  /** #2 miss clank weight: a light metallic hit and a small feel impact on the clank — never the make's contactPunch. */
  function missClank(ctx: ModeContext): void {
    hoopJuice?.graze();   // hoops detail pass: the miss rattles the iron and the net (no flash)
    if (obstacleClipped) { console.info('[JUICE-SFX] clank skipped — the chair thud was the one hit'); return; }   // A+ P2: one hit per miss
    // A MISS TELLS YOU HOW CLOSE YOU WERE NOW (review, 2026-09-14). Every miss used to be one impact sound
    // whether the press was 40 ms out or half a second out, which throws away the best feedback a
    // basketball game has: the ball. The flavour is DETERMINISTIC on the timing -- a rolled rattle would be
    // prettier and would teach nothing. See core/MissFlavour.
    const beat = missBeat(slamTiming?.offsetMs ?? null);
    ctx.feel.impact(beat.punch);
    if (beat.ringIt) {
      // it actually touched the iron: spring the ring and rattle it, rather than a flat clank in the air
      hoopJuice?.punch();
      SoundKit.play('rattle', { pitch: beat.flavour === 'in_and_out' ? 0.95 : 1.1, volume: 0.55 });
      SoundKit.play('clang', { pitch: 1.2, volume: 0.35 });
    } else {
      SoundKit.play('impact', { pitch: 1.35, volume: 0.45 });
    }
    SoundKit.play('crowdGroan', { volume: beat.groan });
    ctx.momentum.report({ kind: 'miss', weight: beat.flavour === 'in_and_out' ? -3 : -6 });   // an in-and-out barely cools the room
    console.info(`[JUICE-SOFT] miss ${beat.flavour} (${slamTiming?.offsetMs ?? 'no press'} ms)`);
  }
  /** #3 land settle: a micro shake (amp 0.05) and dust at the feet, once per attempt; the miss keeps its one-breath retry. */
  /** A+ P4: armed at CONTACT (make) or at the clank (miss); fires from update() once the body is back on the floor. */
  function armSettle(): void { settleArmed = true; settleArmAt = performance.now(); }
  function settleTick(ctx: ModeContext): void {
    if (!settleArmed) return;
    const since = performance.now() - settleArmAt;
    // feet-down (root back on the floor) or, failing that, the land clip's plant beat ~0.45 s after the hit — never the hit frame
    if (since < 220 || (player.root.position.y > 0.05 && since < 450)) return;
    settleArmed = false; landSettle(ctx);
  }
  function landSettle(ctx: ModeContext): void {
    if (settleLatch) return;
    settleLatch = true;
    fovRelease();   // A+ P5: a miss restores the fov at the land
    const dust = landingDustScale(apexFor());
    ctx.juice.shake(0.03 + dust * 0.03, 110);
    EffectsKit.burst(ctx.scene, player.root.position.clone(), 'dust', dust);
    stampCourt(ctx.scene, landMarks(player.root.position, player.root.rotation.y, (dust - 0.6) / 1.2));   // vis-hoops-dunk: the feet's scuff on the sealed court (the shared decal pool; visual only)
    console.info(`[JUICE-SOFT] land settle (apex ${apexFor().toFixed(2)} → dust x${dust.toFixed(2)})`);
  }
  /** #4 FOV gather: the active camera's fov eases −10% over the gather into the hang and back on CONTACT or land. Only
   *  the fov moves — rimCamCut, the hang target locks and the follow distance beat are untouched. */
  function fovGather(ctx: ModeContext): void {
    const cam = ctx.scene.activeCamera; if (!cam) return;
    if (fovCam !== cam) { fovCam = cam; fovBase = cam.fov; fovT = 0; }
    fovOn = true;
    console.info('[JUICE-SOFT] fov gather');
  }
  function fovRelease(): void { if (fovOn) console.info('[JUICE-SOFT] fov release'); fovOn = false; }
  function fovTick(dt: number): void {
    if (!fovCam) return;
    const target = fovOn ? 1 : 0; const rate = dt / (fovOn ? 0.35 : 0.25);
    fovT = fovT < target ? Math.min(target, fovT + rate) : Math.max(target, fovT - rate);
    const k = fovT * fovT * (3 - 2 * fovT);
    fovCam.fov = fovBase * (1 - 0.10 * k);
    if (!fovOn && fovT === 0) { fovCam.fov = fovBase; fovCam = null; }
  }
  /** #5 trail ramp: soft on the runway, bright in the hang, a white flash cut on the make, dead on a miss or a clipped air. */
  // THE TRAIL'S LOOK LIVES IN EffectsKit (visuals pass, 2026-09-16) — four levels, one table, taper included. The old
  // numbers here (170/s at 0.2 m, no taper) were what put a dozen fat orange orbs in the sky at the hang.
  // IMPROVE (2026-10-06): OFF STOPS THE SYSTEM, and a level is applied once. 'off' only zeroed the emit rate, so the 120-particle
  // system kept updating (and its three size gradients were rebuilt) on every call — 14 call sites, several per attempt. Now an
  // unchanged look is a no-op (the 3PT pattern), 'off' lets the last particles fade and stops, and any other level starts it again.
  let trailKey = '', trailOn = true;   // (a stopped system reads isStarted() until its last particle dies, so the switch is tracked here)
  function trailLook(level: TrailLevel, hex?: string): void {
    if (!trail) return;
    const key = `${level}|${hex ?? ''}`;
    if (key === trailKey) return;
    trailKey = key;
    applyTrail(trail, level, hex);
    if (level === 'off') { if (trailOn) { trail.stop(); trailOn = false; } } else if (!trailOn) { trail.start(); trailOn = true; }
  }
  function setTrail(level: TrailLevel): void {
    if (!trail) return;
    console.info(`[JUICE-SOFT] trail ${level}`);
    trailLook(level);
  }
  function trailFlash(): void {
    if (!trail) return;
    console.info('[JUICE-SOFT] trail flash');
    trailLook('flash', '#ffffff');
    later(() => setTrail('off'), 130);
  }

  /** CONTACT-RIM-SOUND: who the dunk hooks speak for — the rival's dunks are tagged with his actor id (DUNK-MODE-PLAN §11.9). */
  function hookWho(): DunkHookWho { return turn === 'rival' ? { source: 'rival', actorId: foe.id } : { source: 'player' }; }

  function contactPunch(ctx: ModeContext): void {
    if (contactLatch) return;
    contactLatch = true;
    // DUNK-FLAGSHIP (c): the beat by the size of the slam (core/DunkFlagship.slamImpact) — an ordinary make keeps 70 ms / 0.12 / 140 ms
    const sb = slamImpact(qteAccuracy, aHeld, { hitStopMs: feel('dunk.slamHitStopBigMs', SLAM_HITSTOP_BIG_MS), shake: feel('dunk.slamShakeBig', SLAM_SHAKE_BIG) });
    ctx.juice.hitStop(sb.hitStopMs, { gameplay: true });   // HOTFIX (2026-09-24): paired with the gameplay freeze below — reduced motion keeps both, so the limbs never move while the root and ball hold
    feelHitStop(sb.hitStopMs);   // DUNK-HANDS-RIM H3: the mode's clock stops on the iron too (the ball on the ring, the body) — one beat, composed; never a second slow-mo
    ctx.juice.shake(sb.shake, sb.shakeMs);
    console.info(`[DUNK-IMPACT] slam ${qteAccuracy.toFixed(2)}${aHeld && qteAccuracy > SLAM_BIG_FROM ? ' + hang' : ''}: hit-stop ${sb.hitStopMs} ms, shake ${sb.shake.toFixed(3)} for ${sb.shakeMs} ms`);
    ctx.juice.flash('#fff6dd', 120);
    ctx.camDirector.pulse(0.9, 0.32);   // DUNK-BODY-MID: the CONTACT is a camera beat too — a short hard push onto the iron under the hit-stop, so the punch reads from behind (the flight had a push-in at the hang rise and nothing at the rim)
    SoundKit.play('impact', { pitch: 0.7, volume: 0.8 }); console.info('[JUICE-SFX] impact slam');   // A+ P2: the ONE slam thud of the attempt
    // THE NET SPLASH BELONGS TO THE FLUSH. It used to fire in the judges' scoring step, seconds later, with the camera
    // on the player: a net effect at a rim nobody was looking at. It goes off under the ring, on the frame the ball is
    // through it, at the size the jam earned.
    EffectsKit.burst(ctx.scene, rim.add(new Vector3(0, -NET_SPLASH_DROP, 0)), 'net', netSplashScale(qteAccuracy));
    fovRelease(); trailFlash();   // juice soft #4, #5: CONTACT restores the fov and cuts the trail with a flash
    armSettle();                  // A+ P4: the settle fires at feet-down, not on this frame
    hoopJuice?.punch();           // juice LOOK #1–#3: the hoop answers the make (never on a miss — this is the flush frame)
    rimFx?.make(tierFromAccuracy(qteAccuracy, aHeld));   // vis-hoops-dunk: the iron lights up, by how clean the slam was (visual only)
    // DUNK MOTION phase 12: the gap ends on the iron — the roar comes in over the thud — and the glass answers how hard it was
    soundGapUntil = 0;
    SoundKit.play('crowdCheer', { volume: 0.45 + 0.4 * qteAccuracy });
    // THE MIC: the booth may speak again; the stands go up; the make call is decoded now so it lands on the replay's first frame
    mic?.release(); mic?.crowd(qteAccuracy > 0.7 ? 'crowd.erupt' : 'crowd.cheer', 2);
    if (turn === 'rival') mic?.expect({ moment: 'dunk.rival.make', tags: [`rival:${foe.id}`] });
    else for (const t of [0, 1, 2] as const) mic?.expect({ moment: 'dunk.make', tier: t });
    hoopJuice?.shudder(0.3 + 0.7 * qteAccuracy + (aHeld ? 0.2 : 0));
    phoneFlashes?.burst(6, 0.5);   // the phones were up for the take-off
  }

  /** DUNK MOTION phase 12 — THE ANNOUNCER's words on the lower third. THE MIC (2026-09-24) speaks the call now, in the court MC's
   *  own voice; this is the fallback for when the voices never arrived (the browser's robot voice is gone). */
  function announce(ctx: ModeContext, line: string): void {
    ctx.setHud({ call: line });
    console.info(`[DUNK-CALL] ${line}`);
  }

  // ── THE MIC ──────────────────────────────────────────────────────────────────────────────────────────────────────
  /** Every frame: the mic's clock, the welcome on the first live frame, and filler only while the runway waits on the player. */
  function micTick(ctx: ModeContext): void {
    if (!mic) return;
    mic.update();
    if (!micOpened && ctx.phase() === 'playing' && phase === 'approach') {
      micOpened = true;   // night 1: the welcome, Flight Night, tonight's rival
      mic.say({ moment: 'intro.court', priority: 2, crowd: { moment: 'crowd.hype', n: 2 } });
      mic.then({ moment: 'dunk.intro', priority: 2 });
      mic.then({ moment: 'dunk.rival.intro', tags: [`rival:${foe.id}`], priority: 2 });
    }
    const quiet = phase === 'approach' && turn === 'player' && ctx.phase() === 'playing';
    if (quiet !== micFiller) {
      micFiller = quiet;
      mic.setFiller(quiet ? ['filler.banter', 'filler.crowd'] : null);
      mic.setCrowdIdle(quiet ? 'crowd.idle' : null);
    }
  }
  /** The make, called: the MC's line and the dunk's name (the size from the panel's own sum, so the call agrees with the reveal).
   *  False when the voices are not in (the caller falls back to the lower third). */
  function micMake(theName: string, rawTotal: number, isRepeat: boolean): boolean {
    if (!mic?.ready) return false;
    const tier = rawTotal >= BAND_TOTAL.eruption ? 2 : rawTotal >= BAND_TOTAL.approval ? 1 : 0;
    const crowdUp = { moment: tier === 2 ? 'crowd.erupt' : 'crowd.cheer', n: tier + 1 };
    if (isRepeat) mic.say({ moment: 'dunk.repeat', priority: 2, crowd: { moment: 'crowd.cheer', n: 1 } });
    else if (turn === 'rival') {
      mic.say({ moment: 'dunk.rival.make', tags: [`rival:${foe.id}`], priority: 1 + tier, stinger: dunkStingers(theName), crowd: crowdUp });
      mic.then({ who: foe.id, moment: 'player.dunk.brag' });
    } else {
      mic.say({ moment: 'dunk.make', tier: tier as 0 | 1 | 2, stinger: dunkStingers(theName), side: [0.1, 0.35, 0.6][tier], crowd: crowdUp });
      if (tier === 2 && Math.random() < 0.5) mic.then({ who: foe.id, moment: 'player.dunk.respect' });
    }
    return true;
  }
  /** A miss, called for what missed (the prop, the lob, the iron) — or the rival's; the rival may have a word for yours. */
  function micMiss(last: boolean): void {
    if (!mic) return;
    const moment = turn === 'rival' ? 'dunk.rival.miss'
      : last ? 'dunk.miss.last'
      : obstacleClipped ? 'dunk.miss.prop'
      : (lob.live || lob.lost) ? 'dunk.miss.lob'
      : slamSeen ? 'dunk.miss.iron' : 'dunk.miss';
    mic.say({ moment, priority: 2, side: turn === 'player' ? 0.15 : 0, crowd: { moment: Math.random() < 0.5 ? 'crowd.groan' : 'crowd.heckle', n: 1 } });
    if (turn === 'player' && Math.random() < 0.45) mic.then({ who: foe.id, moment: 'player.dunk.jab' });
  }
  /** PYRO on the big ones: sparks up off both baseline corners, and the confetti. */
  function pyro(ctx: ModeContext): void {
    for (const sx of [-1, 1]) EffectsKit.burst(ctx.scene, new Vector3(rim.x + sx * 6.5, 0.4, rim.z - 0.6), 'sparks', 2.4, '#ffb347');
    EffectsKit.burst(ctx.scene, rim.add(new Vector3(0, 1.2, 1.4)), 'confetti', 1.6);
    console.info('[DUNK-SHOW] pyro');
  }
  /** THE POSTER (shareable): the frozen contact frame, captured from the poster's own camera; the HUD dresses it and offers it. */
  function capturePoster(ctx: ModeContext, meta: { title: string; by: string; total: number }): void {
    try {
      const cam = ctx.camera as unknown as import('@babylonjs/core').Camera;
      // the frame as DRAWN (a read of the canvas after its render) — a separate render target flashed the canvas black for a frame and
      // the display watchdog failed the arena on it (measured, p12f)
      Tools.CreateScreenshot(ctx.scene.getEngine(), cam, { precision: 0.6 }, (data) => {
        ctx.setHud({ poster: { src: data, title: meta.title, by: meta.by, total: meta.total, night } });
        console.info(`[DUNK-SHOW] poster captured (${Math.round(data.length / 1024)} kB)`);
      }, 'image/jpeg');
    } catch (e) { console.warn('[DUNK-SHOW] poster capture failed', e); }
  }

  async function finishAttempt(ctx: ModeContext, made: boolean): Promise<void> {
    if (finishing) return;
    finishing = true;
    if (turn === 'player') startContestSet(ctx);   // FIRST-DUNK-BUDGET: your first dunk is in — the contest set loads now
    ctx.setHud({ bannerHigh: false });   // the flush is through: the replay and the judges' banners sit back in the middle
    mic?.release();   // a miss never reaches the iron: the booth's hold ends here
    hangPrompt = false;
    if (turn === 'player' && made && slamSeen) flushGate.notePressedMake();   // DUNK-NO-PRESS-MISS: K pressed slams and the guest needs no "Press to flush"
    if (practice && turn === 'player') { finishPractice(ctx, made); return; }   // IMPROVE (2026-10-06): no judges on the practice runway

    if (!made) {
      // A+ P2: the clank is the miss's one hit — no buzzer on the same beat; the crowd groans a breath later, quietly
      setTimeout(() => SoundKit.play('crowdGroan', { volume: 0.35 }), 260);
      crowd.level = 0.15;                                 // the building hushes
      SoundKit.setAmbientLevel(crowd.level);
      hype = Math.max(0, hype - 15);
      chain = 0;                                          // a miss breaks the chain
      lastScores = [];
      // A BLOWN DUNK IS STILL JUDGED. This awarded a flat ZERO, which is not
      // how the event works and is not survivable: the rival paces ~40 a dunk,
      // so one miss put the player unrecoverably behind — measured at "FINAL
      // ROUND — you need big numbers (down 48)" after a single round.
      //
      // In the real contest the judges score what they saw. The panel's floor is
      // five sixes, so a blown attempt lands around 30 while a good one lands in
      // the low 40s and a great one at 50. That IS the benchmark's scale — the
      // 6-10 card is what compresses it — and it keeps a miss expensive without
      // ending the contest.
      // DUNK-BIOMECH fold (JUDGES 31 soft): the panel scores what it SAW — the tricks thrown, a prop actually cleared (or a
      // lob actually caught) count on a miss too, so a blown 360 over the car is not the same card as a plain clank
      // (measured: plain clank 31, a missed 360 32, a missed 360 over the car ~35; at the old ×0.30 every miss rounded to 31)
      const propSeen = obstacleKindOf(prop) ? (obstacleCleared ? PROP_BONUS[prop] : 0) : (prop === 'none' || lob.caught ? PROP_BONUS[prop] : 0);
      const seen = flight.attempt.tricks.reduce((a, t) => a + t.difficulty, 0) + runwayDifficulty + (obstacleCleared ? 1 : 0);
      const missDiff = Math.max(0, (STYLE_TIER[style] + propSeen + seen) * 0.60);   // they saw the attempt
      const missStyle = Math.max(0, STYLE_TIER[style] * 0.22 + styleTaps * 0.4);
      const missScores = judgeDunk(missDiff, 0, missStyle);                          // and they saw it fail
      // A RETRY IS NOT SCORED. In a real contest only the attempt you finish on is judged, which is what
      // makes burning one cost something without costing everything. The miss is judged only when there is
      // nothing left to try.
      stakes = spendAttempt(stakes);
      if (canRetry(stakes, false)) {
        micMiss(false);
        SoundKit.play('crowdGroan', { volume: 0.35 });
        // dunk-next phase 8: THE BLOOPER, AND RUN IT BACK — the booth calls the clank, and from RUN_BACK_MIN_MS a press (A, RUN, the chip)
        // goes straight to the runway; the attempt is already spent, so nothing is re-done for free (core/DunkRunItBack)
        const runBack = runBackOffered(stakes, false, turn === 'player');
        flash(ctx, `${runBack ? `${bloopLine(missKind(), bloopN++)} · ` : ''}${missWhy()} — MISSED · ${attemptsLeft(stakes)} LEFT`);
        ctx.setHud({ judgeReveal: null, hint: runBack ? runBackHint(stakes) : '', attempt: stakesLabel(stakes, calledLabel()), runBack });
        landingClip = DUNK_LAND_ABSORB_CLIP; landNow();
        setPhase('judging');
        runBackAt = runBack ? performance.now() : -1; runBackHud = runBack;
        const seq = ++runBackSeq;
        later(() => { if (seq !== runBackSeq) return; clearBanner(ctx); void retryThisDunk(ctx); }, MISS_BEAT_MS);   // nobody pressed: the beat ends as it always did
        finishing = false;
        return;
      }
      const missTotal = Math.round(missScores.reduce((a, j) => a + j.score, 0)
        * stakesScale(stakes, flight.attempt.tricks.map((t) => t.id), false));
      if (dunkOff > 0) { if (turn === 'rival') dunkOffRival = missTotal; else dunkOffPlayer = missTotal; ctx.setHud({ dunkOff: dunkOffChip() }); }   // dunk-next: the dunk-off's own card, never the night's
      else if (turn === 'rival') rivalTotal += missTotal;   // phase 11: the rival's miss is his
      else {
        playerTotal += missTotal; misses++; playerCards.push(missTotal);   // a miss is part of the standard too
        card = addAttempt(card, {
          round, style: STYLE_LABEL[style], prop: propLabel(prop),
          finish: SPORT_CLIP.dunkFinishBlown, label: 'BLOWN',
          judges: missScores.map((j) => j.score), total: missTotal, made: false,
          diff: missDiff, exec: 0, look: missStyle,   // P9: a miss is part of the night's numbers too
        });
        if (shortOfIron) nightShort++;   // CONTROLLER-TRY-FIX: a scored miss that came up short (the night report's advice)
      }
      if (turn === 'rival') rivalScored = true;   // dunk-next phase 4: his card is the panel's now — a skip only hurries it
      if (dunkOff > 0) dunkOffCards[turn === 'rival' ? 'rival' : 'player'] = { total: missTotal, execution: 0, difficulty: missDiff, style: missStyle };   // endless dunk-offs: the numbers the tiebreak reads
      noteBest(turn === 'rival' ? 'rival' : 'player', missTotal);
      if (dunkOff === 0) bookField(ctx, turn === 'rival' ? foe.id : PLAYER_ID, missTotal);   // dunk-next phase 5: the standings
      lastScores = missScores;
      crowd.onScore(missTotal);
      revealed = [];
      // DUNK-SOFTS-NAMED: one honest line — the miss under its name and what the panel gave it, so the score line's jump is
      // explained; no card flip for the one-beat miss (the reveal's CONFER hint used to stack under the banner)
      // a MISS is where the silence hurt most: three of six measured attempts scored nothing and said
      // nothing. If the finger moved at all, say what it did.
      micMiss(true);
      const mb = missBeat(slamTiming?.offsetMs ?? null);
      const who = turn === 'rival' ? `${foe.name}: ` : '';
      flash(ctx, who + (slamTiming ? `${missWhy()} — ${mb.label} · ${slamTiming.label}` : `${missWhy()} — ${mb.label} · JUDGES ${missTotal}`));
      ctx.setHud({ slamTiming: slamTiming?.label ?? '' });
      if (turn === 'rival') ctx.setHud({ judgeReveal: [], hint: '', rivalScore: rivalTotal });
      else ctx.setHud({ judgeReveal: [], hint: '', score: playerTotal, chain, hype: Math.round(hype) });
      landingClip = DUNK_LAND_ABSORB_CLIP; landNow();   // A+ P8 H5: normally landed at feet-down already (~0.1 s after the release); this is the floor
      setPhase('judging');
      // Pad acceptance #4: a miss is one beat, then the next run-up — no reveal wait, no card, no re-press
      // (a hold still down streams the trigger and starts the next run the frame the approach resets).
      later(() => { clearBanner(ctx); void advanceAfterJudging(ctx); }, MISS_BEAT_MS);
      finishing = false;
      return;
    }

    // VARIETY MEMORY — the judges remember what they've seen this contest
    const combo = `${style}_${prop}_${[...runwayLabels, ...trickLabels].join('+') || 'plain'}`;
    const isRepeat = usedCombos.has(combo);
    usedCombos.add(combo);
    // DUNK-SOFTS-NAMED: the make's verdict is ONE line (the dunk's name first, then the calls) held through the replay and the
    // confer until the panel's total — five banners used to overwrite each other in one tick and clear each other's timeouts
    const verdictParts: string[] = [];
    if (isRepeat) verdictParts.push('THE JUDGES HAVE SEEN THAT ONE…');

    // RIM HANG — held through the flush pays style before the reveal
    const hangBonus = hangSec >= 0.5 ? 1 : 0;
    if (hangBonus > 0) {
      SoundKit.play('crowdCheer', { volume: 0.4 });
      verdictParts.push('HANG TIME!');
    }

    // Phase 6: trick gestures carry the difficulty (style tier is the base
    // inside flight.attempt.difficulty; combo chains get their 1.35x there).
    // The run-up is judged too: a full-speed runway attack reads harder than
    // a walk-up, exactly as the real panel reads it.
    // A NAMED DUNK (2026-09-16): some combinations are not a combo, they are somebody's dunk. The first is the owner's
    // own — the KICK-UP EASTBAY — announced by its name and its author instead of "KICK-UP → EASTBAY DUNK!", and worth
    // a nod on top of its parts for doing the whole thing.
    const signature = signatureFor(runwayIds, flight.attempt.tricks.map((t) => t.id));
    const trickDifficulty = flight.attempt.difficulty - STYLE_TIER[style];
    // DUNK-FLAGSHIP Phase 7: the finish the stick called is named on the card and adds its difficulty (the player's own slam only)
    const calledFinish = turn === 'player' && finishVariant ? SLAM_VARIANTS[finishVariant] : null;
    // dunk-next phase 1: THE BEATS — tricks thrown on the beat lift execution; every trick on its beat and the slam on time is a PERFECT
    // FLIGHT (style, and the building). A flight that only armed its tricks is the card it always was.
    const flow = flightFlow(beatMarks, beatSlam);
    if (flow.tricks) console.info(`[DUNK-BEATS] ${flow.label} · exec +${flow.beatExec.toFixed(1)} · style +${flow.flowStyle.toFixed(1)} (${beatMarks.map((m) => `${m.label}@${m.beat}:${m.grade}`).join(' ')} · slam ${beatSlam ?? '—'})`);
    if (flow.perfect) verdictParts.push('PERFECT FLIGHT');
    // dunk-next phase 2: ORIGINALITY — the dunk as the night remembers it, read against who showed what first. Fresh pays style; the
    // other dunker's idea pays nothing, and a dunk that is nothing but his is SEEN IT (the panel's own repeat rule, applied to a copy).
    const dunker: Dunker = turn === 'rival' ? foe.id : 'player';   // dunk-next phase 5: each dunker of the field by his own id
    const elements = dunkElements({
      tricks: flight.attempt.tricks.map((t) => ({ id: t.id, label: t.label })),
      runway: [...runwayLabels, ...(doubleLaunched && !boardTopFlip ? ['DOUBLE-LAUNCH'] : [])],
      prop: prop !== 'none' ? { id: prop, label: propLabel(prop) } : null,
      launch: launchTag.includes('→') ? launchTag : '',
      foot: launchFoot, range: rangeLabel(launchRange), side: launchSide, hang: hangBonus > 0,
    });
    const fresh = nightMemory.read(elements, dunker);
    nightMemory.show(elements, dunker); refreshTips();
    const seenIt = isRepeat || fresh.copiedWhole;
    { const line = originalityLine(fresh, copierName(fresh, dunker)); if (line && !isRepeat) verdictParts.push(line); }   // (phase 5: named after whoever showed it first)
    console.info(`[DUNK-FRESH] ${dunker} ${Math.round(fresh.freshness01 * 100)}% fresh · style +${fresh.style.toFixed(2)} · new ${fresh.fresh.map((e) => e.label).join(', ') || '—'} · copied ${fresh.copied.map((e) => e.label).join(', ') || '—'}${fresh.copiedWhole ? ' · SEEN (a copy)' : ''}`);
    // DUNK-CONTROL-JUICE: the runway tricks (a toss, a kick, a cartwheel, the hop) and a caught lob are judged on top; an
    // obstacle pays only CLEARED (a clip never reaches this path)
    // P3 (2026-09-16): the three numbers are computed in one pure place (core/DunkCard) and they mean what their names
    // say. DIFFICULTY is WHAT YOU TRIED — the vocabulary carries it, the run-up is a qualifier worth about a point —
    // and the STYLE TIER moved to STYLE, where calling your signature belongs. Measured before: every attempt in the
    // lab scored DIFF 10.0, the cap, so a WINDMILL and a BETWEEN THE LEGS off a self-lob were the same dunk.
    const { difficulty, execution, style: styleScore } = dunkCard({
      trickDifficulty: trickDifficulty + (calledFinish?.difficulty ?? 0), runwayDifficulty: runwayDifficulty + (signature?.nod ?? 0) + (doubleLaunched ? DOUBLE_LAUNCH.difficulty : 0), propBonus: PROP_BONUS[prop],
      charge, launchSpeed01, styleTier: STYLE_TIER[style], styleTaps,
      hype, hang: hangBonus > 0, repeat: seenIt, execution01: qteAccuracy,
      chainTricks: Math.max(0, flight.attempt.tricks.length - 1),
      beatExec: flow.beatExec, flowStyle: flow.flowStyle + fresh.style + pumpStyle,   // dunk-next phase 8: + the hang pump (0 without one)
    });

    // THE BUILDING IS PART OF THE PANEL. Momentum reached the score only as hype into the NEXT attempt's
    // style term; the judges themselves never heard the room, in the one mode on the platform that has
    // judges. `CROWD_SWAY` is sized to move the marginal card and nothing else.
    // THE THREE NUMBERS THE JUDGES ACTUALLY USED. A player got a total between 30 and 50 and no way to know
    // whether they lost it on difficulty, execution or style -- so they could not know what to change. The
    // panel already weights these three; showing them costs nothing and is the difference between a score
    // and a lesson.
    // JUDGE TRANSPARENCY (owner's pillars brief, 2026-09-18 §4): the panel's four reads, in words — the APPROACH (the run, the
    // takeoff, the runway beats, the caught toss), the AIR (the tricks, the taps, the hang), the PRECISION (the slam's timing)
    // and the room (HYPE, and whether the panel has seen this one) — so a card is a lesson, not a number
    const approachBits = [launchSpeed01 >= 0.8 ? 'FULL RUN' : launchSpeed01 >= 0.45 ? 'JOG' : 'WALK-UP', launchTag, ...runwayLabels, lob.caught ? lob.label : '', doubleLaunched && !boardTopFlip ? 'DOUBLE-LAUNCH' : ''].filter(Boolean);   // the sky tap, the board top and the board run are runway labels
    const airBits = [...flight.attempt.tricks.map((t) => t.id.toUpperCase()), calledFinish?.label ?? '', flow.label, styleTaps > 0 ? `${styleTaps} STYLE TAP${styleTaps > 1 ? 'S' : ''}` : '', pumpStyle > 0 ? 'HANG PUMP' : '', hangBonus > 0 ? 'HANG' : ''].filter(Boolean);
    const judgeWhy = `APPROACH ${approachBits.join(' · ')} │ AIR ${airBits.join(' · ') || 'straight up'} │ PRECISION ${Math.round(qteAccuracy * 100)}% │ HYPE ${Math.round(momentum.score01 * 100)}% · FRESH ${Math.round(fresh.freshness01 * 100)}%${seenIt ? ' · SEEN IT' : ''}`;
    lastJudgeWhy = judgeWhy; lastDifficulty = difficulty; lastExecution = execution; lastStyleScore = styleScore;
    // HOOPS-TO-75 HP-1: the timing line waits until the judge cards finish — one overlay at a time
    ctx.setHud({ slamTiming: '', breakdown: '', judgeWhy: '' });
    console.info(`[JUDGE-WHY] ${judgeWhy}`);
    // dunk-next phase 2: the judges SAY it — Silk (the style judge) on a dunk the night has not seen, Reign on a copy. The cards are the panel's.
    const scores = judgeDunk(difficulty, execution, styleScore, momentum.score01).map((j) =>
      fresh.copiedWhole && j.name === 'Reign' ? { ...j, line: 'Reign: I saw that an hour ago. From the other guy.' }
      : !seenIt && fresh.style >= 1 && j.name === 'Silk' ? { ...j, line: 'Silk: never seen that tonight. THAT is why I came.' } : j);
    lastScores = scores;
    // THE STAKES SCALE THE PANEL, they do not replace it: the judges still judge the dunk, and then what
    // it cost to get there is applied on top. A called trick that fired pays a bonus; one that did not
    // costs more than never calling. See core/DunkStakes.ts for why the penalty is bigger than the bonus.
    stakes = spendAttempt(stakes);
    const landedIds = flight.attempt.tricks.map((t) => t.id);
    const scale = stakesScale(stakes, landedIds, true);
    const dunkTotal = Math.round(scores.reduce((s, j) => s + j.score, 0) * scale);   // MIN_TOTAL..PERFECT_TOTAL (30..50)
    if (stakes.called) {
      flash(ctx, callLanded(stakes, landedIds, true) ? `CALLED IT — ${calledLabel()}!` : `CALLED ${calledLabel()} — DIDN'T SHOW IT`, 1100);
    }

    // CHAIN: consecutive approval-band dunks build the multiplier; each link
    // pumps extra hype (which feeds the NEXT dunk's style score — real teeth)
    // Game-Breaker: an eruption-band dunk is a highlight that shifts the building
    const rivalsDunk = turn === 'rival';   // phase 11: the rival's card is his — the player's building, chain and hype are the player's
    if (rivalsDunk) { /* the room still reacts below (the crowd, the reveal) — the player's momentum does not */ }
    else if (dunkTotal >= BAND_TOTAL.eruption) {
      momentum.report({ kind: 'highlight_dunk', weight: perJudgeAvg(dunkTotal) >= MONSTER_AVG ? 30 : 18 });
    } else if (perJudgeAvg(dunkTotal) <= FLAT_AVG) {
      momentum.report({ kind: 'contest_low' });
    }
    momentum.update(0); // settle tier for this beat
    const tier = momentum.tier;
    if (!rivalsDunk && (tier === 'on_fire' || tier === 'hot')) {
      hype = Math.min(100, hype + (tier === 'on_fire' ? 14 : 7));
      verdictParts.push(tier === 'on_fire' ? 'THE BUILDING IS ON FIRE' : 'HEATING UP…');
    }

    if (rivalsDunk) { /* no player chain on the rival's dunk */ }
    else if (dunkTotal >= CHAIN_THRESHOLD) {
      chain++;
      if (chain >= 2) {
        hype = Math.min(100, hype + chain * 5);
        verdictParts.push(`CHAIN x${chain}!`);
        SoundKit.play('uiTick', { pitch: 1 + chain * 0.15 });
      }
    } else {
      chain = 0;
    }

    if (dunkOff > 0) { if (rivalsDunk) dunkOffRival = dunkTotal; else dunkOffPlayer = dunkTotal; }   // dunk-next: the dunk-off's own card — never the night's totals, never the staked card
    else {
      if (rivalsDunk) rivalTotal += dunkTotal;
      else { playerTotal += dunkTotal; makes++; bestChain = Math.max(bestChain, chain); playerCards.push(dunkTotal); }
      // the FINISH CLIP goes in, not only a label: the body's finish is picked deterministically from these
      // same values, so the card is enough to re-perform the attempt if a replay is ever built
      if (!rivalsDunk) card = addAttempt(card, {
        round, style: STYLE_LABEL[style], prop: propLabel(prop),
        finish: aerialClip, label: finishBanner(true, qteAccuracy, inOffHand(), calledAirTrick()).replace('!', '') || STYLE_LABEL[style],
        judges: scores.map((j) => j.score), total: dunkTotal, made: true,
        diff: difficulty, exec: execution, look: styleScore,   // P9: the night's report reads these back
      });
    }
    // Hype is fed by the QUALITY of the dunk, not the raw total — the total's
    // range moved with the ceiling and `dunkTotal * 2` would now fill the meter
    // almost instantly, quietly wrecking the momentum curve. Per-judge average
    // is scale-free: this yields the same 36..60 it always did.
    if (!rivalsDunk) hype = Math.min(100, hype + perJudgeAvg(dunkTotal) * 6);
    if (rivalsDunk) rivalScored = true;   // dunk-next phase 4: his card is the panel's now — a skip only hurries the cut and the reveal
    if (dunkOff > 0) dunkOffCards[rivalsDunk ? 'rival' : 'player'] = { total: dunkTotal, execution, difficulty, style: styleScore };   // endless dunk-offs: the numbers the tiebreak reads
    noteBest(rivalsDunk ? 'rival' : 'player', dunkTotal);
    if (dunkOff === 0) bookField(ctx, rivalsDunk ? foe.id : PLAYER_ID, dunkTotal);   // dunk-next phase 5: the standings
    if (flow.perfect) {   // dunk-next: a perfect flight is the building's — whoever threw it
      SoundKit.play('crowdCheer', { volume: 0.8, pitch: 1.1 }); mic?.crowd('crowd.erupt', 2);
      if (!rivalsDunk) hype = Math.min(100, hype + 6);
    }

    ctx.feel?.impact?.(0.2 + execution / 15);
    SoundKit.play('score', { pitch: 1 + Math.min(1, hype / 100) });
    const named = [...runwayLabels, ...trickLabels];
    if (named.length) {   // P1: the card juice scales with the named dunk — the banner names it, the building answers it
      ctx.camDirector.pulse(Math.min(1.2, 0.5 + named.length * 0.25), 0.5);
      SoundKit.play('crowdCheer', { volume: Math.min(0.9, 0.4 + difficulty * 0.05) });
    }
    flash(ctx, (rivalsDunk ? `${foe.name}: ` : '') + [signature ? `${signature.name} — ${signature.by.toUpperCase()}`
      : named.length ? `${named.join(' → ')} DUNK!` : finishBanner(qteHit, qteAccuracy, inOffHand(), calledAirTrick()), ...verdictParts].filter(Boolean).join(' · '));
    if (dunkTotal >= BAND_TOTAL.eruption) { SoundKit.play('crowdCheer'); EffectsKit.burst(ctx.scene, player.root.position.add(new Vector3(0, 1.8, 0)), 'confetti'); }
    landingClip = pickLanding(dunkTotal);   // A+ P8 H5: plays at feet-down after the replay hands the root back, not on the flush frame

    // A+ P8 H5: the replay re-flies the recorded root for up to 8 s (a 4 s window at 0.5×) and outlives this 3.5 s race; the
    // un-raced promise is what knows when the root is the mode's again — then it falls to the floor and lands. The replay
    // writes a rotationQuaternion the mode never uses (it yaws by Euler), so the Euler yaw is handed back with the root.
    replaying = true; replayAir = false; replayAerial = false; replayPrevY = player.root.position.y;
    limbDrag?.reset(); wristLayer?.reset();   // DUNK MOTION: the replay re-flies the root from the runway — the followers start again there
    // THE REPLAY IS THE FLIGHT, not the walk to the baseline. Filmed for a review (2026-09-14): the 4 s
    // buffer played whole at 0.5x was eight seconds of replay, most of it the dunker jogging up the floor
    // with the ball on the ground behind him. The mode knows exactly how long this flight took --
    // `launchRealMs` to now -- so it trims to that plus a beat of run-up for context, which is the shape a
    // broadcast actually cuts.
    // DUNK MOTION phase 12 — THE TRIPLE CUT (owner decisions: made dunks, skippable, ~2 s, a contest SHOW). It was the whole flight
    // re-flown at 0.5× for up to eight seconds, from a runway jog, with the clips re-fired over the root. Now: the flush three times —
    // under the rim, on the iron, from the stands — out of the RECORDED POSE, and a big one freezes on the contact frame as a poster.
    const big = dunkTotal >= BAND_TOTAL.eruption || !!signature;
    const theName = signature ? signature.name : named.length ? `${named.join(' → ')}` : finishBanner(qteHit, qteAccuracy, inOffHand(), calledAirTrick()).replace('!', '') || 'THE DUNK';
    const call = announcerCall({ total: dunkTotal, name: theName, bands: BAND_TOTAL, seen: seenIt, dunker: turn === 'rival' ? foe.name : undefined, seed: seedOf(`${theName}:${dunkTotal}:${round}:${dunkInRound}`) });
    if (!micMake(theName, scores.reduce((a, j) => a + j.score, 0), seenIt)) announce(ctx, call);   // the lower third only when the voices never arrived
    phoneFlashes?.burst(big ? 22 : 10, big ? 2.4 : 1.6);
    if (big) pyro(ctx);
    const contactSec = flushRealSec || resolveRealMs / 1000;
    const harnessPaused = (): boolean => typeof ctx.phase === 'function' && ctx.phase() === 'paused';
    // IMPROVE (2026-10-06): THE CUT IS ON. `cutting` was declared and reset but never set, so the old re-fly block kept re-firing the
    // run and launch clips under the recorded pose for the whole cut — blended every frame for nothing (the pose is the frame's last
    // writer), with those clips' end events firing mid-cut. The recorded pose owns the body now, as the flag always said.
    cutting = true; setCinematic(ctx.scene, 1);   // vis-hoops-dunk: the broadcast's bars over the cut (DOM, eased by the harness)
    const cuts = showCuts(motionPolicy().travel);   // the tuned triple, then (wave 3) the orbit round the rim; reduced motion keeps the triple
    const cutDone = replay.playCuts(rim, contactSec, cuts, {
      freezeSec: big ? POSTER_SEC : 0,
      onCut: (i, c) => { ctx.setHud({ cut: `REPLAY ${i + 1}/${cuts.length} · ${c.label}` }); if (i > 0) SoundKit.play('whoosh', { pitch: 1.6 + i * 0.2, volume: 0.25 }); },
      onFreeze: () => { ctx.setHud({ cut: 'THE POSTER' }); if (turn === 'player') capturePoster(ctx, { title: theName, by: signature?.by ?? '', total: dunkTotal }); },
      paused: harnessPaused,   // IMPROVE (2026-10-06): the cut holds while the game is paused
    }).then(() => { replaying = false; cutting = false; replayAir = false; player.root.rotationQuaternion = null; dropToFloor = true; console.info('[HANDS] triple cut end'); });
    ctx.camDirector.suspended = true;
    const gen = modeGen;
    await Promise.race([cutDone, pausableDelay((cutsSec(cuts) + (big ? POSTER_SEC : 0)) * 1000 + 1200, harnessPaused)]);   // IMPROVE (2026-10-06): the net does not run through a pause
    if (!alive(gen)) return;   // IMPROVE (2026-10-06): left mid-replay — nothing below may touch the disposed scene
    replay.stop(); cutting = false; replaying = false; setCinematic(ctx.scene, 0);
    ctx.camDirector.suspended = false;
    ctx.setHud({ cut: '' });
    airHeld = false; cancelLiveCeleb(); celebFace = null;   // DUNK-LAND-CELEBRATE: the celebration already played live — after the cut he stands in idle

    // Phase 7: STAGED REVEAL — confer, Silk, Doc, the long Prime beat,
    // then the total + eruption/hush. Not a number flash.
    crowd.onScore(dunkTotal);
    revealed = [];
    reveal.start(scores);
    if (rivalsDunk) ctx.setHud({ rivalScore: rivalTotal, judgeReveal: [] });
    else ctx.setHud({ score: playerTotal, hype: Math.round(hype), chain, judgeReveal: [] });
    setPhase('judging');
    revealTail = REVEAL_TAIL_SEC;   // IMPROVE (2026-10-06): advanced from update() REVEAL_TAIL_SEC after the reveal ends (was a REVEAL_DURATION_SEC + 0.4 s timeout)
    finishing = false;
  }

  /**
   * IMPROVE (2026-10-06): THE PRACTICE RUNWAY. Every attempt used to spend one of the night's four judged dunks, so the only place to
   * learn the slam window and the trick cues was the contest itself. On the practice runway (R1 on the runway) the flight is the real
   * one — the same window, the same cues, the same flush — and then it is over: the slam's read on the banner, no judges, no replay,
   * no stakes spent, no score, the night's numbers untouched, and the runway back after one beat. The rival never comes (the dunk
   * count does not move). A fuller version would add a slow-motion toggle and a per-trick drill list.
   */
  function finishPractice(ctx: ModeContext, made: boolean): void {
    const read = slamTiming?.label ?? '';
    const beats = flightFlow(beatMarks, beatSlam).label;   // dunk-next: the practice runway says how the beats went too
    const ch = challenge ? challengeRun(ctx, made) : '';   // dunk-next phase 6: a picked set piece is checked and carded (core/DunkChallenges)
    flash(ctx, ch || `PRACTICE · ${made ? 'MADE IT' : missWhy()}${beats ? ` · ${beats}` : ''}${read ? ` · ${read}` : ''}`, ch ? CHALLENGE_BEAT_MS : MISS_BEAT_MS);
    ctx.setHud({ judgeReveal: null, hint: '', slamTiming: read });
    if (!made) { landingClip = DUNK_LAND_ABSORB_CLIP; landNow(); }
    console.info(`[DUNK-PRACTICE] ${made ? 'made' : 'missed'}${read ? ` · ${read}` : ''}`);
    setPhase('judging');
    later(() => { if (phase !== 'judging') return; cancelLiveCeleb(); celebFace = null; clearBanner(ctx); resetForNextAttempt(ctx); }, ch ? CHALLENGE_BEAT_MS : MISS_BEAT_MS);
    finishing = false;
  }

  // ── dunk-next phase 6: CHALLENGES (core/DunkChallenges) and UNLOCKS (core/DunkUnlocks) ─────────────────────────────────────
  // Owner, 2026-10-06: "set-piece challenges … each with a target card; and unlocks earned by winning nights (props, courts,
  // celebrations) stored on the device (no DB). Presentation of unlocks only; no new currency or payout." L1 on the practice runway picks
  // a set piece (and sets up its prop); the next practice dunk is checked against it and, when it was the set piece, carded against the
  // target — the contest's own card for that dunk in a neutral room, never the night's (no totals, no staked card, no night memory).
  // A won night and a cleared challenge move the device's ladder; what it opens is named on the night card and the banner. Courts are
  // not gated: the court is picked in the lobby (another lane's). A dev / agent run opens the ladder (DunkUnlocks.devUnlockOverride).
  /** TUNED (dunk-next phase 6): how long a challenge's verdict holds the runway (it is a longer line than a practice read). */
  const CHALLENGE_BEAT_MS = 2400;
  let unlocks: UnlockState = emptyUnlocks(), unlocksDev = false, challenge: DunkChallenge | null = null;
  function deviceStore(): Storage | null { try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; } }
  function readUnlocks(): void {
    const o = process.env.NODE_ENV === 'development' && typeof location !== 'undefined' ? devUnlockOverride(location.search) : null;
    unlocksDev = o === 'all';
    unlocks = unlocksDev ? allOpen() : withVerifiedJump(loadUnlocks(deviceStore()), verifiedCm, stakedRun()).state;   // Phase 9: this visit's verified jump, if one was read
    console.info(`[DUNK-UNLOCKS] ${unlocksDev ? 'dev: all open' : `${unlocks.nightsWon} nights won · ${unlocks.beaten.length} challenges beaten`}`);
  }
  /**
   * dunk-flagship Phase 9: THE VERIFIED VERTICAL OPENS THE JUMPING FEATS. The server answers for the signed-in account: a number only
   * for a verified 18+ athlete who opted in and has a verified jump saved (GET /api/dunk/verified-jump, Phase 5) — that answer is the
   * adult gate, and without it this phone's jump history is NEVER read (a teen's or a kid's session, a guest, the rig). With it, the
   * best of the saved jump and the phone's own verified hands-on-hips jumps. A staked or ladder run ignores it (withVerifiedJump).
   */
  let verifiedCm: number | null = null;
  const stakedRun = (): boolean => typeof location !== 'undefined' && isStakedRun(location.search);
  async function readVerifiedVertical(ctx: ModeContext): Promise<void> {
    const serverCm = await fetchVerifiedJumpCm();
    const device = verifiedVertical({ verifiedAdult: serverCm !== null }, () => loadJumps(deviceStore()));
    verifiedCm = serverCm === null ? null : Math.max(serverCm, device ?? 0);
    if (unlocksDev || ended || ctx.scene.isDisposed) return;
    const r = withVerifiedJump(unlocks, verifiedCm, stakedRun()); unlocks = r.state;
    console.info(`[DUNK-UNLOCKS] verified jump: ${verifiedCm === null ? 'none read' : `${verifiedCm} cm${stakedRun() ? ' (a staked run: not counted)' : ''}`}${r.opened.length ? ` · ${openedLine(r.opened)}` : ''}`);
    if (r.opened.length) flash(ctx, `YOUR VERIFIED ${Math.round(verifiedCm ?? 0)} CM JUMP — ${openedLine(r.opened)}`, 1600);
  }
  /** Keep the ladder on the device (never the dev override's all-open state). */
  function keepUnlocks(): void { if (!unlocksDev) saveUnlocks(deviceStore(), unlocks); }
  const openedLine = (opened: readonly DunkUnlock[]): string => (opened.length ? `UNLOCKED: ${opened.map((u) => u.label.split(' — ')[0]).join(' · ')}` : '');
  function challengeHud(): string {
    if (!practice) return '';
    return challenge ? challengeChip(challenge, unlocks.best[challenge.id] ?? 0, unlocks.beaten.includes(challenge.id)) : `CHALLENGES · L1 (${unlocks.beaten.length}/${DUNK_CHALLENGES.length} BEATEN)`;
  }
  function cycleChallenge(ctx: ModeContext): void {
    challenge = nextChallenge(challenge?.id);
    if (challenge?.prop && (PROPS as readonly string[]).includes(challenge.prop) && challenge.prop !== prop) {
      prop = challenge.prop as Prop; propMemory[propCategory(prop)] = prop;
      ctx.setHud({ prop: propLabel(prop) });
      queuePropSetup(ctx);
    }
    ctx.setHud({ challenge: challengeHud() });
    flash(ctx, challenge ? `CHALLENGE: ${challenge.name} — ${challenge.brief.toUpperCase()} · TARGET ${challenge.target}` : 'NO CHALLENGE — FREE PRACTICE', challenge ? 2200 : 1100);
    SoundKit.play('uiTick', { pitch: challenge ? 1.35 : 0.9 });
  }
  /** The practice dunk against the picked set piece: the facts, the card, the verdict, the device's ladder; the banner's words back. */
  function challengeRun(ctx: ModeContext, made: boolean): string {
    const c = challenge!;
    const flow = flightFlow(beatMarks, beatSlam);
    const tricks = flight.attempt.tricks;
    const signature = signatureFor(runwayIds, tricks.map((t) => t.id));
    const cardNow = challengeCard({
      trickDifficulty: flight.attempt.difficulty - STYLE_TIER[style], runwayDifficulty: runwayDifficulty + (signature?.nod ?? 0) + (doubleLaunched ? DOUBLE_LAUNCH.difficulty : 0),
      propBonus: PROP_BONUS[prop], charge, launchSpeed01, styleTier: STYLE_TIER[style], styleTaps, hang: hangSec >= 0.5, execution01: qteAccuracy,
      chainTricks: Math.max(0, tricks.length - 1), beatExec: flow.beatExec, flowStyle: flow.flowStyle + pumpStyle,
    });
    const res = checkChallenge(c, {
      made, tricks: tricks.map((t) => t.id), prop, range: rangeLabel(launchRange), foot: launchFoot, side: launchSide, perfect: flow.perfect, onBeat: flow.onBeat, total: cardNow.total,
    });
    const before = unlocks.best[c.id] ?? 0;
    let opened: DunkUnlock[] = [];
    if (res.verdict === 'cleared' || res.verdict === 'short') {
      const r = recordChallenge(unlocks, c.id, res.total, res.verdict === 'cleared');
      unlocks = r.state; opened = r.opened; keepUnlocks();
    }
    if (res.verdict === 'cleared') { SoundKit.play('crowdCheer', { volume: 0.7 }); EffectsKit.burst(ctx.scene, player.root.position.add(new Vector3(0, 2, 0)), 'confetti'); }
    ctx.setHud({ challenge: challengeHud() });
    console.info(`[DUNK-CHALLENGE] ${c.id}: ${res.verdict}${res.missing ? ` (${res.missing})` : ''} · card ${cardNow.total} / ${c.target}${opened.length ? ` · ${openedLine(opened)}` : ''}`);
    return [challengeLine(c, res, before), openedLine(opened)].filter(Boolean).join(' · ');
  }

  /** The label of the trick the player called, or '' — one place, so the banner and the bezel agree. */
  function calledLabel(): string {
    return stakes.called ? (DUNK_TRICKS.find((t) => t.id === stakes.called)?.label ?? '') : '';
  }

  /**
   * SAME DUNK, ONE FEWER TRY.
   *
   * Deliberately NOT advanceAfterJudging: `dunkInRound` does not move, the round does not move, and the
   * stakes ledger survives — it is the thing counting down. Everything else about the runway resets
   * exactly as it does between dunks, so a retry starts from the same standing position as a first
   * attempt and the only difference is what it is worth.
   */
  /** dunk-next phase 8: the retryable miss on the table (performance.now() of the call; -1 = none), the beat's own token, the bloopers. */
  let runBackAt = -1, runBackSeq = 0, bloopN = 0, runBackHud = false;
  /** RUN IT BACK: the miss beat ends now and the runway is back. Only on the player's retryable miss, only from RUN_BACK_MIN_MS. */
  // CAMERA TIP (2026-10-29, cam.dunkFraming, default off — none of this runs with the knob off)
  let camTuneKey = '';
  function camAspect(ctx: ModeContext): number {
    const e = ctx.scene.getEngine(); const h = e.getRenderHeight(); return h > 0 ? e.getRenderWidth() / h : 1;
  }
  function camFramingStep(ctx: ModeContext): void {
    const runUp = phase === 'approach' || phase === 'charge';
    const t = runUpTune({ runUp, speed: Math.abs(holdRunSpeed), aspect: camAspect(ctx) });
    const k = tuneKey(t); if (k !== camTuneKey) { camTuneKey = k; ctx.camDirector.tuneFollow(t); }
    if (phase === 'resolve' || phase === 'judging') {
      const cam = ctx.scene.activeCamera as import('@babylonjs/core').TargetCamera | null; if (!cam) return;
      const p = cam.position, c = clearOfHoop({ x: p.x, y: p.y, z: p.z }, DUNK_BACKBOARD_Z);
      if (c.x !== p.x || c.y !== p.y || c.z !== p.z) { p.set(c.x, c.y, c.z); cam.setTarget(player.root.position.add(new Vector3(0, 1.3, 0))); }
    }
  }
  function runItBack(ctx: ModeContext): boolean {
    if (runBackAt < 0 || phase !== 'judging' || turn !== 'player') return false;
    if (!runBackReady(performance.now() - runBackAt)) return false;
    runBackSeq++;   // the beat's own timer is void
    console.info(`[DUNK-RETRY] RUN IT BACK ${Math.round(performance.now() - runBackAt)} ms after the miss (the beat is ${MISS_BEAT_MS})`);
    runBackAt = -1;
    SoundKit.play('uiTick', { pitch: 1.3, volume: 0.35 });
    clearBanner(ctx); retryThisDunk(ctx);
    return true;
  }
  function retryThisDunk(ctx: ModeContext): void {
    if (phase !== 'judging') return;
    cancelLiveCeleb(); celebFace = null;
    clearBanner(ctx); ctx.setHud({ judgeReveal: null });
    resetForNextAttempt(ctx);
  }

  async function advanceAfterJudging(ctx: ModeContext): Promise<void> {
    if (phase !== 'judging' || awaitingRival) return;   // already advanced (watchdog vs normal path race), or advancing: his body is on its way
    revealTail = -1; revealHold = false;   // IMPROVE (2026-10-06): one advance per reveal, whoever got here first
    clearBanner(ctx); ctx.setHud({ judgeReveal: null });
    if (turn === 'rival') {   // phase 11: the rival's own count, then the runway back
      stakes = freshStakes();
      rivalDunkNum++;
      if (rivalDunkNum < dunksThisRound()) { resetForNextAttempt(ctx); return; }
      endRivalTurn(ctx);
      return;
    }
    // the dunk is over however it ended: fresh attempts, and the call cleared. A call belongs to one dunk.
    stakes = freshStakes();
    dunkInRound++;
    if (dunkInRound < dunksThisRound()) {
      resetForNextAttempt(ctx);
      return;
    }
    dunkInRound = 0;
    await rivalRound(ctx);
  }

  function resetForNextAttempt(ctx: ModeContext): void {
    ctx.setHud({ bannerHigh: false });
    judgesTable?.clear();   // vis-hoops-dunk: the last dunk's cards come down with the run-up
    player.root.position.set(0, 0, CFG.startZ);
    player.root.rotation.y = Math.PI;
    player.root.rotation.z = 0; airLean = 0; holdRunSpeed = 0; approachMove.stop();
    airHeld = false; dropToFloor = false; dropVy = 0; liveLandAt = -1; cancelLiveCeleb(); replaying = false; replayAir = false; player.root.rotationQuaternion = null;   // A+ P8
    cutting = false; celebPick = null; soundGapUntil = 0; celebFace = null; ctx.setHud({ cut: '', call: '', poster: null });   // DUNK MOTION phase 12
    armedAir = null; spin.reset(); replaySpinYaw = 0; clearBeats(ctx);   // dunk-next: the strip goes with the attempt
    slamVariant = null; finishVariant = null; reverseCommitSec = 0; reverseTurning = false;   // DUNK-FLAGSHIP Phase 7
    playClip(SPORT_CLIP.idle, { loop: true });
    charge = 0; qteHit = false; qteWindowOpen = false; qteAccuracy = 0; shortOfIron = false; rimCamCut = false; hangSlowMoLatch = false; contactLatch = false;
    dunkHooks.reset();   // CONTACT-RIM-SOUND: the hooks latch per attempt, reset with contactLatch (DUNK-MODE-PLAN §11.2 H2)
    dunkBody.reset(); bodySlamClip = null; bodyRT = 0;
    jamSec = -1; jamContact = false; flushRealSec = 0; netRealSec = 0; hangOn = false; hangHeldSec = 0; lagLive = false; hoopJuice?.hold(false);   // DUNK-HANDS-RIM
    styleTaps = 0; hangSec = 0; revealed = []; slamTiming = null;
    runUpPeak = 0; obstacleClipped = false; toppling = false; runwayIds = [];
    dubbleGrabbed = false; dubbleReachK = 0; straddleK = 0; dubblePassed = false; dubbleAir = null;
    // THE FLIGHT'S ONCE-A-FLIGHT FLAGS ARE PER ATTEMPT (2026-09-18, measured: the bus wall run refused attempt 2 of a night — busRan, like
    // doubleLaunched / skyTapped / boardRan, was reset at the mode's start only, so every second flight of a night found its board / sky / bus 'spent')
    vectorAt = -1e9; vectorWallRun = false; doubleLaunched = false; doubleLaunchLift = 0; boardSwung = false; hangBase = null; swingAng = 0; skyTapped = false; boardTopFlip = false; boardRan = false; l1DownAt = -1; busRun = null; busLaunch = null; busRan = false;
    whole.hung = 0;   // lane/motion-dunks
    wholeStop(); whole.prev = null; if (whole.first) whole.body = whole.first; whole.w = 0; whole.arm = 0; whole.slam = false; whole.ground = false; whole.pick = null; whole.turn = 0; whole.back = -1; whole.l0 = 0; whole.ly = 0; whole.roll = 0; resetLob(); resetRunway(); ballSim.stop(); looseBall = false; flush = null; jamPrevLive = false; dribble?.update(0, 0, false); gatherLatched = false; gatherStride = false; gatherRun = null; finishRelease = -1; attachBallToHand(ball, player.skeleton, 'RightHand'); ebState.inLeftHand = hs('Right') === 'Left'; setWin('run');
    settleLatch = false; settleArmed = false; fovRelease(); setTrail('soft');   // juice soft: back to the runway
    void setupProp(ctx);
    // P7 (2026-09-16): THE RUNWAY GETS ITS CAMERA BACK. `snapTo` places and aims the camera but never touches the
    // director's MODE, and the verdict portrait is a FIXED camera — so the whole next run-up was filmed from the spot
    // the last dunk was judged from, and the dunker drifted to the edge of frame as he walked back to the top of the
    // runway. Measured in the lab: an attempt's opening frame is the hero half out of shot at the left edge with the
    // rim not in the picture at all. (The rival-round path already knew to do this; the player's own did not.)
    ctx.camDirector.mode = 'follow';
    ctx.camDirector.snapTo(player.root.position, rim);
    setPhase('approach');
    // Phase 4: EVERY ATTEMPT'S OOP STARTS IN THE PASSER'S HANDS. setupProp hands him the ball only in the approach/charge, and on a reset
    // it runs before this setPhase — so from a night's second attempt the dunker ran up dribbling it and the run-time throw (Phase 3)
    // left from HIS hand (measured: 4 of 6 sweep attempts). (The old after-take-off throw hid it by snapping it to the passer at the launch.)
    if (isOop(prop) && prop !== 'oopalien' && teammate && !lob.live) { dribble?.update(0, 0, false); attachBallToHand(ball, teammate.skeleton, 'RightHand'); console.info('[HANDS] ball → passer (the new attempt)'); }
    // THE NEED — final-round pressure number: what this dunk must average
    // to stay ahead of the rival's pace (they dunk after you)
    const isFinalRound = round === TOTAL_ROUNDS;
    const deficit = rivalTotal - playerTotal;
    const need = isFinalRound && dunkOff === 0 ? Math.max(0, deficit + RIVAL_PACE) : 0;   // (dunk-next: the dunk-off has no pace to chase — he answers you)
    revealTail = -1; revealHold = false; hangPrompt = false; lineHint = '';   // IMPROVE (2026-10-06)
    clearTakeoff(ctx);   // dunk-next phase 7: the mark and the read go with the attempt
    pumpUsed = false; pumpStyle = 0; pumpCueUp = false;   // dunk-next phase 8
    runBackAt = -1; if (runBackHud) { runBackHud = false; ctx.setHud({ runBack: false }); }   // dunk-next phase 8: the miss's chip goes with it
    runwayHint = practice ? 'PRACTICE — HOLD to run · JUMP at the line · press to flush · R1 back to the contest'
      : dunkOff > 0 ? `DUNK-OFF — one dunk, ${foe.name} answers it. Make it one he cannot.`
      : need > 0 ? `FINAL ROUND — you need big numbers (${deficit > 0 ? `down ${deficit}` : `up ${-deficit}`})` : 'HOLD to run · tap JUMP at the line · press to flush';
    idleSec = 0; idleTipShown = null;
    ctx.setHud({
      dunkNum: `${dunkInRound + 1}/${dunksThisRound()}`,
      attempt: attemptChip(),
      // the LAST attempt's verdict must not hang over this one: measured on the probe, the readout from
      // attempt 1 was still on screen through attempt 2 because only a resolve ever wrote the field.
      slamTiming: '', breakdown: '', judgeWhy: '',
      need: need > 0 ? need : 0,
      hint: runwayHint,   // F4 (review): six controls in one line taught none of them (IMPROVE 2026-10-06: the line is kept for the standing tips to give back to)
      charge: 0, slamPulse: false,
    });
    if (turn === 'player' && isStaticControlsHint(runwayHint)) ctx.setHud({ hint: liveRunwayHint() });   // DUNK-LIVE-TIMING-FIX LP-04: every attempt (RUN IT BACK too) opens with the live run line
    mic?.release();
    if (turn === 'player') {   // THE MIC: who is up — the attempt, and the pressure in the final round
      const moment = stakes.attemptsUsed >= 2 ? 'dunk.lastchance' : stakes.attemptsUsed === 1 ? 'dunk.retry'
        : isFinalRound && dunkInRound === 0 && dunkOff === 0 ? (deficit > 0 ? 'dunk.need' : 'dunk.need.ahead') : 'dunk.up';   // (dunk-next: a dunk-off is level — nobody is ahead)
      mic?.then({ moment, priority: 1, side: moment === 'dunk.up' ? 0.15 : 0 });
    }
    if (turn === 'rival') {   // phase 11: his attempt, his plan, his line on the HUD
      rivalScored = false;
      if (!holdRivalPlan) planRivalAttempt();   // dunk-next phase 4: a skip parks him here with his dunk already judged
      ctx.setHud({ dunkNum: `${rivalDunkNum + 1}/${dunksThisRound()}`, attempt: '', need: 0, hint: dunkOff > 0 ? `${foe.name} — HE NEEDS ${dunkOffPlayer ? dunkOffPlayer + 1 : 'A MAKE'} TO TAKE IT` : `${foe.name} — THE RIVAL'S DUNK` });
    }
  }

  // ── DUNK MOTION phase 11: THE RIVAL PLAYS ───────────────────────────────────────────────────────────────────────────
  // Owner, 2026-09-23: "fix the rivals dunk, it needs to look like one of the users attempts or like another person was playing".
  // The rival's turn was a scripted hop — a sine arc 1.2 m high slid linearly at the rim under a launch clip and a finish capture,
  // the card rolled up front. Now the rival IS a player: the bodies swap (the pipeline binds to whoever is dunking — bindBody) and
  // an AI hand feeds the SAME inputs a pad does, through the same input handler: the stick and RUN to the line, push 1-2 and the
  // take-off off the run, his trick on the d-pad and a face button, SLAM on a timing of his own. The judges score what he did.
  // His nerve (RivalNerve) and temperament (DunkRivals) decide the plan exactly as they decided the rolled card: what he goes for
  // (his signature dunk leads), how clean the slam is, and whether he blows it (he never finds the window).
  let turn: 'player' | 'rival' = 'player';
  // dunk-next phase 4 — SKIP HIS DUNK (core/DunkRivalSim). His run-up as last measured at a real take-off; whether his current dunk's card is
  // already the panel's (finishAttempt committed it — a skip then only hurries the cut and the reveal); and a reset that parks him without
  // rolling a plan (the skip has judged the one he was on).
  let rivalRunUp: RivalRunUp = DEFAULT_RIVAL_RUNUP, rivalScored = false, holdRivalPlan = false;
  let aiFeeding = false, rivalDunkNum = 0, playerProp: Prop = 'none';
  // dunk-next phase 3 — THE DUNK-OFF (core/ContinuousNight): which dunk-off this is (0 = none), and its two cards. NEVER the night's
  // totals and never the staked card: the night is still its four dunks.
  let dunkOff = 0, dunkOffPlayer = 0, dunkOffRival = 0;
  // ENDLESS DUNK-OFFS (owner decision 2026-10-06): each dunk-off card's three numbers, for the judges' declared tiebreak, and each
  // dunker's best single card of the night (dunk-offs included) for the safety cap — see ContinuousNight.dunkOffDecide.
  let dunkOffCards: { player: DunkOffCard | null; rival: DunkOffCard | null } = { player: null, rival: null };
  let nightBest = { player: 0, rival: 0 }, dunkOffBy = '';
  function noteBest(who: 'player' | 'rival', total: number): void { nightBest = { ...nightBest, [who]: Math.max(nightBest[who], total) }; }
  /** Dunks each dunker takes this round: two, or one in a dunk-off. */
  const dunksThisRound = (): number => (dunkOff > 0 ? 1 : DUNKS_PER_ROUND);
  const dunkOffChip = (): string => `YOU ${dunkOffPlayer || '—'} · ${foe.name} ${dunkOffRival || '—'}`;
  function startDunkOff(ctx: ModeContext, n: number): void {
    dunkOff = n; dunkOffPlayer = 0; dunkOffRival = 0; dunkInRound = 0; stakes = freshStakes(); dunkOffCards = { player: null, rival: null };
    ctx.setHud({ round: n > 1 ? `DUNK-OFF ${n}` : 'DUNK-OFF', dunkOff: dunkOffChip() });
    SoundKit.play('whistle'); SoundKit.play('crowdCheer', { volume: 0.7 }); mic?.crowd('crowd.erupt', 2);
    // endless dunk-offs: from the third, the judges DECLARE how a level card is broken — before the dunk, so it is a rule you can play to
    const rule = dunkOffRuleLine(n);
    flash(ctx, n > 1 ? `STILL TIED — DUNK-OFF ${n} · ONE DUNK EACH${rule ? ` · ${rule}` : ''}` : `TIED AT ${playerTotal} — DUNK-OFF! · ONE DUNK EACH`, rule ? 2800 : 2200);
    console.info(`[DUNK-OFF] ${n} · tied at ${playerTotal}`);
    resetForNextAttempt(ctx);
  }
  let rivalPlan: RivalAttempt | null = null;
  let rivalFed = { run: false, released: false, trickIdx: 0, slammed: false, slamUpAt: -1 };
  const playerCombos = new Set<string>(), rivalCombos = new Set<string>();   // the judges remember each dunker's own
  /** The pad the rival holds: an event into the SAME handler a player's pad reaches. */
  function aiFeed(ctx: ModeContext, e: FelInput): void { aiFeeding = true; try { def.onInput?.(ctx, e); } finally { aiFeeding = false; } }
  /** The dunker changes: the rival takes the runway (or hands it back), and the pipeline re-binds to the new body. */
  function swapBodies(ctx: ModeContext): void {
    const next = rival;
    if (!next) { console.error('[DUNK-RIVAL] no rival body to swap in — the turn stays with the dunker'); return; }   // rivalRound waits for him
    rival = player; player = next;
    bindBody(ctx);
    attachBallToHand(ball, player.skeleton, hand('RightHand')); ebState.inLeftHand = hs('Right') === 'Left';
    const combos = [...usedCombos]; usedCombos.clear();
    for (const c of (turn === 'rival' ? rivalCombos : playerCombos)) usedCombos.add(c);
    (turn === 'rival' ? playerCombos : rivalCombos).clear(); for (const c of combos) (turn === 'rival' ? playerCombos : rivalCombos).add(c);
  }
  /** What the rival goes for this time, and how clean: the nerve's reach picks the dunk (his signature leads), its execution band
   *  places the slam against the beat, its blown chance means he never finds the window. */
  function planRivalAttempt(): void {
    // dunk-next phase 3: in a dunk-off he is answering ONE card with ONE dunk — the deficit is the dunk-off's, and it is his last
    const sit = rivalSituation();
    // dunk-next phase 4: the roll lives in core/DunkRivalSim (rollRivalAttempt) — the SAME roll a skipped dunk is judged from, so
    // watching him and skipping him are one plan (the roll's body is this function's old one, line for line; a vitest holds that)
    const P = rollRivalAttempt(sit, foe);
    rivalPlan = P;
    rivalFed = { run: false, released: false, trickIdx: 0, slammed: false, slamUpAt: -1 };
    if (P.nerveLabel) console.info(`[DUNK-RIVAL] ${P.nerveLabel} (deficit ${rivalTotal - playerTotal})`);
    console.info(`[DUNK-RIVAL] ${foe.name} goes for ${P.tricks.map((t) => t.label).join(' → ') || 'a plain one'}${P.blew ? ' — and never finds the window' : ` · slam at execution ${P.acc.toFixed(2)}`} (reach ${P.reach.toFixed(1)})`);
  }
  /** Where he stands, as his nerve reads it: the dunk-off's one card, or the night. */
  function rivalSituation(): RivalSituation {
    return dunkOff > 0
      ? { deficit: dunkOffRival - dunkOffPlayer, isFinalRound: true, attemptsLeft: 1, playerPace: playerPace() }
      : {
        deficit: rivalTotal - playerTotal, isFinalRound: round === TOTAL_ROUNDS,
        attemptsLeft: DUNKS_PER_ROUND - rivalDunkNum + (TOTAL_ROUNDS - round) * DUNKS_PER_ROUND, playerPace: playerPace(),
      };
  }
  /** Where the rival's SLAM lands this flight: off the beat by what his execution leaks, in the window as it is NOW. */
  function rivalSlamAt(P: RivalAttempt): number | null {
    if (P.blew) return null;
    const half = (slamWindowBase() * (1 - styleTaps * 0.25) * flight.slamWindowScale) / 2;
    return EASTBAY_TIMING.extend + rivalSlamOffset(P.acc, P.early, half);
  }
  /** The rival's pad, every frame of his attempt: stick + RUN to the line, RUN let go in the air, the trick(s), SLAM. */
  function rivalDrive(ctx: ModeContext): void {
    if (turn !== 'rival' || !rivalPlan) return;
    const P = rivalPlan, F = rivalFed;
    if (F.slamUpAt > 0 && performance.now() >= F.slamUpAt) { F.slamUpAt = -1; aiFeed(ctx, { t: 'button', btn: 'A', pressed: false }); }
    if (phase === 'approach' && !F.run) {
      F.run = true;
      aiFeed(ctx, { t: 'stick', side: 'L', x: 0, y: -1 }); aiFeed(ctx, { t: 'trigger', side: 'R', value: 1 });
      return;
    }
    if (phase !== 'cinematic') return;
    if (!F.released) { F.released = true; aiFeed(ctx, { t: 'trigger', side: 'R', value: 0 }); aiFeed(ctx, { t: 'stick', side: 'L', x: 0, y: 0 }); }
    // the first trick is thrown straight off the floor (it waits for its cue); each next one once the last has fired
    const next = P.tricks[F.trickIdx];
    const prevFired = F.trickIdx === 0 || (airTrick?.trick.id === P.tricks[F.trickIdx - 1].id && clipTime >= airTrick.t0 + 0.12);
    // dunk-next phase 1: off the beat he presses the moment he can (0.06 off the floor, 0.12 after the last fired: the old pad); on a clean
    // attempt he waits for the trick's next beat (RivalPlay.rivalPressAt)
    const after = F.trickIdx === 0 ? 0.06 : (airTrick ? airTrick.t0 + 0.12 : Infinity);
    if (next && prevFired && clipTime >= rivalPressAt(next, after, P.onBeat) && !qteWindowOpen) {
      F.trickIdx++;
      aiFeed(ctx, { t: 'dpad', dir: next.dir, pressed: true });
      aiFeed(ctx, { t: 'button', btn: next.btn, pressed: true }); aiFeed(ctx, { t: 'button', btn: next.btn, pressed: false });
      aiFeed(ctx, { t: 'dpad', dir: next.dir, pressed: false });
    }
    const slamAt = rivalSlamAt(P);
    if (slamAt != null && !F.slammed && clipTime >= slamAt) {
      F.slammed = true; F.slamUpAt = performance.now() + 90;
      aiFeed(ctx, { t: 'button', btn: 'A', pressed: true });
    }
  }
  async function rivalRound(ctx: ModeContext): Promise<void> {
    // FIRST-DUNK-BUDGET: his body comes with the contest set (dunk 1 started it). On a slow line his turn waits for it, the judging
    // beat holding (the watchdog and every advance stand down while it does).
    if (!rival) {
      startContestSet(ctx);   // the guard, not the path: dunk 1 has always started it by now
      awaitingRival = true;
      console.info('[DUNK-BUDGET] his turn is up — waiting on his body');
      // RUNUP-STALL-1: a set still queued (not a quiet beat yet) has no arrival to wait on: wait for the beat, then start it
      // (rivalRound runs in judging and sets rivalTurn only once he is here, so it cannot wait for the allow-list: his turn IS the
      // between-dunks beat. It waits out a running replay, then starts the set itself.)
      if (!rivalArrival && !ctx.scene.isDisposed && !ended) {
        await whenQuietBeat(() => !replaying, () => ctx.scene.isDisposed);
        // RUNUP-STALL-2 (b): his turn opens on its own beat BEFORE his body is asked for, so the set never starts in judging.
        // awaitingRival holds the watchdog (and with it advanceAfterRivalTurn) and every judging advance while he loads.
        if (!ctx.scene.isDisposed && !ended) setPhase('rivalTurn');
        contestHisTurn = true; try { startContestSet(ctx); } finally { contestHisTurn = false; }
      }
      try { await rivalArrival; } finally { awaitingRival = false; }
      if (!rival || ended || ctx.scene.isDisposed) return;
    }
    // THE PLAYER WATCHES FROM THE SIDE (2026-09-15): the bench opposite the rival's, facing the ring, in the idle
    player.root.position.set(-3.2, 0, CFG.rimZ + 3);
    player.root.rotation.y = Math.atan2(rim.x - -3.2, rim.z - (CFG.rimZ + 3));
    player.root.rotation.z = 0; player.root.rotationQuaternion = null;
    playClip(SPORT_CLIP.idle, { loop: true });
    turn = 'rival'; rivalDunkNum = 0; playerProp = prop; prop = 'none';
    swapBodies(ctx);   // from here `player` is the rival: the dunker, whoever he is
    runHeld = 0; runPressWas = false; stickX = 0; stickY = 0; heldDpad = null; aHeld = false;
    flash(ctx, `${foe.name} IS UP · B SKIPS TO HIS CARD`, 1400);
    mic?.say({ moment: 'dunk.rival.up', tags: [`rival:${foe.id}`], priority: 2 });
    ctx.setHud({ rivalSkip: true });   // dunk-next phase 4: the host's SKIP chip (a tap is a B)
    resetForNextAttempt(ctx);
  }
  /** The rival's dunks are done: back to his bench, the runway back to the player. */
  function endRivalTurn(ctx: ModeContext): void {
    player.root.position.set(3.2, 0, CFG.rimZ + 3); player.root.rotation.y = 0; player.root.rotation.z = 0; player.root.rotationQuaternion = null;
    playClip(SPORT_CLIP.idle, { loop: true });
    rivalPlan = null; rivalScored = false;
    ctx.setHud({ rivalSkip: false });
    swapBodies(ctx);
    turn = 'player'; prop = playerProp;
    runHeld = 0; runPressWas = false; stickX = 0; stickY = 0; heldDpad = null; aHeld = false;
    setPhase('rivalTurn');
    void advanceAfterRivalTurn(ctx);
  }

  // ── dunk-next phase 4: SKIP HIS DUNK, STRAIGHT TO HIS CARD ───────────────────────────────────────────────────────────────
  // Owner, 2026-10-06: "skip a rival's dunk straight to his card (pad/keyboard/tap), keeping a short highlight so the night still has drama;
  // the rival's result is unchanged". B on his turn (the K key, the host's SKIP chip). Not judged yet → the plan he is ON is judged by
  // core/DunkRivalSim (the same roll, flight, slam curve, beats, originality, card, panel and stakes — not re-rolled, so a skip can neither
  // save nor sink him), he is parked at the top of the runway, and his card comes up as a HIGHLIGHT: the banner names the dunk, the crowd
  // answers it, and the five cards flip at the hurried rate. Already judged (the cut, the reveal) → the cut ends and the reveal hurries.
  function rivalJudgeCtx(): RivalJudgeContext {
    return {
      styleId: style, styleTier: STYLE_TIER[style], hype, crowd01: momentum.score01, slamHalf: slamWindowBase() / 2,
      runUp: rivalRunUp, memory: nightMemory, dunker: foe.id, usedCombos,
    };
  }
  function skipRivalDunk(ctx: ModeContext): void {
    if (turn !== 'rival' || ended || phase === 'rivalTurn' || phase === 'contestOver' || finishing) return;
    if (rivalScored) {
      if (cutting) replay.stop();
      revealHold = true;
      console.info('[DUNK-SKIP] his card is in — the cut ends, the reveal hurries');
      return;
    }
    // in a retried miss's beat ('judging', not scored) that attempt is spent and the next one is not rolled yet; otherwise he is ON a plan
    const onPlan = phase === 'judging' ? null : rivalPlan;
    const sit = rivalSituation();
    const res = simRivalDunk(onPlan, stakes, () => rollRivalAttempt(sit, foe), rivalJudgeCtx());
    console.info(`[DUNK-SKIP] ${foe.name}: ${res.made ? 'made' : 'missed'} ${res.name || 'a plain one'} on attempt ${res.attempts} → ${res.total} (exec ${res.execution01.toFixed(2)}${res.flowLabel ? ` · ${res.flowLabel}` : ''})`);
    modeGen++;   // the live attempt's own deferred beats (a retry, a landing celebration, a trail) are void from here
    meter3d?.end(null);
    holdRivalPlan = true; try { resetForNextAttempt(ctx); } finally { holdRivalPlan = false; }
    rivalPlan = null;
    commitRivalHighlight(ctx, res);
  }
  /** His skipped dunk lands: the night's books exactly as finishAttempt keeps them for him, then the highlight. */
  function commitRivalHighlight(ctx: ModeContext, r: RivalDunkResult): void {
    rivalScored = true;
    stakes = r.stakes;
    if (dunkOff > 0) { dunkOffRival = r.total; dunkOffCards.rival = { total: r.total, execution: r.execution, difficulty: r.difficulty, style: r.style }; }
    else rivalTotal += r.total;
    noteBest('rival', r.total);
    if (dunkOff === 0) bookField(ctx, foe.id, r.total);   // dunk-next phase 5: the standings
    lastScores = r.scores; lastDifficulty = r.difficulty; lastExecution = r.execution; lastStyleScore = r.style;
    qteAccuracy = r.execution01; slamTiming = null;
    const freshPct = r.fresh ? Math.round(r.fresh.freshness01 * 100) : 0;
    lastJudgeWhy = `HIGHLIGHT │ AIR ${r.tricks.map((t) => t.id.toUpperCase()).join(' · ') || 'straight up'}${r.flowLabel ? ` · ${r.flowLabel}` : ''} │ PRECISION ${Math.round(r.execution01 * 100)}% │ FRESH ${freshPct}%${r.seenIt ? ' · SEEN IT' : ''}`;
    verdictCamSet = false; rimCamCut = false; ctx.camDirector.suspended = false;   // the verdict portrait finds him where he stands
    crowd.onScore(r.total);
    revealed = [];
    if (r.made) {
      const parts = [r.perfect ? 'PERFECT FLIGHT' : '', r.fresh && !r.seenIt ? originalityLine(r.fresh, copierName(r.fresh, foe.id)) : '', r.seenIt ? 'THE JUDGES HAVE SEEN THAT ONE…' : ''].filter(Boolean);
      flash(ctx, `HIGHLIGHT · ${foe.name}: ${r.name ? (r.signature ? r.name : `${r.name} DUNK!`) : 'DUNK!'}${r.attempts > 1 ? ` (TRY ${r.attempts})` : ''}${parts.length ? ` · ${parts.join(' · ')}` : ''}`);
      SoundKit.play('crowdCheer', { volume: r.perfect ? 0.8 : 0.5 });
      if (r.perfect) mic?.crowd('crowd.erupt', 2);
      SoundKit.play('score', { pitch: 1 });
      reveal.start(r.scores); revealHold = true;   // the five cards at the hurried rate — his card, quickly
      ctx.setHud({ rivalScore: rivalTotal, judgeReveal: [], hint: '', attempt: '' });
      setPhase('judging');
      revealTail = REVEAL_TAIL_SEC;
    } else {
      flash(ctx, `HIGHLIGHT · ${foe.name}: MISSED ALL ${r.attempts} — JUDGES ${r.total}`);
      SoundKit.play('crowdGroan', { volume: 0.35 });
      ctx.setHud({ rivalScore: rivalTotal, judgeReveal: [], hint: '', attempt: '' });
      setPhase('judging');
      later(() => { clearBanner(ctx); void advanceAfterJudging(ctx); }, MISS_BEAT_MS);
    }
    if (dunkOff > 0) ctx.setHud({ dunkOff: dunkOffChip() });
  }

  // ── dunk-next phase 5: THE FOUR-DUNKER FIELD (core/DunkField) ─────────────────────────────────────────────────────────────
  // Owner, 2026-10-06: "a contest night with four dunkers (you + three of the five rival bodies), a first round, a cut to two, a final".
  // FIRST ROUND: you, the rival on the floor (live, skippable), then the other two as broadcast HIGHLIGHTS (core/DunkRivalSim, the same
  // panel). THE CUT: the top two. THE FINAL: the finalists on their night totals — the number on the board is the number on your card —
  // and a level final goes to the (endless) dunk-off. Cut → the final is shown as highlights and the night card says who won it.
  // playerTotal / rivalTotal stay the books (rivalTotal is whoever you are dunking against); the field mirrors them for the standings.
  // The staked card is still the player's own judged dunks; the integrity cap (2 rounds × 2 dunks) is untouched.
  // OWNER DECISION (2026-10-06): a STAKED or LADDER night (?arena= / ?mp= / ?c= / ?signature= — core/DunkField.nightFormat) plays the
  // CLASSIC night — one rival, four dunks for the player, no cut — so every staked card is equal. The field is for casual nights only.
  // Read per night, not at import: the mode is one object across runs, and the next run's URL is not the last one's.
  let nightFmt: NightFormat = 'field';
  /** TUNED (dunk-next phase 5): how long each highlight dunker's two cards hold the banner, and the cut's own beat. */
  const HIGHLIGHT_MS = 1900, CUT_BEAT_MS = 2400;
  let field: FieldDunker[] = [];
  let fieldStage: 'round1' | 'cut' | 'final' | 'done' = 'round1', fieldChamp = '', fieldNote = '', cutSeq = 0;
  /** each field dunker's own exact-repeat memory (the live rival's is `rivalCombos` while he is on the floor) */
  const fieldCombos = new Map<string, Set<string>>();
  function startField(ctx: ModeContext): void {
    nightFmt = nightFormat(typeof location !== 'undefined' ? location.search : '');
    field = nightFmt === 'field' ? newField(foe) : [];
    dropFinalistBodies(ctx);   // RUNUP-STALL-2b: a new field has its own finalists (the preload sets them up again, knob on)
    console.info(`[DUNK-FIELD] night format: ${nightFmt}${nightFmt === 'classic' ? ' (a staked / ladder run — one rival, four dunks)' : ''}`);
    fieldStage = 'round1'; fieldChamp = ''; fieldNote = ''; cutSeq++; fieldCombos.clear();
    ctx.setHud({ field: field.length ? encodeField(field, 'round1') : '', nightField: '' });
  }
  function bookField(ctx: ModeContext, id: string, total: number): void {
    if (!field.length) return;
    field = bookCard(field, id, total);
    ctx.setHud({ field: encodeField(field, fieldStage === 'done' ? 'done' : fieldStage === 'round1' ? 'round1' : 'final', fieldChamp) });
  }
  function dunkerName(id: string): string {
    return id === PLAYER_ID ? 'YOU' : field.find((d) => d.id === id)?.name ?? (id === foe.id ? foe.name : rivalById(id).name);
  }
  /** Whose idea a copied dunk was — the first copied showpiece's owner (with four dunkers it is not always the man beside you). */
  function copierName(fresh: OriginalityRead, dunker: Dunker): string {
    const key = fresh.copied.find((e) => SHOWPIECE.has(e.kind))?.key;
    const by = key ? nightMemory.firstBy(key) : null;
    return by ? dunkerName(by) : dunker === 'player' ? foe.name : 'YOU';
  }
  const ordinal = (n: number): string => `${n}${n === 1 ? 'ST' : n === 2 ? 'ND' : n === 3 ? 'RD' : 'TH'}`;
  /** A field dunker's judged dunk, off the screen: the phase-4 sim under his own temperament, his own id and his own repeat memory. */
  function fieldDunk(id: string, sit: RivalSituation): RivalDunkResult {
    const temper = rivalById(id);
    let combos = fieldCombos.get(id);
    if (!combos) { combos = new Set(); fieldCombos.set(id, combos); }
    return simRivalDunk(null, freshStakes(), () => rollRivalAttempt(sit, temper), { ...rivalJudgeCtx(), dunker: id, usedCombos: combos });
  }
  /** After the first round's live dunks: the two highlight dunkers' first rounds, as a reel, then THE CUT. Any A / B goes to the cut. */
  function runFieldHighlights(ctx: ModeContext): void {
    setPhase('fieldCut');
    ctx.setHud({ rivalSkip: false, hint: 'HIGHLIGHTS — A / B GOES TO THE CUT', need: 0 });
    const seq = ++cutSeq;
    const reel: { line: string; standings: string }[] = [];
    for (const h of field.filter((d) => d.kind === 'highlight')) {
      const bits: string[] = [];
      for (let k = 0; k < DUNKS_PER_ROUND; k++) {
        const r = fieldDunk(h.id, highlightSituation(field, h.id, DUNKS_PER_ROUND - k, playerPace()));
        field = bookCard(field, h.id, r.total);
        bits.push(r.made ? `${r.name || 'DUNK'}${r.perfect ? ' (PERFECT FLIGHT)' : ''} ${r.total}` : `MISSED ${r.total}`);
        console.info(`[DUNK-FIELD] ${h.name} dunk ${k + 1}: ${r.made ? 'made' : 'missed'} ${r.name || 'a plain one'} → ${r.total}`);
      }
      reel.push({ line: `HIGHLIGHTS · ${h.name}: ${bits.join(' · ')} — ${fieldTotal(field.find((d) => d.id === h.id)!)}`, standings: encodeField(field, 'round1') });
    }
    let at = 0;
    for (const r of reel) {
      later(() => {
        if (seq !== cutSeq || phase !== 'fieldCut') return;
        flash(ctx, r.line, HIGHLIGHT_MS); ctx.setHud({ field: r.standings });
        SoundKit.play('crowdCheer', { volume: 0.3 });
      }, at);
      at += HIGHLIGHT_MS;
    }
    later(() => { if (seq === cutSeq) finishCut(ctx); }, at);
  }
  /** THE CUT: the top two go to the final. You through → the final against the other finalist (his body walks out if he was a
   *  highlight). You out → the final is played as highlights and the night ends on its result. */
  function finishCut(ctx: ModeContext): void {
    if (phase !== 'fieldCut' || ended) return;
    cutSeq++;   // the reel's pending beats are void
    fieldStage = 'cut';
    const { through } = cutField(field);
    const place = placeOf(field, PLAYER_ID);
    const tb = cutTiebreak(field);
    ctx.setHud({ field: encodeField(field, 'cut'), hint: '' });
    console.info(`[DUNK-FIELD] the cut: ${field.map((d) => `${d.name} ${fieldTotal(d)}`).join(' · ')} → ${through.map((d) => d.name).join(' + ')}${tb ? ` (${tb})` : ''}`);
    if (!through.some((d) => d.id === PLAYER_ID)) {
      const [a, b] = [through[0].id, through[1].id] as [string, string];
      const fin = simFinal(field, [a, b], (id, sit) => fieldDunk(id, sit).total);
      field = fin.field; fieldStage = 'done'; fieldChamp = fin.winner;
      const champ = field.find((d) => d.id === fin.winner)!, other = field.find((d) => d.id === (fin.winner === a ? b : a))!;
      fieldNote = `CUT AFTER THE FIRST ROUND — ${ordinal(place)} OF ${FIELD_SIZE}${place === FINALISTS + 1 && tb ? ` (${tb})` : ''} · ${champ.name} WON THE FINAL ${fieldTotal(champ)}–${fieldTotal(other)}${fin.offs ? ` AFTER ${fin.offs} DUNK-OFF${fin.offs > 1 ? 'S' : ''}` : ''}`;
      console.info(`[DUNK-FIELD] ${fieldNote}`);
      endNight(ctx, false);
      later(() => { if (phase === 'contestOver') flash(ctx, `THE CUT — YOU FINISH ${ordinal(place)} · ${through.map((d) => d.name).join(' & ')} GO TO THE FINAL`, 1300); }, 50);
      return;
    }
    const opp = through.find((d) => d.id !== PLAYER_ID)!;
    if (opp.id !== foe.id) {
      // the other finalist walks out: his body, his name, his repeat memory, his night total
      fieldCombos.set(foe.id, new Set(rivalCombos));
      rivalCombos.clear(); for (const c of fieldCombos.get(opp.id) ?? []) rivalCombos.add(c);
      field = field.map((d) => (d.kind === 'live' ? { ...d, kind: 'highlight' } : d.id === opp.id ? { ...d, kind: 'live' } : d));
      foe = rivalById(opp.id);
      void swapRivalBody(ctx, foe);
      ctx.setHud({ rivalName: foe.name });
    }
    rivalTotal = fieldTotal(opp);
    fieldStage = 'final';
    round++;
    ctx.setHud({ round: 'FINAL', score: playerTotal, rivalScore: rivalTotal, field: encodeField(field, 'final') });
    SoundKit.play('whistle'); SoundKit.play('crowdCheer', { volume: 0.6 });
    flash(ctx, `THE CUT — YOU ARE THROUGH${tb && place === FINALISTS ? ` (${tb})` : ''} · THE FINAL: YOU v ${foe.name}`, CUT_BEAT_MS);
    mic?.then({ moment: 'dunk.round', priority: 2 });
    resetForNextAttempt(ctx);
  }

  /** Round hand-off / contest end. Soft-OPEN #3: reached by rivalRound's own end AND by the rivalTurn watchdog (8 s) — the
   *  phase gate makes it run once, so round++ never double-fires and ctx.end (the guest claim modal, the resultSink) fires
   *  once per contest. The rival is left in the idle loop with any pending chain dead, whichever path got here. */
  async function advanceAfterRivalTurn(ctx: ModeContext): Promise<void> {
    if (phase !== 'rivalTurn' || ended) return;
    ctx.heroRef.current = player.root;          // the player is the hero again (on the watchdog path too)
    // …and the CAMERA comes back with him, as a cut. The rival's under-basket shot is a FIXED camera; the next-round path
    // re-snaps in resetForNextAttempt, but the contest-over path did not, so the night card opened on the rival's rim shot
    // aimed at a player standing behind its right shoulder — FrameGuard's intermittent "hero off-screen (off RIGHT)" on the
    // production gauntlet (rc4, rc5: identical camera 2.08, 1.49, -4.77 each time).
    rivalCamCut = false;
    ctx.camDirector.mode = 'follow';
    ctx.camDirector.snapTo(player.root.position, rim);
    rivalClip(SPORT_CLIP.idle, { loop: true });
    if (round < TOTAL_ROUNDS) {
      if (field.length && fieldStage === 'round1') { runFieldHighlights(ctx); return; }   // dunk-next phase 5: the rest of the field, then the cut
      round++;
      ctx.setHud({ round: `${round}/${TOTAL_ROUNDS}` }); flash(ctx, `ROUND ${round}`, 1400);
      mic?.then({ moment: 'dunk.round', priority: 2 });
      resetForNextAttempt(ctx);
      return;
    }
    // dunk-next phase 3: A TIED CARD IS SETTLED BY DUNKS (core/ContinuousNight). The final ties → a dunk-off; a dunk-off still tied → another,
    // until somebody wins it (endless dunk-offs, owner 2026-10-06). The night's totals and its staked card never see a dunk-off.
    let won: boolean;
    if (dunkOff > 0) {
      // ENDLESS DUNK-OFFS (owner decision 2026-10-06): level goes again — the declared tiebreak from the third, the hard cap at DUNK_OFF_CAP
      const d = dunkOffDecide(dunkOffCards.player ?? dunkOffPlayer, dunkOffCards.rival ?? dunkOffRival, dunkOff, nightBest);
      const v = d.verdict;
      console.info(`[DUNK-OFF] ${dunkOff}: you ${dunkOffPlayer} · ${foe.name} ${dunkOffRival} → ${v}${d.by && d.by !== 'total' ? ` (on ${d.by})` : ''}`);
      if (v === 'again') { startDunkOff(ctx, dunkOff + 1); return; }
      won = v === 'won';   // (the night card says the dunk-off's two cards: nightDunkOff)
      dunkOffBy = dunkOffByLine(d.by);   // how a level one was taken — on the night card, beside the two cards
    } else if (cardVerdict({ playerTotal, rivalTotal }) === 'tied') { startDunkOff(ctx, 1); return; }
    else won = cardWon({ playerTotal, rivalTotal });
    endNight(ctx, won);
  }

  /** The night is over: the result, the mic, the card out (ctx.card / ctx.end) and the night card. One place, reached by the final's
   *  verdict and (dunk-next phase 5) by the cut. */
  function endNight(ctx: ModeContext, won: boolean): void {
    if (field.length) {   // dunk-next phase 5: the field's last word for the night card
      const champ = won ? PLAYER_ID : fieldStage === 'done' ? fieldChamp : foe.id;
      fieldStage = 'done'; fieldChamp = champ;
      ctx.setHud({ field: encodeField(field, 'done', champ), nightField: fieldNote || (won ? `CHAMPION — YOU WON THE FINAL OVER ${foe.name}` : `RUNNER-UP — ${foe.name} WON THE FINAL`) });
    }
    // OWNER DECISION (2026-10-06): what the card should hold — four on a classic (staked) night and a finalist's, two for a dunker cut.
    // Said, never enforced here: the card holds what was dunked, and the integrity check reads the card.
    { const want = cardDunks(nightFmt, round >= TOTAL_ROUNDS, TOTAL_ROUNDS, DUNKS_PER_ROUND);
      const line = `[DUNK-NIGHT] ${nightFmt} night · the card holds ${card.attempts.length} of ${want} dunks`;
      if (card.attempts.length === want) console.info(line); else console.warn(`${line} — check the night's flow`); }
    // dunk-next phase 6: a won night moves the device's ladder; the card names what it opened, or what is next
    let unlockLine = '';
    if (won) { const r = recordNightWon(unlocks); unlocks = r.state; keepUnlocks(); unlockLine = openedLine(r.opened); }
    ctx.setHud({ nightUnlock: unlockLine || nextUnlockLine(unlocks) });
    setPhase('contestOver');
    SoundKit.play('whistle');
    if (won) { SoundKit.play('crowdCheer'); EffectsKit.burst(ctx.scene, player.root.position.add(new Vector3(0, 2, 0)), 'confetti'); }
    // THE MIC: the result, the sidekick, the building; then the rival has a word and the MC sends everyone home
    mic?.hush();
    mic?.say({ moment: won ? 'dunk.win' : 'dunk.lose', priority: 3, side: 0.5, crowd: { moment: won ? 'crowd.erupt' : 'crowd.groan', n: won ? 3 : 1 } });
    mic?.then({ who: foe.id, moment: won ? 'player.dunk.respect' : 'player.dunk.brag' });
    mic?.then({ moment: won ? 'outro.win' : 'outro.loss', priority: 1 });
    // the card rides out with the result, which is what the arena submit forwards
    const stats = { rivalTotal, rounds: TOTAL_ROUNDS, makes, misses, bestChain, night, dunkOffs: dunkOff };   // dunk-next: how many dunk-offs it took (0 = none)
    // the card goes out on `detail`, not `stats` — stats is numbers-only because the reward layer reads it
    const detail = { card: forWire(card) };
    // TRY-ONBOARD G1 (BUG-001). The card is finite by design — 2 rounds x 2 dunks
    // against the rival — and that part is right: it is the contest. What was wrong
    // is what the card DID. `ctx.end` parks the harness in 'ended', which stops
    // update() and drops every input on the floor, and the only answer a host has to
    // that is to throw the whole mode away and boot a new one. So a guest's night
    // died on a modal, and the way back was a cold reload of the venue, the rig, the
    // clips and the 3-2-1 — for a game whose entire pitch is "go again".
    // On a continuous night the card REPORTS (the host still gets the same
    // SessionResult, so the run is banked and the claim can be offered) and the mode
    // keeps the stage: any button starts night N+1 as a soft reset in place.
    if (ctx.continuous) {
      ctx.card(won ? 'CONTEST_WON' : 'CONTEST_LOST', playerTotal, stats, detail);
      showNightCard(ctx, won);
      return;
    }
    ended = true;
    ctx.end(won ? 'CONTEST_WON' : 'CONTEST_LOST', playerTotal, stats, detail);
  }

  /** The night's scoreboard, held on a live shot until the player says GO AGAIN. */
  function showNightCard(ctx: ModeContext, won: boolean): void {
    clearBanner(ctx);
    ctx.setHud({
      nightCard: won ? 'WON' : 'OVER', nightNum: night,
      nightDunkOff: dunkOff > 0 ? `DUNK-OFF${dunkOff > 1 ? ` ×${dunkOff}` : ''}: YOU ${dunkOffPlayer} · ${foe.name} ${dunkOffRival}${dunkOffBy ? ` · ${dunkOffBy}` : ''}` : '',   // dunk-next phase 3 (+ how a level one was taken)
      rivalName: foe.name,
      nightMakes: makes, nightMisses: misses, nightBest: bestChain,
      // the Passion Pipeline credential -- engagement, stated as engagement, never a rating and never a gate
      walkOut: walkCue ? musicCredential(walkOut, StudioLibrary.list().length).label : '',
      judgeReveal: null, hint: '', charge: 0, slamPulse: false, need: 0,
    });
    // P9 (2026-09-16): THE NIGHT SAYS WHAT IT WAS. The contest used to end on a number and a WON / OVER, and a player
    // who lost by four had no way to know whether it went on the beat, on ambition, or on the two they threw at the
    // iron early — which is the one thing that decides whether the next night goes better. The panel already publishes
    // the three numbers per attempt; the card carries them now, and the report names ONE thing to change.
    const report = nightReport(card, { shortMisses: nightShort });   // CONTROLLER-TRY-FIX: the short misses, for the advice
    console.info(`[DUNK-NIGHT] ${report.headline} · ${report.lines.join(' · ')} · ${report.advice}`);
    // CONTROLLER-TRY-FIX (C6): the report goes INTO the night card (hud.nightReport, one caption under the headline), not onto the
    // banner channel — the banner ran across the CUT AT THE LINE card (06_…png). The host draws no banner while the card is up.
    later(() => { if (phase === 'contestOver') ctx.setHud({ nightReport: `${report.headline} — ${report.advice}` }); }, 1400);
  }

  /** GO AGAIN — the whole contest resets INSIDE the mode. Nothing is disposed and
   *  nothing is re-loaded: the venue, the rig, the clips, the ball and the camera are
   *  the ones already on screen, so the next night starts on the very next frame. */
  function goAgain(ctx: ModeContext): void {
    if (phase !== 'contestOver') return;
    // the ledger owns what survives a night (lib/babylon/core/ContinuousNight.ts):
    // the night number, and nothing else a contest scored
    const led: NightState = nextNight({ night, round, dunkInRound, playerTotal, rivalTotal, makes, misses, bestChain });
    ({ night, round, dunkInRound, playerTotal, rivalTotal, makes, misses, bestChain } = led);
    nightMemory.reset(); refreshTips();   // dunk-next phase 2: night N+1 is a new building — every idea is fresh again
    dunkOff = 0; dunkOffPlayer = 0; dunkOffRival = 0; dunkOffCards = { player: null, rival: null }; nightBest = { player: 0, rival: 0 }; dunkOffBy = '';   // dunk-next phase 3 (+ endless dunk-offs)
    // HOTFIX (2026-09-24): the card is the night too. The ledger put playerTotal back to 0 but the card kept last
    // night's attempts (addAttempt holds the last twelve), so night 2's report read "YOUR NIGHT: <both nights>" with
    // night 1's dunks on it, and the card no longer added up to the score ctx.card sends out beside it. A card that
    // disagrees with its own score is exactly what an integrity check refuses. load() already opened a fresh one.
    card = emptyCard();
    nightShort = 0;   // CONTROLLER-TRY-FIX: the short misses are the night's too
    hype = 0; chain = 0;
    ended = false; finishing = false; cancelLiveCeleb(); celebFace = null;
    usedCombos.clear(); momentum.reset(); flight.reset();
    lastScores = []; revealed = [];
    // the run's own held state — a button or a stick still down when the card came up
    stickX = 0; stickY = 0; lookX = 0; lookY = 0; heldDpad = null; dpadPick = null; aHeld = false;
    // ASSET-POLISH (2026-10-05): a new night is a new rival, and they walk out as themselves. GO AGAIN used to advance
    // the night and keep the same rival, so a whole session was one opponent.
    foe = takeNextRival();
    void swapRivalBody(ctx, foe);
    startField(ctx);   // dunk-next phase 5: a new night, a new field (the live rival and the next two in the roster)
    // the rival goes back to the bench spot he spawned on, in the idle loop
    if (rival) { rival.root.position.set(3.2, 0, CFG.rimZ + 3); rival.root.rotation.y = 0; }
    rivalClipToken++; rivalClip(SPORT_CLIP.idle, { loop: true });
    ctx.heroRef.current = player.root;
    ctx.camDirector.suspended = false;
    ctx.setHud({
      nightCard: null, nightReport: '', nightNum: night, nightMakes: null, nightMisses: null, nightBest: null, nightDunkOff: '', dunkOff: '', rivalSkip: false, nightUnlock: '',
      round: `1/${TOTAL_ROUNDS}`, score: 0, rivalScore: 0, hype: 0, chain: 0,
    });
    crowd.onScore(0);
    SoundKit.play('uiTick', { pitch: 1.4 });
    mic?.hush(); mic?.say({ moment: 'dunk.night', priority: 2 });   // THE MIC: another night, and who walked in
    mic?.then({ moment: 'dunk.rival.intro', tags: [`rival:${foe.id}`], priority: 2 });
    resetForNextAttempt(ctx);           // -> phase 'approach', the runway HUD, a fresh prop
    flash(ctx, `NIGHT ${night}`, 1400);
    // who walked in tonight — phrased by the module so no surface writes its own version of a name
    later(() => flash(ctx, rivalIntro(foe), 1600), 1500);
  }

  return def;
})();

// HUD CONTRACT — same as M52 (round, dunkNum, score, rivalScore, style, prop,
// hype, charge, slamPulse, hint, banner, judgeReveal, chain) plus NEW:
//   need: number — 0 normally; on final-round attempts, the judge total this
//     dunk should hit to hold off the rival's pace (bezel: "NEED N" chip)
//   rivalSkip: boolean — dunk-next phase 4: true on the rival's turn — the host shows a SKIP chip whose tap is a B (skipRivalDunk)
//   beats: string — dunk-next phase 1: the flight's beat strip (RISE · HANG · PRE · SLAM, the tricks under the beats they went off on,
//     how the slam landed, PERFECT FLIGHT), encoded by core/DunkBeats.encodeBeatStrip; '' clears it
