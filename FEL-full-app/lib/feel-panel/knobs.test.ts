// feel-panel lane (owner 2026-10-20): the catalogue's defaults ARE the shipped constants, every bound is safe, and every knob is read.
import { STEADY_PASS_ON } from '../babylon/anim/steadyPass';
import { HANG_TURN } from '../babylon/anim/rimReach';
import { DUNK_BOUNCE_LOW, SLAM_BOUNCE_LOW, MADE_BALL_CLEAR } from '../babylon/hoops/madeBallWay';
import { DUNK_NO_TURN } from '../babylon/hoops/dunkTurn';
import { STAND_DUNK_HOLDS } from '../babylon/hoops/standDunk';
import { MATE_DUNK, SLAM_OVER, SLAM_REACH } from '../babylon/hoops/slamOver';
import { NO_CALL_AFTER_BASKET, WHISTLE_STOPS_PLAY } from '../babylon/hoops/whistle';
import { KIT_SURFACE_V1 } from '@/lib/babylon/visual/kitSurfaces';
import { VENUE_STRUCTURES_V1 } from '@/lib/babylon/visual/venueStructures';
import { ARENA_MOVE_WEIGHT_V1 } from '@/lib/babylon/arena/arenaMove';
import { FIGHT_WEIGHT_V1 } from '@/lib/babylon/core/fightFootwork';
import { BOARD_STYLE_V1 } from '@/lib/babylon/core/boardStyle';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FEEL_KNOBS, FEEL_KNOB_BY_ID, clampKnob, stepDecimals } from './knobs';
import { PHONE_FEET_POOL, DISC_OVER_COURT } from '@/lib/babylon/visual/contactShadow';   // depth-light (depth pass phase 1)
import { SKIN_SCATTER, EYE_LIFE, HAIR_FLOW, HERO_BROWS, RIVAL_FIT } from '@/lib/babylon/core/artPlayers';   // art-p1 (2026-12-04)
import { FACE_RIG } from '@/lib/babylon/core/artPlayers';   // players-cc0 (2026-12-07)
import { FACE_LIFE } from '@/lib/babylon/core/faceLife';   // players-cc0 (2026-12-07)
import { NPC_BODY_VARIETY, NPC_ACCESSORY_VARIETY, NPC_SHOE_VARIETY } from '@/lib/babylon/core/npcVariety';   // variety-presentation (2026-12-08)
import { GAME_SWEAT, GAME_SWEAT_FULL_MIN } from '@/lib/babylon/visual/gameSweat';   // variety-presentation
import { INTRO_CLOSE_UP, CELEBRATE_CAM, PRES_DOF, BROADCAST_GRADE, BROADCAST_TONEMAP } from '@/lib/babylon/scene/presentationCams';   // variety-presentation
import { INK_HEAD_OFF } from '@/lib/babylon/visual/AnimeInk';   // art-p1 (owner 2026-12-04: off on heads in the sports)
import { CLOTH_WHOLE } from '@/lib/babylon/core/garmentFixes';
import { CLOSET_CLOTHES } from '@/lib/babylon/core/finishedClothes';   // lane/closet-clothes (2026-12-29)
import { CLOTH_TAILORED } from '@/lib/babylon/core/clothTailored';   // phone-cloth (2026-12-28)
import { PHONE_SHADOW_FIT, PHONE_SHADOW_DEPTH } from '@/lib/babylon/scene/phoneCasters';   // depth-light (depth pass phase 1)
import { BODY_FORM_LIGHT } from '@/lib/babylon/scene/bodyFill';   // depth-light (depth pass phase 2)
import { VENUE_PROBE_TIERS } from '@/lib/babylon/scene/QualityTier';   // depth-light (depth pass phase 3)
import { GLOSSY_COURT_ONES } from '@/lib/babylon/scene/GlossyFloor';   // depth-light (depth pass phase 3)
import { PHONE_SKY_SOFT } from '@/lib/babylon/scene/SkyDome';   // depth-light (depth pass phase 4)
import { DESKTOP_PCSS } from '@/lib/babylon/scene/LightRig';   // depth-light (depth pass phase 4)
import * as HSFX from '@/lib/babylon/audio/hoopsSfx';   // hoops-items
import { POSE_CLIP_FAST, POSE_CLIP_SHARE } from '@/lib/babylon/anim/poseClip';   // improve-hoops-2
import { ONLOOKER_CLIPS_ONLY } from '@/lib/babylon/visual/onlookerClips';
import { MAKE_BEAT_HOLDS_SHOT, SPIN_SHOT_CUTS_HALF } from '@/lib/babylon/hoops/oneRule';
import { RIVAL_CHASE_AROUND_BODY } from '@/lib/babylon/hoops/boardChase';
import { DRIVE_BY_HAND_ON } from '@/lib/babylon/hoops/steals';
import { NET_REMOTE_OFFENCE } from '@/lib/net/knobs';
import { SIDE_BY_SIDE_ON } from '@/lib/hoops/sideBySide';   // lane/hoops-online
import * as FIGHT_PHONE from '@/lib/babylon/combat/fightPhone';   // lane/fight-perf
import { HUMAN_SHOT_CLOCK_SEC } from '@/lib/hoops/humanAttacker';   // lane/hoops-online
import { LAST_FORM_ON } from '@/lib/hoops/lastForm';   // lane/hoops-online
import { NET_QUICK_MATCH } from '@/lib/net/quickMatch';   // lane/hoops-online
import { PHONE_SKIN_2048 } from '@/lib/babylon/core/phoneSkinMap';   // lane/phone-skin2048
import { NET_PREDICT_LOCAL, NET_PREDICT_MAX_M } from '@/lib/net/localLead';   // lane/hoops-online
import { AI_HAND_RANGE_M, AI_HAND_DWELL_SEC, AI_HAND_GAP_SEC } from '@/lib/babylon/core/AiBallHand';
import { HAND_CLEAR_M } from '@/lib/babylon/anim/Dribble';
import { DIST_GREEN_NEAR_M, DIST_GREEN_FAR_M, DIST_GREEN_MAX_NARROW } from '@/lib/babylon/core/ShotWindow';
import { SHOT_CLOCK_1V1_SEC, SHOT_CLOCK_3V3_SEC } from '@/lib/babylon/core/ShotClock';
import { DUNK_RING_QUALITY, DUNK_SHORT_BIAS, DUNK_CLANK_MIN_MPS, DUNK_CLANK_SPAN_MPS } from '@/lib/babylon/core/RimForAll';
import { COMBO_OPEN_K, COMBO_GRACE_SEC } from '@/lib/babylon/anim/comboFlow';
import { GUARD_RANGE_M } from '@/lib/babylon/core/GuardHand';
import { PROTECT_DRIBBLE_ON, REST_BOUNCE_ON, REST_TEMPO_IDLE, REST_TEMPO_PROTECT, CLIP_LOCK_GAIN, CLIP_LOCK_HZ_MAX, CLIP_LOCK_MAX_MPS, PROTECT_GUARD_ON, GUARD_BACK_M, GUARD_OUT_M, GUARD_DROP_M, GUARD_SEC, GUARD_BAR_X_M, GUARD_BAR_Y_M, GUARD_BAR_Z_M } from '@/lib/babylon/anim/RestDribble';
import { EYES_ON_DEFENDER_ON, READ_RANGE_M, READ_SPEED01, READ_GLANCE_EVERY_SEC, READ_GLANCE_SEC, PROTECT_POSTURE_ON, PROTECT_TURN_DEG, PROTECT_EYES, PROTECT_CHEST_AIM } from '@/lib/babylon/core/HoopsLook';
import { PROTECT_SINK_M, PROTECT_SINK_SEC } from '@/lib/babylon/anim/ProtectSink';
import { MOVE_EASE_ON, MOVE_EASE_SEC, MOVE_EASE_RATE_DEG, MOVE_ARM_RATE_DEG, MOVE_HAND_EASE_ON, MOVE_HAND_RATE_DEG } from '@/lib/babylon/anim/MoveEase';
import { JUMPER_HOP_ON, JUMPER_APEX_AFTER_RELEASE_SEC, JUMPER_MIN_LOAD_SEC, JUMPER_HANG_ON, JUMPER_HANG_SCALE } from '@/lib/babylon/core/JumperHop';
import { FT_SETUP_SEC, FT_ROUTINE_SEC, FT_SET_SEC, FT_RESULT_SEC, FT_DIST_NARROW_01 } from '@/lib/babylon/core/FreeThrows';
import { BANK_SET_DEG, BANK_GLANCE_MS } from '@/lib/babylon/hoops/shotLooks';
import { OVERTIME_3V3_SEC, THREE_GAME_SEC } from '@/lib/babylon/modes/threevthreeOvertime';
import { REPLAY_SKIP_ON } from '@/lib/babylon/core/replaySkip';
import { OOP_LOB_FLIGHT_SEC, OOP_LATE_CATCH_CLIP_T, REAL_JUMP_PERSONAL, RUNWAY_STRIDE_SCALE, SLAM_HITSTOP_BIG_MS, SLAM_SHAKE_BIG, LAND_LEAD_SEC, LAND_ABSORB_DEEP } from '@/lib/babylon/core/DunkFlagship';   // dunk-flagship
import { SLAM_VARIANTS_ON, SLAM_POWER_ON } from '@/lib/babylon/core/DunkSlamVariant';   // dunk-flagship Phase 7
import { FINISH_OVER_RING } from '@/lib/babylon/core/DunkOverRing';   // dunk-flagship P11
import { BALL_SIDE_SHADE_ON, SHADE_OFFSET_M, SHADE_REACT_SEC, SHADE_SHIFT_MPS, SHADE_FLIP_M, SHADE_RANGE_M, SHADE_RESEED_M } from '@/lib/babylon/core/BallSideShade';
import { OFF_BALL_LOOK_ON, MAN_GLANCE_EVERY_SEC, MAN_GLANCE_SEC } from '@/lib/babylon/core/OffBallLook';   // lane/h3-aware
import { POSSESSION_SWAP_ON, FOE_SPACE_ANGLE_K, HAS_BALL_M } from '@/lib/babylon/core/PossessionSwap';
import { DEFENSE_STANCE_ON, DEFENSE_RAISE_M, RAISE_REACH, STANCE_EASE_SEC, DEFEND_LEAN_DEG, DEFEND_SPINE1_DEG } from '@/lib/babylon/core/DefenseStance';
import {
  MATE_READ_ON, MATE_SETTLE_SEC, MATE_READ_SEC, MATE_HOLD_MAX_SEC, MATE_SHOOT_RANGE_M, MATE_DRIVE_FROM_M, MATE_FINISH_M, MATE_DRIVE_MAX_SEC, MATE_LANE_M,
} from '@/lib/babylon/modes/threevthreeMate';
import { AI_REACH_TELL_ON, AI_REACH_TELL_SEC, AI_REACH_STUN_SEC, AI_REACH_GATE, AI_STEAL_CHANCE, AI_STEAL_ON_BUMP, POKE_READ_ON, STEAL_RATE_PER_SEC, POKE_RANGE, POKE_LEAD_SEC } from '@/lib/babylon/core/ReachTell';
import { BODY_SEP_ON, ONEVONE_CAPSULE_RADIUS, BODY_HARD_GAP, SEP_PUSH_MPS, SEP_DEADBAND, SEP_POP_MAX } from '@/lib/babylon/core/BodySeparation';
import * as BLK from '@/lib/babylon/core/HoopsBlocks';
import {
  HOOPS_JOG_TAU, HOOPS_SPRINT_TAU, HOOPS_JOG_ACCEL, HOOPS_SPRINT_ACCEL, HOOPS_LOAD_SCALE, HOOPS_GEAR_DOWN_DECEL, HOOPS_STOP_DECEL_LOW, HOOPS_STOP_DECEL_HIGH,
  HOOPS_PLANT_DECEL, HOOPS_HANDLER_TURN_DEG, HOOPS_TURN_TRUE_ARC, HOOPS_KICK_SEC, HOOPS_CUT_SEC, HOOPS_JERK, HOOPS_REVERSE_DEG, HOOPS_REVERSE_DECEL,
  HOOPS_RETREAT_SPEED_K, HOOPS_GEAR_BLEND_BAND, HOOPS_STICK_SPRINT_FALLBACK,
  HANDLER_JOG_TAU, HANDLER_JOG_ACCEL, HANDLER_LOAD_SCALE, HANDLER_STOP_DECEL_LOW, HANDLER_STOP_DECEL_HIGH, HANDLER_FIRST_STEP_MPS,
  HANDLER_REVERSE_PLANT_HOLD, HANDLER_REVERSE_LAUNCH_SEC, HANDLER_TURN_TRUE_ARC, HANDLER_KICK_SEC, HANDLER_CUT_SEC,
} from '@/lib/babylon/core/HoopsStick';
import { PORTRAIT_HERO_MARGIN } from '@/lib/babylon/modes/netPortraitCam';
import { OCCLUDER_FADE_ALPHA, OCCLUDER_FADE_SEC, OCCLUDER_HOLD_SEC } from '@/lib/babylon/core/OccluderFade';   // gameplay-clean
import { FOOTBALL_CARRY_RATE_MAX, FOOTBALL_HURDLE_EXIT_FADE_SEC, FOOTBALL_HURDLE_FADE_SEC } from '@/lib/babylon/anim/footballTree';   // gameplay-clean P2 #6
import { HOOPS_STICK_FRAME_HOLD } from '@/lib/babylon/core/StickFrame';   // lane/move-feel-2
import { TOUCH_FLOAT_STICK } from '@/lib/babylon/ui/floatStick';
import { TOUCH_DPAD_TAP_ON } from '@/lib/babylon/ui/dpadTap';
import * as T2K from '@/lib/babylon/ui/touch2k';   // lane/touch-2k
import { HOOPS_RETREAT_SCREEN } from '@/lib/babylon/core/HoopsStick';   // lane/touch-2k
import { METER_WGSL_ON } from '@/lib/babylon/visual/ShotMeter3D';
import { SHADOW_BAKE_AT_START } from '@/lib/babylon/scene/ShadowCache';
import { CAM_LEAD_EASE_SEC, CAM_LEAD_FULL_MPS, HOOPS_CAM_LEAD_EASE } from '@/lib/babylon/core/CameraDirector';   // gameplay-clean P2 #10
import { PLANT_ENGAGE_SEC, PLANT_RELEASE_SEC, PLANT_REPLANT_EASE_ON, PLANT_SEATED_OFF_ON } from '@/lib/babylon/anim/FootPlanting';   // gameplay-clean P3 / P4 / P5
import { FADE_HOLD_ENDED_ON, FADE_KEEP_ALL_ON } from '@/lib/babylon/anim/CharacterAnimator';   // gameplay-clean P5
import { CARRY_PUSHED_BOUNCE_ON } from '@/lib/babylon/anim/ballCarry';   // gameplay-clean P6
import { HIP_YAW_FOLD_ON } from '@/lib/babylon/anim/PostureLayer';   // gameplay-clean P3
import { ANIM_INERTIAL_ON, ANIM_INERTIAL_MATCH_VEL_ON, ANIM_INERTIAL_MIN_HALF_LIFE_SEC, ANIM_INERTIAL_ALL_BONES_ON, ANIM_INERTIAL_MODES_ON, ANIM_INERTIAL_ENDED_HOLD_ON, ANIM_INERTIAL_FOOTBALL_ON, ANIM_INERTIAL_SURF_ON, ANIM_INERTIAL_TWIN_LINEAR_ON, ANIM_INERTIAL_HIPS_POS_ON } from '@/lib/babylon/anim/inertialize';   // switch-on; gameplay-clean-7
import { CELEBRATE_EASE_ON } from '@/lib/babylon/anim/clipDesnap';   // gameplay-clean-7
import { AI_REACT_ROOKIE_MS, AI_REACT_PRO_MS, AI_REACT_ELITE_MS } from '@/lib/babylon/hoops/reaction';   // lane/hoops-round2
import { DOUBLE_TEAM_ON, DOUBLE_PAINT_M, DOUBLE_AFTER_SEC, DOUBLE_MAX_SEC, DOUBLE_COOLDOWN_SEC, SWITCH_ON_SCREEN_ON, SWITCH_HELP_M, SWITCH_COOLDOWN_SEC } from '@/lib/babylon/hoops/teamDefense';
import { HAND_CHECK_ON, HAND_CHECK_REACH_OVER_M, HAND_CHECK_GAP_SEC, HAND_CHECK_FOUL_COUNT, HAND_CHECK_WINDOW_SEC, CONTACT_POSE_ON, CONTACT_EASE_IN_SEC, CONTACT_EASE_OUT_SEC } from '@/lib/babylon/hoops/handCheck';
import { CHEST_LEAN_DEG } from '@/lib/babylon/hoops/contactPoses';
import * as P2B from '@/lib/babylon/hoops/blocks';   // hoops-p02
import { AI_BLOCK_JUMP_CHANCE } from '@/lib/babylon/core/HoopsDefense';   // hoops-p02
import * as P2C from '@/lib/babylon/hoops/contest';   // hoops-p02
import * as P3R from '@/lib/babylon/hoops/rivalOffense';   // hoops-p03
import * as P3T from '@/lib/babylon/hoops/teamOffense3v3';   // hoops-p03
import * as P4T from '@/lib/babylon/anim/hoopsTransitions';   // hoops-p04
import * as RB from '@/lib/babylon/hoops/rulebook';   // hoops-p09
import * as P4R from '@/lib/babylon/hoops/releaseTiming';   // hoops-p04
import { PLANT_RELEASE_FADE_SEC, DEFENSE_LEGS_ON, BACKPEDAL_REVERSE_ON, CLOSEOUT_STEP_ON, LOOP_IN_STEP_ON, STEPPING_DEFENCE_ON, STEP_ROUTE_ON, SLIDE_STEPS_ONE, DEF_FEET_1V1_ON } from '@/lib/babylon/anim/basketballTree';   // hoops-p04, hoops-p05
import * as P5S from '@/lib/babylon/anim/hipSteer';   // hoops-p05
import { PASS_FROM_HAND_ON, PASS_HOME_ON } from '@/lib/babylon/hoops/ballHandoff';   // hoops-p05, phase 5; hoops-p05b
import * as P4B from '@/lib/babylon/anim/locoAccent';   // hoops-p04b
import { CONTACT_ARM_SWAP_SEC } from '@/lib/babylon/hoops/contactPoses';   // hoops-p04b
import { CARRY_ARM_SPEED_SEC, CARRY_LET_GO_TO_CLIP_ON, CARRY_START_HAND_ON } from '@/lib/babylon/anim/ballCarry';   // hoops-p04b, hoops-p05, hoops-p05b
import { STEAL_DICE_ON, STRIP_REACH_M, STRIP_SHIELD_M, STRIP_BALL_MAX_Y } from '@/lib/babylon/hoops/steals';   // hoops-p02
import { ONBALL_CUSHION_M, ONBALL_CUSHION_PER_MPS } from '@/lib/babylon/hoops/pressure';   // hoops-p02
import * as HR from '@/lib/babylon/hoops/ratings';   // hoops-builder

import { BAT_GRIP_LOST_M, BAT_GRIP_BACK_M } from '@/lib/babylon/modes/baseballBat';   // bat-grip-2
import { SAMPLE_SFX_ON } from '@/lib/babylon/audio/samples';   // hoops-sound
import * as DS from '@/lib/babylon/audio/dribbleSound';   // hoops-sound
import * as HSC from '@/lib/babylon/core/HighSidelineCam';   // hoops-cam
import * as ARENA from '@/lib/babylon/arena/arenaConfig';   // lane/physics-arena
import { ARENA_XP_ON } from '@/lib/sessions/arenaScore';   // lane/physics-arena: the XP switch is the server's
import { HUB_MIDGROUND_V1 } from '@/lib/adventure/venice/midground';   // lane/depth-world
import { ZONE_HAZE } from '@/lib/adventure/zoneHaze';   // lane/depth-world
import * as BIGPLAY from '@/lib/babylon/core/bigPlay';   // lane/cam-impact
import { HOOPS_SHADER_WARM } from '@/lib/babylon/hoops/shaderWarm';   // lane/cam-impact
import * as AIDEF from '@/lib/babylon/hoops/aiDefender';   // lane/ai-defender
import { HOOPS_RETREAT_SCREEN_PAD } from '@/lib/babylon/core/HoopsStick';   // lane/padright
import * as SANCT_ART from '@/lib/sanctuary/art/knobs';   // lane/env-sanctuary
import * as POLISH from '@/lib/babylon/anim/animPolish';   // lane/anim-polish
import * as SHOTS from '@/lib/babylon/hoops/shotSelect';   // lane/game-shots
import * as ENTRY from '@/lib/babylon/anim/entryMatch';   // lane/game-shots
import { TOUCH_FLICK_EQUAL_SLICES } from '@/lib/babylon/core/StickHandle';   // lane/flick-slices
import * as HABIT from '@/lib/babylon/hoops/defenseHabit';   // lane/game-ai-teams
import * as OFFBALL from '@/lib/babylon/hoops/offballTeamwork';   // lane/game-ai-teams
import * as MOOD from '@/lib/babylon/audio/court/courtMood';   // lane/hoops-sound
import * as PBP from '@/lib/babylon/audio/pbp/PlayByPlay';   // lane/hoops-sound
import * as LIFE from '@/lib/worldLife/level';   // lane/env-restore
import * as SANCT_P6 from '@/lib/sanctuary/knobs';   // lane/finish-p6
import * as SANCT_ANSWER from '@/lib/sanctuary/careAnswer';   // lane/finish-p6
import * as SANCT_SOUND from '@/lib/sanctuary/careSound';   // lane/finish-p6
import * as SANCT_SHOW from '@/lib/sanctuary/growthLook';   // lane/finish-p6
import * as SANCT_RACE from '@/lib/sanctuary/exhibition';   // lane/sanctuary-finish
import * as SANCT_DOOR from '@/lib/sanctuary/door';   // lane/sanctuary-finish
import * as COMBAT_HUD from '@/lib/babylon/combat/supers';   // lane/combat-hud
// lane/rewards-a: the rewards switches as shipped (lib/rewards/switches.ts)
const REWARDS_SHIPPED: Record<string, number> = {
  'rewards.trainStreak': 1, 'rewards.trainDayXp': 1, 'rewards.trainLine': 1,
  'rewards.streakUncapped': 1, 'rewards.streakPtDay': 0, 'rewards.prqSplit': 0, 'rewards.endCardProfileShards': 0, 'rewards.winLcCap': 1,
  'rewards.chapterPay': 1,
  'rewards.shareRef': 1, 'rewards.shareButton': 1, 'rewards.friendsLadder': 1,
  // lane/rewards-b (L3, L5, L6)
  'rewards.hoopsTrainDay': 1, 'rewards.goalTrain': 1, 'rewards.scanOnlyRaises': 0,
  'rewards.trainingKit': 1, 'rewards.masteryBadges': 1, 'rewards.cardFrame': 0, 'rewards.lcCloset': 1,
  'rewards.lift': 1, 'rewards.liftPublicCoach': 1, 'rewards.shipSlot': 0,
  // lane/rewards-c (L2)
  'rewards.trainDayPartner': 1, 'rewards.trainDayCharge': 1,
};

function tsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) { if (n !== 'node_modules') out.push(...tsFiles(p)); }
    else if (/\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n)) out.push(p);
  }
  return out;
}

describe('the feel knob catalogue', () => {
  it('the #375 numbers are registered with their shipped defaults', () => {
    const def = (id: string) => FEEL_KNOB_BY_ID.get(id)?.def;
    expect(def('hoops.aiHandRangeM')).toBe(AI_HAND_RANGE_M);
    expect(def('hoops.aiHandDwellSec')).toBe(AI_HAND_DWELL_SEC);
    expect(def('hoops.aiHandGapSec')).toBe(AI_HAND_GAP_SEC);
    expect(def('hoops.handClearM')).toBe(HAND_CLEAR_M);
    expect([AI_HAND_RANGE_M, AI_HAND_DWELL_SEC, AI_HAND_GAP_SEC, HAND_CLEAR_M]).toEqual([2.4, 0.35, 0.9, 0.01]);
    // hoops-shot-core
    expect(def('hoops.distGreenNearM')).toBe(DIST_GREEN_NEAR_M);
    expect(def('hoops.distGreenFarM')).toBe(DIST_GREEN_FAR_M);
    expect(def('hoops.distGreenMaxNarrow')).toBe(DIST_GREEN_MAX_NARROW);
    expect(def('hoops.shotClock1v1Sec')).toBe(SHOT_CLOCK_1V1_SEC);
    expect(def('hoops.shotClock3v3Sec')).toBe(SHOT_CLOCK_3V3_SEC);
    expect(def('hoops.dunkRingQuality')).toBe(DUNK_RING_QUALITY);
    expect(def('hoops.dunkShortBias')).toBe(DUNK_SHORT_BIAS);
    expect(def('hoops.dunkClankMinMps')).toBe(DUNK_CLANK_MIN_MPS);
    expect(def('hoops.dunkClankSpanMps')).toBe(DUNK_CLANK_SPAN_MPS);
    // hoops-moves (group "Hoops · handle")
    expect(def('hoops.comboOpenK')).toBe(COMBO_OPEN_K);
    expect(def('hoops.comboGraceSec')).toBe(COMBO_GRACE_SEC);
    expect(def('hoops.guardRangeM')).toBe(GUARD_RANGE_M);
    // tiebreak-cam (group "Tennis · camera")
    expect(def('tennis.portraitHeroMargin')).toBe(PORTRAIT_HERO_MARGIN);
    // gameplay-clean (group "Camera · occluders")
    expect(def('camera.occluderFadeAlpha')).toBe(OCCLUDER_FADE_ALPHA);
    expect(def('camera.occluderFadeSec')).toBe(OCCLUDER_FADE_SEC);
    expect(def('camera.occluderHoldSec')).toBe(OCCLUDER_HOLD_SEC);
    expect(def('football.carryStrideMax')).toBe(FOOTBALL_CARRY_RATE_MAX);
    expect(def('football.hurdleFadeSec')).toBe(FOOTBALL_HURDLE_FADE_SEC);
    expect(def('football.hurdleExitFadeSec')).toBe(FOOTBALL_HURDLE_EXIT_FADE_SEC);
    expect(def('camera.leadEaseSec')).toBe(CAM_LEAD_EASE_SEC);
    expect(def('camera.leadFullMps')).toBe(CAM_LEAD_FULL_MPS);
    expect(def('anim.plantEngageSec')).toBe(PLANT_ENGAGE_SEC);
    expect(def('anim.hipYawFold')).toBe(HIP_YAW_FOLD_ON);
    expect(def('anim.plantReleaseSec')).toBe(PLANT_RELEASE_SEC);
    expect(def('anim.plantReplantEase')).toBe(PLANT_REPLANT_EASE_ON);
    expect(def('anim.plantSeatedOff')).toBe(PLANT_SEATED_OFF_ON);
    expect(def('anim.fadeHoldEnded')).toBe(FADE_HOLD_ENDED_ON);
    expect(def('anim.fadeKeepAll')).toBe(FADE_KEEP_ALL_ON);
    expect(def('anim.carryPushedBounce')).toBe(CARRY_PUSHED_BOUNCE_ON);
    // switch-on (2026-11-10)
    expect(def('anim.inertial')).toBe(ANIM_INERTIAL_ON);
    expect(def('anim.inertialMatchVel')).toBe(ANIM_INERTIAL_MATCH_VEL_ON);
    expect(def('anim.inertialMinHalfLifeSec')).toBe(ANIM_INERTIAL_MIN_HALF_LIFE_SEC);
    expect(def('anim.inertialAllBones')).toBe(ANIM_INERTIAL_ALL_BONES_ON);
    expect(def('anim.inertialModesOn')).toBe(ANIM_INERTIAL_MODES_ON);
    expect(def('anim.inertialEndedHold')).toBe(ANIM_INERTIAL_ENDED_HOLD_ON);   // gameplay-clean-7
    expect(def('anim.inertialFootballOn')).toBe(ANIM_INERTIAL_FOOTBALL_ON);
    expect(def('anim.inertialSurfOn')).toBe(ANIM_INERTIAL_SURF_ON);
    expect(def('anim.celebrateEase')).toBe(CELEBRATE_EASE_ON);
    expect(def('anim.inertialTwinLinear')).toBe(ANIM_INERTIAL_TWIN_LINEAR_ON);
    expect(def('anim.inertialHipsPos')).toBe(ANIM_INERTIAL_HIPS_POS_ON);
    // hoops-round2 (HOP-02 "Hoops · AI reaction", HOP-03 "Hoops · team defense", HOP-04 "Hoops · contact"): the owner's 420 / 220 / 120
    expect(def('hoops.aiReactRookieMs')).toBe(AI_REACT_ROOKIE_MS);
    expect(def('hoops.aiReactProMs')).toBe(AI_REACT_PRO_MS);
    expect(def('hoops.aiReactEliteMs')).toBe(AI_REACT_ELITE_MS);
    expect([AI_REACT_ROOKIE_MS, AI_REACT_PRO_MS, AI_REACT_ELITE_MS]).toEqual([420, 220, 120]);
    expect(def('hoops.doubleTeamOn')).toBe(DOUBLE_TEAM_ON);
    expect(def('hoops.doublePaintM')).toBe(DOUBLE_PAINT_M);
    expect(def('hoops.doubleAfterSec')).toBe(DOUBLE_AFTER_SEC);
    expect(def('hoops.doubleMaxSec')).toBe(DOUBLE_MAX_SEC);
    expect(def('hoops.doubleCooldownSec')).toBe(DOUBLE_COOLDOWN_SEC);
    expect(def('hoops.switchOnScreenOn')).toBe(SWITCH_ON_SCREEN_ON);
    expect(def('hoops.switchHelpM')).toBe(SWITCH_HELP_M);
    expect(def('hoops.switchCooldownSec')).toBe(SWITCH_COOLDOWN_SEC);
    expect(def('hoops.handCheckOn')).toBe(HAND_CHECK_ON);
    expect(def('hoops.handCheckReachOverM')).toBe(HAND_CHECK_REACH_OVER_M);
    expect(def('hoops.handCheckGapSec')).toBe(HAND_CHECK_GAP_SEC);
    expect(def('hoops.handCheckFoulCount')).toBe(HAND_CHECK_FOUL_COUNT);
    expect(def('hoops.handCheckWindowSec')).toBe(HAND_CHECK_WINDOW_SEC);
    expect(def('hoops.contactPoseOn')).toBe(CONTACT_POSE_ON);
    expect(def('hoops.contactEaseInSec')).toBe(CONTACT_EASE_IN_SEC);
    expect(def('hoops.contactEaseOutSec')).toBe(CONTACT_EASE_OUT_SEC);
    expect(def('hoops.contactChestLeanDeg')).toBe(CHEST_LEAN_DEG);
    expect([COMBO_OPEN_K, COMBO_GRACE_SEC, GUARD_RANGE_M]).toEqual([0.5, 0.15, 2.0]);
    // hoops-shot-content
    expect(def('hoops.ftSetupSec')).toBe(FT_SETUP_SEC);
    expect(def('hoops.ftRoutineSec')).toBe(FT_ROUTINE_SEC);
    expect(def('hoops.ftSetSec')).toBe(FT_SET_SEC);
    expect(def('hoops.ftResultSec')).toBe(FT_RESULT_SEC);
    expect(def('hoops.bankSetDeg')).toBe(BANK_SET_DEG);
    expect(def('hoops.bankGlanceMs')).toBe(BANK_GLANCE_MS);
    expect([FT_SETUP_SEC, FT_ROUTINE_SEC, FT_SET_SEC, FT_RESULT_SEC, BANK_SET_DEG, BANK_GLANCE_MS]).toEqual([0.9, 1.2, 0.3, 1.1, 12, 1100]);
    expect(def('hoops.ftDistNarrow01')).toBe(FT_DIST_NARROW_01);
    expect(FT_DIST_NARROW_01).toBe(0);   // owner 2026-10-24: the line keeps the full open window
    // hoops-defense-fx
    expect(def('hoops.ballSideShadeOn')).toBe(BALL_SIDE_SHADE_ON ? 1 : 0);
    expect(def('hoops.shadeOffsetM')).toBe(SHADE_OFFSET_M);
    expect(def('hoops.shadeHoldSec')).toBe(SHADE_REACT_SEC);
    expect(def('hoops.shadeSlideMps')).toBe(SHADE_SHIFT_MPS);
    expect(def('hoops.shadeDeadBandM')).toBe(SHADE_FLIP_M);
    expect(def('hoops.shadeRangeM')).toBe(SHADE_RANGE_M);
    expect(def('hoops.shadeReseedM')).toBe(SHADE_RESEED_M);
    expect([BALL_SIDE_SHADE_ON, SHADE_OFFSET_M, SHADE_REACT_SEC, SHADE_SHIFT_MPS, SHADE_FLIP_M, SHADE_RANGE_M, SHADE_RESEED_M]).toEqual([true, 0.5, 0.22, 2.4, 0.08, 2.4, 1.0]);
    // lane/h3-handler (#312 / #314 ports): "Hoops · handle (rest)" and "Hoops · jump shot"
    const pins: [string, number][] = [
      ['hoops.protectDribbleOn', PROTECT_DRIBBLE_ON], ['hoops.restBounceOn', REST_BOUNCE_ON], ['hoops.restTempoIdle', REST_TEMPO_IDLE], ['hoops.restTempoProtect', REST_TEMPO_PROTECT],
      ['hoops.clipLockGain', CLIP_LOCK_GAIN], ['hoops.clipLockHzMax', CLIP_LOCK_HZ_MAX], ['hoops.clipLockMaxMps', CLIP_LOCK_MAX_MPS],
      ['hoops.eyesOnDefenderOn', EYES_ON_DEFENDER_ON], ['hoops.readRangeM', READ_RANGE_M], ['hoops.readSpeed01', READ_SPEED01], ['hoops.readGlanceEverySec', READ_GLANCE_EVERY_SEC], ['hoops.readGlanceSec', READ_GLANCE_SEC],
      ['hoops.protectGuardOn', PROTECT_GUARD_ON], ['hoops.guardBackM', GUARD_BACK_M], ['hoops.guardOutM', GUARD_OUT_M], ['hoops.guardDropM', GUARD_DROP_M], ['hoops.guardSec', GUARD_SEC],
      ['hoops.guardBarXM', GUARD_BAR_X_M], ['hoops.guardBarYM', GUARD_BAR_Y_M], ['hoops.guardBarZM', GUARD_BAR_Z_M],
      ['hoops.protectPostureOn', PROTECT_POSTURE_ON], ['hoops.protectTurnDeg', PROTECT_TURN_DEG], ['hoops.protectEyes', PROTECT_EYES], ['hoops.protectChestAim', PROTECT_CHEST_AIM],
      ['hoops.protectSinkM', PROTECT_SINK_M], ['hoops.protectSinkSec', PROTECT_SINK_SEC],
      ['hoops.moveEaseOn', MOVE_EASE_ON], ['hoops.moveEaseSec', MOVE_EASE_SEC], ['hoops.moveEaseRateDeg', MOVE_EASE_RATE_DEG], ['hoops.moveArmRateDeg', MOVE_ARM_RATE_DEG],
      ['hoops.jumperHopOn', JUMPER_HOP_ON], ['hoops.jumperApexAfterReleaseSec', JUMPER_APEX_AFTER_RELEASE_SEC], ['hoops.jumperMinLoadSec', JUMPER_MIN_LOAD_SEC], ['hoops.jumperHangOn', JUMPER_HANG_ON], ['hoops.jumperHangScale', JUMPER_HANG_SCALE],
    ];
    for (const [id, v] of pins) expect(def(id), id).toBe(v);
    // hoops-items (new: the hands ease too; off by default)
    expect(def('hoops.moveHandEaseOn')).toBe(MOVE_HAND_EASE_ON); expect(def('hoops.moveHandRateDeg')).toBe(MOVE_HAND_RATE_DEG);
    // the ported numbers (#312: REST_TEMPO 1.2 / 1.45, clip lock gain 3 / 2.6 Hz, READ 3.5 m / 0.42, PROTECT_TURN 50°, eyes 0.9, chestAim 0.8,
    // PROTECT_SINK 0.06; #314: MOVE_EASE 0.2 s / 1000°/s / 1800°/s, JUMPER apex +0.03 s, load 0.08 s, hang 0.1) and every feature ON
    expect(pins.map(([, v]) => v)).toEqual([1, 1, 1.2, 1.45, 3, 2.6, 0.4, 1, 3.5, 0.42, 2.4, 0.55, 1, 0.22, 0.06, 0.06, 0.15, 0.15, 1.06, 0.34, 1, 50, 0.9, 0.8, 0.06, 0.18, 1, 0.2, 1000, 1800, 1, 0.03, 0.08, 1, 0.1]);
    // lane/h3-aware (groups "Hoops · 3v3 awareness" and "Hoops · teammate": PR #313 / #315's numbers)
    expect(def('hoops.offBallLookOn')).toBe(OFF_BALL_LOOK_ON);
    expect(def('hoops.manGlanceEverySec')).toBe(MAN_GLANCE_EVERY_SEC);
    expect(def('hoops.manGlanceSec')).toBe(MAN_GLANCE_SEC);
    expect(def('hoops.possessionSwapOn')).toBe(POSSESSION_SWAP_ON);
    expect(def('hoops.foeSpaceAngleK')).toBe(FOE_SPACE_ANGLE_K);
    expect(def('hoops.hasBallM')).toBe(HAS_BALL_M);
    expect(def('hoops.defenseStanceOn')).toBe(DEFENSE_STANCE_ON);
    expect(def('hoops.defenseRaiseM')).toBe(DEFENSE_RAISE_M);
    expect(def('hoops.raiseReach')).toBe(RAISE_REACH);
    expect(def('hoops.stanceEaseSec')).toBe(STANCE_EASE_SEC);
    expect(def('hoops.defendLeanDeg')).toBe(DEFEND_LEAN_DEG);
    expect(def('hoops.defendSpine1Deg')).toBe(DEFEND_SPINE1_DEG);
    expect([OFF_BALL_LOOK_ON, MAN_GLANCE_EVERY_SEC, MAN_GLANCE_SEC, POSSESSION_SWAP_ON, FOE_SPACE_ANGLE_K, HAS_BALL_M]).toEqual([1, 1.6, 0.4, 1, 0.3, 1.0]);
    expect([DEFENSE_STANCE_ON, DEFENSE_RAISE_M, RAISE_REACH, STANCE_EASE_SEC, DEFEND_LEAN_DEG, DEFEND_SPINE1_DEG]).toEqual([1, 0.15, 0.97, 0.18, -6, 2]);
    expect(def('hoops.mateReadOn')).toBe(MATE_READ_ON);
    expect(def('hoops.mateSettleSec')).toBe(MATE_SETTLE_SEC);
    expect(def('hoops.mateReadSec')).toBe(MATE_READ_SEC);
    expect(def('hoops.mateHoldMaxSec')).toBe(MATE_HOLD_MAX_SEC);
    expect(def('hoops.mateShootRangeM')).toBe(MATE_SHOOT_RANGE_M);
    expect(def('hoops.mateDriveFromM')).toBe(MATE_DRIVE_FROM_M);
    expect(def('hoops.mateFinishM')).toBe(MATE_FINISH_M);
    expect(def('hoops.mateDriveMaxSec')).toBe(MATE_DRIVE_MAX_SEC);
    expect(def('hoops.mateLaneM')).toBe(MATE_LANE_M);
    expect([MATE_READ_ON, MATE_SETTLE_SEC, MATE_READ_SEC, MATE_HOLD_MAX_SEC, MATE_SHOOT_RANGE_M, MATE_DRIVE_FROM_M, MATE_FINISH_M, MATE_DRIVE_MAX_SEC, MATE_LANE_M]).toEqual([1, 0.35, 0.9, 1.8, 7.3, 8.5, 2.4, 1.6, 0.9]);
    // lane/hoops-def-tell (#273 T-A, T-C; #274 BLK-1)
    expect(def('hoops.aiReachTellOn')).toBe(AI_REACH_TELL_ON ? 1 : 0);
    expect(def('hoops.aiReachTellSec')).toBe(AI_REACH_TELL_SEC);
    expect(def('hoops.aiReachStunSec')).toBe(AI_REACH_STUN_SEC);
    expect(def('hoops.aiReachGate')).toBe(AI_REACH_GATE);
    expect(def('hoops.aiStealChance')).toBe(AI_STEAL_CHANCE);
    expect(def('hoops.aiStealOnBump')).toBe(AI_STEAL_ON_BUMP);
    expect(def('hoops.pokeReadOn')).toBe(POKE_READ_ON ? 1 : 0);
    expect(def('hoops.stealRatePerSec')).toBe(STEAL_RATE_PER_SEC);
    expect(def('hoops.pokeRangeM')).toBe(POKE_RANGE);
    expect(def('hoops.pokeLeadSec')).toBe(POKE_LEAD_SEC);
    expect([AI_REACH_TELL_ON, AI_REACH_TELL_SEC, AI_REACH_STUN_SEC, AI_REACH_GATE, AI_STEAL_CHANCE, AI_STEAL_ON_BUMP, POKE_READ_ON, STEAL_RATE_PER_SEC, POKE_RANGE, POKE_LEAD_SEC])
      .toEqual([true, 0.25, 0.35, 0.7, 0.22, 0.6, true, 1.2, 1.2, 0.1]);   // hoops-p02: AI_REACH_GATE TUNED 0.5 → 0.7
    // hoops-p02 (1v1/3v3 phase 2): blocks, the contest, the AI strip, on-ball pressure — defaults pinned
    expect(def('hoops.blockDiceOn')).toBe(P2B.BLOCK_DICE_ON ? 1 : 0);
    expect(def('hoops.blkShoulderM')).toBe(P2B.SHOULDER_M);
    expect(def('hoops.blkArmM')).toBe(P2B.ARM_M);
    expect(def('hoops.blkContactM')).toBe(P2B.CONTACT_M);
    expect(def('hoops.blkLookSec')).toBe(P2B.LOOK_SEC);
    expect(def('hoops.blkReleaseJumperM')).toBe(P2B.RELEASE_JUMPER_M);
    expect(def('hoops.blkReleaseLayupM')).toBe(P2B.RELEASE_LAYUP_M);
    expect(def('hoops.aiBlockLeadSec')).toBe(P2B.AI_BLOCK_LEAD_SEC);
    expect(def('hoops.aiBlockReactOn')).toBe(P2B.AI_BLOCK_REACT_ON ? 1 : 0);
    expect(def('hoops.aiBlockJumpChance')).toBe(AI_BLOCK_JUMP_CHANCE);
    expect(def('hoops.blkDeflectMps')).toBe(P2B.DEFLECT_MPS);
    expect(def('hoops.blkDeflectUpMps')).toBe(P2B.DEFLECT_UP_MPS);
    expect(def('hoops.oneContestOn')).toBe(P2C.ONE_CONTEST_ON ? 1 : 0);
    expect(def('hoops.contestRangeM')).toBe(P2C.CONTEST_RANGE_M);
    expect(def('hoops.contestDistW')).toBe(P2C.CONTEST_DIST_W);
    expect(def('hoops.contestJump')).toBe(P2C.JUMP_CONTEST);
    expect(def('hoops.contestJumpFloor')).toBe(P2C.JUMP_CONTEST_FLOOR);
    expect(def('hoops.contestCloseout')).toBe(P2C.CLOSEOUT_CONTEST);
    expect(def('hoops.contestCloseoutFullMps')).toBe(P2C.CLOSEOUT_FULL_MPS);
    expect(def('hoops.stealDiceOn')).toBe(STEAL_DICE_ON ? 1 : 0);
    // hoops-p03 (1v1/3v3 phase 3): the rival's kit and the 3v3 team offence — defaults pinned
    // hoops-p04 (1v1/3v3 phase 4): the transition rule, the shot clips on their release — defaults pinned
    expect(def('hoops.transitionRuleOn')).toBe(P4T.TRANSITION_RULE_ON ? 1 : 0);
    expect(def('hoops.gaitFadeSec')).toBe(P4T.GAIT_FADE_SEC);
    expect(def('hoops.defenseFadeSec')).toBe(P4T.DEFENSE_FADE_SEC);
    expect(def('hoops.crossFadeSec')).toBe(P4T.CROSS_FADE_SEC);
    expect(def('hoops.beatFadeFloorSec')).toBe(P4T.BEAT_FADE_FLOOR_SEC);
    expect(def('hoops.priorityFadeSec')).toBe(P4T.PRIORITY_FADE_SEC);
    expect(def('hoops.minHoldSec')).toBe(P4T.MIN_HOLD_SEC);
    expect(def('hoops.releaseToClipOn')).toBe(P4R.RELEASE_TO_CLIP_ON ? 1 : 0);
    expect(def('hoops.jumperFromRiseOn')).toBe(P4R.JUMPER_FROM_RISE_ON ? 1 : 0);
    expect(def('hoops.plantReleaseFadeSec')).toBe(PLANT_RELEASE_FADE_SEC);
    // hoops-p04b: the layer fixes the rig traced — defaults pinned
    expect(def('hoops.accentOffBeatsOn')).toBe(P4B.ACCENT_OFF_BEATS_ON ? 1 : 0);
    expect(def('hoops.contactArmSwapSec')).toBe(CONTACT_ARM_SWAP_SEC);
    expect(def('hoops.carryArmSpeedSec')).toBe(CARRY_ARM_SPEED_SEC);
    expect(def('hoops.carryLetGoToClipOn')).toBe(CARRY_LET_GO_TO_CLIP_ON);   // hoops-p05
    expect(def('hoops.carryStartHandOn')).toBe(CARRY_START_HAND_ON);   // hoops-p05b
    expect(def('hoops.defenseLegsOn')).toBe(DEFENSE_LEGS_ON);   // hoops-p05: stepping legs under the defensive beats
    expect(def('hoops.backpedalReverseOn')).toBe(BACKPEDAL_REVERSE_ON);
    expect(def('hoops.closeoutStepOn')).toBe(CLOSEOUT_STEP_ON);   // hoops-p05b
    expect(def('hoops.loopInStepOn')).toBe(LOOP_IN_STEP_ON);   // hoops-p05b
    expect(def('hoops.steppingDefenceOn')).toBe(STEPPING_DEFENCE_ON);   // hoops-step-route: both pinned to their constants
    expect(def('hoops.stepRouteOn')).toBe(STEP_ROUTE_ON); expect(def('hoops.slideStepsOne')).toBe(SLIDE_STEPS_ONE); expect(SLIDE_STEPS_ONE).toBe(1);   // lane/hoops-steps-2: on in 1v1 and 3v3 (it shipped off for a day)
    expect(def('hoops.defFeet1v1On')).toBe(DEF_FEET_1V1_ON); expect(DEF_FEET_1V1_ON).toBe(1);   // owner 2026-12-25: on in 1v1 only
    expect(def('hoops.hipSteerOn')).toBe(P5S.HIP_STEER_ON);
    expect(def('hoops.hipSteerAllLoopsOn')).toBe(P5S.HIP_STEER_ALL_LOOPS_ON);   // hoops-p05b
    expect(def('hoops.hipSteerMaxDeg')).toBe(P5S.HIP_STEER_MAX_DEG);
    expect(def('hoops.hipSteerSec')).toBe(P5S.HIP_STEER_SEC);
    expect(def('hoops.hipSteerFromMps')).toBe(P5S.HIP_STEER_FROM_MPS);
    expect(def('hoops.hipSteerFullMps')).toBe(P5S.HIP_STEER_FULL_MPS);
    expect(def('hoops.passFromHandOn')).toBe(PASS_FROM_HAND_ON);   // hoops-p05, phase 5
    expect(def('hoops.passHomeOn')).toBe(PASS_HOME_ON);   // hoops-p05b, phase 5
    expect(def('hoops.rivalKitOn')).toBe(P3R.RIVAL_KIT_ON ? 1 : 0);
    expect(def('hoops.rivalTightM')).toBe(P3R.RIVAL_TIGHT_M);
    expect(def('hoops.rivalHesiSec')).toBe(P3R.RIVAL_HESI_SEC);
    expect(def('hoops.rivalHesiGoMps')).toBe(P3R.RIVAL_HESI_GO_MPS);
    expect(def('hoops.rivalSpinSec')).toBe(P3R.RIVAL_SPIN_SEC);
    expect(def('hoops.rivalPostMinM')).toBe(P3R.RIVAL_POST_MIN_M);
    expect(def('hoops.rivalPostMaxM')).toBe(P3R.RIVAL_POST_MAX_M);
    expect(def('hoops.rivalPostMps')).toBe(P3R.RIVAL_POST_MPS);
    expect(def('hoops.rivalPostMaxSec')).toBe(P3R.RIVAL_POST_MAX_SEC);
    expect(def('hoops.rivalPostHookM')).toBe(P3R.RIVAL_POST_HOOK_M);
    expect(def('hoops.rivalFloaterMinM')).toBe(P3R.RIVAL_FLOATER_MIN_M);
    expect(def('hoops.rivalFloaterMaxM')).toBe(P3R.RIVAL_FLOATER_MAX_M);
    expect(def('hoops.rivalSagM')).toBe(P3R.RIVAL_SAG_M);
    expect(def('hoops.rivalPullUpRangeM')).toBe(P3R.RIVAL_PULLUP_RANGE_M);
    expect(def('hoops.rivalAdaptK')).toBe(P3R.RIVAL_ADAPT_K);
    expect(def('hoops.rivalClosingMps')).toBe(P3R.RIVAL_CLOSING_MPS);
    expect(def('hoops.teamOffenseOn')).toBe(P3T.TEAM_OFFENSE_ON ? 1 : 0);
    expect(def('hoops.rivalTakeBackM')).toBe(P3T.RIVAL_TAKE_BACK_M);
    expect(def('hoops.rivalHandlerMps')).toBe(P3T.RIVAL_HANDLER_MPS);
    expect(def('hoops.rivalProbeSec')).toBe(P3T.RIVAL_PROBE_SEC);
    expect(def('hoops.rivalScreenWaitSec')).toBe(P3T.RIVAL_SCREEN_WAIT_SEC);
    expect(def('hoops.rivalBudgetSec')).toBe(P3T.RIVAL_BUDGET_SEC);
    expect(def('hoops.rivalAttackPullUpSec')).toBe(P3T.RIVAL_ATTACK_PULLUP_SEC);
    expect(def('hoops.rivalPullUpMaxM')).toBe(P3T.RIVAL_PULLUP_MAX_M);
    expect(def('hoops.stripReachM')).toBe(STRIP_REACH_M);
    expect(def('hoops.stripShieldM')).toBe(STRIP_SHIELD_M);
    expect(def('hoops.stripBallMaxY')).toBe(STRIP_BALL_MAX_Y);
    expect(def('hoops.onBallCushionM')).toBe(ONBALL_CUSHION_M);
    expect(def('hoops.onBallCushionPerMps')).toBe(ONBALL_CUSHION_PER_MPS);
    expect(def('hoops.bodySepOn')).toBe(BODY_SEP_ON ? 1 : 0);
    expect(def('hoops.capsuleRadius1v1M')).toBe(ONEVONE_CAPSULE_RADIUS);
    expect(def('hoops.bodyHardGapM')).toBe(BODY_HARD_GAP);
    expect(def('hoops.sepPushMps')).toBe(SEP_PUSH_MPS);
    expect(def('hoops.sepDeadbandM')).toBe(SEP_DEADBAND);
    expect(def('hoops.sepPopMaxM')).toBe(SEP_POP_MAX);
    expect([BODY_SEP_ON, ONEVONE_CAPSULE_RADIUS, BODY_HARD_GAP, SEP_PUSH_MPS, SEP_DEADBAND, SEP_POP_MAX]).toEqual([true, 0.55, 0.9, 2.4, 0.01, 0.1]);
    for (const [nm, U] of [['Contest', 'CONTEST'], ['Swat', 'SWAT'], ['Spike', 'SPIKE'], ['Chase', 'CHASE'], ['Pin', 'PIN'], ['Catch', 'CATCH']] as const) {
      expect(def(`hoops.blk${nm}TMs`)).toBe(BLK[`BLK_${U}_T_MS`]);
      expect(def(`hoops.blk${nm}HalfMs`)).toBe(BLK[`BLK_${U}_HALF_MS`]);
    }
    expect(def('hoops.blkHoldMs')).toBe(BLK.HOLD_MS);
    expect(def('hoops.blkCatchMeterFullMs')).toBe(BLK.CATCH_METER_FULL_MS);
    expect(def('hoops.blkSwatRangeLayupM')).toBe(BLK.SWAT_RANGE_LAYUP);
    expect(def('hoops.blkSwatRangeJumperM')).toBe(BLK.SWAT_RANGE_JUMPER);
    expect(def('hoops.blkCatchMaxAngleDeg')).toBe(BLK.CATCH_MAX_ANGLE);
    expect(def('hoops.blkCatchMaxDistM')).toBe(BLK.CATCH_MAX_DIST);
    expect(def('hoops.blkSpikeMaxAngleDeg')).toBe(BLK.SPIKE_MAX_ANGLE);
    expect(def('hoops.blkPinGlassMaxM')).toBe(BLK.PIN_GLASS_MAX);
    expect(def('hoops.blkFoulAngleDeg')).toBe(BLK.FOUL_BAD_ANGLE_DEG);
    expect(def('hoops.blkFoulAnglePct')).toBe(BLK.FOUL_BAD_ANGLE_PCT);
    expect(def('hoops.blkFoulHardGapPct')).toBe(BLK.FOUL_HARD_GAP_PCT);
    expect(def('hoops.blkFoulStandoffPct')).toBe(BLK.FOUL_STANDOFF_PCT);
    expect(def('hoops.blkFoulLateMarginMs')).toBe(BLK.FOUL_LATE_MARGIN_MS);
    expect(def('hoops.blkFoulLatePct')).toBe(BLK.FOUL_LATE_PCT);
    expect([BLK.FOUL_BAD_ANGLE_PCT, BLK.FOUL_HARD_GAP_PCT, BLK.FOUL_STANDOFF_PCT, BLK.FOUL_LATE_PCT]).toEqual([0.25, 0.5, 0.15, 0.35]);
    // hoops-reverse (group "Hoops · movement"): #311's H3a stick, every default the release value — test changed (hoops-p01): five rows'
    // defaults are now the 1v1 / 3v3 handler's TUNED values (H3a's own), pinned below; the release constants stay (the dunk approach's)
    expect(def('hoops.jogTau')).toBe(HANDLER_JOG_TAU);
    expect(def('hoops.sprintTau')).toBe(HOOPS_SPRINT_TAU);
    expect(def('hoops.jogAccel')).toBe(HANDLER_JOG_ACCEL);
    expect(def('hoops.sprintAccel')).toBe(HOOPS_SPRINT_ACCEL);
    expect(def('hoops.loadScale')).toBe(HANDLER_LOAD_SCALE);
    expect(def('hoops.gearDownDecel')).toBe(HOOPS_GEAR_DOWN_DECEL);
    expect(def('hoops.stopDecelLow')).toBe(HANDLER_STOP_DECEL_LOW);
    expect(def('hoops.stopDecelHigh')).toBe(HANDLER_STOP_DECEL_HIGH);
    expect(def('hoops.plantDecel')).toBe(HOOPS_PLANT_DECEL);
    expect(def('hoops.handlerTurnDeg')).toBe(HOOPS_HANDLER_TURN_DEG);
    expect(def('hoops.turnTrueArc')).toBe(HANDLER_TURN_TRUE_ARC);   // lane/move-feel: the handler's TUNED values (owner 2026-11-17); the release constants below stay 0
    expect(def('hoops.kickSec')).toBe(HANDLER_KICK_SEC);
    expect(def('hoops.cutSec')).toBe(HANDLER_CUT_SEC);
    expect([HANDLER_TURN_TRUE_ARC, HANDLER_KICK_SEC, HANDLER_CUT_SEC]).toEqual([1, 0.1, 0.08]);   // TUNED 0 → 1, 0 → 0.1, 0 → 0.08 (owner 2026-11-17)
    expect(def('hoops.jerk')).toBe(HOOPS_JERK);
    expect(def('hoops.reverseDeg')).toBe(HOOPS_REVERSE_DEG);
    expect(def('hoops.reverseDecel')).toBe(HOOPS_REVERSE_DECEL);
    expect([HOOPS_JOG_TAU, HOOPS_SPRINT_TAU, HOOPS_JOG_ACCEL, HOOPS_SPRINT_ACCEL, HOOPS_LOAD_SCALE, HOOPS_GEAR_DOWN_DECEL, HOOPS_STOP_DECEL_LOW, HOOPS_STOP_DECEL_HIGH,
      HOOPS_PLANT_DECEL, HOOPS_HANDLER_TURN_DEG, HOOPS_TURN_TRUE_ARC, HOOPS_KICK_SEC, HOOPS_CUT_SEC, HOOPS_JERK, HOOPS_REVERSE_DEG, HOOPS_REVERSE_DECEL])
      .toEqual([0.17, 0.15, 15, 24, 0.45, 9, 22, 11, 47.6, 540, 0, 0, 0, 0, 135, 47.6]);
    // hoops-p01: the handler's TUNED stop / launch (H3a's) and the three new answers
    expect([HANDLER_JOG_TAU, HANDLER_JOG_ACCEL, HANDLER_LOAD_SCALE, HANDLER_STOP_DECEL_LOW, HANDLER_STOP_DECEL_HIGH]).toEqual([0.1, 22, 0.7, 32, 26]);
    expect(def('hoops.firstStepMps')).toBe(HANDLER_FIRST_STEP_MPS);
    expect(def('hoops.reversePlantHold')).toBe(HANDLER_REVERSE_PLANT_HOLD);
    expect(def('hoops.reverseLaunchSec')).toBe(HANDLER_REVERSE_LAUNCH_SEC);
    expect([HANDLER_FIRST_STEP_MPS, HANDLER_REVERSE_PLANT_HOLD, HANDLER_REVERSE_LAUNCH_SEC]).toEqual([0.3, 0, 0.2]);
    expect(def('hoops.gearBlendBand')).toBe(HOOPS_GEAR_BLEND_BAND); expect(HOOPS_GEAR_BLEND_BAND).toBe(0.2);   // lane/move-feel: TUNED 0 → 0.2 (owner 2026-11-17)
    expect(def('hoops.stickSprintFallback')).toBe(HOOPS_STICK_SPRINT_FALLBACK); expect(HOOPS_STICK_SPRINT_FALLBACK).toBe(0);   // lane/move-feel: TUNED 1 → 0 (owner 2026-11-17)
    expect(def('touch.floatStick')).toBe(TOUCH_FLOAT_STICK); expect(TOUCH_FLOAT_STICK).toBe(1);   // lane/move-feel-2 (new, ON: the owner's phone stick; 0 restores the fixed stick)
    expect(def('perf.meterWgslOn')).toBe(METER_WGSL_ON);   // hoops-items (new: the meter's WGSL twin, WebGPU only)
    expect(def('perf.shadowBakeAtStart')).toBe(SHADOW_BAKE_AT_START); expect(SHADOW_BAKE_AT_START).toBe(1);   // hoops-followups (new, ON: the first shadow bake at the START press; 0 restores the full warm-up)
    expect(def('touch.dpadTapOn')).toBe(TOUCH_DPAD_TAP_ON); expect(TOUCH_DPAD_TAP_ON).toBe(1);   // hoops-items (new, ON: 44 px arrows as drawn; 0 restores the 24 px cross)
    expect(def('hoops.stickFrameHold')).toBe(HOOPS_STICK_FRAME_HOLD); expect(HOOPS_STICK_FRAME_HOLD).toBe(1);   // lane/move-feel-2 (new, ON: the owner's straight line; 0 restores the old stick)
    expect(def('hoops.camLeadEase')).toBe(HOOPS_CAM_LEAD_EASE); expect(HOOPS_CAM_LEAD_EASE).toBe(1);   // lane/move-feel: TUNED 0 → 1 (owner 2026-11-17)
    expect(def('hoops.retreatSpeedK')).toBe(HOOPS_RETREAT_SPEED_K);   // TUNED (new), owner 2026-10-24
    expect(HOOPS_RETREAT_SPEED_K).toBe(0.7);
    // hoops-overtime (new: PR #268's 30 s)
    expect(def('hoops.overtime3v3Sec')).toBe(OVERTIME_3V3_SEC);
    // hoops-flow (owner 2026-11-12): the 3v3 game clock (new knob, 240 s; 90 = before) and any press skips a replay (new, on; 0 = before)
    expect(def('hoops.threeGameSec')).toBe(THREE_GAME_SEC); expect(THREE_GAME_SEC).toBe(240);
    expect(def('hoops.replaySkipOn')).toBe(REPLAY_SKIP_ON); expect(REPLAY_SKIP_ON).toBe(1);
    expect(def('dunk.oopLobFlightSec')).toBe(OOP_LOB_FLIGHT_SEC);   // dunk-flagship (new)
    expect(def('dunk.oopLateCatchClipT')).toBe(OOP_LATE_CATCH_CLIP_T); // dunk-flagship Phase 3 (new)
    expect(def('dunk.realJumpPersonal')).toBe(REAL_JUMP_PERSONAL);     // dunk-flagship Phase 5 (new, off)
    expect(REAL_JUMP_PERSONAL).toBe(0);
    expect(def('dunk.slamVariants')).toBe(SLAM_VARIANTS_ON);          // dunk-flagship Phase 7 (new, off)
    expect(SLAM_VARIANTS_ON).toBe(1);   // test changed (owner 2026-11-10, "turn all 4 on"): the default is ON; 0 still restores the old slam (DunkSlamVariant.test)
    expect(def('dunk.sweptContactOn')).toBe(1);   // lane/motion-dunks: on, a plain fix
    expect(def('dunk.twoHandUpOn')).toBe(1);   // lane/motion-dunks: on, a plain fix
    expect(def('dunk.slamPower')).toBe(SLAM_POWER_ON); expect(SLAM_POWER_ON).toBe(1);
    expect(def('dunk.landAbsorbDeep')).toBe(LAND_ABSORB_DEEP); expect(LAND_ABSORB_DEEP).toBe(1);
    expect(RUNWAY_STRIDE_SCALE).toBe(1.1);   // TUNED 1 → 1.1 (owner 2026-11-10)
    expect(def('dunk.finishOverRing')).toBe(FINISH_OVER_RING);        // dunk-flagship P11 (new, off: 0 = the shipped finish)
    expect(FINISH_OVER_RING).toBe(1);   // test changed (owner 2026-11-10): default ON; 0 restores the old finish (DunkOverRing.test)
    expect(def('dunk.runwayStrideScale')).toBe(RUNWAY_STRIDE_SCALE); // dunk-flagship (new, default = the shipped pace)
    expect(def('dunk.slamHitStopBigMs')).toBe(SLAM_HITSTOP_BIG_MS);  // dunk-flagship TUNED (new; every make was 70)
    expect(def('dunk.slamShakeBig')).toBe(SLAM_SHAKE_BIG);
    expect(def('dunk.landLeadSec')).toBe(LAND_LEAD_SEC);             // dunk-flagship Phase 2 (new)           // dunk-flagship TUNED (new; every make was 0.12)
    expect(OVERTIME_3V3_SEC).toBe(30);
    expect(def('baseball.batGripLostM')).toBe(BAT_GRIP_LOST_M);   // bat-grip-2 (new)
    expect(def('baseball.batGripBackM')).toBe(BAT_GRIP_BACK_M);
    // hoops-p09 (one rulebook; new, the owner has not felt these)
    expect(def('hoops.skillShotOn')).toBe(RB.SKILL_SHOT_ON); expect(def('hoops.jumpGreenScale')).toBe(RB.JUMP_GREEN_SCALE);
    expect(def('hoops.freeFinishContest')).toBe(RB.FREE_FINISH_CONTEST); expect(def('hoops.aiSharedShotOn')).toBe(RB.AI_SHARED_SHOT_ON);
    expect(def('hoops.aiTimingRookieMs')).toBe(RB.AI_TIMING_ROOKIE_MS); expect(def('hoops.aiTimingProMs')).toBe(RB.AI_TIMING_PRO_MS);
    expect(RB.AI_TIMING_ROOKIE_MS).toBe(75);   // owner 2026-12-01, round 2, ROOKIE rival: "In between (75 ms)" (was 54)
    expect(def('hoops.aiTimingEliteMs')).toBe(RB.AI_TIMING_ELITE_MS); expect(def('hoops.aiTimingMateMs')).toBe(RB.AI_TIMING_MATE_MS);
    expect(def('hoops.moveReadOn')).toBe(RB.MOVE_READ_ON); expect(def('hoops.moveLeanMps')).toBe(RB.MOVE_LEAN_MPS);
    expect(def('hoops.moveCommitMps')).toBe(RB.MOVE_COMMIT_MPS); expect(def('hoops.passFakeLaneCos')).toBe(RB.PASS_FAKE_LANE_COS);
    expect(def('hoops.gatherCloseoutOn')).toBe(RB.GATHER_CLOSEOUT_ON); expect(def('hoops.gatherCloseoutM')).toBe(RB.GATHER_CLOSEOUT_M);
    expect(def('hoops.pressFloorOn')).toBe(RB.PRESS_FLOOR_ON); expect(def('hoops.finishContestNarrow')).toBe(RB.FINISH_CONTEST_NARROW);
    // hoops-sound (phase 11a; new, the owner has not heard these)
    expect(def('hoops.sampleSfxOn')).toBe(SAMPLE_SFX_ON); expect(def('hoops.dribbleSoundOn')).toBe(DS.DRIBBLE_SOUND_ON);
    expect(def('hoops.dribbleSoundVol')).toBe(DS.DRIBBLE_SOUND_VOL); expect(def('hoops.dribbleSoundAiK')).toBe(DS.DRIBBLE_SOUND_AI_K);
    expect(def('hoops.passCatchSoundOn')).toBe(DS.PASS_CATCH_SOUND_ON); expect(def('hoops.passCatchVol')).toBe(DS.PASS_CATCH_VOL);
    // hoops-items (the sound leftovers; new, the owner has not heard these)
    expect(def('hoops.passThrowQuietOn')).toBe(HSFX.PASS_THROW_QUIET_ON); expect(def('hoops.driftSqueakOn')).toBe(HSFX.DRIFT_SQUEAK_ON);
    expect(def('hoops.glassSoundOn')).toBe(HSFX.GLASS_SOUND_ON);
    // hoops-builder (the ratings' bands; new, the owner has not felt these; rating 50 is today at any value)
    expect(def('hoops.ratingsOn')).toBe(HR.RATINGS_ON); expect(def('hoops.rateSpeedBand')).toBe(HR.RATE_SPEED_BAND);
    expect(def('hoops.rateHandleBand')).toBe(HR.RATE_HANDLE_BAND); expect(def('hoops.rateReadBand')).toBe(HR.RATE_READ_BAND);
    expect(def('hoops.rateGreenBand')).toBe(HR.RATE_GREEN_BAND); expect(def('hoops.rateFinishBand')).toBe(HR.RATE_FINISH_BAND);
    expect(def('hoops.rateSlideBand')).toBe(HR.RATE_SLIDE_BAND); expect(def('hoops.rateStealReachBand')).toBe(HR.RATE_STEAL_REACH_BAND);
    expect(def('hoops.rateBlockReachM')).toBe(HR.RATE_BLOCK_REACH_M); expect(def('hoops.heightReachMPerIn')).toBe(HR.HEIGHT_REACH_M_PER_IN);
    expect(def('hoops.heightLookPerIn')).toBe(HR.HEIGHT_LOOK_PER_IN);   // hoops-builder phase B (new)
    // hoops-cam (new, owner 2026-11-21): the 1v1 high sideline view ships ON; 0 = the follow camera exactly as shipped
    expect(def('hoops.oneVOneCam')).toBe(HSC.ONEVONE_CAM); expect(HSC.ONEVONE_CAM).toBe(1);
    expect(def('hoops.highCamHeightM')).toBe(HSC.HIGH_CAM_HEIGHT_M); expect(def('hoops.highCamDistM')).toBe(HSC.HIGH_CAM_DIST_M);
    expect(def('hoops.highCamSideDeg')).toBe(HSC.HIGH_CAM_SIDE_DEG); expect(def('hoops.highCamFocusM')).toBe(HSC.HIGH_CAM_FOCUS_M);
    expect(def('hoops.highCamPanShare')).toBe(HSC.HIGH_CAM_PAN_SHARE); expect(def('hoops.highCamPanSec')).toBe(HSC.HIGH_CAM_PAN_SEC);
    expect(def('hoops.highCamMargin')).toBe(HSC.HIGH_CAM_MARGIN); expect(def('hoops.highCamPullMax')).toBe(HSC.HIGH_CAM_PULL_MAX);
    expect(def('hoops.highCamPortraitLift')).toBe(HSC.HIGH_CAM_PORTRAIT_LIFT);
    // improve-hoops-2 (new, 2026-11-22): phase 3's load switches (shipped OFF: 1v1 missed the plan's 30 % READY bar by 2 points; the moves are the same either way) and phase 4's rules
    expect(def('perf.poseClipFast')).toBe(POSE_CLIP_FAST); expect(POSE_CLIP_FAST).toBe(1);   // owner 2026-12-01: ON
    expect(def('perf.poseClipShare')).toBe(POSE_CLIP_SHARE); expect(POSE_CLIP_SHARE).toBe(0);
    expect(def('perf.onlookerClipsOnly')).toBe(ONLOOKER_CLIPS_ONLY); expect(ONLOOKER_CLIPS_ONLY).toBe(1);   // owner 2026-12-01: ON
    expect(def('hoops.whistleStopsPlay')).toBe(WHISTLE_STOPS_PLAY); expect(WHISTLE_STOPS_PLAY).toBe(1);   // lane/rig-bar-whistle
    expect(def('hoops.dunkBounceLow')).toBe(DUNK_BOUNCE_LOW); expect(DUNK_BOUNCE_LOW).toBe(1); expect(def('hoops.slamBounceLow')).toBe(SLAM_BOUNCE_LOW); expect(SLAM_BOUNCE_LOW).toBe(1); expect(def('hoops.mateDunk')).toBe(MATE_DUNK); expect(MATE_DUNK).toBe(1); expect(def('hoops.slamOver')).toBe(SLAM_OVER); expect(SLAM_OVER).toBe(1); expect(def('hoops.slamReach')).toBe(SLAM_REACH); expect(SLAM_REACH).toBe(1);   // lane/hoops-p4-fix
    expect(def('hoops.standDunkHolds')).toBe(STAND_DUNK_HOLDS); expect(STAND_DUNK_HOLDS).toBe(1);   // lane/rig-dunk-release
    expect(def('hoops.noCallAfterBasket')).toBe(NO_CALL_AFTER_BASKET); expect(NO_CALL_AFTER_BASKET).toBe(1);   // lane/rig-bar-dead
    expect(def('hoops.dunkNoTurn')).toBe(DUNK_NO_TURN); expect(DUNK_NO_TURN).toBe(0);   // lane/rig-bar-turn
    expect(def('anim.hangTurn')).toBe(HANG_TURN); expect(HANG_TURN).toBe(0);   // lane/rig-bar-drop
    expect(def('hoops.madeBallClear')).toBe(MADE_BALL_CLEAR); expect(MADE_BALL_CLEAR).toBe(1);   // lane/rig-bar-drop
    expect(def('hoops.makeBeatHoldsShot')).toBe(MAKE_BEAT_HOLDS_SHOT); expect(def('hoops.spinShotCutsHalf')).toBe(SPIN_SHOT_CUTS_HALF);
    expect(def('hoops.rivalChaseAroundBody')).toBe(RIVAL_CHASE_AROUND_BODY); expect(def('hoops.driveByHandOn')).toBe(DRIVE_BY_HAND_ON);
    expect(SPIN_SHOT_CUTS_HALF).toBe(1); expect(DRIVE_BY_HAND_ON).toBe(1);   // the owner's feel calls: ON (owner 2026-12-01)
    expect(MAKE_BEAT_HOLDS_SHOT).toBe(1); expect(RIVAL_CHASE_AROUND_BODY).toBe(0);   // 4a ON on its bar; 4b OFF (its stalls did not reach 0)
    expect(def('net.remoteOffence')).toBe(NET_REMOTE_OFFENCE);   // phase 10
    // lane/improve-camera (phase 8): the lens widening (1 = never, the view as hoops-cam shipped it) and the 3v3 view (ships 0)
    expect(def('hoops.highCamZoomMax')).toBe(HSC.HIGH_CAM_ZOOM_MAX); expect(FEEL_KNOB_BY_ID.get('hoops.highCamZoomMax')?.min).toBe(1);
    expect(def('hoops.highCamRoomOn')).toBe(HSC.HIGH_CAM_ROOM_ON); expect(HSC.HIGH_CAM_ROOM_ON).toBe(1);
    expect(def('hoops.highCamLeadSec')).toBe(HSC.HIGH_CAM_LEAD_SEC); expect(FEEL_KNOB_BY_ID.get('hoops.highCamLeadSec')?.min).toBe(0);
    expect(def('hoops.threeVThreeCam')).toBe(HSC.THREEVTHREE_CAM); expect(HSC.THREEVTHREE_CAM).toBe(1);   // owner 2026-12-01: ON
    // lane/physics-arena (new, owner 2026-11-23): the arena ships ON as a new place; 0 on each switch restores today
    expect(def('arena.on')).toBe(ARENA.ARENA_ON);
    expect(def('arena.physicsHoops')).toBe(ARENA.ARENA_PHYSICS_HOOPS);
    expect(def('cam.pov')).toBe(ARENA.CAM_POV);
    expect(def('arena.stepHz')).toBe(ARENA.ARENA_STEP_HZ);
    expect(def('arena.floorBounce')).toBe(ARENA.FLOOR_BOUNCE);
    expect(def('arena.rimBounce')).toBe(ARENA.RIM_BOUNCE);
    expect(def('arena.boardBounce')).toBe(ARENA.BOARD_BOUNCE);
    expect(def('arena.jumpVy')).toBe(ARENA.JUMP_VY);
    expect(def('arena.shotArcDeg')).toBe(ARENA.SHOT_ARC_DEG);
    expect(def('arena.backspinRps')).toBe(ARENA.BACKSPIN_RPS);
    expect(def('arena.bodyCarry')).toBe(ARENA.BODY_CARRY);
    expect(def('arena.runCompensate')).toBe(ARENA.RUN_COMPENSATE);
    expect(def('arena.releaseNoise')).toBe(ARENA.RELEASE_NOISE);
    expect(def('arena.aimAssist')).toBe(ARENA.AIM_ASSIST);
    expect(def('cam.povEyeM')).toBe(ARENA.POV_EYE_M);
    expect(def('cam.povFovDeg')).toBe(ARENA.POV_FOV_DEG);
    expect(def('cam.povBobM')).toBe(ARENA.POV_BOB_M);
    expect(def('cam.povLookDegS')).toBe(ARENA.POV_LOOK_DEG_S);
    expect(def('arena.physicsHands')).toBe(ARENA.ARENA_PHYSICS_HANDS); expect(ARENA.ARENA_PHYSICS_HANDS).toBe(1);   // owner 2026-12-01: "Turn on, then add arms" (was 0: 2026-11-24, OFF until measured)
    expect(def('arena.physicsArms')).toBe(ARENA.ARENA_PHYSICS_ARMS); expect(ARENA.ARENA_PHYSICS_ARMS).toBe(2);   // owner 2026-12-01, round 2: "Ball-only arms (2)" (was 0)
    expect(def('arena.looseBallFair')).toBe(ARENA.ARENA_LOOSE_BALL_FAIR);
    expect(def('arena.checkResetSec')).toBe(ARENA.CHECK_RESET_SEC); expect(ARENA.CHECK_RESET_SEC).toBe(4);   // owner-calls-2: a bug fix (a check pass knocked loose stood the 3v3 still), ON
    expect(def('arena.floorGather')).toBe(ARENA.ARENA_FLOOR_GATHER); expect(ARENA.ARENA_FLOOR_GATHER).toBe(1);   // phase 4: a bug fix, ON   // lane arena-calls (owner 2026-12-01 "then add arms"): ON only on the measured bar
    expect(def('arena.dunks')).toBe(ARENA.ARENA_DUNKS); expect(def('arena.dunkJumpVy')).toBe(ARENA.DUNK_JUMP_VY);
    expect(def('arena.knockdowns')).toBe(ARENA.ARENA_KNOCKDOWNS); expect(ARENA.ARENA_KNOCKDOWNS).toBe(1);   // owner 2026-12-01: fouls and knockdowns "Both on" (was 0: 2026-11-24, behind knobs)
    expect(def('arena.fouls')).toBe(ARENA.ARENA_FOULS); expect(ARENA.ARENA_FOULS).toBe(1);   // owner 2026-12-01: "Both on"
    expect(def('arena.knockMps')).toBe(ARENA.KNOCK_MPS); expect(def('arena.downSec')).toBe(ARENA.DOWN_SEC);
    expect(def('arena.soccer')).toBe(ARENA.ARENA_SOCCER);   // plan §9: the soccer tab
    expect(def('arena.soccer3v3')).toBe(ARENA.ARENA_SOCCER_3V3); expect(def('arena.soccerApron')).toBe(ARENA.ARENA_SOCCER_APRON);
    expect(ARENA.ARENA_SOCCER_3V3).toBe(0); expect(ARENA.ARENA_SOCCER_APRON).toBe(1);   // owner 2026-12-01: the apron ON; soccer 3v3 stays OFF (lighter models first)
    expect(def('arena.bodyLod')).toBe(ARENA.ARENA_BODY_LOD); expect(def('arena.teamRings')).toBe(ARENA.ARENA_TEAM_RINGS); expect(ARENA.ARENA_TEAM_RINGS).toBe(1);   // owner 2026-12-01
    expect(def('arena.setV1')).toBe(ARENA.ARENA_SET_V1); expect(ARENA.ARENA_SET_V1).toBe(1);   // owner 2026-12-01 ON; its off value is the look before (arenaCourt mounts nothing)
    // lane/depth-world (the depth pass, phases 7-8): every new look knob ships OFF, its off value today's look
    expect(def('arena.horizonV1')).toBe(ARENA.ARENA_HORIZON_V1); expect(ARENA.ARENA_HORIZON_V1).toBe(3);   // owner 2026-12-01, round 2: "Links (cliffs and palms)" (was 0)
    expect(def('arena.materialsV1')).toBe(ARENA.ARENA_MATERIALS_V1); expect(ARENA.ARENA_MATERIALS_V1).toBe(1);   // owner 2026-12-01, round 2: "Turn it on" (was 0)
    expect(def('venue.hubMidgroundV1')).toBe(HUB_MIDGROUND_V1); expect(HUB_MIDGROUND_V1).toBe(1);   // owner 2026-12-02, round 3: hub planters "Turn it on" (was 0: round 2 not answered)
    expect(def('venue.kitSurfaceV1')).toBe(KIT_SURFACE_V1); expect(def('venue.structuresV1')).toBe(VENUE_STRUCTURES_V1);   // venue pass, 2026-12-17
    expect(def('arena.moveWeightV1')).toBe(ARENA_MOVE_WEIGHT_V1); expect(def('combat.fightWeightV1')).toBe(FIGHT_WEIGHT_V1);   // gameplay pass, 2026-12-17
    expect(def('boards.styleV1')).toBe(BOARD_STYLE_V1);   // boards-fun, 2026-12-21
    expect(def('look.zoneHaze')).toBe(ZONE_HAZE); expect(ZONE_HAZE).toBe(0.5);   // owner 2026-12-01, round 2: "Half strength (0.5)" (was 0)
    expect(def('arena.xpOn')).toBe(ARENA_XP_ON);   // owner 2026-11-24: XP and progress, ON once tested end to end against a throwaway database
    expect(ARENA.ARENA_ON).toBe(1); expect(ARENA.ARENA_PHYSICS_HOOPS).toBe(1); expect(ARENA.CAM_POV).toBe(1); expect(ARENA.POV_BOB_M).toBe(0);
    // depth-light (depth pass, lane L): every switch ships at today's look until the bar of docs/DEPTH-PASS-AUDIT.md section 4 says otherwise
    expect(def('look.phoneFeetPool')).toBe(PHONE_FEET_POOL); expect(def('look.discOverCourt')).toBe(DISC_OVER_COURT); expect(def('look.phoneShadowFit')).toBe(PHONE_SHADOW_FIT); expect(def('look.phoneShadowDepth')).toBe(PHONE_SHADOW_DEPTH);
    expect(def('look.bodyFormLight')).toBe(BODY_FORM_LIGHT);
    expect(def('look.venueProbeTiers')).toBe(VENUE_PROBE_TIERS); expect(def('look.glossyCourtOnes')).toBe(GLOSSY_COURT_ONES);
    expect(def('look.phoneSkySoft')).toBe(PHONE_SKY_SOFT); expect(def('look.desktopPcss')).toBe(DESKTOP_PCSS);
    // art-p1 (owner 2026-12-04, "console grade", players first): shipped ON but the scatter (flagged: it cost the desktop its MSAA on
    // the rig); 0 on each is the look before the phase
    expect(def('art.skinScatter')).toBe(SKIN_SCATTER); expect(def('art.eyeLife')).toBe(EYE_LIFE); expect(def('art.hairFlow')).toBe(HAIR_FLOW);
    expect(def('art.heroBrows')).toBe(HERO_BROWS); expect(def('art.rivalFit')).toBe(RIVAL_FIT); expect(def('art.inkHeadOff')).toBe(INK_HEAD_OFF);
    expect([SKIN_SCATTER, EYE_LIFE, HAIR_FLOW, HERO_BROWS, RIVAL_FIT, INK_HEAD_OFF]).toEqual([0, 1, 1, 1, 1, 1]);
    expect(def('art.clothWhole')).toBe(CLOTH_WHOLE);   // phone-cloth
    expect(def('art.clothTailored')).toBe(CLOTH_TAILORED);   // cloth-bar
    expect(def('art.closetClothes')).toBe(CLOSET_CLOTHES);   // closet-clothes
    // players-cc0 (owner 2026-12-07, "close the gap" → "Both"): the CC0 face rig and its life, 0 on each = the face before the lane
    expect(def('art.faceRig')).toBe(FACE_RIG); expect(def('art.faceLife')).toBe(FACE_LIFE);
    // lane/cam-impact (owner card 2026-12-03): the upright preset ships OFF (side by side); slow-mo, the buzz, the punch and the kickoff ON
    expect(def('hoops.highCamUprightPreset')).toBe(HSC.HIGH_CAM_UPRIGHT_PRESET); expect(HSC.HIGH_CAM_UPRIGHT_PRESET).toBe(1);
    expect(def('hoops.highCamUprightDistM')).toBe(HSC.HIGH_CAM_UPRIGHT_DIST_M); expect(def('hoops.highCamUprightHeightM')).toBe(HSC.HIGH_CAM_UPRIGHT_HEIGHT_M);
    expect(def('hoops.highCamUprightSideDeg')).toBe(HSC.HIGH_CAM_UPRIGHT_SIDE_DEG); expect(def('hoops.highCamUprightLift')).toBe(HSC.HIGH_CAM_UPRIGHT_LIFT); expect(def('hoops.highCamPunchBoost')).toBe(HSC.HIGH_CAM_PUNCH_BOOST);
    expect(HSC.HIGH_CAM_PUNCH).toBe(0.25);   // the share every other high view keeps; the boost is 1v1's
    expect(def('hoops.kickoffCamClean')).toBe(HSC.KICKOFF_CAM_CLEAN); expect(HSC.KICKOFF_CAM_CLEAN).toBe(2);
    expect(def('hoops.bigPlaySlowMo')).toBe(BIGPLAY.BIG_PLAY_SLOW_MO); expect(BIGPLAY.BIG_PLAY_SLOW_MO).toBe(1);
    expect(def('hoops.bigPlaySlowSec')).toBe(BIGPLAY.BIG_PLAY_SLOW_SEC); expect(def('hoops.bigPlaySlowScale')).toBe(BIGPLAY.BIG_PLAY_SLOW_SCALE);
    expect(def('hoops.bigPlayBuzz')).toBe(BIGPLAY.BIG_PLAY_BUZZ); expect(BIGPLAY.BIG_PLAY_BUZZ).toBe(1);
    expect(def('perf.hoopsShaderWarm')).toBe(HOOPS_SHADER_WARM); expect(HOOPS_SHADER_WARM).toBe(1);
  });

  it('lane/br-edge: the island edge is one switch, its constant in its file, on (a repair)', () => {
    const k = FEEL_KNOB_BY_ID.get('combat.brIslandEdge')!; expect([k.def, k.min, k.max, k.step]).toEqual([1, 0, 1, 1]); expect(k.label).not.toMatch(/'/); expect(k.source).toBe('lib/babylon/adventure/br/edge.ts BR_ISLAND_EDGE');
    expect(readFileSync('lib/babylon/adventure/br/edge.ts', 'utf8')).toMatch(/export const BR_ISLAND_EDGE = 1;/); expect(FEEL_KNOBS.filter((x) => x.id === 'combat.brIslandEdge').length).toBe(1);
  });

  it('lane/touch-2k: the 1v1 touch switches ship ON (owner card v14, 2026-12-03), each 0 the deck before', () => {
    const def = (id: string) => FEEL_KNOB_BY_ID.get(id)!.def;
    expect(def('hoops.retreatScreenRead')).toBe(HOOPS_RETREAT_SCREEN); expect(HOOPS_RETREAT_SCREEN).toBe(1);   // touch only: the pad and keys as before
    expect(def('touch.sprintRing')).toBe(T2K.TOUCH_SPRINT_RING); expect(T2K.TOUCH_SPRINT_RING).toBe(1);
    expect(def('touch.sprintRingK')).toBe(T2K.SPRINT_RING_K); expect(T2K.SPRINT_RING_K).toBe(1.25);
    expect(def('touch.dribbleZone')).toBe(T2K.TOUCH_DRIBBLE_ZONE); expect(T2K.TOUCH_DRIBBLE_ZONE).toBe(1);
    expect(def('touch.dribbleZoneRadiusPx')).toBe(T2K.DRIBBLE_ZONE_RADIUS_PX); expect(T2K.DRIBBLE_ZONE_RADIUS_PX).toBe(40);
    expect(def('touch.layoutSettingsOn')).toBe(T2K.TOUCH_LAYOUT_SETTINGS_ON); expect(T2K.TOUCH_LAYOUT_SETTINGS_ON).toBe(1);
    expect(def('touch.passSwipe')).toBe(T2K.TOUCH_PASS_SWIPE); expect(T2K.TOUCH_PASS_SWIPE).toBe(1);
    expect(def('touch.passSwipePx')).toBe(T2K.PASS_SWIPE_PX); expect(def('touch.passTapMs')).toBe(T2K.PASS_TAP_MS);
    expect(def('hoops.passMarkBoost')).toBe(T2K.PASS_MARK_BOOST); expect(T2K.PASS_MARK_BOOST).toBe(1);
    expect(def('touch.deckContext')).toBe(T2K.TOUCH_DECK_CONTEXT); expect(T2K.TOUCH_DECK_CONTEXT).toBe(1);
    expect(def('touch.wideDiamond')).toBe(T2K.TOUCH_WIDE_DIAMOND); expect(T2K.TOUCH_WIDE_DIAMOND).toBe(1);
  });

  it('lane/ai-defender: the 1v1 rival who defends ships ON (owner 2026-12-04, "Start the next jobs"), each 0 the rival before', () => {
    const def = (id: string) => FEEL_KNOB_BY_ID.get(id)!.def;
    expect(def('hoops.aiRecoverOn')).toBe(AIDEF.AI_RECOVER_ON); expect(AIDEF.AI_RECOVER_ON).toBe(1);
    expect(def('hoops.aiRecover3v3On')).toBe(AIDEF.AI_RECOVER_3V3_ON); expect(AIDEF.AI_RECOVER_3V3_ON).toBe(1);   // 2026-12-25: 3v3 defenders recover too (0 = before)
    expect(def('hoops.aiRecoverBurstX')).toBe(AIDEF.AI_RECOVER_BURST_X); expect(def('hoops.aiRecoverLeadSec')).toBe(AIDEF.AI_RECOVER_LEAD_SEC);
    expect(def('hoops.aiRecoverRookie')).toBe(AIDEF.AI_RECOVER_ROOKIE); expect(AIDEF.AI_RECOVER_ROOKIE).toBe(0);   // ROOKIE as before (the audit)
    expect(def('hoops.aiChaseJumpOn')).toBe(AIDEF.AI_CHASE_JUMP_ON); expect(AIDEF.AI_CHASE_JUMP_ON).toBe(1);
    expect(def('hoops.aiChaseMinLeadSec')).toBe(AIDEF.AI_CHASE_MIN_LEAD_SEC);
    expect(def('hoops.aiBlockLeanM')).toBe(AIDEF.AI_BLOCK_LEAN_M);
    expect(def('hoops.aiCutoffLeadSec')).toBe(AIDEF.AI_CUTOFF_LEAD_SEC);
    expect(def('hoops.aiHabitReadOn')).toBe(AIDEF.AI_HABIT_READ_ON); expect(AIDEF.AI_HABIT_READ_ON).toBe(1);
  });

  it('lane/padright: "right runs right" on every device ships ON (owner card 2026-12-05, "Yes, every device"), 0 = touch only as before', () => {
    const def = (id: string) => FEEL_KNOB_BY_ID.get(id)!.def;
    expect(def('hoops.retreatScreenReadPad')).toBe(HOOPS_RETREAT_SCREEN_PAD); expect(HOOPS_RETREAT_SCREEN_PAD).toBe(1);
    expect(def('hoops.retreatScreenRead')).toBe(1);   // the first switch unchanged: 1 (the pad switch above carries it to every device)
  });

  it('lane/env-sanctuary: the Sanctuary\'s look pass ships ON (owner 2026-12-05, "Worlds first"), each 0 the garden before', () => {
    const def = (id: string) => FEEL_KNOB_BY_ID.get(id)!.def;
    expect(def('art.sanctuaryLight')).toBe(SANCT_ART.SANCTUARY_ART_LIGHT); expect(def('art.sanctuaryGround')).toBe(SANCT_ART.SANCTUARY_ART_GROUND);
    expect(def('art.sanctuaryDressing')).toBe(SANCT_ART.SANCTUARY_ART_DRESSING); expect(def('art.sanctuaryLife')).toBe(SANCT_ART.SANCTUARY_ART_LIFE);
    expect(def('art.sanctuarySound')).toBe(SANCT_ART.SANCTUARY_ART_SOUND);
    expect([SANCT_ART.SANCTUARY_ART_LIGHT, SANCT_ART.SANCTUARY_ART_GROUND, SANCT_ART.SANCTUARY_ART_DRESSING, SANCT_ART.SANCTUARY_ART_LIFE, SANCT_ART.SANCTUARY_ART_SOUND]).toEqual([1, 1, 1, 1, 1]);
    for (const id of ['art.sanctuaryLight', 'art.sanctuaryGround', 'art.sanctuaryDressing', 'art.sanctuaryLife', 'art.sanctuarySound']) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.min, k.max, k.step, k.group]).toEqual([0, 1, 1, 'Art · Sanctuary']);
    }
  });

  it('lane/anim-polish: the animation polish ships ON (owner 2026-12-07, "Animation polish"), each switch 0 = the drawn pose as before', () => {
    const def = (id: string) => FEEL_KNOB_BY_ID.get(id)!.def;
    expect(def('anim.polishFootLock')).toBe(POLISH.POLISH_FOOT_LOCK); expect(POLISH.POLISH_FOOT_LOCK).toBe(1);
    expect(def('anim.polishLook')).toBe(POLISH.POLISH_LOOK); expect(POLISH.POLISH_LOOK).toBe(1);
    expect(def('anim.polishHandBall')).toBe(POLISH.POLISH_HAND_BALL); expect(POLISH.POLISH_HAND_BALL).toBe(1);
    expect(def('anim.polishPhone')).toBe(POLISH.POLISH_PHONE);
    expect(def('anim.polishLockDriftM')).toBe(POLISH.LOCK_DRIFT_M); expect(def('anim.polishCatchSec')).toBe(POLISH.CATCH_SEC);
    expect(def('anim.polishLookYawDeg')).toBe(POLISH.LOOK_YAW_MAX_DEG); expect(def('anim.polishLookSec')).toBe(POLISH.LOOK_TAU_SEC);
    expect(def('anim.polishHandReachM')).toBe(POLISH.HAND_REACH_M);
    expect(def('anim.polishBlend')).toBe(POLISH.POLISH_BLEND); expect(POLISH.POLISH_BLEND).toBe(1); expect(def('anim.polishBlendDegS')).toBe(POLISH.SNAP_EASE_DEG_S);
    for (const k of FEEL_KNOBS.filter((x) => x.id.startsWith('anim.polish'))) expect(k.group).toBe('Anim · polish');
  });

  it('lane/game-shots: shots fit the moment in 1v1 (owner 2026-12-07), the 3v3 behind its own switches (off); each switch 0 = the game before', () => {
    const def = (id: string) => FEEL_KNOB_BY_ID.get(id)!.def;
    expect(def('hoops.shotSelectOn')).toBe(SHOTS.SHOT_SELECT_ON); expect(def('hoops.shotSelect3v3')).toBe(SHOTS.SHOT_SELECT_3V3); expect(SHOTS.SHOT_SELECT_3V3).toBe(1);   // lane/hoops-powers g-3v3shots: shipped on after measuring (docs/FEEL-PANEL.md "hoops-powers"), not relaxed
    expect(def('hoops.shotOddsOn')).toBe(SHOTS.SHOT_ODDS_ON); expect(def('hoops.shotOdds3v3')).toBe(SHOTS.SHOT_ODDS_3V3); expect(SHOTS.SHOT_ODDS_3V3).toBe(0);
    expect(def('hoops.contestBehindK')).toBe(SHOTS.CONTEST_BEHIND_K); expect(def('hoops.contestBiteJump')).toBe(SHOTS.CONTEST_BITE_JUMP);
    expect(def('hoops.runnerMaxM')).toBe(SHOTS.RUNNER_MAX_M);
    expect(def('hoops.shotEntryMatch')).toBe(ENTRY.SHOT_ENTRY_MATCH); expect(def('hoops.shotEntryMax01')).toBe(ENTRY.ENTRY_MAX01); expect(def('hoops.shotEntryFadeMaxSec')).toBe(ENTRY.ENTRY_FADE_MAX_SEC);
    for (const id of ['hoops.shotSelectOn', 'hoops.shotSelect3v3', 'hoops.shotOddsOn', 'hoops.shotOdds3v3', 'hoops.shotEntryMatch']) expect([FEEL_KNOB_BY_ID.get(id)!.min, FEEL_KNOB_BY_ID.get(id)!.max]).toEqual([0, 1]);
    for (const k of FEEL_KNOBS.filter((x) => /^hoops\.(shotSelect|shotOdds|shotEntry|contestBehindK|contestBiteJump|runnerMaxM)/.test(x.id))) expect(k.group).toBe('Hoops · shots');
  });

  it('lane/lang-pass: hud.actionWords is one switch in Hoops · screen, the constant in hudHints, shipped 1 (words only)', () => {
    const k = FEEL_KNOB_BY_ID.get('hud.actionWords')!;
    expect(k).toBeDefined();
    expect([k.min, k.max, k.step, k.def, k.group]).toEqual([0, 1, 1, 1, 'Hoops · screen']);
    expect(k.label).not.toMatch(/'/);
    expect(readFileSync('lib/babylon/ui/hudHints.ts', 'utf8')).toMatch(new RegExp(`export const ACTION_WORDS = ${k.def};`));
    expect(FEEL_KNOBS.filter((x) => x.id === 'hud.actionWords').length).toBe(1);
  });
  it('lane/lang-pass: hoops.heightMinIn is the builder floor, shipped 70 (5ft 10), 72 = the old 6ft 0; the server floor matches', () => {
    const k = FEEL_KNOB_BY_ID.get('hoops.heightMinIn')!;
    expect([k.min, k.max, k.step, k.def, k.group]).toEqual([70, 72, 1, 70, 'Hoops · ratings']);
    expect(k.label).not.toMatch(/'/);
    const src = readFileSync('lib/babylon/hoops/ratings.ts', 'utf8');
    expect(src).toMatch(new RegExp(`export const HEIGHT_MIN_BUILDER_IN = ${k.def};`));
    expect(src).toMatch(new RegExp(`export const HEIGHT_MIN_IN = ${k.min};`));
  });
  it('lane/flick-slices: touch flicks read equal 45° slices, shipped ON (owner card 2026-12-05 21:00 UTC, "Accept ~94%"), 0 = the old slices', () => {
    const def = (id: string) => FEEL_KNOB_BY_ID.get(id)!.def;
    expect(def('touch.flickEqualSlices')).toBe(TOUCH_FLICK_EQUAL_SLICES); expect(TOUCH_FLICK_EQUAL_SLICES).toBe(1);
  });

  it('lane/fx-phone: 3-Point on a phone held to the net splash ships ON (owner card 2026-12-05, "Hold 18"), 0 = today\'s phone look', () => {
    const k = FEEL_KNOB_BY_ID.get('perf.threePointPhoneFxCap')!;
    expect(k.def).toBe(1); expect([k.min, k.max, k.step]).toEqual([0, 1, 1]);
    expect(readFileSync('lib/babylon/modes/ThreePointMode.ts', 'utf8')).toMatch(/export const THREE_POINT_PHONE_FX_CAP = 1;/);
  });

  it('lane/variety-presentation: variety and presentation ship ON but the whole-game tone curve (owner 2026-12-08), each 0 = as before', () => {
    const def = (id: string) => FEEL_KNOB_BY_ID.get(id)!.def;
    expect(def('look.npcBodyVariety')).toBe(NPC_BODY_VARIETY); expect(def('look.npcAccessoryVariety')).toBe(NPC_ACCESSORY_VARIETY);
    expect(def('look.npcShoeVariety')).toBe(NPC_SHOE_VARIETY); expect(def('look.gameSweat')).toBe(GAME_SWEAT); expect(def('look.gameSweatFullMin')).toBe(GAME_SWEAT_FULL_MIN);
    expect(def('pres.introCloseUp')).toBe(INTRO_CLOSE_UP); expect(def('pres.celebrateCam')).toBe(CELEBRATE_CAM); expect(def('pres.dof')).toBe(PRES_DOF);
    expect(def('pres.broadcastGrade')).toBe(BROADCAST_GRADE); expect(def('pres.broadcastTonemap')).toBe(BROADCAST_TONEMAP);
    // the shipped values: the body build desktop/TV only (1), the pieces desktop/TV (1), shoes everywhere, sweat everywhere (2), the
    // close-up, the celebration (phones too), the blur and the grade on; the tone curve OFF for the owner's eye
    expect([NPC_BODY_VARIETY, NPC_ACCESSORY_VARIETY, NPC_SHOE_VARIETY, GAME_SWEAT, INTRO_CLOSE_UP, CELEBRATE_CAM, PRES_DOF, BROADCAST_GRADE, BROADCAST_TONEMAP]).toEqual([1, 1, 1, 2, 1, 2, 1, 1, 0]);
    // every one of them can go back to 0 = as before
    for (const id of ['look.npcBodyVariety', 'look.npcAccessoryVariety', 'look.npcShoeVariety', 'look.gameSweat', 'pres.introCloseUp', 'pres.celebrateCam', 'pres.dof', 'pres.broadcastGrade', 'pres.broadcastTonemap']) {
      expect(FEEL_KNOB_BY_ID.get(id)!.min, id).toBe(0);
    }
  });

  it('lane/env-bake: the baked light and area reflections ship on every tier (owner pick 2026-12-07, "Baked light + shadow"), 0 = today', () => {
    for (const [id, name] of [['art.bakeAo', 'ART_BAKE_AO'], ['art.bakeReflect', 'ART_BAKE_REFLECT']] as const) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.def, k.min, k.max, k.step, k.group]).toEqual([2, 0, 2, 1, 'Art · bake']);
      expect(readFileSync('lib/babylon/scene/artBakePlan.ts', 'utf8')).toMatch(new RegExp(`export const ${name} = 2;`));
    }
  });

  it('lane/env-bake (measured pass, 2026-12-14): the Sanctuary keeps its own gate, shipped off until a re-bake; 0 = the garden as before', () => {
    const k = FEEL_KNOB_BY_ID.get('art.bakeSanctuary')!;
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([0, 0, 2, 1, 'Art · bake']);
    expect(readFileSync('lib/babylon/scene/artBakePlan.ts', 'utf8')).toMatch(/export const ART_BAKE_SANCTUARY = 0;/);
  });

  it('lane/env-scale: the horizon, grass, decals, scenery LOD and occlusion switches (0 = the world as before); horizon and grass ship 1 (desktop and TV), the rest 0', () => {
    const src = readFileSync('lib/babylon/scene/envScaleKnobs.ts', 'utf8');
    for (const [id, name] of [['art.envHorizon', 'ENV_HORIZON'], ['art.envFoliage', 'ENV_FOLIAGE'], ['art.envDecals', 'ENV_DECALS'], ['art.envLod', 'ENV_LOD'], ['art.envOcclusion', 'ENV_OCCLUSION']] as const) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.min, k.max, k.step, k.group], id).toEqual([0, 2, 1, 'Art · scale']);
      expect(src, id).toMatch(new RegExp(`export const ${name} = ${k.def};`));
    }
    // shipped as measured (docs/FEEL-PANEL.md env-scale): never 2, so no phone row moves
    expect(['art.envHorizon', 'art.envFoliage', 'art.envDecals', 'art.envLod', 'art.envOcclusion'].map((id) => FEEL_KNOB_BY_ID.get(id)!.def)).toEqual([1, 1, 0, 0, 0]);
  });

  it('lane/game-ai-teams: smarter teams — the habit read, the spacing and the cuts are registered with their constants, each switch 0 = today', () => {
    const def = (id: string) => FEEL_KNOB_BY_ID.get(id)!.def;
    expect(def('hoops.rivalHabitOn')).toBe(HABIT.RIVAL_HABIT_ON);
    expect(def('hoops.rivalHabitK')).toBe(HABIT.RIVAL_HABIT_K);
    expect(def('hoops.rivalHabitSagM')).toBe(HABIT.RIVAL_HABIT_SAG_M);
    expect(def('hoops.rivalHabitCrowdM')).toBe(HABIT.RIVAL_HABIT_CROWD_M);
    expect(def('hoops.teamSpacingOn')).toBe(OFFBALL.TEAM_SPACING_ON);
    expect(def('hoops.teamSpaceRadiusM')).toBe(OFFBALL.TEAM_SPACE_RADIUS_M);
    expect(def('hoops.teamCutsOn')).toBe(OFFBALL.TEAM_CUTS_ON);
    expect(HABIT.RIVAL_HABIT_SAG_M).toBeGreaterThan(HABIT.RIVAL_HABIT_CROWD_M);
    for (const id of ['hoops.rivalHabitOn', 'hoops.teamSpacingOn', 'hoops.teamCutsOn']) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.min, k.max, k.step, k.group]).toEqual([0, 1, 1, 'Hoops · smarter teams']);
    }
  });

  it('lane/hoops-online: Side by Side and Last Form Standing ship ON, pickup games ship OFF (public matchmaking waits for the owner); each 0 = today', () => {
    const def = (id: string) => FEEL_KNOB_BY_ID.get(id)!.def;
    expect(def('hoops.sideBySide')).toBe(SIDE_BY_SIDE_ON); expect(SIDE_BY_SIDE_ON).toBe(1);
    expect(def('hoops.sbsShotClockSec')).toBe(HUMAN_SHOT_CLOCK_SEC);
    expect(def('hoops.lastFormOn')).toBe(LAST_FORM_ON); expect(LAST_FORM_ON).toBe(1);
    expect(def('net.quickMatch')).toBe(NET_QUICK_MATCH); expect(NET_QUICK_MATCH).toBe(0);
    expect(def('net.predictLocal')).toBe(NET_PREDICT_LOCAL); expect(NET_PREDICT_LOCAL).toBe(0);   // the prediction prototype: off
    expect(def('net.predictMaxM')).toBe(NET_PREDICT_MAX_M);
    for (const id of ['hoops.sideBySide', 'hoops.lastFormOn', 'net.quickMatch']) expect([FEEL_KNOB_BY_ID.get(id)!.min, FEEL_KNOB_BY_ID.get(id)!.max, FEEL_KNOB_BY_ID.get(id)!.step]).toEqual([0, 1, 1]);
  });
  it('lane/city-shell: the city shell ships ON for the unlisted /play/city only (owner card 2026-12-08), streaming on; 0 = the coming-soon card', () => {
    for (const id of ['city.shellOn', 'city.streamOn', 'city.phoneParkQuiet']) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect(k.def, id).toBe(1); expect([k.min, k.max, k.step], id).toEqual([0, 1, 1]); expect(k.group, id).toBe('City · shell');
    }
    const ui = readFileSync('lib/adventure/city/cityUi.ts', 'utf8');
    expect(ui).toMatch(/export const CITY_SHELL_ON = 1;/); expect(ui).toMatch(/export const CITY_STREAM_ON = 1;/); expect(ui).toMatch(/export const CITY_PHONE_PARK_QUIET = 1;/);
  });
  it('lane/city-c2: the doors, the dark arches, the ways back and the party seat are switches in their own group; 0 = the C1 shell', () => {
    const ids = ['city.doorsHoops', 'city.doorsStory', 'city.darkArches', 'city.returnExits', 'city.partySeat', 'city.playChip'];
    for (const id of ids) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.min, k.max, k.step, k.group], id).toEqual([0, 1, 1, 'City · doors']);
      expect(k.label, id).not.toMatch(/'/);
    }
    const ui = readFileSync('lib/adventure/city/cityUi.ts', 'utf8');
    for (const [id, name] of [['city.doorsHoops', 'CITY_DOORS_HOOPS'], ['city.doorsStory', 'CITY_DOORS_STORY'], ['city.darkArches', 'CITY_DARK_ARCHES'], ['city.returnExits', 'CITY_RETURN_EXITS'], ['city.partySeat', 'CITY_PARTY_SEAT'], ['city.playChip', 'CITY_PLAY_CHIP']] as const) {
      expect(ui, id).toMatch(new RegExp(`export const ${name} = ${FEEL_KNOB_BY_ID.get(id)!.def};`));
    }
  });
  it('lane/city-c3: the real services are one switch in its own group, its constant in cityUi; 0 = C2\'s city', () => {
    const k = FEEL_KNOB_BY_ID.get('city.services')!;
    expect([k.min, k.max, k.step, k.group]).toEqual([0, 1, 1, 'City · services']);
    expect(k.label).not.toMatch(/'/);
    const ui = readFileSync('lib/adventure/city/cityUi.ts', 'utf8');
    expect(ui).toMatch(new RegExp(`export const CITY_SERVICES = ${k.def};`));
    // the chip repeats the default so it stays out of every page's bundle; the two never drift
    expect(readFileSync('components/shell/city-back-chip.tsx', 'utf8')).toMatch(new RegExp(`const CITY_SERVICES_DEF = ${k.def};`));
  });
  it('lane/city-c4b: the cards, the Nexus and the promos are three switches in their own group, constants in cityUi; 0 = the city before', () => {
    const ui = readFileSync('lib/adventure/city/cityUi.ts', 'utf8');
    for (const [id, name] of [['city.cards', 'CITY_CARDS'], ['city.nexus', 'CITY_NEXUS'], ['city.promos', 'CITY_PROMOS']] as const) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.min, k.max, k.step, k.group], id).toEqual([0, 1, 1, 'City · cards and Nexus']);
      expect(k.label, id).not.toMatch(/'/);
      expect(ui, id).toMatch(new RegExp(`export const ${name} = ${k.def};`));
    }
  });
  it('lane/city-c4a: the arts and their rooms are two switches in their own group, constants in cityUi; both 1, measured inside the city row (lane/city-flip)', () => {
    const ui = readFileSync('lib/adventure/city/cityUi.ts', 'utf8');
    for (const [id, name] of [['city.arts', 'CITY_ARTS'], ['city.artsRooms', 'CITY_ARTS_ROOMS']] as const) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.min, k.max, k.step, k.group], id).toEqual([0, 1, 1, 'City · arts']);
      expect(k.label, id).not.toMatch(/'/);
      expect(ui, id).toMatch(new RegExp(`export const ${name} = ${k.def};`));
    }
  });
  it('lane/city-cull: the Venice cull is one switch in the shell group, its constant in cityVeniceCull, ON (measured inside the city row)', () => {
    const k = FEEL_KNOB_BY_ID.get('city.veniceCull')!;
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([1, 0, 1, 1, 'City · shell']);
    expect(k.label).not.toMatch(/'/);
    expect(readFileSync('lib/adventure/city/cityVeniceCull.ts', 'utf8')).toMatch(new RegExp(`export const CITY_VENICE_CULL = ${k.def};`));
  });
  it('lane/city-cull: the Venice one-mesh sets are one switch in the shell group, its constant in cityVeniceCull, ON (measured inside the city row)', () => {
    const k = FEEL_KNOB_BY_ID.get('city.veniceBatch')!;
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([1, 0, 1, 1, 'City · shell']);
    expect(k.label).not.toMatch(/'/);
    expect(k.hint).not.toMatch(/'/);
    expect(readFileSync('lib/adventure/city/cityVeniceCull.ts', 'utf8')).toMatch(new RegExp(`export const CITY_VENICE_BATCH = ${k.def};`));
  });
  it('lane/city-c5: the sports places and their rooms are two switches in their own group, constants in cityUi; both 1, measured inside the city row (lane/city-flip)', () => {
    const ui = readFileSync('lib/adventure/city/cityUi.ts', 'utf8');
    for (const [id, name] of [['city.sports', 'CITY_SPORTS'], ['city.sportsRooms', 'CITY_SPORTS_ROOMS']] as const) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.min, k.max, k.step, k.group], id).toEqual([0, 1, 1, 'City · sports']);
      expect(k.label, id).not.toMatch(/'/);
      expect(ui, id).toMatch(new RegExp(`export const ${name} = ${k.def};`));
    }
  });
  it('lane/city-c8: the city life (phase 8, Life I: people) is two switches in their own group, constants in cityUi; city.lifeNpcs ships 1 (measured inside the city row)', () => {
    const ui = readFileSync('lib/adventure/city/cityUi.ts', 'utf8');
    for (const [id, name] of [['city.lifeNpcs', 'CITY_LIFE_NPCS'], ['city.lifePhonePeople', 'CITY_LIFE_PHONE_PEOPLE']] as const) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.min, k.max, k.step, k.group], id).toEqual([0, 1, 1, 'City · life']);
      expect(k.label, id).not.toMatch(/'/);
      expect(ui, id).toMatch(new RegExp(`export const ${name} = ${k.def};`));
    }
  });
  it('lane/city-c9: life II (phase 9: time, routines, weather, vehicles) is four switches in their own group, constants in cityTime', () => {
    const src = readFileSync('lib/adventure/city/cityTime.ts', 'utf8');
    for (const [id, name, max] of [['city.lifeTime', 'CITY_LIFE_TIME', 1], ['city.weather', 'CITY_WEATHER', 4], ['city.vehicles', 'CITY_VEHICLES', 1], ['city.lifeSpots', 'CITY_LIFE_SPOTS', 1]] as const) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.min, k.max, k.step, k.group], id).toEqual([0, max, 1, 'City · life II']);
      expect(k.label, id).not.toMatch(/'/);
      expect(src, id).toMatch(new RegExp(`export const ${name} = ${k.def};`));
    }
  });
  it('lane/city-c10: Together (phase 10) is one switch in its own group, constant in cityPresence, shipped 0 (the owner redeploys netd first)', () => {
    const src = readFileSync('lib/adventure/city/cityPresence.ts', 'utf8');
    const k = FEEL_KNOB_BY_ID.get('city.presence')!;
    expect([k.min, k.max, k.step, k.group, k.def]).toEqual([0, 1, 1, 'City · together', 0]);
    expect(k.label).not.toMatch(/'/);
    expect(src).toMatch(new RegExp(`export const CITY_PRESENCE = ${k.def};`));
  });
  it('lane/made-mp: multiplayer made games (§4e) are two switches in their own group, constants beside their reads, both shipped 0 (built dark)', () => {
    for (const [id, file, name] of [['made.testPad', 'lib/nexus-studio/madeKnobs.ts', 'MADE_TEST_PAD'], ['made.partyRow', 'lib/party/madeRoom.ts', 'MADE_PARTY_ROW']] as const) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.min, k.max, k.step, k.group, k.def], id).toEqual([0, 1, 1, 'Nexus · made games', 0]);
      expect(k.label).not.toMatch(/'/);
      expect(readFileSync(file, 'utf8')).toMatch(new RegExp(`export const ${name} = ${k.def};`));
    }
  });
  it('lane/hoops-sound: the court music and the booth are registered with their constants, both switches ON, each 0 = today', () => {
    const def = (id: string) => FEEL_KNOB_BY_ID.get(id)!.def;
    expect(def('hoops.courtMusicOn')).toBe(MOOD.COURT_MUSIC_ON); expect(MOOD.COURT_MUSIC_ON).toBe(1);
    expect(def('hoops.courtMusicDb')).toBe(MOOD.COURT_MUSIC_DB);
    expect(def('hoops.courtMusicMomentDb')).toBe(MOOD.COURT_MUSIC_MOMENT_DB);
    expect(def('hoops.pbpOn')).toBe(PBP.PBP_ON); expect(PBP.PBP_ON).toBe(1);
    expect(def('hoops.pbpNoRepeatPoss')).toBe(PBP.PBP_NO_REPEAT_POSS);
    for (const id of ['hoops.courtMusicOn', 'hoops.pbpOn']) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.min, k.max, k.step, k.group], id).toEqual([0, 1, 1, 'Hoops · sound']);
    }
    for (const id of ['hoops.courtMusicOn', 'hoops.courtMusicDb', 'hoops.courtMusicMomentDb', 'hoops.pbpOn', 'hoops.pbpNoRepeatPoss']) expect(FEEL_KNOB_BY_ID.get(id)!.label, id).not.toMatch(/'/);
  });

  it('lane/env-restore: the worlds\' life level is registered with its constants and ships OFF (0 = every world as today)', () => {
    const def = (id: string) => FEEL_KNOB_BY_ID.get(id)?.def;
    expect(def('world.lifeOn')).toBe(LIFE.WORLD_LIFE_ON);
    expect(def('world.coreByStory')).toBe(LIFE.WORLD_CORE_BY_STORY);
    expect(def('world.drainSaturation')).toBe(LIFE.WORLD_DRAIN_SATURATION);
    expect(def('world.drainCool')).toBe(LIFE.WORLD_DRAIN_COOL);
    expect(def('world.drainPeople')).toBe(LIFE.WORLD_DRAIN_PEOPLE);
    expect(def('world.drainSound')).toBe(LIFE.WORLD_DRAIN_SOUND);
    expect(def('world.lifeEaseSec')).toBe(LIFE.WORLD_LIFE_EASE_SEC);
    expect([LIFE.WORLD_LIFE_ON, LIFE.WORLD_CORE_BY_STORY]).toEqual([0, 0]);
    for (const k of FEEL_KNOBS.filter((x) => x.group === 'World · life')) expect(k.label, k.id).not.toMatch(/'/);
  });

  it('lane/env-weather: the weather, the hour, and the beds ship 0 (today), the gathering storm 1 (2026-12-30); the rain and wet-ground switches reach phones and act only in rain', () => {
    const src = readFileSync('lib/envWeather/plan.ts', 'utf8');
    const rows: Array<[string, string, number, number]> = [
      ['env.weatherWorld1', 'ENV_WEATHER_WORLD1', 0, 4], ['env.weatherVenice', 'ENV_WEATHER_VENICE', 0, 4], ['env.weatherSanctuary', 'ENV_WEATHER_SANCTUARY', 0, 4],
      ['env.timeOfDay', 'ENV_TIME_OF_DAY', 0, 3], ['env.rainFx', 'ENV_RAIN_FX', 1, 2], ['env.wetGround', 'ENV_WET_GROUND', 2, 2],
      ['env.ambientBeds', 'ENV_AMBIENT_BEDS', 0, 1], ['env.storyStorm', 'ENV_STORY_STORM', 1, 1],
    ];
    for (const [id, name, def, max] of rows) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.def, k.min, k.max, k.step, k.group], id).toEqual([def, 0, max, 1, 'Env · weather']);
      expect(src, id).toMatch(new RegExp(`export const ${name} = ${def};`));
    }
  });

  it('lane/hoops-powers: forms, evolutions and rule cards — the catalogue is the module constants; 0 is the game before', async () => {
    const EVO = await import('@/lib/babylon/hoops/evolutions');
    const RC = await import('@/lib/babylon/hoops/ruleCards');
    const def = (id: string) => FEEL_KNOB_BY_ID.get(id)!.def;
    expect(def('hoops.evoOn')).toBe(EVO.EVO_ON); expect(def('hoops.evoSec')).toBe(EVO.EVO_SEC); expect(def('hoops.evoChargeK')).toBe(EVO.EVO_CHARGE_K);
    expect(def('hoops.evoAiOn')).toBe(EVO.EVO_AI_ON); expect(def('hoops.evoFormK')).toBe(EVO.EVO_FORM_K); expect(def('hoops.evoPowerK')).toBe(EVO.EVO_POWER_K);
    expect(def('hoops.ruleCardsOn')).toBe(RC.RULE_CARDS_ON);
    expect(def('hoops.evoRallyK')).toBe(EVO.EVO_RALLY_K);
    expect(EVO.EVO_SEC).toBeGreaterThanOrEqual(20); expect(EVO.EVO_SEC).toBeLessThanOrEqual(30);   // the brief: about 20–30 s
    for (const id of ['hoops.evoOn', 'hoops.evoAiOn', 'hoops.ruleCardsOn']) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.min, k.max, k.step, k.group], id).toEqual([0, 1, 1, 'Hoops · evolutions']);
    }
    for (const id of ['hoops.evoOn', 'hoops.evoSec', 'hoops.evoChargeK', 'hoops.evoAiOn', 'hoops.evoFormK', 'hoops.evoPowerK', 'hoops.evoRallyK', 'hoops.ruleCardsOn']) expect(FEEL_KNOB_BY_ID.get(id)!.label, id).not.toMatch(/'/);
  });

  it('lane/hoops-anim: the layup guide hand (keyed and IK), the moving net and the pop guard are registered with their constants; each 0 = today', () => {
    const k = (id: string) => FEEL_KNOB_BY_ID.get(id)!;
    expect([k('anim.layupGuideOn').def, k('anim.layupGuideOn').min, k('anim.layupGuideOn').max, k('anim.layupGuideOn').step]).toEqual([1, 0, 1, 1]);
    expect([k('hoops.movingNet').def, k('hoops.movingNet').min, k('hoops.movingNet').max, k('hoops.movingNet').step]).toEqual([1, 0, 2, 1]);
    expect([k('anim.popGuard').def, k('anim.popGuard').min, k('anim.popGuard').max, k('anim.popGuard').step]).toEqual([0, 0, 1, 1]);   // ships off (the owner's eye)
    expect(k('anim.popGuardHz').def).toBe(24);
    expect(k('anim.finishGuideM').def).toBe(POLISH.FINISH_REACH_M); expect(POLISH.FINISH_REACH_M).toBe(0.95);
    for (const id of ['anim.layupGuideOn', 'hoops.movingNet', 'anim.popGuard', 'anim.popGuardHz', 'anim.finishGuideM']) expect(k(id).group, id).toBe('Anim · hoops');
    expect([k('anim.wholeDunkOn').def, k('anim.wholeDunkOn').min, k('anim.wholeDunkOn').max, k('anim.wholeDunkOn').step]).toEqual([1, 0, 1, 1]);   // lane/motion-dunks: on (the owner's yes, 2026-12-26)
    expect([k('anim.spinBodyOn').def, k('anim.spinBodyOn').min, k('anim.spinBodyOn').max, k('anim.spinBodyOn').step, k('anim.spinBodyOn').group]).toEqual([0, 0, 1, 1, 'Anim · hoops']);   // lane/motion-dunks: ships off (the owner's eye)
    expect([k('anim.wholeScoopOn').def, k('anim.wholeScoopOn').min, k('anim.wholeScoopOn').max, k('anim.wholeScoopOn').step, k('anim.wholeScoopOn').group]).toEqual([1, 0, 1, 1, 'Anim · hoops']);   // lane/motion-dunks: ships off (the owner's eye)
    expect([k('anim.wholeLobScoopOn').def, k('anim.wholeLobScoopOn').min, k('anim.wholeLobScoopOn').max, k('anim.wholeLobScoopOn').step, k('anim.wholeLobScoopOn').group]).toEqual([0, 0, 1, 1, 'Anim · hoops']);   // lane/motion-dunks: ships off (the owner decides on the film)
    expect([k('anim.wholeAutOn').def, k('anim.wholeAutOn').min, k('anim.wholeAutOn').max, k('anim.wholeAutOn').step, k('anim.wholeAutOn').group]).toEqual([0, 0, 1, 1, 'Anim · hoops']);   // lane/motion-dunks: ships off (the owner decides on the film)
    expect([k('anim.plantHandBackOn').def, k('anim.plantHandBackOn').min, k('anim.plantHandBackOn').max, k('anim.plantHandBackOn').step, k('anim.plantHandBackOn').group]).toEqual([1, 0, 1, 1, 'Anim · transitions']);   // on: the owner, "Yes to the picks", 2026-12-29
    expect([k('dunk.glassClearOn').def, k('dunk.glassClearOn').min, k('dunk.glassClearOn').max, k('dunk.glassClearOn').step, k('dunk.glassClearOn').group]).toEqual([1, 0, 1, 1, 'Dunk · lobs']);   // lane/motion-dunks: on, a plain fix
    expect([k('anim.captureMovesOn').def, k('anim.captureMovesOn').min, k('anim.captureMovesOn').max, k('anim.captureMovesOn').step, k('anim.captureMovesOn').group]).toEqual([0, 0, 2, 1, 'Anim · hoops']);   // lane/motion-bar: ships off (the owner's eye)
    expect([k('anim.polishCarryOn').def, k('anim.polishCarryOn').min, k('anim.polishCarryOn').max, k('anim.polishCarryOn').step, k('anim.polishCarryOn').group]).toEqual([1, 0, 1, 1, 'Anim · polish']);
    expect([k('anim.polishLand').def, k('anim.polishLand').min, k('anim.polishLand').max, k('anim.polishLand').step, k('anim.polishLand').group]).toEqual([1, 0, 1, 1, 'Anim · polish']);   // lane/motion-dunks: ships off
    expect([k('anim.steadyPassOn').def, k('anim.steadyPassOn').max, k('anim.steadyPassOn').step]).toEqual([STEADY_PASS_ON, 1, 1]);   // lane/hoops-steps-2
    expect([k('anim.polishKnee').def, k('anim.polishKnee').min, k('anim.polishKnee').max, k('anim.polishKnee').step, k('anim.polishKnee').group]).toEqual([1, 0, 1, 1, 'Anim · polish']);   // lane/motion-dunks: ships off
    expect([k('anim.cleanClipsOn').def, k('anim.cleanClipsOn').min, k('anim.cleanClipsOn').max, k('anim.cleanClipsOn').step, k('anim.cleanClipsOn').group]).toEqual([1, 0, 1, 1, 'Anim · hoops']);   // lane/motion-bar: ships off
    expect(readFileSync('lib/babylon/anim/authored/basketball.ts', 'utf8')).toMatch(/export const LAYUP_GUIDE_ON = 1;/);
    expect(readFileSync('lib/babylon/hoops/courtPhysical.ts', 'utf8')).toMatch(/export const MOVING_NET = 1;/);
    const fix = readFileSync('lib/babylon/anim/hoopsAnimFix.ts', 'utf8');
    expect(fix).toMatch(/export const POP_GUARD = 0;/); expect(fix).toMatch(/export const GUARD_HZ = 24;/);
  });

  it('lane/phone-skin2048: phones wear the 2048 KTX2 skin map behind art.phoneSkin2048, registered with its constant (0 = the 1024 JPEG)', () => {
    const k = FEEL_KNOB_BY_ID.get('art.phoneSkin2048')!;
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([PHONE_SKIN_2048, 0, 1, 1, 'Render · edges']);
    expect(readFileSync('lib/babylon/core/phoneSkinMap.ts', 'utf8')).toMatch(new RegExp(`export const PHONE_SKIN_2048 = ${PHONE_SKIN_2048};`));
  });

  it('lane/finish-p9: Play here and the touch gizmo are registered with their constants and ship OFF (0 = today\'s Studio)', async () => {
    const P9 = await import('@/lib/nexus-studio/playHere');
    const k = (id: string) => FEEL_KNOB_BY_ID.get(id)!;
    expect(k('studio.playHere').def).toBe(P9.STUDIO_PLAY_HERE);
    expect(k('studio.touchGizmo').def).toBe(P9.STUDIO_TOUCH_GIZMO);
    expect([P9.STUDIO_PLAY_HERE, P9.STUDIO_TOUCH_GIZMO]).toEqual([0, 0]);
    for (const id of ['studio.playHere', 'studio.touchGizmo']) {
      expect([k(id).min, k(id).max, k(id).step, k(id).group], id).toEqual([0, 1, 1, 'Studio · play']);
      expect(k(id).label, id).not.toMatch(/'/);
    }
  });

  it('every row is well formed: unique `<area>.<camelName>` id, min ≤ default ≤ max, the default on the step grid, a source', () => {
    expect(new Set(FEEL_KNOBS.map((k) => k.id)).size).toBe(FEEL_KNOBS.length);
    for (const k of FEEL_KNOBS) {
      expect(k.id, k.id).toMatch(/^[a-z][a-zA-Z0-9]*\.[a-z][a-zA-Z0-9]*$/);
      expect(k.min, k.id).toBeLessThan(k.max);
      expect(k.def, k.id).toBeGreaterThanOrEqual(k.min);
      expect(k.def, k.id).toBeLessThanOrEqual(k.max);
      expect(k.step, k.id).toBeGreaterThan(0);
      expect(clampKnob(k, k.def), k.id).toBe(k.def);
      expect(k.source, k.id).toMatch(/^lib\/\S+\.ts [A-Z][A-Z0-9_]+$/);
      expect(k.label.length, k.id).toBeGreaterThan(0);
    }
  });

  it('each row\'s `source` names a real file that exports that constant', () => {
    for (const k of FEEL_KNOBS) {
      const [file, name] = k.source.split(' ');
      expect(readFileSync(file, 'utf8'), k.id).toMatch(new RegExp(`export const ${name} = `));
    }
  });

  it('every knob is read through feel() somewhere in lib/, and every feel(\'…\') read names a registered knob', () => {
    const reads = new Set<string>();
    for (const f of tsFiles('lib')) {
      for (const m of readFileSync(f, 'utf8').matchAll(/\bfeel\('([^']+)'/g)) reads.add(m[1]);
    }
    for (const k of FEEL_KNOBS) expect(reads.has(k.id), `${k.id} is never read`).toBe(true);
    for (const id of reads) expect(FEEL_KNOB_BY_ID.has(id), `feel('${id}') is not in the catalogue`).toBe(true);
  });

  it('clampKnob: finite numbers only, inside the bounds, on the grid', () => {
    const k = FEEL_KNOB_BY_ID.get('hoops.aiHandRangeM')!;
    expect(clampKnob(k, 2.43)).toBe(2.45);
    expect(clampKnob(k, -1)).toBe(k.min);
    expect(clampKnob(k, 1e9)).toBe(k.max);
    expect(clampKnob(k, Number.POSITIVE_INFINITY)).toBeNull();
    expect(clampKnob(k, '3')).toBeNull();
    expect(stepDecimals(0.05)).toBe(2);
    expect(stepDecimals(0.001)).toBe(3);
    expect(stepDecimals(1)).toBe(0);
  });
  it('lane/finish-p6: the care loop (phase 6) — the trim, the answer, its sound and growth that shows ship ON, the drill OFF; each 0 = the garden before', () => {
    const def = (id: string) => FEEL_KNOB_BY_ID.get(id)!.def;
    expect(def('sanctuary.bodyTrimOn')).toBe(SANCT_P6.SANCTUARY_BODY_TRIM_ON); expect(SANCT_P6.SANCTUARY_BODY_TRIM_ON).toBe(1);
    expect(def('sanctuary.careAnswerOn')).toBe(SANCT_ANSWER.SANCTUARY_CARE_ANSWER_ON); expect(SANCT_ANSWER.SANCTUARY_CARE_ANSWER_ON).toBe(1);
    expect(def('sanctuary.careTurnRate')).toBe(SANCT_ANSWER.CARE_TURN_RATE); expect(SANCT_ANSWER.CARE_TURN_RATE).toBe(12);
    expect(def('sanctuary.careSoundOn')).toBe(SANCT_SOUND.SANCTUARY_CARE_SOUND_ON); expect(SANCT_SOUND.SANCTUARY_CARE_SOUND_ON).toBe(1);
    expect(def('sanctuary.careSoundLevel')).toBe(SANCT_SOUND.CARE_SOUND_LEVEL); expect(SANCT_SOUND.CARE_SOUND_LEVEL).toBe(1);
    expect(def('sanctuary.growthShowOn')).toBe(SANCT_SHOW.SANCTUARY_GROWTH_SHOW_ON); expect(SANCT_SHOW.SANCTUARY_GROWTH_SHOW_ON).toBe(1);
    expect(def('sanctuary.trainOn')).toBe(SANCT_P6.SANCTUARY_TRAIN_ON); expect(SANCT_P6.SANCTUARY_TRAIN_ON).toBe(1);   // the owner's: it trains the partner (owner call 12, 2026-12-15: on)
    for (const id of ['sanctuary.bodyTrimOn', 'sanctuary.careAnswerOn', 'sanctuary.careSoundOn', 'sanctuary.growthShowOn', 'sanctuary.trainOn']) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.min, k.max, k.step, k.group]).toEqual([0, 1, 1, 'Sanctuary']);
    }
    // the owner's switches this lane must not move (OWNER-DECISIONS 2026-11-25, 2026-12-01; PLAN-FINISH phase 6 "Unchanged")
    // lane/sanctuary-finish 2026-12-17: sanctuary.exhibitionsOn left this list. The plan ships it ON once measured inside the phone
    // row ("ON only when the bar holds", docs/SANCTUARY-PLAN.md slice 5). It was measured inside and ships 1; its own test is below.
    for (const id of ['sanctuary.alignOn', 'sanctuary.alignLookOn', 'sanctuary.poleGardensOn', 'sanctuary.apexOn']) {
      const k = FEEL_KNOB_BY_ID.get(id);
      if (k) expect(k.def, id).toBe(0);
    }
  });
  it('lane/sanctuary-finish: the Garden run (slice 5) and the Coast and story doors (slice 7) are three switches in group Sanctuary, their constants the defaults', () => {
    const def = (id: string) => FEEL_KNOB_BY_ID.get(id)!.def;
    expect(def('sanctuary.exhibitionsOn')).toBe(SANCT_RACE.SANCTUARY_EXHIBITIONS_ON); expect(SANCT_RACE.SANCTUARY_EXHIBITIONS_ON).toBe(1);   // measured inside the row, 2026-12-17
    expect(def('sanctuary.coastDoorOn')).toBe(SANCT_DOOR.SANCTUARY_COAST_DOOR_ON);
    expect(def('sanctuary.storyDoorOn')).toBe(SANCT_DOOR.SANCTUARY_STORY_DOOR_ON);
    for (const id of ['sanctuary.exhibitionsOn', 'sanctuary.coastDoorOn', 'sanctuary.storyDoorOn']) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.min, k.max, k.step, k.group], id).toEqual([0, 1, 1, 'Sanctuary']);
      expect([0, 1], id).toContain(k.def);
      expect(k.label, id).not.toMatch(/'/);
      expect(FEEL_KNOBS.filter((x) => x.id === id).length, id).toBe(1);
    }
  });


  it('lane/city-c6: the edges, their rooms and Highpine are three switches in their own group, constants in cityUi; 0 or 1 as measured', () => {
    const ui = readFileSync('lib/adventure/city/cityUi.ts', 'utf8');
    for (const [id, name] of [['city.edges', 'CITY_EDGES'], ['city.edgesRooms', 'CITY_EDGES_ROOMS'], ['city.edgesHighpine', 'CITY_EDGES_HIGHPINE']] as const) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect(k, id).toBeDefined();
      expect([k.min, k.max, k.step, k.group], id).toEqual([0, 1, 1, 'City · edges']);
      expect([0, 1], id).toContain(k.def);
      expect(k.label, id).not.toMatch(/'/);
      expect(ui, id).toMatch(new RegExp(`export const ${name} = ${k.def};`));
    }
    expect(FEEL_KNOBS.filter((k) => k.id.startsWith('city.edges')).length).toBe(3);   // unique ids
  });

  it('lane/city-c7: drained to restored and Stormside are two switches in their own group, constants in cityRestoreLinks; restore 1 (measured), stormside 1 (the owner, card c-storm)', () => {
    const src = readFileSync('lib/adventure/city/cityRestoreLinks.ts', 'utf8');
    for (const [id, name] of [['city.restore', 'CITY_RESTORE'], ['city.stormside', 'CITY_STORMSIDE']] as const) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.min, k.max, k.step, k.group], id).toEqual([0, 1, 1, 'City · restore']);
      expect(k.label, id).not.toMatch(/'/);
      expect(src, id).toMatch(new RegExp(`export const ${name} = ${k.def};`));
    }
    // lane/city-finish: stormside 1, the owner's card c-storm (2026-12-17)
    expect([FEEL_KNOB_BY_ID.get('city.restore')!.def, FEEL_KNOB_BY_ID.get('city.stormside')!.def]).toEqual([1, 1]);
  });
  it('lane/city-finish: the far mesh trim is one switch in the shell group, its constant in cityFarTrim, ON (the same picture, pixel for pixel)', () => {
    const k = FEEL_KNOB_BY_ID.get('city.farTrim')!;
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([1, 0, 1, 1, 'City · shell']);
    expect(k.label).not.toMatch(/'/);
    expect(k.hint).not.toMatch(/'/);
    expect(readFileSync('lib/adventure/city/cityFarTrim.ts', 'utf8')).toMatch(new RegExp(`export const CITY_FAR_TRIM = ${k.def};`));
  });
  it('lane/city-finish: the house rooms are one switch in the cards and Nexus group, its constant in cityHouseRooms', () => {
    const k = FEEL_KNOB_BY_ID.get('city.houseRooms')!;
    expect([k.min, k.max, k.step, k.group]).toEqual([0, 1, 1, 'City · cards and Nexus']);
    expect([0, 1]).toContain(k.def);
    expect(k.label).not.toMatch(/'/);
    expect(k.hint).not.toMatch(/'/);
    expect(readFileSync('lib/adventure/city/cityHouseRooms.ts', 'utf8')).toMatch(new RegExp(`export const CITY_HOUSE_ROOMS = ${k.def};`));
  });

  it('lane/combat-hud: the bars, the supers and the clip stingers are three switches in their own group, constants in supers.ts; the stingers ship 0', () => {
    for (const [id, v] of [['combat.bars2', COMBAT_HUD.COMBAT_BARS2], ['combat.ultimates', COMBAT_HUD.COMBAT_ULTIMATES], ['combat.clipStingers', COMBAT_HUD.COMBAT_CLIP_STINGERS]] as const) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect(k, id).toBeDefined();
      expect([k.min, k.max, k.step, k.group], id).toEqual([0, 1, 1, 'Combat · bars and supers']);
      expect(k.def, id).toBe(v);
      expect([0, 1], id).toContain(k.def);
      expect(k.label, id).not.toMatch(/'/);
      expect(FEEL_KNOBS.filter((x) => x.id === id).length, id).toBe(1);
    }
    expect(COMBAT_HUD.COMBAT_CLIP_STINGERS).toBe(0);   // no clips ship: the owner adds them (docs/CLIPS.md)
  });

  it('lane/fight-perf: the per-mode supers gate is one knob per gated mode in the same group, defs equal to supers.ts COMBAT_SUPERS_BY_MODE', () => {
    const modes = Object.keys(COMBAT_HUD.COMBAT_SUPERS_KNOB) as (keyof typeof COMBAT_HUD.COMBAT_SUPERS_KNOB)[];
    expect(modes.sort()).toEqual(['adventure', 'adventure_br', 'duel', 'karate', 'karate_vs', 'mixedcombat', 'showdown']);   // lane/fight-b: every fighting mode has its own gate now (was the Duel and Mixed Combat)
    for (const m of modes) {
      const id = COMBAT_HUD.COMBAT_SUPERS_KNOB[m]!;
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect(k, id).toBeDefined();
      expect([k.min, k.max, k.step, k.group], id).toEqual([0, 1, 1, 'Combat · bars and supers']);
      expect(k.def, id).toBe(COMBAT_HUD.COMBAT_SUPERS_BY_MODE[m]);
      expect(k.label, id).not.toMatch(/'/);
      expect(FEEL_KNOBS.filter((x) => x.id === id).length, id).toBe(1);
    }
  });

  it('lane/perf-grade: the Performance Grade is one switch plus one per graded mode, group Performance grade, constants in switches.ts', async () => {
    const src = readFileSync('lib/performance-grade/switches.ts', 'utf8');
    const { PERF_GRADE_MODE_KNOBS } = await import('@/lib/performance-grade/switches');
    const ids = ['perf.grade', ...PERF_GRADE_MODE_KNOBS.map((m) => m.id)];
    expect(FEEL_KNOBS.filter((k) => k.group === 'Performance grade').map((k) => k.id)).toEqual(ids);
    for (const id of ids) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect(k, id).toBeDefined();
      expect([k.min, k.max, k.step], id).toEqual([0, 1, 1]);
      expect(k.label, id).not.toMatch(/'/);
      const name = k.source.split(' ')[1];
      expect(src, id).toMatch(new RegExp(`export const ${name} = ${k.def};`));
    }
    expect(FEEL_KNOB_BY_ID.get('perf.grade')!.def).toBe(1);
  });

  it('lane/story-ch2: Chapter 2 and its grey are two switches in their own group, constants in story/ch2.ts; story.ch2 ships 1 (owner 2026-12-25: "I approve this story"), the grey 1 (measured)', () => {
    const src = readFileSync('lib/babylon/adventure/story/ch2.ts', 'utf8');
    for (const [id, name] of [['story.ch2', 'STORY_CH2'], ['story.ch2Grey', 'STORY_CH2_GREY']] as const) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect(k, id).toBeDefined();
      expect([k.min, k.max, k.step, k.group], id).toEqual([0, 1, 1, 'Story · chapter 2']);
      expect(k.label, id).not.toMatch(/'/);
      expect(src, id).toMatch(new RegExp(`export const ${name} = ${k.def};`));
    }
    expect(FEEL_KNOBS.filter((k) => k.id === 'story.ch2' || k.id === 'story.ch2Grey').length).toBe(2);   // unique ids
    expect([FEEL_KNOB_BY_ID.get('story.ch2')!.def, FEEL_KNOB_BY_ID.get('story.ch2Grey')!.def]).toEqual([1, 1]);
  });

  it('lane/ch2-light: the battle royale storm repair is one switch, its constant in its file, on', () => {
    const k = FEEL_KNOB_BY_ID.get('story.brStormClear')!; expect([k.def, k.min, k.max, k.step]).toEqual([1, 0, 1, 1]); expect(k.label).not.toMatch(/'/); expect(k.source).toBe('lib/babylon/adventure/host/stormClear.ts BR_STORM_CLEAR');
    expect(readFileSync('lib/babylon/adventure/host/stormClear.ts', 'utf8')).toMatch(/export const BR_STORM_CLEAR = 1;/); expect(FEEL_KNOBS.filter((x) => x.id === 'story.brStormClear').length).toBe(1);
  });

  it('lane/rich-nature: the nature set is one switch in Art · models, its constant in its file, shipped off', () => {
    const k = FEEL_KNOB_BY_ID.get('art.natureOne')!, src = readFileSync('lib/babylon/visual/nature/natureOne.ts', 'utf8');
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([0, 0, 1, 1, 'Art · models']); expect(k.label).not.toMatch(/'/);
    expect(src).toMatch(/export const ART_NATURE_ONE = 0;/); expect(k.source).toBe('lib/babylon/visual/nature/natureOne.ts ART_NATURE_ONE');
    expect(FEEL_KNOBS.filter((x) => x.id === 'art.natureOne').length).toBe(1);
  });

  it('lane/rich-street: the street set is one switch in Art · models, its constant in its file, shipped off', () => {
    const k = FEEL_KNOB_BY_ID.get('art.streetOne')!, src = readFileSync('lib/babylon/visual/street/streetOne.ts', 'utf8');
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([0, 0, 1, 1, 'Art · models']); expect(k.label).not.toMatch(/'/);
    expect(src).toMatch(/export const ART_STREET_ONE = 0;/); expect(k.source).toBe('lib/babylon/visual/street/streetOne.ts ART_STREET_ONE');
    expect(FEEL_KNOBS.filter((x) => x.id === 'art.streetOne').length).toBe(1);
  });

  it('lane/rich-city: the rich city is one switch in Art · models, its constant in its file, on since the owner saw it (2026-12-31)', () => {
    const k = FEEL_KNOB_BY_ID.get('art.richCity')!, src = readFileSync('lib/adventure/city/richCity.ts', 'utf8');
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([1, 0, 1, 1, 'Art · models']); expect(k.label).not.toMatch(/'/);
    expect(src).toMatch(/export const ART_RICH_CITY = 1;/); expect(k.source).toBe('lib/adventure/city/richCity.ts ART_RICH_CITY');
    expect(FEEL_KNOBS.filter((x) => x.id === 'art.richCity').length).toBe(1);
  });

  it('lane/monster-bar: the sculpted storm-born are a switch in Art · models, its constant in its file, shipped on', () => {
    const k = FEEL_KNOB_BY_ID.get('art.monsterOne')!, src = readFileSync('lib/babylon/creatures/monsterOne.ts', 'utf8');
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([1, 0, 1, 1, 'Art · models']); expect(k.label).not.toMatch(/'/);
    expect(src).toMatch(/export const ART_MONSTER_ONE = 1;/); expect(k.source).toBe('lib/babylon/creatures/monsterOne.ts ART_MONSTER_ONE');
    expect(FEEL_KNOBS.filter((x) => x.id === 'art.monsterOne').length).toBe(1);
  });

  it('lane/monster-bar: the lock ring under the foe is a switch, its constant in its file, shipped on', () => {
    const k = FEEL_KNOB_BY_ID.get('combat.lockRingLow')!; expect([k.def, k.min, k.max, k.step]).toEqual([1, 0, 1, 1]); expect(k.label).not.toMatch(/'/); expect(k.source).toBe('lib/babylon/adventure/host/lockRing.ts COMBAT_LOCK_RING_LOW');
    expect(readFileSync('lib/babylon/adventure/host/lockRing.ts', 'utf8')).toMatch(/export const COMBAT_LOCK_RING_LOW = 1;/); expect(FEEL_KNOBS.filter((x) => x.id === 'combat.lockRingLow').length).toBe(1);
  });

  it('lane/monster-bar: a foe drawn facing its target is a switch of Chapter 2, shipped on', () => {
    const k = FEEL_KNOB_BY_ID.get('story.foeFacing')!; expect([k.def, k.min, k.max, k.step, k.group]).toEqual([1, 0, 1, 1, 'Story · chapter 2']); expect(k.label).not.toMatch(/'/); expect(k.source).toBe('lib/babylon/adventure/host/foeFacing.ts STORY_FOE_FACING');
    expect(readFileSync('lib/babylon/adventure/host/foeFacing.ts', 'utf8')).toMatch(/export const STORY_FOE_FACING = 1;/); expect(FEEL_KNOBS.filter((x) => x.id === 'story.foeFacing').length).toBe(1);
  });

  it('lane/ch2-light: the fight light and the see-through post and fence are two switches of Chapter 2, constants in their files, on (a repair: the fights went black on a computer)', () => {
    for (const [id, file, name] of [['story.ch2FightLight', 'lib/babylon/adventure/world/ch2/fightLight.ts', 'STORY_CH2_FIGHT_LIGHT'], ['story.seeThrough', 'lib/babylon/adventure/host/seeThrough.ts', 'STORY_SEE_THROUGH']] as const) {
      const k = FEEL_KNOB_BY_ID.get(id)!; expect([k.def, k.min, k.max, k.step, k.group], id).toEqual([1, 0, 1, 1, 'Story · chapter 2']); expect(k.label, id).not.toMatch(/'/); expect(k.source, id).toBe(`${file} ${name}`);
      expect(readFileSync(file, 'utf8'), id).toMatch(new RegExp(`export const ${name} = 1;`)); expect(FEEL_KNOBS.filter((x) => x.id === id).length, id).toBe(1);
    }
  });

  it('lane/models-c: the creature knobs are switches in the Art · models group, constants in their files, each shipped at its measured default', () => {
    const MODELS_C: ReadonlyArray<readonly [string, string, string]> = [
      ['art.creatureBodyV1', 'lib/babylon/adventure/world/creatureBody.ts', 'ART_CREATURE_BODY_V1'],
      ['art.creatureGait', 'lib/sanctuary/gait.ts', 'ART_CREATURE_GAIT'],
      ['art.foeBodiesV1', 'lib/babylon/adventure/world/foeBodies.ts', 'ART_FOE_BODIES_V1'],
      ['art.growthReads', 'lib/sanctuary/face.ts', 'ART_GROWTH_READS'],
    ];
    for (const [id, file, name] of MODELS_C) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect(k, id).toBeDefined();
      expect([k.min, k.max, k.step, k.group], id).toEqual([0, 1, 1, 'Art · models']);
      expect([0, 1], id).toContain(k.def);
      expect(k.label, id).not.toMatch(/'/);
      expect(k.hint, id).not.toMatch(/'/);
      expect(FEEL_KNOBS.filter((x) => x.id === id).length, id).toBe(1);
      expect(readFileSync(file, 'utf8'), id).toMatch(new RegExp(`export const ${name} = ${k.def};`));
    }
    // lane/creature-size: the owner's "Scale up, then on" (2026-12-22); the garden's own look (growthReads) stays off
    expect(MODELS_C.map(([id]) => FEEL_KNOB_BY_ID.get(id)!.def)).toEqual([1, 1, 1, 0]);
  });

  it('lane/models-k: the Kaelor line and the creature loader are switches in the Art · models group, constants in their files', () => {
    const MODELS_K: ReadonlyArray<readonly [string, string, string]> = [
      ['art.kaelorLine', 'lib/sanctuary/kaelorLine.ts', 'ART_KAELOR_LINE'],
      ['art.partnersV2', 'lib/babylon/creatures/creatureLoader.ts', 'ART_PARTNERS_V2'],
    ];
    for (const [id, file, name] of MODELS_K) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect(k, id).toBeDefined();
      expect([k.min, k.max, k.step, k.group], id).toEqual([0, 1, 1, 'Art · models']);
      expect([0, 1], id).toContain(k.def);
      expect(k.label, id).not.toMatch(/'/);
      expect(k.hint, id).not.toMatch(/'/);
      expect(FEEL_KNOBS.filter((x) => x.id === id).length, id).toBe(1);
      expect(readFileSync(file, 'utf8'), id).toMatch(new RegExp(`export const ${name} = ${k.def};`));
    }
  });

  it('lane/perf-carry: crowd.shareVat is one switch in the Crowd group, its constant in crowdStands; ships 1 (measured)', () => {
    const src = readFileSync('lib/babylon/visual/crowd/crowdStands.ts', 'utf8');
    const k = FEEL_KNOB_BY_ID.get('crowd.shareVat')!;
    expect(k).toBeDefined();
    expect([k.min, k.max, k.step, k.group]).toEqual([0, 1, 1, 'Crowd']);
    expect(k.label).not.toMatch(/'/);
    expect(src).toMatch(new RegExp(`export const CROWD_SHARE_VAT = ${k.def};`));
    expect(k.def).toBe(1);
    expect(FEEL_KNOBS.filter((x) => x.id === 'crowd.shareVat').length).toBe(1);
  });


  it('lane/perf-carry: kit.bakedHide, perf.mergeAfterFit and coast.townsfolkLod are 0 / 1 switches whose defaults are their constants', () => {
    for (const [id, file, name, group] of [['kit.bakedHide', 'lib/babylon/core/bodyHideBake.ts', 'KIT_BAKED_HIDE', 'Kit · fit'], ['perf.mergeAfterFit', 'lib/babylon/core/bodyMerge.ts', 'MERGE_AFTER_FIT', 'Hoops · phone budget'], ['coast.townsfolkLod', 'lib/adventure/coast/zoneTownView.ts', 'COAST_TOWNSFOLK_LOD', 'Coast · zone']] as const) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect(k, id).toBeDefined();
      expect([k.min, k.max, k.step, k.group], id).toEqual([0, 1, 1, group]);
      expect(k.label, id).not.toMatch(/'/);
      expect(readFileSync(file, 'utf8'), id).toMatch(new RegExp(`export const ${name} = ${k.def};`));
      expect(FEEL_KNOBS.filter((x) => x.id === id).length, id).toBe(1);
    }
  });

  it('lane/perf-carry: coast.townsfolkWaitMerge is a 0 to 6 s cap (0 off) whose default is its constant', () => {
    const k = FEEL_KNOB_BY_ID.get('coast.townsfolkWaitMerge')!;
    expect(k).toBeDefined();
    expect([k.min, k.max, k.step, k.unit, k.group]).toEqual([0, 6, 0.5, 's', 'Coast · zone']);
    expect(k.label).not.toMatch(/'/);
    expect(readFileSync('lib/adventure/coast/zoneTownView.ts', 'utf8')).toMatch(new RegExp(`export const COAST_TOWNSFOLK_WAIT_MERGE = ${k.def};`));
    expect(FEEL_KNOBS.filter((x) => x.id === 'coast.townsfolkWaitMerge').length).toBe(1);
  });

  it('lane/rewards-a: the rewards switches are rows in four Rewards groups, constants in lib/rewards/switches.ts, each 0 or 1 as proven', () => {
    const src = readFileSync('lib/rewards/switches.ts', 'utf8');
    const ids = FEEL_KNOBS.filter((k) => k.id.startsWith('rewards.')).map((k) => k.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      const name = k.source.split(' ')[1];
      expect(k.source, id).toMatch(/^lib\/rewards\/switches\.ts REWARDS_[A-Z_]+$/);
      expect([k.min, k.max, k.step], id).toEqual([0, 1, 1]);
      expect(k.group, id).toMatch(/^Rewards · (training|counters|story|sharing|upgrades|closet|lift)$/);   // lane/rewards-b: upgrades, closet, lift
      expect(k.label, id).not.toMatch(/'/);
      expect(src, id).toMatch(new RegExp(`export const ${name} = ${k.def};`));
    }
    // the shipped values (lane/rewards-a report: each 1 only with its proof passed)
    expect(Object.fromEntries(ids.map((id) => [id, FEEL_KNOB_BY_ID.get(id)!.def]))).toEqual(REWARDS_SHIPPED);
  });

  it('lane/fight-perf: the fights phone switches are knobs in their own group, constants in fightPhone.ts', () => {
    const ids = [['perf.fightPhoneFx', FIGHT_PHONE.FIGHT_PHONE_FX], ['perf.fightPhoneSet', FIGHT_PHONE.FIGHT_PHONE_SET], ['perf.hordePhoneBodies', FIGHT_PHONE.HORDE_PHONE_BODIES], ['perf.fightPhonePlain', FIGHT_PHONE.FIGHT_PHONE_PLAIN], ['perf.hordePhoneCrowd', FIGHT_PHONE.HORDE_PHONE_CROWD], ['perf.fightPhoneFar', FIGHT_PHONE.FIGHT_PHONE_FAR], ['perf.hordePhoneSet', FIGHT_PHONE.HORDE_PHONE_SET], ['perf.hordeBakedBody', FIGHT_PHONE.HORDE_BAKED_BODY], ['perf.hordeFullNear', FIGHT_PHONE.HORDE_FULL_NEAR],
      ['perf.fightPhoneOneFx', FIGHT_PHONE.FIGHT_PHONE_ONE_FX], ['perf.fightPhoneFold', FIGHT_PHONE.FIGHT_PHONE_FOLD], ['perf.fightPhoneTight', FIGHT_PHONE.FIGHT_PHONE_TIGHT], ['perf.adventurePhoneStreaks', FIGHT_PHONE.ADVENTURE_PHONE_STREAKS], ['perf.brBakedBody', FIGHT_PHONE.BR_BAKED_BODY], ['perf.brPhoneSet', FIGHT_PHONE.BR_PHONE_SET]] as const;
    expect(FEEL_KNOBS.filter((k) => k.group === 'Combat · phone').map((k) => k.id)).toEqual(ids.map(([id]) => id));
    for (const [id, v] of ids) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.min, k.max, k.step], id).toEqual([0, id === 'perf.hordeFullNear' ? 2 : 1, 1]);   // lane/fight-b: hordeFullNear is a count, 0 to 2
      expect(k.def, id).toBe(v);
      expect([0, 1], id).toContain(k.def);
      expect(k.label, id).not.toMatch(/'/);
      expect(k.hint, id).not.toMatch(/'/);
      expect(FEEL_KNOBS.filter((x) => x.id === id).length, id).toBe(1);
    }
  });

  it('lane/models-p: perf.autoLodRows is one switch beside perf.autoLod, its constant and its mode list in autoLod.ts', () => {
    const k = FEEL_KNOB_BY_ID.get('perf.autoLodRows')!;
    expect(k).toBeDefined();
    expect([k.min, k.max, k.step, k.group]).toEqual([0, 1, 1, 'Art · models']);
    expect(k.label).not.toMatch(/'/);
    expect(k.hint).not.toMatch(/'/);
    const src = readFileSync('lib/babylon/core/autoLod.ts', 'utf8');
    expect(src).toMatch(new RegExp(`export const AUTO_LOD_ROWS_ON = ${k.def};`));
    expect(FEEL_KNOBS.filter((x) => x.id === 'perf.autoLodRows').length).toBe(1);
  });

  it('lane/models-p: art.sharedSkinGuard (F11) is one switch, its constant in sharedSkinGuard.ts', () => {
    const k = FEEL_KNOB_BY_ID.get('art.sharedSkinGuard')!;
    expect(k).toBeDefined();
    expect([k.min, k.max, k.step, k.group]).toEqual([0, 1, 1, 'Art · models']);
    expect(k.label).not.toMatch(/'/);
    expect(k.hint).not.toMatch(/'/);
    const src = readFileSync('lib/babylon/core/sharedSkinGuard.ts', 'utf8');
    expect(src).toMatch(new RegExp(`export const SHARED_SKIN_GUARD = ${k.def};`));
    expect(FEEL_KNOBS.filter((x) => x.id === 'art.sharedSkinGuard').length).toBe(1);
  });

  it('lane/hair-fit: art.hairFollow is one switch, its constant in headSkin.ts', () => {
    const k = FEEL_KNOB_BY_ID.get('art.hairFollow')!;
    expect(k).toBeDefined();
    expect([k.min, k.max, k.step, k.group]).toEqual([0, 1, 1, 'Art · models']);
    expect(k.label).not.toMatch(/'/);
    expect(k.hint).not.toMatch(/'/);
    const src = readFileSync('lib/babylon/creator/hair/headSkin.ts', 'utf8');
    expect(src).toMatch(new RegExp(`export const HAIR_FOLLOW = ${k.def};`));
    expect(FEEL_KNOBS.filter((x) => x.id === 'art.hairFollow').length).toBe(1);
  });

  it('lane/models-p: perf.crowdPhoneCastNow is one switch, its constant in CrowdLod.ts', () => {
    const k = FEEL_KNOB_BY_ID.get('perf.crowdPhoneCastNow')!;
    expect(k).toBeDefined();
    expect([k.min, k.max, k.step, k.group]).toEqual([0, 1, 1, 'Art · models']);
    expect(k.label).not.toMatch(/'/);
    expect(k.hint).not.toMatch(/'/);
    const src = readFileSync('lib/babylon/visual/CrowdLod.ts', 'utf8');
    expect(src).toMatch(new RegExp(`export const CROWD_PHONE_CAST_NOW = ${k.def};`));
    expect(FEEL_KNOBS.filter((x) => x.id === 'perf.crowdPhoneCastNow').length).toBe(1);
  });
  it('lane/football-perf: the still set merged ships on, the particle cut waits for the owner, each beside its constant', () => {
    const set = FEEL_KNOB_BY_ID.get('perf.footballPhoneSet')!, fx = FEEL_KNOB_BY_ID.get('perf.footballPhoneFx')!;
    expect([set.def, set.min, set.max, set.step]).toEqual([1, 0, 1, 1]); expect([fx.def, fx.min, fx.max, fx.step]).toEqual([0, 0, 1, 1]);
    for (const k of [set, fx]) {
      const [file, name] = k.source.split(' ');
      expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
    }
  });
  it('lane/fight-b: the horde rig that stands up again is registered beside its constant', () => {
    const k = FEEL_KNOB_BY_ID.get('combat.hordeStandUp')!; const [file, name] = k.source.split(' ');
    expect([k.min, k.max, k.step]).toEqual([0, 1, 1]); expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
  });

  it('lane/fight-moves: the fight on the Adventure body is registered beside its constant', () => {
    const k = FEEL_KNOB_BY_ID.get('combat.fightBodyV1')!; const [file, name] = k.source.split(' ');
    expect([k.def, k.min, k.max, k.step]).toEqual([1, 0, 1, 1]); expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
    for (const id of ['combat.dodgeFormsV1', 'combat.strikeFormsV1', 'combat.stickStrikesV1']) {   // new feel, on: the owner approved it from the films, 2026-12-28
      const d = FEEL_KNOB_BY_ID.get(id)!, [df, dn] = d.source.split(' ');
      expect([d.def, d.min, d.max, d.step], id).toEqual([1, 0, 1, 1]); expect(readFileSync(df, 'utf8')).toContain(`export const ${dn} = ${d.def};`);
    }
    for (const id of ['combat.faceFoeV1', 'combat.strikeSyncV1']) {   // on, with a way off
      const f = FEEL_KNOB_BY_ID.get(id)!, [ff, fn] = f.source.split(' ');
      expect([f.def, f.min, f.max, f.step]).toEqual([1, 0, 1, 1]); expect(readFileSync(ff, 'utf8')).toContain(`export const ${fn} = ${f.def};`);
    }
  });

  it('lane/field-perf: the field modes phone set and the particle cut, each beside its constant', () => {
    const set = FEEL_KNOB_BY_ID.get('perf.fieldPhoneSet')!, fx = FEEL_KNOB_BY_ID.get('perf.fieldPhoneFx')!, golf = FEEL_KNOB_BY_ID.get('perf.golfPhoneFx')!;
    expect([fx.def, golf.def]).toEqual([0, 0]);   // the cuts wait for the owner
    for (const k of [set, fx, golf]) {
      expect([k.min, k.max, k.step]).toEqual([0, 1, 1]);
      expect(k.label + k.hint).not.toMatch(/'/);
      expect(FEEL_KNOBS.filter((x) => x.id === k.id).length).toBe(1);
      const [file, name] = k.source.split(' ');
      expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
    }
  });

  it('lane/play-fixes: the merged set ships on and the particle cut waits at 0 for the owner, each beside its constant', () => {
    const set = FEEL_KNOB_BY_ID.get('perf.playPhoneSet')!, fx = FEEL_KNOB_BY_ID.get('perf.playPhoneFx')!;
    expect([set.def, fx.def]).toEqual([1, 0]);
    for (const k of [set, fx]) {
      expect([k.min, k.max, k.step]).toEqual([0, 1, 1]);
      const [file, name] = k.source.split(' ');
      expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
    }
  });

  it('lane/grade-c: the football defence that reads an idle runner is registered beside its constant', () => {
    const k = FEEL_KNOB_BY_ID.get('football.idleDefence')!;
    expect([k.min, k.max, k.step]).toEqual([0, 1, 1]);
    const [file, name] = k.source.split(' ');
    expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
  });

  it('lane/play-fixes-b: the keeper saves along the whole path, and tinted scenery stands where it was put: both on, each beside its constant', () => {
    for (const id of ['soccer.keeperFullPath', 'art.tintedPlacesOwn']) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.def, k.min, k.max, k.step]).toEqual([1, 0, 1, 1]);
      expect(k.label + k.hint).not.toMatch(/'/);
      const [file, name] = k.source.split(' ');
      expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
    }
  });

  it('lane/scenery-seat: every knob beside its constant', () => {
    for (const [id, def] of [['art.scenerySeat', 1], ['art.dressPlacesOwn', 1], ['perf.dunkPhoneSet', 1], ['perf.crowdInkHold', 2], ['perf.shadowAddBake', 1], ['perf.dunkPhoneFxCap', 1]] as const) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.def, k.min, k.max, k.step]).toEqual([def, 0, id === 'perf.crowdInkHold' ? 2 : 1, 1]);
      expect(k.label + k.hint).not.toMatch(/'/);
      const [file, name] = k.source.split(' ');
      expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
    }
  });

  it('lane/br-online: the online battle royale waits at 0 for the owner, beside its constant', () => {
    const k = FEEL_KNOB_BY_ID.get('net.brOnline')!;
    expect([k.def, k.min, k.max, k.step]).toEqual([0, 0, 1, 1]);
    const [file, name] = k.source.split(' ');
    expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
  });

  it('lane/one-look: the one look ships on for its proven modes, beside its constant', () => {
    const k = FEEL_KNOB_BY_ID.get('look.oneLook')!;
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([1, 0, 2, 1, 'Look']);
    expect(k.label + k.hint).not.toMatch(/'/);
    const [file, name] = k.source.split(' ');
    expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
  });

  it('lane/hero-one: the finished player ships 0, beside its constant, and waits for the owner', () => {
    const k = FEEL_KNOB_BY_ID.get('art.heroOne')!;
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([0, 0, 3, 1, 'Art · players']);   // 2, 3 (lane/hero-closet): the player's own look decides; 3 also shows it in the places still being checked
    expect(k.label).not.toMatch(/'/);
    const [file, name] = k.source.split(' ');
    expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
  });

  it('lane/builder-bar: the new character builder ships 0, beside its constant, and waits for the owner', () => {
    const k = FEEL_KNOB_BY_ID.get('art.builderBar')!;
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([0, 0, 1, 1, 'Art · players']);
    expect(k.label).not.toMatch(/'/);
    const [file, name] = k.source.split(' ');
    expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
  });

  it('lane/muscle-view: the moving muscle view ships 0, beside its constant, and waits for the owner', () => {
    const k = FEEL_KNOB_BY_ID.get('art.muscleLayer')!;
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([0, 0, 1, 1, 'Art · players']);
    expect(k.label + k.hint).not.toMatch(/'/);
    const [file, name] = k.source.split(' ');
    expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
  });

  it('lane/rig-bar: the extended skeleton ships 0, beside its constant, and waits for the owner', () => {
    const k = FEEL_KNOB_BY_ID.get('anim.rigExtras')!;
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([0, 0, 1, 1, 'Art · players']);
    expect(k.label + k.hint).not.toMatch(/'/);
    const [file, name] = k.source.split(' ');
    expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
  });

  it('lane/rig-bar: the held height ships 1 (0 until 2026-12-25), beside its constant: a fix that nobody can see in play', () => {
    const k = FEEL_KNOB_BY_ID.get('hoops.heldHeight')!;
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([1, 0, 1, 1, 'Hoops · contact']);
    expect(k.label + k.hint).not.toMatch(/'/);
    const [file, name] = k.source.split(' ');
    expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
  });

  it('court hours and beds (owner 2026-12-25): the three knobs in their own group, each beside its constant; 0 = as before', () => {
    for (const [id, min, max, step] of [['court.ownLight', 0, 1, 1], ['court.ownSound', 0, 1, 1], ['court.ownSoundLevel', 0, 1.5, 0.05]] as const) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.min, k.max, k.step, k.group], id).toEqual([min, max, step, 'Courts · hour and sound']);
      expect(k.label + k.hint, id).not.toMatch(/'/);
      const [file, name] = k.source.split(' ');
      expect(readFileSync(file, 'utf8'), id).toContain(`export const ${name} = ${k.def};`);
    }
    expect(FEEL_KNOBS.filter((k) => k.group === 'Courts · hour and sound').map((k) => k.id)).toEqual(['court.ownLight', 'court.ownSound', 'court.ownSoundLevel']);
  });

  it('court-look (owner 2026-12-26): the courts\' own floors and the rooftop\'s night ship on beside their constants (2026-12-27: "I like them. Turn it on")', () => {
    for (const id of ['court.ownFloor', 'court.rooftopNight']) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.def, k.min, k.max, k.step, k.group], id).toEqual([1, 0, 1, 1, 'Courts · look']);
      expect(k.label + k.hint, id).not.toMatch(/'/);
      const [file, name] = k.source.split(' ');
      expect(readFileSync(file, 'utf8'), id).toContain(`export const ${name} = ${k.def};`);
    }
  });

  it('five-on-five slice 1: 5-on-5 ships 0, beside its constant, and no mode or menu reads it yet', () => {
    const k = FEEL_KNOB_BY_ID.get('hoops.fiveOn')!;
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([0, 0, 1, 1, 'Hoops · 5-on-5']);
    expect(k.label).not.toMatch(/'/);
    const [file, name] = k.source.split(' ');
    expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
    // nothing a player can reach asks for it: no mode in the registry, no page, no component (the next slice adds the mode behind it)
    const hits: string[] = [];
    const walk = (dir: string): void => {
      for (const e of readdirSync(dir)) {
        const f = join(dir, e);
        if (statSync(f).isDirectory()) { if (e !== 'node_modules') walk(f); continue; }
        if (/\.(ts|tsx)$/.test(e) && /hoops\.fiveOn|fullcourt\/knobs/.test(readFileSync(f, 'utf8'))) hits.push(f);
      }
    };
    for (const dir of ['app', 'components', 'lib/babylon/modes', 'lib/net', 'lib/party']) walk(dir);
    expect(hits).toEqual([]);
  });

  it('5-on-5, the AI three (owner 2026-12-26): the PRO open three is 0.4, beside its constant, in its own block after the 5-on-5 switch', () => {
    const k = FEEL_KNOB_BY_ID.get('hoops.fiveThreeProPct')!;
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([0.4, 0.2, 0.6, 0.01, 'Hoops · 5-on-5']);
    expect(k.label).not.toMatch(/'/);
    const [file, name] = k.source.split(' ');
    expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
    // its own block, straight after the 5-on-5 switch
    const ids = FEEL_KNOBS.map((x) => x.id);
    expect(ids.indexOf('hoops.fiveThreeProPct')).toBe(ids.indexOf('hoops.fiveOn') + 1);
  });

  it('library slice 1: the lit muscles ship 1 (owner yes, 2026-12-26), beside their constant, in their own block at the end of the list', () => {
    const k = FEEL_KNOB_BY_ID.get('library.musclesLit')!;
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([1, 0, 1, 1, 'Library · demo']);
    expect(k.label).not.toMatch(/'/);
    const [file, name] = k.source.split(' ');
    expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
    expect(FEEL_KNOBS.filter((x) => x.group === 'Library · demo').map((x) => x.id)).toEqual(['library.musclesLit', 'library.heldGear']);   // (lane/workout-moves added the gear in the hands)
    // appended after the Closet block: nothing that was pinned by its place moved
    const ids = FEEL_KNOBS.map((x) => x.id);
    expect(ids.indexOf('library.musclesLit')).toBeGreaterThan(ids.indexOf('closet.tailored'));
    expect(ids.indexOf('hoops.fiveThreeProPct')).toBe(ids.indexOf('hoops.fiveOn') + 1);
  });

  it('the gear in an exercise demo\'s hands ships 1 (owner, 2026-12-29: yes), beside its constant (lane/workout-moves)', () => {
    const k = FEEL_KNOB_BY_ID.get('library.heldGear')!;
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([1, 0, 1, 1, 'Library · demo']);
    const [file, name] = k.source.split(' ');
    expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
  });

  it('the foot planter\'s floor rule ships 0, beside its constant, in its own block right after the library demo', () => {
    const k = FEEL_KNOB_BY_ID.get('anim.plantDownOff')!;
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([0, 0, 1, 1, 'Anim · floor']);
    const [file, name] = k.source.split(' ');
    expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
    expect(FEEL_KNOBS.filter((x) => x.group === 'Anim · floor').map((x) => x.id)).toEqual(['anim.plantDownOff']);
    const ids = FEEL_KNOBS.map((x) => x.id);
    // (the quality phase knobs come after it since the join of 2026-12-27; what it needs is its place beside the library demo)
    expect(ids.indexOf('anim.plantDownOff')).toBe(ids.indexOf('library.musclesLit') + 1);
    expect(ids.indexOf('hoops.fiveThreeProPct')).toBe(ids.indexOf('hoops.fiveOn') + 1);
  });

  it('group sessions: the switch ships 0 and the three timings are the switches file\'s first values, in their own block after the foot planter\'s', () => {
    const want: Record<string, [number, number, number, number]> = {
      'train.groupSessions': [0, 0, 1, 1], 'train.groupStrengthWorkSec': [40, 10, 180, 5], 'train.groupSkillWorkSec': [30, 10, 180, 5], 'train.groupRotateSec': [20, 5, 180, 5],
    };
    const block = FEEL_KNOBS.filter((x) => x.group === 'Train · group sessions');
    expect(block.map((x) => x.id)).toEqual(Object.keys(want));
    for (const k of block) {
      expect([k.def, k.min, k.max, k.step], k.id).toEqual(want[k.id]);
      expect(k.label).not.toMatch(/'/);
      const [file, name] = k.source.split(' ');
      expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
    }
    const ids = FEEL_KNOBS.map((x) => x.id);
    expect(ids.indexOf('train.groupSessions')).toBeGreaterThan(ids.indexOf('anim.plantDownOff'));
    expect(ids.indexOf('train.groupRotateSec')).toBe(ids.indexOf('train.groupSessions') + 3);
    expect(ids.indexOf('hoops.fiveThreeProPct')).toBe(ids.indexOf('hoops.fiveOn') + 1);
  });

  it('three more courts (owner 2026-12-26/27): the three switches ship 1, the partner skin ships 0, each beside its constant, in their own block after the foot planter', () => {
    const block = FEEL_KNOBS.filter((x) => x.group === 'Courts · three more');
    expect(block.map((x) => [x.id, x.def, x.min, x.max, x.step])).toEqual([
      ['court.recGym', 1, 0, 1, 1], ['court.lotCourt', 1, 0, 1, 1], ['court.nightRun', 1, 0, 1, 1],
      ['court.setPeople', 1, 0, 1.5, 0.25], ['court.phoneLights', 1, 0, 1, 1], ['court.lotPartnerSkin', 0, 0, 1, 1],
    ]);
    for (const k of block) {
      expect(k.label).not.toMatch(/['"&<>]/);
      const [file, name] = k.source.split(' ');
      expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
    }
    const ids = FEEL_KNOBS.map((x) => x.id);
    // (2026-12-27, joined with the release line and the group sessions block: was `toBe(ids.indexOf('anim.plantDownOff') + 1)`.
    // The release line's blocks and the group sessions block now sit between; the courts block comes after group sessions.)
    expect(ids.indexOf('court.recGym')).toBeGreaterThan(ids.indexOf('train.groupRotateSec'));
    expect(ids.slice(ids.indexOf('court.recGym'), ids.indexOf('court.recGym') + 6)).toEqual(block.map((x) => x.id));
    expect(ids.indexOf('hoops.fiveThreeProPct')).toBe(ids.indexOf('hoops.fiveOn') + 1);
  });

  // test changed (2026-12-28, lane/prq-on, the switch-on): prq.realOn's default was 0. The casual-games edge stays 0: nobody asked for it yet.
  it('the real PRQ (owner 2026-12-27): on, its casual edge off, each beside its constant, in its own group', () => {
    for (const [id, want] of [['prq.realOn', [1, 0, 1, 1]], ['prq.coachSignals', [1, 0, 1, 1]], ['prq.casualOn', [0, 0, 1, 1]], ['prq.casualPoints', [10, 0, 20, 1]]] as const) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.def, k.min, k.max, k.step, k.group], id).toEqual([...want, 'PRQ · the real rating']);
      expect(k.label + k.hint).not.toMatch(/'/);
      const [file, name] = k.source.split(' ');
      expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
    }
  });

  it('the lock-on and the crowds (lane/lock-swarm): seven rows beside their constants, in their own group: the lock, its view and the arrow on, the crowd rules built and off (owner, 2026-12-29), the footwork waits at 0 for its clips', () => {
    const rows = FEEL_KNOBS.filter((x) => x.group === 'Combat · lock and crowds');
    expect(rows.map((x) => x.id)).toEqual(['combat.lockAim', 'combat.lockCam', 'combat.lockFeet', 'combat.swarm', 'combat.swarmRoles', 'combat.edgeWarn', 'combat.hordeTurns']);
    for (const k of rows) {
      expect([k.def, k.min, k.max, k.step], k.id).toEqual([['combat.lockAim', 'combat.lockCam', 'combat.edgeWarn'].includes(k.id) ? 1 : 0, 0, 1, 1]);
      expect(k.label + k.hint, k.id).not.toMatch(/'/);
      const [file, name] = k.source.split(' ');
      expect(readFileSync(file, 'utf8')).toContain(`export const ${name} = ${k.def};`);
    }
  });
  it('magic, strikes and the four fight modes ship 1 (owner, 2026-12-28 and 29), the amount 1, each beside its constant, in one group (lane/magic-fx)', () => {
    const rows = FEEL_KNOBS.filter((x) => x.group === 'Magic · effects');
    expect(rows.map((k) => [k.id, k.def])).toEqual([['fx.magicOne', 1], ['fx.hitsOne', 1], ['fx.fightOne', 1], ['fx.amount', 1]]);
    for (const k of rows) { const [file, name] = k.source.split(' '); expect(readFileSync(file, 'utf8'), k.id).toContain(`export const ${name} = ${k.def};`); }
  });
});
